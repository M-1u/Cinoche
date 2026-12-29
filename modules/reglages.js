// Bouton « + » du menu de gauche : catalogues et options. L'apparence se règle dans design.js.
(function () {
  'use strict';
  const { reglages, regler, el, chercher, surveiller, surChangement } = window.Plus;
  const MANIFESTE = `${location.origin}/catalogues/manifest.json`;
  let panneau = null;

  const choix = (nom, valeurs, cle) => el('div', { className: 'plus-reglage', role: 'group', 'aria-label': nom },
    el('span', { className: 'plus-nom', textContent: nom }),
    el('div', { className: 'plus-puces' }, valeurs.map(([v, t]) => el('button', { type: 'button', textContent: t,
      className: `plus-puce ${reglages[cle] === v ? 'voulu' : ''}`, 'aria-pressed': reglages[cle] === v, onclick: () => regler({ [cle]: v }) }))));

  function dessiner() {
    if (!panneau) return;
    const libelle = panneau.contains(document.activeElement) && document.activeElement.textContent;
    panneau.replaceChildren(
      el('h2', { textContent: 'Cinoche' }),
      el('p', { className: 'plus-aide', textContent: 'Basé sur Stremio' }),
      choix("Passer l'intro tout seul", [[false, 'Non'], [true, 'Oui']], 'passerIntro'),
      el('div', { className: 'plus-reglage' },
        el('span', { className: 'plus-nom', textContent: 'Catalogues sur mesure' }),
        el('p', { textContent: "Huit rangées en plus dans l'accueil et Découvrir. Stremio te demandera de confirmer l'installation." }),
        el('button', { type: 'button', className: 'plus-bouton', textContent: 'Installer les catalogues',
          onclick: () => { ouvrir(false); location.hash = `#/addons?addon=${encodeURIComponent(MANIFESTE)}`; } })),
      el('div', { className: 'plus-reglage' },
        el('span', { className: 'plus-nom', textContent: 'Letterboxd' }),
        el('p', { textContent: 'Récupère tes films vus, et ta watchlist dans un dossier.' }),
        el('button', { type: 'button', className: 'plus-bouton', textContent: 'Importer depuis Letterboxd',
          onclick: () => { ouvrir(false); window.Plus.ouvrirImport(); } }),
        window.Plus.filmsAChercher.nombre() > 0 && el('button', { type: 'button', className: 'plus-bouton', textContent: `Films à chercher (${window.Plus.filmsAChercher.nombre()})`,
          onclick: () => { ouvrir(false); window.Plus.filmsAChercher.ouvrir(); } })),
      el('div', { className: 'plus-reglage' },
        el('span', { className: 'plus-nom', textContent: 'Mes films' }),
        el('div', { className: 'plus-puces' },
          el('button', { type: 'button', className: 'plus-bouton', textContent: 'Mon année en films', onclick: () => { ouvrir(false); window.Plus.ouvrirAnnee(); } }),
          el('button', { type: 'button', className: 'plus-bouton', textContent: 'Sauvegarde', onclick: () => { ouvrir(false); window.Plus.ouvrirSauvegarde(); } }),
          el('button', { type: 'button', className: 'plus-bouton', textContent: 'Vider la bibliothèque', onclick: () => { ouvrir(false); window.Plus.ouvrirVider(); } }))),
      el('p', { className: 'plus-aide', textContent: 'Pendant une vidéo : P ouvre Lecteur+, Z zoome, B crée une boucle, J et K décalent le son, O assombrit.' }),
      el('p', { className: 'plus-aide', textContent: "Cinoche n'est pas un nouveau lecteur : l'application, la lecture, le compte et les add-ons viennent de Stremio. Cinoche y ajoute son style et ses fonctions. Projet non officiel, sans lien avec l'équipe de Stremio." }));
    if (libelle) { const b = [...panneau.querySelectorAll('button')].find((x) => x.textContent === libelle); if (b) b.focus(); }
  }
  function ouvrir(oui = !panneau) {
    if (panneau) { panneau.remove(); panneau = null; }
    if (oui) {
      panneau = el('div', { className: 'plus-panneau plus-menu', role: 'dialog', 'aria-label': 'Cinoche' });
      document.body.append(panneau);
      dessiner();
      panneau.querySelector('button').focus();
    }
  }
  document.addEventListener('mousedown', (e) => {
    if (panneau && !panneau.contains(e.target) && !e.target.closest('.plus-plus')) ouvrir(false);
  });
  document.addEventListener('keydown', (e) => { if (panneau && e.key === 'Escape') { e.stopImmediatePropagation(); ouvrir(false); } }, true);
  window.addEventListener('hashchange', () => ouvrir(false));

  surChangement(dessiner);
  surveiller(() => {
    for (const menu of chercher(document, 'vertical-nav-bar-container')) {
      if (!menu.querySelector('.plus-plus')) {
        menu.append(el('button', { type: 'button', className: 'plus-entree plus-plus', title: 'Réglages Cinoche', 'aria-label': 'Réglages Cinoche', textContent: '+', onclick: () => ouvrir() }));
      }
    }
  });
})();
