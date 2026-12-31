import './install.js?v=35';
import { PTS, outcome, effective, grade, isHedge, isConditional, outcomeLabel, scoreList, scoreOpts, tally, chainStates, chainSummary, chainLegs, shareCode, idsFromCode, called, TEAM } from './core.js?v=35';
import { POLL_MS, matchLive, provisional, shouldPoll, legWord } from './live-core.js?v=35';
import { cardModel } from './card-core.js?v=35';
import { renderCard, toPng } from './card-draw.js?v=35';
import { showOdds, matchId } from './odds-core.js?v=35';
import { openOdds } from './odds.js?v=35';
const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const PAGE = document.body.dataset.page;
let KEY = 'bc-picks';   // set per gameweek once the data loads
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
const pickPlain = c => c.btts ? 'both teams to score' : outcomeLabel(c) + (c.under ? ` and under ${c.under} goals` : '') + (c.margin ? ` by ${c.margin} or more` : '') + (scoreList(c).length ? ' ' + scoreList(c).join(' · ') : '');
const disc = code => `<span class="disc" style="--tc:${TEAM[code][1]}" aria-hidden="true">${code}</span>`;
// A condition we said out loud, shown until team news settles it. It changes the pick if it happens.
const condHTML = c => (c.cond && c.cond.happened == null && !c.ft && c.cond.applied ? `<span class="r-cond"><b>IF ${esc(c.cond.if).toUpperCase()}:</b> we switch to a ${esc(c.cond.applied.said)}</span>` : '');
const tagsHTML = c => (isConditional(c) ? '<span class="tag tag-if">CONDITIONAL</span>' : '');

let D, WK, picks = [], ODDS = {};
// Live overlay (provisional, from the score feed). The official record never changes from the browser.
const FEED = 'https://live.si187apps.com/live';
let LIVE = {};
const liveOf = c => (c.ft ? null : LIVE[c.id] || null);
const provOf = c => { const l = liveOf(c); return l ? { ...provisional(c, l.score, l.state === 'ft'), ...l } : null; };
const started = c => !!c.ft || new Date(c.ko) <= NOW();
const VERD = { exact:'EXACT', result:'RESULT', miss:'MISS', open:'TO PLAY' };
const byId = ids => ids.map(id => WK.calls.find(c => c.id === id)).filter(Boolean).sort((a, b) => new Date(a.ko) - new Date(b.ko));

const ourLegs = () => chainLegs(WK, byId(WK.chain));

function legLabel(c, s) {
  const pv = s === 'cyan' ? provOf(c) : null;
  const line2 = !c.ft ? `${wd(c.ko)} ${hm(c.ko)}` : `FT ${c.ft[0]}-${c.ft[1]}`;
  const word = { cyan:'TO PLAY', gold:'LANDED', snap:'SNAPPED', dark:'DARK' }[s];
  // The chain bet is the result (WIN/DRAW); every score we stated sits underneath as context.
  const bet = c.btts ? `${c.h} v ${c.a}` : outcomeLabel(c), n = c.btts ? [] : scoreList(c);
  const sc = n.length ? `<span class="lg-sc">our score${n.length > 1 ? 's' : ''} <span class="nb">${n.join(' · ')}</span></span>` : '';
  return `<span class="lg-l"><span class="lg-fx"><b>${bet}</b>${c.under ? `<b class="lg-u">UNDER ${c.under} GOALS</b>` : c.btts ? '<b class="lg-u">BOTH SCORE</b>' : c.margin ? `<b class="lg-u">BY ${c.margin} OR MORE</b>` : ''}</span>${sc}${pv ? `<span class="lg-st st-${s} lv-${pv.tone}"><i>${legWord(pv)}</i></span>` : `<span class="lg-st st-${s}"><i>${word}</i><span>${line2}</span></span>`}</span>`;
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
  const cs = chainSummary(ourLegs());
  const cell = (k, n, sub, cls = '') => `<div class="cell ${cls}"><span class="c-k">${k}</span><b class="c-n">${n}</b><span class="c-s">${sub}</span></div>`;
  const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '0%';
  return cell('RIGHT RESULT', t.right, pct(t.right, t.graded) + ' of graded', 'c-right')
    + cell('EXACT SCORE', t.exact, pct(t.exact, t.graded) + ' of graded', 'c-exact')
    + cell('MISSED', t.miss, pct(t.miss, t.graded) + ' of graded', 'c-miss')
    + cell('CALLS GRADED', t.graded, `${t.calls - t.graded} still to play`)
    + cell('VS HOME SIDE', (t.right - t.home > 0 ? '+' : '') + (t.right - t.home), `${t.right} v ${t.home} right`)
    + cell(`GW${WK.gw} CHAIN`, cs.short, cs.open ? `${cs.open} still to play` : cs.kind === 'gold' ? 'landed' : 'snapped');
}

