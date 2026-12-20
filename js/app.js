import './install.js?v=16';
import { PTS, outcome, effective, grade, isHedge, isConditional, outcomeLabel, scoreList, scoreOpts, tally, chainStates, chainSummary, shareCode, idsFromCode, TEAM } from './core.js?v=16';
import { POLL_MS, matchLive, provisional, shouldPoll, legWord } from './live-core.js?v=16';
const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const PAGE = document.body.dataset.page;
const KEY = 'bc-gw16-picks';
const BASE = '/';
const NOW = () => new Date();

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const tz = { timeZone:'Europe/London' };
const hm = iso => new Date(iso).toLocaleTimeString('en-GB', { ...tz, hour:'2-digit', minute:'2-digit' });
const wd = iso => new Date(iso).toLocaleDateString('en-GB', { ...tz, weekday:'short' }).toUpperCase();
const dayLong = iso => new Date(iso).toLocaleDateString('en-GB', { ...tz, weekday:'long', day:'numeric', month:'long' });
// Two-line pick: outcome we backed, then every score we stated. The score that matched full time gets the gold treatment.
const pickHTML = (c, fin) => {
  const sc = scoreList(c), r = fin || c.ft, ft = r ? `${r[0]}-${r[1]}` : null;
  return `<span class="pk2"><b class="pk-o">${outcomeLabel(c)}</b>${sc.length ? `<span class="pk-s">${sc.map(x => `<i class="${x === ft ? 'hit' : ''}">${x}</i>`).join('<u>·</u>')}</span>` : ''}</span>`;
};
const pickPlain = c => outcomeLabel(c) + (scoreList(c).length ? ' ' + scoreList(c).join(' · ') : '');
const disc = code => `<span class="disc" style="--tc:${TEAM[code][1]}" aria-hidden="true">${code}</span>`;
const tagsHTML = c => (isConditional(c) ? '<span class="tag tag-if">CONDITIONAL</span>' : '');

let D, W16, picks = [];
// Live overlay (provisional, from the score feed). The official record never changes from the browser.
const FEED = 'https://live.si187apps.com/live';
let LIVE = {};
const liveOf = c => (c.ft ? null : LIVE[c.id] || null);
const provOf = c => { const l = liveOf(c); return l ? { ...provisional(c, l.score, l.state === 'ft'), ...l } : null; };
const started = c => !!c.ft || new Date(c.ko) <= NOW();
const VERD = { exact:'EXACT', result:'RESULT', miss:'MISS', open:'TO PLAY' };
const byId = ids => ids.map(id => W16.calls.find(c => c.id === id)).filter(Boolean).sort((a, b) => new Date(a.ko) - new Date(b.ko));

function legLabel(c, s) {
  const pv = s === 'cyan' ? provOf(c) : null;
  const line2 = s === 'cyan' ? `${wd(c.ko)} ${hm(c.ko)}` : `FT ${c.ft[0]}-${c.ft[1]}`;
  const word = { cyan:'TO PLAY', gold:'LANDED', snap:'SNAPPED', dark:'DARK' }[s];
  // The chain bet is the result (WIN/DRAW); every score we stated sits underneath as context.
  const bet = outcomeLabel(c), n = scoreList(c);
  const sc = n.length ? `<span class="lg-sc">our score${n.length > 1 ? 's' : ''} ${n.join(' · ')}</span>` : '';
  return `<span class="lg-l"><span class="lg-fx"><b>${bet}</b></span>${sc}${pv ? `<span class="lg-st st-${s} lv-${pv.tone}"><i>${legWord(pv)}</i></span>` : `<span class="lg-st st-${s}"><i>${word}</i><span>${line2}</span></span>`}</span>`;
}
function chainHTML(legs, { labels = true, empty = '' } = {}) {
  if (!legs.length) return `<div class="chain-empty">${empty}</div>`;
  const st = chainStates(legs), n = legs.length;
  const side = i => { const a = st[i], b = st[i + 1]; return (a === 'snap' || b === 'snap' || a === 'dark' || b === 'dark') ? 'dark' : (a === 'gold' && b === 'gold') ? 'gold' : 'cyan'; };
  const sides = legs.slice(0, -1).map((_, i) => `<img class="side" style="left:${(100 * (i + 1) / n).toFixed(3)}%" src="${BASE}img/side_${side(i)}.png" alt="">`).join('');
  return `<div class="ch-row" style="--n:${n}" role="img" aria-label="${esc(legs.map((c, i) => `${TEAM[c.h][0]} ${pickPlain(c)} ${TEAM[c.a][0]}: ${(() => { const pv = st[i] === 'cyan' ? provOf(c) : null; return pv ? legWord(pv).toLowerCase().replace(' · ', ', ') : ({ cyan:'to play', gold:'landed', snap:'snapped', dark:'dark after the break' })[st[i]]; })()}`).join('; '))}">
    ${legs.map((c, i) => { const pv = st[i] === 'cyan' ? provOf(c) : null; return `<div class="lk lk-${st[i]}${pv ? ' lk-lv lv-' + pv.tone : ''}"><img class="face" src="${BASE}img/link_${st[i]}.png" alt="">${labels ? legLabel(c, st[i]) : ''}</div>`; }).join('')}${sides}</div>`;
}

