import { TEAM } from './core.js?v=33';
import { IOS_URL, PLAY_URL, deviceStore } from './coach-core.js?v=33';
import { YOUTUBE_URL, isFreeHitFile, pickWeek, captainOf, computedTotal, actualTotal, compare, keyOf, money, pts } from './freehit-core.js?v=33';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const has = v => typeof v === 'number' && Number.isFinite(v);
const disc = code => `<span class="disc" style="--tc:${(TEAM[code] || ['', '#78839A'])[1]}" aria-hidden="true">${esc(code || '')}</span>`;
const POS_WORD = { GK: 'KEEPER', DEF: 'DEFENDER', MID: 'MIDFIELDER', FWD: 'FORWARD' };
const tz = { timeZone: 'Europe/London' };
const when = iso => { const d = new Date(iso); return `${d.toLocaleDateString('en-GB', { ...tz, weekday: 'short', day: 'numeric', month: 'short' })} ${d.toLocaleTimeString('en-GB', { ...tz, hour: '2-digit', minute: '2-digit' })}`; };

import { percents, isClosed, readStored, writeStored, viewState, loadAllResults, castVote, votesLine, label as voteLabel } from './vote-core.js?v=33';
let W = null, SIDE = null, VOTE_CFG = null;
const ST = {};   // per poll: { stored, closed, unavailable, notopen, counts, total }