// ---- fixtures ----
function rowHTML(c) {
  const g = grade(c), f = c.ft, on = picks.includes(c.id), lock = started(c), ours = WK.chain.includes(c.id);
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
  return `<li class="row${showOdds(ODDS, WK.gw, c, NOW()) ? ' has-odds' : ''} g-${g}${tags ? ' has-tag' : ''}${pvCls}">
    ${left}${ours ? `<span class="r-ours" title="In our chain"><img src="${BASE}img/side_cyan.png" alt="In our chain"></span>` : ''}
    <span class="r-tm r-h">${disc(c.h)}<span class="nm">${TEAM[c.h][0]}</span></span>${sc('H', 0)}
    <span class="r-tm r-a">${disc(c.a)}<span class="nm">${TEAM[c.a][0]}</span></span>${sc('A', 1)}
    <span class="r-pick"><span class="pk-k">${pv ? pv.word : g === 'open' ? 'OUR PICK' : VERD[g] + ' · ' + PTS[g]}</span>${pickHTML(c, pv && pv.final ? lv : null)}${tags ? `<span class="tags">${tags}</span>` : ''}</span>
    <span class="r-ft">${live ? `<span class="tag tag-live">LIVE</span>` : ''}${sh ? `<span class="r-fs">${sh[0]}-${sh[1]}</span>` : ''}</span>
    <span class="r-st">${pv ? `<span class="vchip ${pv.final ? 'v-' + pv.kind : 'v-lv v-lv-' + pv.tone}">${pv.word}</span>` : `<span class="vchip v-${g}">${g === 'open' ? (lock ? 'LIVE' : 'TO PLAY') : VERD[g] + ' · ' + PTS[g]}</span>`}</span>
    ${showOdds(ODDS, WK.gw, c, NOW()) ? `<button type="button" class="r-odds" data-odds="${c.id}" aria-haspopup="dialog" aria-label="Compare odds for ${TEAM[c.h][0]} v ${TEAM[c.a][0]}">ODDS</button>` : ''}
    ${act}${condHTML(c)}</li>`;
}
function renderDays() {
  const groups = [];
  WK.calls.filter(called).forEach(c => { const k = dayLong(c.ko); let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, items: [] }); g.items.push(c); });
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
  dk.setAttribute('aria-label', n ? `Your chain, ${n} links. Open` : `Start your chain with our ${WK.chain.length}-link chain`);
  const openOurs = WK.chain.filter(id => !started(WK.calls.find(c => c.id === id)));
  const all = openOurs.every(id => picks.includes(id));
  $('add-ours').hidden = openOurs.length === 0;
  $('add-ours').classList.toggle('done', all && openOurs.length > 0);
  $('add-ours-t').textContent = all && openOurs.length ? 'ADDED TO YOUR CHAIN' : openOurs.length < WK.chain.length ? `COPY OUR ${openOurs.length} ${openOurs.length === 1 ? 'LINK' : 'LINKS'}` : 'ADD OUR CHAIN';
  try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {}
}
function renderHero() {
  const ours = ourLegs(), s = chainSummary(ours);
  $('our-chain').innerHTML = chainHTML(ours);
  $('oc-status').innerHTML = s.txt; $('oc-status').className = 'oc-status k-' + s.kind;
  const listed = WK.calls.filter(called), played = listed.filter(c => c.ft).length, n = listed.length;
  $('kicker').textContent = played === n ? `GAMEWEEK ${WK.gw} · FULL TIME` : played ? `GAMEWEEK ${WK.gw} · ${played} OF ${n} PLAYED` : `GAMEWEEK ${WK.gw} · ALL ${n} TO PLAY`;
}

