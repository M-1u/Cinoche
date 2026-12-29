// « Mon année en films » : ce que disent le journal Letterboxd importé et les films lancés dans Stremio.
(function () {
  'use strict';
  const { el, fenetre, bibliotheque, infos, journal, duree, GENRES } = window.Plus;
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const s = (n) => (n > 1 ? 's' : '');
  const films = (n) => `${n} film${s(n)}`;
  let f = null;

  // Un film par ligne : { id, nom, annee, note, dates: [[jour, revu]] }. Sans date, il ne compte que dans « Toutes ».
  async function rassembler() {
    const liste = journal().map((x) => ({ ...x, dates: x.dates || [] }));
    const parId = new Map(liste.filter((x) => x.id).map((x) => [x.id, x]));
    for (const x of Object.values((await bibliotheque()).films)) {
      const e = x.state || {};
      if (x.type !== 'movie' || !e.timesWatched) continue;
      // Lu pour de vrai dans Stremio : la date est bonne. Simplement marqué « vu » : on ne sait pas quand.
      const jour = e.overallTimeWatched > 0 && e.lastWatched ? new Date(e.lastWatched) : null;
      const date = jour && !isNaN(jour) ? `${jour.getFullYear()}-${String(jour.getMonth() + 1).padStart(2, '0')}-${String(jour.getDate()).padStart(2, '0')}` : null;
      let y = parId.get(x._id);
      if (!y) { y = { id: x._id, nom: x.name, annee: 0, dates: [] }; liste.push(y); parId.set(x._id, y); }
      if (date && !y.dates.some(([d]) => d.slice(0, 4) === date.slice(0, 4))) y.dates.push([date, 0]); // sinon c'est la même soirée, déjà notée sur Letterboxd
    }
    return liste;
  }

  const compter = (valeurs) => [...valeurs.reduce((m, v) => m.set(v, (m.get(v) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  const affiche = (id) => `https://images.metahub.space/poster/small/${id}/img`;

  // Colonnes : [{ court, long, n, noms }]. Le détail de la colonne survolée s'écrit dessous.
  function colonnes(titre, donnees) {
    const max = Math.max(...donnees.map((d) => d.n), 1);
    const detail = el('p', { className: 'plus-detail', textContent: 'Passe la souris sur une barre pour voir les films.' });
    const dire = (d) => { detail.textContent = `${d.long} : ${d.n ? `${d.noms.slice(0, 8).join(', ')}${d.noms.length > 8 ? `, et ${d.noms.length - 8} de plus` : ''}` : 'aucun film'}`; };
    return el('section', { className: 'plus-graphe' }, el('h3', { textContent: titre }),
      el('ol', { className: 'plus-colonnes' }, donnees.map((d) => el('li', { tabIndex: 0, 'aria-label': `${d.long} : ${films(d.n)}`, onpointerenter: () => dire(d), onfocus: () => dire(d) },
        el('span', { textContent: d.n || '' }), el('i', { style: `height:${(d.n / max) * 7}rem` }), el('small', { textContent: d.court })))), detail);
  }
  function barres(titre, paires) {
    const max = paires.length ? paires[0][1] : 1;
    return paires.length > 0 && el('section', { className: 'plus-graphe' }, el('h3', { textContent: titre }),
      el('ol', { className: 'plus-barres' }, paires.map(([nom, n]) => el('li', {}, el('span', { textContent: nom }), el('i', {}, el('b', { style: `width:${(n / max) * 100}%` })), el('small', { textContent: n })))));
  }

  function bilan(tous, fiches, an, ans) {
    // Une ligne par visionnage. « Toutes » : les films sans date comptent une fois.
    const vues = tous.flatMap((x) => (an ? x.dates.filter(([d]) => d.startsWith(an)) : x.dates.length ? x.dates : [[null, 0]]).map(([date, revu]) => ({ ...x, date, revu, i: fiches[x.id] })));
    const uniques = [...new Map(vues.map((v) => [v.id || `${v.nom}|${v.annee}`, v])).values()];
    const minutes = vues.reduce((t, v) => t + ((v.i && v.i.m) || 0), 0), sans = uniques.filter((v) => !v.i).length;
    const jours = minutes / 1440, revus = vues.filter((v) => v.revu).length;
    const mois = MOIS.map((m, k) => { const l = vues.filter((v) => v.date && +v.date.slice(5, 7) === k + 1); return { court: m[0].toUpperCase(), long: m[0].toUpperCase() + m.slice(1), n: l.length, noms: l.map((v) => v.nom) }; });
    const parAn = [...ans].reverse().map((a) => { const l = vues.filter((v) => v.date && v.date.startsWith(a)); return { court: ans.length > 12 ? a.slice(2) : a, long: a, n: l.length, noms: l.map((v) => v.nom) }; });
    const decennies = compter(uniques.map((v) => (v.i && v.i.a) || v.annee).filter(Boolean).map((a) => Math.floor(a / 10) * 10)).sort((a, b) => b[0] - a[0]);
    const maxDec = Math.max(...decennies.map((d) => d[1]), 1);
    const preferes = uniques.filter((v) => v.note >= 4 && v.id).sort((a, b) => b.note - a.note).slice(0, 5);
    return [
      el('p', { className: 'plus-chiffre' }, el('b', { textContent: films(uniques.length) }),
        el('span', { textContent: `${minutes ? `${jours >= 2 ? `${String(jours.toFixed(1)).replace('.', ',')} jours` : duree(minutes)} devant l'écran` : ''}${revus ? `${minutes ? ', ' : ''}${revus} revu${s(revus)}` : ''}` })),
      an ? colonnes('Mois par mois', mois) : parAn.length > 1 && colonnes('Année par année', parAn),
      el('div', { className: 'plus-deux' },
        barres('Tes genres', compter(uniques.flatMap((v) => (v.i ? v.i.g : []))).slice(0, 6).map(([g, n]) => [GENRES[g] || g, n])),
        barres('Tes réalisateurs', compter(uniques.flatMap((v) => (v.i ? v.i.r : []))).filter(([, n]) => n > 1).slice(0, 6)),
        decennies.length > 0 && el('section', { className: 'plus-graphe' }, el('h3', { textContent: 'Époques' }),
          el('ol', { className: 'plus-barres' }, decennies.slice(0, 7).map(([d, n]) => el('li', {}, el('span', { textContent: `Années ${d >= 2000 || d < 1920 ? d : d % 100}` }), el('i', {}, el('b', { style: `width:${(n / maxDec) * 100}%` })), el('small', { textContent: n })))))),
      preferes.length > 0 && el('section', { className: 'plus-graphe' }, el('h3', { textContent: 'Tes mieux notés' }),
        el('ul', { className: 'plus-preferes' }, preferes.map((v) => el('li', {}, el('a', { href: `#/detail/movie/${v.id}/${v.id}`, title: v.nom, onclick: () => f.boite.close() },
          el('img', { src: affiche(v.id), alt: v.nom, loading: 'lazy' }), el('small', { textContent: `${String(v.note).replace('.', ',')}/5` })))))),
      sans > 0 && el('p', { textContent: `${films(sans)} sans fiche dans Stremio : compté${s(sans)} dans le total, mais pas dans les durées et les genres.` }),
      !an && tous.some((x) => !x.dates.length) && el('p', { textContent: "Les films sans date de visionnage apparaissent seulement ici, pas dans une année précise." })];
  }

  function vide() {
    f.montrer(el('p', { textContent: 'Aucun film vu pour le moment. Importe ton compte Letterboxd, ou regarde un film dans Stremio : il sera compté ici.' }),
      el('div', { className: 'plus-ligne-import' }, el('button', { type: 'button', className: 'plus-bouton principal', textContent: 'Importer depuis Letterboxd', onclick: () => { f.boite.close(); window.Plus.ouvrirImport(); } })));
  }

  async function ouvrir() {
    if (f || !window.core) return;
    const moi = f = fenetre('Mon année en films', 'plus-annee', () => { f = null; });
    const ici = () => f === moi;
    const barre = el('progress', { value: 0, max: 1, 'aria-label': 'Lecture des fiches' });
    f.montrer(el('p', { textContent: 'Lecture des fiches de tes films…' }), barre);
    const tous = await rassembler();
    if (!ici()) return;
    if (!tous.length) return vide();
    const { fiches, pannes } = await infos([...new Set(tous.map((x) => x.id).filter(Boolean))], (n, total) => { barre.max = total; barre.value = n; }, ici);
    if (!ici()) return;
    const ans = [...new Set(tous.flatMap((x) => x.dates.map(([d]) => d.slice(0, 4))))].sort().reverse();
    const montrer = (an) => {
      f.montrer(
        el('div', { className: 'plus-puces', role: 'group', 'aria-label': 'Année' }, [...ans, ''].map((a) => el('button', { type: 'button', className: `plus-puce ${a === an ? 'voulu' : ''}`, 'aria-pressed': a === an, textContent: a || 'Toutes', onclick: () => montrer(a) }))),
        !journal().length && el('p', {}, 'Pour compter aussi tes films vus ailleurs, ', el('button', { type: 'button', className: 'plus-lien', textContent: 'importe ton compte Letterboxd', onclick: () => { f.boite.close(); window.Plus.ouvrirImport(); } }), '.'),
        pannes > 0 && el('p', { className: 'plus-import-erreur', textContent: `${films(pannes)} : la fiche n'a pas pu être lue. Ferme et rouvre cette page pour réessayer.` }),
        ...bilan(tous, fiches, an, ans));
      f.boite.scrollTop = 0;
      f.boite.querySelector('.plus-puce.voulu').focus({ focusVisible: false });
    };
    montrer(ans[0] || '');
  }
  window.Plus.ouvrirAnnee = ouvrir;
})();
