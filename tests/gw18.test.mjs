import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { outcomeLabel, scoreList, chainLegs, chainStates, chainSummary, grade } from "../js/core.js";
import { provisional } from "../js/live-core.js";
const w = JSON.parse(readFileSync(new URL("../data/record.json", import.meta.url))).weeks.find(x => x.gw === 18), c = id => w.calls.find(x => x.id === id);
test("GW18: 10 calls, labels match what was said", () => {
  assert.equal(w.calls.length, 10);
  assert.deepEqual(w.calls.map(outcomeLabel), ["DRAW", "BHA WIN", "MCI WIN", "BRE WIN", "DRAW", "ARS WIN", "MUN WIN", "NEW WIN", "AVL OR DRAW", "CHE WIN"]);
  assert.deepEqual(scoreList(c("mun-sun")), ["2-1", "2-0"]); assert.deepEqual(scoreList(c("eve-mci")), []);
});
test("GW18 chain is City, Arsenal, Chelsea, and both teams to score in Villa v Liverpool", () => {
  assert.deepEqual(w.chain, ["eve-mci", "ful-ars", "avl-liv", "ips-che"]); assert.deepEqual(w.chainBtts, ["avl-liv"]);
  const ft = { "eve-mci": [0, 2], "ful-ars": [0, 1], "ips-che": [1, 2], "avl-liv": [1, 3] };
  assert.equal(chainSummary(chainLegs(w, w.chain.map(id => ({ ...c(id), ft: ft[id] })))).kind, "gold");
});
test("Both teams to score: the link follows the goals, the call follows the result", () => {
  const v = chainLegs(w, [{ ...c("avl-liv"), ft: null }])[0], st = ft => chainStates([{ ...v, ft }])[0];
  assert.deepEqual([null, [1, 1], [1, 3], [2, 0], [0, 0], [0, 1]].map(st), ["cyan", "gold", "gold", "snap", "snap", "snap"]);
  assert.equal(grade({ ...c("avl-liv"), ft: [1, 3] }), "miss"); assert.equal(grade({ ...c("avl-liv"), ft: [2, 1] }), "exact");
  assert.equal(provisional(v, [1, 2]).word, "WINNING"); assert.equal(provisional(v, [1, 0]).word, "LOSING");
});
test("GW18 bets: the chain matches the page, the draw double is 2 draws, neither counts until placed", async () => {
  const { totals } = await import("../js/bets-core.js");
  const all = JSON.parse(readFileSync(new URL("../data/bets.json", import.meta.url))).bets, b = all.filter(x => x.gw === 18);
  assert.deepEqual(b.find(x => x.tier === "chain").legs.map(l => l.fixture), w.chain);
  assert.deepEqual(b.find(x => x.name === "Draw double").legs.map(l => l.fixture), ["hul-lee", "cry-bou"]);
  if (b.every(x => x.planned)) assert.deepEqual(totals(all), totals(all.filter(x => x.gw < 18)));
});
test("GW18 chain: the record uses our slip, the best market price stays quoted", async () => {
  const { returns, bestReturns, profit, totals } = await import("../js/bets-core.js");
  const b = JSON.parse(readFileSync(new URL("../data/bets.json", import.meta.url))).bets.find(x => x.id === "gw18-chain");
  assert.equal(returns(b), 42.48); assert.equal(bestReturns(b), 53.9);
  const won = { ...b, legs: b.legs.map(l => ({ ...l, result: true })) }, lost = { ...b, legs: b.legs.map(l => ({ ...l, result: false })) };
  assert.equal(profit(won), 32.48); assert.equal(totals([won]).returned, 42.48); assert.equal(profit(lost), -10);
  assert.equal(returns({ ...b, placed: undefined }), 53.9);
  globalThis.document = { getElementById: () => null }; globalThis.fetch = () => new Promise(() => {});
  const { oddsLine } = await import("../js/bets.js");
  assert.equal(oddsLine(b), "Our bet returns £42.48 at Virgin Bet. Better odds available at time of writing: 5.39 at Unibet, as of 20:42, 28 Dec, where £10 returns £53.90.");
  assert.match(oddsLine({ ...b, placed: { ...b.placed, returns: 60 } }), /^Our bet returns £60 at Virgin Bet\. Best odds at time of writing: 5\.39 at Unibet, as of 20:42, 28 Dec\.$/);
});
test("A chain that snaps before its later links are played still renders: no final score is read from an unplayed game", () => {
  const legs = chainLegs(w, w.chain.map(id => ({ ...c(id), ft: id === "eve-mci" ? [0, 0] : null })));
  assert.deepEqual(chainStates(legs), ["snap", "dark", "dark", "dark"]);
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /const line2 = !c\.ft \?/, "line 2 must depend on the final score being there, not on the link colour");
});