function tallyHTML(t) {
  const cs = chainSummary(byId(W16.chain));
  const cell = (k, n, sub, cls = '') => `<div class="cell ${cls}"><span class="c-k">${k}</span><b class="c-n">${n}</b><span class="c-s">${sub}</span></div>`;
  const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '0%';
  return cell('RIGHT RESULT', t.right, pct(t.right, t.graded) + ' of graded', 'c-right')
    + cell('EXACT SCORE', t.exact, pct(t.exact, t.graded) + ' of graded', 'c-exact')
    + cell('MISSED', t.miss, pct(t.miss, t.graded) + ' of graded', 'c-miss')
    + cell('CALLS GRADED', t.graded, `${t.calls - t.graded} still to play`)
    + cell('VS HOME SIDE', (t.right - t.home > 0 ? '+' : '') + (t.right - t.home), `${t.right} v ${t.home} right`)
    + cell('GW16 CHAIN', cs.short, 'live · our first chain');
}

// ---- fixtures ----
function rowHTML(c) {
  const g = grade(c), f = c.ft, on = picks.includes(c.id), lock = started(c), ours = W16.chain.includes(c.id);
  const win = f ? outcome(f[0], f[1]) : null;
  const pv = provOf(c), lv = pv ? pv.score : null, sh = f || lv;
  // Live: a LIVE tag sits with the score (FT column on desktop, kick-off column on mobile where the FT column is hidden).
  const live = pv && !pv.final;
  const left = f || (pv && pv.final) ? `<span class="r-t ft">FT</span>` : live ? `<span class="r-t"><span class="tag tag-live">LIVE</span><span class="r-ko">${hm(c.ko)}</span></span>` : `<span class="r-t">${hm(c.ko)}</span>`;
  const sc = (side, k) => sh ? `<span class="r-sc sc-${side}${f && !(win === side || win === 'D') ? ' lose' : ''}">${sh[k]}</span>` : `<span class="r-sc sc-${side}"></span>`;
  const act = lock
    ? `<span class="r-act lockd" aria-hidden="true">${on ? `<img src="${BASE}img/link_cyan.png" alt="">` : ''}</span>`
    : `<button type="button" class="r-act add${on ? ' on' : ''}" data-id="${c.id}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Add'} ${TEAM[c.h][0]} v ${TEAM[c.a][0]} ${on ? 'from' : 'to'} your chain"><img src="${BASE}img/link_cyan.png" alt=""><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${on ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 6v12M6 12h12'}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  const tags = tagsHTML(c);
  const pvCls = pv ? ` is-prov pv-${pv.tone}${pv.final ? ' pv-ft pk-' + pv.kind : ' pv-live'}` : '';
  return `<li class="row g-${g}${tags ? ' has-tag' : ''}${pvCls}">
    ${left}${ours ? `<span class="r-ours" title="In our 3-link chain"><img src="${BASE}img/side_cyan.png" alt="In our chain"></span>` : ''}
    <span class="r-tm r-h">${disc(c.h)}<span class="nm">${TEAM[c.h][0]}</span></span>${sc('H', 0)}
    <span class="r-tm r-a">${disc(c.a)}<span class="nm">${TEAM[c.a][0]}</span></span>${sc('A', 1)}
    <span class="r-pick"><span class="pk-k">${pv ? pv.word : g === 'open' ? 'OUR PICK' : VERD[g] + ' · ' + PTS[g]}</span>${pickHTML(c, pv && pv.final ? lv : null)}${tags ? `<span class="tags">${tags}</span>` : ''}</span>
    <span class="r-ft">${live ? `<span class="tag tag-live">LIVE</span>` : ''}${sh ? `<span class="r-fs">${sh[0]}-${sh[1]}</span>` : ''}</span>
    <span class="r-st">${pv ? `<span class="vchip ${pv.final ? 'v-' + pv.kind : 'v-lv v-lv-' + pv.tone}">${pv.word}</span>` : `<span class="vchip v-${g}">${g === 'open' ? (lock ? 'LIVE' : 'TO PLAY') : VERD[g] + ' · ' + PTS[g]}</span>`}</span>
    ${act}</li>`;
}
function renderDays() {
  const groups = [];
  W16.calls.forEach(c => { const k = dayLong(c.ko); let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, items: [] }); g.items.push(c); });
  $('days').innerHTML = groups.map(g => {
    const done = g.items.filter(c => c.ft).length;
    return `<section class="day"><h3 class="day-h"><span>${g.k}</span><small>${done === g.items.length ? 'FULL TIME' : done ? done + ' OF ' + g.items.length + ' PLAYED' : g.items.length + (g.items.length === 1 ? ' GAME' : ' GAMES')}</small></h3><ol class="rows"><li class="row-hd" aria-hidden="true"><span>KO</span><span class="hd-h">HOME</span><span class="hd-c">OUR PICK</span><span>AWAY</span><span class="hd-c">FT</span><span>VERDICT</span><span></span></li>${g.items.map(rowHTML).join('')}</ol></section>`;
  }).join('');
}

// ---- your chain ----
const yourLegs = () => byId(picks);
function renderYours() {
  const legs = yourLegs(), n = legs.length, s = chainSummary(legs);
  $('yc-count').textContent = n ? s.txt : '0 LINKS';
  $('yc-count').className = 'yc-count k-' + (n ? s.kind : 'none');
  $('your-chain').innerHTML = chainHTML(legs, { labels:false, empty:`<img src="${BASE}img/link_dark.png" alt=""><span>Tap <b>+</b> on any game still to play. Each pick becomes a link.</span>` });
  $('yc-legs').innerHTML = legs.map((c, i) => { const st = s.st[i], pv = st === 'cyan' ? provOf(c) : null; return `<li class="st-${st}${pv ? ' lv-' + pv.tone : ''}"><span class="n">${i + 1}</span><span class="t">${TEAM[c.h][0]} <b>${pickPlain(c)}</b> ${TEAM[c.a][0]}</span><span class="w">${pv ? legWord(pv) : { cyan: wd(c.ko) + ' ' + hm(c.ko), gold:'LANDED', snap:'SNAPPED', dark:'DARK' }[st]}</span></li>`; }).join('');
  const dk = $('dock');
  dk.innerHTML = n
    ? `<span class="dk-l"><span class="label">YOUR CHAIN</span><b>${s.txt}</b></span><span class="dk-ch">${chainHTML(legs, { labels:false })}</span>`
    : `<span class="dk-l"><span class="label">YOUR CHAIN</span><b>Add games to build it</b></span><span class="dk-cta">START WITH OURS</span>`;
  dk.setAttribute('aria-label', n ? `Your chain, ${n} links. Open` : 'Start your chain with our 3-link chain');
  const openOurs = W16.chain.filter(id => !started(W16.calls.find(c => c.id === id)));
  const all = openOurs.every(id => picks.includes(id));
  $('add-ours').hidden = openOurs.length === 0;
  $('add-ours').classList.toggle('done', all && openOurs.length > 0);
  $('add-ours-t').textContent = all && openOurs.length ? 'ADDED TO YOUR CHAIN' : openOurs.length < W16.chain.length ? `COPY OUR ${openOurs.length} ${openOurs.length === 1 ? 'LINK' : 'LINKS'}` : 'ADD OUR CHAIN';
  try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {}
}
function renderHero() {
  const ours = byId(W16.chain), s = chainSummary(ours);
  $('our-chain').innerHTML = chainHTML(ours);
  $('oc-status').innerHTML = s.txt; $('oc-status').className = 'oc-status k-' + s.kind;
  const played = W16.calls.filter(c => c.ft).length;
  $('kicker').textContent = played === 10 ? 'GAMEWEEK 16 · FULL TIME' : `GAMEWEEK 16 · ${played} OF 10 PLAYED`;
}

// ---- live scores ----
let warned = false, lastSig = '', feedNow = null, timer = 0, busy = false;
function applyLive(feed) {
  const m = matchLive(W16.calls, feed), sig = JSON.stringify(m);
  feedNow = feed;
  if (sig === lastSig) return;
  lastSig = sig; LIVE = m;
  const f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null;
  renderDays(); renderYours(); $('our-chain').innerHTML = chainHTML(byId(W16.chain));
  if (f) { const b = document.querySelector(`.add[data-id="${f}"]`); b && b.focus({ preventScroll:true }); }
}
async function liveTick() {
  if (busy || document.hidden || !shouldPoll(W16.calls, NOW(), feedNow)) return;
  busy = true;
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${FEED}?gw=${W16.gw}`, { signal: ctl.signal, cache:'no-store' }); clearTimeout(to);
    if (!r.ok) throw new Error('feed ' + r.status);
    applyLive(await r.json());
  } catch (e) { if (!warned) { warned = true; console.warn('Live scores unavailable, showing the saved page.'); } }
  busy = false;
}
function liveLoop() {
  clearTimeout(timer);
  const pending = W16.calls.some(c => !c.ft && NOW() - new Date(c.ko) < 4 * 3600000);
  if (!pending) return;                       // nothing left that could go live: stop for good
  liveTick();
  timer = setTimeout(liveLoop, POLL_MS);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && W16 && PAGE === 'calls') liveLoop(); });

