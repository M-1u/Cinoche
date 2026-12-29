// Fenêtre « Importer depuis Letterboxd » : export → recherche → bilan → films marqués vus, watchlist rangée dans un dossier.
(function () {
  'use strict';
  const { el, message } = window.Plus;
  const { lireExport, associer } = window.PlusLetterboxd;
  const CLE = 'cinoche-import'; // identifiants marqués par l'import, pour pouvoir annuler
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  const films = (n) => `${n} film${n > 1 ? 's' : ''}`;
  const titre = (m, annee) => (annee ? `${m} (${annee})` : m);

  let boite = null, stop = false, enCours = false;
  let bilan = null; // gardé tant que Cinoche est ouvert : on peut fermer la fenêtre et y revenir

  const lireImport = () => { try { return JSON.parse(localStorage.getItem(CLE)) || []; } catch { return []; } };
  const garderImport = (ids) => (ids.length ? localStorage.setItem(CLE, JSON.stringify(ids)) : localStorage.removeItem(CLE));

  // Watchlist : identifiants ajoutés à la bibliothèque par l'import, pour pouvoir les retirer.
  const CLE_VOIR = 'cinoche-a-voir', DOSSIER = 'À voir';
  const lireVoir = () => { try { return JSON.parse(localStorage.getItem(CLE_VOIR)) || []; } catch { return []; } };
  const garderVoir = (ids) => (ids.length ? localStorage.setItem(CLE_VOIR, JSON.stringify(ids)) : localStorage.removeItem(CLE_VOIR));

  // Journal pour « Mon année en films » : [{ id, nom, annee, dates, note }]. Voir annee.js.
  const CLE_JOURNAL = 'cinoche-journal';
  const lireJournal = () => { try { return JSON.parse(localStorage.getItem(CLE_JOURNAL)) || []; } catch { return []; } };
  function garderJournal(journal, complet, choix) {
    const ancien = new Map(lireJournal().map((f) => [cleFilm(f), f]));
    const neuf = journal.map((f) => {
      const avant = ancien.get(cleFilm(f));
      ancien.delete(cleFilm(f));
      return { ...(complet ? {} : avant), ...f, dates: complet || !avant ? f.dates : avant.dates, id: choix.get(cleFilm(f)) || (avant && avant.id) || null };
    });
    localStorage.setItem(CLE_JOURNAL, JSON.stringify(complet ? neuf : [...neuf, ...ancien.values()]));
  }

  // Films à chercher à la main : introuvables, et doutes non cochés. Gardés d'une fois sur l'autre, avec ceux déjà réglés.
  const CLE_LISTE = 'cinoche-a-chercher';
  const cleFilm = (f) => `${f.nom}|${f.annee}`;
  const lireListe = () => { try { return JSON.parse(localStorage.getItem(CLE_LISTE)) || []; } catch { return []; } };
  const garderListe = (l) => localStorage.setItem(CLE_LISTE, JSON.stringify(l));
  const resteAChercher = () => lireListe().filter((f) => !f.fait);
  function majListe(aChercher) { // nouvel export : il remplace la liste, mais ce qui a été coché le reste
    const faits = new Set(lireListe().filter((f) => f.fait).map(cleFilm));
    garderListe(aChercher.map((f) => ({ nom: f.nom, annee: f.annee, fait: faits.has(cleFilm(f)) })));
  }

  const bibliotheque = async () => (await window.Plus.bibliotheque()).films;
  const fois = (bib, id) => (bib[id] && bib[id].state && bib[id].state.timesWatched) || 0;

  async function rechercher(film) {
    for (let essai = 0; ; essai++) {
      try {
        const r = await fetch(`/catalogues/recherche/${encodeURIComponent(film.nom.slice(0, 150))}.json`);
        if (!r.ok) throw new Error(r.status);
        return associer(film, (await r.json()).films);
      } catch {
        if (essai === 2) return { film, choix: null, erreur: true };
        await attendre(1000 * (essai + 1));
      }
    }
  }

  function montrer(...contenu) {
    if (!boite) return;
    boite.replaceChildren(
      el('div', { className: 'plus-import-tete' }, el('h2', { textContent: 'Importer depuis Letterboxd' }),
        el('button', { type: 'button', className: 'plus-puce', textContent: 'Fermer', onclick: () => boite.close() })),
      ...contenu.flat().filter(Boolean));
  }
  const p = (textContent) => el('p', { textContent });
  const bouton = (textContent, onclick, principal) => el('button', { type: 'button', className: `plus-bouton ${principal ? 'principal' : ''}`, textContent, onclick });

  function avancement(verbe, total) {
    const barre = el('progress', { max: total, value: 0, 'aria-label': verbe });
    const texte = p('');
    montrer(texte, barre, el('div', { className: 'plus-ligne-import' }, bouton('Arrêter', () => { stop = true; })));
    return (n) => { barre.value = n; texte.textContent = `${verbe} : ${n} sur ${total}`; };
  }

  function depart(erreur) {
    const fichier = el('input', { type: 'file', accept: '.zip,.csv', hidden: true, onchange: () => { if (fichier.files[0]) analyser(fichier.files[0]); } });
    const anciens = lireImport();
    montrer(
      erreur && el('p', { className: 'plus-import-erreur', role: 'alert', textContent: erreur }),
      el('ol', {}, ['Va sur letterboxd.com/settings/data et connecte-toi.', 'Clique sur « Export your data ». Un fichier .zip se télécharge.', 'Choisis ce fichier ici, sans le décompresser.'].map((t) => el('li', { textContent: t }))),
      fichier,
      el('div', { className: 'plus-ligne-import' }, bouton('Choisir le fichier', () => fichier.click(), true),
        anciens.length > 0 && bouton(`Annuler l'import (${films(anciens.length)})`, annuler),
        lireVoir().length > 0 && bouton(`Retirer la watchlist (${films(lireVoir().length)})`, retirerVoir),
        lireListe().length > 0 && bouton(`Films à chercher (${resteAChercher().length})`, afficherListe)),
      p('Tu pourras marquer tes films vus, et mettre ta watchlist dans un dossier. Ton fichier reste sur ce PC : seuls les titres sont envoyés au catalogue de Stremio, pour retrouver les films. Rien ne change dans ton compte avant que tu confirmes.'));
  }

  function afficherListe() {
    const liste = lireListe();
    const compte = el('p', { className: 'plus-import-bilan' });
    const maj = () => { const n = resteAChercher().length; compte.textContent = n ? `Encore ${films(n)} à chercher.` : 'Tout est réglé, il ne reste rien à chercher.'; };
    maj();
    montrer(compte,
      p('Clique sur un titre pour le chercher dans Stremio, marque-le comme vu, puis coche-le ici. La liste reste enregistrée.'),
      el('ul', { className: 'plus-a-chercher' }, [...liste].sort((a, b) => !!a.fait - !!b.fait).map((f) => el('li', { className: f.fait ? 'fait' : '' },
        el('input', { type: 'checkbox', checked: !!f.fait, 'aria-label': `${titre(f.nom, f.annee)} : réglé`, onchange: (e) => {
          garderListe(lireListe().map((x) => (cleFilm(x) === cleFilm(f) ? { ...x, fait: e.target.checked } : x)));
          e.target.closest('li').classList.toggle('fait', e.target.checked);
          maj();
        } }),
        lienRecherche(f)))),
      el('div', { className: 'plus-ligne-import' },
        bouton('Copier la liste', async () => {
          try { await navigator.clipboard.writeText(resteAChercher().map((f) => titre(f.nom, f.annee)).join('\n')); message('Liste copiée'); } catch { message('La copie a échoué'); }
        }),
        bouton('Retour', () => (bilan ? afficherBilan() : depart()))));
  }
  const lienRecherche = (f) => el('button', { type: 'button', className: 'plus-lien', textContent: titre(f.nom, f.annee),
    onclick: () => { boite.close(); location.hash = `#/search?search=${encodeURIComponent(f.nom)}`; } });

  async function occuper(tache) {
    if (enCours) return;
    enCours = true; stop = false;
    try { await tache(); } catch (e) { console.error('Cinoche', e); depart("L'import s'est interrompu. Relance-le : les films déjà marqués seront reconnus."); }
    enCours = false;
  }

  const analyser = (fichier) => occuper(async () => {
    let lu;
    try { lu = await lireExport(fichier.name, await fichier.arrayBuffer()); } catch {
      return depart("Ce fichier n'est pas un export Letterboxd. Choisis le .zip téléchargé depuis ton compte.");
    }
    const liste = [...new Map([...lu.vus, ...lu.aVoir].map((f) => [cleFilm(f), f])).values()];
    if (!liste.length) return depart('Cet export ne contient aucun film.');
    const avance = avancement('Recherche des films', liste.length);
    const resultats = new Map();
    let suivant = 0, faits = 0;
    avance(0);
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (suivant < liste.length && !stop) { const f = liste[suivant++]; resultats.set(cleFilm(f), await rechercher(f)); avance(++faits); }
    }));
    if (stop) return depart();
    const bib = await bibliotheque();
    const trier = (demandes, regle) => { // regle : déjà fait dans Stremio
      const r = demandes.map((f) => resultats.get(cleFilm(f))), uniques = new Map();
      for (const x of r) if (x.choix && (!uniques.has(x.choix.id) || x.sur)) uniques.set(x.choix.id, { ...x });
      const trouves = [...uniques.values()], reste = trouves.filter((x) => !regle(x.choix.id));
      return { total: demandes.length, deja: trouves.length - reste.length, surs: reste.filter((x) => x.sur), doutes: reste.filter((x) => !x.sur),
        absents: r.filter((x) => !x.choix && !x.erreur).map((x) => x.film), rates: r.filter((x) => x.erreur).length };
    };
    const ranges = new Set((await window.Plus.dossiers.liste()).flatMap((d) => d.films));
    bilan = { vus: trier(lu.vus, (id) => fois(bib, id)), voir: trier(lu.aVoir, (id) => ranges.has(id)) };
    if (lu.vus.length) {
      garderJournal(lu.journal, lu.complet, new Map([...resultats].filter(([, r]) => r.sur).map(([c, r]) => [c, r.choix.id])));
      majListe([...bilan.vus.absents, ...bilan.vus.doutes.map((d) => d.film)]);
    }
    afficherBilan();
  });

  function afficherBilan(note) {
    const { vus, voir } = bilan;
    const rates = vus.rates + voir.rates;
    // Une partie par liste : ce qui est prêt, ce qui est à confirmer, ce qui n'a pas été trouvé, et son bouton.
    const partie = (b, phrase, question, aide, libelle, action) => {
      const pris = () => [...b.surs, ...b.doutes.filter((d) => d.oui)].map((r) => r.choix);
      const valider = bouton('', () => action(pris()), true);
      const maj = () => { valider.textContent = libelle(pris().length); valider.hidden = !pris().length; };
      maj();
      return el('section', { className: 'plus-partie' }, el('p', { className: 'plus-import-bilan', textContent: phrase }),
        b.doutes.length > 0 && el('details', { open: b.doutes.length < 8 }, el('summary', { textContent: `À vérifier (${b.doutes.length})` }), p(question),
          el('ul', {}, b.doutes.map((d) => el('li', {}, el('label', {},
            el('input', { type: 'checkbox', checked: !!d.oui, onchange: (e) => { d.oui = e.target.checked; maj(); } }),
            el('span', {}, titre(d.film.nom, d.film.annee), el('small', { textContent: titre(d.film.nom, d.film.annee) === titre(d.choix.name, d.choix.releaseInfo)
              ? 'Plusieurs films portent ce titre. Coche si c\'est bien le plus connu.' : `Sur Stremio : ${titre(d.choix.name, d.choix.releaseInfo)}` }))))))),
        b.absents.length > 0 && el('details', {}, el('summary', { textContent: `Introuvables (${b.absents.length})` }), p(aide),
          el('ul', {}, b.absents.map((f) => el('li', {}, lienRecherche(f))))),
        valider);
    };
    montrer(
      note && el('p', { className: 'plus-import-ok', role: 'status', textContent: note }),
      rates > 0 && el('p', { className: 'plus-import-erreur', textContent: `${films(rates)} : la recherche n'a pas répondu. Vérifie ta connexion et choisis le fichier à nouveau.` }),
      vus.total > 0 && partie(vus, `${films(vus.total)} vu${vus.total > 1 ? 's' : ''} dans ton export. ${vus.deja} déjà vu${vus.deja > 1 ? 's' : ''} sur Stremio, ${vus.surs.length} à marquer.`,
        'Coche seulement les films que tu as bien vus. Les autres ne seront pas marqués.',
        'Clique sur un titre pour le chercher toi-même dans Stremio. La liste est enregistrée : tu la retrouveras dans le menu +.',
        (n) => `Marquer ${films(n)} comme vu${n > 1 ? 's' : ''}`, marquer),
      voir.total > 0 && partie(voir, `${films(voir.total)} dans ta watchlist. ${voir.deja} déjà rangé${voir.deja > 1 ? 's' : ''} dans un dossier, ${voir.surs.length} à ajouter.`,
        'Coche seulement les bons films. Les autres ne seront pas ajoutés.', 'Clique sur un titre pour le chercher toi-même dans Stremio.',
        (n) => `Ajouter ${films(n)} au dossier « ${DOSSIER} »`, ajouterVoir),
      el('div', { className: 'plus-ligne-import' }, lireJournal().length > 0 && bouton('Voir mon année en films', () => { boite.close(); window.Plus.ouvrirAnnee(); }),
        bouton('Choisir un autre fichier', () => { bilan = null; depart(); })));
  }

  const marquer = (liste) => occuper(async () => {
    const avance = avancement('Films marqués', liste.length);
    const ids = new Set(lireImport());
    let n = 0;
    avance(0);
    for (const m of liste) {
      if (stop) break;
      if (!fois(await bibliotheque(), m.id)) { // relu à chaque fois : un film vu entre-temps ne doit pas compter dans l'annulation
        ids.add(m.id);
        garderImport([...ids]);
        await window.core.dispatch({ action: 'Ctx', args: { action: 'MetaItemMarkAsWatched', args: { meta_item: m, is_watched: true } } });
      }
      avance(++n);
      await attendre(100); // Stremio envoie chaque film au compte : on ne le bouscule pas
    }
    await attendre(800);
    const bib = await bibliotheque();
    const manques = liste.slice(0, n).filter((m) => !fois(bib, m.id)).length;
    garderImport([...ids].filter((id) => fois(bib, id)));
    const regles = new Map(bilan.vus.doutes.filter((d) => d.oui && fois(bib, d.choix.id)).map((d) => [cleFilm(d.film), d.choix.id]));
    garderListe(lireListe().filter((f) => !regles.has(cleFilm(f)))); // doutes confirmés et enregistrés : plus rien à chercher
    localStorage.setItem(CLE_JOURNAL, JSON.stringify(lireJournal().map((f) => ({ ...f, id: f.id || regles.get(cleFilm(f)) || null }))));
    finir(bilan.vus, (id) => fois(bib, id), n - manques, manques, (k) => `${films(k)} marqué${k > 1 ? 's' : ''} comme vu${k > 1 ? 's' : ''}.`);
  });

  const ajouterVoir = (liste) => occuper(async () => {
    const avance = avancement('Films ajoutés', liste.length);
    const ids = new Set(lireVoir());
    let n = 0;
    avance(0);
    for (const m of liste) {
      if (stop) break;
      const f = (await bibliotheque())[m.id];
      if (!f || f.removed) { // déjà dans la bibliothèque : on le range seulement, et « Retirer la watchlist » n'y touchera pas
        ids.add(m.id);
        garderVoir([...ids]);
        await window.core.dispatch({ action: 'Ctx', args: { action: 'AddToLibrary', args: m } });
        await attendre(100);
      }
      avance(++n);
    }
    await attendre(800);
    const bib = await bibliotheque(), present = (id) => !!bib[id] && !bib[id].removed;
    garderVoir([...ids].filter(present));
    await window.Plus.dossiers.ajouter(DOSSIER, liste.slice(0, n).map((m) => m.id));
    const manques = liste.slice(0, n).filter((m) => !present(m.id)).length;
    finir(bilan.voir, present, n - manques, manques, (k) => `${films(k)} dans le dossier « ${DOSSIER} » de ta bibliothèque.`);
  });

  function finir(b, regle, n, manques, phrase) {
    const avant = b.surs.length + b.doutes.length;
    for (const k of ['surs', 'doutes']) b[k] = b[k].filter((d) => (k === 'doutes' && !d.oui) || !regle(d.choix.id));
    b.deja += avant - b.surs.length - b.doutes.length;
    afficherBilan([phrase(n), stop && 'Arrêté en route : relance avec le même bouton pour continuer.', manques > 0 && `Stremio n'a pas enregistré ${films(manques)}, réessaie.`].filter(Boolean).join(' '));
  }

  const retirerVoir = () => occuper(async () => {
    const ids = lireVoir();
    const avance = avancement('Films retirés', ids.length);
    let n = 0;
    const retires = [];
    avance(0);
    while (n < ids.length && !stop) {
      const id = ids[n], f = (await bibliotheque())[id];
      if (f && !f.removed && !fois({ [id]: f }, id) && !(f.state && f.state.timeOffset)) { // commencé ou vu depuis : on le garde
        await window.core.dispatch({ action: 'Ctx', args: { action: 'RemoveFromLibrary', args: id } });
        retires.push(id);
        await attendre(100);
      }
      avance(++n);
      garderVoir(ids.slice(n));
    }
    await window.Plus.dossiers.oublier(DOSSIER, retires);
    bilan = null;
    message(`${films(retires.length)} retiré${retires.length > 1 ? 's' : ''} de la bibliothèque`);
    depart();
  });

  const annuler = () => occuper(async () => {
    const ids = lireImport();
    const avance = avancement('Films remis en non vu', ids.length);
    let n = 0;
    avance(0);
    while (n < ids.length && !stop) {
      const id = ids[n];
      // Plus d'une fois : regardé pour de vrai depuis l'import, on n'y touche pas.
      if (fois(await bibliotheque(), id) === 1) {
        await window.core.dispatch({ action: 'Ctx', args: { action: 'LibraryItemMarkAsWatched', args: { id, is_watched: false } } });
      }
      avance(++n);
      garderImport(ids.slice(n));
      await attendre(100);
    }
    bilan = null;
    message(stop ? 'Annulation arrêtée' : 'Import annulé');
    depart();
  });

  function ouvrir(surListe) {
    if (boite) return;
    boite = el('dialog', { className: 'plus-panneau plus-import', 'aria-label': 'Importer depuis Letterboxd',
      onclose: () => { stop = true; boite.remove(); boite = null; } });
    // Stremio écoute le clavier sur toute la page : flèches et Échap ne doivent agir que dans la fenêtre.
    boite.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(boite);
    boite.showModal();
    if (enCours) montrer(p("L'arrêt précédent se termine. Ferme et rouvre dans un instant."));
    else if (surListe) afficherListe(); else if (bilan) afficherBilan(); else depart();
  }
  window.Plus.ouvrirImport = () => ouvrir(false);
  window.Plus.filmsAChercher = { nombre: () => resteAChercher().length, ouvrir: () => ouvrir(true) };
})();
