/* WanderMemo — store.js: state, IndexedDB persistence, demo seed */
'use strict';
window.DB = (() => {
  const { uid, fileToBlobThumb } = U;
  const LS_STATE = 'wandermemo:state:v1';
  const LS_SEED = 'wandermemo:seeded:v1';
  const ACCENTS = ['sage', 'terracotta', 'rose', 'blue', 'gold'];

  /* ---------- country presets ---------- */
  const COUNTRIES = [
    ['Japan','🇯🇵',36.2,138.25],['South Korea','🇰🇷',36.5,127.9],['Thailand','🇹🇭',15.9,101],['Singapore','🇸🇬',1.35,103.82],
    ['Malaysia','🇲🇾',4.2,102],['Indonesia','🇮🇩',-2.5,118],['Philippines','🇵🇭',12.9,121.8],['Vietnam','🇻🇳',14.1,108.3],
    ['China','🇨🇳',35.9,104.2],['Taiwan','🇹🇼',23.7,120.96],['Hong Kong','🇭🇰',22.3,114.17],['Macau','🇲🇴',22.17,113.55],
    ['India','🇮🇳',21,78],['Sri Lanka','🇱🇰',7.87,80.77],['Nepal','🇳🇵',28.4,84.13],['Maldives','🇲🇻',3.2,73.2],
    ['UAE','🇦🇪',24,54],['Qatar','🇶🇦',25.3,51.2],['Turkey','🇹🇷',39,35.24],['Israel','🇮🇱',31.4,34.9],['Jordan','🇯🇴',31.2,36.6],
    ['Egypt','🇪🇬',26.8,30.8],['Morocco','🇲🇦',31.8,-7.1],['South Africa','🇿🇦',-29,25],['Kenya','🇰🇪',0.2,37.9],['Tanzania','🇹🇿',-6.4,34.9],
    ['France','🇫🇷',46.6,2.2],['Italy','🇮🇹',42.8,12.8],['Spain','🇪🇸',40.2,-3.7],['Portugal','🇵🇹',39.6,-8],['Greece','🇬🇷',39.1,21.8],
    ['United Kingdom','🇬🇧',54,-2.5],['Ireland','🇮🇪',53.2,-8],['Germany','🇩🇪',51.1,10.4],['Netherlands','🇳🇱',52.2,5.5],
    ['Belgium','🇧🇪',50.6,4.6],['Switzerland','🇨🇭',46.8,8.2],['Austria','🇦🇹',47.6,14.1],['Czechia','🇨🇿',49.8,15.5],
    ['Hungary','🇭🇺',47.2,19.5],['Poland','🇵🇱',52,19.4],['Croatia','🇭🇷',45.1,15.2],['Norway','🇳🇴',64.5,13],
    ['Sweden','🇸🇪',62.8,16.7],['Finland','🇫🇮',64.5,26],['Denmark','🇩🇰',56.1,9.5],['Iceland','🇮🇸',64.9,-19],
    ['United States','🇺🇸',39.5,-98.35],['Canada','🇨🇦',58,-100],['Mexico','🇲🇽',23.6,-102.5],['Brazil','🇧🇷',-10,-52],
    ['Argentina','🇦🇷',-35,-64],['Chile','🇨🇱',-33.5,-70.8],['Peru','🇵🇪',-9.2,-75],['Colombia','🇨🇴',4.1,-73],
    ['Australia','🇦🇺',-25,134],['New Zealand','🇳🇿',-41,174],['Fiji','🇫🇯',-17.7,178],['Cambodia','🇰🇭',12.6,105],['Laos','🇱🇦',18.2,103.9],
    ['Mongolia','🇲🇳',46.9,103.8],['Saudi Arabia','🇸🇦',24.2,44.5],
  ];
  const countryMeta = name => COUNTRIES.find(c => c[0].toLowerCase() === String(name || '').toLowerCase().trim());

  /* ---------- state ---------- */
  const DEF_SETTINGS = { displayName: 'A Wanderer', theme: 'light', accent: 'sage', dateFormat: 'mdy' };
  let state = { settings: { ...DEF_SETTINGS }, trips: [] };
  let idb = null;
  const thumbs = new Map();

  function loadState() {
    try {
      const raw = localStorage.getItem(LS_STATE);
      if (raw) {
        const d = JSON.parse(raw);
        state.settings = { ...DEF_SETTINGS, ...(d.settings || {}) };
        state.trips = d.trips || [];
        return true;
      }
    } catch (e) { console.warn('state parse failed', e); }
    return false;
  }
  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try { localStorage.setItem(LS_STATE, JSON.stringify(state)); }
      catch (e) { U.toast('Storage is full — could not save. Export a backup!', 'err'); }
    }, 120);
  }
  function saveNow() { clearTimeout(saveT); try { localStorage.setItem(LS_STATE, JSON.stringify(state)); } catch (e) { U.toast('Storage is full — could not save.', 'err'); } }

  /* ---------- IndexedDB ---------- */
  const idbOpen = () => new Promise((res, rej) => {
    const rq = indexedDB.open('wandermemo', 1);
    rq.onupgradeneeded = e => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('thumbs')) d.createObjectStore('thumbs', { keyPath: 'id' });
    };
    rq.onsuccess = e => { idb = e.target.result; res(); };
    rq.onerror = () => rej(rq.error);
  });
  const idbTx = (store, mode, fn) => new Promise((res, rej) => {
    const t = idb.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => res(r && r.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
  async function putPhoto(id, blob, thumb) {
    thumbs.set(id, thumb);
    await idbTx('blobs', 'readwrite', s => s.put({ id, blob }));
    if (thumb) await idbTx('thumbs', 'readwrite', s => s.put({ id, thumb }));
  }
  async function getBlob(id) {
    try { const r = await idbTx('blobs', 'readonly', s => s.get(id)); return r ? r.blob : null; }
    catch (e) { return null; }
  }
  async function delPhoto(id) {
    thumbs.delete(id);
    await idbTx('blobs', 'readwrite', s => s.delete(id)).catch(() => {});
    await idbTx('thumbs', 'readwrite', s => s.delete(id)).catch(() => {});
  }
  async function loadThumbs() {
    try {
      ((await idbTx('thumbs', 'readonly', s => s.getAll())) || []).forEach(r => thumbs.set(r.id, r.thumb));
    } catch (e) { /* ignore */ }
  }
  const thumb = id => thumbs.get(id) || null;

  /* ---------- trips CRUD ---------- */
  const getTrip = id => state.trips.find(t => t.id === id) || null;
  function newTrip({ name, country, flag, destName, lat, lng, start, end, description }) {
    const t = {
      id: uid('t_'), name, country, flag: flag || (countryMeta(country)?.[1] || ''),
      description: description || '', start: start || '', end: end || '',
      color: TRIP_COLORS[state.trips.length % TRIP_COLORS.length],
      cover: null, photos: [], journal: [], scrap: { pages: [] },
      dests: (destName ? [{ id: uid('d_'), name: destName, lat, lng }] : []),
      demo: false, createdAt: Date.now(), updatedAt: Date.now(),
    };
    state.trips.push(t); save();
    return t;
  }
  const TRIP_COLORS = ['#7E8F76', '#C97B63', '#C9A227', '#7B93A8', '#C79A9A', '#9C7BB0', '#6FA8A0'];

  async function deleteTrip(id) {
    const t = getTrip(id);
    if (!t) return;
    for (const p of t.photos) await delPhoto(p.id);
    state.trips = state.trips.filter(x => x.id !== id);
    save();
  }

  /* ---------- photo import ---------- */
  async function addFiles(trip, files, onOne) {
    const added = [];
    for (const f of files) {
      if (!/^image\/(jpe?g|png|webp|gif)$/i.test(f.type)) continue;
      try {
        const id = uid('p_');
        const { blob, thumb, w, h } = await fileToBlobThumb(f);
        await putPhoto(id, blob, thumb);
        const meta = {
          id, name: f.name.replace(/\.(jpe?g|png|webp|gif)$/i, ''), caption: '', loc: '',
          date: (f.lastModified ? new Date(f.lastModified).toISOString().slice(0, 10) : U.todayISO()),
          fav: false, w, h, addedAt: Date.now(),
        };
        trip.photos.push(meta); added.push(meta);
        onOne && onOne(meta);
      } catch (e) { console.warn('photo import failed', e); }
    }
    trip.updatedAt = Date.now();
    if (!trip.cover && trip.photos[0]) trip.cover = trip.photos[0].id;
    save();
    return added;
  }

  /* ---------- demo data ---------- */
  const DEMO = [
    {
      key: 'japan', name: 'Sakura Season in Japan', country: 'Japan', start: '2024-04-02', end: '2024-04-12',
      color: '#7E8F76',
      description: 'Ten days chasing blossoms from Tokyo\u2019s neon backstreets to Kyoto\u2019s quiet temple gardens.',
      dests: [['Tokyo', 35.68, 139.69], ['Kyoto', 35.01, 135.77], ['Osaka', 34.69, 135.5]],
      photos: [
        ['japan-fuji.jpg', 'Fuji-san peeking through the sakura', '2024-04-06', 'Lake Kawaguchiko', true],
        ['japan-tokyo.jpg', 'Golden Gai at blue hour', '2024-04-03', 'Shinjuku, Tokyo', true],
      ],
      journal: [
        ['2024-04-03', '🌸', '<p>We landed at Haneda just as the last light caught the skyline. Jet-lagged and giggling in a convenience store aisle, we bought strawberry sandwiches and hot cans of coffee and called it dinner. Shinjuku at blue hour is pure electricity \u2014 tiny bars stacked on top of each other, lanterns glowing, everything humming.</p><p>First sakura of the trip: one perfect tree outside the station, petals drifting onto taxis like confetti.</p>'],
        ['2024-04-08', '⛩️', '<p>Kyoto moves slower. We walked the Philosopher\u2019s Path at 7 a.m. before the crowds \u2014 just us, the canal, and a tunnel of cherry blossoms dropping petals with every breeze. A temple bell somewhere behind us kept time.</p><p>Note to future me: always get the matcha soft serve. Always.</p>'],
      ],
      scrap: { bg: 'bg-dots', items: [
        { type: 'photo', file: 'japan-fuji.jpg',  x: 32, y: 38, w: 44, rot: -5, frame: 'polaroid', cap: 'Fuji morning' },
        { type: 'photo', file: 'japan-tokyo.jpg', x: 69, y: 62, w: 42, rot: 4.5, frame: 'polaroid', cap: 'Neon nights' },
        { type: 'tape', style: 'tp-sakura', x: 20, y: 16, w: 22, rot: -12 },
        { type: 'tape', style: 'tp-mint', x: 82, y: 30, w: 20, rot: 7 },
        { type: 'sticker', char: '🌸', x: 15, y: 74, w: 8, rot: -10 },
        { type: 'sticker', char: '⛩️', x: 84, y: 82, w: 10, rot: 6 },
        { type: 'sticker', char: '✈️', x: 70, y: 18, w: 8, rot: 12 },
        { type: 'text', text: 'Konnichiwa, Spring!', x: 50, y: 89, w: 56, fs: 27, tc: '#B0567A', typ: 'hand' },
        { type: 'text', text: 'APR 2024 · JAPAN', x: 50, y: 6, w: 46, fs: 12, tc: '#7E8F76', typ: 'stamp', box: true },
      ] },
    },
    {
      key: 'korea', name: 'Seoul Nights & Hanok Days', country: 'South Korea', start: '2023-10-08', end: '2023-10-15',
      color: '#C97B63',
      description: 'Autumn gingko gold in the palaces, late-night market feasts, and city lights from Namsan.',
      dests: [['Seoul', 37.57, 126.98], ['Busan', 35.18, 129.07]],
      photos: [
        ['korea-palace.jpg', 'Gyeongbokgung in golden autumn', '2023-10-09', 'Jongno-gu, Seoul', true],
        ['korea-street.jpg', 'Gwangjang Market feast', '2023-10-11', 'Jongno, Seoul', false],
      ],
      journal: [
        ['2023-10-09', '🍁', '<p>Rented hanbok for the palace \u2014 felt slightly ridiculous and completely wonderful. The gingko trees along the wall had turned overnight gold, and every path looked like a postcard. Ajummas adjusted our ribbons and told us we were pretty; we blushed the whole afternoon.</p>'],
        ['2023-10-13', '🌙', '<p>N Seoul Tower at night, padlocks glowing under the floodlights, the whole city switching on like circuitry below. Then back down for tteokbokki so spicy my ears rang. Zero regrets. Busan tomorrow \u2014 the sea, the fish markets, the cable car over the cliffs.</p>'],
      ],
    },
    {
      key: 'thailand', name: 'Temples, Islands & Sticky Rice', country: 'Thailand', start: '2024-02-14', end: '2024-02-22',
      color: '#C9A227',
      description: 'A golden week-plus of river ferries, island hopping, and mango sticky rice for breakfast. Zero regrets.',
      dests: [['Bangkok', 13.76, 100.5], ['Chiang Mai', 18.79, 98.98], ['Phuket', 7.89, 98.39]],
      photos: [
        ['thailand-temple.jpg', 'Wat Arun at golden hour', '2024-02-15', 'Bangkok', true],
        ['thailand-beach.jpg', 'Longtail boats below the cliffs', '2024-02-19', 'Phi Phi Islands', true],
      ],
      journal: [
        ['2024-02-15', '🛕', '<p>Crossed the river on the tiny ferry to Wat Arun just before sunset. Climbed the steep steps until the whole Chao Phraya turned to hammered gold. A monk laughed at how carefully I went down the stairs on all fours.</p><p>Street dinner: boat noodles, mango sticky rice, fresh coconut. Total: less than a coffee back home.</p>'],
        ['2024-02-20', '🌴', '<p>Island day. The longtail boats, the limestone cliffs, that impossible turquoise water \u2014 photos honestly don\u2019t do it. Snorkeled until our fingertips wrinkled, napped on deck under a towel. This is what vacations are for.</p>'],
      ],
    },
    {
      key: 'singapore', name: 'A Weekend in the Lion City', country: 'Singapore', start: '2023-06-16', end: '2023-06-18',
      color: '#7B93A8',
      description: '48 hours of hawker centres, futuristic gardens and marina sunsets in the world\u2019s greenest city.',
      dests: [['Singapore', 1.35, 103.82]],
      photos: [
        ['singapore-marina.jpg', 'Marina Bay after the rain', '2023-06-17', 'Marina Bay', true],
        ['singapore-gardens.jpg', 'Supertrees light-up', '2023-06-17', 'Gardens by the Bay', false],
      ],
      journal: [
        ['2023-06-17', '🌆', '<p>48-hour city sprint: chili crab at the hawker centre, a rainstorm that turned Marina Bay into a mirror, and the Supertree light show that made everyone around us go quiet all at once. Singapore in the rain might be its own genre of beautiful.</p>'],
      ],
    },
    {
      key: 'genting', name: 'Above the Clouds at Genting', country: 'Malaysia', start: '2023-12-30', end: '2024-01-01',
      color: '#C79A9A',
      description: 'New Year\u2019s Eve in the misty highlands — cable cars, theme-park lights and fireworks above the clouds.',
      dests: [['Genting Highlands', 3.42, 101.79]],
      photos: [
        ['genting-clouds.jpg', 'New Year above the sea of clouds', '2023-12-31', 'Genting Highlands', true],
        ['genting-park.jpg', 'Theme park in the clouds at dusk', '2023-12-30', 'Genting Highlands', false],
      ],
      journal: [
        ['2023-12-31', '🎆', '<p>Rode the cable car up through the clouds \u2014 the city below dissolved into white and suddenly we were above the weather. Counted down to midnight at the mountain top with hot chocolate, fireworks blooming below us in the mist. Hello, new year. Hello, everywhere still to go.</p>'],
      ],
    },
  ];

  async function fetchAsset(path) {
    const r = await fetch(path);
    if (!r.ok) throw new Error('http ' + r.status);
    return await r.blob();
  }

  async function seedDemo() {
    let assetsOK = true;
    const photoIds = {}; // file -> meta
    for (const d of DEMO) {
      const trip = {
        id: uid('t_'), name: d.name, country: d.country, flag: (countryMeta(d.country)?.[1] || ''),
        description: d.description, start: d.start, end: d.end, color: d.color,
        cover: null, photos: [], dests: d.dests.map(x => ({ id: uid('d_'), name: x[0], lat: x[1], lng: x[2] })),
        journal: d.journal.map(j => ({ id: uid('j_'), date: j[0], mood: j[1], html: j[2] })),
        scrap: { pages: [] }, demo: true, createdAt: Date.now(), updatedAt: Date.now(),
      };
      for (const [file, cap, date, loc, fav] of d.photos) {
        const id = uid('p_');
        const meta = { id, name: file, caption: cap, loc, date, fav, w: 1280, h: 731, addedAt: Date.now() };
        try {
          const blob = await fetchAsset('assets/demo/' + file);
          try {
            const n = await fileToBlobThumb(blob, 1600, 400);
            await putPhoto(id, n.blob, n.thumb);
            meta.w = n.w; meta.h = n.h;
          } catch (e) { meta.src = 'assets/demo/' + file; assetsOK = false; }
        } catch (e) { meta.src = 'assets/demo/' + file; assetsOK = false; }
        photoIds[file] = meta;
        trip.photos.push(meta);
      }
      trip.cover = trip.photos[0] ? trip.photos[0].id : null;
      if (d.scrap) {
        const page = { id: uid('sp_'), bg: d.scrap.bg, items: [] };
        d.scrap.items.forEach(itm => {
          const item = { id: uid('si_'), ...itm };
          if (itm.file) { item.pid = photoIds[itm.file].id; delete item.file; }
          page.items.push(item);
        });
        trip.scrap.pages.push(page);
      }
      state.trips.push(trip);
    }
    saveNow();
    localStorage.setItem(LS_SEED, '1');
    return assetsOK;
  }

  /* ---------- backup ---------- */
  async function exportBackup() {
    const photos = [];
    let i = 0;
    for (const t of state.trips) for (const p of t.photos) {
      const blob = await getBlob(p.id);
      if (blob) {
        const b64 = await U.blobToDataURL(blob);
        photos.push({ id: p.id, data: b64 });
      } else if (p.src) photos.push({ id: p.id, src: p.src });
      else photos.push({ id: p.id });
    }
    return JSON.stringify({ app: 'wandermemo', v: 1, exportedAt: new Date().toISOString(), settings: state.settings, trips: state.trips, photos });
  }

  async function importBackup(json) {
    const data = JSON.parse(json);
    if (data.app !== 'wandermemo' || !Array.isArray(data.trips)) throw new Error('Not a WanderMemo backup');
    // wipe current photos from IDB
    for (const t of state.trips) for (const p of t.photos) await delPhoto(p.id);
    state.settings = { ...DEF_SETTINGS, ...(data.settings || {}) };
    state.trips = data.trips;
    saveNow();
    thumbs.clear();
    let restored = 0;
    for (const ph of (data.photos || [])) {
      if (ph.data) {
        try {
          const res = await fetch(ph.data); const blob = await res.blob();
          const n = await fileToBlobThumb(blob, 1600, 400);
          await putPhoto(ph.id, n.blob, n.thumb);
          restored++;
        } catch (e) { /* skip broken */ }
      } else if (ph.src) {
        try { const blob = await fetchAsset(ph.src); await putPhoto(ph.id, blob, null); } catch (e) {}
      }
    }
    return { trips: state.trips.length, photos: restored };
  }

  async function clearDemo() {
    const demos = state.trips.filter(t => t.demo);
    for (const t of demos) await deleteTrip(t.id);
    return demos.length;
  }
  async function resetAll() {
    for (const t of [...state.trips]) await deleteTrip(t.id);
    state.settings = { ...DEF_SETTINGS };
    state.trips = [];
    saveNow();
  }

  /* ---------- stats ---------- */
  function stats() {
    const trips = state.trips;
    const photos = trips.reduce((n, t) => n + t.photos.length, 0);
    const dests = new Set();
    trips.forEach(t => t.dests.forEach(d => dests.add(d.name)));
    const entries = trips.reduce((n, t) => n + t.journal.length, 0);
    const favs = trips.reduce((n, t) => n + t.photos.filter(p => p.fav).length, 0);
    const countries = new Set(trips.map(t => t.country).filter(Boolean));
    return { trips: trips.length, photos, dests: dests.size, entries, favs, countries: countries.size };
  }

  /* ---------- init ---------- */
  async function init() {
    try { await idbOpen(); } catch (e) { console.warn('IndexedDB unavailable', e); }
    const had = loadState();
    if (!had) {
      try { await seedDemo(); } catch (e) { console.warn('seed failed', e); saveNow(); }
    }
    await loadThumbs();
    return state;
  }

  return {
    init, state, save, saveNow, getTrip, newTrip, deleteTrip, addFiles,
    getBlob, putPhoto, delPhoto, thumb,
    exportBackup, importBackup, clearDemo, resetAll, stats,
    COUNTRIES, countryMeta, seedDemo, loadThumbs,
  };
})();
