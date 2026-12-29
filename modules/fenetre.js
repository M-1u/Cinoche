// Trois boutons ronds en haut à gauche (quitter, réduire, agrandir), et le haut de la page pour déplacer la fenêtre.
(function () {
  'use strict';
  const { el, message } = window.Plus;
  const coque = window.chrome && window.chrome.webview;
  if (!coque) return; // dans un simple navigateur, il n'y a pas de fenêtre à piloter
  const dire = (...args) => coque.postMessage(JSON.stringify({ id: 1, args }));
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

  // Pendant une vidéo, les boutons disparaissent quand la souris ne bouge plus.
  let minuterie;
  function montrer() {
    barre.classList.remove('cache');
    clearTimeout(minuterie);
    if (location.hash.startsWith('#/player')) minuterie = setTimeout(() => barre.classList.add('cache'), 2500);
  }
  window.addEventListener('mousemove', montrer, { passive: true });
  window.addEventListener('hashchange', montrer);
  montrer();
})();