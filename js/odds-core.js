// Bookmaker odds: pure rules, no DOM. odds.js applies them.
export const WIDGET_SRC = 'https://widgets.oddspedia.com/js/widget/init.js';
export const VAR = 'oddspediaWidget';
// Oddspedia's public embed ID for ballandchain.si187apps.com. It is meant to be visible in the page and only works on our domain.
export const EMBED_ID = 'd66f447465fb90ec7dd5d1bf4944f6cbc4d5faa13a2b9e7a191208362388';
export const HOST = 'odds-widget';

export const matchId = (odds, gw, id) => {
  const m = odds && odds[gw] && odds[gw][id];
  return /^\d+$/.test(String(m || '')) ? String(m) : null;
};
// Odds are for games still to play. Once a game kicks off or has a score the button goes.
export const showOdds = (odds, gw, c, now = new Date()) => !c.ft && new Date(c.ko) > now && !!matchId(odds, gw, c.id);

export const widgetConfig = id => ({
  api_token: EMBED_ID, type: 'match-center', match_id: id, domain: 'ballandchain.si187apps.com', selector: HOST,
  width: '0', theme: '1', odds_type: '3', language: 'en',
  primary_color: '#0B0F1A', primary_color_opacity: '0.9', secondary_color: '#111727', accent_color: '#19F0FF',
  font: 'Roboto', logos: 'true', image: 'false', best_odds: 'true', header: 'false', odds: 'true',
  featured_bookie: '0', limitVisibleOperators: '18',
});
