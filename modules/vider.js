// « Tout retirer » : enlève tous les films (ou séries) de la bibliothèque du compte, et peut les remettre.
// Stremio garde la fiche d'un titre retiré, avec le « vu » et la position de lecture : le remettre rend tout.
(function () {
  'use strict';
  const { el, fenetre, bibliotheque } = window.Plus;
  const CLE = 'cinoche-retires'; // { compte: [identifiants retirés ici] }
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  const MOTS = { movie: 'film', series: 'série' };
  const compter = (n, type) => `${n} ${MOTS[type] || 'titre'}${n > 1 ? 's' : ''}`;
  const accord = (n, type) => `retiré${type === 'series' ? 'e' : ''}${n > 1 ? 's' : ''}`;

  let f = null, stop = false, enCours = false;
  const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } };
  function garder(compte, ids) {
    const tout = lire();
    if (ids.length) tout[compte] = ids; else delete tout[compte];
    if (Object.keys(tout).length) localStorage.setItem(CLE, JSON.stringify(tout)); else localStorage.removeItem(CLE);
  }
  async function etat() {
    const { uid, films } = await bibliotheque();
    const compte = uid || 'local';
    return { compte, films, presents: Object.values(films).filter((x) => !x.removed && x.type !== 'other'),
      retires: (lire()[compte] || []).filter((id) => films[id] && films[id].removed) };
  }

  const p = (textContent) => el('p', { textContent });
  const bouton = (textContent, onclick, classe = '') => el('button', { type: 'button', className: `plus-bouton ${classe}`, textContent, onclick });
  const montrer = (...contenu) => { if (f) f.montrer(...contenu); };

  // Un titre à la fois : Stremio envoie chacun au compte, on ne le bouscule pas.
  async function enchainer(verbe, ids, agir) {
    const barre = el('progress', { max: ids.length, value: 0, 'aria-label': verbe }), texte = p('');
    montrer(texte, barre, el('div', { className: 'plus-ligne-import' }, bouton('Arrêter', () => { stop = true; })));
    let n = 0;
    for (const id of ids) {
      texte.textContent = `${verbe} : ${n} sur ${ids.length}`;
      if (stop) break;
      await agir(id);
      barre.value = ++n;
      await attendre(100);
    }
    await attendre(800);
    await window.Plus.dossiers.relire();
    return n;
  }
  async function occuper(tache) {
    if (enCours) return;
    enCours = true; stop = false;
    try { await tache(); } catch (e) { console.error('Cinoche', e); await accueil(null, "Stremio n'a pas répondu. Les titres déjà traités sont enregistrés, tu peux recommencer."); }
    enCours = false;
  }

  const retirer = (ids, type) => occuper(async () => {
    const { compte, retires } = await etat();
    garder(compte, [...new Set([...retires, ...ids])]); // noté avant : même si tout s'arrête en route, on saura les remettre
    const n = await enchainer('Titres retirés', ids, (id) => window.core.dispatch({ action: 'Ctx', args: { action: 'RemoveFromLibrary', args: id } }));
    const apres = await etat();
    garder(compte, apres.retires);
    const faits = ids.filter((id) => apres.films[id] && apres.films[id].removed).length;
    await accueil(`${compter(faits, type)} ${accord(faits, type)} de la bibliothèque.${n < ids.length ? ' Arrêté en route.' : ''}`,
      faits < n && `Stremio n'a pas enregistré ${compter(n - faits, type)}, réessaie.`);
  });
  const remettre = () => occuper(async () => {
    const { compte, films, retires } = await etat();
    await enchainer('Titres remis', retires, (id) => {
      const x = films[id];
      return window.core.dispatch({ action: 'Ctx', args: { action: 'AddToLibrary', args: { id, type: x.type, name: x.name, poster: x.poster || null, posterShape: x.posterShape || 'poster', behaviorHints: x.behaviorHints || {} } } });
    });
    const reste = (await etat()).retires;
    garder(compte, reste);
    const n = retires.length - reste.length;
    await accueil(`${compter(n)} de retour dans la bibliothèque.`);
  });

  async function accueil(note, erreur) {
    if (!f) return;
    const { presents, retires } = await etat();
    const ranges = new Set((await window.Plus.dossiers.liste()).flatMap((d) => d.films));
    const lots = [['movie', 'Films'], ['series', 'Séries'], [null, 'Tout']].map(([type, nom]) => ({ type, nom, titres: presents.filter((x) => !type || x.type === type) }))
      .filter((l) => l.titres.length);
    let choisi = note ? null : lots[0], laisser = false; // juste après un retrait, pas de bouton rouge : un clic de trop viderait la suite
    const puces = el('div', { className: 'plus-puces', role: 'group', 'aria-label': 'Quoi retirer' });
    const valider = bouton('', () => retirer(cibles(), choisi.type), 'danger');
    const cibles = () => choisi.titres.map((x) => x._id).filter((id) => !laisser || !ranges.has(id));
    const caseDossiers = el('label', {}, el('input', { type: 'checkbox', onchange: (e) => { laisser = e.target.checked; maj(); } }), el('span', {}));
    function maj() {
      const n = cibles().length, dedans = choisi.titres.filter((x) => ranges.has(x._id)).length;
      puces.replaceChildren(...lots.map((l) => el('button', { type: 'button', className: `plus-puce ${l === choisi ? 'voulu' : ''}`, 'aria-pressed': String(l === choisi), textContent: `${l.nom} (${l.titres.length})`,
        onclick: () => { choisi = l; maj(); puces.children[lots.indexOf(l)].focus(); } })));
      caseDossiers.hidden = !dedans;
      caseDossiers.lastChild.textContent = `Garder ce qui est rangé dans mes dossiers (${dedans})`;
      valider.textContent = n ? `Retirer ${compter(n, choisi.type)}` : 'Rien à retirer';
      valider.disabled = !n;
    }
    if (choisi) maj();
    montrer(
      note && el('p', { className: 'plus-import-ok', role: 'status', textContent: note }),
      erreur && el('p', { className: 'plus-import-erreur', role: 'alert', textContent: erreur }),
      !lots.length && !note && p('Ta bibliothèque est vide.'),
      choisi && lots.length > 1 && puces,
      choisi && caseDossiers,
      choisi && p("Les titres sont retirés de ton compte Stremio, donc aussi sur tes autres appareils, et des lectures en cours. Ce que tu as vu reste marqué comme vu."),
      el('div', { className: 'plus-ligne-import' }, choisi && valider,
        retires.length > 0 && bouton(`Remettre ${compter(retires.length)} ${accord(retires.length)}`, remettre, note ? 'principal' : ''),
        bouton(note ? 'Terminé' : 'Annuler', () => f.boite.close())));
  }

  window.Plus.ouvrirVider = () => {
    if (f) return;
    f = fenetre('Tout retirer de la bibliothèque', 'plus-vider', () => { stop = true; f = null; });
    if (enCours) montrer(p("L'arrêt précédent se termine. Ferme et rouvre dans un instant."));
    else accueil();
  };
})();