// ---- share ----
const EM = { exact:'🟨', result:'🟦', miss:'⬛', open:'⬜' };
const CH = { gold:'🔗', cyan:'⬜', snap:'💥', dark:'⬛' };
const SITE = 'ballandchain.si187apps.com';
const YOUTUBE_URL = 'https://www.youtube.com/@BallandChain187';
const TIKTOK_URL = 'https://www.tiktok.com/@ballandchainfootball';
const INSTAGRAM_URL = 'https://www.instagram.com/ballandchainfootball/';   // change here if the handle changes
const linkFor = legs => `${SITE}/?c=${shareCode(legs)}`;
function shareText(who, legs) {
  const s = chainSummary(legs), t = tally(D.weeks);
  return (who === 'us' ? [
    `Ball and Chain GW16`,
    `${s.st.map(x => CH[x]).join('')} chain ${s.short}`,
    `${W16.calls.map(c => EM[grade(c)]).join('')} calls`,
    `Season: ${t.right}/${t.graded} right, ${t.exact} exact`,
    `Can you beat our chain?`,
    linkFor(legs)
  ] : [
    `My Ball and Chain GW16`,
    `${s.st.map(x => CH[x]).join('')} chain ${s.short}`,
    `Can you beat my chain?`,
    linkFor(legs)
  ]).join('\n');
}
const cardSrc = (fmt, who, legs) => `${BASE}card.html?fmt=${fmt}&who=${who}&c=${legs.map(c => c.id).join(',')}`;
function fitFrames() {
  document.querySelectorAll('.frame').forEach(fr => { const ifr = fr.querySelector('iframe'); const w = fr.classList.contains('frame-og') ? 1200 : 1080;
    ifr.style.transform = `scale(${fr.clientWidth / w})`; });
}
const legsFor = who => who === 'us' ? byId(W16.chain) : yourLegs();
// Phones: hand the text and link to the native share sheet. The chain card is plain HTML in an
// iframe (no canvas or PNG export exists), so we share text + url only and never attach a file.
async function nativeShare(who) {
  const legs = legsFor(who);
  if (!legs.length) { openYours(true); return; }
  if (typeof navigator.share !== 'function') return openShare(who);
  const url = `https://${linkFor(legs)}`;
  const text = shareText(who, legs).split('\n').slice(0, -1).join('\n');
  try {
    await navigator.share({ title: 'Ball and Chain GW16', text, url });
    if (window.gtag) window.gtag('event', 'slip_shared', { gw: 16, who, via: 'native' });
  } catch (err) {
    if (err && err.name === 'AbortError') return;   // the visitor closed the share sheet
    openShare(who);
  }
}
function openShare(who) {
  const legs = legsFor(who);
  if (!legs.length) { openYours(true); return; }
  $('sh-who').textContent = who === 'us' ? 'OUR CHAIN' : 'YOUR CHAIN';
  $('grid-text').textContent = shareText(who, legs);
  $('wa-code').textContent = shareCode(legs);
  const enc = encodeURIComponent, full = `https://${linkFor(legs)}`, msg = shareText(who, legs);
  $('sn-wa').href = `https://wa.me/?text=${enc(msg)}`;
  $('sn-x').href = `https://twitter.com/intent/tweet?text=${enc(msg)}`;
  $('sn-fb').href = `https://www.facebook.com/sharer/sharer.php?u=${enc(full)}`;
  $('sn-yt').href = YOUTUBE_URL; $('sn-tt').href = TIKTOK_URL; $('sn-ig').href = INSTAGRAM_URL;
  $('copy-link').dataset.url = full;
  $('f-og').src = cardSrc('og', who, legs); $('f-story').src = cardSrc('story', who, legs);
  $('sheet').hidden = false; document.body.classList.add('noscroll'); fitFrames();
  $('copy-msg').textContent = 'Pastes into WhatsApp, X and iMessage.';
  if (window.gtag) window.gtag('event', 'slip_shared', { gw: 16, who });
}
function closeShare() { $('sheet').hidden = true; document.body.classList.remove('noscroll'); }
const mobile = () => matchMedia('(max-width:1023px)').matches;
function openYours(o) { $('yours').classList.toggle('open', o); $('dock').setAttribute('aria-expanded', o); }