// ---- live scores ----
let warned = false, lastSig = '', feedNow = null, timer = 0, busy = false;
function applyLive(feed) {
  const m = matchLive(WK.calls, feed), sig = JSON.stringify(m);
  feedNow = feed;
  if (sig === lastSig) return;
  lastSig = sig; LIVE = m;
  const f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null;
  renderDays(); renderYours(); $('our-chain').innerHTML = chainHTML(ourLegs());
  if (f) { const b = document.querySelector(`.add[data-id="${f}"]`); b && b.focus({ preventScroll:true }); }
}
async function liveTick() {
  if (busy || document.hidden || !shouldPoll(WK.calls, NOW(), feedNow)) return;
  busy = true;
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${FEED}?gw=${WK.gw}`, { signal: ctl.signal, cache:'no-store' }); clearTimeout(to);
    if (!r.ok) throw new Error('feed ' + r.status);
    applyLive(await r.json());
  } catch (e) { if (!warned) { warned = true; console.warn('Live scores unavailable, showing the saved page.'); } }
  busy = false;
}
function liveLoop() {
  clearTimeout(timer);
  const pending = WK.calls.some(c => !c.ft && NOW() - new Date(c.ko) < 4 * 3600000);
  if (!pending) return;                       // nothing left that could go live: stop for good
  liveTick();
  timer = setTimeout(liveLoop, POLL_MS);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && WK && PAGE === 'calls') liveLoop(); });

// ---- share ----
const EM = { exact:'🟨', result:'🟦', miss:'⬛', open:'⬜' };
const CH = { gold:'🔗', cyan:'⬜', snap:'💥', dark:'⬛' };
const SITE = 'https://ballandchain.si187apps.com';
const YOUTUBE_URL = 'https://www.youtube.com/@BallandChain187';
const TIKTOK_URL = 'https://www.tiktok.com/@ballandchainfootball';
const INSTAGRAM_URL = 'https://www.instagram.com/ballandchainfootball/';   // change here if the handle changes
const linkFor = legs => `${SITE}/?c=${shareCode(legs)}`;
function shareText(who, legs) {
  const s = chainSummary(legs), t = tally(D.weeks);
  return (who === 'us' ? [
    `Ball and Chain GW${WK.gw}`,
    `${s.st.map(x => CH[x]).join('')} chain ${s.short}`,
    `${WK.calls.filter(called).map(c => EM[grade(c)]).join('')} calls`,
    `Season: ${t.right}/${t.graded} right, ${t.exact} exact`,
    `Can you beat our chain?`,
    linkFor(legs)
  ] : [
    `My Ball and Chain GW${WK.gw}`,
    `${s.st.map(x => CH[x]).join('')} chain ${s.short}`,
    `Can you beat my chain?`,
    linkFor(legs)
  ]).join('\n');
}
const legsFor = who => who === 'us' ? ourLegs() : yourLegs();
const track = network => { if (window.gtag) window.gtag('event', 'share_click', { network }); };

// The story and link-preview cards are drawn on a canvas (js/card-draw.js) as soon as the sheet opens,
// so the PNG is ready before the tap: phones need the share call inside the tap, with no wait.
let shareWho = 'us', cardJob = 0, story = null;
const urls = [];
const blobUrl = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
const liveFor = legs => Object.fromEntries(legs.map(c => [c.id, provOf(c)]).filter(([, pv]) => pv));
function storyBusy(on) {
  for (const id of ['share-story', 'dl-story']) { const b = $(id); b.disabled = on; b.setAttribute('aria-busy', String(on)); }
  document.querySelector('.share-story-t').textContent = on ? 'MAKING YOUR CARD' : 'SHARE TO STORY';
}
async function buildCards(who, legs) {
  const job = ++cardJob;
  story = null; storyBusy(true);
  while (urls.length) URL.revokeObjectURL(urls.pop());
  for (const id of ['q-story', 'f-story', 'f-og']) $(id).removeAttribute('src');
  try {
    const model = cardModel({ who, legs, weeks: D.weeks, gw: WK.gw, live: liveFor(legs) });
    const st = await toPng(await renderCard('story', model));
    if (job !== cardJob) return;
    story = { blob: st, name: model.file };
    const su = blobUrl(st); $('q-story').src = su; $('f-story').src = su;
    storyBusy(false);
    const og = await toPng(await renderCard('og', model));
    if (job === cardJob) $('f-og').src = blobUrl(og);
  } catch (err) {
    console.warn('Share card could not be drawn.', err);
    if (job === cardJob) { $('story-msg').textContent = 'The card could not be made on this device. Send the link instead.'; document.querySelector('.share-story-t').textContent = 'CARD UNAVAILABLE'; }
  }
}
function saveImage(blob, name) {
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 10000);
}
// SHARE TO STORY: the PNG file only. Adding text or a url makes Instagram drop its "Add to story" option.
async function shareStory() {
  if (!story) return;
  track('story');
  const file = new File([story.blob], story.name, { type: 'image/png' });
  if (typeof navigator.share === 'function' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: `Ball and Chain GW${WK.gw}` }); return; }
    catch (err) { if (err && err.name === 'AbortError') return; }   // closed the share sheet: do nothing
  }
  saveImage(story.blob, story.name);
  $('story-msg').textContent = 'Saved. Add it to your story from your photos.';
}
// SEND THE LINK: text and url, for chats.
async function shareLink() {
  const legs = legsFor(shareWho);
  track('link');
  const url = linkFor(legs), text = shareText(shareWho, legs).split('\n').slice(0, -1).join('\n');
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ title: `Ball and Chain GW${WK.gw}`, text, url }); return; }
    catch (err) { if (err && err.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); $('story-msg').textContent = 'Link copied. Paste it in the group chat.'; }
  catch { $('story-msg').textContent = 'Could not share here. Use the buttons below.'; }
}
function downloadStory() {
  if (!story) return;
  track('download');
  saveImage(story.blob, story.name);
  $('dl-msg').textContent = 'Saved to your downloads.';
}
function openShare(who) {
  const legs = legsFor(who);
  if (!legs.length) { openYours(true); return; }
  shareWho = who;
  $('sh-who').textContent = who === 'us' ? 'OUR CHAIN' : 'YOUR CHAIN';
  $('grid-text').textContent = shareText(who, legs);
  $('wa-code').textContent = shareCode(legs);
  const enc = encodeURIComponent, full = linkFor(legs), msg = shareText(who, legs);
  $('sn-wa').href = `https://wa.me/?text=${enc(msg)}`;
  $('sn-x').href = `https://twitter.com/intent/tweet?text=${enc(msg)}`;
  $('sn-fb').href = `https://www.facebook.com/sharer/sharer.php?u=${enc(full)}`;
  $('sn-yt').href = YOUTUBE_URL; $('sn-tt').href = TIKTOK_URL; $('sn-ig').href = INSTAGRAM_URL;
  $('copy-link').dataset.url = full;
  $('sheet').hidden = false; document.body.classList.add('noscroll');
  $('copy-msg').textContent = 'Pastes into WhatsApp, X and iMessage.';
  $('story-msg').textContent = 'Story posts the card to Instagram, TikTok or WhatsApp status. The link sends your chain to a chat.';
  $('dl-msg').textContent = '';
  buildCards(who, legs);
  if (window.gtag) window.gtag('event', 'slip_shared', { gw: WK.gw, who });
}
function closeShare() { $('sheet').hidden = true; document.body.classList.remove('noscroll'); }
const mobile = () => matchMedia('(max-width:1023px)').matches;
function openYours(o) { $('yours').classList.toggle('open', o); $('dock').setAttribute('aria-expanded', o); }

