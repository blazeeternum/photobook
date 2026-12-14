/* WanderMemo — worldmap.js: vintage-atlas world map on real Natural Earth data (offline SVG) */
'use strict';
window.WorldMap = (() => {
  const { el, esc } = U;
  const W = (window.WORLD && WORLD.W) || 1000;
  const H = (window.WORLD && WORLD.H) || 500;
  const prjX = lng => (lng + 180) / 360 * W;
  const prjY = lat => (90 - lat) / 180 * H;

  /* ---------- decorations ---------- */
  function compass(cx, cy, s) {
    return `<g transform="translate(${cx},${cy}) scale(${s})" opacity=".55">
      <circle r="26" fill="#FBF4E4" stroke="#8A7D6C" stroke-width="1.2"/>
      <circle r="20" fill="none" stroke="#B3A894" stroke-width=".7" stroke-dasharray="2 3"/>
      <path d="M0,-24 4.5,0 0,24 -4.5,0Z" fill="#8A7D6C"/>
      <path d="M-24,0 0,-4.5 24,0 0,4.5Z" fill="#C9BFA9"/>
      <path d="M0,-24 4.5,0 0,0Z" fill="#B0513B"/><path d="M0,0 -4.5,0 0,24Z" fill="#B0513B"/>
      <text y="-31" text-anchor="middle" font-size="9" font-family="Georgia,serif" fill="#6d6154">N</text>
    </g>`;
  }

  function svgBase(opts) {
    const o = Object.assign({ w: W, h: H, trip: null, trips: [], interactive: false, padding: 14 }, opts);
    let vb = `0 0 ${W} ${H}`;
    if (o.trip && o.trip.dests.length) {
      const xs = o.trip.dests.map(d => prjX(d.lng)), ys = o.trip.dests.map(d => prjY(d.lat));
      const padX = 110, padY = 70;
      let x0 = Math.min(...xs) - padX, x1 = Math.max(...xs) + padX;
      let y0 = Math.min(...ys) - padY, y1 = Math.max(...ys) + padY;
      x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
      if (x1 - x0 < 260) { const c = (x0 + x1) / 2; x0 = Math.max(0, c - 130); x1 = Math.min(W, c + 130); }
      if (y1 - y0 < 160) { const c = (y0 + y1) / 2; y0 = Math.max(0, c - 80); y1 = Math.min(H, c + 80); }
      vb = `${x0} ${y0} ${x1 - x0} ${y1 - y0}`;
    }
    const land = WORLD ? `<path d="${WORLD.landPath}" fill="#B9C6AF" stroke="#8FA288" stroke-width="1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <path d="${WORLD.bordersPath}" fill="none" stroke="#93A48C" stroke-width=".55" stroke-dasharray="3 2.5" vector-effect="non-scaling-stroke" opacity=".55"/>` : '';
    const graticule = WORLD ? `<path d="${WORLD.graticulePath}" fill="none" stroke="#D9CEB8" stroke-width=".55" vector-effect="non-scaling-stroke"/>` : '';
    const title = o.trip ? esc(o.trip.name) : 'My Travel Atlas';
    const count = o.trips.reduce((n, t) => n + t.dests.length, 0);
    return { o, vb, graticule, land, title, count };
  }

  function pinGroup(g, opts) {
    const x = prjX(g.lng), y = prjY(g.lat);
    const color = g.color || '#7E8F76';
    let label = '';
    // opts.placed is SHARED across all pins — first label in a dense cluster wins,
    // the rest are skipped (prevents jumbled overlapping place names)
    if (opts.labels && !opts.placed.some(p => Math.abs(p.x - x) < 60 && Math.abs(p.y - y) < 22)) {
      opts.placed.push({ x, y });
      const anchor = x > W - 46 ? 'end' : (x < 46 ? 'start' : 'middle');
      const dx = anchor === 'end' ? -10 : anchor === 'start' ? 10 : 0;
      label = `<text x="${x + dx}" y="${y + 18}" text-anchor="${anchor}" font-size="${opts.fs || 10}" font-family="Georgia,serif" fill="#5a5044" paint-order="stroke" stroke="#EDE5D4" stroke-width="3">${esc(g.name)}</text>`;
    }
    const badge = g.n > 1 ? `<circle cx="${x + 7}" cy="${y - 26}" r="6.2" fill="#3C332C"/><text x="${x + 7}" y="${y - 22.8}" text-anchor="middle" font-size="8" font-weight="bold" fill="#fff" font-family="Georgia,serif">${g.n}</text>` : '';
    return `<g class="wm-pin" data-key="${esc(g.key)}" transform="translate(${x},${y})" style="cursor:pointer">
      <ellipse cx="0" cy="1.5" rx="4.5" ry="1.8" fill="rgba(60,51,44,.25)"/>
      <path d="M0,0C-5,-7 -8,-11 -8,-17a8,8 0 1 1 16,0C8,-11 5,-7 0,0Z" fill="${color}" stroke="#fff" stroke-width="1.6"/>
      <circle cx="0" cy="-17" r="3" fill="#fff"/>
      ${badge}
    </g>${label}`;
  }

  function routePath(trip) {
    if (!trip || trip.dests.length < 2) return '';
    const pts = trip.dests.map(d => `${prjX(d.lng).toFixed(1)},${prjY(d.lat).toFixed(1)}`);
    return `<path class="wm-route" d="M${pts.join(' L')}" fill="none" stroke="${trip.color || '#7E8F76'}" stroke-width="2.2" stroke-dasharray="3 6" stroke-linecap="round" opacity=".95" vector-effect="non-scaling-stroke"/>`;
  }

  function buildSVG(opts) {
    const { o, vb, graticule, land, title, count } = svgBase(opts);
    const trips = o.trip ? [o.trip] : o.trips.filter(t => !o.hidden || !o.hidden.includes(t.id));
    const groups = new Map();
    trips.forEach(t => t.dests.forEach(d => {
      const key = d.name + '|' + Number(d.lat).toFixed(1) + ',' + Number(d.lng).toFixed(1);
      if (!groups.has(key)) groups.set(key, { key, name: d.name, lat: d.lat, lng: d.lng, n: 0, color: t.color, trips: [] });
      const g = groups.get(key); g.n++; g.trips.push(t);
    }));
    const labOpts = { labels: !o.interactive || groups.size <= 14, fs: 10, placed: [] };
    const pins = [...groups.values()].map(g => pinGroup(g, labOpts)).join('');
    const routes = trips.map(routePath).join('');
    const cartouche = o.trip ? '' : `
      <g transform="translate(${W - 205},${H - 64})" opacity=".92">
        <rect x="-12" y="-26" width="212" height="44" rx="8" fill="#FBF4E4" stroke="#B3A894" stroke-width="1"/>
        <text x="0" y="-8" font-size="13.5" font-family="Georgia,serif" font-style="italic" fill="#3C332C">${esc(title)}</text>
        <text x="0" y="8" font-size="8.5" font-family="Georgia,serif" letter-spacing="2" fill="#8A7D6C">${count} DESTINATIONS · ${trips.length} JOURNEYS</text>
      </g>`;
    const titleTag = o.trip ? `<text x="${W / 2}" y="26" text-anchor="middle" font-size="12" font-family="Georgia,serif" font-style="italic" fill="#6d6154">${esc(title)}</text>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" class="wm-svg" role="img" aria-label="World travel map">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#EDE5D4"/>
      ${graticule}${land}${routes}${pins}${titleTag}${compass(46, 52, 1)}${cartouche}
      <rect x="2" y="2" width="${W - 4}" height="${H - 4}" fill="none" stroke="#B3A894" stroke-width="1.4"/>
      <rect x="7" y="7" width="${W - 14}" height="${H - 14}" fill="none" stroke="#D9CEB8" stroke-width=".7"/>
    </svg>`;
  }

  /* ---------- interactive render ---------- */
  function render(mount, { trips, trip = null, onOpenTrip, photoURLs }) {
    const hidden = new Set();
    const box = el('div', 'map-box');
    const redraw = () => { box.innerHTML = buildSVG({ trips, trip, hidden: [...hidden], interactive: true }); wire(); };
    redraw();

    const closePop = () => { box.querySelectorAll('.map-pop').forEach(n => n.remove()); };
    function wire() {
      box.querySelectorAll('.wm-pin').forEach(pin => {
        pin.addEventListener('click', e => {
          e.stopPropagation();
          const key = pin.getAttribute('data-key');
          const svg = box.querySelector('svg');
          const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
          const loc = pt.matrixTransform(svg.getScreenCTM());
          const rect = svg.getBoundingClientRect();
          const scale = rect.width / svg.viewBox.baseVal.width;
          const vb = svg.viewBox.baseVal;
          openPop(key, (loc.x - vb.x) * scale, (loc.y - vb.y) * scale);
        });
      });
    }
    function openPop(key, px, py) {
      closePop();
      const g = keyFromSVG(key);
      if (!g) return;
      const pop = el('div', 'map-pop');
      // in single-trip mode the trip is already open — show its name plainly, no "Open" button
      const tripsHtml = g.trips.map(t => trip
        ? `<div style="display:flex;gap:8px;align-items:center;margin:6px 0"><span>${t.flag || ''}</span><b style="flex:1;font-size:13.5px">${esc(t.name)}</b></div>`
        : `<div style="display:flex;gap:8px;align-items:center;margin:6px 0">
        <span>${t.flag || ''}</span><b style="flex:1;font-size:13.5px">${esc(t.name)}</b>
        <button class="btn sm primary" data-open="${t.id}">Open</button></div>`).join('');
      const photos = [];
      g.trips.forEach(t => t.photos.forEach(p => { if (photos.length < 2) photos.push({ t, p }); }));
      const thumbs = photos.map(({ t, p }) => {
        const url = photoURLs ? photoURLs(p) : (DB.thumb(p.id) || '');
        return url ? `<img src="${url}" data-t="${t.id}" data-p="${p.id}" alt="${esc(p.caption || p.name)}">` : '';
      }).join('');
      pop.innerHTML = `<h4>${esc(g.name)}</h4>
        <div class="mp-meta">${g.trips.length} trip${g.trips.length > 1 ? 's' : ''} · ${g.trips.reduce((n, t) => n + t.photos.length, 0)} photos</div>
        ${thumbs ? `<div class="thumbs">${thumbs}</div>` : ''}
        <div>${tripsHtml}</div>`;
      box.appendChild(pop);
      const bw = box.clientWidth, bh = box.clientHeight;
      pop.style.left = Math.min(px + 14, Math.max(4, bw - 250)) + 'px';
      pop.style.top = Math.min(Math.max(py - 40, 8), Math.max(8, bh - 230)) + 'px';
      pop.addEventListener('click', e => e.stopPropagation());
      pop.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { closePop(); onOpenTrip && onOpenTrip(b.getAttribute('data-open')); }));
      pop.querySelectorAll('.thumbs img').forEach(im => im.addEventListener('click', () => { closePop(); onOpenTrip && onOpenTrip(im.getAttribute('data-t'), im.getAttribute('data-p')); }));
    }
    function keyFromSVG(key) {
      let found = null;
      const list = trip ? [trip] : trips.filter(t => !hidden.has(t.id));
      list.forEach(t => t.dests.forEach(d => {
        const k = d.name + '|' + Number(d.lat).toFixed(1) + ',' + Number(d.lng).toFixed(1);
        if (k === key) {
          if (!found) found = { name: d.name, trips: [] };
          if (!found.trips.includes(t)) found.trips.push(t);
        }
      }));
      return found;
    }
    box.addEventListener('click', closePop);
    mount.appendChild(box);
    return {
      box,
      chips(mount2) { // trip filter chips (global map only)
        if (trip) return;
        const wrap = el('div', 'map-chips');
        const all = el('button', 'chip on', `<span class="dot" style="--dot:#7E8F76"></span>All journeys`);
        all.addEventListener('click', () => { hidden.clear(); wrap.querySelectorAll('.chip').forEach(c => c.classList.remove('on')); all.classList.add('on'); redraw(); });
        wrap.appendChild(all);
        trips.forEach(t => {
          const c = el('button', 'chip on', `<span class="dot" style="--dot:${t.color}"></span>${t.flag || ''} ${esc(t.country || t.name)}`);
          c.dataset.id = t.id;
          c.addEventListener('click', () => {
            if (hidden.has(t.id)) { hidden.delete(t.id); c.classList.add('on'); } else { hidden.add(t.id); c.classList.remove('on'); }
            const anyHidden = trips.some(x => hidden.has(x.id));
            all.classList.toggle('on', !anyHidden);
            redraw();
          });
          wrap.appendChild(c);
        });
        mount2.appendChild(wrap);
      },
    };
  }

  return { buildSVG, render, prjX, prjY };
})();
