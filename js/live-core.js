// Pure live-score logic for Ball and Chain. No DOM, no fetch, so it can be tested with `node --test`.
// The official record stays in record.json: everything here is a provisional overlay.
import { grade, overLine } from './core.js?v=31';

export const POLL_MS = 60000;
const LEAD_MS = 15 * 60000;      // start polling this long before kick-off
const MAX_MS = 4 * 3600000;      // stop polling a game this long after kick-off (postponed or abandoned)

// Match feed games to calls by home + away code. Only calls with no official ft get an overlay.
// Returns { [callId]: { state: 'live' | 'ft', score: [h, a] } }
export function matchLive(calls, feed) {
  const out = {};
  const games = feed && Array.isArray(feed.games) ? feed.games : [];
  for (const c of calls) {
    if (c.ft) continue;
    const g = games.find(x => x.h === c.h && x.a === c.a);
    if (!g || !g.started || !Number.isInteger(g.hs) || !Number.isInteger(g.as)) continue;
    out[c.id] = { state: g.finished ? 'ft' : 'live', score: [g.hs, g.as] };
  }
  return out;
}

// Provisional grade: the existing grade() applied to a copy with ft set to the live score.
// kind: exact | result | miss. word is the ONE word shown for it.
// While the game is live there are only 2 words: WINNING or LOSING. A live score that matches our
// call or a hedge alternate is still just WINNING: the exact-score celebration waits for full time.
export function provisional(call, score, final = false) {
  const kind = overLine(call, score) ? 'miss' : grade({ ...call, ft: score });
  const word = final
    ? { exact: 'EXACT', result: 'RESULT', miss: 'MISS' }[kind]
    : kind === 'miss' ? 'LOSING' : 'WINNING';
  return { kind, word, tone: kind === 'miss' ? 'lose' : 'win', final: !!final, score: [...score] };
}

// Short label for a chain leg in play: "WINNING · LIVE 1-0", or after the feed's full time "LANDED · FT 2-0".
export function legWord(pv) {
  const sc = `${pv.score[0]}-${pv.score[1]}`;
  if (pv.final) return `${pv.kind === 'miss' ? 'SNAPPED' : 'LANDED'} · FT ${sc}`;
  return `${pv.word} · LIVE ${sc}`;
}

// Poll only while a call without an official ft is live or kicks off within 15 minutes,
// unless the latest feed already says that game has finished.
export function shouldPoll(calls, now, feed = null) {
  const t = +now;
  const games = feed && Array.isArray(feed.games) ? feed.games : [];
  return calls.some(c => {
    if (c.ft) return false;
    const ko = +new Date(c.ko);
    if (t < ko - LEAD_MS || t > ko + MAX_MS) return false;
    const g = games.find(x => x.h === c.h && x.a === c.a);
    return !(g && g.finished);
  });
}
