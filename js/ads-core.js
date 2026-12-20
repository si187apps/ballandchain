// Ad slots: pure rules, no DOM. ads.js applies them.
export const CONSENT_KEY = 'si187_cookie_consent';
export const CONSENT_DATE_KEY = 'si187_cookie_consent_date';
export const CONSENT_DAYS = 365;
export const RAIL_MIN_WIDTH = 1660; // 1200 content + 2 x (186 rail + 24 gap) + breathing room
export const MAX_FEED = 2;
export const BETTING_LINE = '18+ | Gamble responsibly | BeGambleAware.org';
export const BEGAMBLEAWARE = 'https://www.begambleaware.org/';

export const SLOTS = {
  'rail-left':  { type: 'rail', size: '160x600' },
  'rail-right': { type: 'rail', size: '160x600' },
  'feed-1':     { type: 'feed', size: '300x250' },
  'feed-2':     { type: 'feed', size: '300x250' },
  'bottom':     { type: 'bottom', size: '728x90' },
};

export const isHttps = u => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
export const validClient = c => /^ca-pub-\d{6,}$/.test(String(c || ''));

// Reads the existing cookie banner's choice: 'accepted' | 'declined' | null (valid for 365 days).
export function readConsent(storage, now = Date.now()) {
  try {
    const v = storage.getItem(CONSENT_KEY), d = storage.getItem(CONSENT_DATE_KEY);
    if (!v || !d) return null;
    if ((now - parseInt(d, 10)) / 86400000 > CONSENT_DAYS) return null;
    return v;
  } catch { return null; }
}

export const kindOf = s => (s && (s.kind === 'betting' || s.kind === 'display') ? s.kind : null);
export const isAdsenseOnly = s => !!(s && s.adsenseSlot && !s.html && !(s.img && s.href));
export const hasCreative = s => !!(s && (s.html || (s.img && s.href && isHttps(s.href) && isHttps(s.img)) || s.adsenseSlot));

// Preview fills every slot with a neutral placeholder. Betting-style preview only on non-coach pages, for the last 2 slots.
export const previewKind = (id, page) => (page !== 'coach' && (id === 'feed-2' || id === 'bottom') ? 'betting' : 'display');

// Decide one slot. Returns { show, reason, kind, adsense }.
export function slotState({ id, cfg, page, width, consent, preview = false }) {
  const def = SLOTS[id];
  const no = reason => ({ show: false, reason, kind: null, adsense: false });
  if (!def) return no('unknown-slot');
  if (def.type === 'rail' && !(width >= RAIL_MIN_WIDTH)) return no('too-narrow');
  if (preview) return { show: true, reason: 'preview', kind: previewKind(id, page), adsense: false, preview: true };
  if (!cfg || cfg.enabled !== true) return no('disabled');
  const s = cfg.slots && cfg.slots[id];
  if (!s || !hasCreative(s)) return no('no-creative');
  const kind = kindOf(s);
  if (!kind) return no('bad-kind');
  if (kind === 'betting' && page === 'coach') return no('betting-on-coach');
  if (kind === 'betting' && consent !== 'accepted') return no('no-consent');
  const adsense = isAdsenseOnly(s);
  if (adsense) {
    if (kind === 'betting') return no('betting-via-adsense');
    if (!validClient(cfg.adsenseClient)) return no('no-adsense-client');
    if (consent !== 'accepted') return no('no-consent');
  }
  return { show: true, reason: 'ok', kind, adsense };
}

// Resolve a whole page: caps in-feed slots at MAX_FEED.
export function resolvePage({ ids, cfg, page, width, consent, preview = false }) {
  const out = {}; let feeds = 0;
  for (const id of ids) {
    const st = slotState({ id, cfg, page, width, consent, preview });
    if (st.show && SLOTS[id].type === 'feed') { if (feeds >= MAX_FEED) { out[id] = { show: false, reason: 'feed-cap' }; continue; } feeds++; }
    out[id] = st;
  }
  return out;
}

export function shouldLoadAdsense(cfg, consent, states) {
  if (!cfg || cfg.enabled !== true || !validClient(cfg.adsenseClient) || consent !== 'accepted') return false;
  return Object.values(states).some(s => s.show && s.adsense);
}

export const adsenseSrc = client => 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
