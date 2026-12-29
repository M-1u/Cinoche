// Outils partagés : réglages mémorisés, création d'éléments, surveillance de la page.
(function () {
  'use strict';
  const CLE = 'cinoche';
  // Avant sa première publication, Cinoche s'est appelé autrement : on reprend ce qui était déjà enregistré.
  const ancienNom = (k) => k.replace(/^(?:stremioplus|ouvreuse)(?=-|$)/, CLE);
  for (const k of Object.keys(localStorage).filter((x) => ancienNom(x) !== x)) {
    const v = localStorage[k];
    localStorage.removeItem(k); // d'abord, pour ne pas avoir besoin de la place en double
    if (localStorage.getItem(ancienNom(k)) === null) localStorage.setItem(ancienNom(k), v);
  }
  // Tout ce que règle l'onglet Design. Chaque clé devient un attribut data-plus-… sur <html>, lu par style.css.
  const DESIGN = {
    theme: 'cinema', couleurAccent: '#7fe0c2', couleurFond: '#1d1233',
    titres: 'douce', textes: 'stremio',
    cycle: true,
    fiche: 'groupee', regarder: true, flux: 'detailles', fichier: 'court',
    affiches: 'normales', coins: 'doux', noms: false, survol: true,
    libelles: false, ronds: true, saison: false,
  };
  const DEFAUT = {
    ...DESIGN, version: 6, spotlightActive: false, vusMasques: true, passerIntro: true,
    filtres: {}, tailleMax: 0, tri: 'qualite', filtresOuverts: false,
    profils: [
      { nom: '4K HDR', filtres: { resolution: { '4K': 1 }, image: { 'Dolby Vision': 1, 'HDR10+': 1, HDR: 1 } }, tailleMax: 0, tri: 'qualite' },
      { nom: 'Léger (5 Go max)', filtres: { source: { CAM: -1 } }, tailleMax: 5, tri: 'qualite' },
    ],
  };
  let reglages;
  try {
    const garde = JSON.parse(localStorage.getItem(CLE) || '{}');
    if (garde.version === 2) { // la version 2 avait un autre style de départ : on ne garde que ce qui a été choisi à la main
      const depart = { theme: 'velours', coins: 'nets' };
      for (const k of Object.keys(depart)) if (garde[k] === depart[k]) delete garde[k];
      if (garde.titres === 'enseigne') delete garde.titres;
    }
    for (const k of ['accueil', 'fond', 'defilement', 'logo', 'lumiere']) delete garde[k]; // réglages de l'ancienne grande affiche
    garde.version = 6;
    reglages = { ...DEFAUT, ...garde };
  } catch { reglages = { ...DEFAUT }; }

  const ecouteurs = [];
  function regler(modif) {
    Object.assign(reglages, modif);
    localStorage.setItem(CLE, JSON.stringify(reglages));
    appliquerLook();
    ecouteurs.forEach((f) => f());
  }
  // Couleurs choisies à la main : on assombrit le fond et on éclaircit l'accent juste assez pour que le texte reste lisible.
  const lire = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const clarte = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  function couleursPerso() {
    let fond = lire(reglages.couleurFond), accent = lire(reglages.couleurAccent);
    while (clarte(fond) > 0.025) fond = fond.map((v) => v * 0.92);
    while ((clarte(accent) + 0.05) / (clarte(fond) + 0.05) < 5.5) accent = accent.map((v) => v + (255 - v) * 0.08);
    const css = (c) => `rgb(${c.map(Math.round).join(' ')})`;
    return { fond: css(fond), accent: css(accent) };
  }
  function appliquerLook() {
    const racine = document.documentElement;
    for (const k of Object.keys(DESIGN)) if (!k.startsWith('couleur')) racine.dataset[`plus${k[0].toUpperCase()}${k.slice(1)}`] = reglages[k];
    const perso = reglages.theme === 'perso' ? couleursPerso() : {};
    for (const v of ['fond', 'accent']) {
      if (perso[v]) racine.style.setProperty(`--plus-${v}-perso`, perso[v]); else racine.style.removeProperty(`--plus-${v}-perso`);
    }
  }

  function el(balise, props = {}, ...enfants) {
    const e = document.createElement(balise);
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k in e && k !== 'list') e[k] = v;
      else e.setAttribute(k, v);
    }
    e.append(...enfants.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  }

  // Les classes de Stremio ont la forme nom-Ab1_x : on cherche le nom exact, l'empreinte peut changer.
  const aClasse = (e, nom) => [...e.classList].some((c) => c.length === nom.length + 6 && c.startsWith(nom + '-'));
  const chercher = (racine, nom) => [...racine.querySelectorAll(`[class*="${nom}-"]`)].filter((e) => aClasse(e, nom));

  const taches = [];
  let prevu = false;
  function planifier() {
    if (prevu) return;
    prevu = true;
    setTimeout(() => {
      prevu = false;
      for (const t of taches) { try { t(); } catch (e) { console.error('Cinoche', e); } }
    }, 60);
  }
  function surveiller(f) { taches.push(f); planifier(); }

  let minuterie;
  function message(texte) {
    let m = document.querySelector('.plus-message');
    if (!m) document.body.append(m = el('div', { className: 'plus-message', role: 'status' }));
    m.textContent = texte;
    m.classList.add('visible');
    clearTimeout(minuterie);
    minuterie = setTimeout(() => m.classList.remove('visible'), 1800);
  }

  appliquerLook();
  new MutationObserver(planifier).observe(document.body, { childList: true, subtree: true });
  // Changement de page. Stremio passe souvent par history.pushState, qui ne déclenche pas « hashchange » :
  // on annonce nous-mêmes « plus-page » dans tous les cas.
  let adresse = location.href;
  const annoncerPage = () => setTimeout(() => {
    if (location.href === adresse) return;
    adresse = location.href;
    window.dispatchEvent(new Event('plus-page'));
  });
  for (const nom of ['pushState', 'replaceState']) {
    const origine = history[nom];
    history[nom] = function (...args) { const r = origine.apply(this, args); annoncerPage(); return r; };
  }
  window.addEventListener('hashchange', annoncerPage);
  window.addEventListener('popstate', annoncerPage);
  window.addEventListener('plus-page', planifier);

  // Réglages propres à Stremio (Spotlight, zoom…) : on passe par lui, donc ils restent les mêmes que dans ses Paramètres.
  const stremio = {
    actuels: null,
    async lire() {
      if (!window.core) return null;
      const ctx = await window.core.getState('ctx');
      stremio.actuels = (ctx && ctx.profile && ctx.profile.settings) || null;
      return stremio.actuels;
    },
    async regler(modif) {
      const s = await stremio.lire(); // toujours relu : Stremio attend la liste complète, une copie ancienne effacerait un changement récent
      if (!s) throw new Error('réglages de Stremio illisibles');
      await window.core.dispatch({ action: 'Ctx', args: { action: 'UpdateSettings', args: { ...s, ...modif(s) } } });
      await stremio.lire();
      ecouteurs.forEach((f) => f());
    },
  };

  // Bibliothèque du compte ouvert. Stremio la range en plusieurs morceaux (library, library_recent…).
  async function bibliotheque() {
    const ctx = await window.core.getState('ctx');
    const auth = ctx && ctx.profile && ctx.profile.auth;
    const uid = (auth && auth.user && auth.user._id) || null;
    const films = {};
    for (const k of Object.keys(localStorage).filter((x) => /^library/.test(x))) {
      try { const d = JSON.parse(localStorage[k]); if (d && d.items && (d.uid || null) === uid) Object.assign(films, d.items); } catch { /* autre donnée */ }
    }
    return { uid, films };
  }

  // Grande fenêtre au-dessus de la page. Stremio écoute le clavier partout : ses raccourcis ne doivent pas s'y déclencher.
  function fenetre(titre, classe, fermee) {
    const corps = el('div', { className: 'plus-corps' });
    const boite = el('dialog', { className: `plus-panneau plus-import ${classe}`, 'aria-label': titre, onclose: () => { boite.remove(); if (fermee) fermee(); } },
      el('div', { className: 'plus-import-tete' }, el('h2', { textContent: titre }), el('button', { type: 'button', className: 'plus-puce', textContent: 'Fermer', onclick: () => boite.close() })), corps);
    boite.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(boite);
    boite.showModal();
    return { boite, montrer: (...contenu) => corps.replaceChildren(...contenu.flat().filter(Boolean)) };
  }

  const LINUX = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);
  window.Plus = { LINUX, ancienNom, fenetre, bibliotheque, stremio, DESIGN, reglages, regler, surChangement: (f) => ecouteurs.push(f), el, aClasse, chercher, surveiller, message };
})();
