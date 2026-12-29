'use strict';
// Cinoche : sert l'interface officielle de Stremio en local en y ajoutant nos modules.
// N'écoute que sur 127.0.0.1. Aucune dépendance : tourne avec le Node livré avec Stremio.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const catalogues = require('./catalogues.js');

const PORT = Number(process.env.CINOCHE_PORT) || 11480;
const HOTE = `127.0.0.1:${PORT}`;
const ORIGINE = `http://${HOTE}`;
const AMONT = 'https://web.stremio.com';
const PORTS_LECTURE = new Set(['11470', '11471', '11472', '11473', '11474']);
const MODULES = path.join(__dirname, 'modules');
const LINUX = process.platform === 'linux';
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

// Redirige les appels de l'interface vers le serveur de lecture (127.0.0.1:1147x)
// par notre relais de même origine : ce serveur n'accepte que les adresses officielles.
const PONT = `(()=>{const o=self.fetch,re=/^http:\\/\\/(?:127\\.0\\.0\\.1|localhost):(1147[0-4])(\\/.*)?$/;
self.fetch=function(i,n){const u=typeof i==='string'?i:i instanceof URL?i.href:i&&i.url,m=re.exec(u||'');
if(!m)return o.call(self,i,n);const c='${ORIGINE}/__lecture/'+m[1]+(m[2]||'/');
return o.call(self,i instanceof Request?new Request(c,i):c,n)}})();\n`;

const memoire = new Map(); // fichiers versionnés (chemin avec empreinte), donc immuables

function envoyer(res, code, type, corps, entetes = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-cache', ...entetes });
  res.end(corps);
}

// Écran d'ouverture : cache le chargement, puis s'efface dès que l'interface est affichée (15 s au plus).
const OUVERTURE = `<div id="cinoche-ouverture"><style>
#cinoche-ouverture{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.5rem;background:#120d0a;color:#fff4e2;font-family:'Segoe UI',sans-serif;pointer-events:none;transition:opacity .25s}
#cinoche-ouverture img{width:7rem;height:7rem;margin-bottom:1rem}
#cinoche-ouverture b{font-size:2rem;font-weight:600}
#cinoche-ouverture span{font-size:1.1rem;color:#cdbfae}
</style><img src="/__plus/logo.svg" alt=""><b>Cinoche</b><span>Basé sur Stremio</span></div>
<script>(()=>{const e=document.getElementById('cinoche-ouverture'),debut=Date.now();const t=setInterval(()=>{const d=Date.now()-debut;
if(d<15000&&(d<900||!document.querySelector('#app [class*="nav-bar"],#app [class*="intro-container"]')))return;
clearInterval(t);e.style.opacity=0;setTimeout(()=>e.remove(),300)},100)})()</script>`;

// Bloque les autres sites web : mauvais Host (DNS rebinding) ou origine étrangère.
function memeOrigine(req) {
  const site = req.headers['sec-fetch-site'];
  if (req.headers.origin && req.headers.origin !== ORIGINE) return false;
  return !site || site === 'same-origin' || site === 'none';
}

function relayerLecture(req, res, url) {
  const m = /^\/__lecture\/(\d+)(\/.*)$/.exec(url.pathname);
  if (!m || !PORTS_LECTURE.has(m[1])) return envoyer(res, 404, 'text/plain', 'Introuvable');
  const entetes = { ...req.headers, host: `127.0.0.1:${m[1]}` };
  for (const h of ['origin', 'referer', 'cookie', 'connection']) delete entetes[h];
  const amont = http.request(
    { host: '127.0.0.1', port: Number(m[1]), method: req.method, path: m[2] + url.search, headers: entetes },
    (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); r.on('error', () => res.destroy()); });
  amont.on('error', () => (res.headersSent ? res.destroy() : envoyer(res, 502, 'text/plain', 'Serveur de lecture injoignable')));
  res.on('close', () => amont.destroy());
  req.pipe(amont);
}

