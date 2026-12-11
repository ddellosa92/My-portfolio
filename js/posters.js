/* VESSA poster engine — original procedural art by Yankee.
   Vessa.poster({style, lines, accent, ink, paper, w, h, seed, animate, tag, serial}) -> SVG string
   Styles: rays (Order) · skyline (Progress) · crowd (Unity) · eye (Vigil) · wheat (Harvest) */
(function (g) {
  const rng = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f = (n) => +n.toFixed(2);

  const STYLES = {
    rays: 'Order — sunburst & emblem',
    skyline: 'Progress — rising city',
    crowd: 'Unity — the assembled people',
    eye: 'Vigil — the watching state',
    wheat: 'Harvest — wreath & gear',
  };

  function star(cx, cy, R, r, n = 5, rot = -90) {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
      const a = ((rot + (i * 180) / n) * Math.PI) / 180, rr = i % 2 ? r : R;
      d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * rr) + ' ' + f(cy + Math.sin(a) * rr);
    }
    return d + 'Z';
  }

  /* ---------- artwork layers (return svg fragments) ---------- */
  function rays({ w, h, accent, ink, paper }) {
    const cx = w / 2, cy = h * 0.43, R = Math.hypot(w, h), n = 28;
    let wedges = '';
    for (let i = 0; i < n; i += 2) {
      const a0 = (i / n) * 360, a1 = ((i + 1) / n) * 360, p = (a) => [cx + Math.cos((a * Math.PI) / 180) * R, cy + Math.sin((a * Math.PI) / 180) * R];
      const [x0, y0] = p(a0), [x1, y1] = p(a1);
      wedges += `<path d="M${cx} ${cy}L${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}Z"/>`;
    }
    const s = Math.min(w, h);
    return `<g class="spin" style="transform-origin:${cx}px ${cy}px"><g fill="${accent}" opacity=".9">${wedges}</g></g>
      <circle cx="${cx}" cy="${cy}" r="${s * 0.3}" fill="${paper}"/>
      <circle cx="${cx}" cy="${cy}" r="${s * 0.3}" fill="none" stroke="${ink}" stroke-width="${s * 0.012}"/>
      <circle cx="${cx}" cy="${cy}" r="${s * 0.25}" fill="none" stroke="${ink}" stroke-width="${s * 0.004}" stroke-dasharray="${s * 0.012} ${s * 0.01}"/>
      <path d="${star(cx, cy, s * 0.2, s * 0.085)}" fill="${accent}" stroke="${ink}" stroke-width="${s * 0.008}" stroke-linejoin="round" class="pulse" style="transform-origin:${cx}px ${cy}px"/>
      <g stroke="${ink}" stroke-width="${s * 0.006}" fill="none"><path d="M${cx - s * 0.16} ${cy + s * 0.2}Q${cx} ${cy + s * 0.26} ${cx + s * 0.16} ${cy + s * 0.2}"/></g>`;
  }

  function skyline({ w, h, accent, ink, paper, seed }) {
    const r = rng(seed), s = Math.min(w, h), cx = w / 2, base = h * 0.6;
    let dots = '', bld = '', win = '';
    const sunR = s * 0.34, sy = base - s * 0.12;
    const pid = 'ht' + seed;
    const cols = Math.ceil(w / (s * 0.055)), bw = w / cols;
    for (let i = 0; i < cols; i++) {
      const hh = s * (0.08 + r() * 0.34) * (1 - Math.abs(i - cols / 2) / cols * 0.6), x = i * bw;
      bld += `<rect x="${f(x)}" y="${f(base - hh)}" width="${f(bw + 0.6)}" height="${f(hh + h)}" fill="${ink}"/>`;
      if (r() > 0.6) bld += `<rect x="${f(x + bw * 0.4)}" y="${f(base - hh - s * 0.05)}" width="${f(bw * 0.2)}" height="${f(s * 0.05)}" fill="${ink}"/>`;
      for (let y = base - hh + s * 0.02; y < base - s * 0.01; y += s * 0.03) if (r() > 0.55) win += `<rect x="${f(x + bw * 0.3)}" y="${f(y)}" width="${f(bw * 0.4)}" height="${f(s * 0.012)}" fill="${paper}" class="tw" style="animation-delay:${f(r() * 4)}s"/>`;
    }
    return `<defs><pattern id="${pid}" width="${s * 0.018}" height="${s * 0.018}" patternUnits="userSpaceOnUse"><circle cx="${s * 0.009}" cy="${s * 0.009}" r="${s * 0.0075}" fill="${accent}"/></pattern></defs>
      <g class="rise"><circle cx="${cx}" cy="${sy}" r="${sunR}" fill="${accent}"/><circle cx="${cx}" cy="${sy}" r="${sunR * 1.25}" fill="url(#${pid})" opacity=".55"/></g>
      ${bld}${win}
      <rect x="0" y="${base + s * 0.02}" width="${w}" height="${s * 0.01}" fill="${accent}"/>`;
  }

  function crowd({ w, h, accent, ink, paper, seed }) {
    const r = rng(seed), s = Math.min(w, h);
    let out = `<g fill="${accent}" opacity=".95"><rect x="${w * 0.12}" y="${h * 0.12}" width="${w * 0.76}" height="${s * 0.11}"/><path d="M${w * 0.12} ${h * 0.12}l${-s * 0.03} ${s * 0.055}l${s * 0.03} ${s * 0.055}Z M${w * 0.88} ${h * 0.12}l${s * 0.03} ${s * 0.055}l${-s * 0.03} ${s * 0.055}Z"/></g>
      <path d="${star(w / 2, h * 0.12 + s * 0.055, s * 0.07, s * 0.03)}" fill="${paper}"/>`;
    const rows = 7;
    for (let k = 0; k < rows; k++) {
      const y = h * 0.4 + k * (h * 0.075), sc = 0.55 + k * 0.17, n = Math.round(6 + k * 2.2), gap = w / n;
      for (let i = 0; i < n + 1; i++) {
        const x = i * gap + (k % 2 ? gap / 2 : 0) - gap * 0.1, hr = s * 0.026 * sc, bw = s * 0.07 * sc, up = r() > 0.72;
        out += `<g class="bob" style="animation-delay:${f(r() * 2)}s;animation-duration:${f(1.6 + r())}s"><circle cx="${f(x)}" cy="${f(y - hr * 2.2)}" r="${f(hr)}" fill="${paper}" opacity=".82"/>
          <path d="M${f(x - bw / 2)} ${f(y + bw * 1.25)}V${f(y + hr * 0.4)}Q${f(x)} ${f(y - hr * 1.2)} ${f(x + bw / 2)} ${f(y + hr * 0.4)}V${f(y + bw * 1.25)}Z" fill="${paper}" opacity=".82"/>
          ${up ? `<path d="M${f(x + bw * 0.3)} ${f(y + hr * 0.2)}L${f(x + bw * 0.55)} ${f(y - hr * 4)}" stroke="${paper}" stroke-width="${f(hr * 0.8)}" stroke-linecap="round"/>` : ''}</g>`;
      }
      out += `<rect x="0" y="${f(y + hr(sc, s))}" width="${w}" height="${s * 0.004}" fill="${paper}" opacity=".25"/>`;
    }
    function hr(sc, s) { return s * 0.04 * sc; }
    return out;
  }

  function eye({ w, h, accent, ink, paper, seed }) {
    const cx = w / 2, cy = h * 0.42, s = Math.min(w, h), ew = s * 0.46, eh = s * 0.2, r = rng(seed);
    let lines = '';
    for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2, r0 = s * 0.075, r1 = s * (0.16 + r() * 0.04); lines += `M${f(cx + Math.cos(a) * r0)} ${f(cy + Math.sin(a) * r0)}L${f(cx + Math.cos(a) * r1)} ${f(cy + Math.sin(a) * r1)}`; }
    let beams = '';
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; beams += `<path d="M${cx} ${cy}L${f(cx + Math.cos(a) * Math.hypot(w, h))} ${f(cy + Math.sin(a) * Math.hypot(w, h))}" stroke="${accent}" stroke-width="${s * 0.0035}" opacity=".35"/>`; }
    return `${beams}
      <path d="M${cx - s * 0.36} ${cy + s * 0.34}L${cx} ${cy - s * 0.34}L${cx + s * 0.36} ${cy + s * 0.34}Z" fill="none" stroke="${paper}" stroke-width="${s * 0.008}" opacity=".7"/>
      <g class="blink" style="transform-origin:${cx}px ${cy}px">
        <path d="M${cx - ew} ${cy}Q${cx} ${cy - eh * 2} ${cx + ew} ${cy}Q${cx} ${cy + eh * 2} ${cx - ew} ${cy}Z" fill="${paper}" stroke="${ink}" stroke-width="${s * 0.01}"/>
        <circle cx="${cx}" cy="${cy}" r="${s * 0.16}" fill="${accent}"/>
        <path d="${lines}" stroke="${ink}" stroke-width="${s * 0.0035}" fill="none" opacity=".75"/>
        <circle cx="${cx}" cy="${cy}" r="${s * 0.07}" fill="${ink}" class="pulse" style="transform-origin:${cx}px ${cy}px"/>
        <circle cx="${cx - s * 0.03}" cy="${cy - s * 0.03}" r="${s * 0.014}" fill="${paper}"/>
      </g>`;
  }

  function wheat({ w, h, accent, ink, paper }) {
    const cx = w / 2, cy = h * 0.41, s = Math.min(w, h), R = s * 0.27;
    let ears = '';
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.62 + i * 0.075), ex = cx + side * Math.cos(a) * R * -1, ey = cy + Math.sin(a) * R * 1.05, rot = side * (-(i * 14) + 20);
        ears += `<g transform="translate(${f(ex)} ${f(ey)}) rotate(${f(rot + (side < 0 ? 0 : 0))})"><ellipse rx="${s * 0.018}" ry="${s * 0.05}" fill="${accent}" transform="rotate(${side * 28}) translate(0 ${-s * 0.02})"/><ellipse rx="${s * 0.018}" ry="${s * 0.05}" fill="${accent}" transform="rotate(${-side * 28}) translate(0 ${-s * 0.02})"/><ellipse rx="${s * 0.02}" ry="${s * 0.055}" fill="${accent}" transform="translate(0 ${-s * 0.06})"/></g>`;
      }
    }
    let teeth = '';
    for (let i = 0; i < 12; i++) teeth += `<rect x="${-s * 0.022}" y="${-s * 0.18}" width="${s * 0.044}" height="${s * 0.05}" rx="${s * 0.006}" transform="rotate(${i * 30})"/>`;
    return `<g class="wreath">${ears}</g>
      <g transform="translate(${cx} ${cy})"><g class="spin" fill="${paper}" stroke="${ink}" stroke-width="${s * 0.006}" style="transform-origin:0 0"><circle r="${s * 0.15}"/>${teeth}</g>
      <circle r="${s * 0.065}" fill="${accent}" stroke="${ink}" stroke-width="${s * 0.006}"/><circle r="${s * 0.022}" fill="${ink}"/></g>
      <path d="M${cx - R * 0.9} ${cy + R * 1.18}Q${cx} ${cy + R * 1.45} ${cx + R * 0.9} ${cy + R * 1.18}" stroke="${ink}" stroke-width="${s * 0.012}" fill="none"/>`;
  }

  const LAYERS = { rays, skyline, crowd, eye, wheat };

  function textFit(t, w, base, k = 0.6) { return Math.min(base, (w * 0.84) / (Math.max(t.length, 1) * k)); }

  function poster(o = {}) {
    const w = o.w || 1200, h = o.h || 1600, s = Math.min(w, h);
    const style = LAYERS[o.style] ? o.style : 'rays';
    const accent = o.accent || '#b9462e', ink = o.ink || '#17110d', paper = o.paper || '#eadfc6';
    const seed = o.seed || 7, lines = (o.lines && o.lines.length ? o.lines : ['ORDER', 'IS THE FIRST', 'FREEDOM']).slice(0, 4);
    const tag = o.tag || 'REPUBLIC OF VESSA  ·  MINISTRY OF PUBLIC SPIRIT', serial = o.serial || 'No. 047';
    const anim = o.animate !== false;
    const art = LAYERS[style]({ w, h, accent, ink, paper, seed });
    const land = w > h;
    const bandTop = land ? h * 0.7 : h * 0.67;
    const base = (land ? s * 0.072 : s * 0.115) * (lines.length >= 3 ? 0.86 : 1);
    const textY0 = bandTop + base * 1.2;
    let txt = '';
    lines.forEach((ln, i) => {
      const fs = textFit(ln, w, i === lines.length - 1 ? base * 1.25 : base, 0.64);
      txt += `<text x="${w / 2}" y="${f(textY0 + i * base * 1.08 + (i ? base * 0.1 : 0))}" font-size="${f(fs)}" class="ph" text-anchor="middle" fill="${i === lines.length - 1 ? accent : paper}" style="animation-delay:${f(0.15 + i * 0.12)}s">${esc(ln)}</text>`;
    });
    const uid = 'p' + seed + style;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(lines.join(' '))} — propaganda poster, ${esc(STYLES[style])}">
