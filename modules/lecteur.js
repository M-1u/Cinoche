// Panneau et raccourcis supplémentaires du lecteur (moteur mpv de l'application Stremio).
(function () {
  'use strict';
  const { LINUX, reglages, el, chercher, surveiller, message } = window.Plus;
  const pont = window.chrome && window.chrome.webview;
  const etat = {}; // dernières valeurs annoncées par mpv
  let boucle = [null, null];
  let sommeil = null; // { fin: timestamp } ou { finVideo: true }
  let zoom = 0, sombre = 0, panneau = null, enLecture = false, dernierSaut = 0;

  const mpv = (prop, valeur) => pont && pont.postMessage(JSON.stringify({ id: 1, type: 6, args: ['mpv-set-prop', [prop, valeur]] }));
  const commande = (...args) => pont && pont.postMessage(JSON.stringify({ id: 1, type: 6, args: ['mpv-command', args] })); // sur Linux, mpv-set-prop n'accepte pas le décalage du son
  const hms = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), d = (n) => String(n).padStart(2, '0'); return `${h ? h + ':' : ''}${h ? d(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${d(s % 60)}`; };
  const dans = (v, a, b) => Math.min(b, Math.max(a, v));

  if (pont) {
    pont.addEventListener('message', (ev) => {
      let m = ev.data;
      try { if (typeof m === 'string') m = JSON.parse(m); } catch { return; }
      const [nom, donnee] = (m && m.args) || [];
      if (nom !== 'mpv-prop-change' || !donnee) return;
      let v = donnee.data;
      if (typeof v === 'string' && /^[[{]/.test(v)) { try { v = JSON.parse(v); } catch { /* vrai texte */ } } // Linux envoie les listes en texte
      etat[donnee.name] = v;
      if (donnee.name === 'time-pos') surTemps(donnee.data);
      else if (panneau && ['speed', 'audio-delay', 'video-params', 'track-list'].includes(donnee.name)) dessiner();
    });
  }

  function surTemps(t) {
    if (typeof t !== 'number') return;
    const [a, b] = boucle;
    if (a !== null && b !== null && t >= b && Date.now() - dernierSaut > 800) { dernierSaut = Date.now(); mpv('time-pos', a); }
    if (sommeil && sommeil.finVideo && etat.duration && t >= etat.duration - 3) dormir();
  }
  function dormir() { sommeil = null; mpv('pause', true); message('Minuterie terminée : lecture en pause'); dessiner(); }
  setInterval(() => {
    if (sommeil && sommeil.fin && Date.now() >= sommeil.fin) dormir();
    else if (sommeil && panneau) dessiner();
  }, 5000);

  const actions = {
    vitesse(v) { mpv('speed', v); etat.speed = v; message(`Vitesse ×${String(v).replace('.', ',')}`); },
    zoom(v) { zoom = v; mpv('panscan', v); message(v ? `Zoom ${Math.round(v * 100)} %` : 'Image entière'); },
    son(d) { const v = d === null ? 0 : Math.round(((etat['audio-delay'] || 0) + d) * 100) / 100; etat['audio-delay'] = v; if (LINUX) commande('set', 'audio-delay', String(v)); else mpv('audio-delay', v); message(`Décalage du son : ${Math.round(v * 1000)} ms`); },
    boucler() {
      const t = etat['time-pos'];
      if (typeof t !== 'number') return message('Lance la vidéo pour créer une boucle');
      if (boucle[0] === null) { boucle = [t, null]; message(`Boucle : début à ${hms(t)}`); }
      else if (boucle[1] === null && t > boucle[0] + 1) { boucle[1] = t; message(`Boucle ${hms(boucle[0])} → ${hms(t)}`); }
      else { boucle = [null, null]; message('Boucle arrêtée'); }
    },
    assombrir(v) { sombre = v; let e = document.querySelector('.plus-sombre'); if (!e) document.body.append(e = el('div', { className: 'plus-sombre' })); e.style.opacity = v; message(v ? `Image assombrie de ${Math.round(v * 100)} %` : 'Luminosité normale'); },
    dormir(v) { sommeil = v === 'fin' ? { finVideo: true } : v ? { fin: Date.now() + v * 60000 } : null; message(!v ? 'Minuterie désactivée' : v === 'fin' ? 'Pause à la fin de la vidéo' : `Pause dans ${v} min`); },
    aller(texte) {
      const p = texte.trim().split(/[:h ]+/).filter(Boolean).map(Number);
      if (!p.length || p.length > 3 || p.some(isNaN)) return message('Écris un temps comme 1:05:30 ou 42 (minutes)');
      const s = p.length === 1 ? p[0] * 60 : p.reduce((n, x) => n * 60 + x, 0);
      const cible = etat.duration ? dans(s, 0, etat.duration - 1) : s;
      mpv('time-pos', cible); message(`Aller à ${hms(cible)}`);
    },
  };

  function infos() {
    const piste = (type) => (Array.isArray(etat['track-list']) ? etat['track-list'] : []).find((p) => p.type === type && p.selected);
    const v = piste('video'), a = piste('audio'), p = etat['video-params'] || {};
    const L = p.w || (v && v['demux-w']), H = p.h || (v && v['demux-h']);
    const hdr = { pq: 'HDR (PQ)', hlg: 'HDR (HLG)' }[p.gamma];
    return [
      [v && v.codec && v.codec.toUpperCase(), L && H && `${L}×${H}`, v && v['demux-fps'] && `${(+v['demux-fps']).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')} i/s`, L && (hdr || 'SDR')],
      [a && a.codec && a.codec.toUpperCase(), a && a['demux-channel-count'] && `${a['demux-channel-count']} canaux`, a && a.lang],
    ].map((x) => x.filter(Boolean).join(' · ')).filter(Boolean);
  }

  const choix = (nom, valeurs, actuel, f) => el('div', { className: 'plus-reglage', role: 'group', 'aria-label': nom },
    el('span', { className: 'plus-nom', textContent: nom }),
    el('div', { className: 'plus-puces' }, valeurs.map(([v, t]) => el('button', { type: 'button', textContent: t,
      className: `plus-puce ${v === actuel ? 'voulu' : ''}`, 'aria-pressed': v === actuel, onclick: () => { f(v); dessiner(); } }))));

  function contenu() {
    if (!pont) return [el('p', { textContent: "Ces réglages fonctionnent dans l'application Stremio, pas dans un navigateur." })];
    const min = sommeil && sommeil.fin ? Math.max(1, Math.ceil((sommeil.fin - Date.now()) / 60000)) : 0;
    const temps = el('input', { type: 'text', placeholder: '1:05:30', 'aria-label': 'Aller à', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') actions.aller(temps.value); } });
    return [
      ...infos().map((t) => el('p', { className: 'plus-info', textContent: t })),
      choix('Vitesse', [0.75, 1, 1.25, 1.5, 1.75, 2].map((v) => [v, '×' + String(v).replace('.', ',')]), etat.speed || 1, actions.vitesse),
      choix('Zoom (Z)', [[0, 'Entière'], [0.5, 'Moitié'], [1, 'Sans bandes noires']], zoom, actions.zoom),
      choix('Luminosité (O)', [[0, 'Normale'], [0.25, '-25 %'], [0.5, '-50 %']], sombre, actions.assombrir),
      choix(`Son : ${Math.round((etat['audio-delay'] || 0) * 1000)} ms (J / K)`, [[-0.05, '-50 ms'], [null, 'Zéro'], [0.05, '+50 ms']], undefined, actions.son),
      choix(min ? `Minuterie : ${min} min` : 'Minuterie', [[0, 'Non'], [15, '15 min'], [30, '30 min'], [60, '1 h'], ['fin', 'Fin de la vidéo']], sommeil ? (sommeil.finVideo ? 'fin' : null) : 0, actions.dormir),
      choix('Boucle (B)', [['b', boucle[0] === null ? 'Marquer le début' : boucle[1] === null ? `Marquer la fin (début ${hms(boucle[0])})` : 'Arrêter la boucle']], undefined, actions.boucler),
      el('div', { className: 'plus-reglage' }, el('span', { className: 'plus-nom', textContent: 'Aller à' }),
        el('div', { className: 'plus-ligne' }, temps, el('button', { type: 'button', className: 'plus-bouton', textContent: 'Aller', onclick: () => actions.aller(temps.value) }))),
    ];
  }

  function dessiner() {
    if (!panneau || (panneau.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) return;
    const libelle = panneau.contains(document.activeElement) && document.activeElement.textContent;
    panneau.replaceChildren(el('h2', { textContent: 'Lecteur+' }), ...contenu());
    if (libelle) { const b = [...panneau.querySelectorAll('button')].find((x) => x.textContent === libelle); if (b) b.focus(); }
  }
  function ouvrir(oui = !panneau) {
    if (panneau) { panneau.remove(); panneau = null; }
    if (oui) {
      panneau = el('div', { className: 'plus-panneau plus-lecteur', role: 'dialog', 'aria-label': 'Lecteur+' });
      for (const t of ['click', 'mousedown', 'dblclick', 'wheel']) panneau.addEventListener(t, (e) => e.stopPropagation());
      document.body.append(panneau);
      dessiner();
    }
  }

  const suivant = (liste, v) => liste[(liste.indexOf(v) + 1) % liste.length];
  const touches = {
    p: () => ouvrir(), b: actions.boucler, j: () => actions.son(-0.05), k: () => actions.son(0.05),
    z: () => actions.zoom(suivant([0, 0.5, 1], zoom)), o: () => actions.assombrir(suivant([0, 0.25, 0.5], sombre)),
  };
  document.addEventListener('keydown', (e) => {
    if (!enLecture || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape' && panneau) { e.preventDefault(); e.stopImmediatePropagation(); return ouvrir(false); }
    const f = touches[e.key.toLowerCase()];
    if (!f || (!pont && e.key.toLowerCase() !== 'p')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    f(); dessiner();
  }, true);

  function passerIntro() {
    if (!reglages.passerIntro) return;
    // Même bulle pour l'intro et le générique de fin : on n'agit que dans la première moitié.
    if (!etat.duration || !(etat['time-pos'] < etat.duration / 2)) return;
    for (const bulle of chercher(document, 'intro-outro-popup')) {
      if (bulle.dataset.plusVu) continue;
      const boutons = chercher(bulle, 'intro-outro-button');
      if (boutons.length !== 2) continue;
      bulle.dataset.plusVu = '1';
      boutons[1].click();
      message('Intro passée');
    }
  }

  surveiller(() => {
    const lecteur = chercher(document, 'player-container')[0];
    if (!!lecteur !== enLecture) {
      enLecture = !!lecteur;
      if (!enLecture) { // on remet tout à zéro en quittant la vidéo
        ouvrir(false);
        boucle = [null, null]; sommeil = null;
        if (zoom) { zoom = 0; mpv('panscan', 0); }
        if (sombre) { sombre = 0; document.querySelector('.plus-sombre').style.opacity = 0; }
        for (const k of Object.keys(etat)) delete etat[k];
      }
    }
    if (!lecteur) return;
    const barre = chercher(lecteur, 'control-bar-buttons-menu-container')[0];
    if (barre && !barre.querySelector('.plus-ouvrir')) {
      barre.append(el('button', { type: 'button', className: 'plus-ouvrir', title: 'Lecteur+ (P)', textContent: '+', 'aria-label': 'Lecteur+', onclick: (e) => { e.stopPropagation(); ouvrir(); } }));
    }
    passerIntro();
  });
})();
