import './install.js?v=32';
import { TEAM } from './core.js?v=32';
import { AI_URL, isDifferential, actualFor, runningScore, phase, samePlayer, simonWeek,
  IOS_URL, PLAY_URL, deviceStore, isCoachFile, probeGws, pickWeeks, captainSlots, lastWeek, simonLast,
  resultsFor, applyResults, gradePick, VERDICT_WORD, summarisePicks, applyExclusions } from './coach-core.js?v=32';
const $ = id => document.getElementById(id);
const BASE = '/';
const YT_VIDEOS = 'https://www.youtube.com/@BallandChain187/videos';
const tz = { timeZone: 'Europe/London' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const when = iso => { const d = new Date(iso); return `${d.toLocaleDateString('en-GB', { ...tz, weekday:'short', day:'numeric', month:'short' })} ${d.toLocaleTimeString('en-GB', { ...tz, hour:'2-digit', minute:'2-digit' })}`; };
const pct = n => `${Number(n).toFixed(1)}%`;
const pts = n => Number(n).toFixed(1);
const has = v => typeof v === 'number' && Number.isFinite(v);
const disc = code => `<span class="disc" style="--tc:${(TEAM[code] || ['', '#78839A'])[1]}" aria-hidden="true">${esc(code || '')}</span>`;

// ---- store links follow the visitor's device: iPhone/iPad = App Store, Android = Play, desktop = both ----
const STORE = deviceStore(navigator.userAgent, navigator.platform, navigator.maxTouchPoints || 0);
document.documentElement.dataset.store = STORE;
document.querySelectorAll('[data-store]').forEach(a => { if (STORE !== 'desktop' && a.dataset.store !== STORE) a.remove(); });
const cta = $('cap-cta');
if (STORE === 'ios') { cta.href = IOS_URL; cta.dataset.app = 'fpl_ios'; }
else if (STORE === 'android') { cta.href = PLAY_URL; cta.dataset.app = 'fpl_android'; }
else cta.removeAttribute('data-ev');           // desktop: jumps to the app block, which shows both stores
if (STORE !== 'desktop') { cta.target = '_blank'; cta.rel = 'noopener'; }

let CFG = null, NEXT = null, PREV = null, FILES = [], LOADING = true;

// ---- cards ----
const meta = p => [p.pos, p.price != null ? '£' + Number(p.price).toFixed(1) + 'm' : '', (TEAM[p.team] || [p.team])[0]].filter(Boolean).map(esc).join(' · ');
function chip(ai) {
  const ph = phase(ai);
  return ph === 'graded' ? '<span class="oc-status k-gold">GRADED</span>' : ph === 'locked' ? '<span class="oc-status k-none">LOCKED</span>' : '<span class="oc-status k-live">PICKED</span>';
}
function bigNum(p) {
  return has(p.actual)
    ? `<div class="pc-n pc-n-gold"><span class="c-k">SCORED</span><b>${p.actual}</b><span class="c-s">predicted ${pts(p.predicted)}</span></div>`
    : `<div class="pc-n"><span class="c-k">PREDICTED</span><b>${pts(p.predicted)}</b><span class="c-s">FPL points</span></div>`;
}
const fixture = p => p.fixtures && p.fixtures.length ? `<p class="pc-fx"><span class="c-k">FIXTURE</span>${p.fixtures.map(esc).join(' · ')}</p>` : '';
const why = p => p.reason ? `<p class="pc-why">${esc(p.reason)}</p>` : '';
function captainCard(p, who, label, head = '') {
  return `<article class="pc pc-${who} pc-cap">
    <header class="pc-head"><span class="label">${label}</span>${head}</header>
    <div class="pc-pl">${disc(p.team)}<div class="pc-id"><h3 class="pc-name">${esc(p.name)}</h3><span class="pc-meta">${meta(p)}</span></div></div>
    ${has(p.predicted) || has(p.actual) ? `<div class="pc-nums">${bigNum(p)}${p.ownership != null ? `<div class="pc-n pc-n-sm"><span class="c-k">OWNED BY</span><b>${pct(p.ownership)}</b><span class="c-s">of managers</span></div>` : ''}</div>` : ''}
    ${fixture(p)}${why(p)}
    ${who === 'simon' && !has(p.predicted) && !has(p.actual) ? `<p class="pc-why">Graded on actual FPL points after the final game.</p>` : ''}
  </article>`;
}
function difCard(p, i, all) {
  return `<article class="pc pc-ai pc-dif">
    <header class="pc-head"><span class="label">${i + 1} OF ${all.length}</span></header>
    <div class="pc-pl">${disc(p.team)}<div class="pc-id"><h3 class="pc-name">${esc(p.name)}</h3><span class="pc-meta">${meta(p)}</span></div></div>
    <div class="pc-nums">${bigNum(p)}<div class="pc-n pc-n-sm"><span class="c-k">OWNED BY</span><b>${pct(p.ownership)}</b><span class="c-s">of managers</span></div></div>
    ${fixture(p)}${why(p)}
  </article>`;
}
function simonDifCard(p, i) {
  const known = has(p.predicted) || has(p.actual);
  return `<article class="pc pc-simon pc-dif">
    <header class="pc-head"><span class="label">SIMON ${i + 1} OF 3</span></header>
    <div class="pc-pl">${disc(p.team)}<div class="pc-id"><h3 class="pc-name">${esc(p.name)}</h3><span class="pc-meta">${meta(p)}</span></div></div>
    ${known ? `<div class="pc-nums">${bigNum(p)}${p.ownership != null ? `<div class="pc-n pc-n-sm"><span class="c-k">OWNED BY</span><b>${pct(p.ownership)}</b><span class="c-s">of managers</span></div>` : `<div class="pc-n pc-n-sm"><span class="c-k">OWNED BY</span><b>?</b><span class="c-s">not listed</span></div>`}</div>` : ''}
    ${known ? '' : `<p class="pc-why">Graded on actual FPL points after the final game.</p>`}
  </article>`;
}
const duelHead = (who, txt) => `<div class="dif-gh dif-gh-${who}">${who === 'simon' ? `<img src="${BASE}img/simon_avatar.webp" alt="" width="28" height="28">` : `<img src="${BASE}img/fpl.png" alt="" width="28" height="28">`}<h3 class="label">${txt}</h3></div>`;
function stateCard(msg, retry) {
  return `<div class="pc pc-state" role="status"><img src="${BASE}img/fpl.png" alt="" width="40" height="40"><div><p class="pd-h">${msg}</p>
    ${retry ? `<button type="button" class="btn btn-ghost st-retry" data-retry>TRY AGAIN</button>` : `<p class="pd-s">Picks come straight from FPL Coach AI.</p>`}</div></div>`;
}
// Simon not in yet: one quiet line, never an empty card.
const simonLine = (what, gw) => `<img src="${BASE}img/simon_avatar.webp" alt="" width="28" height="28"><span>Simon's ${what} with the GW${gw} preview video. <a data-ev="video_click" href="${YT_VIDEOS}" target="_blank" rel="noopener">Watch on @BallandChain187</a></span>`;
const fromAi = (pick, ai) => ai && [...ai.captains, ...(ai.differentials || [])].find(p => samePlayer(p, pick));

// ---- sections ----
function renderScore() {
  const byGw = Object.fromEntries(FILES.map(f => [f.gw, f]));
  const t = runningScore(CFG.weeks, byGw, CFG.firstGw);
  // The head to head only shows once at least 1 gameweek is graded: no 0 / 0 / 0 board.
  $('vs-strip').hidden = t.graded < 1;
  if (t.graded < 1) return;
  const cell = (k, n, sub, cls = '') => `<div class="cell ${cls}"><span class="c-k">${k}</span><b class="c-n">${n}</b><span class="c-s">${sub}</span></div>`;
  $('vs-tally').innerHTML = cell('SIMON WINS', t.w, 'higher captain score', 'c-right')
    + cell('DRAWN', t.d, 'level points', 'c-real')
    + cell('COACH WINS', t.l, 'higher captain score', 'c-coach')
    + cell('GRADED', t.graded, `gameweeks since GW${t.startGw}`);
  $('vs-tally').setAttribute('aria-label', `Simon ${t.w}, drawn ${t.d}, the Coach ${t.l}`);
}

function renderNext() {
  const ai = NEXT, gw = ai.gw, ph = phase(ai);
  // Narrow phones read GW17 so the kicker stays on 1 line, like the GW16 kicker.
  $('kicker').innerHTML = `<span class="kk-l">GAMEWEEK </span><span class="kk-s">GW</span>${gw} · ${ph === 'graded' ? 'GRADED' : ph === 'locked' ? 'PICKS LOCKED' : 'DEADLINE ' + when(ai.deadline_utc).toUpperCase() + ' UK'}`;
  $('lede-gw').textContent = `Gameweek ${gw}`;
  $('cap-gw').textContent = `GW${gw}`;
  const slots = captainSlots(CFG, ai);
  if (slots.pair) {
    const p = { ...(fromAi(slots.simon, ai) || {}), ...slots.simon };
    const act = actualFor(slots.simon, ai); if (act != null) p.actual = act;
    $('cap').innerHTML = captainCard(p, 'simon', 'SIMON') + captainCard(slots.coach, 'ai', 'FPL COACH AI', chip(ai));
    $('cap').classList.add('is-pair');
    $('cap-simon').hidden = true;
  } else {
    $('cap').innerHTML = slots.coach ? captainCard(slots.coach, 'ai', 'FPL COACH AI', chip(ai)) : stateCard("The Coach's picks load shortly.", true);
    $('cap').classList.remove('is-pair');
    $('cap-simon').hidden = false;
    $('cap-simon').innerHTML = simonLine('captain lands', gw);
  }
  const { kept: difs, excluded } = (() => { const r = applyExclusions((ai.differentials || []).filter(isDifferential), CFG, gw); return { kept: r.kept.slice(0, 3), excluded: r.excluded }; })();
  $('dif').style.setProperty('--n', Math.max(1, Math.min(3, difs.length)));
  $('dif-note').innerHTML = excluded.map(x => `<p class="dif-left">We have left out ${esc(x.name)}: ${esc(x.reason)}</p>`).join('');
  const sw = simonWeek(CFG, gw);
  const sdifs = sw && sw.differentials ? sw.differentials.slice(0, 3) : [];
  if (sdifs.length) {
    // Simon's 3 and the Coach's 3, each under its own heading; side by side on wide screens, one under the other on phones.
    const sCards = sdifs.map((x, i) => simonDifCard({ ...(fromAi(x, ai) || {}), ...x, ...(actualFor(x, ai) != null ? { actual: actualFor(x, ai) } : {}) }, i));
    $('dif').classList.add('is-duel');
    $('dif').innerHTML = duelHead('simon', "SIMON'S 3") + sCards.join('') + duelHead('ai', "THE COACH'S 3")
      + (difs.length ? difs.map((p, i) => difCard(p, i, difs)).join('') : stateCard('The Coach has no differentials under 10% this week.', false));
    $('dif-simon').innerHTML = '';
  } else {
    $('dif').classList.remove('is-duel');
    $('dif').innerHTML = difs.length ? difs.map((p, i) => difCard(p, i, difs)).join('') : stateCard('The Coach has no differentials under 10% this week.', false);
    $('dif-simon').innerHTML = `<p class="pd-line">${simonLine('3 differentials land', gw)}</p>`;
  }
  $('co-fine').textContent = `Premier League players only. The Coach's GW${gw} picks were updated ${when(ai.generated_at)} UK, before the ${when(ai.deadline_utc)} UK deadline. Predicted points and ownership come from FPL Coach AI and the official Fantasy Premier League data.`;
}

function renderLast() {
  const lw = lastWeek(PREV), sl = simonLast(CFG, PREV), res = PREV ? resultsFor(CFG, PREV.gw) : null;
  $('lw-sec').hidden = !lw;
  if (!lw) return;
  $('lw-gw').textContent = `GW${lw.gw}`;
  const fig = p => has(p.actual) ? { k: 'SCORED', n: p.actual, s: `predicted ${pts(p.predicted)}${has(p.asCaptain) ? ` · ${p.asCaptain} as captain` : ''}` } : { k: 'PREDICTED', n: has(p.predicted) ? pts(p.predicted) : '?', s: 'FPL points' };
  const both = p => has(p.actual) && has(p.predicted) && !p.pending;
  const vdict = p => { const v = gradePick(p.predicted, p.actual); return v ? `<span class="oc-status ${v === 'beat' ? 'k-gold' : 'k-none'} vd">${VERDICT_WORD[v]}</span>` : ''; };
  const tile = (who, p, cls) => { const f = p.pending ? { k: 'POINTS', n: '?', s: 'land after the final game' } : fig(p); return `<div class="lw-tile ${cls}"><span class="c-k">${who}</span>
    <span class="lw-pl">${disc(p.team)}<b class="pl-nm">${esc(p.name)}</b></span>
    ${both(p) ? `<span class="lw-pair"><span><span class="c-k">PREDICTED</span><b>${pts(p.predicted)}</b></span><span><span class="c-k">ACTUAL</span><b class="${gradePick(p.predicted, p.actual) === 'beat' ? 'is-beat' : ''}">${p.actual}</b></span></span>${has(p.asCaptain) ? `<span class="c-s">${p.asCaptain} as captain</span>` : ''}${vdict(p)}`
      : `<span class="lw-n"><span class="c-k">${f.k}</span><b>${f.n}</b><span class="c-s">${f.s}</span></span>`}</div>`; };
  const c = lw.coach, cr = lw.crowd;
  let say;
  if (lw.graded && lw.verdict) {
    const m = Math.abs(lw.margin), word = m === 1 ? 'point' : 'points';
    say = lw.same ? `The Coach went with the most-owned captain, ${esc(c.display || c.name)}, who scored ${c.actual}.`
      : lw.verdict === 'ahead' ? `The Coach's captain beat the most-owned captain by ${m} ${word}.`
      : lw.verdict === 'behind' ? `The most-owned captain beat the Coach's captain by ${m} ${word}.`
      : `The Coach's captain and the most-owned captain finished level.`;
  } else {
    say = (lw.same ? `The Coach went with the most-owned captain, ${esc(c.name)}. ` : '') + 'Results land after the final game.';
  }
  if (sl && sl.captain && has(sl.captain.actual) && has(c.actual)) {
    const d = sl.captain.actual - c.actual, m = Math.abs(d);
    say += d === 0 ? " Simon's captain and the Coach's captain finished level." : ` Simon's captain ${d > 0 ? 'beat' : 'trailed'} the Coach's captain by ${m} ${m === 1 ? 'point' : 'points'}.`;
  }
  const tone = lw.graded && lw.verdict ? ` lw-${lw.same ? 'level' : lw.verdict}` : '';
  const rows = (list, simon) => list.map(p => {
    if (simon && !has(p.actual)) return `<li class="pl-row">${disc(p.team)}<span class="pl-id"><b class="pl-nm">${esc(p.name)}</b><span class="pl-meta">${esc((TEAM[p.team] || [p.team])[0])} · points land after the final game</span></span><span class="pl-pred"><span class="pk-k">SCORED</span><b>?</b></span></li>`;
    const f = fig(p), sub = p.ownership != null ? ` · owned by ${pct(p.ownership)}` : '';
    if (both(p)) return `<li class="pl-row has-act is-vd">${disc(p.team)}
    <span class="pl-id"><b class="pl-nm">${esc(p.display || p.name)}</b><span class="pl-meta">${esc(p.pos || (TEAM[p.team] || [p.team])[0])}${sub}</span></span>
    ${vdict(p)}
    <span class="pl-fig"><span><span class="pk-k">PREDICTED</span><b>${pts(p.predicted)}</b></span><span><span class="pk-k">ACTUAL</span><b>${p.actual}</b></span></span></li>`;
    return `<li class="pl-row${has(p.actual) ? ' has-act' : ''}">${disc(p.team)}
    <span class="pl-id"><b class="pl-nm">${esc(p.name)}</b><span class="pl-meta">${esc(p.pos || (TEAM[p.team] || [p.team])[0])}${sub}</span></span>
    <span class="pl-pred"><span class="pk-k">${f.k}</span><b>${f.n}</b></span></li>`; }).join('');
  const difBlock = (who, label, list, total) => `<div class="lw-difs lw-difs-${who}"><header class="pc-head"><span class="label">${label}</span>${total != null ? `<span class="oc-status k-gold">${total} POINTS IN TOTAL</span>` : ''}</header><ol class="pl-rows">${rows(list, who === 'simon')}</ol></div>`;
  const difRows = lw.difs.length;
  const summary = summarisePicks([c, ...lw.difs]);
  $('lw').innerHTML = `<article class="pc pc-lw${tone}">
    <header class="pc-head"><span class="label">CAPTAIN</span>${lw.graded ? `<span class="oc-status k-gold">${res && res.final ? 'FINAL' : 'GRADED'}</span>` : '<span class="oc-status k-none">RESULTS PENDING</span>'}</header>
    <div class="lw-vs${sl && sl.captain ? ' has-simon' : ''}">${sl && sl.captain ? tile("SIMON'S CAPTAIN", has(sl.captain.actual) ? sl.captain : { ...sl.captain, pending: true }, 'lw-simon') : ''}${tile("THE COACH'S CAPTAIN", c, 'lw-coach')}${cr ? tile('MOST-OWNED CAPTAIN', cr, 'lw-crowd') : ''}</div>
    <p class="lw-say">${say}</p>${summary ? `<p class="lw-say lw-sum"><b>The Coach, held to account:</b> ${esc(summary)}</p>` : ''}
    ${difRows || (sl && sl.difs.length) ? `<div class="lw-difwrap${sl && sl.difs.length ? ' is-duel' : ''}">${sl && sl.difs.length ? difBlock('simon', "SIMON'S 3", sl.difs, sl.difTotal) : ''}${difRows ? difBlock('ai', sl && sl.difs.length ? "THE COACH'S 3" : 'DIFFERENTIALS', lw.difs, lw.difTotal) : ''}</div>` : ''}
  </article>${res && res.source ? `<p class="fine lw-foot">${esc(res.source)}</p>` : ''}`;
}

function render() {
  if (!NEXT) {
    $('cap').innerHTML = LOADING ? stateCard("Loading the Coach's picks.", false) : stateCard("The Coach's picks load shortly.", true);
    $('dif').innerHTML = ''; $('cap-simon').hidden = true; $('dif-simon').innerHTML = ''; $('lw-sec').hidden = true;
    return;
  }
  renderNext(); renderLast(); renderScore();
}

// A missing gameweek comes back as the app's HTML page with a 200, so parse defensively.
const getFile = gw => fetch(AI_URL(gw), { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(d => (isCoachFile(d) && d.gw === gw ? d : null)).catch(() => null);

async function load() {
  LOADING = true;
  FILES = (await Promise.all(probeGws(CFG.currentGw || 17).map(getFile))).filter(Boolean);
  ({ next: NEXT, prev: PREV } = pickWeeks(FILES));
  if (NEXT && !PREV && NEXT.gw > 1) { PREV = await getFile(NEXT.gw - 1); if (PREV) FILES.push(PREV); }
  FILES = FILES.map(f => applyResults(f, resultsFor(CFG, f.gw)));
  NEXT = NEXT && FILES.find(f => f.gw === NEXT.gw) || NEXT; PREV = PREV && FILES.find(f => f.gw === PREV.gw) || PREV;
  LOADING = false;
  render();
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-retry]')) { LOADING = true; render(); load(); return; }
  const ev = e.target.closest('[data-ev]'); if (ev && window.gtag) window.gtag('event', ev.dataset.ev, { page: 'coach', gw: NEXT ? NEXT.gw : undefined, app: ev.dataset.app || undefined });
});

fetch(BASE + 'data/coach.json', { cache: 'no-cache' }).then(r => r.json()).then(c => { CFG = c; })
  .catch(() => { CFG = { currentGw: 17, firstGw: 17, weeks: [] }; })
  .then(() => { render(); load(); });
