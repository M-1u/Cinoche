// « On regarde quoi ce soir ? » : trois films pas encore vus, selon le temps, le genre et l'endroit choisis.
(function () {
  'use strict';
  const { el, chercher, surveiller, reglages, regler, fenetre, bibliotheque, infos, dejaVus, duree, GENRES } = window.Plus;
  const TEMPS = [[0, 'Peu importe'], [90, 'Moins de 1h30'], [120, 'Moins de 2h'], [-120, 'Plus de 2h']];
  const CHOIX = ['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War'];
  const DE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M6.500 3h11A3.500 3.500 0 0 1 21 6.500v11a3.500 3.500 0 0 1-3.500 3.500h-11A3.500 3.500 0 0 1 3 17.500v-11A3.500 3.500 0 0 1 6.500 3Zm1.700 3.700a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3Zm3.800 3.800a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3Zm3.800 3.800a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3Z"/></svg><span>Ce soir</span>';

  let f = null, dossiers = [], possedes = 0, tour = 0;
  const montres = new Set(); // déjà proposés depuis l'ouverture de Cinoche
  const voulu = () => ({ temps: 0, genre: '', ou: '', ...reglages.soiree });
  const lieu = () => { const { ou } = voulu(); return ou === 'populaires' || (ou === 'biblio' && possedes) || dossiers.some((d) => d.id === ou) ? ou : possedes ? 'biblio' : 'populaires'; };

  const aujourdhui = () => new Date().toISOString().slice(0, 10);
  const convient = (i, { temps, genre }) => !!i && (!i.s || i.s <= aujourdhui()) && (!genre || i.g.includes(genre))
    && (!temps || (i.m > 0 && (temps > 0 ? i.m <= temps : i.m > -temps)));
  const melanger = (l) => { const t = [...l]; for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; } return t; };

  async function candidats(ou, genre) {
    const vus = await dejaVus();
    if (ou === 'populaires') {
      const r = await fetch(`/catalogues/populaires/${genre || 'tous'}.json`);
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).films.filter((x) => !vus.has(x.id)).map((x) => ({ id: x.id, nom: x.nom, poster: x.poster, infos: x }));
    }
    const { films } = await bibliotheque();
    const d = dossiers.find((x) => x.id === ou);
    return Object.values(films).filter((x) => x.type === 'movie' && !x.removed && !vus.has(x._id) && (!d || d.films.includes(x._id)))
      .map((x) => ({ id: x._id, nom: x.name, poster: x.poster }));
  }

  // Prend au hasard jusqu'à trois films qui conviennent, en ne demandant que les fiches nécessaires.
  async function tirer(liste, criteres, ici) {
    const trouves = [];
    let pannes = 0;
    for (let i = 0; i < liste.length && trouves.length < 3 && ici(); i += 18) {
      const lot = liste.slice(i, i + 18), aDemander = lot.filter((x) => !x.infos).map((x) => x.id);
      const r = aDemander.length ? await infos(aDemander, undefined, ici) : { fiches: {}, pannes: 0 };
      pannes += r.pannes;
      for (const x of lot) { x.infos = x.infos || r.fiches[x.id]; if (trouves.length < 3 && convient(x.infos, criteres)) trouves.push(x); }
    }
    return { trouves, pannes };
  }

  const carte = (x) => el('li', {}, el('a', { href: `#/detail/movie/${encodeURIComponent(x.id)}/${encodeURIComponent(x.id)}`, onclick: () => f.boite.close() },
    el('span', { className: 'plus-affiche' }, el('img', { src: x.poster || '', alt: '', onerror: (e) => { e.target.style.visibility = 'hidden'; } })),
    el('b', { textContent: x.nom }),
    el('span', { textContent: [x.infos.a, x.infos.m && duree(x.infos.m), x.infos.n && `${String(x.infos.n).replace('.', ',')}/10`].filter(Boolean).join(', ') }),
    el('small', { textContent: x.infos.g.slice(0, 3).map((g) => GENRES[g] || g).join(', ') })));

  async function proposer() {
    const moi = ++tour, ici = () => f && moi === tour;
    const criteres = voulu(), ou = lieu(), zone = f.boite.querySelector('.plus-propositions');
    zone.setAttribute('aria-busy', 'true');
    let contenu;
    try {
      const tous = await candidats(ou, criteres.genre);
      let { trouves, pannes } = await tirer(melanger(tous.filter((x) => !montres.has(x.id))), criteres, ici);
      let recommence = false;
      if (trouves.length < 3 && ici()) { // réserve épuisée : on complète avec ceux déjà proposés
        const deja = new Set(trouves.map((x) => x.id));
        const encore = await tirer(melanger(tous.filter((x) => montres.has(x.id) && !deja.has(x.id))), criteres, ici);
        recommence = encore.trouves.length > 0;
        pannes += encore.pannes;
        for (const x of encore.trouves) if (trouves.length < 3) trouves.push(x);
        if (recommence) tous.forEach((x) => montres.delete(x.id));
      }
      if (!ici()) return;
      trouves.forEach((x) => montres.add(x.id));
      contenu = [
        trouves.length > 0 && el('ul', { className: 'plus-trois' }, trouves.map(carte)),
        trouves.length === 0 && el('p', { textContent: pannes ? "Le catalogue de Stremio n'a pas répondu. Vérifie ta connexion et réessaie."
          : ou === 'populaires' ? 'Aucun film ne correspond. Change le temps ou le genre.' : 'Aucun film pas encore vu ne correspond ici. Change le temps ou le genre, ou cherche dans les films populaires.' }),
        trouves.length > 0 && trouves.length < 3 && el('p', { textContent: `Seulement ${trouves.length} film${trouves.length > 1 ? 's' : ''} avec ces choix.` }),
        recommence && trouves.length === 3 && el('p', { textContent: 'Tu as fait le tour, on recommence avec les mêmes films.' })];
    } catch (e) {
      console.error('Cinoche', e);
      if (!ici()) return;
      contenu = [el('p', { textContent: "Le catalogue de Stremio n'a pas répondu. Vérifie ta connexion et réessaie." })];
    }
    zone.replaceChildren(...contenu.filter(Boolean));
    zone.removeAttribute('aria-busy');
  }

  function dessiner() {
    const v = voulu(), ou = lieu();
    const choix = (nom, valeurs, actuel, cle) => el('div', { className: 'plus-reglage', role: 'group', 'aria-label': nom }, el('span', { className: 'plus-nom', textContent: nom }),
      el('div', { className: 'plus-puces' }, valeurs.map(([val, t]) => el('button', { type: 'button', textContent: t, className: `plus-puce ${val === actuel ? 'voulu' : ''}`, 'aria-pressed': val === actuel,
        onclick: (e) => {
          regler({ soiree: { ...voulu(), [cle]: val } });
          for (const b of e.target.parentElement.children) { b.classList.toggle('voulu', b === e.target); b.setAttribute('aria-pressed', b === e.target); }
          proposer();
        } }))));
    f.montrer(
      choix('Temps', TEMPS, v.temps, 'temps'),
      choix('Genre', [['', 'Tous'], ...CHOIX.map((g) => [g, GENRES[g]])], v.genre, 'genre'),
      choix('Où chercher', [possedes > 0 && ['biblio', 'Ma bibliothèque'], ['populaires', 'Films populaires'], ...dossiers.map((d) => [d.id, d.nom])].filter(Boolean), ou, 'ou'),
      el('div', { className: 'plus-propositions', 'aria-live': 'polite' }),
      el('div', { className: 'plus-ligne-import' }, el('button', { type: 'button', className: 'plus-bouton principal', textContent: "Proposer d'autres films", onclick: proposer })));
  }

  async function ouvrir() {
    if (f || !window.core) return;
    f = fenetre('On regarde quoi ce soir ?', 'plus-soiree', () => { f = null; tour++; });
    const miens = new Set(Object.values((await bibliotheque()).films).filter((x) => x.type === 'movie' && !x.removed).map((x) => x._id));
    possedes = miens.size;
    dossiers = (await window.Plus.dossiers.liste()).filter((d) => d.films.some((id) => miens.has(id))); // un dossier de séries n'a rien à proposer ici
    if (!f) return;
    regler({ soiree: { ou: voulu().ou } }); // l'endroit reste d'un soir à l'autre, pas l'envie du moment
    dessiner();
    proposer();
  }

  surveiller(() => {
    for (const menu of chercher(document, 'vertical-nav-bar-container')) {
      const apres = menu.querySelector('.plus-onglet');
      if (!apres || menu.querySelector('.plus-soir')) continue;
      const b = el('button', { type: 'button', className: 'plus-entree plus-soir', title: 'On regarde quoi ce soir ?', 'aria-label': 'On regarde quoi ce soir ?', onclick: ouvrir });
      b.innerHTML = DE;
      apres.after(b);
    }
  });
})();
