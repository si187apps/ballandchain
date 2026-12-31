// Pure logic for View from the Coach. No DOM access, so it can be tested with `node --test`.
// Rule: for each gameweek where both captains exist and both have actual FPL points,
// the captain with more actual points wins it for that side. Level points = a draw.

export const AI_URL = gw => `https://coach.si187apps.com/captain-picks/data/gw${gw}.json`;

const norm = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
export const samePlayer = (a, b) => !!a && !!b && norm(a.name) === norm(b.name) && (!a.team || !b.team || a.team === b.team);

// The Coach's captain is its top ranked captain pick.
export const aiCaptain = ai => (ai && Array.isArray(ai.captains) && ai.captains.length ? ai.captains[0] : null);

// Top N picks by predicted points (ties keep the Coach's own order).
export const topByPredicted = (list, n = 5) =>
  (list || []).map((p, i) => ({ p, i })).sort((a, b) => (b.p.predicted - a.p.predicted) || (a.i - b.i)).slice(0, n).map(x => x.p);

// Differentials are owned by under 10% of managers.
export const isDifferential = p => !!p && typeof p.ownership === 'number' && p.ownership < 10;

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Actual FPL points for a named player: Simon's entry wins if it carries them, otherwise look in the Coach's file.
export function actualFor(pick, ai) {
  if (!pick) return null;
  if (num(pick.actual) != null) return pick.actual;
  if (!ai) return null;
  const all = [...(ai.captains || []), ...(ai.differentials || [])];
  const hit = all.find(p => samePlayer(p, pick) && num(p.actual) != null);
  return hit ? hit.actual : null;
}

// One gameweek, from Simon's side: 'W', 'D', 'L', or null when it cannot be graded yet.
export function gradeCaptains(simonPts, coachPts) {
  if (num(simonPts) == null || num(coachPts) == null) return null;
  return simonPts > coachPts ? 'W' : simonPts < coachPts ? 'L' : 'D';
}

export function gradeWeek(simonWeek, ai) {
  if (!simonWeek || !simonWeek.captain || !ai) return null;
  const coach = aiCaptain(ai);
  if (!coach) return null;
  const s = actualFor(simonWeek.captain, ai), c = num(coach.actual);
  const r = gradeCaptains(s, c);
  return r ? { gw: simonWeek.gw, result: r, simon: { ...simonWeek.captain, actual: s }, coach: { name: coach.name, team: coach.team, actual: c } } : null;
}

// Running "Simon v the Coach" score. aiByGw maps gameweek number to the Coach's file.
export function runningScore(simonWeeks, aiByGw, firstGw) {
  const t = { w: 0, d: 0, l: 0, graded: 0, weeks: [], startGw: firstGw };
  for (const sw of [...(simonWeeks || [])].sort((a, b) => a.gw - b.gw)) {
    const g = gradeWeek(sw, aiByGw && aiByGw[sw.gw]);
    if (!g) continue;
    t.graded++; t[g.result.toLowerCase()]++; t.weeks.push(g);
  }
  if (t.weeks.length) t.startGw = Math.min(firstGw ?? Infinity, t.weeks[0].gw);
  return t;
}

export const simonWeek = (cfg, gw) => ((cfg && cfg.weeks) || []).find(w => w.gw === gw) || null;

// Where the gameweek stands, for the kicker and the Coach's card.
export function phase(ai, now = new Date()) {
  if (!ai) return 'none';
  if (ai.results_added || [...(ai.captains || [])].some(p => num(p.actual) != null)) return 'graded';
  return new Date(ai.deadline_utc) <= now ? 'locked' : 'open';
}

// ---- store links: the tracked pair used across the Ball and Chain pages ----
export const IOS_URL = 'https://apps.apple.com/app/apple-store/id6770571590?pt=113544812&ct=bcsite&mt=8';
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.si187apps.fplcoachai&referrer=utm_source%3Dbcsite%26utm_medium%3Dsocial%26utm_campaign%3Dorganic';

