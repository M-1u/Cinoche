'use strict';
// Add-on Stremio : catalogues calculés à partir de Cinemeta (le catalogue officiel de Stremio).
const SOURCE = 'https://v3-cinemeta.strem.io/catalog';
const DUREE_CACHE = 6 * 3600e3;
const PAGE = 100;

const note = (m) => parseFloat(m.imdbRating) || 0;
const minutes = (m) => {
  const t = String(m.runtime || '');
  const h = /(\d+)\s*h/.exec(t), min = /(\d+)\s*m/.exec(t);
  return h || min ? (h ? h[1] * 60 : 0) + (min ? +min[1] : 0) : 0;
};
const annee = (m) => parseInt(m.releaseInfo || m.year, 10) || 0;
const genres = (m) => m.genres || m.genre || [];
const aGenre = (m, ...g) => genres(m).some((x) => g.includes(x));
const francais = (m) => /^\s*France/.test(m.country || '');
const cetteAnnee = () => new Date().getFullYear();

// Mélange stable pour la journée : la rangée change chaque jour, pas à chaque ouverture.
function melangeDuJour(liste) {
  const jour = new Date().toDateString();
  const cle = (s) => { let h = 2166136261; for (const c of jour + s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  return [...liste].sort((a, b) => cle(a.id) - cle(b.id));
}

const CATALOGUES = [
  { type: 'movie', id: 'plus-court', name: 'Ce soir, moins de 1h40', sources: ['top', 'imdbRating'], pages: 8,
    garder: (m) => minutes(m) >= 60 && minutes(m) <= 100 && note(m) >= 6.3 },
  { type: 'movie', id: 'plus-recents', name: 'Récents et bien notés', sources: ['top', 'annee'], pages: 6,
    garder: (m) => annee(m) >= cetteAnnee() - 1 && note(m) >= 6.8 },
  { type: 'movie', id: 'plus-france', name: 'Cinéma français', sources: ['top', 'imdbRating'], pages: 14, garder: francais },
  { type: 'movie', id: 'plus-frissons', name: 'Soirée frissons', sources: ['top/genre=Horror', 'top/genre=Thriller'], pages: 4,
    garder: (m) => aGenre(m, 'Horror', 'Thriller') && note(m) >= 6.5 },
  { type: 'movie', id: 'plus-famille', name: 'En famille', sources: ['top/genre=Family', 'top/genre=Animation'], pages: 4,
    garder: (m) => aGenre(m, 'Family', 'Animation') && !aGenre(m, 'Horror', 'Thriller', 'War') && note(m) >= 6.5 },
  { type: 'movie', id: 'plus-surprise', name: 'Surprise du jour', sources: ['imdbRating', 'top'], pages: 8,
    garder: (m) => note(m) >= 7.3, ordre: melangeDuJour },
  { type: 'series', id: 'plus-episodes-courts', name: 'Épisodes de moins de 35 min', sources: ['top', 'imdbRating'], pages: 8,
    garder: (m) => minutes(m) > 0 && minutes(m) <= 35 && note(m) >= 7 },
  { type: 'series', id: 'plus-series-france', name: 'Séries françaises', sources: ['top', 'imdbRating'], pages: 14, garder: francais },
];

const GENRES = ['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy',
  'History', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'Thriller', 'War'];

const manifeste = {
  id: 'local.cinoche.catalogues', version: '1.0.0', name: 'Cinoche Catalogues',
  description: 'Rangées sur mesure : soirée courte, cinéma français, récents bien notés, surprise du jour...',
  resources: ['catalog'], types: ['movie', 'series'], idPrefixes: ['tt'],
  catalogs: CATALOGUES.map(({ type, id, name }) => ({
    type, id, name, extra: [{ name: 'genre', options: GENRES, isRequired: false }, { name: 'skip', isRequired: false }] })),
};

const cachePages = new Map();
let actifs = 0;
const attente = [];
async function limite(f) { // 6 requêtes à la fois au maximum vers Cinemeta
  if (actifs >= 6) await new Promise((r) => attente.push(r));
  actifs++;
  try { return await f(); } finally { actifs--; const s = attente.shift(); if (s) s(); }
}

function page(type, source, skip) {
  const [id, filtre] = source === 'annee' ? ['year', `genre=${cetteAnnee()}`] : source.split('/');
  const extra = [filtre, skip ? `skip=${skip}` : ''].filter(Boolean).join('&');
  const url = `${SOURCE}/${type}/${id}${extra ? '/' + extra : ''}.json`;
  const vu = cachePages.get(url);
  if (vu && Date.now() - vu.t < DUREE_CACHE) return vu.p;
  const p = limite(async () => {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`Cinemeta ${r.status}`);
    return (await r.json()).metas || [];
  }).catch((e) => { cachePages.delete(url); console.error(url, e.message); return []; });
  cachePages.set(url, { t: Date.now(), p });
  return p;
}

async function construire(c) {
  const demandes = [];
  for (const s of c.sources) for (let i = 0; i < c.pages; i++) demandes.push(page(c.type, s, i * 50));
  const vus = new Set();
  const liste = (await Promise.all(demandes)).flat().filter((m) => {
    if (!m || !m.id || !m.poster || vus.has(m.id) || !c.garder(m)) return false;
    vus.add(m.id);
    return true;
  });
  return c.ordre ? c.ordre(liste) : liste;
}

const apercu = (m) => ({
  id: m.id, type: m.type, name: m.name, poster: m.poster, background: m.background, logo: m.logo,
  description: m.description, releaseInfo: m.releaseInfo, imdbRating: m.imdbRating, runtime: m.runtime,
  genres: genres(m), links: m.links, trailerStreams: m.trailerStreams, behaviorHints: m.behaviorHints,
});

// ---- Page d'accueil : le cycle d'une personne ----
const PERSONNES = ['Clint Eastwood', 'Louis de Funès', 'Steven Spielberg', 'Catherine Deneuve', 'Hayao Miyazaki', 'Meryl Streep',
  'Jean-Paul Belmondo', 'Alfred Hitchcock', 'Sigourney Weaver', 'Christopher Nolan', 'Isabelle Huppert', 'Denzel Washington',
  'Alain Delon', 'Martin Scorsese', 'Jodie Foster', 'Akira Kurosawa', 'Juliette Binoche', 'Tom Hanks', 'Lino Ventura',
  'Quentin Tarantino', 'Cate Blanchett', 'Jean Reno', 'Stanley Kubrick', 'Marion Cotillard', 'Harrison Ford', 'Ridley Scott',
  'Leonardo DiCaprio', 'Brad Pitt', 'Natalie Portman', 'Omar Sy', 'Jean Dujardin', 'Audrey Tautou', 'Gérard Depardieu', 'Romy Schneider',
  'Al Pacino', 'Robert De Niro', 'Morgan Freeman', 'Tim Burton', 'David Fincher', 'Denis Villeneuve', 'Luc Besson', 'Bong Joon Ho',
  'Jackie Chan', 'Scarlett Johansson', 'Nicole Kidman', 'Viola Davis', 'Bruce Willis', 'Keanu Reeves', 'Vincent Cassel', 'Léa Seydoux'];
const fiches = new Map();

function fiche(id) {
  if (!fiches.has(id)) {
    fiches.set(id, limite(async () => {
      const r = await fetch(`https://v3-cinemeta.strem.io/meta/movie/${id}.json`, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`Cinemeta ${r.status}`);
      return (await r.json()).meta || null;
    }).catch(() => { fiches.delete(id); return null; }));
  }
  return fiches.get(id);
}
const liste = (x) => (Array.isArray(x) ? x : x ? String(x).split(/,\s*/) : []);

async function filmographie(nom) {
  const trouves = await page('movie', `top/search=${encodeURIComponent(nom)}`, 0);
  let candidats = await Promise.all(trouves.map((m) => fiche(m.id)));
  const auGenerique = (m) => m && [...liste(m.cast), ...liste(m.director)].includes(nom);
  if (candidats.filter(auGenerique).length < 12) { // recherche trop maigre : on complète avec les grands catalogues
    const demandes = [];
    for (const s of ['top', 'imdbRating']) for (let i = 0; i < 14; i++) demandes.push(page('movie', s, i * 50));
    for (const g of ['Western', 'Adventure', 'War', 'Crime']) for (let i = 0; i < 3; i++) demandes.push(page('movie', `top/genre=${g}`, i * 50));
    candidats = [...new Map([...candidats, ...(await Promise.all(demandes)).flat()].filter(auGenerique).map((m) => [m.id, m])).values()];
  }
  const films = candidats
    // La recherche ramène aussi des homonymes et des documentaires : on vérifie le générique.
    .filter((m) => m && m.poster && annee(m) && !aGenre(m, 'Documentary') && auGenerique(m));
  return films.sort((a, b) => annee(a) - annee(b) || String(a.released).localeCompare(String(b.released)));
}

// Le numéro est tiré au sort par la page d'accueil.
async function hommage(numero) {
  for (let i = 0; i < 4; i++) { // si une personne a trop peu de films, on passe à la suivante
    const rang = (numero + i) % PERSONNES.length;
    const films = await filmographie(PERSONNES[rang]);
    if (films.length >= 5) return { nom: PERSONNES[rang], rang, total: PERSONNES.length, films: films.map(apercu) };
  }
  return null;
}

// Recherche d'un film par son titre. Contrairement à page(), une panne est signalée : « pas trouvé » doit vouloir dire pas trouvé.
async function rechercher(titre) {
  const r = await limite(() => fetch(`${SOURCE}/movie/top/search=${encodeURIComponent(titre)}.json`, { signal: AbortSignal.timeout(15000) })
    .then(async (x) => { if (!x.ok) throw new Error(`Cinemeta ${x.status}`); return x.json(); }));
  return (r.metas || []).slice(0, 30).map(apercu);
}

// Le strict nécessaire sur un film, gardé ensuite par la page : durée, genres, réalisateurs, note, année, sortie.
const resume = (m) => ({ nom: m.name, m: minutes(m), g: genres(m), r: [].concat(m.director || []).filter(Boolean), n: note(m), a: annee(m), s: String(m.released || '').slice(0, 10) });
async function fiche(id) {
  const r = await limite(() => fetch(`https://v3-cinemeta.strem.io/meta/movie/${id}.json`, { signal: AbortSignal.timeout(15000) }));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Cinemeta ${r.status}`);
  const { meta } = await r.json();
  return meta && meta.name ? resume(meta) : null;
}

// Réserve de films connus et bien notés, pour « On regarde quoi ce soir ? ».
async function populaires(genre) {
  const suite = genre ? `/genre=${genre}` : '';
  const pages = await Promise.all(['top', 'imdbRating'].flatMap((s) => [0, 1, 2, 3, 4, 5].map((i) => page('movie', s + suite, i * 50))));
  const films = [...new Map(pages.flat().map((m) => [m.id, m])).values()].filter((m) => m.poster && note(m) >= 6.3);
  if (!films.length) throw new Error('aucun film reçu');
  return films.map((m) => ({ id: m.id, poster: m.poster, ...resume(m) }));
}

async function repondre(chemin) {
  if (chemin === '/manifest.json') return manifeste;
  const q = /^\/recherche\/([^]{1,200})\.json$/.exec(chemin);
  if (q) return { films: await rechercher(q[1]) };
  const fi = /^\/fiche\/(tt\d{5,12})\.json$/.exec(chemin);
  if (fi) return { fiche: await fiche(fi[1]) };
  const po = /^\/populaires\/([\w-]+)\.json$/.exec(chemin);
  if (po && (po[1] === 'tous' || GENRES.includes(po[1]))) return { films: await populaires(po[1] === 'tous' ? '' : po[1]) };
  const h = /^\/hommage\/(\d{1,4})\.json$/.exec(chemin);
  if (h) return { hommage: await hommage(+h[1]) };
  const m = /^\/catalog\/(movie|series)\/([\w-]+)(?:\/(.+))?\.json$/.exec(chemin);
  const c = m && CATALOGUES.find((x) => x.type === m[1] && x.id === m[2]);
  if (!c) return null;
  const extra = new URLSearchParams(m[3] || '');
  const skip = Math.max(0, parseInt(extra.get('skip'), 10) || 0);
  let liste = await construire(c);
  if (extra.get('genre')) liste = liste.filter((x) => aGenre(x, extra.get('genre')));
  return { metas: liste.slice(skip, skip + PAGE).map(apercu) };
}

module.exports = { repondre, manifeste };