function ptsCell(p) {
  if (!has(p.actual)) return `<span class="fh-pt"><b>${pts(p.predicted)}</b></span>`;
  // The captain's points count twice, so the row shows what he added to the total.
  const note = p.captain ? `${p.actual} x 2` : has(p.predicted) ? `pred ${pts(p.predicted)}` : '';
  return `<span class="fh-pt fh-pt-act"><b>${p.captain ? p.actual * 2 : p.actual}</b>${note ? `<small>${note}</small>` : ''}</span>`;
}
function row(p, diffKeys, who) {
  const diff = diffKeys.has(keyOf(p));
  return `<li class="fh-row ${diff ? 'is-diff fh-diff-' + who : 'is-same'}">
    <span class="fh-pos">${esc(p.pos)}</span>${disc(p.team)}
    <span class="fh-id"><b class="fh-nm">${esc(p.name)}${p.captain ? ' <i class="fh-c" title="Captain"><span class="sr-only">Captain</span><span aria-hidden="true">C</span></i>' : p.vice ? ' <i class="fh-c fh-vc" title="Vice-captain"><span class="sr-only">Vice-captain</span><span aria-hidden="true">V</span></i>' : ''}</b><span class="fh-fx">${esc(p.fx)}</span></span>
    <span class="fh-pr">${money(p.price)}</span>${ptsCell(p)}</li>`;
}
const benchScored = team => { const b = team.bench || []; return b.length > 0 && b.every(x => has(x.actual)); };
function benchTotal(team) { if (benchScored(team)) return team.bench.reduce((t, b) => t + b.actual, 0); return Math.round((team.bench || []).reduce((t, b) => t + (has(b.predicted) ? b.predicted : 0), 0) * 10) / 10; }
function benchLine(team, allNote) {
  const done = benchScored(team);
  const rows = (team.bench || []).map(b => `<li class="fh-brow"><span class="fh-brole">${esc(b.role || '')}</span>${disc(b.team)}
    <span class="fh-id"><b class="fh-bnm">${esc(b.name)}</b>${b.fx ? `<span class="fh-fx">${esc(b.fx)}</span>` : ''}</span>${done ? `<span class="fh-bpt">${b.actual}</span>` : has(b.predicted) ? `<span class="fh-bpt">${pts(b.predicted)}</span>` : ''}</li>`).join('');
  return `<div class="fh-bench"><div class="fh-bench-h"><span class="c-k">BENCH</span><span class="fh-btot"><span class="c-k">${done ? 'Bench scored' : 'Bench total'}</span> <b>${done ? benchTotal(team) : pts(benchTotal(team))}</b></span></div><ol class="fh-brows">${rows}</ol>${allNote ? `<p class="fh-bnote">${esc(allNote)}</p>` : ''}</div>${team.benchNote ? `<p class="fh-benchnote">${esc(team.benchNote)}</p>` : ''}`;
}
function teamCard(team, who, diffKeys, allNote) {
  const act = actualTotal(team);
  const total = has(act)
    ? `<div class="fh-tot fh-tot-gold"><span class="c-k">SCORED</span><b>${act}</b><span class="c-s">${has(team.predicted) ? `predicted ${pts(team.predicted)}` : 'FPL points, captain counted twice'}</span></div>`
    : `<div class="fh-tot"><span class="c-k">PREDICTED</span><b>${pts(team.predicted)}</b><span class="c-s">FPL points, captain counted twice</span></div>`;
  const cap = captainOf(team);
  return `<article class="pc pc-${who === 'coach' ? 'ai' : 'simon'} fh-team" aria-label="${esc(team.label)}'s team">
    <header class="pc-head"><span class="fh-who"><img src="/img/${who === 'coach' ? 'fpl.png' : 'simon_avatar.webp'}" alt="" width="28" height="28"><span class="label">${esc(team.label)}</span></span><span class="oc-status k-none">${esc(team.formation)}</span></header>
    ${total}
    <p class="fh-built">${esc(team.built)}${cap ? ` Captain: ${esc(cap.name)}.` : ''}</p>
    <ol class="fh-rows">${team.players.map(p => row(p, diffKeys, who)).join('')}</ol>
    ${benchLine(team, allNote)}
  </article>`;
}
function side(p, who, label) {
  if (!p) return `<div class="fh-side fh-side-${who}"><span class="c-k">${label}</span><p class="fh-none">Same position, no change.</p></div>`;
  const big = has(p.actual)
    ? `<span class="fh-sn fh-sn-gold"><span class="c-k">SCORED</span><b>${p.actual}</b><span class="c-s">${has(p.predicted) ? `predicted ${pts(p.predicted)}` : 'FPL points'}</span></span>`
    : `<span class="fh-sn"><span class="c-k">PREDICTED</span><b>${pts(p.predicted)}</b><span class="c-s">FPL points</span></span>`;
  return `<div class="fh-side fh-side-${who}"><span class="c-k">${label}</span>
    <span class="fh-sp">${disc(p.team)}<span class="fh-id"><b class="fh-nm">${esc(p.name)}</b><span class="fh-fx">${esc(p.fx)}</span><span class="fh-pr2">${money(p.price)}</span></span></span>${big}</div>`;
}
function resBlock() {
  return `<div class="fh-res" hidden>
        <div class="fh-bar" aria-hidden="true"><span class="fh-bar-c"></span><span class="fh-bar-s"></span></div>
        <div class="fh-res-n"><span class="fh-res-c"><b class="fh-pc-c"></b> <span class="fh-n-c"></span></span><span class="fh-res-s"><b class="fh-pc-s"></b> <span class="fh-n-s"></span></span></div>
        <p class="fh-res-t"></p>
      </div>`;
}
function diffVote(d) {
  const id = `fhv-${d.poll}`;
  return `<div class="fh-dv" data-poll="${esc(d.poll)}" data-lc="${esc(d.coach.name)}" data-ls="${esc(d.simon.name)}" role="group" aria-labelledby="${id}">
    <p class="fh-dv-h c-k" id="${id}">YOUR VOTE: ${esc(d.coach.name)} OR ${esc(d.simon.name)}?</p>
    <div class="fh-vote-btns fh-dv-btns">
      <button type="button" class="btn fh-vb fh-vb-coach" data-choice="coach"><span class="fh-vb-t">${esc(d.coach.name)}</span><span class="fh-vb-s"></span></button>
      <button type="button" class="btn fh-vb fh-vb-simon" data-choice="simon"><span class="fh-vb-t">${esc(d.simon.name)}</span><span class="fh-vb-s"></span></button>
    </div>
    ${resBlock()}
    <p class="fh-msg fh-vmsg" role="status" aria-live="polite"></p>
  </div>`;
}
function diffCards(diffs) {
  // Match-ups with a vote come first, so cards without one sit together.
  return [...diffs].sort((a, b) => !!b.poll - !!a.poll).map((d, i) => `<article class="pc fh-vote" aria-label="Difference ${i + 1} of ${diffs.length}">
    <header class="pc-head"><span class="label">${i + 1} OF ${diffs.length}</span><span class="oc-status k-none">${d.pos.split('/').map(x => POS_WORD[x] || esc(x)).join(' v ')}</span></header>
    <div class="fh-vs">${side(d.coach, 'ai', 'THE COACH')}<span class="fh-v" aria-hidden="true">v</span>${side(d.simon, 'simon', 'SIMON')}</div>
    ${d.note ? `<p class="pc-why">${esc(d.note)}</p>` : ''}
    ${d.poll && d.coach && d.simon ? diffVote(d) : ''}
  </article>`).join('');
}
function ctaBlock() {
  const ios = `<a class="btn btn-primary" data-store="ios" data-ev="app_click" data-app="fpl_ios" href="${IOS_URL}" target="_blank" rel="noopener"><span>APP STORE</span></a>`;
  const and = `<a class="btn btn-ghost" data-store="android" data-ev="app_click" data-app="fpl_android" href="${PLAY_URL}" target="_blank" rel="noopener"><span>GOOGLE PLAY</span></a>`;
  const btns = SIDE === 'ios' ? ios : SIDE === 'android' ? and : ios + and;
  return `<aside class="fh-cta" aria-label="FPL Coach AI">
    <img class="fh-cta-ic" src="/img/fpl.png" alt="" width="48" height="48">
    <p class="fh-cta-t"><b>Built with FPL Coach AI.</b> Get captain picks and chip advice for your own squad in FPL Coach AI.</p>
    <div class="fh-cta-b${SIDE === 'desktop' ? '' : ' is-one'}">${btns}</div>
  </aside>`;
}
const shareIc = '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 002 2h10a2 2 0 002-2v-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function render() {
  const el = $('freehit'), w = W;
  const { shared, differences } = compare(w);
  const scored = has(actualTotal(w.coach)) && has(actualTotal(w.simon));
  const ck = new Set(differences.filter(d => d.coach).map(d => keyOf(d.coach)));
  const sk = new Set(differences.filter(d => d.simon).map(d => keyOf(d.simon)));
  const locked = new Date(w.deadline_utc) <= new Date();
  el.innerHTML = `
    <div class="sec-head"><h2 id="fh-h" class="h-sec">GW${w.gw} FREE HIT: THE COACH vs SIMON</h2>
      <span class="oc-status ${locked ? 'k-none' : 'k-live'}">${scored ? 'FULL TIME' : locked ? 'TEAMS LOCKED' : 'DEADLINE ' + when(w.deadline_utc).toUpperCase() + ' GMT'}</span></div>
    <p class="fh-lede">${scored ? '' : 'Same budget, same rules. '}1 team built by the Coach, 1 built by Simon. <b>${shared.length} of 11 starters are the same</b>, so it ${scored ? 'came' : 'comes'} down to ${differences.length} players.</p>
    <p class="fh-budget"><span class="c-k">BUDGET</span><b>${money(w.budget)}</b><span>${esc(w.budgetNote || '')}</span></p>
    ${w.disclaimer ? `<p class="fh-disclaimer" role="note">${esc(w.disclaimer)}</p>` : ''}
    <p class="fh-key"><span class="fh-ki"><span class="fh-sw fh-sw-same" aria-hidden="true"></span>Shaded rows: picked by both teams</span><span class="fh-ki"><span class="fh-sw fh-sw-diff" aria-hidden="true"></span>Bright edge: the ${differences.length} differences</span></p>
    <div class="fh-teams">
      <div class="fh-col">${teamCard(w.coach, 'coach', ck, w.benchNoteAll)}${ctaBlock()}</div>
      <div class="fh-col">${teamCard(w.simon, 'simon', sk, w.benchNoteAll)}</div>
    </div>
    ${w.benchSummary ? `<p class="fh-benchsum">${esc(w.benchSummary)}</p>` : ''}
    <div class="pc fh-ballot" id="fh-ballot" data-poll="${esc(VOTE_CFG && VOTE_CFG.poll)}" data-lc="The Coach" data-ls="Simon">
      <div class="fh-ballot-t"><h3 class="label" id="fh-vote-h">Cast your vote: which team gets your Free Hit?</h3></div>
      <div class="fh-vote-btns" role="group" aria-labelledby="fh-vote-h">
        <button type="button" class="btn fh-vb fh-vb-coach" data-choice="coach"><span class="fh-vb-t">The Coach</span><span class="fh-vb-s" aria-live="off"></span></button>
        <button type="button" class="btn fh-vb fh-vb-simon" data-choice="simon"><span class="fh-vb-t">Simon</span><span class="fh-vb-s" aria-live="off"></span></button>
      </div>
      ${resBlock()}
      <p class="fh-msg fh-vmsg" role="status" aria-live="polite"></p>
      <p class="fh-yt-fallback" hidden>Votes are unavailable right now. <a data-ev="video_click" href="${YOUTUBE_URL}" target="_blank" rel="noopener">Vote in the comments on our YouTube video</a></p>
      <div class="fh-ballot-b">
        <button type="button" class="btn btn-ghost" id="fh-share" data-ev="share_click">${shareIc}<span>SHARE WITH MATES</span></button>
        <a class="fh-yt-link" id="fh-yt" data-ev="video_click" href="${YOUTUBE_URL}" target="_blank" rel="noopener">Or tell us why in the YouTube comments</a>
      </div>
      <p class="fh-msg" id="fh-msg" role="status" aria-live="polite"></p>
    </div>
    <div class="fh-diffs" id="fh-diffs">
      <div class="sec-head"><h3 class="h-sec">THE ${differences.length} DIFFERENCES: <span class="fh-accent">${scored ? 'THE SCORES' : 'YOU VOTE'}</span></h3></div>
      ${w.story ? `<p class="fh-lede">${esc(w.story)}</p>` : ''}
      <div class="fh-vgrid">${diffCards(differences)}</div>
    </div>
    <div class="fh-notes pc" id="fh-notes"><h3 class="label">HONEST NOTES</h3><ul>${(w.notes || []).map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`;
  el.hidden = false;
  document.querySelectorAll('#freehit [data-store]').forEach(a => { if (SIDE !== 'desktop' && a.dataset.store !== SIDE) a.remove(); });
  $('fh-share').addEventListener('click', share);
  setupVote();
}

