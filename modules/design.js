// Onglet « Design » du menu de gauche : chaque réglage se voit tout de suite sur la page à côté.
(function () {
  'use strict';
  const { LINUX, stremio, message, DESIGN, reglages, regler, el, chercher, surveiller, surChangement } = window.Plus;
  const OUI_NON = [[true, 'Oui'], [false, 'Non']];
  // [couleur du fond, couleur d'accent] : pour les pastilles seulement, les vraies valeurs sont dans style.css.
  const THEMES = [['velours', 'Velours', '#421529', '#ffc24b'], ['encre', 'Encre', '#262852', '#ff9fb0'], ['ocean', 'Océan', '#0d2430', '#3fa7c9'],
    ['foret', 'Forêt', '#16241a', '#7fae5a'], ['cinema', 'Cuivre', '#17130f', '#d9813f'], ['origine', 'Stremio', '#2a2843', '#7b5bf5'], ['perso', 'À moi', null, null]];
  // Les réglages avec lire/ecrire appartiennent à Stremio : on les lui demande au lieu d'en garder une copie.
  const spot = () => (stremio.actuels && stremio.actuels.boardSpotlight) || {};
  const reglerSpot = (modif) => stremio.regler((s) => ({ boardSpotlight: { ...s.boardSpotlight, ...modif } }));
  // Pour ajouter un réglage à nous : une clé dans DESIGN (commun.js), une ligne ici, une règle [data-plus-…] dans style.css.
  const SECTIONS = [
    ['Couleurs', [{ type: 'themes' },
      { type: 'couleur', cle: 'couleurFond', nom: 'Fond', si: () => reglages.theme === 'perso' },
      { type: 'couleur', cle: 'couleurAccent', nom: 'Accent', si: () => reglages.theme === 'perso', aide: 'Le fond est assombri si besoin, pour que le texte reste lisible.' }]],
    ['Écriture', [
      { cle: 'titres', nom: 'Titres', valeurs: [['moderne', 'Moderne'], ['douce', 'Douce'], ['livre', 'Livre'], ['stremio', 'Stremio']], police: true },
      { cle: 'textes', nom: 'Textes', valeurs: [['stremio', 'Stremio'], ['windows', LINUX ? 'Système' : 'Windows'], ['livre', 'Livre']], police: true }]],
    ['Accueil', [
      { nom: 'Spotlight', valeurs: OUI_NON, lire: () => !!spot().enabled, ecrire: (v) => reglerSpot({ enabled: v }) },
      { type: 'lien', nom: 'Choisir mes catalogues', vers: '#/settings', aide: 'Dans les Paramètres de Stremio : Interface, puis « Spotlight ».', si: () => !!spot().enabled },
      { nom: "Garder aussi leurs rangées sur l'accueil", valeurs: OUI_NON, si: () => !!spot().enabled, lire: () => spot().showCatalogRows !== false, ecrire: (v) => reglerSpot({ showCatalogRows: v }) },
      { cle: 'cycle', nom: 'Cycle', valeurs: OUI_NON }]],
    ["Page d'un film", [
      { cle: 'fiche', nom: 'Disposition', valeurs: [['groupee', 'Comme Spotlight'], ['origine', 'Stremio']] },
      { cle: 'regarder', nom: 'Bouton « Regarder »', valeurs: OUI_NON },
      { cle: 'flux', nom: 'Liste des flux', valeurs: [['detailles', 'Détaillée'], ['simples', 'Stremio']] },
      { cle: 'fichier', nom: 'Nom du fichier', valeurs: [['court', 'Une ligne'], ['complet', 'Entier'], ['cache', 'Masqué']], si: () => reglages.flux === 'detailles' }]],
    ['Affiches', [
      { cle: 'affiches', nom: 'Taille', valeurs: [['normales', 'Normales'], ['grandes', 'Grandes'], ['geantes', 'Géantes']] },
      { cle: 'coins', nom: 'Coins', valeurs: [['nets', 'Nets'], ['doux', 'Doux'], ['ronds', 'Ronds']] },
      { cle: 'noms', nom: 'Titre sous les affiches', valeurs: OUI_NON },
      { cle: 'survol', nom: "Agrandir l'affiche sous la souris", valeurs: OUI_NON }]],
    ['Fenêtre', [
      { nom: 'Zoom', valeurs: [75, 100, 125, 150, 175].map((v) => [v, `${v} %`]), lire: () => (stremio.actuels || {}).interfaceScale, ecrire: (v) => stremio.regler(() => ({ interfaceScale: v })) },
      { cle: 'libelles', nom: 'Noms dans le menu de gauche', valeurs: OUI_NON },
      { cle: 'ronds', nom: 'Boutons rouge, orange et vert', valeurs: OUI_NON, si: () => !LINUX },
      { cle: 'saison', nom: 'Décorations de saison', valeurs: OUI_NON }]],
  ];
  let volet = null, majs = [], avant = null;

  const puce = (r, v, enfants, props = {}) => {
    const lire = r.lire || (() => reglages[r.cle]);
    const ecrire = async () => {
      try { await (r.ecrire ? r.ecrire(v) : regler({ [r.cle]: v })); } catch (e) { console.error('Cinoche design', e); message("Ce réglage n'a pas pu être changé"); }
    };
    const b = el('button', { type: 'button', className: 'plus-puce', onclick: ecrire, ...props }, enfants);
    majs.push(() => { const oui = lire() === v; b.classList.toggle('voulu', oui); b.setAttribute('aria-pressed', oui); });
    return b;
  };
  function ligne(r) {
    let e;
    if (r.type === 'themes') {
      e = el('div', { className: 'plus-themes', role: 'group', 'aria-label': 'Couleurs' }, THEMES.map(([v, nom, fond, accent]) => {
        const p = el('i', {});
        majs.push(() => { p.style.background = `linear-gradient(135deg, ${fond || reglages.couleurFond} 55%, ${accent || reglages.couleurAccent} 55%)`; });
        return puce({ cle: 'theme' }, v, [p, nom]);
      }));
    } else if (r.type === 'couleur') {
      const c = el('input', { type: 'color', 'aria-label': r.nom, oninput: () => regler({ [r.cle]: c.value }) });
      majs.push(() => { if (c.value !== reglages[r.cle]) c.value = reglages[r.cle]; });
      e = el('div', { className: 'plus-reglage' }, el('label', { className: 'plus-couleur' }, c, r.nom), r.aide ? el('p', { textContent: r.aide }) : null);
    } else if (r.type === 'lien') {
      e = el('div', { className: 'plus-reglage' }, el('a', { className: 'plus-bouton', href: r.vers, textContent: r.nom }), el('p', { textContent: r.aide }));
    } else {
      e = el('div', { className: 'plus-reglage', role: 'group', 'aria-label': r.nom }, el('span', { className: 'plus-nom', textContent: r.nom }),
        el('div', { className: 'plus-puces' }, r.valeurs.map(([v, t]) => puce(r, v, [t], r.police ? { 'data-police': `${r.cle}-${v}` } : {}))));
    }
    if (r.si) majs.push(() => { e.hidden = !r.si(); });
    return e;
  }
  const mettreAJour = () => { if (volet) majs.forEach((f) => f()); };

  function ouvrir(oui = !volet) {
    if (volet) { volet.remove(); volet = null; majs = []; }
    document.documentElement.toggleAttribute('data-plus-volet', oui);
    if (oui) {
      const zero = el('button', { type: 'button', className: 'plus-bouton', onclick: () => {
        if (avant) { const a = avant; avant = null; regler(a); return; }
        const garde = Object.fromEntries(Object.keys(DESIGN).map((k) => [k, reglages[k]]));
        regler({ ...DESIGN });
        avant = garde;
        mettreAJour();
      } });
      majs.push(() => { zero.textContent = avant ? 'Reprendre mon style' : 'Revenir au style de départ'; });
      volet = el('aside', { className: 'plus-panneau plus-design', 'aria-label': 'Design' },
        el('div', { className: 'plus-tete' }, el('h2', { textContent: 'Design' }), el('button', { type: 'button', className: 'plus-bouton', textContent: 'Fermer', onclick: () => ouvrir(false) })),
        SECTIONS.map(([nom, reglagesDe]) => el('section', { 'data-nom': nom }, el('h3', { textContent: nom }), reglagesDe.map(ligne))), zero);
      document.body.append(volet);
      mettreAJour();
      stremio.lire().then(mettreAJour, () => {});
      placerVolet();
      if (surFiche()) volet.querySelector(`[data-nom="Page d'un film"]`).scrollIntoView();
    }
    for (const b of document.querySelectorAll('.plus-onglet')) b.setAttribute('aria-expanded', oui);
  }

  const surFiche = () => location.hash.startsWith('#/detail/');
  const placerVolet = () => volet.classList.toggle('sur-fiche', surFiche());
  const PINCEAU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.7 3.3a1.9 1.9 0 0 0-2.7 0l-8.2 8.5 2.4 2.4L20.7 6a1.9 1.9 0 0 0 0-2.7ZM8.4 13.1c-2 0-3.4 1.5-3.4 3.4 0 1.5-1 2.3-2 2.6 1 1.2 2.7 1.9 4.4 1.9 2.6 0 4.5-1.8 4.5-4.2Z"/></svg><span>Design</span>';

  surChangement(() => { avant = null; mettreAJour(); });
  document.addEventListener('keydown', (e) => {
    if (volet && e.key === 'Escape' && volet.contains(document.activeElement)) { e.stopImmediatePropagation(); ouvrir(false); const o = document.querySelector('.plus-onglet'); if (o) o.focus(); }
  }, true);
  surveiller(() => {
    const menus = chercher(document, 'vertical-nav-bar-container');
    for (const menu of menus) {
      if (menu.querySelector('.plus-onglet')) continue;
      const b = el('button', { type: 'button', className: 'plus-entree plus-onglet', title: 'Design', 'aria-expanded': !!volet, onclick: () => ouvrir() });
      b.innerHTML = PINCEAU;
      const onglets = chercher(menu, 'nav-tab-button-container');
      if (onglets.length) onglets[onglets.length - 1].after(b); else menu.append(b);
    }
    // Page d'un film : pas de menu de gauche, le pinceau va dans la barre du haut.
    for (const boutons of chercher(document, 'details').flatMap((p) => chercher(p, 'buttons-container'))) {
      if (boutons.querySelector('.plus-onglet') || !surFiche()) continue;
      const b = el('button', { type: 'button', className: 'plus-entree plus-onglet', title: 'Design', 'aria-expanded': !!volet, onclick: () => ouvrir() });
      b.innerHTML = PINCEAU;
      boutons.prepend(b);
    }
    if (volet) placerVolet();
    if (volet && !surFiche() && !menus.some((x) => x.offsetParent)) ouvrir(false); // lecteur
  });
})();