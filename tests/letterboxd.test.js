'use strict';
// Lancer : stremio-runtime.exe tests/letterboxd.test.js
const assert = require('assert');
const { filmsDuCsv, lireExport, associer } = require('../modules/letterboxd.js');
const octets = (t) => { const b = Buffer.from(t); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const m = (name, releaseInfo) => ({ id: name + releaseInfo, name, releaseInfo });
const f = (nom, annee) => ({ nom, annee });

assert.deepStrictEqual(filmsDuCsv('\ufeffDate,Name,Year,Letterboxd URI\r\n1,"Moi, ""toi""",2001,x\r\n1,Sans année,,x\r\n'), [f('Moi, "toi"', 2001), f('Sans année', 0)]);
assert.strictEqual(filmsDuCsv('a,b\n1,2'), null);

const sur = (film, liste, id) => { const r = associer(film, liste); assert.ok(r.sur && r.choix.id === id, film.nom); };
sur(f('Dune', 1984), [m('Dune', '2021'), m('Dune', '1984')], 'Dune1984');
sur(f('Parasite', 2019), [m('Parasite', '1982'), m('Parasite', '2019')], 'Parasite2019');
sur(f('Amélie', 2001), [m('Amelie', '2001')], 'Amelie2001');
sur(f('The Intouchables', 2011), [m('Intouchables', '2012')], 'Intouchables2012');
assert.strictEqual(associer(f('Dune', 1984), [m('Dune', '2021')]).choix, null, 'autre année : pas le même film');
assert.strictEqual(associer(f('Sans année', 0), [m('Sans année', '2001')]).sur, false);
assert.strictEqual(associer(f('Crash', 2005), [m('Crash', '2004'), m('Crash', '2006')]).sur, false, 'deux candidats à égalité');
assert.strictEqual(associer(f('Obsession', 2026), [m('Obsession', '2025'), m('Obsession', '2026')]).sur, false, 'homonyme à un an près');
const seven = associer(f('Se7en', 1995), [m('Seven', '1995'), m("Kaori Ohnuki's SM Se7en", '1996')]);
assert.ok(!seven.sur && seven.choix.name === 'Seven');

(async () => {
  assert.strictEqual((await lireExport('watched.csv', octets('Name,Year\nDune,2021\nDune,2021\nDune,1984\n'))).vus.length, 2);
  const w = await lireExport('watchlist.csv', octets('Name,Year\nDune,2021\n'));
  assert.deepStrictEqual([w.vus, w.aVoir, w.complet], [[], [f('Dune', 2021)], false]);
  const d = await lireExport('diary.csv', octets('Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-02-02,Dune,2021,x,4.5,,,2026-01-31\n2026-05-05,Dune,2021,y,,Yes,,2026-05-04\n'));
  assert.deepStrictEqual(d.journal, [{ ...f('Dune', 2021), dates: [['2026-01-31', 0], ['2026-05-04', 1]], note: 4.5 }]);
  assert.ok(d.complet);
  await assert.rejects(lireExport('x.zip', octets('PK pas une archive')));
  await assert.rejects(lireExport('x.csv', octets('')), /format/);
  console.log('letterboxd : lecture et association OK');
})().catch((e) => { console.error(e); process.exit(1); });