// ---- record page ----
function renderRecord() {
  const t = tally(D.weeks);
  $('tally').innerHTML = tallyHTML(t);
  const d = new Date(D.pulled);
  $('pulled').textContent = `Last pulled ${d.toLocaleDateString('en-GB', { ...tz, weekday:'short', day:'numeric', month:'short' })} ${hm(D.pulled)} UK. GW16 scores are provisional until the FPL marks them final.`;
  const max = Math.max(t.right, t.home, 1);
  const w16 = tally([W16]);
  $('bench-card').innerHTML = `<h2 class="label">HONEST BENCHMARK <span class="muted">SAME ${t.graded} GAMES</span></h2>
    <div class="bars"><div class="bar b-us"><span class="b-k">US</span><span class="b-t"><i style="width:${100 * t.right / max}%"></i></span><b>${t.right}</b></div>
    <div class="bar b-home"><span class="b-k">ALWAYS BACK THE HOME SIDE</span><span class="b-t"><i style="width:${100 * t.home / max}%"></i></span><b>${t.home}</b></div></div>
    <p class="fine">Right results out of ${t.graded} graded games. ${w16.home > w16.right ? `So far in GW16 the home side is ahead of us, ${w16.home} to ${w16.right}. We show that too.` : `GW16 so far: us ${w16.right}, home side ${w16.home}.`}</p>`;
  const cellRow = (x, first, log, cls = '') => `<div class="gt-r${cls}" role="row"><span role="cell"${first[1] ? ` class="${first[1]}"` : ''}>${first[0]}</span><span role="cell" class="gt-log">${log}</span><span role="cell">${x.graded}/${x.calls}</span><span role="cell">${x.right}</span><span role="cell" class="t-ex">${x.exact}</span><span role="cell" class="t-mi">${x.miss}</span><span role="cell"><b>${x.pts}</b></span><span role="cell" class="t-mu">${x.home}</span></div>`;
  $('gw-table').innerHTML = `<div class="gt-r gt-h" role="row"><span role="columnheader">GW</span><span role="columnheader" class="gt-log">LOGGED</span><span role="columnheader">PLD</span><span role="columnheader">RIGHT</span><span role="columnheader">EXACT</span><span role="columnheader">MISS</span><span role="columnheader">PTS</span><span role="columnheader">HOME SIDE</span></div>`
    + [...D.weeks].reverse().map(w => cellRow(tally([w]), [`GW${w.gw}${w.calls.some(c => !c.ft) ? '<i class="live">LIVE</i>' : ''}`, 'gt-gw'], w.published)).join('')
    + cellRow(t, ['TOTAL', ''], '', ' gt-tot');
  $('ledger').innerHTML = [...D.weeks].reverse().map(w => {
    const x = tally([w]);
    const rows = w.calls.map(c => { const g = grade(c);
      const note = c.cond ? `<span class="lr-note"><b>Condition met:</b> ${esc(c.cond.evidence)} Graded on the ${esc(c.cond.applied.said)} call.</span>` : '';
      const tags = tagsHTML(c);
      return `<li class="lg-row v-${g}"><span class="lr-d">${wd(c.ko)} ${hm(c.ko)}</span>
        <span class="lr-m">${disc(c.h)}<span class="lr-t">${TEAM[c.h][0]} <b>${c.ft ? c.ft[0] + '-' + c.ft[1] : 'v'}</b> ${TEAM[c.a][0]}</span>${disc(c.a)}</span>
        <span class="lr-c"><span class="pk-k">WE SAID</span>${pickHTML(c)}${tags ? `<span class="tags">${tags}</span>` : ''}</span>
        <span class="vchip v-${g}">${VERD[g]}${g !== 'open' ? ' · ' + PTS[g] : ''}</span>${note}</li>`; }).join('');
    return `<section class="lg-week"><h3 class="lg-h"><span class="lg-gw">GW${w.gw}</span><span class="lg-meta">Logged ${w.published}${w.video ? ` · <a href="https://youtu.be/${w.video}?utm_source=bcsite&utm_medium=record&utm_campaign=gw${w.gw}">video</a>` : ''}</span><span class="lg-sum">${x.right} right · ${x.exact} exact · ${x.miss} missed${x.graded < x.calls ? ` · ${x.calls - x.graded} to play` : ''}</span></h3><ol class="lg-rows">${rows}</ol></section>`;
  }).join('');
}

