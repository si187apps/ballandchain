// Share card renderer: ONE canvas renderer for the story (1080x1920) and the link preview (1200x630).
// card.html shows this canvas, the share sheet previews it and phones share its PNG, so preview = shared image.
// All art is same origin, so the canvas is never tainted and toBlob always works.
import { STORY, OG, chainGrid } from './card-core.js?v=25';

const C = { bg: '#07090F', bg2: '#0B0F1A', ink: '#E8ECF4', ink2: '#A9B2C4', ink3: '#78839A', cyan: '#19F0FF', gold: '#FFC93C', mag: '#FF2BD6', white: '#FFFFFF' };
const TONE = { gold: C.gold, cyan: C.cyan, snap: C.mag, dark: C.ink3 };
const GLOW = { gold: 'rgba(255,201,60,.55)', cyan: 'rgba(25,240,255,.55)', snap: 'rgba(255,43,214,.6)', dark: 'rgba(0,0,0,0)' };
const FONT = 'Archivo';
const ART = {
  bg: '/img/stadium_bg.jpg', simon: '/img/simon_cut.png', logo: '/img/channel_logo.jpg',
  link_gold: '/img/link_gold.png', link_cyan: '/img/link_cyan.png', link_snap: '/img/link_snap.png', link_dark: '/img/link_dark.png',
  side_gold: '/img/side_gold.png', side_cyan: '/img/side_cyan.png', side_dark: '/img/side_dark.png'
};

const img = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('art ' + src)); i.src = src; });
let artP = null;
export function loadArt() {
  if (!artP) artP = Promise.all(Object.entries(ART).map(([k, v]) => img(v).then(i => [k, i]))).then(Object.fromEntries);
  return artP;
}
// The variable font must be loaded for every weight we draw, or canvas silently falls back.
export async function loadFonts() {
  if (!document.fonts) return;
  await Promise.all([900, 800, 700, 600].flatMap(w => [`${w} 40px "${FONT}"`, `condensed ${w} 40px "${FONT}"`, `semi-condensed ${w} 40px "${FONT}"`].map(f => document.fonts.load(f, 'GW16 CHAIN 0123'))));
  await document.fonts.ready;
}

// ---- text ----
const STRETCH = { 75: 'condensed', 87: 'semi-condensed', 100: 'normal' };
function setFont(x, { size, weight = 900, stretch = 100, spacing = 0 }) {
  const st = STRETCH[stretch] || 'normal';
  if ('fontStretch' in x) { x.font = `${weight} ${size}px "${FONT}", system-ui, sans-serif`; x.fontStretch = st; }
  else x.font = `${st === 'normal' ? '' : st + ' '}${weight} ${size}px "${FONT}", system-ui, sans-serif`;
  if ('letterSpacing' in x) x.letterSpacing = spacing ? `${(spacing * size).toFixed(1)}px` : '0px';
}
// Shrinks the size until the text fits maxW. Returns the size used.
function fit(x, s, o) {
  let size = o.size;
  setFont(x, { ...o, size });
  while (o.maxW && size > 8 && x.measureText(s).width > o.maxW) { size -= 1; setFont(x, { ...o, size }); }
  return size;
}
const cap = (x) => x.measureText('H').actualBoundingBoxAscent || 0;
// Draws text with its top at y (cap height aligned), returns { w, h, size }.
function text(x, s, px, y, o) {
  x.save();
  const size = fit(x, s, o);
  x.textAlign = o.align || 'left'; x.textBaseline = 'alphabetic';
  const h = cap(x), w = x.measureText(s).width, by = y + h;
  if (o.hard) { x.fillStyle = '#000'; for (const [dx, dy] of [[0, o.hard], [o.hard * .75, o.hard * .75], [-o.hard * .75, o.hard * .75], [o.hard * .75, -o.hard * .5], [-o.hard * .75, -o.hard * .5]]) x.fillText(s, px + dx, by + dy); }
  if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = o.glowR || size * .35; x.fillStyle = o.color || C.ink; x.fillText(s, px, by); x.fillText(s, px, by); x.shadowBlur = 0; x.shadowColor = 'transparent'; }
  x.fillStyle = o.color || C.ink; x.fillText(s, px, by);
  x.restore();
  return { w, h, size };
}
function measure(x, s, o) { x.save(); const size = fit(x, s, o); const r = { w: x.measureText(s).width, h: cap(x), size }; x.restore(); return r; }

