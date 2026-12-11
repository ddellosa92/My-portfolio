(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach((c) => n.append(c instanceof Node ? c : document.createTextNode(c ?? '')));
    return n;
  };
  const H = { 'X-Requested-With': 'admin' };
  async function api(path, opt = {}) {
    const r = await fetch('/api/' + path, { ...opt, headers: { ...H, ...(opt.headers || {}) }, credentials: 'same-origin' });
    let data = null; try { data = await r.json(); } catch {}
    if (!r.ok) throw Object.assign(new Error(data?.error || r.statusText), { status: r.status });
    return data;
  }
  const json = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  /* ---------- toast / modal ---------- */
  let tt; function toast(msg, kind = '') { const t = $('#toast'); t.textContent = msg; t.className = 'toast show ' + kind; clearTimeout(tt); tt = setTimeout(() => (t.className = 'toast'), 2600); }
  const modal = $('#modal'), card = $('#modalCard');
  const openModal = (...kids) => { card.replaceChildren(...kids); modal.hidden = false; };
  const closeModal = () => { modal.hidden = true; card.replaceChildren(); };
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (state) save(); } });

  /* ---------- auth ---------- */
  async function boot() {
    const me = await api('me');
    if (me.authed) return start();
    const setup = !me.setup;
    $('#auth').hidden = false; $('#app').hidden = true;
    $('#authTitle').textContent = setup ? 'Choose an admin password' : 'Sign in';
    $('#authNote').textContent = setup ? (me.local ? 'First-time setup. Use at least 8 characters — you’ll need it every time you edit the site.' : 'First-time setup must be done from the computer running the server (localhost).') : 'Enter the admin password to edit the site.';
    $('#pw2Wrap').hidden = !setup; $('#authBtn').textContent = setup ? 'Create password' : 'Sign in';
    $('#pw').autocomplete = setup ? 'new-password' : 'current-password';
    $('#authForm').onsubmit = async (e) => {
      e.preventDefault(); $('#authErr').textContent = '';
      try {
        if (setup && $('#pw').value !== $('#pw2').value) throw new Error('Passwords do not match.');
        await api(setup ? 'setup' : 'login', json({ password: $('#pw').value }));
        $('#pw').value = $('#pw2').value = ''; $('#auth').hidden = true; start();
      } catch (er) { $('#authErr').textContent = er.message; }
    };
  }

  /* ---------- state ---------- */
  let state = null, saved = '', current = 'hero';
  const LABELS = { site: 'Site & contact', theme: 'Colours', loader: 'Intro loader', nav: 'Navigation', navCta: 'Nav button', hero: 'Hero', marquee: 'Marquee', stats: 'Numbers', brief: 'The brief', work: 'Case files', vessa: 'Vessa (original work)', lab: 'Motion lab', process: 'Process', toolkit: 'Toolkit', apply: 'Apply' };
  const ORDER = ['site', 'theme', 'loader', 'nav', 'navCta', 'hero', 'marquee', 'stats', 'brief', 'work', 'vessa', 'lab', 'process', 'toolkit', 'apply'];
  const dirty = () => JSON.stringify(state) !== saved;
  function markDirty() { $('#dirty').hidden = !dirty(); postPreview(); }

  async function start() {
    $('#app').hidden = false;
    state = await api('content'); saved = JSON.stringify(state);
    buildSide(); show(current); wirePreview();
  }

  /* ---------- sidebar ---------- */
  function buildSide() {
    const nav = $('#sideNav'); nav.replaceChildren();
    const keys = [...ORDER.filter((k) => k in state), ...Object.keys(state).filter((k) => !ORDER.includes(k))];
    keys.forEach((k) => {
      const hasShow = state[k] && typeof state[k] === 'object' && 'show' in state[k];
      const b = el('button', { class: (k === current ? 'on ' : '') + (hasShow && !state[k].show ? 'off' : ''), 'data-k': k, onclick: () => show(k) }, LABELS[k] || humanize(k), hasShow ? el('i', { class: 'dot', title: state[k].show ? 'Visible' : 'Hidden' }) : '');
      nav.append(b);
    });
  }
  function show(k) {
    current = k; buildSide();
    const ed = $('#editor'); ed.replaceChildren(el('h2', {}, LABELS[k] || humanize(k)), el('p', { class: 'sub' }, 'Changes appear in the preview immediately. Click Save to publish them.'));
    ed.append(renderValue(state[k], (v) => { state[k] = v; }, k, k, 0));
    ed.scrollTop = 0;
    // keep "show" dot in sync
    ed.addEventListener('input', () => buildSideLight(), { once: true });
  }
  function buildSideLight() { const k = current, s = state[k]; if (s && typeof s === 'object' && 'show' in s) { const b = $(`#sideNav [data-k=${k}]`); if (b) { b.classList.toggle('off', !s.show); } } }

  /* ---------- generic editor ---------- */
  const humanize = (k) => String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const isMediaKey = (k) => /(^|[^a-z])(image|img|cover|poster|video|photo|src|favicon|thumb)s?$/i.test(String(k)) || /(image|img|cover|poster|video|photo|favicon)$/i.test(String(k)) || k === 'gallery';
  const LONG = new Set(['copy', 'lede', 'note', 'intro', 'brief', 'p', 'blurb', 'description', 'disclaimer', 'interestsText', 'gradeDesc', 'liveDesc', 'postersNote', 'tint', 'filter']);
  const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  const cardTitle = (it, i) => { for (const k of ['title', 'name', 'label', 'group', 'h', 'ask', 'caption', 'id', 'n']) if (it && typeof it[k] === 'string' && it[k]) return it[k].slice(0, 60); return 'Item ' + (i + 1); };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function blank(o) { if (Array.isArray(o)) return o.length && typeof o[0] !== 'object' ? [''] : []; if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, blank(v)])); if (typeof o === 'string') return isHex(o) ? o : ''; if (typeof o === 'number') return 0; if (typeof o === 'boolean') return true; return o; }

  // renderValue(value, set, key, label, depth) -> Node. `set(newValue)` writes back to the parent.
  function renderValue(v, set, key, label, depth, parentKey) {
    if (Array.isArray(v)) return renderArray(v, set, key, label, depth);
    if (v && typeof v === 'object') return renderObject(v, set, key, label, depth);
    return renderPrimitive(v, set, key, label, parentKey);
  }
  function renderObject(o, set, key, label, depth) {
    const wrap = depth === 0 ? el('div') : el('fieldset', { class: 'fs' }, el('legend', {}, label));
    Object.keys(o).forEach((k) => wrap.append(renderValue(o[k], (nv) => { o[k] = nv; markDirty(); if (k === 'show') buildSideLight(); }, k, humanize(k), depth + 1, key)));
    return wrap;
  }
  function renderPrimitive(v, set, key, label, parentKey) {
    const f = el('div', { class: 'f' });
    if (typeof v === 'boolean') {
      const cb = el('input', { type: 'checkbox', ...(v ? { checked: true } : {}), onchange: (e) => set(e.target.checked) });
      return el('label', { class: 'toggle f' }, cb, label);
    }
    f.append(el('label', {}, label));
    const media = isMediaKey(key) || isMediaKey(parentKey);
    if (typeof v === 'number') { f.append(el('input', { type: 'number', value: v, oninput: (e) => set(e.target.value === '' ? 0 : +e.target.value) })); return f; }
    if (media) {
      const input = el('input', { type: 'text', value: v ?? '', placeholder: 'path or URL', oninput: (e) => { set(e.target.value); paint(); } });
      const th = el('div', { class: 'thumb' });
      const paint = () => { th.replaceChildren(); const u = input.value; if (!u) return; if (/\.(mp4|webm|mov)$/i.test(u)) th.append(el('span', {}, '🎬')); else if (/\.(mp3|ogg|wav)$/i.test(u)) th.append(el('span', {}, '🔊')); else th.append(el('img', { src: '/' + u.replace(/^\/+/, ''), alt: '' })); };
      paint();
      f.append(el('div', { class: 'media' }, th, input, el('button', { class: 'btn sm', type: 'button', onclick: () => pickMedia((url) => { input.value = url; set(url); paint(); }) }, 'Choose…')));
      return f;
    }
    if (isHex(v) || /colou?r|^(bg|panel|line|text|muted|accent2?)$/i.test(key)) {
      const txt = el('input', { type: 'text', value: v ?? '', oninput: (e) => { set(e.target.value); if (isHex(e.target.value)) col.value = e.target.value; } });
      const col = el('input', { type: 'color', value: isHex(v) ? v : '#888888', oninput: (e) => { txt.value = e.target.value; set(e.target.value); } });
      f.append(el('div', { class: 'row2 colorrow' }, col, txt)); return f;
    }
    if (LONG.has(key) || (v || '').length > 72 || /\n/.test(v || '')) { f.append(el('textarea', { rows: Math.min(8, Math.max(3, Math.ceil((v || '').length / 70))), oninput: (e) => set(e.target.value) }, v ?? '')); return f; }
    f.append(el('input', { type: 'text', value: v ?? '', oninput: (e) => set(e.target.value) })); return f;
  }
  function renderArray(arr, set, key, label, depth) {
    const wrap = el('fieldset', { class: 'fs' }, el('legend', {}, `${label} (${arr.length})`));
    const list = el('div', { class: 'list' });
    const template = arr.length ? clone(arr[0]) : '';
    const objs = arr.length ? typeof arr[0] === 'object' : false;
    const rerender = () => { markDirty(); redraw(); };
    function move(i, d) { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; rerender(); }
    function redraw() {
      wrap.querySelector('legend').textContent = `${label} (${arr.length})`; list.replaceChildren();
      arr.forEach((item, i) => {
        const tools = el('span', { class: 'tools' },
          el('button', { class: 'btn sm', type: 'button', title: 'Move up', onclick: (e) => { e.preventDefault(); move(i, -1); } }, '↑'),
          el('button', { class: 'btn sm', type: 'button', title: 'Move down', onclick: (e) => { e.preventDefault(); move(i, 1); } }, '↓'),
          el('button', { class: 'btn sm', type: 'button', title: 'Duplicate', onclick: (e) => { e.preventDefault(); arr.splice(i + 1, 0, clone(item)); rerender(); } }, '⧉'),
          el('button', { class: 'btn sm danger', type: 'button', title: 'Delete', onclick: (e) => { e.preventDefault(); if (confirm('Delete this item?')) { arr.splice(i, 1); rerender(); } } }, '✕'));
        if (item && typeof item === 'object') {
          const det = el('details', { class: 'card', ...(arr.length <= 3 ? { open: true } : {}) }, el('summary', {}, el('span', { class: 'ct' }, cardTitle(item, i)), el('span', { class: 'ci' }, '#' + (i + 1)), tools), el('div', { class: 'cb' }));
          const body = $('.cb', det);
          if (Array.isArray(item)) body.append(renderArray(item, (nv) => { arr[i] = nv; }, key, 'Items', depth + 1));
          else Object.keys(item).forEach((k) => body.append(renderValue(item[k], (nv) => { item[k] = nv; markDirty(); if (k === 'title' || k === 'name' || k === 'label' || k === 'group' || k === 'h') $('.ct', det).textContent = cardTitle(item, i); }, k, humanize(k), depth + 2, k)));
          list.append(det);
        } else {
          const p = renderPrimitive(item, (nv) => { arr[i] = nv; markDirty(); }, key, `#${i + 1}`, key);
          list.append(el('div', { class: 'li' }, el('div', { class: 'grow' }, p), tools));
        }
      });
    }
    redraw();
    wrap.append(list, el('button', { class: 'btn add', type: 'button', onclick: () => { arr.push(objs ? blank(template) : ''); rerender(); } }, '+ Add'));
    if (key === 'gallery') wrap.append(el('button', { class: 'btn add', type: 'button', style: 'margin-left:.5rem', onclick: () => pickMedia((url) => { arr.push(url); rerender(); }, true) }, '+ Add from library'));
    return wrap;
  }

  /* ---------- media library ---------- */
  function pickMedia(onPick, multi) {
    const grid = el('div', { class: 'mgrid' }), file = el('input', { type: 'file', accept: 'image/*,video/*,audio/*', multiple: true, hidden: true });
    const drop = el('div', { class: 'drop' }, 'Drop files here, or ', el('button', { class: 'btn sm', type: 'button', onclick: () => file.click() }, 'upload'), el('div', { class: 'hint' }, 'Images, video and audio up to 300 MB. Uploads are stored in the data/media folder.'));
    const filter = el('select', {}, el('option', { value: '' }, 'All'), el('option', { value: 'image' }, 'Images'), el('option', { value: 'video' }, 'Videos'), el('option', { value: 'uploads' }, 'My uploads'));
    let items = [];
    const paint = () => {
      grid.replaceChildren(); const f = filter.value;
      items.filter((m) => !f || m.type === f || (f === 'uploads' && m.source === 'uploads')).forEach((m) => {
        const t = m.type === 'video' ? el('video', { src: '/' + m.url, muted: true, preload: 'metadata' }) : m.type === 'audio' ? el('div', { style: 'height:100%;display:grid;place-items:center;font-size:28px' }, '🔊') : el('img', { src: '/' + m.url, loading: 'lazy', alt: '' });
        const c = el('div', { class: 'mi', title: `${m.url}\n${(m.size / 1024).toFixed(0)} KB`, onclick: () => { onPick(m.url); if (!multi) closeModal(); else toast('Added ' + m.name, 'good'); } }, t, el('span', {}, m.name));
        if (m.deletable) c.append(el('button', { class: 'del', type: 'button', onclick: async (e) => { e.stopPropagation(); if (!confirm('Delete ' + m.name + '?')) return; try { await api('media?name=' + encodeURIComponent(m.name), { method: 'DELETE' }); items = items.filter((x) => x !== m); paint(); } catch (er) { toast(er.message, 'bad'); } } }, 'Delete'));
        grid.append(c);
      });
      if (!grid.children.length) grid.append(el('p', { class: 'muted' }, 'Nothing here yet.'));
    };
    async function load() { try { items = await api('media'); paint(); } catch (er) { console.error('media load failed', er); toast(er.message, 'bad'); } }
    async function upload(files) {
      for (const f of files) {
        try { toast('Uploading ' + f.name + '…'); const r = await fetch('/api/upload?name=' + encodeURIComponent(f.name), { method: 'POST', headers: { ...H, 'Content-Type': 'application/octet-stream' }, body: f, credentials: 'same-origin' }); const d = await r.json(); if (!r.ok) throw new Error(d.error); toast('Uploaded ' + f.name, 'good'); } catch (er) { toast(f.name + ': ' + er.message, 'bad'); }
      }
      load();
    }
    file.onchange = () => upload([...file.files]); filter.onchange = paint;
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); upload([...e.dataTransfer.files]); };
    openModal(el('h3', {}, 'Media library', el('span', {}, filter, ' ', el('button', { class: 'btn sm', type: 'button', onclick: closeModal }, 'Close'))), drop, file, grid); load();
  }
  $('#bMedia').onclick = () => pickMedia(() => {}, true);

  /* ---------- save / backups / reset / password ---------- */
  async function save() {
    try { await api('content', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state) }); saved = JSON.stringify(state); $('#dirty').hidden = true; toast('Saved — the live site is updated', 'good'); }
    catch (e) { if (e.status === 401) { toast('Session expired — sign in again', 'bad'); setTimeout(() => location.reload(), 1200); } else toast(e.message, 'bad'); }
  }
  $('#bSave').onclick = save;
  $('#bOut').onclick = async () => { if (dirty() && !confirm('You have unsaved changes. Sign out anyway?')) return; await api('logout', { method: 'POST' }); location.reload(); };
  $('#bReset').onclick = async () => { if (!confirm('Load the original default content into the editor? Nothing is saved until you click Save.')) return; state = await api('default'); buildSide(); show(current); markDirty(); toast('Defaults loaded — click Save to apply'); };
  $('#bBackups').onclick = async () => {
    const list = await api('backups'); const box = el('div', { class: 'blist' });
    if (!list.length) box.append(el('p', { class: 'muted' }, 'No backups yet. One is made automatically each time you save.'));
    list.forEach((n) => box.append(el('button', { class: 'btn', type: 'button', onclick: async () => { try { state = await api('backups', json({ name: n })); buildSide(); show(current); markDirty(); closeModal(); toast('Backup loaded — click Save to apply'); } catch (e) { toast(e.message, 'bad'); } } }, n.replace('content-', '').replace('.json', '').replace(/T(\d\d)-(\d\d)-(\d\d).*/, ' $1:$2:$3'))));
    openModal(el('h3', {}, 'Backups', el('button', { class: 'btn sm', onclick: closeModal }, 'Close')), el('p', { class: 'hint' }, 'The last 30 versions are kept. Loading one puts it in the editor; Save to make it live.'), box);
  };
  $('#bPw').onclick = () => {
    const cur = el('input', { type: 'password', autocomplete: 'current-password' }), nw = el('input', { type: 'password', autocomplete: 'new-password' });
    openModal(el('h3', {}, 'Change password', el('button', { class: 'btn sm', onclick: closeModal }, 'Close')), el('div', { class: 'f' }, el('label', {}, 'Current password'), cur), el('div', { class: 'f' }, el('label', {}, 'New password (8+ characters)'), nw),
      el('button', { class: 'btn primary', onclick: async () => { try { await api('password', json({ current: cur.value, next: nw.value })); closeModal(); toast('Password changed', 'good'); } catch (e) { toast(e.message, 'bad'); } } }, 'Change password'));
  };
  addEventListener('beforeunload', (e) => { if (state && dirty()) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- live preview ---------- */
  const pv = $('#pv'); let pt;
  function postPreview() { if ($('#previewPane').hidden) return; clearTimeout(pt); pt = setTimeout(() => { try { pv.contentWindow.postMessage({ type: 'content', data: JSON.parse(JSON.stringify(state)) }, location.origin); } catch {} }, 250); }
  function wirePreview() {
    $('#bPreview').onclick = () => { const p = $('#previewPane'); p.hidden = !p.hidden; $('#bPreview').textContent = p.hidden ? 'Preview ▸' : 'Preview ◂'; if (!p.hidden && !pv.getAttribute('src')) pv.src = '/'; else if (!p.hidden) postPreview(); };
    if (innerWidth > 1100) $('#bPreview').click(); // open the live preview by default on wide screens
    pv.addEventListener('load', () => { setTimeout(() => { $('#previewPane').hidden || pv.contentWindow.postMessage({ type: 'content', data: JSON.parse(JSON.stringify(state)) }, location.origin); }, 400); });
    document.querySelectorAll('.pv-bar .chip').forEach((c) => (c.onclick = () => { document.querySelectorAll('.pv-bar .chip').forEach((x) => x.classList.toggle('on', x === c)); pv.style.width = c.dataset.w; }));
  }

  boot().catch((e) => { document.body.innerHTML = `<p style="padding:2rem;font:16px system-ui;color:#f99">Could not reach the server API (${e.message}). Start it with <code>node server/server.mjs</code> and open <code>http://localhost:3000/admin/</code>.</p>`; });
})();
