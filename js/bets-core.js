// Pure logic for our bet chains. No DOM access, so it can be tested with `node --test`.
// Each tier is its own chain, one link per leg. It lands only if every leg holds.

// Fallback display names by tier. Each bet's own "name" field wins, so a rename is a one-line data change.
export const TIER = { banker: 'Banker', chain: 'Our chain', sunday: 'Sunday chain', hot: 'Long shot', long: 'Moon shot' };
export const nameOf = b => (b && b.name) || TIER[b && b.tier] || 'Bet';

// any false = lost, all true = landed, otherwise pending
export function betStatus(bet) {
  const r = (bet.legs || []).map(l => l.result);
  if (r.some(x => x === false)) return 'lost';
  if (r.length && r.every(x => x === true)) return 'landed';
  return 'pending';
}

// Link states for the chain art: true = gold, false = snap, first snap darkens everything after it.
export function legStates(legs) {
  let broken = false;
  return legs.map(l => {
    if (broken) return 'dark';
    if (l.result === false) { broken = true; return 'snap'; }
    return l.result === true ? 'gold' : 'cyan';
  });
}

// Accepts a decimal number (4.5), a decimal string ("4.5") or a fraction string ("7/2"). Returns decimal odds or null.
export function decimalOdds(odds) {
  if (odds == null || odds === '') return null;
  if (typeof odds === 'number') return odds > 1 ? odds : null;
  const s = String(odds).trim();
  const f = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (f) { const d = 1 + Number(f[1]) / Number(f[2]); return d > 1 ? d : null; }
  const n = Number(s);
  return Number.isFinite(n) && n > 1 ? n : null;
}

// Fraction text for a decimal price ("7/2" for 4.5), or null when no tidy fraction exists.
export function fractionText(dec) {
  if (dec == null) return null;
  const x = dec - 1;
  for (const d of [1, 2, 3, 4, 5, 6, 8, 10, 11, 20, 40]) {
    const n = Math.round(x * d);
    if (n > 0 && Math.abs(n / d - x) < 0.0005) {
      const g = ((a, b) => { while (b) [a, b] = [b, a % b]; return a; })(n, d);
      return `${n / g}/${d / g}`;
    }
  }
  return null;
}

const round2 = v => Math.round(v * 100) / 100;
export const money = v => `£${Number.isInteger(round2(v)) ? round2(v) : round2(v).toFixed(2)}`;
export const signedMoney = v => (v > 0 ? '+' : v < 0 ? '-' : '') + money(Math.abs(v));

// The price that counts: the last oddsHistory entry at or before kick-off (entries are dated snapshots, never edited).
export function settledOdds(bet) {
  const h = (bet.oddsHistory || []).filter(e => decimalOdds(e.decimal != null ? e.decimal : e.fractional) != null)
    .sort((x, y) => new Date(x.at) - new Date(y.at));
  const ko = bet.kickoff ? new Date(bet.kickoff) : null;
  const ok = ko ? h.filter(e => new Date(e.at) <= ko) : h;
  return ok.length ? ok[ok.length - 1] : null;
}
export const latestOdds = bet => { const h = (bet.oddsHistory || []).slice().sort((x, y) => new Date(x.at) - new Date(y.at)); return h.length ? h[h.length - 1] : null; };
export const entryDecimal = e => (e ? decimalOdds(e.decimal != null ? e.decimal : e.fractional) : null);

// What the best market price would return: stake x decimal odds (settled price). null while no price has been added.
export function bestReturns(bet) {
  const dec = entryDecimal(settledOdds(bet));
  return dec == null ? null : round2(bet.stake * dec);
}
// What our own slip pays, when we have it (placed.returns).
export const slipReturns = bet => { const r = bet.placed && bet.placed.returns; return typeof r === 'number' && r > 0 ? round2(r) : null; };
// Returns that count in the record: our slip first, otherwise the best market price.
export const returns = bet => slipReturns(bet) ?? bestReturns(bet);

// Profit or loss for one bet: landed = returns - stake, lost = -stake, pending = 0. null if landed with no odds.
export function profit(bet) {
  const s = betStatus(bet);
  if (s === 'lost') return -bet.stake;
  if (s === 'landed') { const r = returns(bet); return r == null ? null : round2(r - bet.stake); }
  return 0;
}

// A planned bet is shown but not placed yet, so it never counts in the totals.
export const placedOnly = bets => bets.filter(b => !b.planned);
export const latestWeek = bets => { const gw = Math.max(...bets.map(b => b.gw)); return bets.filter(b => b.gw === gw); };

export function totals(all) {
  const bets = placedOnly(all);
  const t = { placed: bets.length, landed: 0, lost: 0, pending: 0, staked: 0, returned: 0, profit: 0, complete: true };
  for (const b of bets) {
    const s = betStatus(b);
    t[s]++;
    t.staked += b.stake;
    if (s === 'landed') {
      const r = returns(b);
      if (r == null) t.complete = false; else t.returned += r;
    }
    const p = profit(b);
    if (p != null) t.profit += p;
  }
  t.staked = round2(t.staked); t.returned = round2(t.returned); t.profit = round2(t.profit);
  return t;
}

export const isBetsFile = d => !!d && Array.isArray(d.bets);