function rr(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }

// A pill with the same padding on all 4 sides around the cap height of its text.
function pill(x, s, X, Y, o) {
  const pad = o.pad, m = measure(x, s, o);
  const W = m.w + pad * 2 - (o.spacing ? o.spacing * m.size : 0), H = m.h + pad * 2;
  const left = o.align === 'center' ? X - W / 2 : o.align === 'right' ? X - W : X;
  x.save();
  rr(x, left, Y, W, H, o.r ?? 8);
  if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = o.glowR || 30; }
  x.fillStyle = o.fill || 'transparent'; x.fill();
  x.shadowBlur = 0;
  if (o.stroke) { x.lineWidth = o.lw || 3; x.strokeStyle = o.stroke; x.stroke(); }
  x.restore();
  text(x, s, left + pad, Y + pad, { ...o, size: m.size, align: 'left', glow: o.textGlow, maxW: 0 });
  return { x: left, y: Y, w: W, h: H };
}

// ---- art ----
function cover(x, im, X, Y, W, H, fx = .5, fy = .5) {
  const s = Math.max(W / im.width, H / im.height), w = im.width * s, h = im.height * s;
  x.drawImage(im, X + (W - w) * fx, Y + (H - h) * fy, w, h);
}
// Simon cutout faded out at the bottom, so the chain panel can sit over his jacket.
function simon(x, im, X, Y, H, fadeFrom = .62) {
  const W = H * im.width / im.height, o = document.createElement('canvas');
  o.width = Math.round(W); o.height = Math.round(H);
  const ox = o.getContext('2d');
  ox.drawImage(im, 0, 0, W, H);
  ox.globalCompositeOperation = 'destination-in';
  const g = ox.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#000'); g.addColorStop(fadeFrom, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ox.fillStyle = g; ox.fillRect(0, 0, W, H);
  // cyan rim light on his left edge: a soft glow drawn behind him
  x.save(); x.shadowColor = 'rgba(25,240,255,.35)'; x.shadowBlur = 60; x.drawImage(o, X, Y); x.restore();
  x.drawImage(o, X, Y);
}
function glowSpot(x, cx, cy, r, color) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2);
}
function neonLine(x, X1, Y, X2, color, w = 3) {
  x.save(); x.strokeStyle = color; x.lineWidth = w; x.lineCap = 'round'; x.shadowColor = color; x.shadowBlur = 18;
  x.beginPath(); x.moveTo(X1, Y); x.lineTo(X2, Y); x.stroke(); x.stroke(); x.restore();
}
function logo(x, im, X, Y, S) {
  x.save(); rr(x, X, Y, S, S, S * .2); x.clip();
  // the channel art has the wordmark at the bottom: zoom to the ball, like the site header does
  const z = 1.32; x.drawImage(im, X - S * (z - 1) / 2, Y - S * (z - 1) / 2 - S * .04 * z, S * z, S * z); x.restore();
  x.save(); rr(x, X, Y, S, S, S * .2); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.22)'; x.stroke(); x.restore();
}

// ---- the chain: straight rows of the real link art, the pick under every link ----
// Cell geometry mirrors the page: face 80% of the cell, connector 56.8% wide centred on the cell edge.
function chain(x, art, m, X, Y, W, o) {
  const n = m.legs.length, { perRow, rows } = chainGrid(n, o.maxRow);
  const cell = Math.min(o.cellMax, W / perRow), k = cell / 312;
  const faceW = cell * .8, faceH = faceW * 250 / 347;
  const lab = o.labels(k);
  const rowH = faceH + lab.h, gap = o.rowGap * k;
  for (let r = 0; r < rows; r++) {
    const idx = []; for (let i = r * perRow; i < Math.min(n, (r + 1) * perRow); i++) idx.push(i);
    const rowW = idx.length * cell, x0 = X + (W - rowW) / 2, y0 = Y + r * (rowH + gap);
    // light pool under the row
    idx.forEach((i, j) => glowSpot(x, x0 + cell * (j + .5), y0 + faceH / 2, cell * .62, GLOW[m.legs[i].tone].replace(/[\d.]+\)$/, '.22)')));
    idx.forEach((i, j) => {
      const L = m.legs[i], im = art['link_' + L.state], cx = x0 + cell * (j + .5);
      const ar = im.width / im.height, w = Math.min(faceW, faceH * ar), h = w / ar;
      x.save();
      if (L.state !== 'dark') { x.shadowColor = GLOW[L.tone]; x.shadowBlur = 34 * k; }
      if (L.state === 'gold') x.filter = 'saturate(.92) brightness(.9)';
      x.drawImage(im, cx - w / 2, y0 + (faceH - h) / 2, w, h);
      x.restore();
      o.label(x, L, cx, y0 + faceH, cell, k);
    });
    idx.slice(0, -1).forEach((i, j) => {
      const s = art['side_' + m.sides[i]], sw = cell * .568, sh = sw * s.height / s.width;
      x.save(); if (m.sides[i] === 'gold') x.filter = 'saturate(.92) brightness(.9)';
      x.drawImage(s, x0 + cell * (j + 1) - sw / 2, y0 + faceH / 2 - sh / 2, sw, sh); x.restore();
    });
  }
  return rows * rowH + (rows - 1) * gap;
}