// 'ios' for iPhone, iPad (iPadOS reports as a touch Mac) and iPod, 'android' for Android, otherwise 'desktop'.
export function deviceStore(ua = '', platform = '', touchPoints = 0) {
  if (/iPhone|iPad|iPod/.test(ua) || (platform === 'MacIntel' && touchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

// ---- which Coach files to show ----
// A missing gameweek file comes back as the app's HTML page, so only a parsed object with captains counts.
export const isCoachFile = d => !!d && typeof d === 'object' && Number.isInteger(d.gw) && Array.isArray(d.captains) && d.captains.length > 0;

// Gameweeks to try, newest first, around the one in coach.json.
export const probeGws = base => [base + 2, base + 1, base, base - 1].filter(n => n >= 1 && n <= 38);

// Every file the page needs: the ones around now, plus each gameweek Simon has played, so the running score keeps them all.
export const gwsToLoad = cfg => {
  const base = (cfg && cfg.currentGw) || 17;
  return [...new Set([...probeGws(base), ...((cfg && cfg.weeks) || []).map(w => w.gw).filter(n => n <= base)])];
};

// next = the newest gameweek the Coach has published; prev = the one before it (for "last week").
export function pickWeeks(files) {
  const ok = (files || []).filter(isCoachFile).sort((a, b) => b.gw - a.gw);
  const next = ok[0] || null;
  return { next, prev: next ? ok.find(d => d.gw === next.gw - 1) || null : null };
}

// Captain slots: the Coach always; Simon only when he has named one. pair = show them side by side.
export function captainSlots(cfg, ai) {
  const sw = simonWeek(cfg, ai ? ai.gw : null);
  const simon = sw && sw.captain ? sw.captain : null;
  const coach = aiCaptain(ai);
  return { simon, coach, pair: !!(simon && coach) };
}

// "Last week, how the Coach did": the Coach's captain v the most-owned captain, and its differentials.
// Before results are added it carries the predicted figures (graded: false).
export function lastWeek(prev) {
  if (!isCoachFile(prev)) return null;
  const graded = phase(prev) === 'graded';
  const coach = aiCaptain(prev);
  const fav = prev.crowd_favourite || null, cc = prev.crowd_captain || null;
  const name = (cc && cc.name) || (fav && fav.name) || null;
  const inFile = name ? [...prev.captains, ...(prev.differentials || [])].find(p => samePlayer(p, { name })) : null;
  const crowd = name ? {
    name, team: inFile ? inFile.team : null,
    ownership: fav && samePlayer(fav, { name }) ? fav.ownership : inFile ? inFile.ownership : null,
    predicted: fav && samePlayer(fav, { name }) && num(fav.predicted) != null ? fav.predicted : inFile ? inFile.predicted : null,
    actual: cc && num(cc.actual) != null ? cc.actual : inFile && num(inFile.actual) != null ? inFile.actual : null
  } : null;
  const same = !!(crowd && samePlayer(coach, crowd));
  let verdict = null, margin = null;
  if (graded && crowd && num(coach.actual) != null && num(crowd.actual) != null) {
    margin = coach.actual - crowd.actual;
    verdict = margin > 0 ? 'ahead' : margin < 0 ? 'behind' : 'level';
  }
  const difs = (prev.differentials || []).filter(isDifferential).slice(0, 3);
  const difTotal = graded && difs.length && difs.every(p => num(p.actual) != null) ? difs.reduce((t, p) => t + p.actual, 0) : null;
  return { gw: prev.gw, graded, coach, crowd, same, verdict, margin, difs, difTotal };
}

// Simon's own picks for the gameweek the Coach has just finished, with actual points where known.
// Points come from his entry first, then the Coach's file. A pick the Coach does not list stays null
// (the page says the points land after the final game). difTotal only when all of his picks have points.
export function simonLast(cfg, prev) {
  if (!isCoachFile(prev)) return null;
  const sw = simonWeek(cfg, prev.gw);
  if (!sw || (!sw.captain && !(sw.differentials && sw.differentials.length))) return null;
  const find = x => [...prev.captains, ...(prev.differentials || [])].find(p => samePlayer(p, x)) || {};
  const fill = x => { const hit = find(x); const a = actualFor(x, prev); return { ...hit, ...x, ...(a != null ? { actual: a } : {}) }; };
  const captain = sw.captain ? fill(sw.captain) : null;
  const difs = ((sw.differentials) || []).slice(0, 3).map(fill);
  const difTotal = difs.length && difs.every(p => num(p.actual) != null) ? difs.reduce((t, p) => t + p.actual, 0) : null;
  return { gw: prev.gw, captain, difs, difTotal };
}

// ---- the Coach held to account: predicted v actual ----
// coach.json "results" holds the real FPL points for the Coach's picks, entered per gameweek:
// {gw, final, source, picks:[{name, team, display?, actual, asCaptain?}]}. Enter them after the last game.
export const resultsFor = (cfg, gw) => ((cfg && cfg.results) || []).find(r => r && r.gw === gw) || null;

// Copy of a Coach file with the entered actuals merged onto its captains and differentials.
export function applyResults(file, res) {
  if (!isCoachFile(file) || !res || !Array.isArray(res.picks)) return file;
  const merge = p => {
    const hit = res.picks.find(r => samePlayer(r, p) && num(r.actual) != null);
    if (!hit) return p;
    return { ...p, actual: hit.actual, ...(num(hit.asCaptain) != null ? { asCaptain: hit.asCaptain } : {}), ...(hit.display ? { display: hit.display } : {}) };
  };
  return { ...file, captains: file.captains.map(merge), differentials: (file.differentials || []).map(merge) };
}

// beat / missed / matched against the prediction; null until both numbers exist.
export function gradePick(predicted, actual) {
  if (num(predicted) == null || num(actual) == null) return null;
  return actual > predicted ? 'beat' : actual < predicted ? 'missed' : 'matched';
}
// A big beat: at least 2.5 times the prediction and at least 5 points clear.
export const smashed = (predicted, actual) => gradePick(predicted, actual) === 'beat' && actual >= predicted * 2.5 && actual - predicted >= 5;
export const VERDICT_WORD = { beat: 'BEAT IT', missed: 'MISSED', matched: 'MATCHED' };

const joinNames = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
// Honest one-line summary for a list of graded picks ({name, predicted, actual}); null if nothing is graded.
export function summarisePicks(picks) {
  const g = (picks || []).map(p => ({ n: p.display || p.name, v: gradePick(p.predicted, p.actual), big: smashed(p.predicted, p.actual) })).filter(x => x.v);
  if (!g.length) return null;
  const of = (v, big) => g.filter(x => x.v === v && !!x.big === !!big).map(x => x.n);
  const parts = [];
  const beat = of('beat', false), big = of('beat', true), match = of('matched', false), miss = of('missed', false);
  if (beat.length) parts.push(`${joinNames(beat)} beat ${beat.length > 1 ? 'their predictions' : 'his prediction'}`);
  if (big.length) parts.push(`${joinNames(big)} smashed ${big.length > 1 ? 'theirs' : 'it'}`);
  if (match.length) parts.push(`${joinNames(match)} matched ${match.length > 1 ? 'theirs' : 'it'}`);
  if (miss.length) parts.push(`${joinNames(miss)} fell short`);
  const beaten = g.filter(x => x.v === 'beat').length;
  return `${parts.join(', ')}. ${beaten} of ${g.length} Coach picks beat their prediction.`;
}

// Players the page leaves out for a gameweek, with the reason shown to the reader. cfg.exclude: [{gw,name,team,reason}].
export function applyExclusions(list, cfg, gw) {
  const rules = ((cfg && cfg.exclude) || []).filter(x => x && x.gw === gw);
  const excluded = [], kept = [];
  for (const p of list || []) { const r = rules.find(x => samePlayer(x, p)); (r ? excluded.push({ ...p, reason: r.reason }) : kept.push(p)); }
  return { kept, excluded };
}
