// Page d'un film ou d'un épisode : bouton « Regarder » et image de fond en grande taille.
(function () {
  'use strict';
  const { reglages, el, chercher, surveiller, surChangement } = window.Plus;

  // Le bouton lance le flux choisi par flux.js et dit lequel, pour qu'on ne parte pas à l'aveugle.
  function placerBouton(actions) {
    const ancien = actions.querySelector(':scope > .plus-regarder');
    const choix = reglages.regarder && !chercher(actions, 'primary').length && window.Plus.fluxChoisi && window.Plus.fluxChoisi();
    if (!choix) { if (ancien) ancien.remove(); return; }
    const b = ancien || el('button', { type: 'button', className: 'plus-regarder', onclick: () => {
      const c = window.Plus.fluxChoisi();
      if (c) c.ligne.click();
    } }, el('b', { textContent: 'Regarder' }), el('span', {}));
    if (b.lastElementChild.textContent !== choix.resume) b.lastElementChild.textContent = choix.resume;
    if (!ancien) actions.append(b);
  }

  function agrandirFond(page) {
    const image = chercher(page, 'background').flatMap((f) => [...f.querySelectorAll('img')])[0];
    const petite = image && image.getAttribute('src');
    if (!petite || !petite.includes('/background/medium/') || image.dataset.plusVue === petite) return;
    image.dataset.plusVue = petite;
    const grande = new Image();
    grande.src = petite.replace('/background/medium/', '/background/large/');
    // Entre-temps, on a pu changer de film.
    grande.decode().then(() => { if (image.getAttribute('src') === petite) image.src = grande.src; }, () => {});
  }

  function actualiser() {
    if (!location.hash.startsWith('#/detail/')) return;
    for (const page of chercher(document, 'details')) {
      const actions = chercher(page, 'hero').flatMap((h) => chercher(h, 'actions'))[0];
      if (!actions) continue;
      agrandirFond(page);
      placerBouton(actions);
    }
  }
  surChangement(actualiser);
  surveiller(actualiser);
})();
