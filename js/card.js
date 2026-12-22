// card.html: draws the share card with the same canvas renderer the share sheet uses and shows it at full size.
// ?fmt=story|og  ?who=us|you  ?c=call ids or share codes (defaults to our chain)
import { chainLegs } from './core.js?v=32';
import { cardModel, legsFromParam } from './card-core.js?v=32';
import { renderCard, toPng } from './card-draw.js?v=32';

const Q = new URLSearchParams(location.search);
const fmt = Q.get('fmt') === 'story' ? 'story' : 'og', who = Q.get('who') === 'you' ? 'you' : 'us';
const D = await fetch('/data/record.json', { cache: 'no-cache' }).then(r => r.json());
const W = D.weeks.reduce((a, b) => (b.gw > a.gw ? b : a));
const picked = legsFromParam(Q.get('c') || W.chain.join(','), W.calls);
const legs = who === 'us' ? chainLegs(W, picked) : picked;
const cv = await renderCard(fmt, cardModel({ who, legs, weeks: D.weeks, gw: W.gw }));
cv.id = 'card-canvas';
cv.setAttribute('role', 'img');
cv.setAttribute('aria-label', `Ball and Chain GW${W.gw} share card`);
document.getElementById('card').replaceChildren(cv);
window.__cardBlob = await toPng(cv);
document.body.dataset.ready = '1';