function roots() { return [...document.querySelectorAll('#freehit [data-poll]')]; }
function paint(root) {
  const S = ST[root.dataset.poll] || { unavailable: true };
  const state = viewState(S), team = root.id === 'fh-ballot';
  const locked = state !== 'idle' || !!S.notopen;
  const lab = c => (c === 'coach' ? root.dataset.lc : root.dataset.ls);
  root.dataset.state = S.notopen ? 'notopen' : state;
  root.querySelectorAll('.fh-vb').forEach(b => {
    const mine = S.stored === b.dataset.choice;
    b.disabled = locked;
    b.classList.toggle('is-mine', mine);
    b.setAttribute('aria-pressed', mine ? 'true' : 'false');
    b.querySelector('.fh-vb-s').textContent = mine ? 'You voted ' + lab(b.dataset.choice) : '';
  });
  const msg = root.querySelector('.fh-vmsg'), res = root.querySelector('.fh-res');
  if (S.notopen) {
    msg.textContent = 'Votes open shortly'; res.hidden = true; return;
  }
  msg.textContent = state === 'closed' ? 'Voting closed. Final result below.' : state === 'voted' ? (team ? 'Thanks, your vote is in.' : '') : '';
  const un = state === 'unavailable', fb = root.querySelector('.fh-yt-fallback');
  if (fb) fb.hidden = !un;
  else if (un) msg.textContent = 'Votes are unavailable right now.';
  res.hidden = un || !S.counts;
  if (un || !S.counts) return;
  const p = percents(S.counts), q = sel => root.querySelector(sel);
  q('.fh-bar-c').style.width = p.coach + '%'; q('.fh-bar-s').style.width = p.simon + '%';
  q('.fh-pc-c').textContent = lab('coach') + ' ' + p.coach + '%'; q('.fh-pc-s').textContent = lab('simon') + ' ' + p.simon + '%';
  q('.fh-n-c').textContent = '(' + S.counts.coach + ')'; q('.fh-n-s').textContent = '(' + S.counts.simon + ')';
  q('.fh-res-t').textContent = state === 'closed' ? S.total + ' votes in total' : votesLine(S.total);
}
const paintAll = () => roots().forEach(paint);