// ---- record page ----
function renderRecord() {
  const t = tally(D.weeks);
  $('tally').innerHTML = tallyHTML(t);
  const d = new Date(D.pulled);
  $('pulled').textContent = `Last pulled ${d.toLocaleDateString('en-GB', { ...tz, weekday:'short', day:'numeric', month:'short' })} ${hm(D.pulled)} UK. Scores are provisional until the FPL marks them final.`;
  const max = Math.max(t.right, t.home, 1);
  const wt = tally([WK]);
  $('bench-card').innerHTML = `<h2 class="label">HONEST BENCHMARK <span class="muted">SAME ${t.graded} GAMES</span></h2>
    <div class="bars"><div class="bar b-us"><span class="b-k">US</span><span class="b-t"><i style="width:${100 * t.right / max}%"></i></span><b>${t.right}</b></div>
    <div class="bar b-home"><span class="b-k">ALWAYS BACK THE HOME SIDE</span><span class="b-t"><i style="width:${100 * t.home / max}%"></i></span><b>${t.home}</b></div></div>
    <p class="fine">Right results out of ${t.graded} graded games. ${wt.home > wt.right ? `So far in GW${WK.gw} the home side is ahead of us, ${wt.home} to ${wt.right}. We show that too.` : !wt.graded ? '' : `GW${WK.gw} so far: us ${wt.right}, home side ${wt.home}.`}</p>`;
  const cellRow = (x, first, log, cls = '') => `<div class="gt-r${cls}" role="row"><span role="cell"${first[1] ? ` class="${first[1]}"` : ''}>${first[0]}</span><span role="cell" class="gt-log">${log}</span><span role="cell">${x.graded}/${x.calls}</span><span role="cell">${x.right}</span><span role="cell" class="t-ex">${x.exact}</span><span role="cell" class="t-mi">${x.miss}</span><span role="cell"><b>${x.pts}</b></span><span role="cell" class="t-mu">${x.home}</span></div>`;
  $('gw-table').innerHTML = `<div class="gt-r gt-h" role="row"><span role="columnheader">GW</span><span role="columnheader" class="gt-log">LOGGED</span><span role="columnheader">PLD</span><span role="columnheader">RIGHT</span><span role="columnheader">EXACT</span><span role="columnheader">MISS</span><span role="columnheader">PTS</span><span role="columnheader">HOME SIDE</span></div>`
    + [...D.weeks].reverse().map(w => cellRow(tally([w]), [`GW${w.gw}${w.calls.some(c => !c.ft) ? '<i class="live">LIVE</i>' : ''}`, 'gt-gw'], w.published)).join('')
    + cellRow(t, ['TOTAL', ''], '', ' gt-tot');
  $('ledger').innerHTML = [...D.weeks].reverse().map(w => {
    const x = tally([w]);
    const rows = w.calls.filter(called).map(c => { const g = grade(c);
      const note = isConditional(c) && c.cond.happened ? `<span class="lr-note"><b>Condition met:</b> ${esc(c.cond.evidence)} Graded on the ${esc(c.cond.applied.said)} call.</span>` : '';
      const tags = tagsHTML(c);
      return `<li class="lg-row v-${g}"><span class="lr-d">${wd(c.ko)} ${hm(c.ko)}</span>
        <span class="lr-m">${disc(c.h)}<span class="lr-t">${TEAM[c.h][0]} <b>${c.ft ? c.ft[0] + '-' + c.ft[1] : 'v'}</b> ${TEAM[c.a][0]}</span>${disc(c.a)}</span>
        <span class="lr-c"><span class="pk-k">WE SAID</span>${pickHTML(c)}${tags ? `<span class="tags">${tags}</span>` : ''}</span>
        <span class="vchip v-${g}">${VERD[g]}${g !== 'open' ? ' · ' + PTS[g] : ''}</span>${note}</li>`; }).join('');
    return `<section class="lg-week"><h3 class="lg-h"><span class="lg-gw">GW${w.gw}</span><span class="lg-meta">Logged ${w.published}${w.video ? ` · <a href="https://youtu.be/${w.video}?utm_source=bcsite&utm_medium=record&utm_campaign=gw${w.gw}">video</a>` : ''}</span><span class="lg-sum">${x.right} right · ${x.exact} exact · ${x.miss} missed${x.graded < x.calls ? ` · ${x.calls - x.graded} to play` : ''}</span></h3><ol class="lg-rows">${rows}</ol></section>`;
  }).join('');
}