// Labels under a link. Story: pick, fixture, state word, score or kick-off on its own line.
const CAPR = .74;
// Small cells (5+ links a row) keep a readable floor size and drop the fixture line.
const lf = k => ({ f: Math.max(k, .64), fx: k >= .7 });
const storyLabels = k => { const { f, fx } = lf(k); return { h: (24 + 50 * CAPR + (fx ? 14 + 24 * CAPR : 0) + 22 + 36 * CAPR + 12 + 30 * CAPR) * f }; };
function storyLabel(x, L, cx, y, cell, k) {
  const dark = L.state === 'dark', w = cell - 16 * k, { f, fx } = lf(k);
  let t = y + 24 * f;
  text(x, L.pick, cx, t, { size: 50 * f, weight: 900, stretch: 75, align: 'center', maxW: w, color: dark ? C.ink2 : C.white, hard: 3 * f });
  t += 50 * f * CAPR;
  if (fx) { t += 14 * f; text(x, L.fixture, cx, t, { size: 24 * f, weight: 700, stretch: 87, spacing: .06, align: 'center', maxW: w, color: C.ink3 }); t += 24 * f * CAPR; }
  t += 22 * f;
  text(x, L.word, cx, t, { size: 36 * f, weight: 900, stretch: 87, spacing: .08, align: 'center', maxW: w, color: TONE[L.tone], glow: dark ? null : GLOW[L.tone], glowR: 16 * f });
  t += 36 * f * CAPR + 12 * f;
  text(x, L.line, cx, t, { size: 30 * f, weight: 700, stretch: 87, spacing: .04, align: 'center', maxW: w, color: C.ink });
}
// Link preview: pick, then state word and score on one line.
const ogLabels = k => ({ h: (20 + 44 * CAPR + 18 + 30 * CAPR) * k });
function ogLabel(x, L, cx, y, cell, k) {
  const dark = L.state === 'dark', w = cell - 12 * k;
  text(x, L.pick, cx, y + 20 * k, { size: 44 * k, weight: 900, stretch: 75, align: 'center', maxW: w, color: dark ? C.ink2 : C.white, hard: 3 * k });
  const a = `${L.word}`, b = `  ${L.line}`, y2 = y + (20 + 44 * CAPR + 18) * k;
  const fa = { size: 30 * k, weight: 900, stretch: 87, spacing: .06, color: TONE[L.tone] }, fb = { size: 30 * k, weight: 700, stretch: 87, color: C.ink };
  let ma = measure(x, a, fa), mb = measure(x, b, fb);
  const s = Math.min(1, w / (ma.w + mb.w));
  if (s < 1) { fa.size *= s; fb.size *= s; ma = measure(x, a, fa); mb = measure(x, b, fb); }
  const x0 = cx - (ma.w + mb.w) / 2;
  text(x, a, x0, y2, { ...fa, glow: dark ? null : GLOW[L.tone], glowR: 12 * k });
  text(x, b, x0 + ma.w, y2 + (ma.h - mb.h), fb);
}

