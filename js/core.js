// Pure grading logic for Ball and Chain. No DOM access, so it can be tested with `node --test`.
// Rule: we grade what we actually said. Conditional calls are graded on what happened. Hedges are tagged.

export const PTS = { exact: 3, result: 1, miss: 0 };

export const outcome = (h, a) => (h > a ? 'H' : h < a ? 'A' : 'D');

// The call that applies once any condition has been resolved.
export const effective = c => (c.cond && c.cond.happened != null ? (c.cond.happened ? { ...c, call: null, alts: [], ...c.cond.applied } : c) : c);

export const scoreOpts = c => { const e = effective(c); return [e.call, ...(e.alts || [])].filter(Boolean); };
export const outcomeOpts = c => {
  const e = effective(c);
  const set = new Set(e.picks && e.picks.length ? e.picks : scoreOpts(c).map(s => outcome(s.h, s.a)));
  return [...set];
};
// A fixture marked todo has no call from us yet: never listed or graded. It can still carry a both teams to score link.
export const called = c => !c.todo;
export const isHedge = c => { const e = effective(c); return (e.alts || []).length > 0 || (!e.call && (e.picks || []).length > 1); };
export const isConditional = c => !!(c.cond && c.cond.happened != null);

export function grade(c) {
  if (!c.ft) return 'open';
  if (scoreOpts(c).some(s => s.h === c.ft[0] && s.a === c.ft[1])) return 'exact';
  return outcomeOpts(c).includes(outcome(c.ft[0], c.ft[1])) ? 'result' : 'miss';
}

export function tally(weeks) {
  const t = { calls: 0, graded: 0, exact: 0, result: 0, miss: 0, home: 0, pts: 0, hedged: 0 };
  for (const w of weeks) for (const c of w.calls.filter(called)) {
    t.calls++;
    if (!c.ft) continue;
    t.graded++;
    const g = grade(c);
    t[g]++; t.pts += PTS[g];
    if (c.ft[0] > c.ft[1]) t.home++;
    if (g !== 'miss' && isHedge(c)) t.hedged++;
  }
  t.right = t.exact + t.result;
  return t;
}

// ---- the chain: first miss snaps it, everything after goes dark ----
// A chain link can also carry a goals line (c.under = 3.5). The call itself is still graded on what we said.
export const overLine = (c, ft = c.ft) => !!(c.under && ft && ft[0] + ft[1] > c.under);
// A link can also be both teams to score (c.btts): it lands on the goals alone, whatever the result.
// Or it can need a winning margin (c.margin = 2): the side we backed has to win by that many goals.
export const chainLegs = (week, legs) => legs.map(c => { const u = (week.chainUnder || {})[c.id], b = (week.chainBtts || []).includes(c.id), m = (week.chainMargin || {})[c.id]; return u || b || m ? { ...c, ...(u ? { under: u } : {}), ...(b ? { btts: true } : {}), ...(m ? { margin: m } : {}) } : c; });
const shortOfMargin = c => !!(c.margin && c.ft && (outcomeOpts(c)[0] === 'A' ? c.ft[1] - c.ft[0] : c.ft[0] - c.ft[1]) < c.margin);
export const legGrade = c => (c.btts ? (!c.ft ? 'open' : c.ft[0] > 0 && c.ft[1] > 0 ? 'result' : 'miss') : c.margin ? (!c.ft ? 'open' : shortOfMargin(c) ? 'miss' : 'result') : overLine(c) ? 'miss' : grade(c));
export function chainStates(legs) {
  let broken = false;
  return legs.map(c => {
    const g = legGrade(c);
    if (broken) return 'dark';
    if (g === 'miss') { broken = true; return 'snap'; }
    return g === 'open' ? 'cyan' : 'gold';
  });
}

export function chainSummary(legs) {
  const st = chainStates(legs), n = legs.length;
  const landed = st.filter(s => s === 'gold').length, open = st.filter(s => s === 'cyan').length, snapAt = st.indexOf('snap');
  if (snapAt >= 0) return { st, landed, open, txt: `SNAPPED AT LINK ${snapAt + 1}`, short: `${landed}/${n}`, kind: 'snap' };
  if (!open) return { st, landed, open, txt: `CHAIN LANDED · ${n} OF ${n}`, short: `${n}/${n}`, kind: 'gold' };
  return { st, landed, open, txt: `${landed} OF ${n} LANDED · ${open} TO PLAY`, short: `${landed}/${n}`, kind: 'live' };
}

export const shareCode = legs => legs.map(c => c.h).join('-');
// "MCI-ARS-BHA" back to call ids (home team codes are unique within a gameweek)
export const idsFromCode = (code, calls) =>
  String(code || '').toUpperCase().split('-').map(h => calls.find(c => c.h === h)).filter(Boolean).map(c => c.id);

// Premier League team codes: short name and kit colour (used for the team discs).
export const TEAM = { ARS:['Arsenal','#EF0107'], AVL:['Villa','#95BFE5'], BOU:['Bournemouth','#DA291C'], BRE:['Brentford','#E30613'], BHA:['Brighton','#0057B8'],
  CHE:['Chelsea','#034694'], COV:['Coventry','#59CBE8'], CRY:['Palace','#1B458F'], EVE:['Everton','#003399'], FUL:['Fulham','#FFFFFF'], HUL:['Hull','#F5A12D'],
  IPS:['Ipswich','#3A64A3'], LEE:['Leeds','#FFCD00'], LIV:['Liverpool','#C8102E'], MCI:['Man City','#6CABDD'], MUN:['Man Utd','#DA291C'], NEW:['Newcastle','#BBBBBB'],
  NFO:['Forest','#DD0000'], SUN:['Sunderland','#EB172B'], TOT:['Spurs','#EEEEEE'] };

// ---- pick display: the outcome we backed (line 1) and every score we stated (line 2) ----
const ORDER = { H: 0, D: 1, A: 2 };
export function outcomeLabel(c) {
  const o = outcomeOpts(c).sort((x, y) => ORDER[x] - ORDER[y]);
  const one = k => (k === 'H' ? `${c.h} WIN` : k === 'A' ? `${c.a} WIN` : 'DRAW');
  if (o.length === 1) return one(o[0]);
  if (o.length === 2) return o[0] === 'H' && o[1] === 'A' ? `${c.h} OR ${c.a}` : `${o[0] === 'H' ? c.h : c.a} OR DRAW`;
  return 'ANY RESULT';
}
export const scoreList = c => scoreOpts(c).map(s => `${s.h}-${s.a}`);
export const scoreText = c => scoreList(c).join(' · ');
