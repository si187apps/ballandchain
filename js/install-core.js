// Pure logic for "Save to your phone". No DOM access, so it can be tested with `node --test`.
// 'ios' = iPhone, iPad (iPadOS reports as a touch Mac) or iPod: show the 2 step sheet.
// 'android' = Android: show the 1 tap install button once the browser offers it.
// 'none' = desktop, or already running as an installed app: show nothing.
export function installMode(ua = '', platform = '', touchPoints = 0, standalone = false) {
  if (standalone) return 'none';
  if (/iPhone|iPad|iPod/.test(ua) || (platform === 'MacIntel' && touchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'none';
}

// The save-to-phone strip: shown on phones and tablets only, never when installed, and not for
// 30 days after the visitor dismissed it. `mode` comes from installMode(); desktop is 'none'.
export const DISMISS_DAYS = 30;
export const DISMISS_KEY = 'bc_save_dismissed';
export function showSaveStrip({ mode = 'none', standalone = false, dismissedAt = null, now = Date.now() } = {}) {
  if (standalone || (mode !== 'ios' && mode !== 'android')) return false;
  const t = Number(dismissedAt);
  if (dismissedAt != null && Number.isFinite(t) && t > 0 && now - t < DISMISS_DAYS * 86400000) return false;
  return true;
}
