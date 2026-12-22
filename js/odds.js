// The odds panel on the predictions page. Nothing loads from Oddspedia until someone opens it AND has accepted cookies.
import { readConsent } from './ads-core.js?v=31';
import { WIDGET_SRC, VAR, HOST, widgetConfig } from './odds-core.js?v=31';
const $ = id => document.getElementById(id);

function clear() { $('odds-body').replaceChildren(); }

function load(id) {
  const host = document.createElement('div'); host.id = HOST;
  $('odds-body').replaceChildren(host);
  window[VAR] = widgetConfig(id);
  const s = document.createElement('script'); s.async = true; s.src = WIDGET_SRC;
  s.onerror = () => { const p = document.createElement('p'); p.className = 'odds-msg'; p.textContent = 'The odds could not load. Please try again in a minute.'; $('odds-body').replaceChildren(p); };
  host.appendChild(s);
}

function askConsent() {
  const p = document.createElement('p'); p.className = 'odds-msg';
  p.textContent = 'The bookmaker prices come from Oddspedia and only load if you accept cookies.';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-ghost btn-block'; b.textContent = 'CHANGE COOKIE CHOICE';
  b.addEventListener('click', () => { $('odds').close(); if (window.si187CookiePrefs) window.si187CookiePrefs(); });
  $('odds-body').replaceChildren(p, b);
}

export function openOdds({ id, title, call }) {
  $('odds-t').textContent = title;
  $('odds-call').innerHTML = call;
  if (readConsent(localStorage) === 'accepted') load(id); else askConsent();
  $('odds').showModal();
  if (window.gtag) window.gtag('event', 'odds_open', { match: title });
}

if ($('odds')) {
  // The close event arrives late, so another match may already be open: only tidy up if the panel is really shut.
  $('odds').addEventListener('close', () => { if (!$('odds').open) clear(); });
  $('odds').addEventListener('click', e => { if (e.target === $('odds') || e.target.closest('[data-odds-close]')) $('odds').close(); });
}