// The season record strip: 4 cells, coloured top edge like the record page.
function recordStrip(x, m, X, Y, W, H, o) {
  const r = m.record, cells = [[`${r.right}/${r.graded}`, 'RIGHT RESULTS', C.cyan], [String(r.exact), 'EXACT SCORES', C.gold], [String(r.miss), 'MISSED', C.mag], [r.vsHome, 'VS HOME SIDE', C.ink2]];
  const cw = W / cells.length;
  x.save(); rr(x, X, Y, W, H, 10); x.fillStyle = 'rgba(11,15,26,.9)'; x.fill(); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.12)'; x.stroke(); x.restore();
  cells.forEach(([n, l, col], i) => {
    const cx = X + cw * (i + .5);
    x.save(); x.beginPath(); x.rect(X + cw * i, Y, cw, H); x.clip(); rr(x, X, Y, W, H, 10); x.clip();
    x.fillStyle = col; x.shadowColor = col; x.shadowBlur = 14; x.fillRect(X + cw * i + 1, Y, cw - 2, o.edge); x.restore();
    if (i) { x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(X + cw * i - 1, Y + o.edge, 2, H - o.edge); }
    const nm = measure(x, n, { size: o.num, weight: 900, stretch: 75 }), lm = measure(x, l, { size: o.lab, weight: 800, stretch: 87, spacing: .08, maxW: cw - 24 });
    const block = nm.h + o.gap + lm.h, top = Y + o.edge + (H - o.edge - block) / 2;
    text(x, n, cx, top, { size: o.num, weight: 900, stretch: 75, align: 'center', color: C.white });
    text(x, l, cx, top + nm.h + o.gap, { size: o.lab, weight: 800, stretch: 87, spacing: .08, align: 'center', maxW: cw - 24, color: C.ink2 });
  });
}

function background(x, art, W, H, fy) {
  x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
  x.save(); x.globalAlpha = .9; cover(x, art.bg, 0, 0, W, H, .5, fy); x.restore();
}
// Panel with the cyan top edge, like "our chain" on the page.
function panel(x, X, Y, W, H, r) {
  x.save(); rr(x, X, Y, W, H, r); x.fillStyle = 'rgba(9,12,21,.9)'; x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 40; x.fill(); x.restore();
  x.save(); rr(x, X, Y, W, H, r); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.14)'; x.stroke(); x.restore();
  neonLine(x, X + r, Y + 1.5, X + W - r, C.cyan, 4);
}
const statusTone = m => TONE[m.status.kind === 'gold' ? 'gold' : m.status.kind === 'snap' ? 'snap' : 'cyan'];
const statusFill = m => ({ gold: 'rgba(255,201,60,.1)', snap: 'rgba(255,43,214,.1)' }[m.status.kind] || 'rgba(25,240,255,.08)');

