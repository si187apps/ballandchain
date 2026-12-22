import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchId, showOdds, widgetConfig } from "../js/odds-core.js";
const read = f => readFileSync(new URL(f, import.meta.url), "utf8");
const odds = JSON.parse(read("../data/odds.json"));
const rec = JSON.parse(read("../data/record.json"));
const c = { id: "avl-lee", ko: "2026-12-26T12:30:00Z", ft: null };

test("odds show only before kick-off, for a game with a match id", () => {
  const before = new Date("2026-12-25T12:00:00Z"), after = new Date("2026-12-26T12:31:00Z");
  assert.equal(showOdds(odds, 17, c, before), true);
  assert.equal(showOdds(odds, 17, c, after), false);
  assert.equal(showOdds(odds, 17, { ...c, ft: [1, 0] }, before), false);
  assert.equal(showOdds(odds, 16, c, before), false);
  assert.equal(showOdds({}, 17, c, before), false);
  assert.equal(matchId({ 17: { x: "<b>" } }, 17, "x"), null);
});
test("each odds week has 10 different match ids, and every logged call in that week has one", () => {
  for (const [gw, m] of Object.entries(odds)) {
    if (gw.startsWith("_")) continue;
    assert.equal(new Set(Object.values(m)).size, 10, gw);
    const w = rec.weeks.find(x => String(x.gw) === gw);
    if (w) for (const k of w.calls) assert.ok(matchId(odds, gw, k.id), `${gw} ${k.id}`);
  }
});
test("widget: UK fractional odds, odds table only, our domain", () => {
  const w = widgetConfig("1");
  assert.equal(w.odds_type, "3"); assert.equal(w.header, "false"); assert.equal(w.domain, "ballandchain.si187apps.com");
});
test("wiring: 18+ line in the panel, app strip as Simon set it, privacy covers it", () => {
  const h = read("../index.html");
  const d = h.slice(h.indexOf("<dialog"), h.indexOf("</dialog>"));
  assert.match(d, /18\+/); assert.match(d, /BeGambleAware\.org/);
  // 22 Dec 2026, Simon: all 3 apps on this page for GW17, Save Santa drops out after it.
  for (const f of ["../index.html", "../coach/index.html", "../record/index.html"]) {
    const s = read(f); assert.match(s, /id="hs-togged"/, f); assert.match(s, /id="hs-petmaze"/, f);
    assert.match(s, /<li data-until="2026-12-28T00:00:00Z"><article class="hs-card" aria-labelledby="hs-santa">/, f);
  }
  assert.doesNotMatch(h, /widgets\.oddspedia\.com/);
  assert.match(read("../privacy/index.html"), /BOOKMAKER ODDS/);
});
test("a late close event never wipes the next match's odds", () => {
  assert.match(read("../js/odds.js"), /'close', \(\) => \{ if \(!\$\('odds'\)\.open\) clear\(\)/);
});