// ---- boot ----
document.addEventListener('click', e => {
  const a = e.target.closest('.add'); if (a) { const id = a.dataset.id; picks = picks.includes(id) ? picks.filter(x => x !== id) : [...picks, id]; if (window.gtag) window.gtag('event', 'slip_built', { gw: WK.gw, picks: picks.length }); renderDays(); renderYours(); const b = document.querySelector(`.add[data-id="${id}"]`); b && b.focus({ preventScroll:true }); return; }
  const od = e.target.closest('[data-odds]'); if (od) { const c = WK.calls.find(x => x.id === od.dataset.odds); return openOdds({ id: matchId(ODDS, WK.gw, c.id), title: `${TEAM[c.h][0]} v ${TEAM[c.a][0]}`, call: pickHTML(c) }); }
  const sh = e.target.closest('[data-share]'); if (sh) return openShare(sh.dataset.share);
  const nw = e.target.closest('[data-net]'); if (nw && window.gtag) window.gtag('event', 'share_click', { network: nw.dataset.net });
  if (e.target.closest('[data-close]')) return closeShare();
  const ev = e.target.closest('[data-ev]'); if (ev && window.gtag) window.gtag('event', ev.dataset.ev, { gw: WK.gw, app: ev.dataset.app || undefined });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('sheet') && !$('sheet').hidden) closeShare(); else if ($('yours')) openYours(false); } });

