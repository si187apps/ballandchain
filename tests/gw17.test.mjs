import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { grade, outcomeLabel, scoreList, effective, chainSummary } from "../js/core.js";
const d = JSON.parse(readFileSync(new URL("../data/record.json", import.meta.url))), w = d.weeks.find(x => x.gw === 17), c = id => w.calls.find(x => x.id === id);
const odds = JSON.parse(readFileSync(new URL("../data/odds.json", import.meta.url)));
test("GW17: 10 calls, each with odds, labels match what was said", () => {
  assert.equal(w.calls.length, 10); for (const x of w.calls) assert.ok(odds["17"][x.id], x.id);
  assert.deepEqual(w.calls.map(outcomeLabel), ["DRAW", "EVE OR DRAW", "BHA WIN", "BRE WIN", "DRAW", "LIV OR DRAW", "MCI WIN", "CHE WIN", "DRAW", "ARS WIN"]);
  assert.deepEqual(scoreList(c("hul-liv")), ["1-2", "1-1", "0-0"]);
});
test("GW17 chain is Everton win or draw, Brighton, Brentford, City", () => {
  assert.deepEqual(w.chain, ["eve-sun", "ful-bha", "ips-bre", "new-mci"]);
  assert.equal(chainSummary(w.chain.map(id => ({ ...c(id), ft: { "eve-sun": [0, 0], "ful-bha": [0, 3], "ips-bre": [1, 2], "new-mci": [0, 1] }[id] }))).kind, "gold");
});
test("Palace v Arsenal: Arsenal win stands unless Mateta plays, then 1-1", () => {
  const p = { ...c("cry-ars"), ft: null, cond: { ...c("cry-ars").cond, happened: null } }, on = h => ({ ...p, cond: { ...p.cond, happened: h } });
  assert.equal(grade({ ...on(false), ft: [0, 2] }), "exact"); assert.equal(grade({ ...on(true), ft: [1, 1] }), "exact"); assert.equal(grade({ ...on(true), ft: [0, 2] }), "miss");
  assert.equal(outcomeLabel(p), "ARS WIN"); assert.equal(effective(on(true)).said, "1-1 draw");
});
test("Mateta condition is on the prediction row and the Sunday chain leg", () => {
  const b = JSON.parse(readFileSync(new URL("../data/bets.json", import.meta.url))).bets.find(x => x.id === "gw17-sunday");
  assert.match(b.legs.find(l => l.fixture === "cry-ars").cond, /Mateta plays.*1-1 draw/);
  assert.match(readFileSync(new URL("../js/app.js", import.meta.url), "utf8"), /\$\{condHTML\(c\)\}<\/li>/);
});
