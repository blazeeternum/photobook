/* WanderMemo — app.js: router + views + album + journal + memories + settings */
'use strict';
window.App = (() => {
  const { $, $$, el, esc, uid, fmtDate, fmtRange, todayISO, monthDay, I, toast, modal, confirmDialog, sanitizeRich, reveal } = U;
  const view = () => document.getElementById('view');
  let cleanups = [];
  const onCleanup = fn => cleanups.push(fn);
  const runCleanups = () => { cleanups.forEach(fn => { try { fn(); } catch (e) {} }); cleanups = []; };
  const go = path => { location.hash = path; };

  const photoURL = p => DB.thumb(p.id) || p.src || '';
  const coverMeta = trip => trip.photos.find(p => p.id === trip.cover) || trip.photos[0] || null;
  const coverURL = trip => { const c = coverMeta(trip); return c ? photoURL(c) : ''; };

  /* =============== chrome =============== */
  function applyTheme() {
    const s = DB.state.settings;
    document.documentElement.dataset.theme = s.theme || 'light';
    document.documentElement.dataset.accent = s.accent || 'sage';
    document.body.dataset.theme = s.theme || 'light';
  }
  function renderTopbar() {
    const tb = document.getElementById('topbar');
    tb.innerHTML = `<div class="tb-inner">
      <a class="tb-logo" href="#/" title="WanderMemo home">
        <svg class="mark" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M32 8v5M32 51v5M8 32h5M51 32h5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M42 22 36 36 22 42l6-14z" fill="currentColor" stroke="none"/></svg>
        <b>Wander<b class="wm">Memo</b></b></a>
      <nav class="tb-nav" id="tbnav">
        <a class="tb-link" href="#/" data-nav="/">Home</a>
        <a class="tb-link" href="#/trips" data-nav="/trips">My Travels</a>
        <a class="tb-link" href="#/memories" data-nav="/memories">Memories</a>
        <a class="tb-link" href="#/map" data-nav="/map">Map</a>
        <a class="tb-link" href="#/settings" data-nav="/settings">Settings</a>
      </nav>
      <div class="tb-actions">
        <button class="tb-theme" id="themeBtn" title="Toggle reading light">${DB.state.settings.theme === 'dark' ? I.sun : I.moon}</button>
        <button class="btn primary sm" id="newTripBtn">${I.plus} New Trip</button>
        <button class="ibtn tb-burger" id="burgerBtn" aria-label="Menu">${I.menu}</button>
      </div></div>`;
    $('#themeBtn').addEventListener('click', () => {
      DB.state.settings.theme = DB.state.settings.theme === 'dark' ? 'light' : 'dark';
      DB.save(); applyTheme(); renderTopbar();
    });
    $('#newTripBtn').addEventListener('click', () => tripFormModal());
    $('#burgerBtn').addEventListener('click', () => $('#tbnav').classList.toggle('open'));
    const updActive = () => {
      const h = location.hash.replace(/^#/, '') || '/';
      $$('.tb-link').forEach(a => {
        const k = a.dataset.nav;
        const on = k === '/' ? (h === '/' || h === '') : h.startsWith(k);
        a.classList.toggle('active', on);
      });
    };
    updActive();
    onCleanup(() => {});
  }
  function renderFooter() {
    const f = document.getElementById('foot');
    const n = DB.stats();
    f.innerHTML = `<div class="ft-inner">
      <span class="l">WanderMemo — your journeys, bound beautifully. ${n.trips} ${n.trips === 1 ? 'book' : 'books'} on the shelf.</span>
      <div class="ft-links"><a href="#" data-about>About</a><a href="#/settings">Settings</a><a href="#/map">Map</a><span>v1.1</span></div>
    </div>`;
    f.querySelector('[data-about]').addEventListener('click', e => { e.preventDefault(); aboutModal(); });
  }
  function aboutModal() {
    modal({
      title: 'About WanderMemo',
      body: `<p style="line-height:1.9;font-size:14.5px">WanderMemo is a little private library for your travels. Every trip becomes its own photo book — a cover, printed polaroids, a free-form scrapbook, a journal, a route on the map — and every book is completely independent.</p>
      <p style="line-height:1.9;font-size:14.5px;margin-top:10px">Everything lives <b>only in your browser</b> (localStorage + IndexedDB). No server, no account, no upload. Use <b>Settings → Backups</b> to move your library between computers.</p>
      <p style="line-height:1.9;font-size:13px;margin-top:10px;color:var(--ink2)">Keyboard: in a book, <b>←</b> / <b>→</b> turn pages. In the viewer, arrows browse photos.</p>
      <p style="text-align:center;margin-top:14px;font-family:var(--font-hand);font-size:19px;color:var(--ink2)">Happy travels — collect moments, not things.</p>`,
    });
  }

  /* =============== dropdown helper =============== */
  function attachMenu(btn, items) {
    const wrap = btn.closest('.menu-wrap');
    const menu = wrap.querySelector('.menu');
    menu.innerHTML = items.map((it, i) =>
      it === '-' ? '<div class="menu-sep"></div>'
      : `<button class="menu-item ${it.danger ? 'danger' : ''}" data-i="${i}">${it.ic || I.chevR}<span>${esc(it.label)}</span></button>`).join('');
    btn.addEventListener('click', e => { e.stopPropagation(); closeMenus(menu); menu.classList.toggle('open'); });
    menu.querySelectorAll('.menu-item').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      menu.classList.remove('open');
      items[+b.dataset.i].fn();
    }));
  }
  const closeMenus = except => $$('.menu.open').forEach(m => { if (m !== except) m.classList.remove('open'); });
  document.addEventListener('click', () => closeMenus());

  /* =============== lightbox =============== */
  let closeLightbox = null;
  function lightbox(trip, photoId) {
    if (closeLightbox) closeLightbox();
    if (!trip || !trip.photos || !trip.photos.length) return;
    const idx = Math.max(0, trip.photos.findIndex(p => p.id === photoId));
    const root = document.getElementById('lightbox-root');
    root.innerHTML = '';
    const lb = el('div', 'lb');
    root.appendChild(lb);
    let cur = idx;
    let objectURL = null;
    const style = DB.state.settings.dateFormat;

    const revoke = () => { if (objectURL) { try { URL.revokeObjectURL(objectURL); } catch (e) {} objectURL = null; } };
    function paint() {
      const p = trip.photos[cur];
      if (!p) { close(); return; }
      revoke();
      const url = photoURL(p);
      lb.innerHTML = `
        <div class="lb-top"><span class="t">${esc(trip.flag || '')} ${esc(trip.name)}</span>
          <button class="ibtn s ${p.fav ? 'on' : ''}" data-fav title="Favorite">${p.fav ? I.heartFill : I.heart}</button>
          <button class="ibtn s" data-dl title="Download photo">${I.download}</button>
        </div>
        <div class="lb-stage">
          <img src="${url}" alt="${esc(p.caption || p.name)}">
          <button class="lb-nav prev" aria-label="Previous">${I.chevL}</button>
          <button class="lb-nav next" aria-label="Next">${I.chevR}</button>
        </div>
        <div class="lb-cap">
          <div class="c1">${esc(p.caption || p.name)}</div>
          <div class="c2">${esc([fmtDate(p.date, style), p.loc, `${cur + 1} / ${trip.photos.length}`].filter(Boolean).join('  ·  '))}</div>
        </div>
        <button class="lb-x" aria-label="Close">${I.x}</button>`;
      const im = lb.querySelector('img');
      const shown = cur;
      DB.getBlob(p.id).then(b => {
        if (!b || !lb.isConnected || cur !== shown) return;
        revoke();
        objectURL = URL.createObjectURL(b);
        im.src = objectURL;
      });
      lb.querySelector('[data-fav]').addEventListener('click', e => {
        p.fav = !p.fav; DB.save(); e.currentTarget.classList.toggle('on', p.fav);
        e.currentTarget.innerHTML = p.fav ? I.heartFill : I.heart;
        toast(p.fav ? 'Added to favorites' : 'Removed from favorites');
      });
      lb.querySelector('[data-dl]').addEventListener('click', () => Exporter.downloadPhoto(p));
      lb.querySelector('.prev').addEventListener('click', () => { cur = (cur - 1 + trip.photos.length) % trip.photos.length; paint(); });
      lb.querySelector('.next').addEventListener('click', () => { cur = (cur + 1) % trip.photos.length; paint(); });
      lb.querySelector('.lb-x').addEventListener('click', close);
      lb.querySelector('.lb-stage').addEventListener('click', e => { if (e.target.classList.contains('lb-stage')) close(); });
    }
    function close() {
      revoke();
      root.innerHTML = '';
      document.removeEventListener('keydown', keys);
      if (closeLightbox === close) closeLightbox = null;
    }
    const keys = e => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') { cur = (cur + 1) % trip.photos.length; paint(); }
      if (e.key === 'ArrowLeft') { cur = (cur - 1 + trip.photos.length) % trip.photos.length; paint(); }
    };
    document.addEventListener('keydown', keys);
    closeLightbox = close;
    onCleanup(() => { if (closeLightbox === close) close(); });
    paint();
  }

  /* =============== home =============== */
  function viewHome() {
    const s = DB.stats();
    const trips = [...DB.state.trips].sort((a, b) => b.updatedAt - a.updatedAt);
    const heroTrip = trips.find(t => t.photos.length) || trips[0];
    const favs = [];
    trips.forEach(t => t.photos.forEach(p => { if (p.fav) favs.push({ t, p }); }));
    favs.sort((a, b) => (b.p.date || '').localeCompare(a.p.date || ''));
    const tday = todayISO().slice(5);
    const onThisDay = [];
    trips.forEach(t => t.photos.forEach(p => { if (p.date && p.date.slice(5) === tday) onThisDay.push({ t, p }); }));

    const c1 = heroTrip ? (coverURL(heroTrip) || '') : '';
    const heroSecond = heroTrip && heroTrip.photos[1] ? photoURL(heroTrip.photos[1]) : '';
    const style = DB.state.settings.dateFormat;

    view().innerHTML = `
    <section class="wrap hero">
      <div class="hero-copy rv">
        <div class="kicker">Personal Travel Archive</div>
        <h1 class="hero-title">Your Journey,<br><em>Your Memories.</em></h1>
        <p class="hero-sub">Every trip becomes its own beautiful photo book — polaroids, scrapbook pages, journal notes and a route on the map. Private, offline, and yours forever.</p>
        <div class="hero-cta">
          <a class="btn primary big" href="#/trips">${I.book} Explore My Memories</a>
          <button class="btn big" data-newtrip>${I.plus} Create New Trip</button>
        </div>
        <div class="hero-note">${I.pin} Runs entirely in your browser — photos never leave this device.</div>
      </div>
      <div class="hero-art rv" aria-hidden="true">
        <div class="hero-book">
          <div class="hb-half l"><div class="hb-inner">
            <div class="hb-pol" style="--rot:-2.5deg">${c1 ? `<img src="${c1}" alt="">` : '<div style="aspect-ratio:4/3;background:linear-gradient(140deg,#DCE4D8,#E8DFD2)"></div>'}<span>${esc(heroTrip ? heroTrip.name : 'Your first adventure')}</span><div class="hb-tape" style="left:14%;top:-9px;transform:rotate(-8deg)"></div></div>
            <div class="hb-pol" style="--rot:2deg">${heroSecond ? `<img src="${heroSecond}" alt="">` : '<div style="aspect-ratio:4/3;background:linear-gradient(140deg,#DCE4D8,#E8DFD2)"></div>'}<span>note to self: go back</span><div class="hb-tape" style="left:14%;top:-9px;transform:rotate(5deg);background:repeating-linear-gradient(45deg,#b9d4c5 0 9px,#d8eae1 9px 18px)"></div></div>
            <div class="hb-note">collect moments, not things</div>
          </div></div>
          <div class="hb-half r"><div class="hb-inner">
            <div class="hb-pol" style="--rot:1.6deg">${(heroSecond || c1) ? `<img src="${heroSecond || c1}" alt="">` : '<div style="aspect-ratio:4/3;background:linear-gradient(140deg,#E3EBEE,#F6E4DD)"></div>'}<span>${esc(heroTrip ? (heroTrip.country || '') : 'somewhere new')}</span></div>
            <div class="hb-pol" style="--rot:-2deg">${c1 ? `<img src="${c1}" alt="">` : '<div style="aspect-ratio:4/3;background:linear-gradient(140deg,#E3EBEE,#F6E4DD)"></div>'}<span>to be continued…</span><div class="hb-tape" style="left:14%;top:-9px;transform:rotate(-6deg);background:repeating-linear-gradient(90deg,#e9c46a 0 9px,#f1d98f 9px 18px)"></div></div>
            <div class="hb-note">the world is a book…</div>
          </div></div>
          ${heroTrip ? `<div class="hb-flagchip">${heroTrip.flag || ''} ${esc(heroTrip.country || heroTrip.name)}</div>` : ''}
          <div class="hb-badge"><b>${s.trips}</b> ${s.trips === 1 ? 'book' : 'books'} · <b>${s.photos}</b> photos</div>
        </div>
      </div>
    </section>

    <section class="wrap sec rv">
      <div class="stats-row">
        <div class="stat-card"><div class="stat-ic">${I.book}</div><div><div class="stat-num">${s.trips}</div><div class="stat-label">Photo Books</div></div></div>
        <div class="stat-card"><div class="stat-ic">${I.camera}</div><div><div class="stat-num">${s.photos}</div><div class="stat-label">Photographs</div></div></div>
        <div class="stat-card"><div class="stat-ic">${I.pin}</div><div><div class="stat-num">${s.dests}</div><div class="stat-label">Destinations</div></div></div>
        <div class="stat-card"><div class="stat-ic">${I.flag}</div><div><div class="stat-num">${s.countries}</div><div class="stat-label">Countries</div></div></div>
      </div>
    </section>

    ${trips.length ? `
    <section class="wrap sec rv">
      <div class="sec-head"><h2 class="sec-title">Recently <em>bound</em></h2><div class="sec-rule"></div>
        <div class="actions"><a class="btn sm ghost" href="#/trips">View all ${I.chevR}</a></div></div>
      <div class="shelf-grid">${trips.slice(0, 4).map(t => bookCard(t)).join('')}</div>
    </section>` : ''}

    ${onThisDay.length ? `
    <section class="wrap sec rv">
      <div class="sec-head"><h2 class="sec-title">On <em>this day</em></h2><div class="sec-rule"></div></div>
      <p class="sec-sub">Memories that share today's date, from any year.</p>
      <div class="a-grid">${onThisDay.slice(0, 8).map(({ t, p }) => `
        <div class="a-cell hascap" data-lb="${t.id}|${p.id}"><img class="im" src="${photoURL(p)}" alt="">
        <span class="capflag">${I.calendar} ${fmtDate(p.date, style)}</span></div>`).join('')}</div>
    </section>` : ''}

    ${favs.length ? `
    <section class="wrap sec rv">
      <div class="sec-head"><h2 class="sec-title">Favorite <em>memories</em></h2><div class="sec-rule"></div>
        <div class="actions"><button class="btn sm ghost" data-surprise>${I.sparkles} Surprise me</button></div></div>
      <div class="a-grid">${favs.slice(0, 6).map(({ t, p }) => `
        <div class="a-cell" data-lb="${t.id}|${p.id}"><img class="im" src="${photoURL(p)}" alt=""></div>`).join('')}</div>
    </section>` : ''}
    `;
    bindBookCards(view());
    view().querySelectorAll('[data-lb]').forEach(n => n.addEventListener('click', () => {
      const [tid, pid] = n.dataset.lb.split('|');
      lightbox(DB.getTrip(tid), pid);
    }));
    view().querySelectorAll('[data-newtrip]').forEach(b => b.addEventListener('click', () => tripFormModal()));
    const sup = view().querySelector('[data-surprise]');
    if (sup) sup.addEventListener('click', () => {
      const all = []; DB.state.trips.forEach(t => t.photos.forEach(p => all.push({ t, p })));
      if (!all.length) return toast('No photos yet — add some first!');
      const pick = all[Math.floor(Math.random() * all.length)];
      lightbox(pick.t, pick.p.id);
    });
    reveal(view());
  }

  /* =============== book card (shelf) =============== */
  function bookCard(t) {
    const url = coverURL(t);
    const style = DB.state.settings.dateFormat;
    return `<div class="book-slot">
      <div class="book-card" data-open="${t.id}" style="${url ? '' : 'background:linear-gradient(150deg,' + t.color + ' 20%,var(--beige))'}">
        ${url ? `<div class="bc-img" style="background-image:url('${url}')"></div><div class="bc-shade"></div>` : ''}
        <div class="bc-spine"></div>
        <span class="bc-flag">${t.flag || ''} ${esc(t.country || '')}</span>
        <span class="bc-count">${I.camera} ${t.photos.length}</span>
        <div class="bc-title">${esc(t.name)}</div>
        <div class="bc-dates">${fmtRange(t.start, t.end, style)}</div>
        <div class="bc-menu"></div>
        <div class="bc-overlay"><button class="btn primary sm" data-open2="${t.id}">${I.book} Open Book</button></div>
      </div>
      <div class="shelf-plank"></div>
      <div class="slot-meta">${t.description ? `<div class="slot-desc">${esc(t.description)}</div>` : ''}</div>
    </div>`;
  }
  function bindBookCards(scope) {
    $$('.book-card', scope).forEach(card => {
      const t = DB.getTrip(card.dataset.open);
      if (!t) return;
      card.addEventListener('click', e => {
        if (e.target.closest('.menu-item') || e.target.closest('.menu') || e.target.closest('[data-open2]')) return;
        go('/trips/' + t.id);
      });
      const overlayBtn = card.querySelector('[data-open2]');
      if (overlayBtn) overlayBtn.addEventListener('click', e => { e.stopPropagation(); go('/trips/' + t.id); });
      const menuWrap = el('div', 'menu-wrap', `<button class="ibtn s" data-menu title="More">${I.dots}</button><div class="menu"></div>`);
      card.querySelector('.bc-menu').appendChild(menuWrap);
      attachMenu(menuWrap.querySelector('[data-menu]'), [
        { label: 'Open photo book', ic: I.book, fn: () => go('/trips/' + t.id) },
        { label: 'Edit trip details', ic: I.edit, fn: () => tripFormModal(t) },
        { label: 'Export as EPUB (e-book)', ic: I.download, fn: () => Exporter.epub(t) },
        { label: 'Export as PDF', ic: I.export, fn: () => Exporter.pdf(t) },
        '-',
        { label: 'Delete this book', ic: I.trash, danger: true, fn: () => deleteTripFlow(t) },
      ]);
      $$('.menu-item', menuWrap).forEach(m => m.addEventListener('click', e => e.stopPropagation()));
    });
  }

  /* =============== my travels =============== */
  let tripSort = 'updated';
  function viewTrips() {
    const style = DB.state.settings.dateFormat;
    view().innerHTML = `
    <section class="wrap">
      <div style="padding-top:40px"></div>
      <div class="sec-head"><h2 class="sec-title">My <em>Travels</em></h2><div class="sec-rule"></div>
        <div class="actions"><button class="btn primary sm" data-newtrip>${I.plus} New Trip</button></div></div>
      <p class="sec-sub">Your bookshelf. Each trip is a fully independent photo book — edit one, and the others never notice.</p>
      <div class="toolbar">
        <label class="search">${I.search}<input id="tripSearch" placeholder="Search destinations, descriptions…"></label>
        <select class="sel" id="tripSort">
          <option value="updated">Recently updated</option>
          <option value="newest">Trip date · newest first</option>
          <option value="oldest">Trip date · oldest first</option>
          <option value="az">Title A–Z</option>
        </select>
      </div>
      <div id="shelfZone"></div>
    </section>`;
    const selEl = view().querySelector('#tripSort');
    selEl.value = tripSort;
    const paint = () => {
      const q = view().querySelector('#tripSearch').value.trim().toLowerCase();
      let list = [...DB.state.trips];
      if (q) list = list.filter(t => (t.name + ' ' + t.country + ' ' + t.description).toLowerCase().includes(q));
      const byDate = t => t.start || t.end || '9999';
      if (tripSort === 'updated') list.sort((a, b) => b.updatedAt - a.updatedAt);
      if (tripSort === 'newest') list.sort((a, b) => byDate(b).localeCompare(byDate(a)));
      if (tripSort === 'oldest') list.sort((a, b) => byDate(a).localeCompare(byDate(b)));
      if (tripSort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
      const zone = view().querySelector('#shelfZone');
      if (!list.length) {
        zone.innerHTML = q
          ? `<div class="empty"><h3>Nothing on this shelf matches</h3><p>Try a different word, or start a brand-new adventure.</p><button class="btn primary" data-newtrip>${I.plus} Create a trip</button></div>`
          : `<div class="empty"><div class="empty-art">${I.book}</div><h3>Your shelf is waiting</h3><p>Create your first trip and WanderMemo will bind it into a photo book you can flip through for years.</p><button class="btn primary big" data-newtrip>${I.plus} Create your first trip</button></div>`;
        zone.querySelectorAll('[data-newtrip]').forEach(b => b.addEventListener('click', () => tripFormModal()));
        return;
      }
      zone.innerHTML = `<div class="shelf-grid"><div class="book-slot"><button class="new-card" data-newtrip title="New trip">
        <span class="plus">${I.plus}</span><b>New Trip</b></button><div class="shelf-plank"></div><div class="slot-meta"></div></div>
        ${list.map(t => bookCard(t)).join('')}</div>`;
      zone.querySelectorAll('[data-newtrip]').forEach(b => b.addEventListener('click', () => tripFormModal()));
      bindBookCards(zone);
    };
    view().querySelector('#tripSearch').addEventListener('input', paint);
    selEl.addEventListener('change', () => { tripSort = selEl.value; paint(); });
    paint();
    reveal(view());
  }

  /* =============== trip form =============== */
  function tripFormModal(existing) {
    const t = existing;
    const opts = DB.COUNTRIES.map(c => `<option value="${esc(c[0])}" data-f="${c[1]}" data-lat="${c[2]}" data-lng="${c[3]}">${c[1]} ${esc(c[0])}</option>`).join('');
    const m = modal({
      title: t ? 'Edit Trip Details' : 'Create a New Trip',
      body: `<div class="field"><label>Trip name *</label><input id="tf-name" placeholder="e.g. Sakura Season in Japan" value="${esc(t ? t.name : '')}"></div>
      <div class="grid2">
        <div class="field"><label>Country / region</label><select id="tf-country"><option value="">— choose —</option>${opts}</select></div>
        <div class="field"><label>Flag</label><input id="tf-flag" placeholder="auto from country" value="${esc(t ? t.flag : '')}" style="text-align:center;font-size:17px"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Start date</label><input type="date" id="tf-start" value="${t ? t.start || '' : ''}"></div>
        <div class="field"><label>End date</label><input type="date" id="tf-end" value="${t ? t.end || '' : ''}"></div>
      </div>
      <div class="field"><label>Description</label><textarea id="tf-desc" rows="3" placeholder="One or two lines you'd want printed on the title page…">${esc(t ? t.description : '')}</textarea></div>
      ${t ? '' : `<div class="field"><label>First destination (for the map)</label>
        <select id="tf-dest"><option value="">— none for now —</option>${opts}</select>
        <span class="hint">You can add more destinations from the trip's Map tab later.</span></div>`}`,
      foot: `<button class="btn ghost" data-no>Cancel</button><button class="btn primary" data-ok>${t ? 'Save changes' : 'Create photo book'}</button>`,
    });
    const q = s => m.body.querySelector(s);
    const countrySel = q('#tf-country');
    if (t && t.country) {
      let found = false;
      for (const o of countrySel.options) { if (o.value === t.country) { o.selected = true; found = true; break; } }
      if (!found) { const o = document.createElement('option'); o.textContent = t.country; o.value = t.country; o.selected = true; countrySel.appendChild(o); }
    }
    const flagSync = () => {
      const meta = DB.countryMeta(countrySel.value);
      if (meta && !q('#tf-flag').value) q('#tf-flag').value = meta[1];
    };
    countrySel.addEventListener('change', () => { const meta = DB.countryMeta(countrySel.value); if (meta) q('#tf-flag').value = meta[1]; });
    m.body.parentElement.querySelector('[data-ok]').addEventListener('click', () => {
      const name = q('#tf-name').value.trim();
      if (!name) { toast('Give your trip a name first', 'err'); return; }
      const country = countrySel.value;
      const flag = q('#tf-flag').value.trim() || (DB.countryMeta(country)?.[1] || '');
      const fields = {
        name, country, flag,
        start: q('#tf-start').value, end: q('#tf-end').value,
        description: q('#tf-desc').value.trim(),
      };
      if (t) {
        Object.assign(t, fields);
        t.updatedAt = Date.now();
        DB.save();
        m.close();
        toast('Trip details saved');
        navigate();
      } else {
        const destSel = q('#tf-dest');
        const meta = destSel.value ? DB.countryMeta(destSel.value) : null;
        const trip = DB.newTrip({
          ...fields,
          destName: meta ? meta[0] : '', lat: meta ? meta[2] : 0, lng: meta ? meta[3] : 0,
        });
        m.close();
        toast('Photo book created — add some photos!');
        go('/trips/' + trip.id);
      }
    });
    m.body.parentElement.querySelector('[data-no]').addEventListener('click', () => m.close());
  }
  async function deleteTripFlow(t) {
    const ok = await confirmDialog({
      title: 'Delete this book?',
      text: `<b>${esc(t.name)}</b> and its ${t.photos.length} photos, journal and scrapbook pages will be removed permanently. Consider exporting an EPUB or PDF keepsake first.`,
      okLabel: 'Delete forever', danger: true,
    });
    if (!ok) return;
    await DB.deleteTrip(t.id);
    toast('Book removed from your shelf');
    if (location.hash.startsWith('#/trips/' + t.id)) go('/trips'); else navigate();
  }

  /* =============== trip page =============== */
  const tripTabState = {};
  function viewTrip(id) {
    const t = DB.getTrip(id);
    if (!t) {
      toast('Trip not found', 'err');
      if (location.hash !== '#/trips') { location.hash = '#/trips'; return 'redirect'; }
      viewTrips();
      return;
    }
    const tab = tripTabState[id] || 'book';
    const style = DB.state.settings.dateFormat;
    const url = coverURL(t);
    view().innerHTML = `
      <div class="trip-head">
        <div class="th-strip" style="${url ? `background-image:url('${url}')` : ''}"></div>
        <div class="wrap th-inner">
          <a class="btn sm ghost" href="#/trips">${I.chevL} My Travels</a>
          <div class="th-cover ${url ? '' : 'empty-cover'}" style="${url ? `background-image:url('${url}')` : ''}">${url ? '' : I.book}</div>
          <div class="th-text">
            <h1 class="th-title">${esc(t.flag || '')} ${esc(t.name)}</h1>
            <div class="th-meta">
              <span>${I.calendar} ${fmtRange(t.start, t.end, style)}</span>
              <span>${I.camera} ${t.photos.length} photos</span>
              <span>${I.pin} ${t.dests.length} ${t.dests.length === 1 ? 'destination' : 'destinations'}</span>
              ${t.description ? `<span style="font-style:italic">“${esc(t.description)}”</span>` : ''}
            </div>
          </div>
          <div class="th-actions">
            <div class="menu-wrap"><button class="btn sm" data-menu-export>${I.export} Export</button><div class="menu"></div></div>
            <button class="btn sm ghost" data-edit>${I.edit} Edit</button>
            <button class="ibtn" data-del title="Delete book">${I.trash}</button>
          </div>
        </div>
      </div>
      <nav class="trip-tabs" role="tablist">
        <button class="tab" data-tab="book">${I.book} Book</button>
        <button class="tab" data-tab="photos">Photos <span class="n">${t.photos.length}</span></button>
        <button class="tab" data-tab="scrap">${I.scissors} Scrapbook <span class="n">${t.scrap.pages.length}</span></button>
        <button class="tab" data-tab="journal">${I.quote} Journal <span class="n">${t.journal.length}</span></button>
        <button class="tab" data-tab="map">${I.map} Map <span class="n">${t.dests.length}</span></button>
      </nav>
      <div id="trip-body"></div>`;
    const body = view().querySelector('#trip-body');
    const setTab = name => {
      tripTabState[id] = name;
      view().querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
      body.innerHTML = '';
      runCleanups();
      if (name === 'book') tabBook(t, body);
      if (name === 'photos') tabPhotos(t, body);
      if (name === 'scrap') tabScrap(t, body);
      if (name === 'journal') tabJournal(t, body);
      if (name === 'map') tabMap(t, body);
    };
    view().querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
    attachMenu(view().querySelector('[data-menu-export]'), [
      { label: 'Download as EPUB (e-book)', ic: I.download, fn: () => Exporter.epub(t) },
      { label: 'Save as PDF (via print)', ic: I.export, fn: () => Exporter.pdf(t) },
      '-',
      { label: 'Backup everything (Settings)', ic: I.gear, fn: () => go('/settings') },
    ]);
    view().querySelector('[data-edit]').addEventListener('click', () => tripFormModal(t));
    view().querySelector('[data-del]').addEventListener('click', () => deleteTripFlow(t));
    setTab(tab);
  }

  /* ----- tab: book ----- */
  function tabBook(t, body) {
    const bk = Book.init(t, body, { onPhoto: pid => lightbox(t, pid) });
    onCleanup(() => bk.destroy());
  }

  /* ----- tab: photos (album manager) ----- */
  function tabPhotos(t, body) {
    const multi = new Set();
    let multiMode = false;
    body.innerHTML = `
      <div class="wrap">
        <div class="album-toolbar">
          <button class="btn primary sm" data-add>${I.upload} Add photos</button>
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden data-file>
          <button class="btn sm ghost" data-multi>${I.check} Select</button>
          <button class="btn sm ghost" data-sortdate>${I.calendar} Sort by date</button>
          <button class="btn sm ghost" data-setcover>${I.image} Use first as cover</button>
          <span class="hint" style="margin-left:auto">JPG · PNG · WEBP — drag photos here or reorder them</span>
        </div>
        <div class="dropzone" data-dz><div style="font-size:26px">${I.camera}</div><b>Drop photos here to add them to this trip</b><small>or click to browse your files</small></div>
        <div class="a-grid" data-grid></div>
        <div class="bulkbar" data-bulk style="display:none"></div>
      </div>`;
    const grid = body.querySelector('[data-grid]');
    const fileInput = body.querySelector('[data-file]');
    const dz = body.querySelector('[data-dz]');
    const bulk = body.querySelector('[data-bulk]');
    const paintBulk = () => {
      if (!multi.size) { bulk.style.display = 'none'; return; }
      bulk.style.display = 'flex';
      bulk.innerHTML = `<b>${multi.size} selected</b>
        <button class="btn sm danger" data-bdel>${I.trash} Delete</button>
        <button class="btn sm" data-bfav>${I.heart} Favorite</button>
        <button class="btn sm ghost" data-bclear>Clear</button>`;
      bulk.querySelector('[data-bdel]').addEventListener('click', async () => {
        const ok = await confirmDialog({ title: 'Delete selected photos?', text: `${multi.size} photos will be removed from this book. This cannot be undone.`, okLabel: 'Delete', danger: true });
        if (!ok) return;
        for (const pid of multi) {
          const i = t.photos.findIndex(p => p.id === pid);
          if (i >= 0) { t.photos.splice(i, 1); await DB.delPhoto(pid); }
        }
        if (t.cover && multi.has(t.cover)) t.cover = t.photos[0] ? t.photos[0].id : null;
        multi.clear();
        t.updatedAt = Date.now();
        DB.save(); paint(); paintBulk(); toast('Photos deleted');
      });
      bulk.querySelector('[data-bfav]').addEventListener('click', () => {
        multi.forEach(pid => { const p = t.photos.find(x => x.id === pid); if (p) p.fav = true; });
        multi.clear();
        t.updatedAt = Date.now();
        DB.save();
        paint(); paintBulk(); toast('Added to favorites');
      });
      bulk.querySelector('[data-bclear]').addEventListener('click', () => { multi.clear(); paint(); paintBulk(); });
    };
    const paint = () => {
      grid.classList.toggle('multi', multiMode);
      grid.innerHTML = t.photos.map((p, i) => {
        const url = photoURL(p);
        return `<div class="a-cell ${multi.has(p.id) ? 'picked' : ''} ${p.caption ? 'hascap' : ''}" data-i="${i}" ${multiMode ? '' : 'draggable="true"'}>
          <span class="chkline"><input type="checkbox" ${multi.has(p.id) ? 'checked' : ''}></span>
          <img class="im" src="${url}" alt="${esc(p.caption || p.name)}" loading="lazy">
          ${p.fav ? `<span class="pfav" style="position:absolute;top:8px;right:8px;color:#C97B63">${I.heartFill}</span>` : ''}
          <span class="capflag">${I.text} ${esc(p.caption)}</span>
          <div class="row2"><span class="nm">${esc(p.name)}</span>
            <button class="ibtn s" data-fav title="Favorite">${p.fav ? I.heartFill : I.heart}</button>
            <span class="menu-wrap"><button class="ibtn s" data-more title="More">${I.dots}</button><div class="menu up"></div></span>
          </div>
        </div>`;
      }).join('') || '';
      if (!t.photos.length) {
        grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><div class="empty-art">${I.camera}</div><h3>No photos yet</h3><p>Drop your snapshots above, or click “Add photos”. They'll be printed into this book automatically.</p></div>`;
      }
      $$('[data-fav]', grid).forEach(b => b.addEventListener('click', e => {
        e.stopPropagation();
        const p = t.photos[+b.closest('.a-cell').dataset.i];
        p.fav = !p.fav; DB.save(); paint(); paintBulk();
      }));
      $$('.a-cell', grid).forEach(cell => {
        const i = +cell.dataset.i;
        const p = t.photos[i];
        const menuBtn = cell.querySelector('[data-more]');
        attachMenu(menuBtn, [
          { label: 'Edit caption & details', ic: I.edit, fn: () => photoDetails(t, p, paint) },
          { label: 'Use as book cover', ic: I.image, fn: () => { t.cover = p.id; t.updatedAt = Date.now(); DB.save(); toast('Cover updated'); navigate(); } },
          '-',
          { label: 'Move left', ic: I.chevL, fn: () => { if (i > 0) { t.photos.splice(i - 1, 0, t.photos.splice(i, 1)[0]); t.updatedAt = Date.now(); DB.save(); paint(); } } },
          { label: 'Move right', ic: I.chevR, fn: () => { if (i < t.photos.length - 1) { t.photos.splice(i + 1, 0, t.photos.splice(i, 1)[0]); t.updatedAt = Date.now(); DB.save(); paint(); } } },
          '-',
          { label: 'Delete photo', ic: I.trash, danger: true, fn: async () => {
              t.photos.splice(i, 1); await DB.delPhoto(p.id);
              if (t.cover === p.id) t.cover = t.photos[0] ? t.photos[0].id : null;
              t.updatedAt = Date.now();
              DB.save(); paint(); paintBulk(); toast('Photo deleted');
            } },
        ]);
        // drag reorder (desktop)
        cell.addEventListener('dragstart', e => { cell.classList.add('dragging'); e.dataTransfer.setData('text/plain', String(i)); });
        cell.addEventListener('dragend', () => cell.classList.remove('dragging'));
        cell.addEventListener('dragover', e => e.preventDefault());
        cell.addEventListener('drop', e => {
          e.preventDefault();
          const from = +e.dataTransfer.getData('text/plain');
          if (from === i) return;
          t.photos.splice(i, 0, t.photos.splice(from, 1)[0]);
          DB.save(); paint();
        });
        cell.querySelector('.im').addEventListener('click', () => {
          if (multiMode) { togglePick(p.id); return; }
          lightbox(t, p.id);
        });
        cell.querySelector('.chkline input').addEventListener('click', e => { e.stopPropagation(); togglePick(p.id); });
      });
    };
    function togglePick(pid) {
      if (multi.has(pid)) multi.delete(pid); else multi.add(pid);
      paint(); paintBulk();
    }
    body.querySelector('[data-add]').addEventListener('click', () => fileInput.click());
    dz.addEventListener('click', () => fileInput.click());
    body.querySelector('[data-multi]').addEventListener('click', e => {
      multiMode = !multiMode; multi.clear();
      e.currentTarget.classList.toggle('primary', multiMode);
      paint(); paintBulk();
    });
    body.querySelector('[data-sortdate]').addEventListener('click', () => {
      t.photos.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
      t.updatedAt = Date.now();
      DB.save(); paint(); toast('Sorted by date taken');
    });
    body.querySelector('[data-setcover]').addEventListener('click', () => {
      if (!t.photos.length) return toast('Add photos first', 'err');
      t.cover = t.photos[0].id; t.updatedAt = Date.now(); DB.save(); toast('First photo is now the cover'); navigate();
    });
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('drag'); }));
    dz.addEventListener('drop', async e => { if (e.dataTransfer.files.length) importPhotos(e.dataTransfer.files); });
    fileInput.addEventListener('change', () => { if (fileInput.files.length) importPhotos(fileInput.files); fileInput.value = ''; });
    async function importPhotos(files) {
      const list = [...files].filter(f => /^image\/(jpe?g|png|webp|gif)$/i.test(f.type));
      if (!list.length) return toast('Only JPG, PNG and WEBP images are supported', 'err');
      const prog = modal({ title: 'Adding photos…', body: `<div class="progressbar"><i style="width:0%"></i></div><div class="hint">Importing 1 of ${list.length}…</div>`, foot: '' });
      const bar = prog.body.querySelector('.progressbar i');
      const lab = prog.body.querySelector('.hint');
      let k = 0;
      try {
        await DB.addFiles(t, list, () => {
          k++;
          bar.style.width = (k / list.length * 100) + '%';
          lab.textContent = `Importing ${k} of ${list.length}…`;
        });
      } catch (e) {
        console.warn('photo import failed', e);
      }
      prog.close();
      paint();
      paintBulk();
      toast(`${list.length} photo${list.length > 1 ? 's' : ''} added to the album`);
    }
    paint(); paintBulk();
  }

  function photoDetails(t, p, repaint) {
    const style = DB.state.settings.dateFormat;
    const m = modal({
      title: 'Photo details',
      body: `<img src="${photoURL(p)}" style="width:100%;border-radius:12px;margin-bottom:14px" alt="">
        <div class="field"><label>Caption</label><input id="pd-cap" value="${esc(p.caption || '')}" placeholder="A line for the polaroid…"></div>
        <div class="grid2">
          <div class="field"><label>Date taken</label><input type="date" id="pd-date" value="${p.date || ''}"></div>
          <div class="field"><label>Location</label><input id="pd-loc" value="${esc(p.loc || '')}" placeholder="e.g. Shibuya, Tokyo"></div>
        </div>
        <label class="chk"><input type="checkbox" id="pd-fav" ${p.fav ? 'checked' : ''}> One of my favorites</label>`,
      foot: `<button class="btn ghost" data-no>Cancel</button><button class="btn primary" data-ok>Save</button>`,
    });
    m.body.parentElement.querySelector('[data-ok]').addEventListener('click', () => {
      p.caption = m.body.querySelector('#pd-cap').value.trim();
      p.date = m.body.querySelector('#pd-date').value;
      p.loc = m.body.querySelector('#pd-loc').value.trim();
      p.fav = m.body.querySelector('#pd-fav').checked;
      t.updatedAt = Date.now();
      DB.save(); m.close(); toast('Photo details saved'); repaint && repaint();
    });
    m.body.parentElement.querySelector('[data-no]').addEventListener('click', () => m.close());
  }

  /* ----- tab: scrapbook ----- */
  function tabScrap(t, body) {
    const wrap = el('div', 'wrap');
    body.appendChild(wrap);
    const inner = el('div');
    wrap.appendChild(inner);
    Scrap.studio(t, inner);
  }

  /* ----- tab: journal ----- */
  const MOODS = ['', '🌸', '☀️', '🌙', '🎉', '❤️', '😋', '😎', '😴', '🗺️', '☕', '🌊', '✨'];
  function tabJournal(t, body) {
    const striptags = h => String(h || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    let entry = t.journal[t.journal.length - 1] || null;
    let editingId = entry ? entry.id : null;
    const style = DB.state.settings.dateFormat;
    const wrap = el('div', 'wrap jr-wrap');
    body.appendChild(wrap);
    let saveT = null;

    const getArea = () => wrap.querySelector('#jr-area');
    const getSaveChip = () => wrap.querySelector('#jr-save');
    const ensureEntry = () => {
      if (entry) return entry;
      const e = { id: uid('j_'), date: (wrap.querySelector('#jr-date') && wrap.querySelector('#jr-date').value) || todayISO(), mood: '', html: '' };
      t.journal.push(e); entry = e; editingId = e.id;
      return entry;
    };
    const touch = () => { t.updatedAt = Date.now(); DB.save(); };
    const flushNow = () => {
      clearTimeout(saveT);
      saveT = null;
      const a = getArea();
      if (!a) return;
      // Only persist if there is an active entry (or the user actually typed something).
      if (!entry && !striptags(a.innerHTML)) return;
      ensureEntry();
      entry.html = sanitizeRich(a);
      const dateEl = wrap.querySelector('#jr-date');
      if (dateEl && dateEl.value) entry.date = dateEl.value;
      touch();
      const chip = getSaveChip();
      if (chip) { chip.classList.add('saved'); chip.innerHTML = `${I.check} saved`; }
    };

    const paint = () => {
      clearTimeout(saveT);
      saveT = null;
      wrap.innerHTML = `
        ${t.journal.length ? `<div class="jr-ents">${t.journal.map(e => `
          <div class="jr-ent ${e.id === editingId ? 'on' : ''}" data-eid="${e.id}">
            <span style="font-size:17px">${esc(e.mood || I.quote)}</span>
            <span class="d">${fmtDate(e.date, style)} — ${esc(striptags(e.html).slice(0, 60))}${striptags(e.html).length > 60 ? '…' : ''}</span>
            <button class="ibtn s" data-del="${e.id}" title="Delete entry">${I.trash}</button>
          </div>`).join('')}</div>` : `<p class="hint" style="margin-bottom:16px">This journal is a blank notebook. Write anything — the little details are the ones you'll be happiest to re-read.</p>`}
        <div class="jr-paper">
          <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:16px">
            <div class="field" style="margin:0"><label>Entry date</label><input type="date" id="jr-date" value="${entry ? entry.date : todayISO()}" style="width:160px"></div>
            <div class="field" style="margin:0"><label>Mood</label><div class="color-dots" id="jr-moods"></div></div>
            <span class="jr-save" id="jr-save" style="margin-left:auto">${I.clock} autosaves</span>
          </div>
          <div class="jr-toolbar">
            <button class="ibtn" data-cmd="bold" title="Bold"><b>B</b></button>
            <button class="ibtn" data-cmd="italic" title="Italic"><i>i</i></button>
            <button class="ibtn" data-cmd="underline" title="Underline"><u>U</u></button>
            <button class="ibtn" data-cmd="formatBlock" data-val="H2" title="Heading">H</button>
            <button class="ibtn" data-cmd="formatBlock" data-val="BLOCKQUOTE" title="Quote">${I.quote}</button>
            <button class="ibtn" data-cmd="insertUnorderedList" title="List">${I.grid}</button>
            <button class="ibtn" data-newentry title="New entry">${I.plus}</button>
          </div>
          <div class="jr-area" contenteditable="true" id="jr-area" data-ph="Dear journal, today we…"></div>
        </div>`;
      const area = wrap.querySelector('#jr-area');
      const moods = wrap.querySelector('#jr-moods');
      const saveChip = wrap.querySelector('#jr-save');
      moods.innerHTML = MOODS.map(mm => `<button data-m="${mm}" style="background:#fff;font-size:15px;${entry && entry.mood === mm ? 'outline:2px solid var(--accent-deep);outline-offset:1px' : ''}" title="${mm || 'none'}">${mm || '·'}</button>`).join('');
      moods.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        ensureEntry();
        flushNow();
        entry.mood = b.getAttribute('data-m');
        touch(); paint();
      }));
      if (entry) area.innerHTML = entry.html || '';
      wrap.querySelectorAll('[data-eid]').forEach(row => {
        row.addEventListener('click', e => {
          if (e.target.closest('[data-del]')) return;
          flushNow();
          entry = t.journal.find(x => x.id === row.dataset.eid) || null;
          editingId = entry ? entry.id : null;
          paint();
        });
      });
      wrap.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async e => {
        e.stopPropagation();
        const ok = await confirmDialog({ title: 'Delete entry?', text: 'This journal entry will be gone for good.', okLabel: 'Delete', danger: true });
        if (!ok) return;
        clearTimeout(saveT); saveT = null;
        t.journal = t.journal.filter(x => x.id !== b.dataset.del);
        if (editingId === b.dataset.del) { entry = t.journal[t.journal.length - 1] || null; editingId = entry ? entry.id : null; }
        touch(); paint();
      }));
      wrap.querySelectorAll('[data-cmd]').forEach(b => b.addEventListener('click', () => {
        area.focus();
        document.execCommand(b.dataset.cmd, false, b.dataset.val || null);
      }));
      wrap.querySelector('[data-newentry]').addEventListener('click', () => {
        flushNow();
        const e = { id: uid('j_'), date: todayISO(), mood: '', html: '' };
        t.journal.push(e);
        entry = e; editingId = e.id;
        touch(); paint();
        const a = wrap.querySelector('#jr-area');
        if (a) a.focus();
      });
      wrap.querySelector('#jr-date').addEventListener('change', e => {
        ensureEntry(); entry.date = e.target.value; touch();
      });
      const onInput = () => {
        ensureEntry();
        clearTimeout(saveT);
        saveChip.classList.remove('saved');
        saveChip.innerHTML = `${I.clock} saving…`;
        saveT = setTimeout(() => {
          if (!entry) return;
          entry.html = sanitizeRich(area);
          touch();
          const chip = getSaveChip();
          if (chip) { chip.classList.add('saved'); chip.innerHTML = `${I.check} saved`; }
        }, 900);
      };
      area.addEventListener('input', onInput);
    };
    paint();
    onCleanup(() => flushNow());
  }

  /* ----- tab: map (trip) ----- */
  function tabMap(t, body) {
    const wrap = el('div', 'wrap map-wrap');
    body.appendChild(wrap);
    const style = DB.state.settings.dateFormat;
    wrap.innerHTML = `<div class="sec-head" style="margin-top:22px"><h2 class="sec-title">Route & <em>destinations</em></h2><div class="sec-rule"></div></div>
      <p class="sec-sub">Pins mark where this trip went; the dashed line connects them in order. Add or remove destinations below.</p>
      <div data-mapbox></div>
      <div class="set-card" style="margin-top:18px;padding:20px 24px">
        <h3 style="font-size:17px">Destinations</h3>
        <div id="dest-list"></div>
        <div class="otp" id="dest-add">
          <div class="grid2" style="align-items:end">
            <div class="field" style="margin:4px 0"><label>From presets</label><select id="d-preset"><option value="">— choose a place —</option>${DB.COUNTRIES.map(c => `<option value="${esc(c[0])}" data-lat="${c[2]}" data-lng="${c[3]}">${c[1]} ${esc(c[0])}</option>`).join('')}</select></div>
            <div class="field" style="margin:4px 0"><label>… or custom</label>
              <div class="grid2"><input id="d-name" placeholder="Place name"><div class="grid2"><input id="d-lat" placeholder="Latitude" inputmode="decimal"><input id="d-lng" placeholder="Longitude" inputmode="decimal"></div></div>
            </div>
          </div>
          <button class="btn sm primary" id="d-add">${I.pin} Add destination</button>
        </div>
      </div>`;
    const list = wrap.querySelector('#dest-list');
    const mapArea = wrap.querySelector('[data-mapbox]');
    const paintMap = () => {
      mapArea.innerHTML = '';
      WorldMap.render(mapArea, {
        trip: t, trips: [t],
        onOpenTrip: (tid, pid) => { if (pid) lightbox(t, pid); },
        photoURLs: p => photoURL(p),
      });
    };
    const paintList = () => {
      list.innerHTML = t.dests.length ? t.dests.map((d, i) => `
        <div class="map-destrow"><span>${I.pin}</span><span class="nm">${esc(d.name)}</span>
        <span class="co">${(+d.lat).toFixed(2)}, ${(+d.lng).toFixed(2)}</span>
        <button class="ibtn s" data-up="${d.id}" title="Earlier" ${i === 0 ? 'disabled' : ''}>${I.chevL}</button>
        <button class="ibtn s" data-dn="${d.id}" title="Later" ${i === t.dests.length - 1 ? 'disabled' : ''}>${I.chevR}</button>
        <button class="ibtn s" data-del="${d.id}" title="Remove">${I.trash}</button></div>`).join('')
        : '<p class="hint">No destinations yet — add one above so this trip appears on your world map.</p>';
      list.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
        t.dests = t.dests.filter(d => d.id !== b.dataset.del); t.updatedAt = Date.now(); DB.save(); paintMap(); paintList();
      }));
      const move = (id, dir) => {
        const i = t.dests.findIndex(d => d.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= t.dests.length) return;
        [t.dests[i], t.dests[j]] = [t.dests[j], t.dests[i]];
        t.updatedAt = Date.now(); DB.save(); paintMap(); paintList();
      };
      list.querySelectorAll('[data-up]').forEach(b => b.addEventListener('click', () => move(b.dataset.up, -1)));
      list.querySelectorAll('[data-dn]').forEach(b => b.addEventListener('click', () => move(b.dataset.dn, 1)));
    };
    wrap.querySelector('#d-preset').addEventListener('change', e => {
      const o = e.target.selectedOptions[0];
      if (!o || !o.value) return;
      wrap.querySelector('#d-name').value = o.value;
      wrap.querySelector('#d-lat').value = o.dataset.lat;
      wrap.querySelector('#d-lng').value = o.dataset.lng;
    });
    wrap.querySelector('#d-add').addEventListener('click', () => {
      const name = wrap.querySelector('#d-name').value.trim();
      const lat = parseFloat(wrap.querySelector('#d-lat').value);
      const lng = parseFloat(wrap.querySelector('#d-lng').value);
      if (!name) return toast('Give the destination a name', 'err');
      if (isNaN(lat) || isNaN(lng)) return toast('Latitude and longitude need numbers (e.g. 35.68, 139.69)', 'err');
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return toast('Coordinates are out of range (lat -90..90, lng -180..180)', 'err');
      t.dests.push({ id: uid('d_'), name, lat, lng });
      t.updatedAt = Date.now(); DB.save();
      wrap.querySelector('#d-name').value = ''; wrap.querySelector('#d-lat').value = ''; wrap.querySelector('#d-lng').value = ''; wrap.querySelector('#d-preset').value = '';
      paintMap(); paintList(); toast('Destination pinned');
    });
    paintMap(); paintList();
  }

  /* =============== memories =============== */
  function viewMemories() {
    const style = DB.state.settings.dateFormat;
    let favOnly = false;
    const wrap = el('div', 'wrap');
    view().innerHTML = '';
    view().appendChild(wrap);
    const collect = () => {
      const items = [];
      DB.state.trips.forEach(t => {
        t.photos.forEach(p => {
          if (!favOnly || p.fav) items.push({ kind: 'photo', date: p.date || '', t, p });
        });
        t.journal.forEach(e => { if (!favOnly) items.push({ kind: 'journal', date: e.date || '', t, e }); });
      });
      return items.sort((a, b) => (b.date || '0').localeCompare(a.date || '0'));
    };
    const paint = () => {
      const items = collect();
      const byYear = new Map();
      items.forEach(it => {
        const y = it.date ? it.date.slice(0, 4) : 'Undated';
        if (!byYear.has(y)) byYear.set(y, []);
        byYear.get(y).push(it);
      });
      const tday = todayISO().slice(5);
      const otd = items.filter(it => it.date && it.date.slice(5) === tday);
      wrap.innerHTML = `
        <div style="padding-top:40px"></div>
        <div class="sec-head"><h2 class="sec-title">Memory <em>Lane</em></h2><div class="sec-rule"></div>
          <div class="actions"><button class="btn sm ghost" data-surprise>${I.sparkles} Surprise me</button></div></div>
        <p class="sec-sub">Every photo and journal entry across all your books, newest first. ${otd.length ? `<b>${otd.length} ${otd.length === 1 ? 'memory' : 'memories'} share today's date.</b>` : ''}</p>
        <div class="tl-filters">
          <button class="chip ${favOnly ? '' : 'on'}" data-f="all">${I.star} All memories</button>
          <button class="chip ${favOnly ? 'on' : ''}" data-f="fav">${I.heartFill} Favorites only</button>
        </div>
        <div class="tl-wrap">
        ${[...byYear.keys()].map(y => `
          <div class="tl-year">${y}</div>
          ${byYear.get(y).map(it => it.kind === 'photo' ? `
            <div class="tl-entry" data-lb="${it.t.id}|${it.p.id}">
              <img class="tl-thumb" src="${photoURL(it.p)}" alt="">
              <div class="tl-body">
                <div class="tl-date">${fmtDate(it.p.date, style)}${it.p.fav ? ' · favorite' : ''}</div>
                <div class="tl-cap">${esc(it.p.caption || it.p.name || 'A quiet moment')}</div>
                <span class="tl-badge">${it.t.flag || ''} ${esc(it.t.name)}</span>
              </div>
            </div>` : `
            <div class="tl-entry" data-open-trip="${it.t.id}">
              <div class="tl-thumb" style="display:flex;align-items:center;justify-content:center;font-size:30px;background:var(--accent-soft)">${it.e.mood || I.quote}</div>
              <div class="tl-body">
                <div class="tl-date">${fmtDate(it.e.date, style)} · journal</div>
                <div class="tl-cap" style="font-family:var(--font-serif)">${esc(String(it.e.html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90))}…</div>
                <span class="tl-badge">${it.t.flag || ''} ${esc(it.t.name)}</span>
              </div>
            </div>`).join('')}
        `).join('') || `<div class="empty"><div class="empty-art">${I.clock}</div><h3>No memories${favOnly ? ' marked as favorites' : ''} yet</h3><p>Star photos you love, or write a journal entry — they'll gather here.</p></div>`}
        </div>`;
      wrap.querySelectorAll('[data-lb]').forEach(n => n.addEventListener('click', () => {
        const [tid, pid] = n.dataset.lb.split('|');
        lightbox(DB.getTrip(tid), pid);
      }));
      wrap.querySelectorAll('[data-open-trip]').forEach(n => n.addEventListener('click', () => go('/trips/' + n.dataset.openTrip)));
      wrap.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { favOnly = b.dataset.f === 'fav'; paint(); }));
      const sup = wrap.querySelector('[data-surprise]');
      sup.addEventListener('click', () => {
        const all = []; DB.state.trips.forEach(t => t.photos.forEach(p => all.push({ t, p })));
        if (!all.length) return toast('No photos yet');
        const pick = all[Math.floor(Math.random() * all.length)];
        lightbox(pick.t, pick.p.id);
      });
    };
    paint();
    reveal(view());
  }

  /* =============== global map =============== */
  function viewMap() {
    view().innerHTML = `
      <section class="wrap">
        <div style="padding-top:40px"></div>
        <div class="sec-head"><h2 class="sec-title">My Travel <em>Atlas</em></h2><div class="sec-rule"></div></div>
        <p class="sec-sub">Every destination from every book, on one hand-drawn world. Click a pin to peek inside the journey.</p>
        <div class="map-wrap" id="gmap"></div>
      </section>`;
    const zone = view().querySelector('#gmap');
    const m = WorldMap.render(zone, {
      trips: DB.state.trips,
      onOpenTrip: (tid, pid) => { if (pid) { const t = DB.getTrip(tid); if (t) lightbox(t, pid); } else go('/trips/' + tid); },
      photoURLs: p => photoURL(p),
    });
    const chipsArea = el('div');
    zone.prepend(chipsArea);
    m.chips(chipsArea);
    reveal(view());
  }

  /* =============== settings =============== */
  async function viewSettings() {
    const s = DB.state.settings;
    const usage = await (navigator.storage?.estimate ? navigator.storage.estimate() : Promise.resolve(null));
    const mb = usage && usage.usage ? (usage.usage / 1048576).toFixed(1) : null;
    const ACC = [['sage', '#A8B5A0'], ['terracotta', '#C98A6B'], ['rose', '#C79A9A'], ['blue', '#7B93A8'], ['gold', '#C4A24D']];
    view().innerHTML = `
    <section class="wrap">
      <div style="padding-top:40px"></div>
      <div class="sec-head"><h2 class="sec-title">Settings & <em>Bookbinding</em></h2><div class="sec-rule"></div></div>
      <div class="set-grid">
        <div class="set-card">
          <h3>Profile</h3><p class="sub">Your name appears on title pages and in exported books.</p>
          <div class="field"><label>Display name</label><input id="st-name" value="${esc(s.displayName)}"></div>
        </div>
        <div class="set-card">
          <h3>Appearance</h3><p class="sub">Reading light and ink color of the interface.</p>
          <div class="set-row"><span class="lab">Theme</span>
            <div style="display:flex;gap:8px">
              <button class="btn sm ${s.theme !== 'dark' ? 'primary' : ''}" data-theme="light">${I.sun} Paper Light</button>
              <button class="btn sm ${s.theme === 'dark' ? 'primary' : ''}" data-theme="dark">${I.moon} Night Reading</button>
            </div></div>
          <div class="set-row"><span class="lab">Accent</span>
            <div class="swatches">${ACC.map(([k, c]) => `<button data-acc="${k}" class="${s.accent === k ? 'on' : ''}" style="background:${c}" title="${k}"></button>`).join('')}</div></div>
          <div class="set-row"><span class="lab">Date format</span>
            <select class="sel" id="st-df">
              <option value="mdy" ${s.dateFormat === 'mdy' ? 'selected' : ''}>Apr 6, 2024</option>
              <option value="dmy" ${s.dateFormat === 'dmy' ? 'selected' : ''}>06/04/2024</option>
              <option value="ymd" ${s.dateFormat === 'ymd' ? 'selected' : ''}>2024-04-06</option>
            </select></div>
        </div>
        <div class="set-card">
          <h3>Backups & data</h3><p class="sub">Everything is stored in this browser only. Take a backup to move your library.</p>
          <div class="set-row"><span class="lab">Storage used<span class="sub2">photos & data in this browser</span></span>
            <b style="font-family:var(--font-ui)">${mb != null ? mb + ' MB' : '—'}</b></div>
          <div class="set-row"><span class="lab">Full backup<span class="sub2">JSON file with all photos</span></span>
            <button class="btn sm primary" id="st-export">${I.download} Export backup</button></div>
          <div class="set-row"><span class="lab">Restore<span class="sub2">replaces current library</span></span>
            <div><input type="file" id="st-import" accept=".json,application/json" hidden>
            <button class="btn sm" id="st-importbtn">${I.upload} Import backup</button></div></div>
        </div>
        <div class="set-card danger">
          <h3>Careful pages</h3><p class="sub">Irreversible actions live here, behind confirmation dialogs.</p>
          <div class="set-row"><span class="lab">Demo books<span class="sub2">the five example trips</span></span>
            <button class="btn sm danger" id="st-cleardemo">${I.trash} Remove demo trips</button></div>
          <div class="set-row"><span class="lab">Reset everything<span class="sub2">delete all trips & photos</span></span>
            <button class="btn sm danger" id="st-reset">${I.trash} Reset library</button></div>
        </div>
        <div class="set-card">
          <h3>About</h3><p class="sub">WanderMemo v1.1 — a private, offline travel library.</p>
          <button class="btn sm" data-about>${I.compass} About WanderMemo</button>
        </div>
      </div>
    </section>`;
    view().querySelector('#st-name').addEventListener('change', e => { s.displayName = e.target.value.trim() || 'A Wanderer'; DB.save(); toast('Name updated'); });
    view().querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', () => { s.theme = b.dataset.theme; DB.save(); applyTheme(); renderTopbar(); viewSettings(); }));
    view().querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', () => { s.accent = b.dataset.acc; DB.save(); applyTheme(); viewSettings(); }));
    view().querySelector('#st-df').addEventListener('change', e => { s.dateFormat = e.target.value; DB.save(); toast('Date format updated'); });
    view().querySelector('#st-export').addEventListener('click', async () => {
      toast('Packing your backup…');
      try {
        const json = await DB.exportBackup();
        saveBlobFn(new Blob([json], { type: 'application/json' }), 'wandermemo-backup-' + todayISO() + '.json');
        toast('Backup downloaded — keep it somewhere safe');
      } catch (e) { toast('Backup failed: ' + e.message, 'err'); }
    });
    view().querySelector('#st-importbtn').addEventListener('click', () => view().querySelector('#st-import').click());
    view().querySelector('#st-import').addEventListener('change', async e => {
      const input = e.target;
      const f = input.files && input.files[0];
      input.value = '';
      if (!f) return;
      const ok = await confirmDialog({ title: 'Import this backup?', text: 'Your current library will be <b>replaced</b> by the backup file.', okLabel: 'Import & replace', danger: true });
      if (!ok) return;
      try {
        const text = await f.text();
        const res = await DB.importBackup(text);
        applyTheme(); renderTopbar(); renderFooter();
        toast(`Restored ${res.trips} trips, ${res.photos} photos`);
        if ((location.hash || '#/') === '#/') navigate();
        else go('/');
      } catch (err) { toast('Import failed: ' + (err && err.message ? err.message : err), 'err'); }
    });
    view().querySelector('#st-cleardemo').addEventListener('click', async () => {
      const n = await DB.clearDemo();
      renderFooter();
      toast(n ? `${n} demo trips removed` : 'No demo trips found');
      navigate();
    });
    view().querySelector('#st-reset').addEventListener('click', async () => {
      const ok = await confirmDialog({ title: 'Reset the whole library?', text: 'All trips, photos, journals and scrapbooks will be permanently deleted.', okLabel: 'Delete everything', danger: true });
      if (!ok) return;
      await DB.resetAll();
      applyTheme(); renderTopbar(); renderFooter();
      toast('Library reset — a fresh start');
      if ((location.hash || '#/') === '#/') navigate();
      else go('/');
    });
    view().querySelector('[data-about]').addEventListener('click', aboutModal);
    reveal(view());
  }
  const saveBlobFn = (blob, name) => U.saveBlob(blob, name);

  /* =============== router =============== */
  function navigate() {
    runCleanups();
    const h = (location.hash || '#/').replace(/^#/, '') || '/';
    document.getElementById('view').innerHTML = '';
    document.getElementById('lightbox-root').innerHTML = '';
    document.getElementById('modal-root').innerHTML = '';
    $$('.menu.open').forEach(m => m.classList.remove('open'));
    renderTopbar();
    renderFooter();
    let m;
    let redirected = false;
    if (h === '/' || h === '') viewHome();
    else if (h === '/trips') viewTrips();
    else if ((m = h.match(/^\/trips\/([\w-]+)/))) redirected = viewTrip(m[1]) === 'redirect';
    else if (h === '/memories') viewMemories();
    else if (h === '/map') viewMap();
    else if (h === '/settings') viewSettings();
    else viewHome();
    if (!redirected) window.scrollTo(0, 0);
  }

  async function init() {
    try {
      await DB.init();
    } catch (e) {
      console.error(e);
      document.body.innerHTML = '<div class="empty" style="margin-top:20vh"><h3>Storage unavailable</h3><p>WanderMemo needs browser storage (localStorage + IndexedDB). Please check your browser settings or try another browser.</p></div>';
      return;
    }
    applyTheme();
    renderTopbar();
    renderFooter();
    window.addEventListener('hashchange', navigate);
    navigate();
  }

  return { init, navigate, lightbox, tripFormModal, go };
})();
App.init();
