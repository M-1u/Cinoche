// Dossiers de la bibliothèque : ranger, sélectionner plusieurs titres, glisser-déposer.
// Rien n'est changé dans le compte Stremio : on retient seulement, sur ce PC, quel titre est dans quel dossier.
(function () {
  'use strict';
  const { el, chercher, surveiller, bibliotheque } = window.Plus;
  const CLE = 'cinoche-dossiers';
  const pluriel = (n) => `${n} titre${n > 1 ? 's' : ''}`;

  // --- Données : { compte: [{ id, nom, films: [identifiants] }] }. Un titre est dans un seul dossier.
  const lireTout = () => { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } };
  let compte = null, films = {}, tout = lireTout(), ranges = new Map();
  let ouvert = null, selection = null, glisse = null, ancre = null;
  const dossiers = () => tout[compte] || [];
  const dossier = (id) => dossiers().find((d) => d.id === id);
  const presents = (d) => d.films.filter((id) => films[id]);
  const typeFiltre = () => (/^#\/library\/([^/?]+)/.exec(location.hash) || [])[1]; // menu « Films / Séries » de Stremio
  const attendus = (d) => { const t = typeFiltre(); return presents(d).filter((id) => !t || films[id].type === t); };
  // Tous les titres de l'endroit ouvert, y compris ceux que Stremio n'a pas encore affichés.
  const tousIci = () => {
    if (ouvert && dossier(ouvert)) return attendus(dossier(ouvert));
    const t = typeFiltre();
    return Object.keys(films).filter((id) => films[id].type !== 'other' && !ranges.has(id) && (!t || films[id].type === t));
  };
  const indexer = () => { ranges = new Map(dossiers().flatMap((d) => d.films.map((id) => [id, d.id]))); };

  function enregistrer(liste, texte) {
    const avant = dossiers(), chez = compte;
    const poser = (l) => { tout = { ...lireTout(), [chez]: l }; localStorage.setItem(CLE, JSON.stringify(tout)); indexer(); };
    poser(liste);
    if (ouvert && !dossier(ouvert)) ouvert = null;
    rendre();
    if (texte) annoncer(texte, () => { poser(avant); rendre(); });
  }
  function ranger(ids, cible) { // cible : identifiant de dossier, ou null pour remettre dans la bibliothèque
    const lot = new Set(ids);
    const liste = dossiers().map((d) => ({ ...d, films: d.films.filter((id) => !lot.has(id)) }));
    const d = liste.find((x) => x.id === cible);
    if (d) d.films = [...ids, ...d.films];
    const quoi = ids.length === 1 && films[ids[0]] ? `« ${films[ids[0]].name} »` : pluriel(ids.length);
    selection = null; ancre = null;
    enregistrer(liste, d ? `${quoi} → ${d.nom}` : `${quoi} : de retour dans la bibliothèque`);
  }
  async function creer(ids = []) {
    const nom = await demanderNom('Nouveau dossier', '', 'Créer');
    if (!nom) return;
    const id = `d${Date.now().toString(36)}`;
    if (ids.length) {
      tout = { ...tout, [compte]: [...dossiers(), { id, nom, films: [] }] };
      ranger(ids, id);
    } else enregistrer([...dossiers(), { id, nom, films: [] }], `Dossier « ${nom} » créé`);
  }
  async function renommer(id) {
    const nom = await demanderNom('Renommer le dossier', dossier(id).nom, 'Renommer');
    if (nom) enregistrer(dossiers().map((d) => (d.id === id ? { ...d, nom } : d)));
  }
  function supprimer(id) {
    const d = dossier(id);
    ouvert = null; selection = null;
    enregistrer(dossiers().filter((x) => x.id !== id), `Dossier « ${d.nom} » supprimé, ses titres restent dans la bibliothèque`);
  }

  // --- Petites fenêtres
  function demanderNom(titre, valeur, action) {
    return new Promise((ok) => {
      let reponse = null;
      const champ = el('input', { type: 'text', value: valeur, maxLength: 60, placeholder: 'Nom du dossier', 'aria-label': 'Nom du dossier', autocomplete: 'off' });
      const boite = el('dialog', { className: 'plus-panneau plus-import plus-nommer', 'aria-label': titre, onclose: () => { boite.remove(); ok(reponse); } },
        el('h2', { textContent: titre }),
        el('form', { onsubmit: (e) => { e.preventDefault(); reponse = champ.value.trim() || null; if (reponse) boite.close(); else champ.focus(); } }, champ,
          el('div', { className: 'plus-ligne-import' }, el('button', { type: 'submit', className: 'plus-bouton principal', textContent: action }),
            el('button', { type: 'button', className: 'plus-bouton', textContent: 'Annuler', onclick: () => boite.close() }))));
      boite.addEventListener('keydown', (e) => e.stopPropagation()); // sinon les chiffres tapés changent de page dans Stremio
      document.body.append(boite);
      boite.showModal();
      champ.select();
    });
  }
  let minuterie;
  function annoncer(texte, annuler) {
    clearTimeout(minuterie);
    document.querySelectorAll('.plus-annonce').forEach((x) => x.remove());
    const boite = el('div', { className: 'plus-annonce', role: 'status' }, el('span', { textContent: texte }),
      el('button', { type: 'button', className: 'plus-lien', textContent: 'Annuler', onclick: () => { boite.remove(); annuler(); } }));
    document.body.append(boite);
    minuterie = setTimeout(() => boite.remove(), 7000);
  }

  // --- Page
  const surPlace = () => /^#\/library(?:[/?]|$)/.test(location.hash);
  const trouver = () => {
    if (!surPlace()) return null;
    const page = chercher(document, 'library-content')[0];
    return page && { page, barre: chercher(page, 'selectable-inputs-container')[0], grille: chercher(page, 'meta-items-container')[0] };
  };
  const identifiant = (carte) => {
    const m = /^#\/detail\/[^/]+\/([^/?]+)/.exec(carte.querySelector('a[href^="#/detail/"]')?.getAttribute('href') || '');
    return m && decodeURIComponent(m[1]);
  };
  const cartes = (grille) => [...grille.children].filter((c) => !c.classList.contains('plus-dossier'));
  const visibles = () => { const p = trouver(); return p && p.grille ? cartes(p.grille).filter((c) => c.dataset.plusId && !('plusCache' in c.dataset)) : []; };
  const poser = (e, attribut, oui) => { if (e.hasAttribute(attribut) !== oui) e.toggleAttribute(attribut, oui); };

  function marquer(grille) {
    for (const c of cartes(grille)) {
      const id = identifiant(c);
      if ((c.dataset.plusId || '') !== (id || '')) { if (id) c.dataset.plusId = id; else delete c.dataset.plusId; }
      poser(c, 'data-plus-cache', !!id && (ouvert ? ranges.get(id) !== ouvert : ranges.has(id)));
      poser(c, 'data-plus-choisi', !!id && !!selection && selection.has(id));
      poser(c, 'data-plus-parti', !!id && !!glisse && glisse.ids.includes(id));
    }
  }
  // Stremio réutilise les mêmes cases pour d'autres films : on remarque dès qu'un lien change, avant l'affichage.
  let suivie = null;
  const guetteur = new MutationObserver(() => { if (suivie && suivie.isConnected) { marquer(suivie); relire(); } });
  function suivre(grille) {
    if (suivie === grille) return;
    guetteur.disconnect();
    suivie = grille;
    if (grille) guetteur.observe(grille, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
  }

  let lecture = 0;
  function relire(delai = 150) {
    clearTimeout(lecture);
    lecture = setTimeout(async () => {
      if (!window.core) return;
      await charger();
      rendre();
      completer();
    }, delai);
  }
  async function charger() {
    const b = await bibliotheque();
    compte = b.uid || 'local';
    films = Object.fromEntries(Object.entries(b.films).filter(([, f]) => !f.removed));
    indexer();
  }
  window.Plus.dossiers = {
    liste: async () => { await charger(); return dossiers().map((d) => ({ id: d.id, nom: d.nom, films: presents(d) })); },
    relire: async () => { await charger(); rendre(); completer(); },
    // Range des titres dans le dossier de ce nom, créé au besoin. Ce qui est déjà rangé ailleurs ne bouge pas.
    async ajouter(nom, ids) {
      await charger();
      const nouveaux = ids.filter((id) => films[id] && !ranges.has(id));
      if (!nouveaux.length) return 0;
      const liste = dossiers().map((d) => ({ ...d, films: [...d.films] }));
      let d = liste.find((x) => x.nom === nom);
      if (!d) liste.push(d = { id: `d${Date.now().toString(36)}`, nom, films: [] });
      d.films.push(...nouveaux);
      enregistrer(liste);
      return nouveaux.length;
    },
    // Oublie des titres, et le dossier de ce nom s'il se retrouve vide.
    async oublier(nom, ids) {
      await charger();
      const lot = new Set(ids);
      enregistrer(dossiers().map((d) => ({ ...d, films: d.films.filter((id) => !lot.has(id)) })).filter((d) => d.nom !== nom || presents(d).length));
    },
  };
  // Les titres cachés ne remplissent pas l'écran : on demande la suite à Stremio jusqu'à tout avoir (dossier) ou remplir la page.
  let demande = false;
  async function completer() {
    const p = trouver();
    if (demande || !p || !p.grille) return;
    const manque = ouvert && dossier(ouvert)
      ? visibles().length < attendus(dossier(ouvert)).length : ranges.size > 0 && p.grille.scrollHeight <= p.grille.clientHeight + 400;
    if (!manque) return;
    demande = true;
    try {
      const s = await window.core.getState('library');
      if (s && s.selectable && s.selectable.nextPage) await window.core.dispatch({ action: 'LibraryWithFilters', args: { action: 'LoadNextPage' } }, 'library');
    } finally { demande = false; }
  }

  const icone = (nom) => {
    const s = document.createElement('span');
    s.className = 'plus-ico';
    s.innerHTML = { dossier: '<svg viewBox="0 0 24 24"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.6c.7 0 1.3.3 1.8.8L12.6 6.500h5.900A2.500 2.500 0 0 1 21 9v8.500a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 17.500z"/></svg>',
      plus: '<svg viewBox="0 0 24 24"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>',
      retour: '<svg viewBox="0 0 24 24"><path d="M14.700 5.300 8 12l6.700 6.700 1.400-1.400L10.800 12l5.300-5.300z"/></svg>',
      corbeille: '<svg viewBox="0 0 24 24"><path d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-.9 11a2 2 0 0 1-2 1.800H8.900a2 2 0 0 1-2-1.800z"/></svg>',
      choix: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.300 14.300-4-4 1.400-1.400 2.600 2.600 5.500-5.500 1.400 1.400z"/></svg>' }[nom];
    return s;
  };
  const bouton = (ico, texte, onclick, classe = '') => el('button', { type: 'button', className: `plus-bouton plus-avec-ico ${classe}`, title: texte, onclick }, ico && icone(ico), el('span', { textContent: texte }));

  // Ne redessine un bloc que si son contenu a changé : sinon nos propres changements nous rappelleraient sans fin.
  function bloc(classe, signature, parent, avant, dessiner) {
    let b = parent.querySelector(`:scope > .${classe}`);
    if (b && b.dataset.signature === signature) return b;
    const neuf = dessiner();
    neuf.classList.add(classe);
    neuf.dataset.signature = signature;
    if (b) b.replaceWith(neuf); else parent.insertBefore(neuf, avant);
    return neuf;
  }

  const tuile = (d) => {
    const dedans = presents(d);
    return el('button', { type: 'button', className: 'plus-dossier', 'data-plus-cible': d.id, title: d.nom, 'aria-label': `Dossier ${d.nom}, ${pluriel(dedans.length)}`,
      onclick: () => ouvrir(d.id) },
    el('span', { className: `plus-pile ${dedans.length ? '' : 'vide'}` }, dedans.length
      ? dedans.slice(0, 4).map((id) => el('img', { src: films[id].poster || '', alt: '', loading: 'lazy', draggable: false, onerror: (e) => { e.target.style.visibility = 'hidden'; } }))
      : icone('dossier')),
    el('b', { textContent: d.nom }), el('small', { textContent: pluriel(dedans.length) }));
  };
  function ouvrir(id) {
    ouvert = id; selection = null; ancre = null;
    const p = trouver();
    if (p && p.grille) p.grille.scrollTop = 0;
    rendre();
    completer();
  }

  function rendre() {
    const p = trouver();
    document.documentElement.toggleAttribute('data-plus-selection', !!(p && selection));
    if (!p || !p.barre || compte === null) { suivre(null); quai(); return; }
    const d = ouvert && dossier(ouvert);
    bloc('plus-outils', selection ? 'choix' : d ? 'dossier' : 'normal', p.barre, null, () => el('div', {},
      bouton('choix', selection ? 'Terminer' : 'Sélectionner', () => { selection = selection ? null : new Set(); ancre = null; rendre(); }, selection ? 'principal' : ''),
      bouton('plus', 'Nouveau dossier', () => creer()),
      !selection && !d && bouton('corbeille', 'Tout retirer', () => window.Plus.ouvrirVider())));

    const fil = p.page.querySelector(':scope > .plus-fil');
    if (!d) { if (fil) fil.remove(); } else {
      const n = presents(d).length, k = attendus(d).length;
      const detail = !n ? 'Dossier vide. Glisse des titres dessus depuis la bibliothèque.'
        : k === n ? pluriel(n) : k ? `${k} sur ${pluriel(n)}` : `Aucun titre avec ce filtre, ${pluriel(n)} au total. Change le filtre pour les voir.`;
      bloc('plus-fil', `${d.id}|${d.nom}|${detail}`, p.page, p.barre.nextSibling, () => el('div', {},
        bouton('retour', 'Bibliothèque', () => ouvrir(null)), el('h2', { textContent: d.nom }),
        el('span', { className: 'plus-nom', textContent: detail }),
        bouton(null, 'Renommer', () => renommer(d.id)), bouton(null, 'Supprimer le dossier', () => supprimer(d.id))));
    }

    if (p.grille) {
      suivre(p.grille);
      marquer(p.grille);
      const liste = d ? [] : dossiers();
      const signature = JSON.stringify(liste.map((x) => [x.id, x.nom, presents(x).length, presents(x).slice(0, 4)]));
      if (p.grille.dataset.plusDossiers !== signature || p.grille.querySelectorAll(':scope > .plus-dossier').length !== liste.length) {
        p.grille.querySelectorAll(':scope > .plus-dossier').forEach((x) => x.remove());
        p.grille.prepend(...liste.map(tuile));
        p.grille.dataset.plusDossiers = signature;
      }
    } else suivre(null);
    quai();
  }

  // --- Barre du bas : destinations, pour la sélection comme pour le glisser-déposer
  function quai() {
    const vieux = document.body.querySelector(':scope > .plus-quai');
    if (!surPlace() || (!selection && !glisse)) { if (vieux) vieux.remove(); return; }
    const n = glisse ? glisse.ids.length : selection.size;
    const signature = JSON.stringify([!!glisse, n, ouvert, dossiers().map((d) => [d.id, d.nom, presents(d).length])]);
    bloc('plus-quai', signature, document.body, null, () => {
      const vers = (cible) => () => { const ids = [...selection]; if (!ids.length) return; if (cible === 'nouveau') creer(ids); else ranger(ids, cible === 'sortir' ? null : cible); };
      const place = (cible, ico, nom, nb) => el('button', { type: 'button', className: 'plus-bouton plus-avec-ico', 'data-plus-cible': cible, disabled: !n, onclick: vers(cible) },
        icone(ico), el('span', { textContent: nom }), nb !== undefined && el('small', { textContent: nb }));
      return el('div', { role: 'toolbar', 'aria-label': 'Ranger dans un dossier' },
        el('div', { className: 'plus-quai-tete' },
          el('b', { textContent: glisse ? `Déposer ${pluriel(n)} dans` : n ? `${pluriel(n)} : déplacer dans` : 'Clique sur les titres à sélectionner' }),
          !glisse && el('button', { type: 'button', className: 'plus-lien', textContent: 'Tout sélectionner', onclick: () => { selection = new Set(tousIci()); rendre(); } }),
          !glisse && el('button', { type: 'button', className: 'plus-lien', textContent: 'Annuler', onclick: () => { selection = null; rendre(); } })),
        el('div', { className: 'plus-quai-lieux' },
          ouvert && place('sortir', 'retour', 'Sortir du dossier'),
          dossiers().filter((d) => d.id !== ouvert).map((d) => place(d.id, 'dossier', d.nom, presents(d).length)),
          place('nouveau', 'plus', 'Nouveau dossier')));
    });
  }

  // --- Sélection à la souris : bouton « Sélectionner », Ctrl+clic, Maj+clic
  const carteSous = (cible) => { const p = trouver(); const c = p && p.grille && cible instanceof Element && cible.closest('[data-plus-id]'); return c && c.parentElement === p.grille ? c : null; };
  let avaler = false; // le relâchement d'un glissement ne doit pas ouvrir le film
  window.addEventListener('click', (e) => {
    if (avaler) { avaler = false; e.preventDefault(); e.stopPropagation(); return; }
    const nav = e.target instanceof Element && e.target.closest('a[href="#/library"]');
    if (nav && ouvert) { ouvrir(null); return; }
    const c = carteSous(e.target);
    if (!c || (!selection && !e.ctrlKey && !e.shiftKey)) return;
    e.preventDefault(); e.stopPropagation();
    const id = c.dataset.plusId;
    selection = selection || new Set();
    const ordre = visibles().map((x) => x.dataset.plusId);
    if (e.shiftKey && ordre.includes(ancre)) {
      const [a, b] = [ordre.indexOf(ancre), ordre.indexOf(id)].sort((x, y) => x - y);
      ordre.slice(a, b + 1).forEach((x) => selection.add(x));
    } else {
      if (selection.has(id)) selection.delete(id); else selection.add(id);
      ancre = id;
    }
    rendre();
  }, true);

  // --- Glisser-déposer
  let prise = null, cible = null, x = 0, y = 0;
  window.addEventListener('dragstart', (e) => { if (carteSous(e.target)) e.preventDefault(); }, true); // le glisser du navigateur emporterait un lien
  window.addEventListener('pointerdown', (e) => {
    avaler = false;
    const c = e.button === 0 && e.pointerType !== 'touch' && !e.target.closest?.('[class*="menu-label-container-"], [class*="menu-container-"]') && carteSous(e.target);
    prise = c ? { id: c.dataset.plusId, x: e.clientX, y: e.clientY } : null;
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!prise && !glisse) return;
    if (!(e.buttons & 1)) return arreter();
    x = e.clientX; y = e.clientY;
    if (!glisse) {
      if (Math.hypot(x - prise.x, y - prise.y) < 7) return;
      commencer();
    }
    suivreSouris();
  }, true);
  function commencer() {
    const ids = selection && selection.has(prise.id) ? [...selection] : [prise.id];
    const fantome = el('div', { className: 'plus-fantome', 'aria-hidden': 'true' },
      ids.slice(0, 3).map((id) => el('img', { src: (films[id] || {}).poster || '', alt: '' })), ids.length > 1 && el('b', { textContent: ids.length }));
    document.body.append(fantome);
    glisse = { ids, fantome };
    document.documentElement.setAttribute('data-plus-glisse', '');
    window.getSelection().removeAllRanges();
    rendre();
    requestAnimationFrame(defiler);
  }
  function suivreSouris() {
    glisse.fantome.style.transform = `translate(${x + 14}px, ${y + 14}px)`;
    const sous = document.elementFromPoint(x, y);
    const c = sous && sous.closest('[data-plus-cible]');
    if (c === cible) return;
    if (cible) cible.classList.remove('visee');
    cible = c;
    if (cible) cible.classList.add('visee');
  }
  function defiler() { // près du bord haut ou bas de la grille, la liste avance toute seule
    if (!glisse) return;
    const p = trouver(), q = document.querySelector('.plus-quai');
    if (p && p.grille && !cible) {
      const r = p.grille.getBoundingClientRect(), bas = Math.min(r.bottom, q ? q.getBoundingClientRect().top : r.bottom);
      if (y < r.top + 60) p.grille.scrollTop -= 12; else if (y > bas - 60 && y < bas) p.grille.scrollTop += 12;
    }
    requestAnimationFrame(defiler);
  }
  function arreter() {
    prise = null;
    if (!glisse) return null;
    const { ids, fantome } = glisse;
    fantome.remove();
    glisse = null;
    document.documentElement.removeAttribute('data-plus-glisse');
    const lieu = cible && cible.dataset.plusCible;
    if (cible) cible.classList.remove('visee');
    cible = null;
    rendre();
    return { ids, lieu };
  }
  window.addEventListener('pointerup', (e) => {
    if (glisse) { x = e.clientX; y = e.clientY; suivreSouris(); }
    const fin = arreter();
    if (!fin) return;
    avaler = true;
    setTimeout(() => { avaler = false; }, 50);
    if (fin.lieu === 'nouveau') creer(fin.ids);
    else if (fin.lieu) ranger(fin.ids, fin.lieu === 'sortir' ? null : fin.lieu);
  }, true);
  window.addEventListener('pointercancel', arreter, true);
  window.addEventListener('blur', arreter);

  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && (glisse || selection)) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (glisse) arreter(); else { selection = null; rendre(); }
    } else if (e.ctrlKey && e.key.toLowerCase() === 'a' && trouver()?.grille && !e.target.closest?.('input, textarea')) {
      e.preventDefault(); e.stopImmediatePropagation();
      selection = new Set(tousIci());
      rendre();
    }
  }, true);
  window.addEventListener('hashchange', () => { if (!surPlace()) { arreter(); selection = null; rendre(); } else relire(0); });

  surveiller(() => { if (compte === null) relire(); else if (surPlace()) rendre(); });
})();
