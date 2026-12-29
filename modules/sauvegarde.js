// Sauvegarde : un fichier avec dossiers, design, réglages et journal. Ni compte, ni mot de passe, ni add-ons.
(function () {
  'use strict';
  const { LINUX, el, fenetre, message, ancienNom } = window.Plus;
  const PREFIXE = 'cinoche', AVANT = 'cinoche-avant';
  const HORS = new Set(['cinoche-fiches', AVANT]); // se retrouve tout seul
  const NOMS = { 'cinoche': 'design et réglages', 'cinoche-dossiers': 'dossiers', 'cinoche-journal': 'films Letterboxd', 'cinoche-a-chercher': 'films à chercher' };
  let f = null;

  const mienne = (k) => (k === PREFIXE || k.startsWith(`${PREFIXE}-`)) && !HORS.has(k);
  const donnees = () => Object.fromEntries(Object.keys(localStorage).filter(mienne).map((k) => [k, localStorage[k]]));
  const contenu = (d) => Object.keys(NOMS).filter((k) => k in d).map((k) => NOMS[k]).join(', ') || 'rien';
  function remplacer(d) {
    for (const k of Object.keys(localStorage).filter(mienne)) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v);
  }

  async function enregistrer() {
    const jour = new Date();
    const nom = `Cinoche sauvegarde ${jour.getFullYear()}-${String(jour.getMonth() + 1).padStart(2, '0')}-${String(jour.getDate()).padStart(2, '0')}.json`;
    const texte = JSON.stringify({ application: 'cinoche', version: 1, date: jour.toISOString(), donnees: donnees() }, null, 1);
    if (LINUX) {
      try {
        const r = await fetch('/__plus/sauvegarde', { method: 'POST', body: texte });
        if (!r.ok) throw new Error(r.status);
        return accueil(`Sauvegarde enregistrée : ${await r.text()}`);
      } catch (e) { console.error('Cinoche', e); return accueil(null, "La sauvegarde n'a pas pu être écrite dans ton dossier Téléchargements."); }
    }
    // Pas de showSaveFilePicker : Windows y affiche un avertissement qui inquiète pour rien.
    const lien = el('a', { href: URL.createObjectURL(new Blob([texte], { type: 'application/json' })), download: nom });
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 30000);
    return accueil(`Sauvegarde envoyée dans tes Téléchargements : ${nom}`);
  }

  function lire(texte) {
    const s = JSON.parse(texte);
    if (!s || ancienNom(String(s.application)) !== 'cinoche' || !s.donnees || typeof s.donnees !== 'object') throw new Error('format');
    const d = {};
    for (const [cle, v] of Object.entries(s.donnees)) {
      const k = ancienNom(cle);
      if (!mienne(k) || typeof v !== 'string') continue;
      const valeur = JSON.parse(v);
      if (!valeur || typeof valeur !== 'object') throw new Error('format');
      d[k] = v;
    }
    if (!Object.keys(d).length) throw new Error('format');
    return { donnees: d, date: new Date(s.date) };
  }

  async function choisir(fichier) {
    let s;
    try { s = lire(await fichier.text()); } catch { return accueil(null, "Ce fichier n'est pas une sauvegarde de Cinoche."); }
    const quand = isNaN(s.date) ? '' : ` du ${s.date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    f.montrer(el('p', { className: 'plus-import-bilan', textContent: `Sauvegarde${quand}. Contient : ${contenu(s.donnees)}.` }),
      el('p', { textContent: 'Elle remplacera les dossiers et réglages Cinoche de ce PC. Ta bibliothèque et ton compte Stremio ne changent pas. Tu pourras revenir en arrière.' }),
      el('div', { className: 'plus-ligne-import' }, el('button', { type: 'button', className: 'plus-bouton principal', textContent: 'Remettre cette sauvegarde', onclick: () => appliquer(s.donnees) }),
        el('button', { type: 'button', className: 'plus-bouton', textContent: 'Annuler', onclick: () => accueil() })));
    return undefined;
  }
  function appliquer(d) {
    const avant = donnees();
    try {
      localStorage.setItem(AVANT, JSON.stringify(avant));
      remplacer(d);
    } catch (e) { console.error('Cinoche', e); remplacer(avant); return accueil(null, "Pas assez de place pour cette sauvegarde. Rien n'a changé."); }
    location.reload();
    return undefined;
  }

  function accueil(note, erreur) {
    if (!f) { if (note) message(note); return; }
    const fichier = el('input', { type: 'file', accept: '.json', hidden: true, onchange: () => { if (fichier.files[0]) choisir(fichier.files[0]); } });
    let avant = null;
    try { avant = JSON.parse(localStorage.getItem(AVANT)); } catch { /* illisible : pas de retour proposé */ }
    f.montrer(
      note && el('p', { className: 'plus-import-ok', role: 'status', textContent: note }),
      erreur && el('p', { className: 'plus-import-erreur', role: 'alert', textContent: erreur }),
      el('p', { textContent: `Un fichier avec tout ce que tu as fait dans Cinoche (${contenu(donnees())}). Garde-le pour un autre PC, ou au cas où. Il ne contient ni ton compte ni tes add-ons.` }),
      fichier,
      el('div', { className: 'plus-ligne-import' }, el('button', { type: 'button', className: 'plus-bouton principal', textContent: 'Enregistrer une sauvegarde', onclick: enregistrer }),
        el('button', { type: 'button', className: 'plus-bouton', textContent: 'Remettre une sauvegarde', onclick: () => fichier.click() }),
        avant && el('button', { type: 'button', className: 'plus-bouton', textContent: 'Revenir à avant', title: 'Annule la dernière sauvegarde remise', onclick: () => appliquer(avant) })));
  }
  window.Plus.ouvrirSauvegarde = () => { if (!f) { f = fenetre('Sauvegarde', 'plus-sauvegarde', () => { f = null; }); accueil(); } };
})();
