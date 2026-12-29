// Découvrir : afficher ou masquer ce qui est déjà vu. Le masquage lui-même est dans style.css, à partir de l'icône « vu » de Stremio.
(function () {
  'use strict';
  const { reglages, regler, el, aClasse, chercher, surveiller, surChangement, message } = window.Plus;
  const OEIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" stroke-width="1.8"/><path class="barre" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M4 4l16 16"/></svg>';
  const estVu = (carte) => chercher(carte, 'watched-icon-layer').length > 0;
  let dernierChoisi = null;

  function placerBouton(page, nbVus) {
    // À côté des menus et pas parmi eux : Stremio cache tout ce qui arrive en quatrième position.
    const barre = chercher(page, 'selectable-inputs-container')[0];
    if (!barre) return;
    let b = barre.querySelector('.plus-vus');
    if (aClasse(barre, 'epg-inputs')) { if (b) b.remove(); return; } // grille des chaînes de télé
    if (!b) {
      b = el('button', { type: 'button', className: 'plus-vus', onclick: () => regler({ vusMasques: !reglages.vusMasques }) });
      b.innerHTML = OEIL;
      b.append(el('span', {}));
      barre.append(b);
    }
    const texte = reglages.vusMasques ? `Afficher les vus${nbVus ? ` (${nbVus})` : ''}` : 'Masquer les vus';
    if (b.lastElementChild.textContent !== texte) b.lastElementChild.textContent = texte;
    b.title = texte; // le texte disparaît quand la place manque
    b.setAttribute('aria-label', texte);
    b.classList.toggle('actif', reglages.vusMasques);
  }

  // Le volet de droite montre le film choisi : s'il vient d'être masqué, on passe au suivant encore visible.
  function changerChoix(cartes) {
    const i = cartes.findIndex((c) => c.classList.contains('selected'));
    if (i < 0) return;
    const lien = (c) => c.querySelector('a[data-index]');
    if (!estVu(cartes[i])) { dernierChoisi = lien(cartes[i]) && lien(cartes[i]).href; return; }
    const suivant = cartes.slice(i + 1).find((c) => !estVu(c)) || cartes.slice(0, i).reverse().find((c) => !estVu(c));
    if (!suivant || !lien(suivant)) return;
    if (lien(cartes[i]) && lien(cartes[i]).href === dernierChoisi) message(`${lien(cartes[i]).title} est vu : masqué de la liste`);
    lien(suivant).dispatchEvent(new FocusEvent('focusin', { bubbles: true })); // choisit la carte sans voler le curseur
  }

  async function direVide(grille, vide) {
    let mot = grille.parentElement.querySelector('.plus-tout-vu');
    if (vide) {
      const etat = await window.core.getState('discover');
      vide = !(etat && etat.selectable && etat.selectable.nextPage) && grille.isConnected;
      mot = grille.isConnected ? grille.parentElement.querySelector('.plus-tout-vu') : null;
    }
    if (vide && !mot) grille.after(el('p', { className: 'plus-tout-vu', textContent: 'Tu as déjà tout vu ici. Choisis un autre catalogue, ou affiche les vus.' }));
    else if (!vide && mot) mot.remove();
  }

  function actualiser() {
    document.documentElement.dataset.plusVus = reglages.vusMasques ? 'masques' : 'affiches';
    if (!location.hash.startsWith('#/discover')) return;
    const page = chercher(document, 'discover-container')[0];
    const grille = page && chercher(page, 'meta-items-container')[0];
    const cartes = grille ? chercher(grille, 'meta-item-container') : [];
    if (!page) return;
    const vus = cartes.filter(estVu).length;
    placerBouton(page, vus);
    if (!cartes.length) return;
    direVide(grille, reglages.vusMasques && vus === cartes.length).catch(() => {});
    if (!reglages.vusMasques) { dernierChoisi = null; return; }
    changerChoix(cartes);
    // Stremio charge la suite quand on arrive en bas : s'il ne reste presque rien d'affiché, on le lui signale.
    if (grille.scrollHeight <= grille.clientHeight + 400) grille.dispatchEvent(new Event('scroll', { bubbles: true }));
  }
  surChangement(actualiser);
  surveiller(actualiser);
})();
