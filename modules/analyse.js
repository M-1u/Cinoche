// Lit les caractéristiques d'un flux dans son nom, sa description et son nom de fichier.
(function (racine) {
  'use strict';
  const mot = (motif, options = 'i') => new RegExp(`(?<![\\p{L}\\d])(?:${motif})(?![\\p{L}\\d])`, options + 'u');

  // Pour chaque groupe : [libellé, motif]. "seul" = une seule valeur, la première qui correspond.
  const GROUPES = [
    { id: 'codec', nom: 'Codec', seul: true, valeurs: [
      ['AV1', mot('av1')],
      // Sans exiger d'espace autour : on voit souvent « 10bitx265 » ou « x265HDR ».
      ['H.265 / HEVC', /hevc|hvc1|hev1|(?<!\d)[xh][ ._-]?265(?!\d)/iu],
      ['H.264 / AVC', /(?<!\d)[xh][ ._-]?264(?!\d)|(?<![\p{L}\d])avc1?(?![\p{L}\d])/iu],
      ['VP9', mot('vp9')],
      ['MPEG', mot('xvid|divx|mpeg-?[24]|vc-?1')]] },
    { id: 'resolution', nom: 'Résolution', seul: true, valeurs: [
      ['4K', mot('2160[pi]?|4k|uhd')],
      ['1440p', mot('1440p|2k')],
      ['1080p', mot('1080[pi]?|fhd|full ?hd')],
      ['720p', mot('720[pi]?')],
      ['SD', mot('(?:576|540|480|360|240)[pi]?|sd|dvdrip')]] },
    { id: 'image', nom: 'Image', valeurs: [
      ['Dolby Vision', mot('dolby[ .-]?vision|dovi|dv')],
      ['HDR10+', /(?<![\p{L}\d])hdr10(?:\+|p(?:lus)?(?![\p{L}\d]))/iu],
      ['HDR', /(?<![\p{L}\d])hdr(?:10)?(?![\p{L}\d+])/iu],
      ['HLG', mot('hlg')],
      ['SDR', mot('sdr')],
      ['10 bits', /(?<!\d)10[ ._-]?bits?|(?<![\p{L}\d])(?:hi10p?|main ?10)(?![\p{L}\d])|hevc10/iu],
      ['60 i/s', mot('(?:50|59[.,]94|60)[ .]?fps|(?:2160|1080|720)p(?:50|60)')],
      ['IMAX', mot('imax')],
      ['3D', mot('3d|h-?sbs|half-?sbs')]] },
    { id: 'audio', nom: 'Audio', valeurs: [
      ['Atmos', mot('(?:ddp?a?[\\d.]*)?atmos|ddpa[\\d.]*')],
      ['TrueHD', mot('true-?hd[\\d.]*')],
      ['DTS-HD', mot('dts[ .:-]?(?:hd(?:[ .-]?(?:ma|hra?))?[\\d.]*|x(?!\\d)|ma[\\d.]*)')],
      ['DTS', mot('dts(?:-?es)?(?![ .:-]?(?:hd|x(?!\\d)|ma)(?!\\p{L}))[\\d.]*')],
      ['Dolby Digital+', /(?<![\p{L}\d])(?:e-?ac-?3|ddp[a\d.]*|dd\+[\d.]*)(?!\p{L})/iu],
      ['Dolby Digital', /(?<![\p{L}\d-])(?:ac-?3|dd[ .]?[257]\.[01])(?![\p{L}\d])/iu],
      ['AAC', mot('(?:he-?)?aac[\\d.]*')],
      ['FLAC', mot('flac[\\d.]*')],
      ['Opus', mot('opus[\\d.]*')],
      ['7.1', /(?<!\d|\d\.)7\.1(?![\d]|\.\d)/],
      ['5.1', /(?<!\d|\d\.)5\.1(?![\d]|\.\d)/]] },
    { id: 'source', nom: 'Source', seul: true, valeurs: [
      ['CAM', /(?<![\p{L}\d])(?:(?:HD-?)?CAM(?:-?RIP)?|(?:HD-?)TS|TELESYNC|TeleSync|HDCam|CamRip)(?![\p{L}\d])/u],
      ['Remux', mot('(?:bd)?remux')],
      ['Blu-ray', mot('blu-?ray|b[dr]-?rip')],
      ['WEB-DL', mot('web-?dl|web(?![ .-]?rip)')],
      ['WEBRip', mot('web[ .-]?rip')],
      ['TV', mot('[hp]dtv(?:rip)?|tvrip')],
      ['DVD', mot('dvd(?:-?rip|scr|r|[59])?')]] },
    { id: 'langue', nom: 'Langue', valeurs: [
      ['Français', /(?<![\p{L}\d])(?:true-?french|french|français|francais|vf[fqi2]?)(?![\p{L}\d])|🇫🇷/iu],
      ['VOSTFR', mot('vost(?:fr)?|subfrench')],
      ['Multi', mot('multi(?:[ .-]?(?:audio|langues?|language))?')],
      ['Anglais', /(?<![\p{L}\d])(?:english|eng|vo)(?![\p{L}\d])|🇬🇧|🇺🇸/iu],
      ['Espagnol', /(?<![\p{L}\d])(?:spanish|español|castellano|latino|esp|spa)(?![\p{L}\d])|🇪🇸|🇲🇽/iu],
      ['Italien', /(?<![\p{L}\d])(?:italian|ita)(?![\p{L}\d])|🇮🇹/iu],
      ['Allemand', /(?<![\p{L}\d])(?:german|deutsch|ger|deu)(?![\p{L}\d])|🇩🇪/iu],
      ['Japonais', /(?<![\p{L}\d])(?:japanese|jpn|jap)(?![\p{L}\d])|🇯🇵/iu]] },
  ];
  const INCONNU = 'Non indiqué';
  const valeursDe = (a, id) => (a[id].length ? a[id] : [INCONNU]);

  // Certains add-ons décorent leur texte (ʜᴇᴠᴄ, 𝗫𝟮𝟲𝟱) : on revient à des lettres normales.
  const PETITES = Object.fromEntries([...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ'].map((c, i) => [c, 'abcdefghijklmnopqrstuvwyz'[i]]));
  const simplifier = (t) => t.replace(/[ᴀ-ᴢʙɢʜɪʟɴʀʏꜰꜱǫ]/gu, (c) => PETITES[c] || c)
    .normalize('NFKC').replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '');

  const UNITES = { k: 1 / 1048576, m: 1 / 1024, g: 1, t: 1024 };
  function tailleGo(texte, octets) {
    if (octets > 0) return octets / 1073741824;
    let max = 0; // un pack affiche parfois deux tailles : on garde celle précédée de 💾, sinon la première
    const re = /(💾\s*)?(\d+(?:[.,]\d+)?)\s*([kmgt])(?:i?b|o)(?![\p{L}\d/])/giu;
    for (const m of texte.matchAll(re)) {
      const v = parseFloat(m[2].replace(',', '.')) * UNITES[m[3].toLowerCase()];
      if (m[1]) return v;
      if (!max) max = v;
    }
    return max || null;
  }
  function sources(texte) {
    const m = /(?:👤|👥|🌱|(?<![\p{L}])seed(?:er)?s?\s*:?)\s*(\d+)/iu.exec(texte);
    return m ? +m[1] : null;
  }

  function analyser(texte, indices = {}) {
    const t = simplifier([texte, indices.filename].filter(Boolean).join('\n'));
    const r = { taille: tailleGo(t, indices.videoSize), pairs: sources(t) };
    for (const g of GROUPES) {
      const trouves = g.valeurs.filter(([, re]) => re.test(t)).map(([nom]) => nom);
      r[g.id] = g.seul ? trouves.slice(0, 1) : trouves;
    }
    return r;
  }

  const RANG = { resolution: ['SD', '720p', '1080p', '1440p', '4K'], source: ['CAM', 'DVD', 'TV', 'WEBRip', 'WEB-DL', 'Blu-ray', 'Remux'] };
  const rang = (a, g) => RANG[g].indexOf(a[g][0]) + 1;
  const qualite = (a) => rang(a, 'resolution') * 1000 + rang(a, 'source') * 100
    + (a.image.includes('Dolby Vision') ? 40 : 0) + (a.image.some((x) => x.startsWith('HDR')) ? 30 : 0)
    + (a.audio.includes('Atmos') ? 5 : 0) - (a.source[0] === 'CAM' ? 5000 : 0);

  // filtres = { codec: { HEVC: 1, AV1: -1 }, ... } ; 1 = voulu, -1 = exclu
  function groupeAccepte(a, id, choix) {
    const e = Object.entries(choix || {});
    const valeurs = valeursDe(a, id);
    if (e.some(([v, s]) => s < 0 && valeurs.includes(v))) return false;
    const voulus = e.filter(([, s]) => s > 0);
    return !voulus.length || voulus.some(([v]) => valeurs.includes(v));
  }
  function accepte(a, filtres, tailleMax, saufGroupe) {
    if (tailleMax && a.taille && a.taille > tailleMax) return false;
    return GROUPES.every((g) => g.id === saufGroupe || groupeAccepte(a, g.id, filtres[g.id]));
  }

  const api = { GROUPES, INCONNU, valeursDe, simplifier, analyser, accepte, qualite };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.PlusAnalyse = api;
})(typeof self !== 'undefined' ? self : this);
