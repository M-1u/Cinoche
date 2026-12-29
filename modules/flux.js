// Filtre et trie la liste des flux selon leurs caractéristiques.
(function () {
  'use strict';
  const { reglages, regler, el, aClasse, chercher, surveiller, surChangement, message } = window.Plus;
  const { GROUPES, INCONNU, valeursDe, simplifier, analyser, accepte, qualite } = window.PlusAnalyse;
  // Un filtre mémorisé sous un ancien nom masquerait tout sans pouvoir être décoché.
  for (const [id, choix] of Object.entries(reglages.filtres)) {
    const g = GROUPES.find((x) => x.id === id);
    for (const nom of Object.keys(choix)) {
      if (g && (nom === INCONNU || g.valeurs.some(([v]) => v === nom))) continue;
      const neuf = { HEVC: 'H.265 / HEVC', 'H.264': 'H.264 / AVC' }[nom];
      if (id === 'codec' && neuf) choix[neuf] = choix[nom];
      delete choix[nom];
    }
    if (!Object.keys(choix).length) delete reglages.filtres[id];
  }
  const TAILLES = [0, 2, 5, 10, 20, 40];
  const TRIS = [['addon', "Ordre d'origine"], ['qualite', 'Meilleure qualité'], ['petit', 'Plus légers'], ['gros', 'Plus lourds'], ['pairs', 'Plus de sources']];
  const cache = new Map();
  let indices = new Map(); // nom + description -> { filename, videoSize } fournis par l'add-on
  let recherche = '';
  let dernierChemin = '';
  let etatDemande = '';

  const texteDe = (ligne) => {
    const lire = (n) => chercher(ligne, n).map((e) => e.getAttribute('title') || e.textContent)[0] || '';
    return `${lire('name')}\n${lire('description')}`;
  };

  // Stremio connaît parfois le vrai nom de fichier et la taille exacte : on les récupère.
  function lireIndices(cle) {
    if (cle === etatDemande || !window.core || !window.core.getState) return;
    etatDemande = cle;
    window.core.getState('meta_details').then((etat) => {
      const neufs = new Map();
      for (const s of (etat && etat.streams) || []) {
        const liste = s.content && s.content.type === 'Ready' ? s.content.content : [];
        for (const f of liste) {
          const h = f.behaviorHints || {};
          if (!h.filename && !h.videoSize) continue;
          const nom = f.name || (s.addon && s.addon.manifest && s.addon.manifest.name) || '';
          const k = `${nom}\n${f.description || ''}`;
          // Deux flux au texte identique mais aux fichiers différents : on ne devine pas.
          neufs.set(k, neufs.has(k) && neufs.get(k).filename !== h.filename ? {} : h);
        }
      }
      if (neufs.size) { indices = neufs; cache.clear(); actualiser(); }
    }).catch(() => {});
  }

  function analyseDe(texte) {
    let a = cache.get(texte);
    if (!a) {
      if (cache.size > 3000) cache.clear();
      cache.set(texte, a = analyser(texte, indices.get(texte)));
    }
    return a;
  }

  const taille = (go) => (go >= 1 ? `${go.toFixed(1).replace('.', ',')} Go` : `${Math.round(go * 1024)} Mo`);

  // Présentation détaillée : qualité à gauche, caractéristiques au milieu, taille et sources à droite.
  function etiqueter(ligne, a) {
    const info = chercher(ligne, 'info')[0];
    if (!info) return;
    const connu = GROUPES.some((g) => a[g.id].length) || a.taille;
    const detail = reglages.flux === 'detailles' && !!connu;
    const poids = a.taille ? taille(a.taille) : null;
    const textes = detail ? [...a.langue, ...a.image, ...a.codec, ...a.audio]
      : [...a.resolution, ...a.codec, ...a.image, ...a.audio, ...a.source, ...a.langue, poids].filter(Boolean);
    const signature = JSON.stringify([detail, textes, a.resolution, a.source, poids, a.pairs]);
    const zones = ligne.querySelectorAll('.plus-etiquettes, .plus-qualite, .plus-poids');
    if (ligne.dataset.plusSignature === signature && (zones.length || !connu)) return;
    ligne.dataset.plusSignature = signature;
    zones.forEach((z) => z.remove());
    ligne.toggleAttribute('data-plus-ligne', detail);
    if (textes.length) info.append(el('div', { className: 'plus-etiquettes' }, textes.map((t) => el('span', {
      className: a.codec.includes(t) ? 'codec' : a.image.includes(t) ? 'image' : a.langue.includes(t) ? 'langue' : '', textContent: t }))));
    if (!detail) return;
    const resolution = a.resolution[0];
    ligne.append(
      el('div', { className: `plus-qualite ${resolution === '4K' ? 'haute' : ''}` }, el('b', { textContent: resolution || '?', title: resolution ? '' : 'Résolution non indiquée' }), a.source[0] ? el('small', { textContent: a.source[0] }) : null),
      el('div', { className: 'plus-poids' }, poids ? el('b', { textContent: poids }) : null, a.pairs === null ? null : el('small', { textContent: `${a.pairs} source${a.pairs > 1 ? 's' : ''}` })));
  }

  // Flux lancé par le bouton « Regarder » : le dernier utilisé, sinon le premier du tri choisi, sinon le meilleur.
  let presents = [];
  const estLecture = (l) => (l.ligne.getAttribute('href') || '').startsWith('#/player/');
  window.Plus.fluxChoisi = () => {
    const lisibles = presents.filter((l) => l.ok && l.ligne.isConnected && estLecture(l));
    if (!lisibles.length) return null;
    const propres = lisibles.filter((l) => l.a.source[0] !== 'CAM'); // filmé au cinéma : seulement s'il n'y a rien d'autre
    const possibles = propres.length ? propres : lisibles;
    // Un flux que presque personne ne partage risque de ne jamais démarrer.
    const score = (a) => qualite(a) - (a.pairs !== null && a.pairs < 5 ? 6000 : 0);
    const l = lisibles.find((x) => aClasse(x.ligne, 'last-used'))
      || (reglages.tri !== 'addon' ? possibles[0] : possibles.reduce((m, x) => (score(x.a) > score(m.a) ? x : m)));
    const { a } = l;
    return { ligne: l.ligne, resume: [a.resolution[0], a.source[0], a.taille ? taille(a.taille) : null].filter(Boolean).join(', ') || l.texte.split('\n')[0] };
  };
  const nbFiltres = () => Object.values(reglages.filtres).reduce((n, g) => n + Object.keys(g).length, 0) + (reglages.tailleMax ? 1 : 0);

  function basculer(groupe, valeur) { // voulu -> exclu -> sans effet
    const filtres = { ...reglages.filtres, [groupe]: { ...reglages.filtres[groupe] } };
    const etat = filtres[groupe][valeur];
    if (!etat) filtres[groupe][valeur] = 1;
    else if (etat > 0) filtres[groupe][valeur] = -1;
    else delete filtres[groupe][valeur];
    if (!Object.keys(filtres[groupe]).length) delete filtres[groupe];
    regler({ filtres });
  }
  function effacer() { recherche = ''; regler({ filtres: {}, tailleMax: 0 }); }

  // Profils : une combinaison de filtres, de taille et de tri enregistrée sous un nom.
  const trierCles = (o) => Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1));
  const empreinte = (p) => JSON.stringify([trierCles(p.filtres).map(([g, c]) => [g, trierCles(c)]), p.tailleMax, p.tri]);
  const profilActif = () => reglages.profils.find((p) => empreinte(p) === empreinte(reglages));
  let saisie = false;
  function choisirProfil(p) {
    if (profilActif() === p) return regler({ filtres: {}, tailleMax: 0, tri: 'addon' });
    regler({ filtres: JSON.parse(JSON.stringify(p.filtres)), tailleMax: p.tailleMax, tri: p.tri });
  }
  function enregistrerProfil(nom) {
    nom = nom.trim();
    if (!nom) return;
    saisie = false;
    const neuf = { nom, filtres: JSON.parse(JSON.stringify(reglages.filtres)), tailleMax: reglages.tailleMax, tri: reglages.tri };
    const existe = reglages.profils.some((p) => p.nom === nom);
    regler({ profils: existe ? reglages.profils.map((p) => (p.nom === nom ? neuf : p)) : [...reglages.profils, neuf] });
    message(existe ? `Profil « ${nom} » remplacé` : `Profil « ${nom} » enregistré`);
  }
  function supprimerProfil(p) {
    regler({ profils: reglages.profils.filter((x) => x !== p) });
    message(`Profil « ${p.nom} » supprimé`);
  }

  function dessinerProfils(barre) {
    const actif = profilActif();
    if (actif || !nbFiltres()) saisie = false;
    const signature = JSON.stringify([reglages.profils.map((p) => p.nom), actif && actif.nom, saisie, !!nbFiltres()]);
    if (barre.profils.dataset.signature === signature) return;
    barre.profils.dataset.signature = signature;
    const puces = reglages.profils.map((p) => {
      const b = el('button', { type: 'button', className: `plus-puce ${p === actif ? 'voulu' : ''}`, 'aria-pressed': p === actif, textContent: p.nom, onclick: () => choisirProfil(p) });
      b.dataset.cle = `profil/${p.nom}`;
      return b;
    });
    let action = null;
    if (actif) action = el('button', { type: 'button', className: 'plus-lien', textContent: 'Supprimer ce profil', onclick: () => supprimerProfil(actif) });
    else if (saisie) {
      const champ = el('input', { type: 'text', maxLength: 24, placeholder: 'Nom du profil', 'aria-label': 'Nom du profil' });
      champ.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') enregistrerProfil(champ.value);
        else if (e.key === 'Escape') { saisie = false; actualiser(); }
      });
      action = el('div', { className: 'plus-saisie' }, champ, el('button', { type: 'button', className: 'plus-bouton', textContent: 'Enregistrer', onclick: () => enregistrerProfil(champ.value) }));
      setTimeout(() => champ.focus());
    } else if (nbFiltres()) action = el('button', { type: 'button', className: 'plus-lien', textContent: 'Enregistrer ces filtres', onclick: () => { saisie = true; actualiser(); } });
    barre.profils.replaceChildren(el('span', { className: 'plus-nom', textContent: 'Profils' }), el('div', { className: 'plus-puces' }, puces, action));
  }

  function creerBarre() {
    const barre = el('div', { className: 'plus-filtres' });
    barre.champ = el('input', { type: 'search', placeholder: 'Chercher', 'aria-label': 'Chercher dans les flux',
      oninput: (e) => { recherche = e.target.value; actualiser(); } });
    barre.champ.addEventListener('keydown', (e) => e.stopPropagation());
    barre.champ.value = recherche;
    barre.tri = el('select', { 'aria-label': 'Trier les flux', onchange: (e) => regler({ tri: e.target.value }) },
      TRIS.map(([v, t]) => el('option', { value: v, textContent: t })));
    barre.taille = el('select', { 'aria-label': 'Taille maximale', onchange: (e) => regler({ tailleMax: +e.target.value }) },
      TAILLES.map((t) => el('option', { value: t, textContent: t ? `Max ${t} Go` : 'Toutes tailles' })));
    barre.plus = el('button', { type: 'button', className: 'plus-bouton', onclick: () => regler({ filtresOuverts: !reglages.filtresOuverts }) });
    barre.groupes = el('div', { className: 'plus-groupes' });
    barre.compte = el('span', { role: 'status' });
    barre.effacer = el('button', { type: 'button', className: 'plus-lien', textContent: 'Tout effacer', onclick: effacer });
    barre.profils = el('div', { className: 'plus-groupe', role: 'group', 'aria-label': 'Profils' });
    barre.append(el('div', { className: 'plus-ligne' }, barre.champ, barre.tri, barre.taille, barre.plus), barre.profils, barre.groupes,
      el('div', { className: 'plus-bilan' }, barre.compte, barre.effacer));
    return barre;
  }

  function remplirBarre(barre, analyses, visibles) {
    const ouverts = reglages.filtresOuverts;
    const morceaux = [];
    for (const g of GROUPES) {
      const choix = reglages.filtres[g.id] || {};
      if (g.id !== 'codec' && !ouverts && !Object.keys(choix).length) continue;
      const base = analyses.filter((a) => accepte(a, reglages.filtres, reglages.tailleMax, g.id));
      const connues = g.valeurs.map(([nom]) => nom).filter((nom) => choix[nom] || analyses.some((a) => a[g.id].includes(nom)));
      if (!connues.length && !choix[INCONNU]) continue;
      const valeurs = choix[INCONNU] || analyses.some((a) => !a[g.id].length) ? [...connues, INCONNU] : connues;
      morceaux.push([g, valeurs.map((nom) => [nom, choix[nom] || 0, base.filter((a) => valeursDe(a, g.id).includes(nom)).length])]);
    }
    const actif = barre.contains(document.activeElement) && document.activeElement.dataset.cle;
    dessinerProfils(barre);
    const signature = JSON.stringify([ouverts, nbFiltres(), morceaux.map(([g, v]) => [g.id, v])]);
    if (barre.dataset.signature !== signature) {
      barre.dataset.signature = signature;
      barre.groupes.replaceChildren(...morceaux.map(([g, valeurs]) => el('div', { className: 'plus-groupe', role: 'group', 'aria-label': g.nom },
        el('span', { className: 'plus-nom', textContent: g.nom }),
        el('div', { className: 'plus-puces' }, valeurs.map(([nom, etat, n]) => {
          const b = el('button', { type: 'button', className: `plus-puce ${etat > 0 ? 'voulu' : etat < 0 ? 'exclu' : ''}`,
            title: etat > 0 ? 'Voulu. Cliquer pour exclure.' : etat < 0 ? 'Exclu. Cliquer pour retirer le filtre.' : 'Cliquer pour garder seulement ces flux.',
            'aria-label': `${nom}, ${n} flux${etat > 0 ? ', voulu' : etat < 0 ? ', exclu' : ''}`, onclick: () => basculer(g.id, nom) },
          nom, el('small', { textContent: n }));
          b.dataset.cle = `${g.id}/${nom}`;
          return b;
        })))));
      barre.plus.textContent = ouverts ? 'Moins de filtres' : 'Plus de filtres';
      barre.plus.setAttribute('aria-expanded', ouverts);
    }
    if (actif && !barre.contains(document.activeElement)) { const b = [...barre.querySelectorAll('[data-cle]')].find((x) => x.dataset.cle === actif); if (b) b.focus(); }
    if (barre.champ.value !== recherche) barre.champ.value = recherche;
    barre.tri.value = reglages.tri;
    barre.taille.value = reglages.tailleMax;
    const total = analyses.length;
    const texte = visibles === total ? `${total} flux` : visibles ? `${visibles} flux sur ${total}` : `Aucun des ${total} flux ne correspond à tes filtres`;
    if (barre.compte.textContent !== texte) barre.compte.textContent = texte;
    barre.effacer.hidden = !nbFiltres() && !recherche;
  }

  function actualiser() {
    if (location.hash !== dernierChemin) { dernierChemin = location.hash; recherche = ''; }
    presents = [];
    for (const panneau of chercher(document, 'streams')) {
      const conteneur = chercher(panneau, 'groups')[0];
      const barreVue = panneau.querySelector('.plus-filtres');
      const lignes = conteneur ? [...conteneur.querySelectorAll('section')].flatMap((s) =>
        chercher(s, 'stream').map((ligne) => {
          let direct = ligne; // élément placé directement dans la section, celui qu'on masque ou réordonne
          while (direct.parentElement !== s) direct = direct.parentElement;
          return { ligne, direct, section: s };
        })) : [];
      if (!lignes.length) { if (barreVue) barreVue.remove(); continue; }

      const cles = lignes.map((l) => (l.texte = texteDe(l.ligne)));
      lireIndices(`${location.hash}#${cles.length}#${cles[0]}#${cles[cles.length - 1]}`);
      const mots = recherche.toLowerCase().split(/\s+/).filter(Boolean);
      let visibles = 0;
      for (const l of lignes) {
        l.a = analyseDe(l.texte);
        const t = mots.length ? simplifier([l.texte, ...GROUPES.flatMap((g) => l.a[g.id])].join('\n')).toLowerCase() : '';
        l.ok = accepte(l.a, reglages.filtres, reglages.tailleMax) && mots.every((m) => t.includes(m));
        if (l.ok) visibles++;
        l.direct.toggleAttribute('data-plus-cache', !l.ok);
        etiqueter(l.ligne, l.a);
      }
      const melange = lignes.some(estLecture);
      let deplace = false;
      for (const s of new Set(lignes.map((l) => l.section))) {
        s.toggleAttribute('data-plus-cache', !lignes.some((l) => l.section === s && l.ok));
        // Les liens vers des sites (Netflix, YouTube…) passent après les flux qui se lisent ici.
        const o = melange && !lignes.some((l) => l.section === s && estLecture(l)) ? '1' : '';
        if (s.style.order !== o) { s.style.order = o; deplace = true; }
      }

      const tri = { qualite: (a) => -qualite(a), petit: (a) => a.taille || Infinity, gros: (a) => -(a.taille || 0), pairs: (a) => -(a.pairs || 0) }[reglages.tri];
      conteneur.toggleAttribute('data-plus-trie', !!tri);
      const ordre = tri ? [...lignes].map((l) => [l, tri(l.a), melange && !estLecture(l)]).sort((x, y) => x[2] - y[2] || (x[1] === y[1] ? 0 : x[1] - y[1])).map(([l]) => l) : lignes;
      ordre.forEach((l, i) => { const o = tri ? String(i + 1) : ''; if (l.direct.style.order !== o) l.direct.style.order = o; });

      // Stremio a déjà défilé vers le dernier flux utilisé, là où il était avant qu'on déplace les rangées.
      const dernier = deplace && lignes.find((l) => l.ok && aClasse(l.ligne, 'last-used'));
      if (dernier) dernier.ligne.scrollIntoView({ block: 'center' });
      presents.push(...ordre);
      const barre = barreVue || creerBarre();
      panneau.setAttribute('data-plus-panneau', '');
      // Panneau flottant (écran large) : barre dans l'en-tête, qui ne défile pas. Sinon, juste avant la liste.
      const entete = getComputedStyle(panneau).position === 'absolute' && chercher(panneau, 'header')[0];
      if (entete) { if (entete.lastElementChild !== barre) entete.append(barre); }
      else if (barre.nextElementSibling !== conteneur) conteneur.before(barre);
      remplirBarre(barre, lignes.map((l) => l.a), visibles);
    }
  }

  surChangement(actualiser);
  surveiller(actualiser);
})();
