/* WanderMemo — scrapbook.js: free-form scrapbook editor */
'use strict';
window.Scrap = (() => {
  const { el, esc, uid, debounce, toast, modal, I } = U;
  const CNV = 560;            // design width of editor page (px) for unit math
  const px2cqw = px => (px / CNV * 100).toFixed(3) + 'cqw';

  const STICKERS = ['✈️','🚄','🚕','🚲','🧭','🗺️','📍','🏔️','🌋','🏖️','🏝️','⛰️','🌸','🌻','🌺','🍀','🌙','⭐','✨','☀️','🎡','🎠','🎒','📸','📮','🏮','🍜','🍣','🌮','☕','🍹','🍉','🐘','🐒','🐬','❤️','💙','🕊️','🎪','🕯️'];
  const TAPES = ['tp-sakura', 'tp-mint', 'tp-sun', 'tp-sky', 'tp-kraft', 'tp-grid'];
  const BGS = ['bg-cream', 'bg-white', 'bg-kraft', 'bg-sage', 'bg-blush', 'bg-sky', 'bg-dots', 'bg-grid', 'bg-lined'];
  const COLORS = ['#4a4034', '#B0513B', '#B0567A', '#7E8F76', '#54687B', '#C9A227', '#8a5a2b'];
  const PAGE_R = 3 / 4; // w:h

  const photoSrc = pid => {
    const t = DB.thumb(pid);
    if (t) return t;
    for (const trip of DB.state.trips) { const p = trip.photos.find(x => x.id === pid); if (p && p.src) return p.src; }
    return '';
  };

  /* ---------- item renderer ---------- */
  function renderItem(item, trip, opts = {}) {
    const n = el('div', 'sb-item ' + item.type + (item.typ ? ' typ-' + item.typ : '') + (item.box ? ' sh-box' : ''));
    n.dataset.id = item.id;
    n.style.left = item.x + '%';
    n.style.top = item.y + '%';
    n.style.setProperty('--rot', (item.rot || 0) + 'deg');
    if (item.type === 'photo') {
      n.style.width = item.w + '%';
      const src = photoSrc(item.pid);
      n.innerHTML = `<div class="content">${src ? `<img src="${src}" alt="">` : '<div style="width:100%;aspect-ratio:4/3;background:#E8DFD2"></div>'}
        ${item.frame === 'polaroid' && item.cap ? `<div class="cap">${esc(item.cap)}</div>` : ''}</div>`;
    } else if (item.type === 'text') {
      n.style.width = item.w + '%';
      n.style.setProperty('--tc', item.tc || '#4a4034');
      n.innerHTML = `<div class="content"></div>`;
      const c = n.querySelector('.content');
      c.textContent = item.text || '';
      c.style.fontSize = ((item.fs || 22) / CNV * 100).toFixed(3) + 'cqw';
    } else if (item.type === 'sticker') {
      n.style.fontSize = item.w + 'cqw';
      n.classList.add('sticker');
      n.innerHTML = `<div class="content">${esc(item.char || '')}</div>`;
    } else if (item.type === 'tape') {
      n.style.width = item.w + '%';
      n.style.height = px2cqw(26);
      n.innerHTML = `<div class="content ${item.style || 'tp-sakura'}"></div>`;
    }
    if (opts.interactive) {
      n.insertAdjacentHTML('beforeend',
        `<div class="sb-h scale"></div><div class="sb-h rot"></div><button class="sb-del" title="Delete">${I.x}</button>`);
    }
    return n;
  }

  function renderInto(container, page, trip) {
    container.className = 'sb-page ' + (page.bg || 'bg-cream');
    container.innerHTML = '';
    page.items.forEach((item, idx) => {
      const n = renderItem(item, trip, {});
      n.style.zIndex = idx + 1;
      container.appendChild(n);
    });
  }

  function miniInto(container, page, trip) {
    const mini = el('div', 'mini');
    const pageEl = el('div');
    renderInto(pageEl, page, trip);
    mini.appendChild(pageEl);
    container.appendChild(mini);
  }

  /* ---------- self-contained page HTML (for EPUB/PDF raster) ---------- */
  let FONT_B64 = null, FONT_TRIED = false;
  async function ensureFontB64() {
    if (FONT_TRIED) return FONT_B64;
    FONT_TRIED = true;
    try {
      const res = await fetch('assets/fonts/Caveat-Regular.woff2');
      if (res.ok) {
        const buf = await res.arrayBuffer();
        const u = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, Math.min(i + 32768, u.length)));
        FONT_B64 = btoa(bin);
      }
    } catch (e) { FONT_B64 = null; }
    return FONT_B64;
  }
  const HAND_FAM = `Caveat,'Segoe Script','Bradley Hand','Brush Script MT',cursive`;

  function pageToHTML(page, trip, srcOf, W = 1000) {
    const scale = W / CNV;
    const bgCSS = {
      'bg-cream': 'background:#FBF4E4', 'bg-white': 'background:#FFFDF8', 'bg-kraft': 'background:#E7D9BE',
      'bg-sage': 'background:#E6EBDF', 'bg-blush': 'background:#F6E4DD', 'bg-sky': 'background:#E3EBEE',
      'bg-dots': 'background:#FBF4E4;background-image:radial-gradient(#D8CBB4 1px,transparent 1.2px);background-size:3.9% 5.5%',
      'bg-grid': 'background:#FFFDF8;background-image:linear-gradient(#EADFCB 1px,transparent 1px),linear-gradient(90deg,#EADFCB 1px,transparent 1px);background-size:4.6% 6.6%',
      'bg-lined': 'background:#FFFDF8;background-image:linear-gradient(#E8DCC3 1px,transparent 1px);background-size:100% 7.5%',
    };
    const H = Math.round(W * PAGE_R);
    const parts = [];
    parts.push(`<div style="position:absolute;inset:0;overflow:hidden;${bgCSS[page.bg] || bgCSS['bg-cream']}">`);
    page.items.forEach(it => {
      const base = `position:absolute;left:${it.x}%;top:${it.y}%;transform:translate(-50%,-50%) rotate(${it.rot || 0}deg);z-index:${(it.z || 1)}`;
      if (it.type === 'photo') {
        const src = srcOf(it.pid);
        const pad = 8 * scale, capH = it.frame === 'polaroid' && it.cap ? 26 * scale : pad;
        parts.push(`<div style="${base};width:${it.w}%;background:#fff;padding:${pad}px ${pad}px ${capH}px;box-shadow:0 ${5 * scale}px ${16 * scale}px rgba(60,51,44,.26)">
          ${src ? `<img src="${src}" style="width:100%;height:auto;display:block"/>` : ''}
          ${it.frame === 'polaroid' && it.cap ? `<div style="font-family:${HAND_FAM};font-size:${18 * scale}px;color:#6d6154;text-align:center;padding-top:${4 * scale}px">${esc(it.cap)}</div>` : ''}
        </div>`);
      } else if (it.type === 'text') {
        const fam = it.typ === 'stamp' ? `-apple-system,'Segoe UI',Arial,sans-serif` : it.typ === 'type' ? `'Courier New',monospace` : HAND_FAM;
        const extra = it.typ === 'stamp' ? `letter-spacing:${4 * scale}px;text-transform:uppercase;font-weight:700;` : it.typ === 'type' ? `letter-spacing:1px;` : '';
        const border = it.box ? `border:2px solid ${it.tc || '#7E8F76'};border-radius:8px;padding:${8 * scale}px ${14 * scale}px;` : '';
        parts.push(`<div style="${base};width:${it.w}%;text-align:center">
          <div style="font-family:${fam};${extra}font-size:${(it.fs || 22) * scale}px;color:${it.tc || '#4a4034'};white-space:pre-wrap;line-height:1.35;${border}">${esc(it.text || '')}</div></div>`);
      } else if (it.type === 'sticker') {
        parts.push(`<div style="${base};font-size:${it.w * (W / 100)}px;line-height:1">${esc(it.char || '')}</div>`);
      } else if (it.type === 'tape') {
        const grads = {
          'tp-sakura': 'repeating-linear-gradient(45deg,#e8b4b8 0 9px,#f4d6d8 9px 18px)',
          'tp-mint': 'repeating-linear-gradient(-45deg,#b9d4c5 0 9px,#d8eae1 9px 18px)',
          'tp-sun': 'repeating-linear-gradient(90deg,#e9c46a 0 9px,#f1d98f 9px 18px)',
          'tp-sky': 'repeating-linear-gradient(45deg,#a8c5d6 0 9px,#cfe1eb 9px 18px)',
          'tp-kraft': 'repeating-linear-gradient(-45deg,#d8bfa0 0 9px,#e6d2ba 9px 18px)',
          'tp-grid': 'linear-gradient(#c9a3a0,#c9a3a0);background-image:repeating-linear-gradient(90deg,rgba(255,255,255,.5) 0 2px,transparent 2px 8px)',
        };
        parts.push(`<div style="${base};width:${it.w}%;height:${26 * scale}px;opacity:.92;border-radius:2px;box-shadow:0 1px 3px rgba(60,51,44,.22);background:${grads[it.style] || grads['tp-sakura']}"></div>`);
      }
    });
    parts.push('</div>');
    return parts.join('');
  }

  /* ---------- the studio ---------- */
  function studio(trip, mount) {
    let cur = trip.scrap.pages[0] || null;
    let sel = null;         // selected item object
    let selNode = null;

    const root = el('div', 'sb-studio');
    root.innerHTML = `
      <div class="sb-left">
        <div class="tray">
          <div class="tray-tabs"><button class="on" style="cursor:default">Pages</button></div>
          <div class="tray-pane on">
            <div class="pgn"></div>
            <div class="sb-addpg">${I.plus} Add page</div>
          </div>
        </div>
      </div>
      <div class="sb-canvas-wrap">
        <div class="sb-toolbar"></div>
        <div class="sb-pagebox"><div class="sb-canvas"></div></div>
        <div class="sb-props"></div>
        <div class="sb-tip">Drag to move · corner dot resizes · top dot rotates · double-click text to edit · changes save automatically</div>
      </div>
      <div class="sb-right">
        <div class="tray">
          <div class="tray-tabs">
            <button data-pane="photos" class="on">Photos</button>
            <button data-pane="stickers">Stickers</button>
            <button data-pane="text">Text</button>
            <button data-pane="tape">Tape</button>
          </div>
          <div class="tray-pane on" data-pane="photos"></div>
          <div class="tray-pane" data-pane="stickers"></div>
          <div class="tray-pane" data-pane="text"></div>
          <div class="tray-pane" data-pane="tape"></div>
        </div>
        <div class="tray">
          <div class="tray-tabs"><button class="on" style="cursor:default">Paper</button></div>
          <div class="tray-pane on"><div class="bg-grid"></div></div>
        </div>
      </div>`;
    mount.appendChild(root);

    const pgn = root.querySelector('.pgn');
    const canvas = root.querySelector('.sb-canvas');
    const props = root.querySelector('.sb-props');
    const toolbar = root.querySelector('.sb-toolbar');
    const tip = root.querySelector('.sb-tip');
    let savedHint = false;
    const touch = () => {
      trip.updatedAt = Date.now();
      DB.save();
      if (!savedHint) { savedHint = true; toast('Scrapbook saved automatically'); }
    };

    /* ----- pages nav ----- */
    function paintNav() {
      pgn.innerHTML = '';
      trip.scrap.pages.forEach((p, idx) => {
        const it = el('div', 'pgn-item' + (p === cur ? ' active' : ''));
        miniInto(it, p, trip);
        it.insertAdjacentHTML('beforeend', `<span class="pn">${idx + 1}</span><button class="del" title="Delete page">${I.x}</button>`);
        it.addEventListener('click', e => {
          if (e.target.closest('.del')) { delPage(p); return; }
          cur = p; paintAll();
        });
        pgn.appendChild(it);
      });
      root.querySelector('.sb-addpg').style.display = trip.scrap.pages.length >= 12 ? 'none' : '';
    }
    function addPage() {
      if (trip.scrap.pages.length >= 12) { toast('You can have up to 12 pages in a scrapbook', 'err'); return; }
      const p = { id: uid('sp_'), bg: 'bg-cream', items: [] };
      trip.scrap.pages.push(p);
      cur = p; touch(); paintAll();
    }
    function delPage(p) {
      if (trip.scrap.pages.length <= 1) { toast('A scrapbook needs at least one page', 'err'); return; }
      U.confirmDialog({ title: 'Delete this page?', text: 'Its items will be removed from the scrapbook. Your photos are safe in the album.', okLabel: 'Delete page', danger: true })
        .then(ok => { if (!ok) return; trip.scrap.pages = trip.scrap.pages.filter(x => x !== p); cur = trip.scrap.pages[0]; touch(); paintAll(); });
    }

    /* ----- canvas ----- */
    function paintCanvas() {
      canvas.innerHTML = '';
      if (!cur) {
        canvas.innerHTML = `<div class="sb-page bg-cream" style="display:flex;align-items:center;justify-content:center">
          <div style="text-align:center;color:var(--ink2);font-family:var(--font-ui);padding:20px">
            <div style="font-size:40px;margin-bottom:10px">✂️</div>
            <b>No pages yet</b><br><span style="font-size:12px">Create your first scrapbook page</span>
            <br><button class="btn primary sm" style="margin-top:14px" data-first>Create page</button></div></div>`;
        canvas.querySelector('[data-first]').addEventListener('click', addPage);
        return;
      }
      const page = el('div', 'sb-page ' + (cur.bg || 'bg-cream'));
      canvas.appendChild(page);
      cur.items.forEach((item, idx) => {
        const n = renderItem(item, trip, { interactive: true });
        n.style.zIndex = idx + 1;
        page.appendChild(n);
      });
      if (sel) {
        selNode = page.querySelector(`.sb-item[data-id="${sel.id}"]`);
        if (selNode) selNode.classList.add('sel');
        else sel = null;
      }
    }

    function paintProps() {
      if (!sel || !cur) { props.innerHTML = ''; return; }
      const btn = (label, fn, ic) => `<button class="ibtn s" data-a="${label}" title="${label}">${ic || I.edit}</button>`;
      let h = '';
      if (sel.type === 'photo') {
        h = `<span class="hint">Photo</span>
          <button class="ibtn s" data-a="frame" title="Polaroid frame on/off">${I.image}</button>
          <button class="ibtn s" data-a="cap" title="Edit caption">${I.text}</button>
          <button class="ibtn s" data-a="rotl" title="Rotate left">⟲</button><button class="ibtn s" data-a="rotr" title="Rotate right">⟳</button>`;
      } else if (sel.type === 'text') {
        h = `<span class="hint">Text</span>
          <button class="ibtn s" data-a="edit" title="Edit text">${I.edit}</button>
          <button class="ibtn s" data-a="fs-" title="Smaller">A⁻</button><button class="ibtn s" data-a="fs+" title="Bigger">A⁺</button>
          <div class="color-dots">${COLORS.map(c => `<button data-a="col" data-c="${c}" style="background:${c}" class="${sel.tc === c ? 'on' : ''}"></button>`).join('')}</div>`;
      } else if (sel.type === 'sticker') {
        h = `<span class="hint">Sticker</span>
          <button class="ibtn s" data-a="w-" title="Smaller">−</button><button class="ibtn s" data-a="w+" title="Bigger">+</button>
          <button class="ibtn s" data-a="rotl" title="Rotate left">⟲</button><button class="ibtn s" data-a="rotr" title="Rotate right">⟳</button>`;
      } else if (sel.type === 'tape') {
        h = `<span class="hint">Tape</span>
          <button class="ibtn s" data-a="w-" title="Shorter">−</button><button class="ibtn s" data-a="w+" title="Longer">+</button>
          <button class="ibtn s" data-a="rotl" title="Rotate left">⟲</button><button class="ibtn s" data-a="rotr" title="Rotate right">⟳</button>`;
      }
      h += `<button class="ibtn s" data-a="up" title="Bring forward">${I.arrowUp}</button>
        <button class="ibtn s" data-a="dup" title="Duplicate">${I.copy}</button>
        <button class="ibtn s" data-a="del" title="Delete">${I.trash}</button>`;
      props.innerHTML = h;
      props.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => action(b.getAttribute('data-a'), b)));
    }

    function action(a, b) {
      if (!sel) return;
      const i = cur.items.indexOf(sel);
      if (a === 'rotl') sel.rot = Math.round(((sel.rot || 0) - 15) * 10) / 10;
      if (a === 'rotr') sel.rot = Math.round(((sel.rot || 0) + 15) * 10) / 10;
      if (a === 'fs-') sel.fs = Math.max(10, (sel.fs || 22) - 3);
      if (a === 'fs+') sel.fs = Math.min(90, (sel.fs || 22) + 3);
      if (a === 'w-') sel.w = Math.max(4, sel.w - 3);
      if (a === 'w+') sel.w = Math.min(80, sel.w + 3);
      if (a === 'col') sel.tc = b.getAttribute('data-c');
      if (a === 'frame') sel.frame = sel.frame === 'polaroid' ? 'plain' : 'polaroid';
      if (a === 'cap') {
        const m = modal({ title: 'Photo caption', body: `<div class="field"><input id="capin" value="${esc(sel.cap || '')}" placeholder="Write a caption…"></div>`,
          foot: `<button class="btn ghost" data-no>Cancel</button><button class="btn primary" data-ok>Save</button>` });
        const save = () => { sel.cap = m.root.querySelector('#capin').value; touch(); paintCanvas(); paintProps(); m.close(); };
        m.root.querySelector('[data-ok]').addEventListener('click', save);
        m.root.querySelector('[data-no]').addEventListener('click', () => m.close());
        const inp = m.root.querySelector('#capin');
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
        setTimeout(() => { inp.focus(); inp.select(); }, 50);
        return;
      }
      if (a === 'edit') { editText(selNode, sel, true); return; }
      if (a === 'up') { if (i < cur.items.length - 1) { const x = cur.items.splice(i, 1)[0]; cur.items.splice(i + 1, 0, x); } }
      if (a === 'dup') {
        const c = JSON.parse(JSON.stringify(sel)); c.id = uid('si_');
        c.x = Math.min(92, c.x + 6); c.y = Math.min(92, c.y + 6);
        cur.items.push(c); sel = c;
      }
      if (a === 'del') { cur.items.splice(i, 1); sel = null; }
      touch(); paintCanvas(); paintProps();
    }

    /* toolbar (page ops) */
    function paintToolbar() {
      const i = trip.scrap.pages.indexOf(cur);
      const full = trip.scrap.pages.length >= 12;
      toolbar.innerHTML = !cur ? '' :
        `<button class="btn sm" data-tp="add" ${full ? 'disabled title="Maximum 12 pages"' : ''}>${I.plus} Page</button>
         <button class="btn sm ghost" data-tp="dup" ${full ? 'disabled title="Maximum 12 pages"' : ''}>${I.copy} Duplicate</button>
         <button class="btn sm ghost" data-tp="left" ${i <= 0 ? 'disabled' : ''}>${I.chevL}</button>
         <button class="btn sm ghost" data-tp="right" ${i >= trip.scrap.pages.length - 1 ? 'disabled' : ''}>${I.chevR}</button>
         <button class="btn sm ghost danger" data-tp="del">${I.trash} Delete page</button>`;
      toolbar.querySelectorAll('[data-tp]').forEach(b => b.addEventListener('click', () => {
        const a = b.getAttribute('data-tp');
        const idx = trip.scrap.pages.indexOf(cur);
        if (a === 'add') addPage();
        if (a === 'del') delPage(cur);
        if (a === 'dup') { const c = JSON.parse(JSON.stringify(cur)); c.id = uid('sp_'); c.items.forEach(x => x.id = uid('si_')); trip.scrap.pages.splice(idx + 1, 0, c); cur = c; touch(); paintAll(); }
        if (a === 'left' && idx > 0) { const [p] = trip.scrap.pages.splice(idx, 1); trip.scrap.pages.splice(idx - 1, 0, p); touch(); paintAll(); }
        if (a === 'right' && idx < trip.scrap.pages.length - 1) { const [p] = trip.scrap.pages.splice(idx, 1); trip.scrap.pages.splice(idx + 1, 0, p); touch(); paintAll(); }
      }));
    }

    /* ----- pointer interactions ----- */
    canvas.addEventListener('pointerdown', e => {
      if (!cur) return;
      const itemEl = e.target.closest('.sb-item');
      const handle = e.target.closest('.sb-h');
      const del = e.target.closest('.sb-del');
      if (del && itemEl) {
        sel = cur.items.find(x => x.id === itemEl.dataset.id);
        cur.items.splice(cur.items.indexOf(sel), 1); sel = null;
        touch(); paintCanvas(); paintProps(); return;
      }
      if (!itemEl) { if (sel) { sel = null; paintCanvas(); paintProps(); } return; }
      const item = cur.items.find(x => x.id === itemEl.dataset.id);
      if (!item) return;
      sel = item;
      itemEl.classList.add('sel');
      [...canvas.querySelectorAll('.sb-item.sel')].forEach(n => { if (n !== itemEl) n.classList.remove('sel'); });
      selNode = itemEl;
      paintProps();
      if (e.target.closest('.content[contenteditable]')) return; // typing
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX, sy = e.clientY;
      const start = { x: item.x, y: item.y, w: item.w, rot: item.rot || 0 };
      const cx = rect.left + item.x / 100 * rect.width;
      const cy = rect.top + item.y / 100 * rect.height;
      const dist0 = Math.hypot(sx - cx, sy - cy) || 1;
      const ang0 = Math.atan2(sy - cy, sx - cx);
      const mode = handle ? (handle.classList.contains('rot') ? 'rot' : 'scale') : 'move';
      itemEl.setPointerCapture(e.pointerId);
      const mv = ev => {
        const dx = (ev.clientX - sx) / rect.width * 100;
        const dy = (ev.clientY - sy) / rect.height * 100;
        if (mode === 'move') {
          item.x = Math.max(-8, Math.min(108, start.x + dx));
          item.y = Math.max(-8, Math.min(108, start.y + dy));
          itemEl.style.left = item.x + '%'; itemEl.style.top = item.y + '%';
        } else if (mode === 'scale') {
          const d = Math.hypot(ev.clientX - cx, ev.clientY - cy);
          item.w = Math.max(3, Math.min(95, start.w * (d / dist0)));
          if (item.type === 'text') itemEl.style.width = item.w + '%';
          else if (item.type === 'photo' || item.type === 'tape') itemEl.style.width = item.w + '%';
          else if (item.type === 'sticker') itemEl.style.fontSize = item.w + 'cqw';
        } else if (mode === 'rot') {
          const a = Math.atan2(ev.clientY - cy, ev.clientX - cx);
          item.rot = Math.round((start.rot + (a - ang0) * 180 / Math.PI) * 10) / 10;
          itemEl.style.setProperty('--rot', item.rot + 'deg');
        }
      };
      const up = () => {
        itemEl.removeEventListener('pointermove', mv);
        itemEl.removeEventListener('pointerup', up);
        itemEl.removeEventListener('pointercancel', up);
        touch();
        paintNav();
      };
      itemEl.addEventListener('pointermove', mv);
      itemEl.addEventListener('pointerup', up);
      itemEl.addEventListener('pointercancel', up);
    });

    canvas.addEventListener('dblclick', e => {
      const itemEl = e.target.closest('.sb-item.text');
      if (!itemEl) return;
      const item = cur.items.find(x => x.id === itemEl.dataset.id);
      editText(itemEl, item, true);
    });
    canvas.addEventListener('click', e => {
      if (e.target === canvas && sel) { sel = null; paintCanvas(); paintProps(); }
    });

    function editText(node, item, focus) {
      const c = node.querySelector('.content');
      c.setAttribute('contenteditable', 'true');
      c.style.pointerEvents = 'auto';
      c.focus();
      const sel_all = window.getSelection();
      sel_all.selectAllChildren(c);
      const done = () => {
        item.text = c.textContent;
        c.removeAttribute('contenteditable');
        c.style.pointerEvents = '';
        touch();
      };
      c.addEventListener('blur', done, { once: true });
      c.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); c.blur(); } if (ev.key === 'Escape') c.blur(); });
    }

    /* ----- trays ----- */
    function paintTrays() {
      // photos
      const phPane = root.querySelector('.tray-pane[data-pane="photos"]');
      phPane.innerHTML = trip.photos.length
        ? `<div class="tthumbs">${trip.photos.map(p => {
            const src = DB.thumb(p.id) || p.src || '';
            return src ? `<img src="${src}" data-pid="${p.id}" title="${esc(p.caption || p.name)}" alt="">` : '';
          }).join('')}</div>`
        : `<div class="hint" style="text-align:center;padding:12px 6px">No photos yet — add some in the <b>Photos</b> tab first.</div>`;
      phPane.querySelectorAll('img[data-pid]').forEach(im => im.addEventListener('click', () => {
        if (!cur) return toast('Create a page first', 'err');
        const p = trip.photos.find(x => x.id === im.getAttribute('data-pid'));
        addItem({ id: uid('si_'), type: 'photo', pid: p.id, x: 50 + (Math.random() * 14 - 7), y: 48 + (Math.random() * 10 - 5), w: 42, rot: (Math.random() * 6 - 3), z: 1, frame: 'polaroid', cap: p.caption || '' });
      }));
      // stickers
      const stkPane = root.querySelector('.tray-pane[data-pane="stickers"]');
      stkPane.innerHTML = `<div class="stk-grid">${STICKERS.map(s => `<button data-s="${s}">${s}</button>`).join('')}</div>`;
      stkPane.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => {
        if (!cur) return toast('Create a page first', 'err');
        addItem({ id: uid('si_'), type: 'sticker', char: b.getAttribute('data-s'), x: 50 + (Math.random() * 30 - 15), y: 40 + (Math.random() * 24 - 12), w: 9, rot: Math.round(Math.random() * 20 - 10), z: 1 });
      }));
      // text
      const txPane = root.querySelector('.tray-pane[data-pane="text"]');
      txPane.innerHTML = `<div class="tpresets">
        <button data-p="hand">Write something…</button>
        <button data-p="stamp">LOCATION STAMP</button>
        <button data-p="type">12 · 04 · 2024</button></div>`;
      txPane.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => {
        if (!cur) return toast('Create a page first', 'err');
        const p = b.getAttribute('data-p');
        const item = { id: uid('si_'), type: 'text', text: p === 'hand' ? 'Write something…' : p === 'stamp' ? 'YOUR LOCATION' : '12 · 04 · 2024', x: 50, y: 50, w: 46, rot: 0, z: 1, fs: p === 'stamp' ? 14 : 26, tc: p === 'stamp' ? '#7E8F76' : '#4a4034', typ: p, box: p === 'stamp' };
        addItem(item);
        setTimeout(() => { const n = canvas.querySelector(`[data-id="${item.id}"]`); if (n) editText(n, item, true); }, 60);
      }));
      // tape
      const tpPane = root.querySelector('.tray-pane[data-pane="tape"]');
      tpPane.innerHTML = `<div class="tape-grid">${TAPES.map(t => `<button data-t="${t}" class="${t}"></button>`).join('')}</div>`;
      tpPane.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => {
        if (!cur) return toast('Create a page first', 'err');
        addItem({ id: uid('si_'), type: 'tape', style: b.getAttribute('data-t'), x: 50 + (Math.random() * 30 - 15), y: 12 + Math.random() * 76, w: 20, rot: Math.round(Math.random() * 24 - 12), z: 1 });
      }));
      // backgrounds
      const BGCSS = {
        'bg-cream': '#FBF4E4', 'bg-white': '#FFFDF8', 'bg-kraft': '#E7D9BE',
        'bg-sage': '#E6EBDF', 'bg-blush': '#F6E4DD', 'bg-sky': '#E3EBEE',
        'bg-dots': 'radial-gradient(#D8CBB4 1.2px,transparent 1.2px) center/22px 22px #FBF4E4',
        'bg-grid': 'linear-gradient(#EADFCB 1px,transparent 1px) 0 0/26px 26px,linear-gradient(90deg,#EADFCB 1px,transparent 1px) 0 0/26px 26px #FFFDF8',
        'bg-lined': 'repeating-linear-gradient(#E8DCC3 0 1px,transparent 1px 30px) #FFFDF8',
      };
      const bgPane = root.querySelector('.bg-grid');
      bgPane.innerHTML = BGS.map(bg => `<button data-bg="${bg}" title="${bg.replace('bg-', '')}" style="background:${BGCSS[bg]}"></button>`).join('');
      bgPane.querySelectorAll('[data-bg]').forEach(b => {
        if (cur && cur.bg === b.getAttribute('data-bg')) b.classList.add('on');
        b.addEventListener('click', () => {
          if (!cur) return;
          cur.bg = b.getAttribute('data-bg');
          touch(); paintCanvas(); paintNav();
          bgPane.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on');
        });
      });
    }

    // Bind tray tab switching once (buttons are static; panes are re-rendered).
    root.querySelectorAll('.tray-tabs button[data-pane]').forEach(t => t.addEventListener('click', () => {
      const pane = t.getAttribute('data-pane');
      const tray = t.closest('.tray');
      tray.querySelectorAll('.tray-tabs button[data-pane]').forEach(x => x.classList.toggle('on', x === t));
      tray.querySelectorAll('.tray-pane[data-pane]').forEach(p => p.classList.toggle('on', p.getAttribute('data-pane') === pane));
    }));

    function addItem(item) {
      cur.items.push(item);
      sel = item;
      touch();
      paintCanvas(); paintProps(); paintNav();
    }

    function paintAll() { paintNav(); paintCanvas(); paintProps(); paintToolbar(); paintTrays(); }
    paintAll();
    root.querySelector('.sb-addpg').addEventListener('click', addPage);

    return { root };
  }

  return { studio, renderInto, miniInto, pageToHTML, BGS, TAPES, STICKERS, ensureFontB64 };
})();
