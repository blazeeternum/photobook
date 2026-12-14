/* WanderMemo — export.js: EPUB export (real .epub file), PDF print export, photo download */
'use strict';
window.Exporter = (() => {
  const { esc, fmtDate, fmtRange, modal, toast, loadImg, saveBlob } = U;

  /* ============ pure-JS ZIP writer (STORE method — valid EPUB) ============ */
  let CRC_T = null;
  function crcTable() {
    if (CRC_T) return CRC_T;
    CRC_T = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      CRC_T[n] = c >>> 0;
    }
    return CRC_T;
  }
  function crc32(u8) {
    const t = crcTable(); let c = 0 ^ 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = (c >>> 8) ^ t[(c ^ u8[i]) & 0xFF];
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    const now = new Date();
    const time = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
    const date = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const lh = new Uint8Array(30), dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true); dv.setUint16(8, 0, true);
      dv.setUint16(10, time, true); dv.setUint16(12, date, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
      chunks.push(lh, name, data);
      central.push({ name, crc, size: data.length, offset, time, date });
      offset += 30 + name.length + data.length;
    }
    const cdStart = offset; let cdSize = 0;
    for (const c of central) {
      const rec = new Uint8Array(46), dv = new DataView(rec.buffer);
      dv.setUint32(0, 0x02014b50, true);
      dv.setUint16(4, 20, true); dv.setUint16(6, 20, true); dv.setUint16(8, 0x0800, true); dv.setUint16(10, 0, true);
      dv.setUint16(12, c.time, true); dv.setUint16(14, c.date, true);
      dv.setUint32(16, c.crc, true); dv.setUint32(20, c.size, true); dv.setUint32(24, c.size, true);
      dv.setUint16(28, c.name.length, true);
      dv.setUint32(42, c.offset, true);
      chunks.push(rec, c.name);
      cdSize += 46 + c.name.length;
    }
    const eocd = new Uint8Array(22), dv3 = new DataView(eocd.buffer);
    dv3.setUint32(0, 0x06054b50, true);
    dv3.setUint16(8, central.length, true); dv3.setUint16(10, central.length, true);
    dv3.setUint32(12, cdSize, true); dv3.setUint32(16, cdStart, true);
    chunks.push(eocd);
    return new Blob(chunks, { type: 'application/epub+zip' });
  }
  const dataURLtoU8 = dURL => {
    const b64 = dURL.split(',')[1];
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  };

  /* ============ raster helpers ============ */
  async function blobToDataURL(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); }); }
  async function canvasFromImage(src, maxDim) {
    const im = await loadImg(src);
    const c = document.createElement('canvas');
    const s = Math.min(1, maxDim / Math.max(im.naturalWidth, im.naturalHeight));
    c.width = Math.max(1, Math.round(im.naturalWidth * s));
    c.height = Math.max(1, Math.round(im.naturalHeight * s));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(im, 0, 0, c.width, c.height);
    return { canvas: c, im };
  }
  async function photoDataURL(meta, maxDim = 1400) {
    let blob = await DB.getBlob(meta.id);
    if (!blob && meta.src) { try { blob = await (await fetch(meta.src)).blob(); } catch (e) { return null; } }
    if (!blob) return null;
    try {
      const url = URL.createObjectURL(blob);
      const { canvas } = await canvasFromImage(url, maxDim);
      URL.revokeObjectURL(url);
      return canvas.toDataURL('image/jpeg', 0.86);
    } catch (e) { return null; }
  }
  async function svgToDataURL(svg, outW, outH) {
    const img = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    const c = document.createElement('canvas');
    c.width = outW; c.height = outH;
    c.getContext('2d').drawImage(img, 0, 0, outW, outH);
    return c.toDataURL('image/png');
  }
  async function rasterScrap(page, trip, srcOf, W = 1000) {
    const H = Math.round(W * 4 / 3);
    const html = Scrap.pageToHTML(page, trip, srcOf, W);
    const fontB64 = await Scrap.ensureFontB64();
    const fontStyle = fontB64 ? `<style>@font-face{font-family:'Caveat';src:url(data:font/woff2;base64,${fontB64}) format('woff2');}</style>` : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${fontStyle}` +
      `<foreignObject x="0" y="0" width="${W}" height="${H}"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${W}px;height:${H}px;font-family:Georgia,serif">${html}</div></foreignObject></svg>`;
    try { return await svgToDataURL(svg, Math.round(W * 1.5), Math.round(H * 1.5)); }
    catch (e) { console.warn('scrap raster failed', e); return null; }
  }
  async function rasterMap(trip) {
    try { return await svgToDataURL(WorldMap.buildSVG({ trip }), 1400, 700); } catch (e) { return null; }
  }
  async function composeCover(trip, photoDataURLimg) {
    const W = 1200, H = 1600;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    // paper base
    const g0 = x.createLinearGradient(0, 0, 0, H);
    g0.addColorStop(0, '#FBF4E4'); g0.addColorStop(1, '#E8DFD2');
    x.fillStyle = g0; x.fillRect(0, 0, W, H);
    if (photoDataURLimg) {
      const im = await loadImg(photoDataURLimg);
      const s = Math.max(W / im.naturalWidth, (H - 260) / im.naturalHeight);
      const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
      x.drawImage(im, (W - dw) / 2, 0, dw, dh);
      const g = x.createLinearGradient(0, H - 300, 0, H);
      g.addColorStop(0, 'rgba(60,51,44,0)'); g.addColorStop(1, 'rgba(40,32,26,.55)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    } else {
      const g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#B9C6AF'); g.addColorStop(1, '#8A9A82');
      x.fillStyle = g; x.fillRect(0, 0, W, H - 300);
    }
    // frame + title block
    x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 3;
    x.strokeRect(34, 34, W - 68, H - 300 - 34);
    x.textAlign = 'center';
    x.fillStyle = '#3C332C';
    x.font = '600 22px Georgia, serif';
    x.fillText((trip.flag ? trip.flag + '  ' : '') + (trip.country || '').toUpperCase(), W / 2, H - 212);
    x.font = 'italic 64px Georgia, serif';
    x.fillStyle = '#2c2620';
    const title = trip.name.length > 26 ? trip.name.slice(0, 25) + '…' : trip.name;
    x.fillText(title, W / 2, H - 138);
    x.font = '22px Georgia, serif';
    x.fillStyle = '#6d6154';
    x.fillText(fmtRange(trip.start, trip.end, DB.state.settings.dateFormat), W / 2, H - 96);
    x.font = '16px Georgia, serif';
    x.fillStyle = '#5f5346';
    x.fillText('A  W A N D E R M E M O   P H O T O   B O O K', W / 2, H - 52);
    return c.toDataURL('image/jpeg', 0.9);
  }

  /* ============ EPUB ============ */
  const CSS = `@charset "utf-8";
@font-face{font-family:'Caveat';src:url('../fonts/caveat.woff2') format('woff2');font-weight:normal;font-style:normal}
body{margin:0;font-family:Georgia,'Times New Roman',serif;color:#3C332C;background:#F8F5EF;line-height:1.75;padding:0 4%}
h1,h2,h3{font-family:Georgia,serif;font-weight:normal;color:#3C332C}
.pb{page-break-before:always}
.kicker{font-size:.7em;letter-spacing:.35em;text-transform:uppercase;color:#8A7D6C;text-align:center;margin:2.2em 0 .4em}
h1.book-title{font-size:2.1em;text-align:center;line-height:1.25;margin:.2em 0}
.rule{width:56px;height:2px;background:#A8B5A0;margin:1em auto}
.intro{font-style:italic;text-align:center;color:#6d6154;margin:1.6em 8%}
.meta{text-align:center;color:#8A7D6C;font-size:.75em;letter-spacing:.22em;text-transform:uppercase}
h2.chapter{font-size:.85em;letter-spacing:.4em;text-transform:uppercase;text-align:center;color:#8A7D6C;border-top:1px solid #D9CFBE;border-bottom:1px solid #D9CFBE;padding:.9em 0;margin:0 0 1.6em}
figure.photo{text-align:center;margin:1.4em 0;page-break-inside:avoid}
figure.photo img{max-width:88%;max-height:85vh;border:10px solid #ffffff;box-shadow:0 2px 8px rgba(60,51,44,.25)}
figure.photo.alt img{border-width:4px}
figcaption{font-family:'Caveat','Segoe Script',cursive;font-size:1.1em;color:#5f5346;text-align:center;padding:.6em 6% 0}
figcaption .meta{display:block;font-style:normal;margin-top:.35em}
figure.full{text-align:center;margin:0;padding:0;page-break-inside:avoid}
figure.full img{max-width:100%;margin:0 auto}
.entry{margin:2em 0}
.entry .meta{margin-bottom:.8em}
.entry p{margin:0 0 .85em;text-align:justify}
.entry p:first-of-type::first-letter{font-size:2.9em;float:left;line-height:.85;padding:.06em .12em 0 0;color:#71825F}
.entry blockquote{border-left:3px solid #A8B5A0;margin:1em 0 .6em;padding:.1em 1em;color:#6d6154;font-style:italic}
.coverpage{margin:0;padding:0;text-align:center}
.coverpage img{width:100%;margin:0}
.stats{margin:2em 4%}
.stats .row{display:block;border-bottom:1px solid #D9CFBE;padding:.8em .2em}
.stats .n{display:inline-block;min-width:2.2em;font-size:2em;color:#71825F;text-align:right;margin-right:.5em}
.stats .l{font-size:.75em;letter-spacing:.28em;text-transform:uppercase;color:#8A7D6C}
.colophon{text-align:center;font-style:italic;margin-top:5em}
.colophon .meta{font-style:normal;margin-top:1.6em}
`;

  function xhtml(title, body) {
    return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en">
<head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="../css/book.css"/></head>
<body>${body}</body></html>`;
  }

  async function epub(trip) {
    const prog = modal({
      title: 'Building your EPUB…',
      body: `<div class="progressbar"><i style="width:4%"></i></div><div class="hint" data-st>Preparing photos…</div>`,
      foot: '',
    });
    const bar = prog.body.querySelector('.progressbar i');
    const st = prog.body.querySelector('[data-st]');
    const step = (frac, label) => { bar.style.width = Math.round(frac * 100) + '%'; if (label) st.textContent = label; };
    try {
      const style = DB.state.settings.dateFormat;
      const photos = [];
      let i = 0;
      for (const p of trip.photos) {
        step(.05 + .45 * (++i / Math.max(1, trip.photos.length)), `Preparing photo ${i} of ${trip.photos.length}…`);
        const d = await photoDataURL(p);
        photos.push({ meta: p, d });
      }
      const scraps = [];
      const srcOf = pid => { const ph = photos.find(x => x.meta.id === pid); return ph ? (ph.d || '') : ''; };
      i = 0;
      for (const pg of trip.scrap.pages) {
        step(.5 + .2 * (++i / Math.max(1, trip.scrap.pages.length)), `Rendering scrapbook page ${i}…`);
        scraps.push(await rasterScrap(pg, trip, srcOf));
      }
      step(.74, 'Drawing the map…');
      const mapImg = await rasterMap(trip);
      step(.8, 'Designing the cover…');
      const covMeta = trip.photos.find(p => p.id === trip.cover) || trip.photos[0];
      const covPh = covMeta ? photos.find(x => x.meta.id === covMeta.id && x.d) : null;
      const coverD = await composeCover(trip, covPh ? covPh.d : null);

      /* files */
      const files = [];
      files.push({ name: 'mimetype', data: 'application/epub+zip' });
      files.push({
        name: 'META-INF/container.xml', data: `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
      });
      files.push({ name: 'OEBPS/css/book.css', data: CSS });
      let fontAdded = false;
      try {
        const fontRes = await fetch('assets/fonts/Caveat-Regular.woff2');
        if (fontRes.ok) { files.push({ name: 'OEBPS/fonts/caveat.woff2', data: new Uint8Array(await fontRes.arrayBuffer()) }); fontAdded = true; }
      } catch (e) { /* font optional */ }
      const uid = 'urn:uuid:' + (trip.id + '-wm').replace(/[^a-z0-9-]/gi, '').padEnd(36, '0').slice(0, 36);
      const uuidv4 = ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 2).toString(16));
      const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');

      const manifest = [];
      if (fontAdded) manifest.push(`<item id="font-caveat" href="fonts/caveat.woff2" media-type="application/font-woff2"/>`);
      const spine = [];
      const navItems = [];
      let docId = 0;
      const addDoc = (id, file, title, inNav, tocLabel) => {
        manifest.push(`<item id="${id}" href="text/${file}" media-type="application/xhtml+xml"/>`);
        spine.push(`<itemref idref="${id}"/>`);
        if (inNav !== false) navItems.push(`<li><a href="${file}">${esc(tocLabel || title)}</a></li>`);
      };
      const addImg = (id, file, mime, extra) => {
        manifest.push(`<item id="${id}" href="images/${file}" media-type="${mime}"${extra || ''}/>`);
      };

      step(.86, 'Binding the pages…');
      // cover image
      files.push({ name: 'OEBPS/images/cover.jpg', data: dataURLtoU8(coverD) });
      addImg('img-cover', 'cover.jpg', 'image/jpeg', ' properties="cover-image"');
      // photos
      const photoFiles = [];
      photos.forEach((ph, idx) => {
        if (!ph.d) return;
        const fn = `ph-${String(idx + 1).padStart(3, '0')}.jpg`;
        files.push({ name: 'OEBPS/images/' + fn, data: dataURLtoU8(ph.d) });
        addImg(`img-ph-${idx}`, fn, 'image/jpeg');
        photoFiles.push({ ph, fn, idx });
      });
      // scrap rasters
      scraps.forEach((d, idx) => {
        if (!d) return;
        const fn = `scrap-${idx + 1}.png`;
        files.push({ name: 'OEBPS/images/' + fn, data: dataURLtoU8(d) });
        addImg(`img-scrap-${idx}`, fn, 'image/png');
      });
      if (mapImg) {
        files.push({ name: 'OEBPS/images/map.png', data: dataURLtoU8(mapImg) });
        addImg('img-map', 'map.png', 'image/png');
      }

      // cover page
      files.push({
        name: 'OEBPS/text/cover.xhtml', data: xhtml('Cover', `<div class="coverpage"><img src="../images/cover.jpg" alt="${esc(trip.name)}"/></div>`),
      });
      manifest.push(`<item id="cover" href="text/cover.xhtml" media-type="application/xhtml+xml"/>`);
      spine.unshift(`<itemref idref="cover" linear="yes"/>`);

      // title page
      files.push({
        name: 'OEBPS/text/title.xhtml',
        data: xhtml('Title Page', `<div class="pb"></div><p class="kicker">A photo book by ${esc(DB.state.settings.displayName)}</p>
<h1 class="book-title">${esc(trip.name)}</h1><div class="rule"></div>
<p class="intro">${esc(trip.description || 'A journey worth remembering.')}</p>
<p class="meta">${esc(trip.flag || '')} ${esc(trip.country || '')}<br/>${fmtRange(trip.start, trip.end, style)}</p>`),
      });
      addDoc('title', 'title.xhtml', 'Title Page', true, 'Title page');

      // photo pages
      let n = 0;
      photoFiles.forEach(({ ph, fn, idx }) => {
        n++;
        const m = ph.meta;
        const heading = n === 1 ? '<h2 class="chapter">Photographs</h2>' : '';
        files.push({
          name: `OEBPS/text/photo-${String(n).padStart(3, '0')}.xhtml`,
          data: xhtml(m.caption || m.name, `${n === 1 ? '<div class="pb"></div>' : ''}${heading}
<section><figure class="photo${n % 2 ? '' : ' alt'}"><img src="../images/${fn}" alt="${esc(m.caption || m.name)}"/>
<figcaption>${esc(m.caption || m.name)}${m.date || m.loc ? `<span class="meta">${esc([fmtDate(m.date, style), m.loc].filter(Boolean).join(' · '))}</span>` : ''}</figcaption>
</figure></section>`),
        });
        addDoc(`photo-${n}`, `photo-${String(n).padStart(3, '0')}.xhtml`, m.caption || m.name, n === 1, 'Photographs');
      });

      // scrapbook pages
      let s = 0;
      scraps.forEach((d, idx) => {
        if (!d) return;
        s++;
        files.push({
          name: `OEBPS/text/scrap-${String(s).padStart(3, '0')}.xhtml`,
          data: xhtml(`Scrapbook ${s}`, `${s === 1 ? '<div class="pb"></div><h2 class="chapter">Scrapbook</h2>' : ''}
<figure class="full"><img src="../images/scrap-${idx + 1}.png" alt="Scrapbook page ${s}"/><figcaption>Page ${s}</figcaption></figure>`),
        });
        addDoc(`scrap-${s}`, `scrap-${String(s).padStart(3, '0')}.xhtml`, `Scrapbook ${s}`, s === 1, 'Scrapbook');
      });

      // journal
      if (trip.journal.length) {
        const entries = trip.journal.map(e => `<div class="entry"><p class="meta">${fmtDate(e.date, style)}${e.mood ? '  ' + esc(e.mood) : ''}</p>${e.html}</div>`).join('');
        files.push({
          name: 'OEBPS/text/journal.xhtml',
          data: xhtml('Travel Journal', `<div class="pb"></div><h2 class="chapter">Travel Journal</h2>${entries}`),
        });
        addDoc('journal', 'journal.xhtml', 'Travel Journal', true, 'Travel journal');
      }

      // map
      if (mapImg) {
        files.push({
          name: 'OEBPS/text/map.xhtml',
          data: xhtml('The Route', `<div class="pb"></div><h2 class="chapter">The Route</h2><figure class="full"><img src="../images/map.png" alt="Map"/></figure>`),
        });
        addDoc('map', 'map.xhtml', 'The Route', true, 'The route');
      }

      // stats
      const days = trip.start && trip.end ? Math.max(1, Math.round((new Date(trip.end) - new Date(trip.start)) / 864e5) + 1) : 0;
      files.push({
        name: 'OEBPS/text/stats.xhtml',
        data: xhtml('By the numbers', `<div class="pb"></div><h2 class="chapter">By the Numbers</h2><div class="stats">
<div class="row"><span class="n">${trip.photos.length}</span><span class="l">Photographs</span></div>
<div class="row"><span class="n">${days || '—'}</span><span class="l">Days on the road</span></div>
<div class="row"><span class="n">${trip.dests.length}</span><span class="l">Destinations</span></div>
<div class="row"><span class="n">${trip.journal.length}</span><span class="l">Journal entries</span></div>
</div>`),
      });
      addDoc('stats', 'stats.xhtml', 'By the numbers', true, 'By the numbers');

      // colophon
      files.push({
        name: 'OEBPS/text/colophon.xhtml',
        data: xhtml('Colophon', `<div class="pb"></div><div class="colophon"><p>See you on the next one.</p><p class="meta">${esc(trip.name)}<br/>${fmtRange(trip.start, trip.end, style)}<br/>Bound with WanderMemo</p></div>`),
      });
      addDoc('colophon', 'colophon.xhtml', 'Colophon', true, 'Colophon');

      // nav
      files.push({
        name: 'OEBPS/text/nav.xhtml',
        data: `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en">
<head><meta charset="utf-8"/><title>Contents</title><link rel="stylesheet" type="text/css" href="../css/book.css"/></head>
<body><nav epub:type="toc" id="toc"><h1 style="font-size:1.3em;text-align:center">Contents</h1><ol>${navItems.join('')}</ol></nav></body></html>`,
      });
      manifest.push(`<item id="nav" href="text/nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`);

      // ncx
      files.push({
        name: 'OEBPS/toc.ncx',
        data: `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="${uuidv4}"/></head>
<docTitle><text>${esc(trip.name)}</text></docTitle>
<navMap>${navItems.map((it, i) => {
          const m = it.match(/href="([^"]+)">([^<]+)</);
          return `<navPoint id="np${i}" playOrder="${i + 1}"><navLabel><text>${m[2]}</text></navLabel><content src="text/${m[1]}"/></navPoint>`;
        }).join('')}</navMap></ncx>`,
      });
      manifest.push(`<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`);

      // opf
      files.push({
        name: 'OEBPS/content.opf',
        data: `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">${uuidv4}</dc:identifier>
<dc:title>${esc(trip.name)}</dc:title>
<dc:creator>${esc(DB.state.settings.displayName)}</dc:creator>
<dc:language>en</dc:language>
<dc:description>${esc(trip.description || '')}</dc:description>
<meta property="dcterms:modified">${modified}</meta>
<meta name="cover" content="img-cover"/>
</metadata>
<manifest>${manifest.join('')}</manifest>
<spine toc="ncx">${spine.join('')}</spine>
</package>`,
      });

      step(.95, 'Zipping the book…');
      const blob = zip(files);
      step(1, 'Done!');
      const safe = (trip.name || 'book').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'photo-book';
      saveBlob(blob, `WanderMemo - ${safe}.epub`);
      setTimeout(() => { prog.close(); toast('EPUB downloaded — drop it into Apple Books, Calibre or any e-reader'); }, 400);
    } catch (e) {
      console.error(e);
      prog.close();
      toast('EPUB export failed: ' + e.message, 'err');
    }
  }

  /* ============ PDF (print-to-PDF) ============ */
  async function pdf(trip) {
    const go = async () => {
      const prog = modal({ title: 'Typesetting your book…', body: `<div class="progressbar"><i style="width:5%"></i></div><div class="hint">Preparing photos…</div>`, foot: '' });
      const bar = prog.body.querySelector('.progressbar i');
      const st = prog.body.querySelector('.hint');
      const step = (f, l) => { bar.style.width = Math.round(f * 100) + '%'; if (l) st.textContent = l; };
      try {
        const style = DB.state.settings.dateFormat;
        const root = document.getElementById('print-root');
        root.innerHTML = '';
        const sheet = (cls, html) => { const s = document.createElement('section'); s.className = 'sheet ' + cls; s.innerHTML = html; root.appendChild(s); return s; };

        step(.1, 'Preparing photos…');
        const photos = [];
        let i = 0;
        for (const p of trip.photos) {
          step(.1 + .5 * (++i / Math.max(1, trip.photos.length)), `Preparing photo ${i} of ${trip.photos.length}…`);
          photos.push({ meta: p, d: await photoDataURL(p, 1500) });
        }
        const srcOf = pid => { const ph = photos.find(x => x.meta.id === pid); return ph ? (ph.d || '') : ''; };
        step(.65, 'Rendering scrapbook…');
        const scraps = [];
        i = 0;
        for (const pg of trip.scrap.pages) scraps.push(await rasterScrap(pg, trip, srcOf));
        step(.8, 'Drawing the map…');
        const mapImg = await rasterMap(trip);
        step(.9, 'Designing the cover…');
        const covMeta2 = trip.photos.find(p => p.id === trip.cover) || trip.photos[0];
        const covPh2 = covMeta2 ? photos.find(x => x.meta.id === covMeta2.id && x.d) : null;
        const coverD = await composeCover(trip, covPh2 ? covPh2.d : null);

        // sheets
        // The cover image is already fully composed (photo + title + meta) by composeCover().
        sheet('cover-sheet', `<img class="bleed" src="${coverD}" alt="${esc(trip.name)} cover">`);
        sheet('paper-sheet', `<div class="center-block"><p class="p-kicker">A photo book by ${esc(DB.state.settings.displayName)}</p><h1 class="p-title">${esc(trip.name)}</h1><div class="p-rule"></div><p class="p-intro">${esc(trip.description || 'A journey worth remembering.')}</p><p class="p-meta">${fmtRange(trip.start, trip.end, style)}</p></div>`);
        photos.forEach((ph, idx) => {
          if (!ph.d) return;
          const m = ph.meta;
          sheet(idx % 2 === 0 ? 'photo-sheet fullbleed' : 'photo-sheet framed', `
            ${idx % 2 === 0 ? `<img class="bleed" src="${ph.d}">` : `<div class="frame-wrap"><img src="${ph.d}"></div>`}
            <div class="p-caption"><b>${esc(m.caption || m.name)}</b><span>${esc([fmtDate(m.date, style), m.loc].filter(Boolean).join('  ·  '))}</span></div>
            ${idx === 0 ? '<div class="p-chapter">Photographs</div>' : ''}`);
        });
        if (scraps.length) {
          scraps.forEach((d, idx) => {
            sheet('scrap-sheet', `${idx === 0 ? '<div class="p-chapter">Scrapbook</div>' : ''}${d ? `<img class="scrap-img" src="${d}">` : ''}`);
          });
        }
        if (trip.journal.length) {
          const entries = trip.journal.map(e => `<div class="j-entry"><div class="j-date">${fmtDate(e.date, style)}${e.mood ? '  ' + esc(e.mood) : ''}</div>${e.html}</div>`).join('');
          sheet('journal-sheet', `<div class="p-chapter">Travel Journal</div><div class="j-body">${entries}</div>`);
        }
        if (mapImg) sheet('map-sheet', `<div class="p-chapter">The Route</div><img class="map-img" src="${mapImg}">`);
        const days = trip.start && trip.end ? Math.max(1, Math.round((new Date(trip.end) - new Date(trip.start)) / 864e5) + 1) : 0;
        sheet('stats-sheet', `<div class="p-chapter">By the Numbers</div><div class="st-rows">
          <div class="row"><span class="n">${trip.photos.length}</span><span class="l">Photographs</span></div>
          <div class="row"><span class="n">${days || '—'}</span><span class="l">Days on the road</span></div>
          <div class="row"><span class="n">${trip.dests.length}</span><span class="l">Destinations</span></div>
          <div class="row"><span class="n">${trip.journal.length}</span><span class="l">Journal entries</span></div></div>`);
        sheet('back-sheet', `<div class="center-block"><p class="p-meta">See you on the next one.</p><p class="p-kicker">Bound with WanderMemo</p></div>`);

        step(1, 'Opening print dialog…');
        prog.close();
        document.body.classList.add('printing');
        window.print();
        const cleanup = () => { document.body.classList.remove('printing'); root.innerHTML = ''; window.removeEventListener('afterprint', cleanup); };
        window.addEventListener('afterprint', cleanup);
        setTimeout(cleanup, 60000);
      } catch (e) {
        console.error(e);
        prog.close();
        toast('PDF export failed: ' + e.message, 'err');
      }
    };
    const m = modal({
      title: 'Save as PDF',
      body: `<p class="hint" style="font-size:14px;line-height:1.9">Your browser\u2019s print dialog will open. To get a beautiful photo book PDF:</p>
        <ol style="font-family:var(--font-ui);font-size:13.5px;line-height:2;padding-left:18px;margin-top:8px">
        <li>Destination → <b>Save as PDF</b></li>
        <li>Margins → <b>None</b></li>
        <li>Enable <b>Background graphics</b></li>
        <li>Paper size A4 (portrait)</li></ol>`,
      foot: `<button class="btn ghost" data-no>Cancel</button><button class="btn primary" data-ok>Open print dialog</button>`,
      onClose: null,
    });
    m.body.parentElement.querySelector('[data-ok]').addEventListener('click', () => { m.close(); go(); });
    m.body.parentElement.querySelector('[data-no]').addEventListener('click', () => m.close());
  }

  async function downloadPhoto(meta) {
    let blob = await DB.getBlob(meta.id);
    if (!blob && meta && meta.src) {
      try { blob = await (await fetch(meta.src)).blob(); } catch (e) { blob = null; }
    }
    if (blob) {
      const safe = ((meta && (meta.caption || meta.name)) || 'photo').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'photo';
      const ext = (blob.type && blob.type.split('/')[1]) ? blob.type.split('/')[1].replace('jpeg', 'jpg') : 'jpg';
      saveBlob(blob, safe + '.' + ext);
      return;
    }
    toast('Photo file not available for download', 'err');
  }

  return { epub, pdf, downloadPhoto, zip, photoDataURL, rasterScrap, rasterMap, composeCover };
})();
