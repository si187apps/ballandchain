import { installMode, showSaveStrip, DISMISS_KEY } from './install-core.js?v=20';

const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const MODE = installMode(navigator.userAgent, navigator.platform, navigator.maxTouchPoints || 0, standalone);

// ---- service worker: network first, scoped to / ----
if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}));
}

// ---- the control ----
const SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M6 11H5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const PHONE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 18.5h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

let deferred = null, btn = null, strip = null;

function mount() {
  const host = document.querySelector('.foot-in');
  if (!host || btn) return;
  const wrap = document.createElement('div');
  wrap.className = 'pwa-save';
  wrap.innerHTML = `<button type="button" class="btn btn-ghost pwa-btn" id="pwa-btn" data-ev="save_phone">${PHONE}<span>SAVE TO YOUR PHONE</span></button>`;
  const brand = host.querySelector('.foot-brand');
  brand ? brand.after(wrap) : host.prepend(wrap);
  btn = wrap.firstElementChild;
  wrap.hidden = MODE === 'android';        // Android waits for the browser to offer the install
  btn.addEventListener('click', onClick);
  mountStrip();
}

// ---- the neon strip under the header (phones and tablets only, via CSS) ----
function dismissedAt() { try { return localStorage.getItem(DISMISS_KEY); } catch { return null; } }
function mountStrip() {
  const top = document.querySelector('header.top');
  if (!top || strip) return;
  if (!showSaveStrip({ mode: MODE, standalone, dismissedAt: dismissedAt(), now: Date.now() })) return;
  strip = document.createElement('div');
  strip.className = 'save-strip';
  strip.setAttribute('role', 'region');
  strip.setAttribute('aria-label', 'Save Ball and Chain to your phone');
  strip.innerHTML = `<div class="wrap save-in">${PHONE}<p class="save-t">Save Ball and Chain to your phone</p><button type="button" class="btn btn-primary save-go" data-ev="save_phone">SAVE</button><button type="button" class="icon-btn save-x" aria-label="Dismiss"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button></div>`;
  strip.hidden = MODE === 'android' && !deferred;   // Android: only once the browser offers the install
  top.after(strip);
  strip.querySelector('.save-go').addEventListener('click', onClick);
  strip.querySelector('.save-x').addEventListener('click', () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {}
    strip.hidden = true;
  });
}

function sheet() {
  let d = document.getElementById('pwa-sheet');
  if (d) return d;
  d = document.createElement('dialog');
  d.id = 'pwa-sheet'; d.className = 'pwa-sheet';
  d.setAttribute('aria-labelledby', 'pwa-h');
  d.innerHTML = `<div class="pwa-in">
    <header class="pwa-head"><h2 id="pwa-h" class="h-sec">SAVE TO YOUR PHONE</h2><button type="button" class="icon-btn" data-pwa-close aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button></header>
    <p class="pwa-lede">Open Ball and Chain from your home screen, like an app. It is free, and it is just this page.</p>
    <ol class="pwa-steps">
      <li><span class="pwa-n">1</span><span class="pwa-t"><b>Tap Share</b><small>The square with an arrow, in the Safari toolbar.</small></span><span class="pwa-ic">${SHARE}</span></li>
      <li><span class="pwa-n">2</span><span class="pwa-t"><b>Tap Add to Home Screen</b><small>Scroll down the list if you cannot see it, then tap Add.</small></span><span class="pwa-ic">${PLUS}</span></li>
    </ol>
    <button type="button" class="btn btn-primary btn-block" data-pwa-close>GOT IT</button>
  </div>`;
  document.body.append(d);
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-pwa-close]')) d.close(); });
  d.addEventListener('close', () => document.documentElement.classList.remove('pwa-open'));
  return d;
}

async function onClick() {
  if (MODE === 'ios') {
    const d = sheet();
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    document.documentElement.classList.add('pwa-open');
    d.querySelector('[data-pwa-close]').focus();
    return;
  }
  if (MODE === 'android' && deferred) {
    const e = deferred; deferred = null;
    btn.parentElement.hidden = true; if (strip) strip.hidden = true;
    try { await e.prompt(); await e.userChoice; } catch {}
  }
}

if (MODE !== 'none') {
  if (MODE === 'android') {
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; mount(); if (btn) btn.parentElement.hidden = false; if (strip) strip.hidden = false; });
    addEventListener('appinstalled', () => { deferred = null; if (btn) btn.parentElement.hidden = true; if (strip) strip.hidden = true; });
  } else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
}
