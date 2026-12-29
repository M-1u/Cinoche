'use strict';
const assert = require('assert');
const { analyser, accepte, qualite } = require('../modules/analyse.js');

const cas = [
  ['Film.2024.2160p.UHD.BluRay.REMUX.DV.HDR10+.HEVC.TrueHD.7.1.Atmos-GRP\n👤 45 💾 62.3 GB',
    { codec: ['H.265 / HEVC'], resolution: ['4K'], image: ['Dolby Vision', 'HDR10+'], audio: ['Atmos', 'TrueHD', '7.1'], source: ['Remux'], pairs: 45, taille: 62.3 }],
  ['Film.2023.1080p.WEB-DL.DDP5.1.H.264-GRP 4,5 Go', { codec: ['H.264 / AVC'], resolution: ['1080p'], image: [], audio: ['Dolby Digital+', '5.1'], source: ['WEB-DL'], taille: 4.5 }],
  ['Serie S01E02 MULTi VFF 1080p WEBRip x265 10bit AAC 5.1', { codec: ['H.265 / HEVC'], image: ['10 bits'], audio: ['AAC', '5.1'], source: ['WEBRip'], langue: ['Français', 'Multi'] }],
  ['Film VOSTFR 720p HDTV x264 AC3', { codec: ['H.264 / AVC'], resolution: ['720p'], audio: ['Dolby Digital'], source: ['TV'], langue: ['VOSTFR'] }],
  ['Film.1999.DVDRip.XviD', { codec: ['MPEG'], resolution: ['SD'], image: [], source: ['DVD'] }],
  ['Film 2160p AV1 Opus 5.1 HDR10', { codec: ['AV1'], image: ['HDR'], audio: ['Opus', '5.1'] }],
  ['Film 1080p BluRay DTS-HD MA 5.1 AVC', { codec: ['H.264 / AVC'], audio: ['DTS-HD', '5.1'], source: ['Blu-ray'] }],
  ['Film 1080p BluRay DTS x264', { audio: ['DTS'], codec: ['H.264 / AVC'] }],
  ['Film 1080p DTS-X', { audio: ['DTS-HD'] }],
  ['Film 1080p DDP5.1.Atmos.H265', { audio: ['Atmos', 'Dolby Digital+', '5.1'], codec: ['H.265 / HEVC'] }],
  ['Film 1080p EAC3', { audio: ['Dolby Digital+'] }],
  ['Film.2024.HDCAM.x264', { source: ['CAM'] }],
  ['Film_2024_1080p_x265_WEB', { codec: ['H.265 / HEVC'], resolution: ['1080p'], source: ['WEB-DL'] }],
  ['Webcam story 2020', { codec: [], source: [], resolution: [] }],
  ['video.ts', { source: [] }],
  ['Débit 12 MB/s', { taille: null }],
  ['Pack 💾 700 MB', { taille: 700 / 1024 }],
  ['Film 1080p H265', { codec: ['H.265 / HEVC'] }],
  ['Film 1080p 10bitx265', { codec: ['H.265 / HEVC'], image: ['10 bits'] }],
  ['Film.2160p.x265HDR', { codec: ['H.265 / HEVC'] }],
  ['Film h-265 / X_265', { codec: ['H.265 / HEVC'] }],
  ['4ᴋ ʜᴇᴠᴄ ʜᴅʀ', { codec: ['H.265 / HEVC'], resolution: ['4K'], image: ['HDR'] }],
  ['𝗫𝟮𝟲𝟱 𝟭𝟬𝟴𝟬𝗽', { codec: ['H.265 / HEVC'], resolution: ['1080p'] }],
  ['Film 1080p 👤 265 💾 2 GB', { codec: [], pairs: 265 }],
  ['Film 1080p60 IMAX 🇮🇹 🇫🇷', { image: ['60 i/s', 'IMAX'], langue: ['Français', 'Italien'] }],
];
for (const [texte, attendu] of cas) {
  const r = analyser(texte);
  for (const [k, v] of Object.entries(attendu)) assert.deepStrictEqual(r[k], v, `${texte}\n  ${k}: ${JSON.stringify(r[k])} au lieu de ${JSON.stringify(v)}`);
}
assert.strictEqual(analyser('x', { videoSize: 2 * 1073741824, filename: 'a.x265.mkv' }).taille, 2);
assert.deepStrictEqual(analyser('x', { filename: 'a.x265.mkv' }).codec, ['H.265 / HEVC']);

assert(accepte(analyser('sans détail'), { codec: { 'Non indiqué': 1 } }) && !accepte(analyser('x265'), { codec: { 'Non indiqué': 1 } }));
const h = analyser('2160p HEVC 20 GB'), a = analyser('1080p x264 2 GB'), i = analyser('inconnu');
assert(accepte(h, { codec: { 'H.265 / HEVC': 1 } }) && !accepte(a, { codec: { 'H.265 / HEVC': 1 } }) && !accepte(i, { codec: { 'H.265 / HEVC': 1 } }));
assert(!accepte(h, { codec: { 'H.265 / HEVC': -1 } }) && accepte(a, { codec: { 'H.265 / HEVC': -1 } }) && accepte(i, { codec: { 'H.265 / HEVC': -1 } }));
assert(accepte(a, { codec: { 'H.265 / HEVC': 1, 'H.264 / AVC': 1 } }) && !accepte(a, { codec: { 'H.264 / AVC': 1 }, resolution: { '4K': 1 } }));
assert(!accepte(h, {}, 10) && accepte(a, {}, 10) && accepte(i, {}, 10));
assert(qualite(h) > qualite(a) && qualite(a) > qualite(analyser('2160p HDCAM')));
console.log(`analyse : ${cas.length} noms de fichiers et les règles de filtre OK`);
