// Trois boutons ronds en haut à gauche (quitter, réduire, agrandir), et le haut de la page pour déplacer la fenêtre.
(function () {
  'use strict';
  const { el, message } = window.Plus;
  const coque = window.chrome && window.chrome.webview;
  if (!coque || window.Plus.LINUX) return; // simple navigateur : pas de fenêtre à piloter. Linux : la fenêtre a déjà sa barre et ses boutons
  const dire = (...args) => coque.postMessage(JSON.stringify({ id: 1, type: 6, args }));
  const demander = (ordre) => fetch(`/__plus/fenetre/${ordre}`, { method: 'POST' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); });

  async function piloter(ordre) {
    try {
      const r = await demander(ordre);
      if (r === 'plein') dire('win-set-visibility', { fullscreen: false });
      else if (r !== 'ok') throw new Error(r);
    } catch (e) { console.error('Cinoche fenêtre', e); message("La fenêtre n'a pas répondu"); }
  }
  const bouton = (classe, nom, onclick) => el('button', { type: 'button', className: classe, title: nom, 'aria-label': nom,
    onclick: (e) => { e.currentTarget.blur(); onclick(); } });
  const barre = el('div', { className: 'plus-fenetre', role: 'group', 'aria-label': 'Fenêtre' },
    bouton('rouge', 'Quitter', () => dire('quit')),
    bouton('orange', 'Réduire', () => piloter('reduire')),
    bouton('vert', 'Agrandir ou rétablir', () => piloter('agrandir')));
  document.body.append(barre);

  // Le haut de la page sert de barre de titre : glisser déplace la fenêtre, double-cliquer l'agrandit.
  const ACTIF = 'a, button, [class*="button-container-"], input, textarea, select, label, summary, [role="button"], [role="slider"], [contenteditable="true"], [tabindex]:not([tabindex="-1"]), dialog, .plus-panneau, .plus-etagere';
  const hauteur = () => { const n = window.Plus.chercher(document, 'horizontal-nav-bar-container').find((x) => x.offsetHeight); return n ? Math.min(n.getBoundingClientRect().bottom, 120) : 60; };
  const surLeHaut = (e) => e.button === 0 && e.clientY <= hauteur() && e.target instanceof Element && !e.target.closest(ACTIF);
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  async function deplacer() {
    try {
      let r = await demander('deplacer');
      if (r === 'plein') { // on sort du plein écran, puis la fenêtre suit la souris si elle est toujours tenue
        dire('win-set-visibility', { fullscreen: false });
        await attendre(200);
        r = await demander('deplacer');
      }
      if (r !== 'ok') throw new Error(r);
    } catch (e) { console.error('Cinoche fenêtre', e); message("La fenêtre n'a pas répondu"); }
  }
  let prise = null;
  window.addEventListener('pointerdown', (e) => { prise = surLeHaut(e) ? { x: e.clientX, y: e.clientY } : null; }, true);
  window.addEventListener('pointerup', () => { prise = null; }, true);
  window.addEventListener('dragstart', (e) => { if (prise) e.preventDefault(); }, true);
  window.addEventListener('pointermove', (e) => {
    if (!prise) return;
    if (!(e.buttons & 1)) { prise = null; return; }
    if (Math.hypot(e.clientX - prise.x, e.clientY - prise.y) < 4) return; // un simple clic reste un clic
    prise = null;
    deplacer();
  }, true);
  window.addEventListener('dblclick', (e) => { if (surLeHaut(e) && !location.hash.startsWith('#/player')) piloter('agrandir'); });
  // Réveille l'assistant dès que la souris passe en haut, pour que le premier déplacement parte sans attendre.
  window.addEventListener('mousemove', function reveil(e) {
    if (e.clientY > 120) return;
    window.removeEventListener('mousemove', reveil);
    demander('pret').catch(() => {});
  }, { passive: true });

  // Pas de boutons sur le lecteur : rien ne doit gêner la vidéo.
  const placer = () => { barre.hidden = location.hash.startsWith('#/player'); };
  window.addEventListener('hashchange', placer);
  placer();
})();