fetch(BASE + 'data/record.json', { cache: 'no-cache' }).then(r => r.json()).then(d => {
  D = d; WK = d.weeks.reduce((a, b) => (b.gw > a.gw ? b : a)); KEY = `bc-gw${WK.gw}-picks`;
  if (PAGE === 'record') return renderRecord();
  let saved = []; try { saved = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch {}
  picks = Q.get('c') ? idsFromCode(Q.get('c'), WK.calls) : saved;
  picks = picks.filter(id => WK.calls.some(c => c.id === id));
  renderHero(); renderDays(); renderYours();
  fetch(BASE + 'data/odds.json', { cache: 'no-cache' }).then(r => r.json()).then(o => { ODDS = o; renderDays(); }).catch(() => {});
  liveLoop();
  const t = tally(D.weeks);
  $('tally').innerHTML = tallyHTML(t);
  $('bench').innerHTML = `Backing the home side every time would have <b>${t.home}</b> right from the same ${t.graded} games. We have <b>${t.right}</b>.`;
  $('add-ours').addEventListener('click', () => { WK.chain.forEach(id => { const c = WK.calls.find(x => x.id === id); if (!started(c) && !picks.includes(id)) picks.push(id); }); renderDays(); renderYours(); if (mobile()) openYours(true); });
  $('dock').addEventListener('click', () => { if (!picks.length) $('add-ours').click(); else openYours(true); });
  $('yc-close').addEventListener('click', () => openYours(false));
  new IntersectionObserver(([e]) => document.body.classList.toggle('dock-on', !e.isIntersecting), { rootMargin: '0px 0px -40% 0px' }).observe(document.querySelector('.ourchain'));
  $('copy-link').addEventListener('click', async () => { if (window.gtag) window.gtag('event', 'share_click', { network: 'copy_link' }); try { await navigator.clipboard.writeText($('copy-link').dataset.url); $('copy-msg').textContent = 'Copied'; } catch { $('copy-msg').textContent = 'Could not copy. Select the link in the message above.'; } });
  $('share-story').addEventListener('click', shareStory);
  $('share-link').addEventListener('click', shareLink);
  $('dl-story').addEventListener('click', downloadStory);
  $('copy-text').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('grid-text').textContent); $('copy-msg').textContent = 'Copied. Paste it in the group chat.'; } catch { $('copy-msg').textContent = 'Select the text above to copy it.'; } });
});
