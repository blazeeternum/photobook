/* WanderMemo — util.js: helpers, icons, modal, toast */
'use strict';
window.U = (() => {

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };
  const uid = (p = 'x') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---- dates ---- */
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const MON3 = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function fmtDate(iso, style) {
    if (!iso) return '';
    const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));
    if (isNaN(d)) return iso;
    const M3 = MON3[d.getMonth()], M = MONTHS[d.getMonth()];
    switch (style) {
      case 'dmy': return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
      case 'ymd': return iso.slice(0, 10);
      default: return `${M3} ${d.getDate()}, ${d.getFullYear()}`;
    }
  }
  function fmtRange(a, b, style) {
    if (!a && !b) return 'Dates not set';
    const s = style;
    if (a && b) {
      const da = new Date(a + 'T12:00:00'), db = new Date(b + 'T12:00:00');
      if (!isNaN(da) && !isNaN(db)) {
        if (da.getFullYear() === db.getFullYear()) {
          const left = s === 'dmy' ? `${String(da.getDate()).padStart(2,'0')}/${String(da.getMonth()+1).padStart(2,'0')}`
            : s === 'ymd' ? `${da.getFullYear()}-${String(da.getMonth()+1).padStart(2,'0')}-${String(da.getDate()).padStart(2,'0')}`
            : `${MON3[da.getMonth()]} ${da.getDate()}`;
          const right = s === 'dmy' ? `${String(db.getDate()).padStart(2,'0')}/${String(db.getMonth()+1).padStart(2,'0')}/${db.getFullYear()}` : (s === 'ymd' ? `${db.getFullYear()}-${String(db.getMonth()+1).padStart(2,'0')}-${String(db.getDate()).padStart(2,'0')}` : `${MON3[db.getMonth()]} ${db.getDate()}, ${db.getFullYear()}`);
          return `${left} – ${right}`;
        }
        return `${fmtDate(a, s)} – ${fmtDate(b, s)}`;
      }
    }
    return fmtDate(a || b, s) || 'Dates not set';
  }
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const monthDay = iso => iso ? iso.slice(5, 10) : '';

  /* ---- icons (inline SVG) ---- */
  const P = (d, extra) => `<svg class="ic" viewBox="0 0 24 24" ${extra || ''}>${d}</svg>`;
  const I = {
    compass: P('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5 13 13l-4.5 2.5L11 11z" fill="currentColor" stroke="none"/>'),
    plus: P('<path d="M12 5v14M5 12h14"/>'),
    search: P('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/>'),
    book: P('<path d="M12 5.5C10.5 4 8 3.5 5 3.8v14.5c3-.3 5.5.2 7 1.7 1.5-1.5 4-2 7-1.7V3.8c-3-.3-5.5.2-7 1.7z"/><path d="M12 5.5V20"/>'),
    map: P('<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4z"/><path d="M9 4v13M15 6.5v13"/>'),
    layers: P('<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/>'),
    heart: P('<path d="M12 20s-7.5-4.7-9.3-9C1.3 7.6 3.6 4.5 7 4.5c2 0 3.8 1.2 5 3 1.2-1.8 3-3 5-3 3.4 0 5.7 3.1 4.3 6.5-1.8 4.3-9.3 9-9.3 9z"/>'),
    heartFill: P('<path d="M12 20s-7.5-4.7-9.3-9C1.3 7.6 3.6 4.5 7 4.5c2 0 3.8 1.2 5 3 1.2-1.8 3-3 5-3 3.4 0 5.7 3.1 4.3 6.5-1.8 4.3-9.3 9-9.3 9z" fill="currentColor" stroke="none"/>'),
    star: P('<path d="m12 3.5 2.6 5.6 6 .6-4.5 4 1.3 5.9-5.4-3.1-5.4 3.1L8 13.7l-4.5-4 6-.6L12 3.5z"/>'),
    starFill: P('<path d="m12 3.5 2.6 5.6 6 .6-4.5 4 1.3 5.9-5.4-3.1-5.4 3.1L8 13.7l-4.5-4 6-.6L12 3.5z" fill="currentColor" stroke="none"/>'),
    edit: P('<path d="M4 20h4L20 8l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>'),
    trash: P('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>'),
    download: P('<path d="M12 4v10m0 0 4-4m-4 4-4-4"/><path d="M4 17v3h16v-3"/>'),
    upload: P('<path d="M12 14V4m0 0 4 4m-4-4-4 4"/><path d="M4 17v3h16v-3"/>'),
    x: P('<path d="M6 6l12 12M18 6 6 18"/>'),
    chevL: P('<path d="m14.5 5-7 7 7 7"/>'),
    chevR: P('<path d="m9.5 5 7 7-7 7"/>'),
    sun: P('<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'),
    moon: P('<path d="M20 13.5A8 8 0 0 1 10.5 4 8 8 0 1 0 20 13.5z"/>'),
    gear: P('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5 5l2.1 2.1M16.9 16.9 19 19M19 5l-2.1 2.1M7.1 16.9 5 19"/>'),
    dots: P('<circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/>'),
    calendar: P('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>'),
    pin: P('<path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.6"/>'),
    camera: P('<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8 7l1.5-3h5L16 7"/><circle cx="12" cy="13" r="3.8"/>'),
    sparkles: P('<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z"/><path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/>'),
    arrowUp: P('<path d="M12 19V5m0 0-5 5m5-5 5 5"/>'),
    arrowDn: P('<path d="M12 5v14m0 0 5-5m-5 5-5-5"/>'),
    copy: P('<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 5.5h-9a2 2 0 0 0-2 2v9"/>'),
    check: P('<path d="m5 13 4.5 4.5L19 7"/>'),
    flag: P('<path d="M5 3v18M5 4.5c4-2 7 2 11 0v8c-4 2-7-2-11 0"/>'),
    image: P('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m5.5 17 4.5-4.5 3 3 2.5-2.5 3.5 3.5"/>'),
    text: P('<path d="M5 6V4.5h14V6M12 4.5V19M9 19h6"/>'),
    grid: P('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    menu: P('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    clock: P('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2.5"/>'),
    export: P('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>'),
    scissors: P('<circle cx="6" cy="6.5" r="2.5"/><circle cx="6" cy="17.5" r="2.5"/><path d="M8.2 7.7 20 19M8.2 16.3 20 5"/>'),
    quote: P('<path d="M7.5 6.5C5.5 8 4.5 10 4.5 12.5c0 2.6 1.6 4.5 3.9 4.5 2 0 3.4-1.4 3.4-3.3 0-1.8-1.3-3.1-3.1-3.1-.4 0-.8.1-1 .2.3-1.5 1.3-2.8 2.6-3.7L7.5 6.5zM16.5 6.5c-2 1.5-3 3.5-3 6 0 2.6 1.6 4.5 3.9 4.5 2 0 3.4-1.4 3.4-3.3 0-1.8-1.3-3.1-3.1-3.1-.4 0-.8.1-1 .2.3-1.5 1.3-2.8 2.6-3.7l-2.8-3.6z"/>'),
  };

  /* ---- toast ---- */
  function toast(msg, type) {
    const root = $('#toast-root');
    const t = el('div', 'toast' + (type === 'err' ? ' err' : ''), `${I[type === 'err' ? 'x' : 'check']}<span>${esc(msg)}</span>`);
    root.appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 400); }, 2600);
  }

  /* ---- modal ---- */
  function modal({ title, body, foot, wide, onClose }) {
    const bk = el('div', 'modal-bk');
    const m = el('div', 'modal' + (wide ? ' wide' : ''));
    m.innerHTML = `<div class="m-head"><h3>${title || ''}</h3><button class="ibtn s" data-x aria-label="Close">${I.x}</button></div>
      <div class="m-body"></div>${foot ? '<div class="m-foot"></div>' : ''}`;
    if (typeof body === 'string') m.querySelector('.m-body').innerHTML = body;
    else if (body) m.querySelector('.m-body').appendChild(body);
    if (foot) { const f = m.querySelector('.m-foot'); (typeof foot === 'string' ? f.innerHTML = foot : f.appendChild(foot)); }
    bk.appendChild(m);
    document.body.appendChild(bk);
    const close = () => { bk.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bk.addEventListener('mousedown', e => { if (e.target === bk) close(); });
    m.querySelector('[data-x]').addEventListener('click', close);
    return { root: m, close, body: m.querySelector('.m-body') };
  }

  function confirmDialog({ title = 'Are you sure?', text = '', okLabel = 'Confirm', danger }) {
    return new Promise(res => {
      const m = modal({
        title: esc(title),
        body: `<p style="font-size:15px;color:var(--ink2);line-height:1.8">${text}</p>`,
        foot: `<button class="btn ghost" data-no>Cancel</button>
               <button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(okLabel)}</button>`,
        onClose: () => res(false),
      });
      m.body.parentElement.querySelector('[data-ok]').addEventListener('click', () => { res(true); m.close(); });
      m.body.parentElement.querySelector('[data-no]').addEventListener('click', () => m.close());
    });
  }

  /* ---- rich-text sanitizer ---- */
  const ALLOWED = { B:1, I:1, U:1, EM:1, STRONG:1, H2:1, H3:1, P:1, BR:1, BLOCKQUOTE:1, UL:1, OL:1, LI:1, A:1, SPAN:1 };
  function sanitizeRich(root) {
    // Sanitize on a clone so the live editor DOM/caret is never disturbed.
    const box = document.createElement('div');
    box.innerHTML = typeof root === 'string' ? root : (root ? root.innerHTML : '');
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_ELEMENT);
    const kill = [];
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (!ALLOWED[n.tagName]) { kill.push(n); continue; }
      if (n.tagName === 'A') {
        const href = (n.getAttribute('href') || '').trim();
        if (!/^(https?:|mailto:)/i.test(href)) { kill.push(n); continue; }
        [...n.attributes].forEach(a => { if (a.name !== 'href') n.removeAttribute(a.name); });
        n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener');
      } else if (n.tagName === 'SPAN') {
        [...n.attributes].forEach(a => n.removeAttribute(a.name));
      } else {
        [...n.attributes].forEach(a => n.removeAttribute(a.name));
      }
    }
    kill.forEach(n => { const frag = document.createDocumentFragment(); while (n.firstChild) frag.appendChild(n.firstChild); n.replaceWith(frag); });
    return box.innerHTML;
  }

  /* ---- image helpers ---- */
  function loadImg(src) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('Image failed to load'));
      im.src = src;
    });
  }
  function blobToDataURL(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  }
  async function fileToBlobThumb(file, maxDim = 1600, thumbDim = 400) {
    const url = URL.createObjectURL(file);
    try {
      const im = await loadImg(url);
      const draw = dim => {
        const c = document.createElement('canvas');
        const s = Math.min(1, dim / Math.max(im.naturalWidth, im.naturalHeight));
        c.width = Math.max(1, Math.round(im.naturalWidth * s));
        c.height = Math.max(1, Math.round(im.naturalHeight * s));
        const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(im, 0, 0, c.width, c.height);
        return c;
      };
      const blob = await new Promise(r => draw(maxDim).toBlob(r, 'image/jpeg', 0.88));
      const thumb = draw(thumbDim).toDataURL('image/jpeg', 0.74);
      return { blob, thumb, w: im.naturalWidth, h: im.naturalHeight };
    } finally { URL.revokeObjectURL(url); }
  }
  function saveBlob(blob, name) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 3000);
  }

  /* ---- misc ---- */
  function photoURL(meta, opts) {
    const t = DB.thumb ? DB.thumb(meta.id) : null;
    if (t) return t;
    if (meta.src) return meta.src;
    return ''; // caller should fetch blob asynchronously
  }
  function reveal(scope) {
    const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: .06 });
    $$('.rv', scope || document).forEach(n => io.observe(n));
  }

  return { $, $$, el, uid, esc, debounce, clamp, fmtDate, fmtRange, todayISO, monthDay, I, toast, modal, confirmDialog, sanitizeRich, loadImg, blobToDataURL, fileToBlobThumb, saveBlob, photoURL, reveal, MON3, MONTHS };
})();