async function interfaceOfficielle(req, res, url) {
  const cle = url.pathname;
  let f = memoire.get(cle);
  if (!f) {
    const r = await fetch(AMONT + cle + url.search, { signal: AbortSignal.timeout(30000) });
    f = { code: r.status, type: r.headers.get('content-type') || 'application/octet-stream', corps: Buffer.from(await r.arrayBuffer()) };
    if (r.ok && cle === '/') {
      const html = f.corps.toString('utf8');
      if (!html.includes('</head>')) throw new Error('page officielle inattendue');
      const version = Date.now();
      f.corps = Buffer.from(html
        .replace('</head>', `<link rel="stylesheet" href="/__plus/style.css?${version}"><script>${PONT}</script></head>`)
        .replace(/<title>[^<]*<\/title>/, '<title>Cinoche, basé sur Stremio</title>')
        .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" type="image/svg+xml" href="/__plus/logo.svg">')
        .replace('<body>', () => '<body>' + OUVERTURE)
        .replace('</body>', ['analyse', 'commun', 'flux', 'film', 'lecteur', 'accueil', 'decouvrir', 'dossiers', 'letterboxd', 'import', 'infos', 'soiree', 'annee', 'vider', 'sauvegarde', 'reglages', 'design', 'fenetre']
          .map((n) => `<script src="/__plus/${n}.js?${version}"></script>`).join('') + '</body>'));
    } else if (r.ok && cle.endsWith('/scripts/worker.js')) {
      f.corps = Buffer.concat([Buffer.from(PONT), f.corps]);
    }
    if (r.ok && /^\/[0-9a-f]{40}\//.test(cle)) memoire.set(cle, f);
  }
  envoyer(res, f.code, f.type, req.method === 'HEAD' ? undefined : f.corps);
}

// Linux : la fenêtre de Stremio n'enregistre pas les téléchargements, on écrit donc la sauvegarde ici.
async function lireCorps(req) {
  const morceaux = [];
  let taille = 0;
  for await (const m of req) { taille += m.length; if (taille > 20e6) throw new Error('sauvegarde trop grosse'); morceaux.push(m); }
  return Buffer.concat(morceaux).toString('utf8');
}
function ecrireSauvegarde(texte) {
  if (JSON.parse(texte).application !== 'cinoche') throw new Error('pas une sauvegarde');
  const maison = require('os').homedir();
  let dossier = path.join(maison, 'Downloads');
  try { // le nom du dossier dépend de la langue : Téléchargements, Descargas…
    const lu = fs.readFileSync(path.join(process.env.XDG_CONFIG_HOME || path.join(maison, '.config'), 'user-dirs.dirs'), 'utf8');
    const m = /^XDG_DOWNLOAD_DIR="(.+)"$/m.exec(lu);
    if (m) dossier = m[1].replace(/^\$HOME/, maison);
  } catch { /* pas de réglage : Downloads */ }
  // Jamais créé ici : dans le Flatpak, un dossier absent serait temporaire et le fichier serait perdu.
  if (!fs.existsSync(dossier)) throw new Error(`dossier introuvable : ${dossier}`);
  const d = new Date(), deux = (n) => String(n).padStart(2, '0');
  const nom = `Cinoche sauvegarde ${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
  for (let n = 1; ; n++) {
    const fichier = path.join(dossier, `${nom}${n > 1 ? ` (${n})` : ''}.json`);
    try { fs.writeFileSync(fichier, texte, { flag: 'wx' }); return fichier; } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
}

const serveur = http.createServer(async (req, res) => {
  try {
    if (req.headers.host !== HOTE) return envoyer(res, 403, 'text/plain', 'Refusé');
    const url = new URL(req.url, ORIGINE);
    const p = url.pathname;

    if (p.startsWith('/__lecture/')) {
      if (!memeOrigine(req)) return envoyer(res, 403, 'text/plain', 'Refusé');
      return relayerLecture(req, res, url);
    }
    const f = /^\/__plus\/fenetre\/(pret|reduire|agrandir|deplacer|restaurer)$/.exec(p);
    if (f && req.method === 'POST') {
      if (req.headers.origin !== ORIGINE || !memeOrigine(req)) return envoyer(res, 403, 'text/plain', 'Refusé');
      return envoyer(res, 200, 'text/plain', await ordreFenetre(f[1]));
    }
    if (LINUX && p === '/__plus/sauvegarde' && req.method === 'POST') {
      if (req.headers.origin !== ORIGINE || !memeOrigine(req)) return envoyer(res, 403, 'text/plain', 'Refusé');
      return envoyer(res, 200, 'text/plain; charset=utf-8', ecrireSauvegarde(await lireCorps(req)));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return envoyer(res, 405, 'text/plain', 'Refusé');
    if (p === '/__plus/ping') return envoyer(res, 200, 'text/plain', 'cinoche');
    if (p.startsWith('/__plus/')) {
      const nom = path.basename(p);
      const fichier = path.join(MODULES, nom);
      if (!TYPES[path.extname(nom)] || !fs.existsSync(fichier)) return envoyer(res, 404, 'text/plain', 'Introuvable');
      return envoyer(res, 200, TYPES[path.extname(nom)], fs.readFileSync(fichier));
    }
    if (p.startsWith('/catalogues/')) {
      const rep = await catalogues.repondre(decodeURIComponent(p.slice('/catalogues'.length)));
      return envoyer(res, rep ? 200 : 404, 'application/json; charset=utf-8', JSON.stringify(rep || { err: 'introuvable' }),
        { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'max-age=1800' });
    }
    // Pas de service worker : il figerait une ancienne version de l'interface.
    if (p === '/service-worker.js') return envoyer(res, 404, 'text/plain', 'Désactivé');
    await interfaceOfficielle(req, res, url);
  } catch (e) {
    console.error(req.url, e.message);
    if (res.headersSent) res.destroy();
    else envoyer(res, 502, 'text/plain; charset=utf-8', 'Cinoche : interface officielle injoignable. Vérifie ta connexion.');
  }
});

// Stremio ne sait que se fermer depuis sa page : réduire et agrandir passent par un petit assistant Windows,
// lancé avec Stremio. Il donne aussi à la fenêtre son icône et son nom.
let numeroStremio = 0, assistant = null, attentes = [];
function ordreFenetre(ordre) {
  if (LINUX || !numeroStremio) return Promise.resolve('absente');
  if (!assistant) {
    const a = assistant = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
      path.join(__dirname, 'fenetre.ps1'), '-Numero', String(numeroStremio)], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    const fin = () => { if (assistant === a) { assistant = null; attentes.splice(0).forEach((f) => f('absente')); } };
    a.on('error', fin);
    a.on('exit', fin);
    a.stdin.on('error', fin);
    require('readline').createInterface({ input: a.stdout }).on('line', (l) => { const f = attentes.shift(); if (f) f(l.trim()); });
  }
  return new Promise((ok) => { attentes.push(ok); assistant.stdin.write(`${ordre}\n`); });
}

function lancerStremio() {
  const exe = process.argv[2];
  if (!exe) return console.log(`Cinoche prêt : ${ORIGINE}/`);
  const stremio = spawn(exe, LINUX ? [`--url=${ORIGINE}/`] : [`--webui-url=${ORIGINE}/`, '--no-splash'], { stdio: 'ignore' });
  numeroStremio = stremio.pid || 0;
  if (numeroStremio) ordreFenetre('identite'); // icône et nom dans la barre des tâches
  stremio.on('error', (e) => { console.error(e.message); process.exit(1); });
  stremio.on('exit', () => process.exit(0)); // Stremio quitté : le serveur s'arrête aussi
}

serveur.on('error', async (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  const autre = await fetch(`${ORIGINE}/__plus/ping`).then((r) => r.text()).catch(() => '');
  if (autre === 'cinoche') return lancerStremio();
  console.error(`Le port ${PORT} est déjà utilisé par un autre programme.`);
  process.exit(2);
});
serveur.listen(PORT, '127.0.0.1', () => {
  // Linux : Stremio est ouvert mais pas par nous, il garderait son interface d'origine. cinoche.sh l'explique.
  if (process.env.CINOCHE_DEJA_OUVERT) process.exit(3);
  lancerStremio();
});
