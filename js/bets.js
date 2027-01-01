// Renders our bet chains on the home page (#bets-list) and the record page (#bets-record).
import { nameOf, betStatus, legStates, entryDecimal, fractionText, returns, slipReturns, bestReturns, profit, totals, latestWeek, money, signedMoney } from './bets-core.js?v=35';
const BASE = '/';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const tz = { timeZone:'Europe/London' };
const when = iso => { const d = new Date(iso); return `${d.toLocaleDateString('en-GB', { ...tz, weekday:'short', day:'numeric', month:'short' })} ${d.toLocaleTimeString('en-GB', { ...tz, hour:'2-digit', minute:'2-digit' })} UK`; };
const STATUS = { pending: 'Pending', landed: 'Landed', lost: 'Lost' };
const PILL = { pending: 'k-live', landed: 'k-gold', lost: 'k-snap' };
const WORD = { cyan: 'TO PLAY', gold: 'LANDED', snap: 'MISSED', dark: 'DARK' };

// "23:44, 20 Dec" in UK time
const snap = iso => { const d = new Date(iso); return `${d.toLocaleTimeString('en-GB', { ...tz, hour:'2-digit', minute:'2-digit' })}, ${d.toLocaleDateString('en-GB', { ...tz, day:'numeric', month:'short' })}`; };
const priceOf = e => { const dec = entryDecimal(e); return e.combined ? dec.toFixed(2) : e.fractional || fractionText(dec) || dec.toFixed(2); };
const priced = bet => (bet.oddsHistory || []).filter(e => entryDecimal(e) != null);

export const oddsLine = b => {
  const hist = priced(b).sort((x, y) => new Date(x.at) - new Date(y.at));
  const slip = slipReturns(b);
  if (!hist.length && slip == null) return esc(b.oddsNote || 'Odds at publication: added shortly');
  const last = hist[hist.length - 1], first = hist[0];
  const at = e => (e.bookmaker ? ` at ${esc(e.bookmaker)}` : '');
  if (slip != null && !hist.length) return `Our bet returns ${money(slip)}${at(b.placed)}.${b.oddsNote ? ` ${esc(b.oddsNote)}` : ''}`;
  if (slip != null) {
    const best = bestReturns(b), better = best != null && best > slip;
    let t = `Our bet returns ${money(slip)}${at(b.placed)}. ${better ? 'Better odds available' : 'Best odds'} at time of writing: ${priceOf(last)}${at(last)}, as of ${snap(last.at)}`;
    t += better ? `, where ${money(b.stake)} returns ${money(best)}.` : '.';
    return b.oddsNote ? `${t} ${esc(b.oddsNote)}` : t;
  }
  let t = hist.length === 1
    ? `Best odds ${priceOf(last)}${at(last)}, as of ${snap(last.at)}.`
    : `Best odds ${priceOf(last)}${at(last)}. Updated ${snap(last.at)}. First price ${priceOf(first)}${at(first)}, as of ${snap(first.at)}.`;
  const r = returns(b);
  if (r != null && b.stake != null) t += ` ${money(b.stake)} returns ${money(r)}.`;
  if (b.oddsNote) t += ` ${esc(b.oddsNote)}`;
  if (b.planned) t += ' Not placed yet: we check team news and fitness first.';
  return t;
};

function chainArt(b) {
  const st = legStates(b.legs), n = b.legs.length;
  const side = i => { const a = st[i], c = st[i + 1]; return (a === 'snap' || c === 'snap' || a === 'dark' || c === 'dark') ? 'dark' : (a === 'gold' && c === 'gold') ? 'gold' : 'cyan'; };
  const sides = b.legs.slice(0, -1).map((_, i) => `<img class="side" style="left:${(100 * (i + 1) / n).toFixed(3)}%" src="${BASE}img/side_${side(i)}.png" alt="">`).join('');
  return `<div class="ch-row" style="--n:${n}">${b.legs.map((_, i) => `<div class="lk lk-${st[i]}"><img class="face" src="${BASE}img/link_${st[i]}.png" alt=""><span class="lg-l"><span class="bt-num">${i + 1}</span></span></div>`).join('')}${sides}</div>`;
}

// A planned bet reads TO CONFIRM until we place it.
const pillText = (b, s) => (b.planned && s === 'pending' ? 'To confirm' : STATUS[s]);

