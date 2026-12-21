// Free Hit live vote. Pure functions only, so the logic is testable in Node with a mocked fetch.
export const CHOICES = ['coach', 'simon'];
export const TIMEOUT_MS = 5000;
export const storageKey = poll => `bc_vote_${poll}`;
const n = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export const cleanCounts = c => ({ coach: n(c && c.coach), simon: n(c && c.simon) });
export const totalOf = c => { const k = cleanCounts(c); return k.coach + k.simon; };

// Whole-number percentages that always add up to 100 (largest remainder). 0 votes gives 0 and 0.
export function percents(c) {
  const k = cleanCounts(c), t = k.coach + k.simon;
  if (!t) return { coach: 0, simon: 0 };
  const coach = Math.round((k.coach / t) * 100);
  return { coach, simon: 100 - coach };
}

export const isClosed = (vote, now = new Date()) => !!(vote && vote.closesAt) && new Date(vote.closesAt) <= now;

export function readStored(storage, poll) {
  try { const v = storage.getItem(storageKey(poll)); return CHOICES.includes(v) ? v : null; } catch { return null; }
}
export function writeStored(storage, poll, choice) {
  try { storage.setItem(storageKey(poll), choice); return true; } catch { return false; }
}

// States: idle (can vote), voted (own vote shown), closed (deadline passed), unavailable (API down).
export function viewState({ stored, closed, unavailable }) {
  if (unavailable) return 'unavailable';
  if (closed) return 'closed';
  return stored ? 'voted' : 'idle';
}

export const votesLine = total => (total === 1 ? '1 vote so far' : `${total} votes so far`);
export const label = c => (c === 'coach' ? 'The Coach' : 'Simon');

async function call(fetchFn, url, init, timeoutMs) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => { if (ctl) ctl.abort(); rej(new Error('timeout')); }, timeoutMs); });
  try {
    const res = await Promise.race([fetchFn(url, { ...init, signal: ctl && ctl.signal }), timeout]);
    let body = null;
    try { body = await Promise.race([res.json(), timeout]); } catch { body = null; }
    return { status: res.status, ok: res.ok, body };
  } finally { clearTimeout(timer); }
}

// Returns { kind: 'ok', counts, total } or { kind: 'unavailable' }.
export async function loadResults(fetchFn, vote, timeoutMs = TIMEOUT_MS) {
  try {
    const r = await call(fetchFn, `${vote.api}/results?poll=${encodeURIComponent(vote.poll)}`, { method: 'GET' }, timeoutMs);
    if (!r.ok || !r.body || !r.body.counts) return { kind: 'unavailable' };
    const counts = cleanCounts(r.body.counts);
    return { kind: 'ok', counts, total: totalOf(counts) };
  } catch { return { kind: 'unavailable' }; }
}

// Returns { kind: 'voted' | 'already' | 'closed' | 'unavailable', counts?, total? }.
export async function castVote(fetchFn, vote, choice, timeoutMs = TIMEOUT_MS) {
  if (!CHOICES.includes(choice)) return { kind: 'unavailable' };
  try {
    const r = await call(fetchFn, `${vote.api}/vote`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ poll: vote.poll, choice }),
    }, timeoutMs);
    const counts = r.body && r.body.counts ? cleanCounts(r.body.counts) : null;
    if (r.status === 409 && r.body && r.body.error === 'already_voted') return { kind: 'already', counts, total: counts ? totalOf(counts) : null };
    if (r.status === 403 && r.body && r.body.error === 'closed') return { kind: 'closed', counts, total: counts ? totalOf(counts) : null };
    if (r.ok && counts) return { kind: 'voted', counts, total: totalOf(counts) };
    return { kind: 'unavailable' };
  } catch { return { kind: 'unavailable' }; }
}

// ---- many polls in one call (team vote + 4 head-to-heads) ----
export const resultsUrl = (api, polls) => `${api}/results?polls=${polls.map(encodeURIComponent).join(',')}`;
const okResult = c => { const counts = cleanCounts(c); return { kind: 'ok', counts, total: totalOf(counts) }; };

// One poll, with a distinct 'notopen' when the Worker has not allowlisted it yet (400/404).
export async function loadPoll(fetchFn, api, poll, timeoutMs = TIMEOUT_MS) {
  try {
    const r = await call(fetchFn, `${api}/results?poll=${encodeURIComponent(poll)}`, { method: 'GET' }, timeoutMs);
    if (r.status === 400 || r.status === 404) return { kind: 'notopen' };
    if (!r.ok || !r.body || !r.body.counts) return { kind: 'unavailable' };
    return okResult(r.body.counts);
  } catch { return { kind: 'unavailable' }; }
}

// Returns { [poll]: { kind: 'ok', counts, total } | { kind: 'notopen' } | { kind: 'unavailable' } }.
// Tries the single multi poll call first; if the Worker answers 400/404 (not updated yet) it falls back to one GET per poll.
export async function loadAllResults(fetchFn, api, polls, timeoutMs = TIMEOUT_MS) {
  const out = {};
  let fallback = false;
  try {
    const r = await call(fetchFn, resultsUrl(api, polls), { method: 'GET' }, timeoutMs);
    if (r.status === 400 || r.status === 404) fallback = true;
    else if (r.ok && r.body && r.body.results && typeof r.body.results === 'object') {
      for (const p of polls) {
        const e = r.body.results[p];
        out[p] = e && e.counts ? okResult(e.counts) : { kind: 'notopen' };
      }
      return out;
    } else for (const p of polls) out[p] = { kind: 'unavailable' };
  } catch { for (const p of polls) out[p] = { kind: 'unavailable' }; }
  if (!fallback) return out;
  await Promise.all(polls.map(async p => { out[p] = await loadPoll(fetchFn, api, p, timeoutMs); }));
  return out;
}
