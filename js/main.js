(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  const inPreview = window.parent !== window;
  const hasGsap = typeof gsap !== 'undefined';
  if (hasGsap && typeof ScrollTrigger !== 'undefined') gsap.registerPlugin(ScrollTrigger);
  const anim = hasGsap && !reduced;

  let C = null;            // current content
  let cleanups = [];       // per-mount teardown
  const onClean = (fn) => cleanups.push(fn);

  /* ================= helpers ================= */
  const words = (text, cls = '') => String(text).split(/\s+/).filter(Boolean).map((w) => `<span class="w"><span class="wi ${cls}">${esc(w)}</span></span>`).join(' ');
  const src = (u) => (u || '').replace(/^\/+/, '');
  const head = (kicker, title, accent, note) => `<header class="sec-head"><p class="kicker" data-fade>${esc(kicker)}</p><h2 class="split">${words(title)}${accent ? `<br><em>${words(accent)}</em>` : ''}</h2>${note ? `<p class="sec-note" data-fade>${esc(note)}</p>` : ''}</header>`;
  const hash = (s) => [...String(s)].reduce((a, c) => ((a * 31 + c.charCodeAt(0)) >>> 0), 7);

  function applyTheme(t = {}) {
    const r = document.documentElement.style, map = { bg: '--ink', panel: '--ink-2', line: '--line', text: '--paper', muted: '--muted', accent: '--brass', accent2: '--blood' };
    for (const [k, v] of Object.entries(map)) if (/^#[0-9a-f]{6}$/i.test(t[k] || '')) r.setProperty(v, t[k]);
    if (t.bg) $('meta[name=theme-color]')?.setAttribute('content', t.bg);
  }

  /* ================= templates ================= */
  function tplNav() {
    const n = C.nav || [];
    return `<a class="brand" href="#top" aria-label="${esc(C.site.brand)} — top"><span class="brand-mark">${esc((C.site.brand || 'Y')[0])}</span><span>${esc(C.site.brand)}</span></a>
      <nav aria-label="Primary">${n.map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join('')}<a href="${esc(C.navCta?.href || '#apply')}" class="nav-cta magnetic">${esc(C.navCta?.label || 'Apply')}</a></nav>`;
  }

  function tplHero() {
    const h = C.hero;
    return `<section class="hero" id="top">
      <div class="hero-copy">
        <p class="kicker" data-hero="up">${esc(h.kicker)}</p>
        <h1 class="hero-h"><span class="ln">${words(h.line1)}</span><span class="ln acc">${words(h.line2)}</span></h1>
        <p class="lede" data-hero="up">${esc(h.lede)}</p>
        <div class="hero-actions" data-hero="up">
          <button class="btn primary magnetic" id="playReel" type="button">▶ ${esc(h.primaryLabel)} <span>${esc(h.duration)}</span></button>
          <a class="btn magnetic" href="${esc(h.secondaryHref || '#work')}">${esc(h.secondaryLabel)}</a>
        </div>
        <p class="avail" data-hero="up"><i></i><span>${esc(C.site.availability)}</span></p>
      </div>
      <figure class="hero-reel" id="heroReel" data-hero="reel">
        <div class="reel-frame"><video id="reelLoop" muted loop playsinline preload="metadata" poster="${esc(src(h.poster))}"><source src="${esc(src(h.video))}" type="video/mp4"></video><span class="reel-play" aria-hidden="true">▶</span></div>
        <figcaption><span>${esc(h.caption)}</span><span class="rec"><i></i> LOOP</span></figcaption>
      </figure>
      <div class="scroll-hint" aria-hidden="true"><span>Scroll</span><i></i></div>
    </section>`;
  }

  const tplMarquee = () => !C.marquee?.show ? '' : `<div class="marquee" aria-hidden="true"><div class="mq-track">${[0, 1].map(() => `<div class="mq-group">${C.marquee.words.map((w) => `<span>${esc(w)}</span><b>✦</b>`).join('')}</div>`).join('')}</div></div>`;

  const tplStats = () => !C.stats?.show ? '' : `<section class="stats">${C.stats.items.map((s) => `<div class="stat"><b data-count="${+s.value || 0}">0</b><span>${esc(s.label)}</span></div>`).join('')}</section>`;

  const tplBrief = () => !C.brief.show ? '' : `<section class="section" id="brief">${head(C.brief.kicker, C.brief.title, C.brief.titleAccent)}
    <div class="brief-grid">${C.brief.items.map((it) => `<a class="brief-item" href="${esc(it.href || '#')}"><span class="brief-ask">You asked for ${esc(it.ask)}</span><h3>${esc(it.title)}</h3><p>${esc(it.copy)}</p><span class="brief-cta">${esc(it.cta)} →</span></a>`).join('')}</div></section>`;

  const tplWork = () => !C.work.show ? '' : `<section class="section" id="work">${head(C.work.kicker, C.work.title, C.work.titleAccent, C.work.note)}
    <div class="cases">${C.work.projects.map((p, i) => `<article class="case" id="${esc(p.id)}" data-i="${i}">
      <div class="case-media" role="button" tabindex="0" aria-label="Open ${esc(p.title)} gallery"><div class="case-clip"><img data-parallax src="${esc(src(p.cover))}" alt="${esc(p.title)} — ${esc(p.kind)}" loading="lazy"></div><span class="zoom">${(p.gallery || []).length} IMAGES ⤢</span></div>
      <div class="case-body">
        <div class="case-no">${String(i + 1).padStart(2, '0')}</div>
        <h3>${esc(p.title)}</h3><p class="case-kind">${esc(p.kind)} · ${esc(p.year)}</p>
        <p class="case-brief">${esc(p.brief)}</p>
        <h4>My contribution</h4>
        <ul>${(p.did || []).map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
        <div class="tags">${(p.tags || []).map((t) => `<span>${esc(t)}</span>`).join('')}</div>
        <div class="palette" aria-hidden="true">${(p.palette || []).map((c) => `<i style="background:${esc(c)}"></i>`).join('')}</div>
        <div class="strip">${(p.gallery || []).map((g, k) => `<button type="button" data-k="${k}" aria-label="${esc(p.title)} image ${k + 1}"><img src="${esc(src(g))}" alt="" loading="lazy"></button>`).join('')}</div>
      </div></article>`).join('')}</div></section>`;

  function tplVessa() {
    const v = C.vessa; if (!v.show) return '';
    const par = v.parliament;
    return `<section class="section vessa" id="vessa">
      ${head(v.kicker, v.title, v.titleAccent)}
      <p class="vessa-intro" data-fade>${esc(v.intro)}</p><p class="disclaimer" data-fade>${esc(v.disclaimer)}</p>

      <div class="film" id="vFilm" data-fade>
        <div class="film-frame" role="button" tabindex="0" aria-label="Play ${esc(v.film.title)}"><img src="${esc(src(v.film.poster))}" alt="Still from the Vessa teaser" loading="lazy"><span class="film-play">▶</span></div>
        <div class="film-meta"><p class="kicker">Film · 0:30 · with sound</p><h3>${esc(v.film.title)}</h3><p>${esc(v.film.note)}</p></div>
      </div>

      <h3 class="sub">${esc(v.postersTitle)}</h3><p class="sub-note" data-fade>${esc(v.postersNote)}</p>
      <div class="posters" id="posters">${v.posters.map((p, i) => `<button class="poster" type="button" data-i="${i}" aria-label="Open poster: ${esc(p.lines.join(' '))}"><div class="poster-art">${Vessa.poster({ ...p, w: 1200, h: 1600, grain: false })}</div><span class="poster-cap">${esc(p.caption)} · ${esc(p.serial)}</span></button>`).join('')}</div>

      <div class="vgrid">
        <div class="vcard" id="decree"><h3>${esc(v.decree.title)}</h3><p class="lab-desc">${esc(v.decree.note)}</p>
          <div class="decree-wrap"><div class="decree-art" id="dArt"></div>
            <div class="decree-ctrl">
              <label>Slogan<textarea id="dText" rows="3" maxlength="60" spellcheck="false">${esc(v.decree.defaultSlogan)}</textarea></label>
              <label>Ministry<select id="dStyle">${Object.entries(Vessa.STYLES).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label>
              <label>Ink<input type="color" id="dColor" value="${esc(v.decree.defaultAccent)}"></label>
              <div class="row"><button class="mini" id="dRand" type="button">Shuffle</button><button class="mini" id="dSave" type="button">Download SVG</button></div>
            </div></div></div>
        <div class="vcard" id="chamber"><h3>${esc(par.title)}</h3><p class="lab-desc">${esc(par.note)}</p>
          <svg class="hemi" id="hemi" viewBox="0 0 600 330" role="img" aria-label="Parliament hemicycle"></svg>
          <div class="parties" id="parties"></div>
          <div class="verdict" id="verdict"><div class="vbar"><i id="vFill"></i><b id="vTick"></b></div><p><strong id="vNum">0</strong> / <span id="vTotal"></span> seats · <span id="vMsg"></span></p></div>
        </div>
      </div>

      <div class="rules">${v.rules.map((r, i) => `<div class="rule"><b>${String(i + 1).padStart(2, '0')}</b><h4>${esc(r.h)}</h4><p>${esc(r.p)}</p></div>`).join('')}</div>
    </section>`;
  }

  const tplLab = () => !C.lab.show ? '' : `<section class="section lab" id="lab">${head(C.lab.kicker, C.lab.title, '', C.lab.note)}
    <div class="lab-grid">
      <article class="lab-card"><h3>${esc(C.lab.gradeTitle)}</h3><p class="lab-desc">${esc(C.lab.gradeDesc)}</p>
        <div class="grade-stage" id="gradeStage"><img class="g-before" id="gBefore" alt="Original artwork" draggable="false">
          <div class="g-after-wrap" id="gAfterWrap"><img class="g-after" id="gAfter" alt="Graded artwork" draggable="false"><div class="g-tint" id="gTint"></div></div>
          <div class="g-handle" id="gHandle" role="slider" aria-label="Before / after" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" tabindex="0"><span></span></div>
          <span class="g-tag l">Original</span><span class="g-tag r" id="gTagR"></span></div>
        <div class="grade-ctrl"><div class="chips" id="gradeChips" role="tablist"></div><p class="grade-note" id="gradeNote"></p><div class="thumbs" id="gradeThumbs"></div></div></article>
      <article class="lab-card"><h3>${esc(C.lab.liveTitle)}</h3><p class="lab-desc">${esc(C.lab.liveDesc)}</p>
        <div class="live" id="live"><img id="liveImg" alt="Key art animated with embers and haze" src="${esc(src(C.lab.liveImage))}" draggable="false"><canvas id="liveCanvas" aria-hidden="true"></canvas><div class="live-vig"></div>
          <div class="live-cap"><span class="mono">MOVE YOUR CURSOR</span><button type="button" id="liveToggle" class="mini">Pause</button></div></div></article>
    </div></section>`;

  const tplProcess = () => !C.process.show ? '' : `<section class="section" id="process">${head(C.process.kicker, C.process.title)}
    <ol class="steps" id="steps"><i class="steps-line"><b></b></i>${C.process.steps.map((s) => `<li><b>${esc(s.n)}</b><h4>${esc(s.h)}</h4><p>${esc(s.p)}</p></li>`).join('')}</ol></section>`;

  const tplTools = () => {
    const t = C.toolkit; if (!t.show) return '';
    const hasInt = (t.games && t.games.length) || t.interestsText;
    return `<section class="section" id="toolkit">${head(t.kicker, t.title)}
      <div class="tools">${t.groups.map((g) => `<div class="tool-group"><h4>${esc(g.group)}</h4><ul>${g.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}</div>
      ${hasInt ? `<div class="interests" data-fade><h3>${esc(t.interestsTitle)}</h3><p>${esc(t.interestsText)}</p><ul>${(t.games || []).map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>` : ''}</section>`;
  };

  const tplApply = () => {
    const a = C.apply; if (!a.show) return '';
    return `<section class="section apply" id="apply"><div class="apply-card"><p class="kicker" data-fade>${esc(a.kicker)}</p>
      <h2 class="split">${words(a.title)}<br><em>${words(a.titleAccent)}</em></h2><p class="apply-lede" data-fade>${esc(a.lede)}</p>
      <ul class="checks">${a.checks.map((c) => `<li data-fade><span>✓</span>${esc(c)}</li>`).join('')}</ul>
      <div class="hero-actions"><a class="btn primary magnetic" href="mailto:${esc(C.site.email)}?subject=${encodeURIComponent(a.mailSubject || '')}">${esc(a.primaryLabel)}</a><a class="btn magnetic" href="#top">${esc(a.secondaryLabel)}</a></div></div></section>`;
  };

  /* ================= overlays ================= */
  const lb = $('#lightbox'), lbStage = $('#lbStage'), lbCap = $('#lbCap');
  let lbItems = [], lbIdx = 0, lastFocus = null;
  function showLB() {
    const it = lbItems[lbIdx];
    lbStage.innerHTML = it.html ? it.html : `<img src="${esc(it.src)}" alt="${esc(it.cap)}">`;
    lbCap.textContent = `${it.cap}${lbItems.length > 1 ? `  ·  ${lbIdx + 1}/${lbItems.length}` : ''}`;
    $('#lbPrev').style.display = $('#lbNext').style.display = lbItems.length > 1 ? '' : 'none';
    if (anim) gsap.fromTo(lbStage, { opacity: 0, scale: .96 }, { opacity: 1, scale: 1, duration: .35, ease: 'power3.out' });
  }
  function openLB(items, idx) { lbItems = items; lbIdx = idx; lastFocus = document.activeElement; showLB(); lb.hidden = false; document.body.style.overflow = 'hidden'; $('#lbClose').focus(); }
  function closeLB() { lb.hidden = true; lbStage.innerHTML = ''; document.body.style.overflow = ''; lastFocus && lastFocus.focus && lastFocus.focus(); }
  const stepLB = (d) => { lbIdx = (lbIdx + d + lbItems.length) % lbItems.length; showLB(); };
  $('#lbClose').onclick = closeLB; $('#lbPrev').onclick = () => stepLB(-1); $('#lbNext').onclick = () => stepLB(1);
  lb.addEventListener('click', (e) => { if (e.target === lb || e.target === lbStage) closeLB(); });

  const vm = $('#videoModal'), vmv = $('#vmVideo');
  function openVideo(file, poster) { vmv.poster = src(poster); vmv.src = src(file); vm.hidden = false; document.body.style.overflow = 'hidden'; vmv.currentTime = 0; vmv.play().catch(() => {}); $('#vmClose').focus(); const lp = $('#reelLoop'); lp && lp.pause(); }
  function closeVideo() { vmv.pause(); vmv.removeAttribute('src'); vmv.load(); vm.hidden = true; document.body.style.overflow = ''; }
  $('#vmClose').onclick = closeVideo; vm.addEventListener('click', (e) => { if (e.target === vm) closeVideo(); });
  addEventListener('keydown', (e) => {
    if (!vm.hidden) { if (e.key === 'Escape') closeVideo(); return; }
    if (!lb.hidden) { if (e.key === 'Escape') closeLB(); else if (e.key === 'ArrowLeft') stepLB(-1); else if (e.key === 'ArrowRight') stepLB(1); }
  });

  /* ================= section behaviours ================= */
  function initCases() {
    $$('.case').forEach((el) => {
      const p = C.work.projects[+el.dataset.i]; if (!p) return;
      const items = (p.gallery || []).map((g, k) => ({ src: src(g), cap: `${p.title} — ${k === 0 ? 'key art' : 'screen ' + k}` }));
      const media = $('.case-media', el);
      const open = (k) => items.length && openLB(items, k);
      media.addEventListener('click', () => open(Math.max(0, (p.gallery || []).findIndex((g) => src(g) === src(p.cover)))));
      media.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); media.click(); } });
      $$('.strip button', el).forEach((b) => b.addEventListener('click', () => open(+b.dataset.k)));
    });
  }

  function initReel() {
    const loop = $('#reelLoop'); if (!loop) return;
    const go = (e) => { e && e.preventDefault(); openVideo(C.hero.video, C.hero.poster); };
    $('#playReel').onclick = go; $('#heroReel .reel-frame').onclick = go;
    if (!reduced) { const io = new IntersectionObserver(([e]) => { e.isIntersecting ? loop.play().catch(() => {}) : loop.pause(); }, { threshold: .2 }); io.observe(loop); onClean(() => io.disconnect()); }
  }

  /* ---------- poster gallery, decree, parliament ---------- */
  function initVessa() {
    const v = C.vessa; if (!v.show) return;
    const film = $('.film-frame'); const playFilm = () => openVideo(v.film.video, v.film.poster);
    film.onclick = playFilm; film.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); playFilm(); } };

    const full = v.posters.map((p) => ({ html: `<div class="poster-big">${Vessa.poster({ ...p, w: 1200, h: 1600, grain: true })}</div>`, cap: `${p.caption} · ${p.serial}` }));
    $$('.poster').forEach((b) => {
      b.addEventListener('click', () => openLB(full, +b.dataset.i));
      if (false) { // 3D tilt disabled
        const art = $('.poster-art', b);
        b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; gsap.to(art, { rotateY: x * 14, rotateX: -y * 14, duration: .5, ease: 'power3.out', transformPerspective: 900 }); });
        b.addEventListener('pointerleave', () => gsap.to(art, { rotateY: 0, rotateX: 0, duration: .8, ease: 'elastic.out(1,.6)' }));
      }
    });
    const pio = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('paused', !e.isIntersecting)), { rootMargin: '100px' });
    $$('.poster, #dArt').forEach((n) => pio.observe(n)); onClean(() => pio.disconnect());

    /* decree generator */
    const dArt = $('#dArt'), dText = $('#dText'), dStyle = $('#dStyle'), dColor = $('#dColor');
    let seed = 21, serial = 'No. 321';
    const wrap = (t) => { const out = []; let cur = ''; t.toUpperCase().split(/\s+/).filter(Boolean).forEach((w) => { if ((cur + ' ' + w).trim().length > 13 && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }); if (cur) out.push(cur); return out.slice(0, 4); };
    const lines = () => dText.value.includes('\n') ? dText.value.toUpperCase().split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 4) : wrap(dText.value || ' ');
    const spec = (extra = {}) => ({ style: dStyle.value, lines: lines(), accent: dColor.value, seed, serial, w: 1200, h: 1600, ...extra });
    let tmr; const draw = () => { dArt.innerHTML = Vessa.poster(spec({ grain: false })); };
    [dText, dStyle, dColor].forEach((n) => n.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(draw, 120); }));
    $('#dRand').onclick = () => {
      const styles = Object.keys(Vessa.STYLES), cols = ['#b9462e', '#d89a2b', '#2f9aa8', '#c9a45c', '#7a9a52', '#9b5fb0'];
      dStyle.value = styles[Math.floor(Math.random() * styles.length)]; dColor.value = cols[Math.floor(Math.random() * cols.length)];
      seed = 1 + Math.floor(Math.random() * 90); serial = 'No. ' + String(100 + Math.floor(Math.random() * 899)); draw();
      if (anim) gsap.fromTo(dArt, { opacity: .2, y: 14 }, { opacity: 1, y: 0, duration: .5, ease: 'power3.out' });
    };
    $('#dSave').onclick = () => {
      const svg = Vessa.poster(spec({ animate: false, grain: true }));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + svg], { type: 'image/svg+xml' }));
      a.download = 'vessa-decree.svg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    seed = hash(dText.value) % 90 + 1; draw();

    /* parliament */
    const P = v.parliament.parties, N = P.reduce((a, p) => a + (+p.seats || 0), 0), need = +v.parliament.threshold || Math.floor(N / 2) + 1;
    const hemi = $('#hemi'), cx = 300, cy = 300, R = 285, rows = 7, inner = .42;
    const radii = Array.from({ length: rows }, (_, i) => inner + (1 - inner) * i / (rows - 1)), tr = radii.reduce((a, b) => a + b, 0);
    const counts = radii.map((r) => Math.round(N * r / tr)); counts[rows - 1] += N - counts.reduce((a, b) => a + b, 0);
    let seats = [];
    radii.forEach((r, ri) => { for (let i = 0; i < counts[ri]; i++) { const a = Math.PI * (1 - (counts[ri] === 1 ? .5 : i / (counts[ri] - 1))); seats.push({ x: cx + Math.cos(a) * r * R, y: cy - Math.sin(a) * r * R, a, ri }); } });
    seats.sort((p, q) => q.a - p.a || p.ri - q.ri);
    const sr = Math.min(11, (R * (1 - inner) / (rows - 1)) * .42);
    let k = 0; const owner = []; P.forEach((p, pi) => { for (let i = 0; i < p.seats; i++) owner[k++] = pi; });
    hemi.innerHTML = seats.map((s, i) => `<circle class="seat" data-p="${owner[i]}" cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${sr}" fill="${esc(P[owner[i]]?.color || '#888')}" style="transition-delay:${Math.round(i * 4)}ms"/>`).join('') +
      `<text x="${cx}" y="${cy - 8}" text-anchor="middle" class="hemi-n" id="hemiN">0</text><text x="${cx}" y="${cy + 22}" text-anchor="middle" class="hemi-l">COALITION SEATS</text>`;
    const chosen = new Set(P.length > 2 ? [0, 2] : [0]);
    $('#parties').innerHTML = P.map((p, i) => `<button type="button" class="party" data-i="${i}" aria-pressed="false" style="--c:${esc(p.color)}"><i></i><span><b>${esc(p.name)}</b><small>${p.seats} seats · ${esc(p.blurb)}</small></span></button>`).join('');
    $('#vTotal').textContent = N; $('#vTick').style.left = (need / N * 100) + '%';
    const num = { v: 0 };
    function update(first) {
      let sum = 0; chosen.forEach((i) => (sum += +P[i].seats));
      $$('#hemi .seat').forEach((c) => c.classList.toggle('on', chosen.has(+c.dataset.p)));
      $$('.party').forEach((b) => b.setAttribute('aria-pressed', chosen.has(+b.dataset.i)));
      const ok = sum >= need;
      $('#vMsg').textContent = !chosen.size ? 'pick a party to begin' : ok ? `government formed — ${sum - need} to spare` : `short by ${need - sum}`;
      $('#verdict').classList.toggle('ok', ok);
      $('#vFill').style.width = (sum / N * 100) + '%';
      if (anim) gsap.to(num, { v: sum, duration: first ? .01 : .8, ease: 'power2.out', onUpdate: () => { const t = Math.round(num.v); $('#vNum').textContent = t; $('#hemiN').textContent = t; } });
      else { $('#vNum').textContent = sum; $('#hemiN').textContent = sum; }
    }
    $$('.party').forEach((b) => {
      b.addEventListener('click', () => { const i = +b.dataset.i; chosen.has(i) ? chosen.delete(i) : chosen.add(i); update(); });
      b.addEventListener('pointerenter', () => hemi.classList.add('focus') || $$('#hemi .seat').forEach((c) => c.classList.toggle('hl', +c.dataset.p === +b.dataset.i)));
      b.addEventListener('pointerleave', () => { hemi.classList.remove('focus'); $$('#hemi .seat.hl').forEach((c) => c.classList.remove('hl')); });
    });
    update(true);
  }

  /* ---------- lab ---------- */
  function initLab() {
    if (!C.lab.show) return;
    const L = C.lab, stage = $('#gradeStage'), before = $('#gBefore'), after = $('#gAfter'), wrap = $('#gAfterWrap'), tint = $('#gTint'), handle = $('#gHandle');
    let pos = 50, gi = Math.min(1, L.grades.length - 1), si = 0;
    const setPos = (p) => { pos = Math.min(100, Math.max(0, p)); wrap.style.clipPath = `inset(0 0 0 ${pos}%)`; handle.style.left = pos + '%'; handle.setAttribute('aria-valuenow', Math.round(pos)); };
    function grade() { const g = L.grades[gi]; after.style.filter = g.filter || 'none'; tint.style.background = g.tint || 'none'; tint.style.mixBlendMode = g.blend || 'normal'; $('#gradeNote').textContent = g.note; $('#gTagR').textContent = g.name; $$('#gradeChips .chip').forEach((c, i) => c.setAttribute('aria-selected', i === gi)); }
    function source() { const s = L.sources[si]; before.src = after.src = src(s.image); $$('#gradeThumbs button').forEach((b, i) => b.setAttribute('aria-pressed', i === si)); }
    $('#gradeChips').innerHTML = L.grades.map((g, i) => `<button class="chip" type="button" role="tab" data-i="${i}">${esc(g.name)}</button>`).join('');
    $('#gradeThumbs').innerHTML = L.sources.map((s, i) => `<button type="button" data-i="${i}" aria-label="${esc(s.label)}" title="${esc(s.label)}"><img src="${esc(src(s.image))}" alt=""></button>`).join('');
    $$('#gradeChips .chip').forEach((b) => b.onclick = () => { gi = +b.dataset.i; grade(); if (anim) gsap.fromTo(after, { opacity: .5 }, { opacity: 1, duration: .5 }); });
    $$('#gradeThumbs button').forEach((b) => b.onclick = () => { si = +b.dataset.i; source(); });
    const from = (e) => { const r = stage.getBoundingClientRect(); setPos((e.clientX - r.left) / r.width * 100); };
    let drag = false;
    stage.onpointerdown = (e) => { drag = true; stage.setPointerCapture(e.pointerId); from(e); };
    stage.onpointermove = (e) => drag && from(e); stage.onpointerup = () => (drag = false);
    handle.onkeydown = (e) => { if (e.key === 'ArrowLeft') setPos(pos - 4); if (e.key === 'ArrowRight') setPos(pos + 4); };
    source(); grade(); setPos(50);
    if (anim) ScrollTrigger.create({ trigger: stage, start: 'top 75%', once: true, onEnter: () => { const o = { p: 92 }; gsap.to(o, { p: 8, duration: 1.4, ease: 'power3.inOut', onUpdate: () => setPos(o.p), onComplete: () => gsap.to(o, { p: 50, duration: 1, ease: 'power3.out', onUpdate: () => setPos(o.p) }) }); } });

    /* living illustration */
    const live = $('#live'), img = $('#liveImg'), cv = $('#liveCanvas'), ctx = cv.getContext('2d');
    let W = 0, H = 0, running = !reduced, userPaused = reduced, mx = 0, my = 0, tx = 0, ty = 0, t0 = performance.now(), raf = 0;
    const embers = [], haze = [];
    const resize = () => { const d = Math.min(2, devicePixelRatio || 1), r = live.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    const mkE = (init) => ({ x: Math.random() * W, y: init ? Math.random() * H : H + 10, r: .6 + Math.random() * 1.9, vy: 14 + Math.random() * 40, vx: (Math.random() - .5) * 14, ph: Math.random() * 6.28, life: .5 + Math.random() * .5 });
    const mkH = () => ({ x: Math.random() * W, y: H * (.35 + Math.random() * .6), r: 120 + Math.random() * 220, vx: 6 + Math.random() * 12, a: .05 + Math.random() * .07 });
    resize(); for (let i = 0; i < 70; i++) embers.push(mkE(true)); for (let i = 0; i < 7; i++) haze.push(mkH());
    addEventListener('resize', resize); onClean(() => removeEventListener('resize', resize));
    live.onpointermove = null; const _unused = (e) => { const r = live.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - .5; my = (e.clientY - r.top) / r.height - .5; };
    
    function frame(now) {
      raf = requestAnimationFrame(frame); if (!running) { t0 = now; return; }
      const dt = Math.min(.05, (now - t0) / 1000); t0 = now; tx += (mx - tx) * .06; ty += (my - ty) * .06;
      img.style.transform = `translate(${-tx * 22}px,${-ty * 16}px) scale(${1 + Math.sin(now / 3200) * .008})`;
      ctx.clearRect(0, 0, W, H);
      for (const h of haze) { h.x += h.vx * dt; if (h.x - h.r > W) h.x = -h.r; const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.r); g.addColorStop(0, `rgba(120,200,220,${h.a})`); g.addColorStop(1, 'rgba(120,200,220,0)'); ctx.fillStyle = g; ctx.fillRect(h.x - h.r, h.y - h.r, h.r * 2, h.r * 2); }
      for (let i = 0; i < embers.length; i++) { const e = embers[i]; e.y -= e.vy * dt; e.x += (e.vx + Math.sin(now / 700 + e.ph) * 10 - tx * 30) * dt; if (e.y < -10) embers[i] = mkE(false); const a = Math.min(1, e.y / (H * .35)) * e.life; const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 4); g.addColorStop(0, `rgba(190,240,235,${a})`); g.addColorStop(.4, `rgba(79,209,197,${a * .45})`); g.addColorStop(1, 'rgba(79,209,197,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 4, 0, 6.283); ctx.fill(); }
    }
    const vis = new IntersectionObserver(([e]) => { running = e.isIntersecting && !userPaused; }, { threshold: .1 }); vis.observe(live);
    const tg = $('#liveToggle'); tg.textContent = reduced ? 'Play' : 'Pause';
    tg.onclick = () => { userPaused = !userPaused; running = !userPaused; tg.textContent = userPaused ? 'Play' : 'Pause'; };
    raf = requestAnimationFrame(frame); onClean(() => { cancelAnimationFrame(raf); vis.disconnect(); });
  }

  /* ================= animation ================= */
  function initAnimations() {
    if (!anim) { $$('[data-count]').forEach((n) => (n.textContent = n.dataset.count)); return; }
    const st = ScrollTrigger;

    // hero entrance
    const tl = gsap.timeline({ defaults: { ease: 'power4.out' }, delay: inPreview || !C.loader.show ? 0 : 0 });
    tl.from('.hero-h .wi', { yPercent: 115, rotate: 3, duration: 1.1, stagger: .06 }, 0)
      .from('[data-hero=up]', { y: 28, opacity: 0, duration: .9, stagger: .09 }, .25)
      .from('.reel-frame', { clipPath: 'inset(100% 0% 0% 0%)', duration: 1.3, ease: 'power4.inOut' }, .15)
      .from('.reel-frame video', { scale: 1.35, duration: 1.8 }, .15)
      .from('.hero-reel figcaption', { opacity: 0, y: 12, duration: .8 }, 1);
    window.__heroTl = tl;
    gsap.to('.hero-reel video', { yPercent: 8, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero-copy', { y: -60, opacity: .2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 20%', scrub: true } });
    gsap.from('.scroll-hint i', { scaleY: 0, transformOrigin: 'top', repeat: -1, duration: 1.6, ease: 'power2.inOut', yoyo: false });

    // headings (word masks)
    $$('.split').forEach((h) => gsap.from($$('.wi', h), { yPercent: 112, rotate: 2, duration: 1, stagger: .045, ease: 'power4.out', scrollTrigger: { trigger: h, start: 'top 88%', once: true } }));
    $$('[data-fade]').forEach((n) => gsap.from(n, { y: 26, opacity: 0, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: n, start: 'top 92%', once: true } }));

    // stats count-up
    $$('[data-count]').forEach((n) => { const o = { v: 0 }, to = +n.dataset.count; gsap.to(o, { v: to, duration: 1.6, ease: 'power2.out', onUpdate: () => (n.textContent = Math.round(o.v)), scrollTrigger: { trigger: n, start: 'top 90%', once: true } }); });
    gsap.from('.stat', { y: 30, opacity: 0, stagger: .1, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: '.stats', start: 'top 88%', once: true } });

    // marquee reacts to scroll velocity
    const mq = $('.mq-track'); if (mq) { let x = 0, dir = -1; const w = () => mq.scrollWidth / 2; const tick = () => { x += dir * (.6 + Math.min(14, Math.abs(st.getAll().length ? (window.__vel || 0) : 0))); if (x <= -w()) x += w(); if (x > 0) x -= w(); mq.style.transform = `translate3d(${x}px,0,0)`; }; gsap.ticker.add(tick); onClean(() => gsap.ticker.remove(tick));
      st.create({ onUpdate: (self) => { window.__vel = self.getVelocity() / 600; dir = self.direction === 1 ? -1 : 1; gsap.to(window, { __vel: 0, duration: .8, overwrite: true }); } }); }

    // brief cards
    gsap.from('.brief-item', { y: 50, opacity: 0, duration: .9, stagger: { each: .08, grid: 'auto', from: 'start' }, ease: 'power3.out', scrollTrigger: { trigger: '.brief-grid', start: 'top 85%', once: true } });
    $$('.brief-item').forEach((c) => c.addEventListener('pointermove', (e) => { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); }));

    // case files
    $$('.case').forEach((el) => {
      const clip = $('.case-clip', el), img = $('img', clip);
      gsap.from(clip, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.4, ease: 'power4.inOut', scrollTrigger: { trigger: el, start: 'top 80%', once: true } });
      gsap.fromTo(img, { scale: 1.3 }, { scale: 1.08, duration: 1.8, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 80%', once: true } });
      gsap.to(img, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
      const b = $('.case-body', el);
      gsap.from([$('.case-no', b), $('h3', b), $('.case-kind', b), $('.case-brief', b), $('h4', b), ...$$('li', b), $('.tags', b), $('.palette', b), $('.strip', b)], { y: 26, opacity: 0, duration: .8, stagger: .07, ease: 'power3.out', scrollTrigger: { trigger: b, start: 'top 82%', once: true } });
      gsap.from($$('.palette i', b), { scaleX: 0, transformOrigin: 'left', duration: .8, stagger: .1, ease: 'power3.out', scrollTrigger: { trigger: b, start: 'top 70%', once: true } });
    });

    // vessa
    gsap.from('#vFilm', { y: 60, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '#vFilm', start: 'top 85%', once: true } });
    gsap.from('.poster', { y: 80, opacity: 0, rotate: () => gsap.utils.random(-4, 4), duration: 1, stagger: .12, ease: 'power3.out', scrollTrigger: { trigger: '#posters', start: 'top 85%', once: true } });
    gsap.from('.vcard', { y: 60, opacity: 0, duration: 1, stagger: .15, ease: 'power3.out', scrollTrigger: { trigger: '.vgrid', start: 'top 85%', once: true } });
    gsap.from('#hemi .seat', { scale: 0, transformOrigin: 'center', transformBox: 'fill-box', duration: .5, stagger: { each: .004, from: 'start' }, ease: 'back.out(2)', scrollTrigger: { trigger: '#hemi', start: 'top 85%', once: true } });
    gsap.from('.rule', { y: 30, opacity: 0, duration: .8, stagger: .1, ease: 'power3.out', scrollTrigger: { trigger: '.rules', start: 'top 88%', once: true } });
    const poster = $('#posters'); if (poster) gsap.to('.poster:nth-child(even)', { y: 36, ease: 'none', scrollTrigger: { trigger: poster, start: 'top bottom', end: 'bottom top', scrub: true } });

    // lab, tools, apply
    gsap.from('.lab-card', { y: 60, opacity: 0, duration: 1, stagger: .15, ease: 'power3.out', scrollTrigger: { trigger: '.lab-grid', start: 'top 85%', once: true } });
    gsap.from('.tool-group', { y: 30, opacity: 0, duration: .8, stagger: .1, ease: 'power3.out', scrollTrigger: { trigger: '.tools', start: 'top 88%', once: true } });
    gsap.from('.tool-group li', { x: -14, opacity: 0, duration: .5, stagger: .03, ease: 'power2.out', scrollTrigger: { trigger: '.tools', start: 'top 80%', once: true } });
    gsap.from('.apply-card', { y: 70, opacity: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: '.apply-card', start: 'top 88%', once: true } });

    // process: scrubbed line & active step
    const steps = $$('#steps li'); if (steps.length) {
      gsap.fromTo('.steps-line b', { scaleX: 0 }, { scaleX: 1, transformOrigin: 'left', ease: 'none', scrollTrigger: { trigger: '#steps', start: 'top 75%', end: 'bottom 55%', scrub: .4, onUpdate: (s) => steps.forEach((li, i) => li.classList.toggle('on', s.progress > (i + .2) / steps.length)) } });
      gsap.from(steps, { y: 40, opacity: 0, duration: .8, stagger: .12, ease: 'power3.out', scrollTrigger: { trigger: '#steps', start: 'top 85%', once: true } });
    }
    addEventListener('load', () => st.refresh());
    $$('img').forEach((i) => { if (!i.complete) i.addEventListener('load', () => st.refresh(), { once: true }); });
  }

  /* ================= global (mounted once) ================= */
  function initGlobal() {
    const nav = $('#nav'); let last = 0;
    addEventListener('scroll', () => { const y = scrollY; nav.classList.toggle('solid', y > 30); nav.classList.toggle('hide', y > last && y > 400); last = y; $('#progress').style.transform = `scaleX(${Math.min(1, y / Math.max(1, document.documentElement.scrollHeight - innerHeight))})`; }, { passive: true });
    return; // custom cursor + magnetic buttons removed: native cursor only
    const cur = $('#cursor'); document.body.classList.add('has-cursor');
    const qx = gsap.quickTo(cur, 'x', { duration: .35, ease: 'power3' }), qy = gsap.quickTo(cur, 'y', { duration: .35, ease: 'power3' });
    addEventListener('pointermove', (e) => { cur.classList.add('live'); qx(e.clientX); qy(e.clientY); });
    document.addEventListener('pointerover', (e) => { const t = e.target.closest('a,button,[role=button],.poster,.case-media,input,textarea,select,label'); cur.classList.toggle('hot', !!t); const lab = e.target.closest('.case-media,.poster,.film-frame,.reel-frame'); cur.classList.toggle('view', !!lab); });
    // magnetic buttons (delegated)
    document.addEventListener('pointermove', (e) => {
      $$('.magnetic').forEach((m) => { const r = m.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy), pull = Math.max(r.width, r.height) * .9; if (d < pull) gsap.to(m, { x: dx * .25, y: dy * .35, duration: .4, ease: 'power3.out' }); else if (m._m) { gsap.to(m, { x: 0, y: 0, duration: .7, ease: 'elastic.out(1,.5)' }); } m._m = d < pull; });
    });
  }

  function intro() {
    document.body.classList.remove('is-loading');
    if (!anim || inPreview || !C.loader.show) { $('#loader').style.display = 'none'; return Promise.resolve(); }
    const ld = $('#loader'); $('#ldWord').innerHTML = [...C.loader.word].map((c) => `<span>${esc(c)}</span>`).join(''); $('#ldSub').textContent = C.loader.sub;
    ld.style.display = 'grid';
    return new Promise((res) => {
      const tl = gsap.timeline({ onComplete: () => { ld.style.display = 'none'; res(); } });
      tl.from('#ldWord span', { yPercent: 110, opacity: 0, duration: .8, stagger: .07, ease: 'power4.out' })
        .from('.ld-line', { scaleX: 0, duration: .8, ease: 'power3.inOut' }, '-=.4')
        .from('#ldSub', { opacity: 0, y: 10, duration: .5 }, '-=.4')
        .to('#ldWord span', { yPercent: -110, opacity: 0, duration: .55, stagger: .04, ease: 'power3.in' }, '+=.35')
        .to(['.ld-line', '#ldSub'], { opacity: 0, duration: .3 }, '<')
        .to(ld, { clipPath: 'inset(0 0 100% 0)', duration: .9, ease: 'power4.inOut' }, '-=.1');
    });
  }

  /* ================= mount ================= */
  function unmount() {
    cleanups.forEach((f) => { try { f(); } catch {} }); cleanups = [];
    if (hasGsap) { ScrollTrigger.getAll().forEach((t) => t.kill()); gsap.globalTimeline.clear(); }
  }
  function mount(content, first) {
    unmount(); C = content;
    applyTheme(C.theme);
    document.title = C.site.title || C.site.brand; $('meta[name=description]')?.setAttribute('content', C.site.description || '');
    $('#nav').innerHTML = tplNav();
    $('#app').innerHTML = tplHero() + tplMarquee() + tplStats() + tplBrief() + tplWork() + tplVessa() + tplLab() + tplProcess() + tplTools() + tplApply();
    $('#foot').innerHTML = `<span>© 2026 ${esc(C.site.brand)}</span><span class="mono">${esc(C.site.footer)}</span>`;
    initReel(); initCases(); initVessa(); initLab();
    if (first) {
      const go = () => { initAnimations(); };
      if (anim && !inPreview && C.loader.show) { // hide hero until loader is done
        gsap.set(['.hero-h .wi', '[data-hero]', '.reel-frame'], { opacity: 0 });
        document.fonts?.ready.then(() => { }); intro().then(() => { gsap.set(['.hero-h .wi', '[data-hero]', '.reel-frame'], { clearProps: 'opacity' }); go(); });
      } else { intro(); go(); }
    } else initAnimations();
    if (location.hash && first) setTimeout(() => $(location.hash)?.scrollIntoView(), 50);
  }

  /* ================= boot ================= */
  async function load() {
    try { const r = await fetch('api/content', { cache: 'no-cache' }); if (!r.ok) throw 0; return await r.json(); }
    catch { return window.DEFAULT_CONTENT; }
  }
  if (hasGsap && /[?&]fast\b/.test(location.search)) { gsap.ticker.lagSmoothing(0); gsap.globalTimeline.timeScale(30); } // QA: fast-forward animations
  initGlobal();
  load().then((c) => mount(c, true));

  // live preview from the admin panel (same-origin iframe only)
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'content') return;
    const y = scrollY; mount(e.data.data, false); scrollTo(0, y);
  });
  // Smooth in-page anchors with offset for fixed nav handled by CSS scroll-padding.
})();