export function betHTML(b) {
  const s = betStatus(b), st = legStates(b.legs), n = b.legs.length;
  return `<article class="bet bet-${b.tier} bet-${s}" data-bet="${esc(b.id)}">
    <div class="oc-head"><h3 class="label">${esc(nameOf(b)).toUpperCase()} <span class="muted">${n} ${n === 1 ? 'LINK' : 'LINKS'}</span></h3><p class="oc-status ${PILL[s]} bt-pill">${b.stake == null ? 'STAKE' : `${money(b.stake)} STAKE ·`} ${pillText(b, s)}</p></div>
    <div class="chain bet-chain" style="--n:${n}" role="img" aria-label="${esc(nameOf(b))} chain, ${n} ${n === 1 ? 'link' : 'links'}: ${pillText(b, s).toLowerCase()}">${chainArt(b)}</div>
    <ol class="yc-legs bt-legs">${b.legs.map((l, i) => `<li class="st-${st[i]}"><span class="n">${i + 1}</span><span class="t">${esc(l.label)}${l.cond && l.result == null ? `<small class="bt-if">${esc(l.cond)}</small>` : ''}</span><span class="w">${WORD[st[i]]}</span></li>`).join('')}</ol>
    <p class="bt-odds">${oddsLine(b)}</p>
  </article>`;
}

function renderHome(d) {
  const el = document.getElementById('bets-list'); if (!el) return;
  const now = latestWeek(d.bets), main = now.find(b => b.tier === 'chain'), line = document.getElementById('oc-odds');
  const others = now.filter(b => b !== main);   // with no other bet this week, the chain itself is listed, not left as an empty box
  if (main && line && others.length) { line.innerHTML = `<b>${main.stake == null ? 'Stake to confirm.' : `${money(main.stake)} stake.`}</b> ${oddsLine(main)}`; line.hidden = false; }  // our main chain has its own card already
  el.innerHTML = (others.length ? others : now).map(betHTML).join('');
}
function renderRecord(d) {
  const el = document.getElementById('bets-record'); if (!el) return;
  const t = totals(d.bets), pl = t.complete ? signedMoney(t.profit) : 'Pending odds';
  const cell = (k, n, sub, cls = '') => `<div class="cell ${cls}"><span class="c-k">${k}</span><b class="c-n">${n}</b><span class="c-s">${sub}</span></div>`;
  el.querySelector('.bets-tally').innerHTML = cell('BETS PLACED', t.placed, 'each one its own chain')
    + cell('LANDED', t.landed, 'every link held') + cell('LOST', t.lost, 'a link snapped') + cell('PENDING', t.pending, 'still to play')
    + cell('TOTAL STAKED', money(t.staked), 'all placed bets') + cell('TOTAL RETURNED', money(t.returned), 'landed bets only')
    + cell('PROFIT OR LOSS', pl, t.complete ? 'returned minus staked, settled bets' : 'odds not yet added', t.complete && t.profit < 0 ? 'c-miss' : '');
  el.querySelector('.bets-list').innerHTML = d.bets.slice().reverse().sort((x, y) => y.gw - x.gw).map(b => {
    const s = betStatus(b), p = profit(b);
    return `<li class="bt-row"><span class="bt-r-t">${esc(nameOf(b))} <small>GW${b.gw} · ${b.legs.length} ${b.legs.length === 1 ? 'link' : 'links'} · ${b.stake == null ? 'stake to confirm' : `${money(b.stake)} stake`}</small></span><span class="oc-status ${PILL[s]} bt-pill">${pillText(b, s)}</span><span class="bt-r-o">${oddsLine(b)}</span><span class="bt-r-p">${s === 'pending' ? 'P/L: pending' : p == null ? 'P/L: pending odds' : 'P/L: ' + signedMoney(p)}</span></li>`;
  }).join('');
}
fetch(BASE + 'data/bets.json', { cache: 'no-cache' }).then(r => r.json()).then(d => { if (!d || !Array.isArray(d.bets)) return; renderHome(d); renderRecord(d); })
  .catch(() => { for (const id of ['bets-home', 'bets-record']) { const e = document.getElementById(id); if (e) e.hidden = true; } });