// ---- story 1080 x 1920: everything important sits between y 250 and y 1620 ----
export function drawStory(x, m, art) {
  const { w: W, h: H } = STORY, top = STORY.safeTop, bottom = H - STORY.safeBottom, P = 64, bg = art.bg;
  x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
  // the neon stadium roof fills the top, the neon pitch fills the floor under the safe zone
  x.save(); x.globalAlpha = .95; x.drawImage(bg, 0, 0, bg.width, 470, -300, -40, 1680, 574); x.restore();
  x.save(); x.globalAlpha = .9; x.drawImage(bg, 140, 425, bg.width - 280, 230, -60, H - 330, W + 120, 360); x.restore();
  let g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(7,9,15,.05)'); g.addColorStop(.1, 'rgba(7,9,15,.25)'); g.addColorStop(.2, 'rgba(7,9,15,.7)'); g.addColorStop(.3, 'rgba(7,9,15,.97)');
  g.addColorStop(.74, 'rgba(7,9,15,.97)'); g.addColorStop(.83, 'rgba(7,9,15,.75)'); g.addColorStop(.88, 'rgba(7,9,15,.2)'); g.addColorStop(1, 'rgba(7,9,15,.1)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  glowSpot(x, 140, 640, 560, 'rgba(25,240,255,.14)');
  glowSpot(x, 1000, 1480, 600, 'rgba(255,43,214,.16)');
  glowSpot(x, 900, 560, 420, 'rgba(255,43,214,.1)');

  // size the chain panel first: everything above flexes around it
  const pX = 40, pW = W - 80, pad = 32, headH = 40, headGap = 30;
  const grid = chainGrid(m.legs.length, 4), chainW = pW - pad * 2;
  const ctaH = 104 * CAPR + 28 + 30 * CAPR + 32;          // CTA line + url pill
  const ctaY = bottom - ctaH;
  const recH = 150, recY = ctaY - 44 - recH;
  const capY = recY - 26 - 26 * CAPR;
  // the title keeps at least 300px: shrink the links until the panel fits under it
  const hOf = c => grid.rows * (c * .8 * 250 / 347 + storyLabels(c / 312).h) + (grid.rows - 1) * 30 * c / 312;
  const maxChain = capY - 36 - (top + 136 + (grid.rows > 1 ? 190 : 300)) - (pad * 2 + headH + headGap);
  let cell = Math.min(300, chainW / grid.perRow);
  while (cell > 80 && hOf(cell) > maxChain) cell -= 2;
  const chainH = hOf(cell);
  const panelH = pad + headH + headGap + chainH + pad;
  const pY = capY - 36 - panelH;

  // header
  logo(x, art.logo, P, top + 6, 96);
  text(x, 'BALL AND CHAIN', P + 120, top + 22, { size: 42, weight: 900, stretch: 75, spacing: .14, color: C.white, hard: 2 });
  text(x, 'OUR CALLS, GRADED IN PUBLIC', P + 120, top + 22 + 42 * CAPR + 18, { size: 24, weight: 700, stretch: 87, spacing: .12, color: C.ink });

  // Simon: right of the title, his jacket runs under the chain panel
  const sTop = top + 10, sH = pY + 160 - sTop;
  simon(x, art.simon, W - sH * art.simon.width / art.simon.height + 90, sTop, sH, .72);

  // title: GW16 in cyan neon, then whose chain
  const tTop = top + 136, room = pY - 40 - tTop;
  const gwS = Math.max(110, Math.min(270, room * .64)), whoS = Math.max(60, Math.min(120, room * .28));
  const t1 = text(x, m.title, P - 6, tTop, { size: gwS, weight: 900, stretch: 75, color: C.cyan, glow: 'rgba(25,240,255,.75)', glowR: 50, hard: 6 });
  const t2y = tTop + t1.h + gwS * .17, t2 = text(x, m.who, P, t2y, { size: whoS, weight: 900, stretch: 75, color: C.white, hard: 5, maxW: 560 });
  const ry = t2y + t2.h + Math.max(26, (pY - (t2y + t2.h) - 30 * CAPR) / 2 - 6);
  if (ry + 30 * CAPR < pY - 20) {
    neonLine(x, P, ry + 15 * CAPR, P + 36, C.mag, 4);
    text(x, m.rule, P + 54, ry, { size: 30, weight: 800, stretch: 87, spacing: .1, color: C.ink, hard: 2, maxW: 560 });
  }

  // chain panel
  panel(x, pX, pY, pW, panelH, 14);
  text(x, m.label, pX + pad, pY + pad + 8, { size: 28, weight: 800, spacing: .14, color: C.white });
  const kc = statusTone(m);
  pill(x, m.status.txt, pX + pW - pad, pY + pad - 4, { size: 26, weight: 900, spacing: .08, pad: 14, align: 'right', color: kc, fill: statusFill(m), stroke: kc, lw: 2, r: 6, maxW: pW - pad * 2 - 360 });
  chain(x, art, m, pX + pad, pY + pad + headH + headGap, chainW, { cellMax: cell, maxRow: 4, rowGap: 30, labels: storyLabels, label: storyLabel });

  // season record
  text(x, m.record.head, W / 2, capY, { size: 26, weight: 800, stretch: 87, spacing: .14, align: 'center', color: C.ink2, maxW: W - 2 * P });
  recordStrip(x, m, pX, recY, pW, recH, { edge: 5, num: 78, lab: 22, gap: 20 });

  // CTA
  text(x, m.cta, W / 2, ctaY, { size: 104, weight: 900, stretch: 75, align: 'center', color: C.white, hard: 6, glow: 'rgba(255,43,214,.6)', glowR: 44, maxW: W - 2 * P });
  pill(x, m.url.toUpperCase(), W / 2, ctaY + 104 * CAPR + 28, { size: 30, weight: 900, stretch: 87, spacing: .1, pad: 16, align: 'center', color: '#03181B', fill: C.cyan, glow: 'rgba(25,240,255,.65)', glowR: 40, r: 8 });
}

// ---- link preview 1200 x 630 ----
export function drawOg(x, m, art) {
  const { w: W, h: H } = OG, P = 48;
  background(x, art, W, H, .35);
  let g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, 'rgba(7,9,15,.95)'); g.addColorStop(.5, 'rgba(7,9,15,.82)'); g.addColorStop(1, 'rgba(7,9,15,.15)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  glowSpot(x, 1010, 560, 380, 'rgba(255,43,214,.2)');
  glowSpot(x, 180, 140, 380, 'rgba(25,240,255,.12)');
  simon(x, art.simon, W - 460, 16, 640, .78);
  g = x.createLinearGradient(0, H - 200, 0, H); g.addColorStop(0, 'rgba(7,9,15,0)'); g.addColorStop(1, 'rgba(7,9,15,.94)');
  x.fillStyle = g; x.fillRect(720, H - 200, W - 720, 200);

  logo(x, art.logo, P, 32, 60);
  text(x, 'BALL AND CHAIN', P + 76, 46, { size: 28, weight: 900, stretch: 75, spacing: .14, color: C.white });
  text(x, 'OUR CALLS, GRADED IN PUBLIC', P + 76, 46 + 28 * CAPR + 12, { size: 16, weight: 700, stretch: 87, spacing: .12, color: C.ink });

  const tY = 116, t = text(x, m.title, P - 3, tY, { size: 104, weight: 900, stretch: 75, color: C.cyan, glow: 'rgba(25,240,255,.75)', glowR: 30, hard: 4 });
  text(x, m.who, P + t.w + 20, tY + t.h - 56 * CAPR, { size: 56, weight: 900, stretch: 75, color: C.white, hard: 3, maxW: 330 });

  // chain panel with its status, then the record strip
  const pX = P - 16, pW = 692, pad = 18, headH = 30, recH = 78, bottomPad = 30;
  const recY = H - bottomPad - recH, pY = tY + t.h + 26, pH = recY - 16 - pY;
  panel(x, pX, pY, pW, pH, 10);
  text(x, m.label, pX + pad, pY + pad + 4, { size: 17, weight: 800, spacing: .14, color: C.white });
  const kc = statusTone(m);
  pill(x, m.status.txt, pX + pW - pad, pY + pad - 4, { size: 16, weight: 900, spacing: .08, pad: 9, align: 'right', color: kc, fill: statusFill(m), stroke: kc, lw: 1.5, r: 5, maxW: 340 });
  const grid = chainGrid(m.legs.length, 5), avail = pH - pad * 2 - headH - 6, cw = pW - pad * 2;
  // largest cell that fits both the width and the height left in the panel
  let cell = Math.min(214, cw / grid.perRow);
  const hOf = c => grid.rows * (c * .8 * 250 / 347 + ogLabels(c / 312).h) + (grid.rows - 1) * 14 * c / 312;
  while (cell > 60 && hOf(cell) > avail) cell -= 2;
  const ch = hOf(cell), cy = pY + pad + headH + 6 + (avail - ch) / 2;
  chain(x, art, m, pX + pad, cy, cw, { cellMax: cell, maxRow: 5, rowGap: 14, labels: ogLabels, label: ogLabel });
  recordStrip(x, m, pX, recY, pW, recH, { edge: 4, num: 36, lab: 13, gap: 10 });

  // CTA, bottom right over the floor
  text(x, m.cta, W - P, H - 124, { maxW: W - P - 760, size: 62, weight: 900, stretch: 75, align: 'right', color: C.white, hard: 4, glow: 'rgba(255,43,214,.6)', glowR: 26 });
  pill(x, m.url.toUpperCase(), W - P, H - bottomPad - 17 - 22, { size: 17, weight: 900, stretch: 87, spacing: .1, pad: 11, align: 'right', color: '#03181B', fill: C.cyan, glow: 'rgba(25,240,255,.55)', glowR: 22, r: 6 });
}

// Draws a card and returns the canvas. fmt: 'story' | 'og'.
export async function renderCard(fmt, model) {
  const [art] = await Promise.all([loadArt(), loadFonts()]);
  const S = fmt === 'story' ? STORY : OG, cv = document.createElement('canvas');
  cv.width = S.w; cv.height = S.h;
  const x = cv.getContext('2d');
  (fmt === 'story' ? drawStory : drawOg)(x, model, art);
  return cv;
}
export const toPng = cv => new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('png'))), 'image/png'));
