// Free Hit: The Coach vs Simon. Pure functions only, so the page logic is testable in Node.
export const YOUTUBE_URL = 'https://www.youtube.com/@BallandChain187';   // same channel link as app.js
export const POS_ORDER = ['GK', 'DEF', 'MID', 'FWD'];
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const round1 = n => Math.round(n * 10) / 10;

export const isFreeHitFile = d => !!d && Array.isArray(d.weeks);

// The week to show: the one matching currentGw, otherwise the newest by gw.
export function pickWeek(d, currentGw) {
  if (!isFreeHitFile(d) || !d.weeks.length) return null;
  const gw = currentGw ?? d.currentGw;
  return d.weeks.find(w => w.gw === gw) || [...d.weeks].sort((a, b) => b.gw - a.gw)[0];
}

export const keyOf = p => `${p.name}|${p.team}`;
export const captainOf = team => (team.players || []).find(p => p.captain) || null;

// Sum of the XI's predicted points with the captain counted twice, to 1 decimal.
export function computedTotal(team) {
  return round1((team.players || []).reduce((s, p) => s + (num(p.predicted) || 0) * (p.captain ? 2 : 1), 0));
}

// Real points total once "actual" values exist (captain doubled); null until every starter has one.
export function actualTotal(team) {
  const ps = team.players || [];
  if (!ps.length || ps.some(p => num(p.actual) == null)) return num(team.actual);
  return num(team.actual) ?? round1(ps.reduce((s, p) => s + p.actual * (p.captain ? 2 : 1), 0));
}

// Shared starters, and the differences paired by position (in listed order within a position),
// then any left over because the formations differ.
export function compare(week) {
  const c = week.coach.players, s = week.simon.players;
  const sk = new Set(s.map(keyOf)), ck = new Set(c.map(keyOf));
  const shared = c.filter(p => sk.has(keyOf(p))).map(p => p.name);
  const onlyC = c.filter(p => !sk.has(keyOf(p))), onlyS = s.filter(p => !ck.has(keyOf(p)));
  const differences = [], restC = [], restS = [];
  const add = (coach, simon) => {
    const pos = coach && simon && coach.pos !== simon.pos ? `${coach.pos}/${simon.pos}` : (coach || simon).pos;
    differences.push({ pos, coach, simon, note: (week.diffNotes && coach && week.diffNotes[coach.name]) || '', poll: (week.diffPolls && coach && week.diffPolls[coach.name]) || null });
  };
  for (const pos of POS_ORDER) {
    const a = onlyC.filter(p => p.pos === pos), b = onlyS.filter(p => p.pos === pos);
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) add(a[i], b[i]);
    restC.push(...a.slice(n)); restS.push(...b.slice(n));
  }
  // Different formations leave spare players in different positions: pair those with each other.
  for (let i = 0; i < Math.max(restC.length, restS.length); i++) add(restC[i] || null, restS[i] || null);
  return { shared, differences };
}

export const money = n => `£${Number(n).toFixed(1)}m`;
export const pts = n => Number(n).toFixed(1);