// ---- card page (share images) ----
function renderCard() {
  const fmt = Q.get('fmt') || 'og', who = Q.get('who') || 'us';
  const ids = (Q.get('c') || W16.chain.join(',')).split(',').filter(Boolean);
  const legs = byId(ids), s = chainSummary(legs), t = tally(D.weeks);
  document.body.classList.add('fmt-' + fmt);
  const head = who === 'us' ? (fmt === 'story' ? 'OUR 3-LINK<br>CHAIN' : 'OUR 3-LINK CHAIN') : (fmt === 'story' ? `MY ${legs.length}-LINK<br>CHAIN` : `MY ${legs.length}-LINK CHAIN`);
  const stats = `<div class="cd-stats"><div><b>${t.right}/${t.graded}</b><span>RIGHT RESULTS</span></div><div><b>${t.exact}</b><span>EXACT SCORES</span></div><div><b>${t.miss}</b><span>MISSED</span></div></div>`;
  $('card').innerHTML = `<div class="cd cd-${fmt}">
    <div class="cd-bg"></div>${fmt === 'story' || fmt === 'og' ? `<img class="cd-simon" src="${BASE}img/simon_cut.webp" alt="">` : ''}
    <div class="cd-top"><img class="cd-logo" src="${BASE}img/channel_logo.jpg" alt=""><span class="cd-brand">BALL AND CHAIN</span></div>
    <div class="cd-title"><span class="cd-gw">GW16</span><span class="cd-h">${head}</span></div>
    <div class="chain cd-chain">${chainHTML(legs)}</div>
    <p class="cd-status k-${s.kind}">${s.txt}</p>
    ${fmt === 'story' ? stats + `<p class="cd-bench">US <b>${t.right}</b> · ALWAYS BACK THE HOME SIDE <b>${t.home}</b> · SAME ${t.graded} GAMES</p><p class="cd-cta">CAN YOU BEAT IT?</p>` : `<p class="cd-season">SEASON <b>${t.right}/${t.graded}</b> RIGHT · <b>${t.exact}</b> EXACT · <b>${t.miss}</b> MISSED</p>`}
    <p class="cd-url">ballandchain.si187apps.com</p></div>`;
}