<defs><filter id="gr${uid}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="${seed}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .5 0"/></filter>
<radialGradient id="vg${uid}" cx="50%" cy="50%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
<style>.ph{font-family:'Fraunces',Georgia,serif;font-weight:800;letter-spacing:.02em}.mn{font-family:'IBM Plex Mono',Consolas,monospace;letter-spacing:.22em}
${anim ? `.spin{animation:sp 60s linear infinite}.pulse{animation:pu 3.2s ease-in-out infinite}.rise{animation:ri 5s ease-out both}.bob{animation:bo 2s ease-in-out infinite alternate}.tw{animation:tw 3.5s ease-in-out infinite}.blink{animation:bl 6s infinite}.wreath{animation:pu 6s ease-in-out infinite;transform-origin:50% 50%}.ph{animation:ph .9s cubic-bezier(.2,.8,.2,1) both}
@keyframes sp{to{transform:rotate(360deg)}}@keyframes pu{50%{transform:scale(1.06)}}@keyframes ri{from{transform:translateY(${s * 0.2}px)}}@keyframes bo{to{transform:translateY(-${s * 0.008}px)}}@keyframes tw{50%{opacity:.15}}@keyframes bl{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.06)}}@keyframes ph{from{opacity:0;transform:translateY(${s * 0.03}px)}}` : ''}</style></defs>
<rect width="${w}" height="${h}" fill="${ink}"/>
<rect width="${w}" height="${h}" fill="${paper}" opacity=".055"/>
${art}
<rect width="${w}" height="${h}" fill="url(#vg${uid})"/>
<rect x="${s * 0.03}" y="${s * 0.03}" width="${w - s * 0.06}" height="${h - s * 0.06}" fill="none" stroke="${paper}" stroke-width="${s * 0.004}" opacity=".85"/>
<rect x="${s * 0.042}" y="${s * 0.042}" width="${w - s * 0.084}" height="${h - s * 0.084}" fill="none" stroke="${accent}" stroke-width="${s * 0.0018}"/>
<text x="${w / 2}" y="${s * 0.085}" text-anchor="middle" font-size="${s * 0.0155}" class="mn" fill="${paper}" opacity=".85">${esc(tag)}</text>
<rect x="${s * 0.042}" y="${bandTop}" width="${w - s * 0.084}" height="${h - bandTop - s * 0.042}" fill="${ink}" opacity=".9"/><rect x="${s * 0.042}" y="${bandTop}" width="${w - s * 0.084}" height="${s * 0.006}" fill="${accent}"/>
${txt}
<text x="${s * 0.06}" y="${h - s * 0.058}" font-size="${s * 0.0135}" class="mn" fill="${paper}" opacity=".7">${esc(serial)}</text>
<text x="${w - s * 0.06}" y="${h - s * 0.058}" font-size="${s * 0.0135}" class="mn" fill="${paper}" opacity=".7" text-anchor="end">PRINTED BY THE STATE</text>
${o.grain === false ? "" : `<rect width="${w}" height="${h}" filter="url(#gr${uid})" opacity=".55" style="mix-blend-mode:overlay"/>`}
</svg>`;
  }

  g.Vessa = { poster, STYLES };
})(window);
