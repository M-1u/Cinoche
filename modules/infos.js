// Infos sur les films (durée, genres, réalisateurs, note), gardées sur ce PC, et liste de ce qui a déjà été vu.
(function () {
  'use strict';
  const { bibliotheque } = window.Plus;
  const CLE = 'cinoche-fiches', MAX = 6000;
  const lire = (cle, vide) => { try { return JSON.parse(localStorage.getItem(cle)) || vide; } catch { return vide; } };
  let fiches = null;

  const GENRES = { Action: 'Action', Adventure: 'Aventure', Animation: 'Animation', Biography: 'Biographie', Comedy: 'Comédie', Crime: 'Policier', Documentary: 'Documentaire',
    Drama: 'Drame', Family: 'Famille', Fantasy: 'Fantastique', History: 'Histoire', Horror: 'Horreur', Music: 'Musique', Musical: 'Comédie musicale', Mystery: 'Mystère',
    Romance: 'Romance', 'Sci-Fi': 'Science-fiction', Sport: 'Sport', Thriller: 'Thriller', War: 'Guerre', Western: 'Western', Short: 'Court métrage' };

  function garder() {
    const cles = Object.keys(fiches);
    for (const id of cles.slice(0, Math.max(0, cles.length - MAX))) delete fiches[id];
    try { localStorage.setItem(CLE, JSON.stringify(fiches)); } catch { localStorage.removeItem(CLE); } // place pleine : on redemandera
  }

  // Donne { id: fiche } pour ces films. Une fiche absente du catalogue vaut 0 ; une panne n'est pas retenue.
  async function infos(ids, avance = () => {}, continuer = () => true) {
    fiches = fiches || lire(CLE, {});
    const manque = ids.filter((id) => !(id in fiches) && /^tt\d+$/.test(id));
    let i = 0, faits = 0, pannes = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (i < manque.length && continuer()) {
        const id = manque[i++];
        try {
          const r = await fetch(`/catalogues/fiche/${id}.json`);
          if (!r.ok) throw new Error(r.status);
          fiches[id] = (await r.json()).fiche || 0;
        } catch { pannes++; }
        avance(++faits, manque.length);
      }
    }));
    if (faits) garder();
    return { fiches: Object.fromEntries(ids.filter((id) => fiches[id]).map((id) => [id, fiches[id]])), pannes };
  }

  const journal = () => lire('cinoche-journal', []);
  async function dejaVus() {
    const { films } = await bibliotheque();
    return new Set([...Object.values(films).filter((f) => f.state && (f.state.timesWatched || f.state.flaggedWatched)).map((f) => f._id), ...journal().map((f) => f.id).filter(Boolean)]);
  }
  const duree = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`);

  Object.assign(window.Plus, { infos, journal, dejaVus, duree, GENRES });
})();
