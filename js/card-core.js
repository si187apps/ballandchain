// Pure share-card model for Ball and Chain. No DOM, so it can be tested with `node --test`.
// The canvas renderer (card-draw.js) only draws what this returns: titles, leg states, record numbers.
import { tally, chainSummary, outcomeLabel, scoreList } from './core.js?v=35';

export const SITE = 'ballandchain.si187apps.com';
export const STORY = { w: 1080, h: 1920, safeTop: 250, safeBottom: 300 };
export const OG = { w: 1200, h: 630 };

const tz = { timeZone: 'Europe/London' };
const kickoff = iso => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { ...tz, weekday: 'short' }).toUpperCase()} ${d.toLocaleTimeString('en-GB', { ...tz, hour: '2-digit', minute: '2-digit' })}`;
};

// The ?c= value on card.html: call ids ("mci-hul,bha-ips") or share codes ("MCI-BHA", "MCI,BHA").
// Unknown entries are dropped, duplicates removed, legs come back in kick-off order.
export function legsFromParam(param, calls) {
  const out = [];
  for (const raw of String(param || '').split(/[,\s]+/).filter(Boolean)) {
    const k = raw.toLowerCase();
    const hits = calls.filter(c => c.id === k);
    const found = hits.length ? hits : k.split('-').map(h => calls.find(c => c.h.toLowerCase() === h)).filter(Boolean);
    for (const c of found) if (!out.includes(c)) out.push(c);
  }
  return out.sort((a, b) => new Date(a.ko) - new Date(b.ko));
}

// Connector between link i and i+1, same rule as the page: dark next to a snap or a dark link,
// gold between two landed links, cyan otherwise.
export const sideStates = st => st.slice(0, -1).map((a, i) => {
  const b = st[i + 1];
  if (a === 'snap' || b === 'snap' || a === 'dark' || b === 'dark') return 'dark';
  return a === 'gold' && b === 'gold' ? 'gold' : 'cyan';
});

const WORD = { gold: 'LANDED', cyan: 'TO PLAY', snap: 'SNAPPED', dark: 'DARK' };

// One leg under its link. pv (optional) is the live overlay from live-core provisional().
export function legView(c, state, pv = null) {
  const v = { id: c.id, home: c.h, away: c.a, fixture: `${c.h} v ${c.a}`, pick: c.btts ? `${c.h}-${c.a} BTTS` : outcomeLabel(c) + (c.under ? ` + U${c.under}` : '') + (c.margin ? ` BY ${c.margin}+` : ''), scores: c.btts ? [] : scoreList(c), state, tone: state, word: WORD[state] };
  if (state === 'cyan' && pv) {
    const sc = `${pv.score[0]}-${pv.score[1]}`;
    v.word = pv.final ? (pv.kind === 'miss' ? 'SNAPPED' : 'LANDED') : pv.word;
    v.line = `${pv.final ? 'FT' : 'LIVE'} ${sc}`;
    v.tone = pv.tone === 'lose' ? 'snap' : 'gold';
  } else {
    v.line = c.ft ? `FT ${c.ft[0]}-${c.ft[1]}` : kickoff(c.ko);
  }
  return v;
}

// How the links sit on the card: one straight row up to 4, then two rows.
export function chainGrid(n, maxRow = 4) {
  if (n <= maxRow) return { perRow: Math.max(n, 1), rows: n ? 1 : 0 };
  const perRow = Math.ceil(n / 2);
  return { perRow, rows: 2 };
}

// Everything the card says. who: 'us' (our chain) or 'you' (the visitor's chain).
export function cardModel({ who = 'us', legs = [], weeks = [], gw = 16, live = {} } = {}) {
  // a game the live feed has at full time counts as played, so links, words and status all agree
  const fin = legs.map(c => (!c.ft && live[c.id] && live[c.id].final ? { ...c, ft: [...live[c.id].score] } : c));
  const s = chainSummary(fin), t = tally(weeks), n = legs.length;
  const first = weeks.length ? Math.min(...weeks.map(w => w.gw)) : gw;
  const ours = who === 'us';
  return {
    gw,
    title: `GW${gw}`,
    who: ours ? 'OUR CHAIN' : 'MY CHAIN',
    label: `${ours ? 'OUR' : 'MY'} ${n}-LINK CHAIN`,
    links: `${n} ${n === 1 ? 'LINK' : 'LINKS'}`,
    rule: n === 1 ? '1 PICK · IT HAS TO LAND' : `${n} PICKS · ONE MISS SNAPS IT`,
    legs: fin.map((c, i) => legView(c, s.st[i], c.ft ? null : live[c.id] || null)),
    sides: sideStates(s.st),
    status: { txt: s.txt, kind: s.kind, short: s.short },
    record: {
      head: `${ours ? 'OUR' : 'BALL AND CHAIN'} RECORD · SINCE GW${first}`,
      right: t.right, graded: t.graded, exact: t.exact, miss: t.miss, home: t.home,
      vsHome: (t.right - t.home > 0 ? '+' : '') + (t.right - t.home)
    },
    cta: 'CAN YOU BEAT IT?',
    url: SITE,
    file: `ball-and-chain-gw${gw}-${ours ? 'our' : 'my'}-chain.png`
  };
}
