// Page d'accueil : Spotlight (l'affiche de Stremio) activé de base, puis le cycle d'une personne.
(function () {
  'use strict';
  const { stremio, reglages, regler, el, chercher, surveiller, surChangement } = window.Plus;
  const GENRES = { Action: 'Action', Adventure: 'Aventure', Animation: 'Animation', Biography: 'Biographie', Comedy: 'Comédie', Crime: 'Policier',
    Documentary: 'Documentaire', Drama: 'Drame', Family: 'Famille', Fantasy: 'Fantastique', History: 'Histoire', Horror: 'Horreur', Music: 'Musique',
    Musical: 'Comédie musicale', Mystery: 'Mystère', Romance: 'Romance', 'Sci-Fi': 'Science-fiction', Sport: 'Sport', Thriller: 'Thriller', War: 'Guerre', Western: 'Western' };
  const genres = (m, n) => (m.genres || []).slice(0, n).map((g) => GENRES[g] || g).join(', ');
  const lien = (m) => `#/detail/${m.type}/${m.id}${m.type === 'movie' ? `/${m.id}` : ''}`;
  function duree(t) {
    const n = parseInt(t, 10);
    return !n || /h/.test(t) ? t || '' : n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, '0')}`;
  }

  let hommage = null, demande = false, cycle = null;

  // Tirage au sort des cycles, comme un paquet de cartes : personne ne revient avant que tout le monde soit passé,
  // même après avoir relancé Stremio.
  const PAQUET = 'cinoche-cycles';
  async function tirerHommage() {
    let p;
    try { p = JSON.parse(localStorage.getItem(PAQUET)); } catch { /* paquet illisible : on en refait un */ }
    if (!p || !Array.isArray(p.vus)) p = { vus: [], total: 50 };
    let reste = [...Array(p.total).keys()].filter((n) => !p.vus.includes(n));
    if (!reste.length) { const dernier = p.vus[p.vus.length - 1]; p.vus = [dernier]; reste = [...Array(p.total).keys()].filter((n) => n !== dernier); }
    const n = reste[Math.floor(Math.random() * reste.length)];
    const r = await fetch(`/catalogues/hommage/${n}.json`);
    const h = r.ok && (await r.json()).hommage;
    if (!h) throw new Error('cycle vide');
    p.vus = [...new Set([...p.vus, n, h.rang])]; // h.rang diffère de n si la personne tirée avait trop peu de films
    p.total = h.total;
    localStorage.setItem(PAQUET, JSON.stringify(p));
    return h;
  }

  function charger() {
    if (demande) return;
    demande = true;
    tirerHommage().then((h) => { hommage = h; placer(); })
      .catch((e) => { console.error('Cinoche accueil', e); setTimeout(() => { demande = false; }, 30000); });
  }

  // Une seule fois : ensuite, si on coupe Spotlight, il reste coupé.
  let activation = false;
  async function activerSpotlight() {
    if (activation || reglages.spotlightActive) return;
    activation = true;
    try {
      await stremio.regler((s) => ({ boardSpotlight: { ...s.boardSpotlight, enabled: true } }));
      regler({ spotlightActive: true });
    } catch (e) { activation = false; console.error('Cinoche spotlight', e); }
  }
  // Les films se chevauchent comme des cartes, chacun à sa taille finale. Ouvrir une carte ne fait que glisser
  // les suivantes (transform) : rien n'est redimensionné, donc l'animation reste fluide.
  function creerCycle() {
    const { nom } = hommage;
    const films = [...hommage.films].filter((m) => m.background).sort((a, b) => b.imdbRating - a.imdbRating).slice(0, 14)
      .sort((a, b) => parseInt(a.releaseInfo, 10) - parseInt(b.releaseInfo, 10));
    const ans = films.map((m) => parseInt(m.releaseInfo, 10));
    const autre = el('button', { type: 'button', className: 'plus-action', textContent: "Voir quelqu'un d'autre", onclick: async () => {
      autre.disabled = true;
      autre.textContent = 'Chargement…';
      try {
        hommage = await tirerHommage();
        const ancien = cycle;
        creerCycle();
        ancien.replaceWith(cycle);
        cycle.querySelector('.plus-action').focus({ preventScroll: true });
      } catch (e) { autre.disabled = false; autre.textContent = 'Réessayer'; }
    } });
    const meilleur = films.reduce((b, m, i) => (+m.imdbRating > +films[b].imdbRating ? i : b), 0);
    let attente;
    const ouvrir = (n) => [...etagere.children].forEach((x, i) => { x.classList.toggle('ouvert', i === n); x.classList.toggle('apres', i > n); });
    const etagere = el('ul', { className: 'plus-etagere', style: '--n: ' + films.length }, films.map((m, i) => {
      const li = el('li', { style: '--i: ' + i }, el('a', { href: lien(m), 'aria-label': `${m.name}, ${ans[i]}` },
        el('img', { src: m.background, alt: '', loading: 'lazy' }),
        el('span', { className: 'plus-tranche', textContent: m.name }),
        el('span', { className: 'plus-jaquette' }, el('b', { textContent: m.name }), el('span', { textContent: [ans[i], duree(m.runtime), genres(m, 1).toLowerCase()].filter(Boolean).join(', ') }))));
      // Court délai : balayer la rangée d'un geste n'ouvre pas chaque film au passage.
      li.addEventListener('mouseenter', () => { clearTimeout(attente); attente = setTimeout(() => ouvrir(i), 70); });
      li.addEventListener('focusin', () => ouvrir(i));
      return li;
    }));
    etagere.addEventListener('mouseleave', () => clearTimeout(attente));
    ouvrir(meilleur);
    cycle = el('section', { className: 'plus-cycle', 'aria-label': `Cycle ${nom}` },
      el('div', { className: 'plus-entete' }, el('div', {}, el('h2', { textContent: `Cycle ${nom}` }),
        el('p', { textContent: `${films.length} films, de ${ans[0]} à ${ans[ans.length - 1]}` })), autre), etagere);
  }

  function placer() {
    const accueil = chercher(document, 'board-container')[0];
    if (!accueil) return;
    activerSpotlight();
    if (!reglages.cycle) { if (cycle) cycle.remove(); return; }
    charger();
    const contenu = chercher(accueil, 'board-content')[0];
    if (!contenu || !hommage) return;
    if (!cycle) creerCycle();
    // Le cycle vient après « Continuer à regarder ». Sous Spotlight, il laisse passer la première rangée, que Stremio fait remonter sur l'image.
    const spotlight = chercher(contenu, 'board-spotlight')[0];
    const avant = chercher(contenu, 'continue-watching-row')[0] || (spotlight ? [...contenu.children].find((x) => x !== cycle && x !== spotlight) : null);
    if (spotlight && !avant) return;
    if (avant ? avant.nextElementSibling === cycle : contenu.firstElementChild === cycle) return;
    if (avant) avant.after(cycle); else contenu.prepend(cycle);
  }
  surChangement(placer);
  surveiller(placer);
})();