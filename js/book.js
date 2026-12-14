/* WanderMemo — book.js: the page-flip photo book */
'use strict';
window.Book = (() => {
  const { el, esc, fmtDate, fmtRange, I } = U;
  const pad = pages => { while (pages.length % 2 === 1) pages.push({ t: 'blank' }); };
  const ROTS = [-2.6, 1.9, -1.4, 2.8];
  const TAPES = [['#e8b4b8', '#f4d6d8'], ['#b9d4c5', '#d8eae1'], ['#e9c46a', '#f1d98f']];

  function photoSrc(p) { return DB.thumb(p.id) || p.src || ''; }

  function composePages(trip) {
    const pages = [];
    pages.push({ t: 'board' });
    pages.push({ t: 'cover' });
    pages.push({ t: 'title' });
    pages.push({ t: 'intro' });
    // photos
    pad(pages);
    if (!trip.photos.length) pages.push({ t: 'nophotos' });
    for (let i = 0; i < trip.photos.length; i += 4) pages.push({ t: 'photos', list: trip.photos.slice(i, i + 4) });
    // scrapbook
    if (trip.scrap.pages.length) {
      pad(pages);
      trip.scrap.pages.forEach(p => pages.push({ t: 'scrap', page: p }));
    }
    // journal
    pad(pages);
    if (!trip.journal.length) pages.push({ t: 'nojournal' });
    trip.journal.forEach(entry => pages.push({ t: 'journal', entry }));
    // map & stats
    pad(pages);
    pages.push({ t: 'map' });
    pages.push({ t: 'stats' });
    // colophon
    pad(pages);
    pages.push({ t: 'colophon' });
    pages.push({ t: 'back' });
    return pages;
  }

  function daysBetween(a, b) {
    if (!a || !b) return 0;
    return Math.max(1, Math.round((new Date(b) - new Date(a)) / 864e5) + 1);
  }

  function renderPage(page, trip, num) {
    const box = el('div', 'pgc');
    const folio = num != null ? `<div class="folio">${num}</div>` : '';
    switch (page.t) {
      case 'board':
        box.innerHTML = `<div class="pg-board">
          <svg class="bd-mark" viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" stroke-width="3"/><path d="M32 12v6M32 46v6M12 32h6M46 32h6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M40 24 36 36 24 40l4-12z" fill="#C9BFA9"/></svg>
          <div class="bd-name">WanderMemo</div>
          <div class="bd-quote">\u201cWe travel not to escape life, but so life does not escape us.\u201d</div>
        </div>`;
        break;
      case 'back':
        box.innerHTML = `<div class="pg-board"><svg class="bd-mark" viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" stroke-width="3"/><path d="M40 24 36 36 24 40l4-12z" fill="#C9BFA9"/></svg><div class="bd-name">WanderMemo</div></div>`;
        break;
      case 'cover': {
        const cov = trip.photos.find(p => p.id === trip.cover) || trip.photos[0];
        const bg = cov ? photoSrc(cov) : '';
        box.innerHTML = `<div class="pg-cover" style="${bg ? `background-image:url('${bg}')` : 'background:linear-gradient(150deg,var(--accent),var(--beige))'}">
          <div class="shade"></div><div class="cv-ribbon"></div>
          <div class="cv-flag">${esc(trip.flag || '')} ${esc(trip.country || '')}</div>
          <h2>${esc(trip.name)}</h2>
          <div class="cv-dates">${fmtRange(trip.start, trip.end, DB.state.settings.dateFormat)}</div>
        </div>`;
        break;
      }
      case 'title':
        box.innerHTML = `<div class="pg-title">
          <div class="pt-kicker">A Photo Book By ${esc(DB.state.settings.displayName)}</div>
          <h2>${esc(trip.name)}</h2>
          <div class="pt-rule"></div>
          <div class="pt-desc">${esc(trip.description || 'A journey worth remembering.')}</div>
          <div class="pt-dates">${fmtRange(trip.start, trip.end, DB.state.settings.dateFormat)}</div>
        </div>${folio}`;
        break;
      case 'intro':
        box.innerHTML = `<div class="pg-intro">
          <div class="pi-t">Before You Begin</div>
          <div class="pi-b">${esc(trip.description || 'Every trip is a story \u2014 this is the one we told with our feet, our cameras and our hearts.')}</div>
          <div class="pi-sig">\u2014 ${esc(DB.state.settings.displayName)}</div>
        </div>${folio}`;
        break;
      case 'photos': {
        const cls = page.list.length === 1 ? 'one' : page.list.length === 3 ? 'three' : '';
        const cards = page.list.map((p, i) => `
          <figure class="polaroid" data-pid="${p.id}" style="--rot:${ROTS[i % 4]}deg;--t1:${TAPES[i % 3][0]};--t2:${TAPES[(i + 1) % 3][0]}">
            ${i % 2 === 0 ? '<div class="ptape"></div>' : ''}
            <img src="${photoSrc(p)}" alt="${esc(p.caption || p.name)}">
            ${p.fav ? `<span class="pfav">${I.heartFill}</span>` : ''}
            <div class="cap">${esc(p.caption || p.loc || p.name)}</div>
          </figure>`).join('');
        box.innerHTML = `<div class="pg-photos ${cls}">${cards}</div>${folio}`;
        break;
      }
      case 'nophotos':
        box.innerHTML = `<div class="pg-title"><div class="pt-kicker">Photos</div><h2>Waiting for pictures</h2><div class="pt-rule"></div><div class="pt-desc">Open the <b>Photos</b> tab to add your first snapshots \u2014 they will appear here, printed as polaroids.</div></div>${folio}`;
        break;
      case 'scrap':
        box.innerHTML = `<div class="pg-scrap"><div class="sb-render"></div></div>${folio}`;
        Scrap.renderInto(box.querySelector('.sb-render'), page.page, trip);
        break;
      case 'journal': {
        const e = page.entry;
        const style = DB.state.settings.dateFormat;
        box.innerHTML = `<div class="pg-journal">
          <div class="jr-datehead"><b>${fmtDate(e.date, style)}</b>${e.mood ? `<span class="mood">${esc(e.mood)}</span>` : ''}</div>
          <div class="jr-body">${e.html || ''}</div>
        </div>${folio}`;
        box.querySelector('.jr-body p')?.classList.add('jr-drop');
        break;
      }
      case 'nojournal':
        box.innerHTML = `<div class="pg-title"><div class="pt-kicker">Travel Journal</div><h2>Blank pages, for now</h2><div class="pt-rule"></div><div class="pt-desc">Open the <b>Journal</b> tab and write down what you never want to forget \u2014 smells, sounds, tiny perfect moments.</div></div>${folio}`;
        break;
      case 'map': {
        box.innerHTML = `<div class="pg-map"><div class="pm-t">The Route</div><div class="pm-svg">${WorldMap.buildSVG({ trip })}</div></div>${folio}`;
        break;
      }
      case 'stats': {
        const s = {
          photos: trip.photos.length,
          days: daysBetween(trip.start, trip.end),
          dests: trip.dests.length,
          entries: trip.journal.length,
        };
        box.innerHTML = `<div class="pg-stats">
          <div class="row"><div class="num">${s.photos}</div><div class="lab">Photos taken</div></div>
          <div class="row"><div class="num">${s.days || '—'}</div><div class="lab">Days on the road</div></div>
          <div class="row"><div class="num">${s.dests}</div><div class="lab">Destinations</div></div>
          <div class="row"><div class="num">${s.entries}</div><div class="lab">Journal entries</div></div>
        </div>${folio}`;
        break;
      }
      case 'colophon':
        box.innerHTML = `<div class="pg-colophon">
          <div class="small">End of this journey</div>
          <div class="big">See you on the next one.</div>
          <div class="rule"></div>
          <div class="small">${esc(trip.name)}<br>${fmtRange(trip.start, trip.end, DB.state.settings.dateFormat)}<br>Bound with WanderMemo</div>
        </div>${folio}`;
        break;
      default:
        box.innerHTML = `<div class="pg-blank"></div>${folio}`;
    }
    return box;
  }

  /* ---------------- flipbook engine ---------------- */
  function init(trip, mount, opts = {}) {
    const pages = composePages(trip);
    const mq = matchMedia('(max-width:820px)');
    let single = mq.matches; // single: page index; spread: spread index
    let cp = single ? 1 : 0;
    let busy = false;

    const wrap = el('div', 'book-wrap');
    wrap.innerHTML = `
      <div class="stage">
        <div class="book" tabindex="0">
          <div class="book-edge left"></div><div class="book-edge right"></div>
          <div class="page static left"></div><div class="page static right"></div>
          <div class="leaf leafL"><div class="face front"></div><div class="face back"></div></div>
          <div class="leaf leafR"><div class="face front"></div><div class="face back"></div></div>
          <div class="flipzone left"></div><div class="flipzone right"></div>
        </div>
      </div>
      <div class="fb-ctl">
        <button class="btn sm" data-prev>${I.chevL} Previous</button>
        <div class="fb-progress"><i style="width:0%"></i></div>
        <span class="fb-count"></span>
        <button class="btn sm" data-next>Next ${I.chevR}</button>
      </div>
      <div class="fb-hint">Click the page edges, use arrow keys, or swipe to turn pages</div>`;
    mount.appendChild(wrap);

    const book = wrap.querySelector('.book');
    const stage = wrap.querySelector('.stage');
    const statL = wrap.querySelector('.page.static.left');
    const statR = wrap.querySelector('.page.static.right');
    const leafL = wrap.querySelector('.leafL');
    const leafR = wrap.querySelector('.leafR');
    const prog = wrap.querySelector('.fb-progress i');
    const count = wrap.querySelector('.fb-count');
    const prevBtn = wrap.querySelector('[data-prev]');
    const nextBtn = wrap.querySelector('[data-next]');
    const N = pages.length;

    /* Size the book to the space that is actually free below the trip header,
       so the book AND its controls fit above the fold on laptops too.
       Falls back to a decent minimum and lets sticky controls cover the rest. */
    function fit() {
      if (mq.matches) { book.style.width = ''; return; } // mobile: CSS portrait sizing
      const ctlH = 86; // controls + hint + gaps
      const absTop = book.getBoundingClientRect().top - document.body.getBoundingClientRect().top;
      const availH = Math.max(200, window.innerHeight - absTop - ctlH);
      const availW = Math.min(870, stage.clientWidth * 0.96);
      let w = Math.min(availW, availH * (585 / 402));
      w = Math.max(420, Math.min(870, w));
      book.style.width = w + 'px';
    }
    const onResize = () => fit();
    window.addEventListener('resize', onResize);

    const paperFolio = i => ['board', 'back', 'cover', 'blank'].includes(pages[i].t) ? null : i;
    const lastIndex = () => (single ? N - 1 : Math.ceil(N / 2) - 1);
    const atStart = () => cp <= 0;
    const atEnd = () => cp >= lastIndex();
    function syncControls() {
      prevBtn.disabled = atStart();
      nextBtn.disabled = atEnd();
      prevBtn.setAttribute('aria-disabled', String(atStart()));
      nextBtn.setAttribute('aria-disabled', String(atEnd()));
    }

    function paint() {
      if (single) {
        statR.innerHTML = ''; statR.appendChild(renderPage(pages[cp], trip, paperFolio(cp)));
        statL.innerHTML = '';
        prog.style.width = ((cp) / Math.max(1, N - 1) * 100) + '%';
        count.textContent = `${cp + 1} / ${N}`;
      } else {
        const L = pages[2 * cp], R = pages[2 * cp + 1] || { t: 'blank' };
        statL.innerHTML = ''; statL.appendChild(renderPage(L, trip, paperFolio(2 * cp)));
        statR.innerHTML = ''; statR.appendChild(renderPage(R, trip, paperFolio(2 * cp + 1)));
        const spreads = Math.ceil(N / 2);
        prog.style.width = (cp / Math.max(1, spreads - 1) * 100) + '%';
        count.textContent = `Spread ${cp + 1} / ${spreads}`;
      }
      wirePhotos();
      syncControls();
    }
    function wirePhotos() {
      wrap.querySelectorAll('.polaroid[data-pid]').forEach(pol => {
        if (pol._wmBound) return;
        pol._wmBound = true;
        pol.addEventListener('click', e => {
          e.stopPropagation();
          opts.onPhoto && opts.onPhoto(pol.getAttribute('data-pid'));
        });
      });
    }

    function setLeaf(leaf, front, back) {
      leaf.querySelector('.face.front').innerHTML = '';
      leaf.querySelector('.face.front').appendChild(front);
      leaf.querySelector('.face.back').innerHTML = '';
      leaf.querySelector('.face.back').appendChild(back);
    }
    /* Position the leaf at its start angle instantly (no transition), while still hidden. */
    function arm(leaf, deg) {
      leaf.classList.add('nt');
      leaf.style.transform = `rotateY(${deg}deg)`;
      leaf.getBoundingClientRect(); // reflow
    }
    /*
      The leaf is now visible (.go). Flush once so the browser registers the
      start angle on a VISIBLE element, then re-enable transitions and set the
      target angle in the same recalc — without this flush the display:none→block
      change swallows the transition and the page teleports instead of flipping.
    */
    function launch(leaf, deg) {
      leaf.getBoundingClientRect();
      leaf.classList.remove('nt');
      leaf.style.transform = `rotateY(${deg}deg)`;
    }
    function resetLeaf(leaf) {
      leaf.classList.remove('go', 'flipping', 'nt');
      leaf.style.transform = '';
      leaf.style.opacity = '';
    }
    function finish(leaf) {
      leaf.classList.remove('go', 'flipping');
      leaf.style.transform = '';
      leaf.style.opacity = '';
    }

    function next() {
      if (busy) return;
      const last = lastIndex();
      if (cp >= last) return;
      busy = true;
      syncControls();
      if (single) {
        // Single-page flip: place the next page underneath, then flip the
        // current page away around the left edge (0 -> -180). The back of the
        // leaf is plain paper — once the leaf swings past 90deg it moves
        // off-screen to the left and the next page is naturally revealed.
        const nx = Math.min(cp + 1, N - 1);
        statR.innerHTML = ''; statR.appendChild(renderPage(pages[nx], trip, paperFolio(nx)));
        setLeaf(leafR, renderPage(pages[cp], trip, paperFolio(cp)), el('div', 'pg-blank'));
        wirePhotos();
        arm(leafR, 0);
        leafR.classList.add('go', 'flipping');
        launch(leafR, -180);
        afterFlip(leafR, () => { cp = nx; });
      } else {
        const curR = pages[2 * cp + 1] || { t: 'blank' };
        const nxtL = pages[2 * cp + 2] || { t: 'blank' };
        setLeaf(leafR, renderPage(curR, trip, paperFolio(2 * cp + 1)), renderPage(nxtL, trip, paperFolio(2 * cp + 2)));
        wirePhotos();
        arm(leafR, 0);
        leafR.classList.add('go', 'flipping');
        launch(leafR, -180);
        setTimeout(() => {
          if (!leafR.classList.contains('go')) return;
          const nR = pages[2 * cp + 3] || { t: 'blank' };
          statR.innerHTML = ''; statR.appendChild(renderPage(nR, trip, paperFolio(2 * cp + 3)));
          wirePhotos();
        }, 430);
        afterFlip(leafR, () => { cp++; });
      }
    }
    function prev() {
      if (busy || cp <= 0) return;
      busy = true;
      syncControls();
      if (single) {
        // Single-page flip back: keep the current page underneath, swing the
        // previous page in from off-screen left (-180 -> 0). The back of the
        // leaf shows the current page so the first half stays seamless; the
        // front reveals the previous page as it crosses 90deg.
        const pv = pages[cp - 1];
        setLeaf(leafR, renderPage(pv, trip, paperFolio(cp - 1)), renderPage(pages[cp], trip, paperFolio(cp)));
        wirePhotos();
        arm(leafR, -180);
        leafR.classList.add('go', 'flipping');
        launch(leafR, 0);
        afterFlip(leafR, () => { cp--; });
      } else {
        // spread mode: the current LEFT page swings around the spine to the
        // right, revealing the previous spread underneath.
        const curL = pages[2 * cp];
        const prvR = pages[2 * cp - 1];
        setLeaf(leafL, renderPage(curL, trip, paperFolio(2 * cp)), renderPage(prvR, trip, paperFolio(2 * cp - 1)));
        wirePhotos();
        arm(leafL, 0);
        leafL.classList.add('go', 'flipping');
        launch(leafL, 180);
        setTimeout(() => {
          if (!leafL.classList.contains('go')) return;
          const pL = pages[2 * cp - 2];
          statL.innerHTML = ''; statL.appendChild(renderPage(pL, trip, paperFolio(2 * cp - 2)));
          wirePhotos();
        }, 430);
        afterFlip(leafL, () => { cp--; });
      }
    }
    function afterFlip(leaf, apply) {
      let done = false;
      const end = e => {
        if (done) return;
        // ignore bubbled events (e.g. the .4s ::after shading on the faces) and
        // only finish on the leaf's own transform transition — otherwise the flip
        // is cut short mid-air.
        if (e && (e.target !== leaf || e.propertyName !== 'transform')) return;
        done = true;
        leaf.removeEventListener('transitionend', end);
        apply();
        paint();
        finish(leaf);
        busy = false;
        syncControls();
      };
      leaf.addEventListener('transitionend', end);
      setTimeout(() => end(), 950);
    }

    prevBtn.addEventListener('click', prev);
    nextBtn.addEventListener('click', next);

    // Click the page edges to turn — but don't steal clicks from polaroids.
    const edgeTurn = (zone, dir) => {
      zone.addEventListener('click', e => {
        const z = e.currentTarget;
        z.style.pointerEvents = 'none';
        const under = document.elementFromPoint(e.clientX, e.clientY);
        z.style.pointerEvents = '';
        const pol = under && under.closest && under.closest('.polaroid[data-pid]');
        if (pol) { e.preventDefault(); e.stopPropagation(); pol.click(); return; }
        dir === 'next' ? next() : prev();
      });
    };
    edgeTurn(wrap.querySelector('.flipzone.right'), 'next');
    edgeTurn(wrap.querySelector('.flipzone.left'), 'prev');

    // Touch/pointer swipe (mobile): horizontal swipe turns the page.
    let swipe = null;
    const onPtrDown = e => {
      if (e.pointerType === 'mouse') return;
      if (e.target.closest('button, a, .polaroid, .menu')) return;
      swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const onPtrUp = e => {
      if (!swipe || (swipe.id !== undefined && e.pointerId !== swipe.id)) return;
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      swipe = null;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) next(); else prev();
      }
    };
    const onPtrCancel = () => { swipe = null; };
    book.addEventListener('pointerdown', onPtrDown);
    book.addEventListener('pointerup', onPtrUp);
    book.addEventListener('pointercancel', onPtrCancel);

    const onKey = e => {
      if (e.target instanceof Element && e.target.closest('input,textarea,[contenteditable]')) return;
      if (document.querySelector('.modal-bk') || document.querySelector('.lb')) return; // typing / browsing photos elsewhere
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    document.addEventListener('keydown', onKey);
    const onMq = () => {
      // crossing the single/spread breakpoint: re-layout in place, no reload
      single = mq.matches;
      resetLeaf(leafL); resetLeaf(leafR);
      busy = false;
      cp = single ? Math.min(2 * cp, N - 1) : Math.floor(cp / 2);
      fit();
      paint();
    };
    mq.addEventListener?.('change', onMq);
    fit();
    paint();

    return {
      destroy() {
        document.removeEventListener('keydown', onKey);
        mq.removeEventListener?.('change', onMq);
        window.removeEventListener('resize', onResize);
        book.removeEventListener('pointerdown', onPtrDown);
        book.removeEventListener('pointerup', onPtrUp);
        book.removeEventListener('pointercancel', onPtrCancel);
      },
      next, prev,
    };
  }

  return { init, composePages };
})();