// ---- boot ----
document.addEventListener('click', e => {
  const a = e.target.closest('.add'); if (a) { const id = a.dataset.id; picks = picks.includes(id) ? picks.filter(x => x !== id) : [...picks, id]; if (window.gtag) window.gtag('event', 'slip_built', { gw: 16, picks: picks.length }); renderDays(); renderYours(); const b = document.querySelector(`.add[data-id="${id}"]`); b && b.focus({ preventScroll:true }); return; }
  const sh = e.target.closest('[data-share]'); if (sh) return nativeShare(sh.dataset.share);
  const nw = e.target.closest('[data-net]'); if (nw && window.gtag) window.gtag('event', 'share_click', { network: nw.dataset.net });
  if (e.target.closest('[data-close]')) return closeShare();
  const ev = e.target.closest('[data-ev]'); if (ev && window.gtag) window.gtag('event', ev.dataset.ev, { gw: 16, app: ev.dataset.app || undefined });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('sheet') && !$('sheet').hidden) closeShare(); else if ($('yours')) openYours(false); } });
addEventListener('resize', () => $('sheet') && !$('sheet').hidden && fitFrames());

fetch(BASE + 'data/record.json').then(r => r.json()).then(d => {
  D = d; W16 = d.weeks.find(w => w.gw === 16);
  if (PAGE === 'card') return renderCard();
  if (PAGE === 'record') return renderRecord();
  let saved = []; try { saved = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch {}
  picks = Q.get('c') ? idsFromCode(Q.get('c'), W16.calls) : saved;
  picks = picks.filter(id => W16.calls.some(c => c.id === id));
  renderHero(); renderDays(); renderYours();
  liveLoop();
  const t = tally(D.weeks);
  $('tally').innerHTML = tallyHTML(t);
  $('bench').innerHTML = `Backing the home side every time would have <b>${t.home}</b> right from the same ${t.graded} games. We have <b>${t.right}</b>.`;
  $('add-ours').addEventListener('click', () => { W16.chain.forEach(id => { const c = W16.calls.find(x => x.id === id); if (!started(c) && !picks.includes(id)) picks.push(id); }); renderDays(); renderYours(); if (mobile()) openYours(true); });
  $('dock').addEventListener('click', () => { if (!picks.length) $('add-ours').click(); else openYours(true); });
  $('yc-close').addEventListener('click', () => openYours(false));
  new IntersectionObserver(([e]) => document.body.classList.toggle('dock-on', !e.isIntersecting), { rootMargin: '0px 0px -40% 0px' }).observe(document.querySelector('.ourchain'));
  $('copy-link').addEventListener('click', async () => { if (window.gtag) window.gtag('event', 'share_click', { network: 'copy_link' }); try { await navigator.clipboard.writeText($('copy-link').dataset.url); $('copy-msg').textContent = 'Copied'; } catch { $('copy-msg').textContent = 'Could not copy. Select the link in the message above.'; } });
  $('copy-text').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('grid-text').textContent); $('copy-msg').textContent = 'Copied. Paste it in the group chat.'; } catch { $('copy-msg').textContent = 'Select the text above to copy it.'; } });
});
