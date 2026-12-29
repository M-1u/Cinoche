// Lit un export Letterboxd (.zip ou .csv) et associe ses films à ceux de Stremio. Aucun affichage ici : voir import.js.
(function (racine) {
  'use strict';

  function lireCsv(texte) {
    const lignes = [];
    let ligne = [], champ = '', cite = false;
    texte = texte.replace(/^\ufeff/, '');
    for (let i = 0; i < texte.length; i++) {
      const c = texte[i];
      if (cite) {
        if (c !== '"') champ += c;
        else if (texte[i + 1] === '"') { champ += '"'; i++; } else cite = false;
      } else if (c === '"') cite = true;
      else if (c === ',') { ligne.push(champ); champ = ''; }
      else if (c === '\n') { ligne.push(champ.replace(/\r$/, '')); lignes.push(ligne); ligne = []; champ = ''; }
      else champ += c;
    }
    if (champ || ligne.length) { ligne.push(champ.replace(/\r$/, '')); lignes.push(ligne); }
    return lignes;
  }

  function lignesDuCsv(texte) {
    const [entete = [], ...lignes] = lireCsv(texte);
    if (!entete.includes('Name') || !entete.includes('Year')) return null;
    return lignes.map((l) => Object.fromEntries(entete.map((c, i) => [c, l[i] || '']))).filter((l) => l.Name);
  }
  const film = (l) => ({ nom: l.Name.trim(), annee: parseInt(l.Year, 10) || 0 });
  const filmsDuCsv = (texte) => { const l = lignesDuCsv(texte); return l && l.map(film); };
  const cle = (f) => `${f.nom}|${f.annee}`;
  const uniques = (liste) => [...new Map(liste.map((f) => [cle(f), f])).values()];

  async function degonfler(octets) {
    const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(flux).arrayBuffer());
  }

  // Fichiers à la racine de l'archive seulement : les dossiers « deleted » et « orphaned » contiennent des films retirés.
  async function lireZip(tampon) {
    const v = new DataView(tampon), octets = new Uint8Array(tampon), fichiers = {};
    let fin = tampon.byteLength - 22;
    while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
    if (fin < 0) throw new Error('archive illisible');
    let p = v.getUint32(fin + 16, true);
    for (let n = v.getUint16(fin + 10, true); n > 0; n--) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error('archive illisible');
      const methode = v.getUint16(p + 10, true), taille = v.getUint32(p + 20, true), debut = v.getUint32(p + 42, true);
      const longNom = v.getUint16(p + 28, true);
      const nom = new TextDecoder().decode(octets.subarray(p + 46, p + 46 + longNom));
      if (/^[^/\\]+\.csv$/i.test(nom)) {
        const d = debut + 30 + v.getUint16(debut + 26, true) + v.getUint16(debut + 28, true);
        const brut = octets.subarray(d, d + taille);
        fichiers[nom.toLowerCase()] = new TextDecoder().decode(methode === 8 ? await degonfler(brut) : brut);
      }
      p += 46 + longNom + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return fichiers;
  }

  // vus et aVoir : films uniques. journal : tous les films vus, avec leurs dates [jour, 1 si déjà vu avant] et ta note.
  async function lireExport(nomFichier, tampon) {
    const debut = new Uint8Array(tampon, 0, Math.min(2, tampon.byteLength));
    const zip = debut[0] === 0x50 && debut[1] === 0x4b;
    let f;
    if (zip) f = await lireZip(tampon);
    else {
      const texte = new TextDecoder().decode(tampon);
      f = { [/watchlist/i.test(nomFichier) ? 'watchlist.csv' : /^[^\n]*Watched Date/.test(texte) ? 'diary.csv' : 'watched.csv']: texte };
    }
    const lire = (nom) => (f[nom] ? lignesDuCsv(f[nom]) : null);
    const [vues, agenda, notes, avis, liste] = ['watched.csv', 'diary.csv', 'ratings.csv', 'reviews.csv', 'watchlist.csv'].map(lire);
    if (![vues, agenda, notes, avis, liste].some(Boolean)) throw new Error('format');
    // watched.csv contient tout ; les autres ne servent que s'il manque.
    const vus = uniques((vues ? [vues] : [agenda, notes, avis]).filter(Boolean).flat().map(film));
    const journal = new Map(vus.map((x) => [cle(x), { ...x, dates: [] }]));
    for (const l of [...(notes || []), ...(agenda || [])]) { const j = journal.get(cle(film(l))); if (j && +l.Rating) j.note = +l.Rating; }
    for (const l of agenda || []) {
      const j = journal.get(cle(film(l))), jour = l['Watched Date'];
      if (j && /^\d{4}-\d\d-\d\d$/.test(jour)) j.dates.push([jour, l.Rewatch === 'Yes' ? 1 : 0]);
    }
    return { vus, aVoir: uniques((liste || []).map(film)), journal: [...journal.values()], complet: !!agenda };
  }

  const simple = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:the|a|an|le|la|les) /, '');
  const anneeDe = (m) => parseInt(m.releaseInfo, 10) || 0;

  // sur : même titre et même année (à un an près). doute : ressemble, à confirmer. Sinon rien.
  function associer(film, candidats) {
    const nom = simple(film.nom), ecart = (m) => Math.abs(anneeDe(m) - film.annee);
    const proches = candidats.filter((m) => anneeDe(m) && film.annee && ecart(m) <= 1);
    const memes = proches.filter((m) => simple(m.name) === nom).sort((a, b) => ecart(a) - ecart(b));
    if (memes.length) return { film, choix: memes[0], sur: memes.length === 1 }; // un homonyme à un an près : l'année ne suffit pas à trancher
    const parties = (m) => { const a = simple(m.name); return a && nom && (` ${a} `.includes(` ${nom} `) || ` ${nom} `.includes(` ${a} `)); };
    const exacts = proches.filter((m) => !ecart(m));
    const choix = exacts.find((m) => m === candidats[0]) || exacts.find(parties) || proches.find(parties);
    return choix ? { film, choix, sur: false } : { film, choix: null, sur: false };
  }

  const api = { lireCsv, filmsDuCsv, lireExport, associer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PlusLetterboxd = api;
})(typeof self !== 'undefined' ? self : this);