async function setupVote() {
  const v = VOTE_CFG, rs = roots();
  const polls = rs.map(r => r.dataset.poll);
  if (!v || !v.api || !v.poll) { polls.forEach(p => { ST[p] = { unavailable: true }; }); paintAll(); return; }
  polls.forEach(p => { ST[p] = { stored: readStored(localStorage, p), closed: isClosed(v), unavailable: false, notopen: false, counts: null, total: 0 }; });
  paintAll();
  rs.forEach(r => r.querySelectorAll('.fh-vb').forEach(b => b.addEventListener('click', () => doVote(r, b.dataset.choice))));
  const all = await loadAllResults(fetch.bind(window), v.api, polls);
  polls.forEach(p => {
    const r = all[p] || { kind: 'unavailable' }, S = ST[p];
    if (r.kind === 'ok') { S.counts = r.counts; S.total = r.total; S.unavailable = false; S.notopen = false; }
    else if (r.kind === 'notopen') { S.notopen = true; S.unavailable = false; }
    else S.unavailable = true;
  });
  paintAll();
}

async function doVote(root, choice) {
  const poll = root.dataset.poll, S = ST[poll], v = { api: VOTE_CFG.api, poll };
  if (!S || S.notopen || viewState(S) !== 'idle') return;
  root.querySelectorAll('.fh-vb').forEach(b => { b.disabled = true; });
  if (window.gtag) window.gtag('event', 'freehit_vote', { choice, poll, page: 'coach_freehit' });
  const r = await castVote(fetch.bind(window), v, choice);
  if (r.kind === 'voted') { S.stored = choice; writeStored(localStorage, poll, choice); }
  else if (r.kind === 'already') { S.stored = S.stored || choice; }
  else if (r.kind === 'closed') { S.closed = true; }
  else { S.unavailable = true; }
  if (r.counts) { S.counts = r.counts; S.total = r.total; S.unavailable = false; }
  paint(root);
  if (r.kind === 'already') root.querySelector('.fh-vmsg').textContent = 'You have already voted. Here is the latest result.';
}

async function share() {
  const w = W, msg = $('fh-msg');
  const url = 'https://ballandchain.si187apps.com/coach/#freehit';
  const text = `GW${w.gw} Free Hit: the Coach v Simon. ${compare(w).shared.length} of 11 starters are the same. Which team gets your vote?`;
  if (window.gtag) window.gtag('event', 'share_click', { network: typeof navigator.share === 'function' ? 'native' : 'copy_link', page: 'coach_freehit' });
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ title: `GW${w.gw} Free Hit: The Coach v Simon`, text, url }); return; }
    catch (err) { if (err && err.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); msg.textContent = 'Link copied. Paste it to your mates.'; }
  catch { msg.textContent = `Copy this link: ${url}`; }
}

SIDE = deviceStore(navigator.userAgent, navigator.platform, navigator.maxTouchPoints || 0);
fetch('/data/freehit.json', { cache: 'no-cache' }).then(r => r.json()).then(d => {
  if (!isFreeHitFile(d)) return;
  VOTE_CFG = d.vote || null;
  W = pickWeek(d);
  if (W) render();
}).catch(() => {});
