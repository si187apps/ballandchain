import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { outcomeLabel, scoreList, chainLegs, chainStates, chainSummary, grade, legGrade } from "../js/core.js";
import { provisional } from "../js/live-core.js";
import { legView } from "../js/card-core.js";
const read = f => readFileSync(new URL(f, import.meta.url), "utf8");
const data = f => JSON.parse(read("../data/" + f));
const w = data("record.json").weeks.find(x => x.gw === 19), c = id => w.calls.find(x => x.id === id);
const legs = ft => chainLegs(w, w.chain.map(id => ({ ...c(id), ft: ft ? ft[id] : null })));

test("GW19: 10 calls in kick-off order, labels and scores match what was said", () => {
  assert.equal(w.calls.length, 10);
  assert.ok(w.calls.every(x => x.said && !x.todo));
  assert.deepEqual(w.calls.map(x => x.id), ["lee-eve", "bha-mun", "ars-ips", "bre-cry", "liv-cov", "nfo-ful", "sun-hul", "bou-avl", "che-new", "mci-tot"]);
  assert.deepEqual(w.calls.map(x => [outcomeLabel(x), scoreList(x)]), [["LEE WIN", ["1-0", "2-0"]], ["BHA WIN", ["2-1"]], ["ARS WIN", ["3-0", "2-0"]], ["BRE WIN", ["2-0"]], ["LIV WIN", ["3-0", "2-1", "2-0"]],
    ["NFO WIN", ["1-0", "2-1"]], ["SUN OR DRAW", ["1-0", "1-1", "0-0"]], ["AVL WIN", ["1-2"]], ["CHE WIN", ["2-1", "3-1"]], ["MCI WIN", ["2-0"]]]);
  assert.equal(w.published, "Fri 1 Jan 09:00"); assert.equal(w.firstKickoff, "2027-01-01T20:00:00Z");
});
test("GW19 chain: 2 both teams to score links and 2 wins by 2 or more", () => {
  assert.deepEqual(w.chain, ["bha-mun", "ars-ips", "liv-cov", "che-new"]);
  assert.deepEqual(w.chainBtts, ["bha-mun", "che-new"]); assert.deepEqual(w.chainMargin, { "ars-ips": 2, "liv-cov": 2 });
  const ft = { "bha-mun": [1, 2], "ars-ips": [2, 0], "liv-cov": [3, 1], "che-new": [1, 1] };
  assert.equal(chainSummary(legs(ft)).kind, "gold");
  assert.deepEqual(chainStates(legs({ ...ft, "ars-ips": [1, 0] })), ["gold", "snap", "dark", "dark"]);
});
test("Win by 2 or more: 2-0 lands, 1-0 loses, a draw loses, an away side works the same way", () => {
  const v = legs()[1], g = ft => legGrade({ ...v, ft });
  assert.deepEqual([null, [2, 0], [4, 1], [1, 0], [1, 1], [0, 2]].map(g), ["open", "result", "result", "miss", "miss", "miss"]);
  const away = { ...v, call: { h: 0, a: 2 }, alts: [] };
  assert.deepEqual([[0, 2], [0, 1], [2, 0]].map(ft => legGrade({ ...away, ft })), ["result", "miss", "miss"]);
  assert.equal(grade({ ...c("ars-ips"), ft: [1, 0] }), "result");   // the call itself is still a right result
  assert.equal(provisional(v, [2, 0]).word, "WINNING"); assert.equal(provisional(v, [1, 0]).word, "LOSING");
  assert.equal(legView(v, "cyan").pick, "ARS WIN BY 2+");
});
test("GW19 bet: our slip is the return, the legs are the page's chain, plain wording", async () => {
  const { returns, profit } = await import("../js/bets-core.js");
  const b = data("bets.json").bets.find(x => x.gw === 19 && x.tier === "chain");
  assert.deepEqual(b.legs.map(l => l.fixture), w.chain);
  assert.deepEqual([b.stake, returns(b), b.placed.bookmaker], [10, 54.68, "Virgin Bet"]);
  assert.equal(profit({ ...b, legs: b.legs.map(l => ({ ...l, result: true })) }), 44.68);
  globalThis.document = { getElementById: () => null }; globalThis.fetch = () => new Promise(() => {});
  const { oddsLine, betHTML } = await import("../js/bets.js");
  assert.equal(oddsLine(b), "Our bet returns £54.68 at Virgin Bet.");
  assert.match(betHTML(b), /Liverpool to win by 2 or more/);
});
test("GW19 Saturday chain: the 4 legs, stake and return on the slip", async () => {
  const { returns } = await import("../js/bets-core.js");
  const b = data("bets.json").bets.find(x => x.id === "gw19-saturday");
  assert.deepEqual(b.legs.map(l => [l.fixture, l.pick]), [["bre-cry", "Home win"], ["nfo-ful", "Home win"], ["sun-hul", "Home win or draw"], ["bou-avl", "Away win or draw"]]);
  assert.deepEqual([b.name, b.stake, returns(b), b.placed.bookmaker], ["Saturday chain", 10, 53.09, "Virgin Bet"]);
});
test("GW19 pages: odds ids, preview video link, only our 3 apps", () => {
  assert.deepEqual(Object.keys(data("odds.json")["19"]).sort(), w.calls.map(x => x.id).sort());
  const home = read("../index.html");
  assert.match(home, /Every call from Simon's GW19 video, logged <b id="logged">Fri 1 Jan 09:00<\/b>/);
  assert.doesNotMatch(home, /VIDEO_ID|youtu\.be\//);
  assert.equal(w.video, 'uG-hkNV2KpI');
  for (const f of ["../index.html", "../record/index.html", "../coach/index.html"]) assert.doesNotMatch(read(f), /santa|app_petmaze\.png/i, f);
});
test("GW19 FPL: captain and 3 differentials as said", () => {
  const g = data("coach.json").weeks.find(x => x.gw === 19);
  assert.deepEqual([g.captain.name, g.captain.team], ["Wirtz", "LIV"]);
  assert.deepEqual(g.differentials.map(d => `${d.name} ${d.team}`), ["Kostoulas BHA", "Neto CHE", "Gomez BHA"]);
});
