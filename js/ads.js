import { SLOTS, readConsent, resolvePage, shouldLoadAdsense, adsenseSrc, isHttps, BETTING_LINE, BEGAMBLEAWARE, RAIL_MIN_WIDTH } from './ads-core.js?v=32';

const page = document.body.dataset.page || '';
const preview = new URLSearchParams(location.search).get('adpreview') === '1';
let cfg = null, adsenseRequested = false;

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
const fixLinks = root => root.querySelectorAll('a').forEach(a => { a.rel = 'sponsored noopener'; });

function body(id, st, s) {
  const def = SLOTS[id], b = el('div', 'ad-body ad-' + def.type);
  if (st.preview) {
    const size = def.type === 'feed' ? (innerWidth < 760 ? '300x250' : '728x90') : def.type === 'bottom' ? (innerWidth < 760 ? '320x100' : '728x90') : def.size;
    b.classList.add('ad-ph');
    b.textContent = 'AD ' + size;
    return b;
  }
  if (st.adsense) {
    const ins = el('ins', 'adsbygoogle');
    ins.dataset.adClient = cfg.adsenseClient; ins.dataset.adSlot = s.adsenseSlot;
    if (def.type === 'rail') ins.style.cssText = 'display:inline-block;width:160px;height:600px';
    else { ins.style.display = 'block'; ins.dataset.adFormat = 'auto'; ins.dataset.fullWidthResponsive = 'true'; }
    b.appendChild(ins);
    new MutationObserver(() => { if (ins.dataset.adStatus === 'unfilled') hide(id); }).observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
    return b;
  }
  if (s.html) { b.innerHTML = s.html; fixLinks(b); return b; }
  const a = el('a'); a.href = s.href; a.target = '_blank'; a.rel = 'sponsored noopener';
  const img = el('img'); img.src = s.img; img.alt = s.alt || ''; img.loading = 'lazy';
  a.appendChild(img); b.appendChild(a);
  return b;
}

function hide(id) { const h = document.querySelector('[data-ad-slot="' + id + '"]'); if (h) { h.hidden = true; h.replaceChildren(); } syncRails(); }

function fill(id, st) {
  const host = document.querySelector('[data-ad-slot="' + id + '"]');
  if (!host) return;
  host.replaceChildren();
  if (!st.show) { host.hidden = true; return; }
  const s = (cfg && cfg.slots && cfg.slots[id]) || {};
  const box = el('div', 'ad ad-k-' + st.kind);
  box.appendChild(el('p', 'ad-label', 'Advertisement'));
  box.appendChild(body(id, st, s));
  if (st.kind === 'betting') {
    const p = el('p', 'ad-rg');
    const [pre, link] = [BETTING_LINE.slice(0, BETTING_LINE.lastIndexOf('|') + 2), 'BeGambleAware.org'];
    p.append(pre);
    const a = el('a', null, link); a.href = BEGAMBLEAWARE; a.target = '_blank'; a.rel = 'noopener nofollow sponsored';
    p.appendChild(a);
    box.appendChild(p);
  }
  host.appendChild(box);
  host.hidden = false;
}

function syncRails() {
  const rails = document.querySelector('.rails');
  if (!rails) return;
  const any = [...rails.querySelectorAll('[data-ad-slot]')].some(n => !n.hidden);
  rails.hidden = !any;
  if (any) {
    const foot = document.querySelector('.foot'), top = rails.getBoundingClientRect().top + scrollY;
    if (foot) rails.style.height = Math.max(0, foot.getBoundingClientRect().top + scrollY - top - 24) + 'px';
  }
}

function render() {
  if (!preview && (!cfg || cfg.enabled !== true)) { document.querySelectorAll('[data-ad-slot]').forEach(n => { n.hidden = true; }); syncRails(); return; }
  const ids = [...document.querySelectorAll('[data-ad-slot]')].map(n => n.dataset.adSlot);
  const consent = readConsent(localStorage);
  const states = resolvePage({ ids, cfg, page, width: innerWidth, consent, preview });
  ids.forEach(id => fill(id, states[id]));
  syncRails();
  if (!preview && shouldLoadAdsense(cfg, consent, states)) {
    if (!adsenseRequested) {
      adsenseRequested = true;
      const sc = el('script'); sc.async = true; sc.crossOrigin = 'anonymous'; sc.src = adsenseSrc(cfg.adsenseClient);
      document.head.appendChild(sc);
    }
    document.querySelectorAll('ins.adsbygoogle:not([data-pushed])').forEach(i => { i.dataset.pushed = '1'; try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {} });
  }
}

async function init() {
  if (!preview) {
    try { const r = await fetch('/data/ads.json?v=32', { cache: 'no-cache' }); if (r.ok) cfg = await r.json(); } catch {}
    if (!cfg || cfg.enabled !== true) return render();
  }
  render();
  let w = innerWidth >= RAIL_MIN_WIDTH;
  addEventListener('resize', () => { const n = innerWidth >= RAIL_MIN_WIDTH; if (n !== w) { w = n; render(); } else syncRails(); });
  addEventListener('load', syncRails);
  addEventListener('storage', render);
  // Consent given on this page: re-run once the banner has stored the choice.
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#si187-cb-accept')) setTimeout(render, 50); });
}
init();
