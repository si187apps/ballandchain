import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cardModel, legsFromParam, sideStates, legView, chainGrid, STORY, SITE } from "../js/card-core.js";
import { tally } from "../js/core.js";

const data = JSON.parse(readFileSync(new URL("../data/record.json", import.meta.url), "utf8"));
const W16 = data.weeks.find(w => w.gw === 16);
const call = id => W16.calls.find(c => c.id === id);

test("legsFromParam: call ids, share codes, either separator, kick-off order, unknowns dropped", () => {
  const ids = c => legsFromParam(c, W16.calls).map(x => x.id);
  assert.deepEqual(ids("ars-mun,mci-hul,bha-ips"), ["mci-hul", "bha-ips", "ars-mun"]);
  assert.deepEqual(ids("MCI-ARS-BHA"), ["mci-hul", "bha-ips", "ars-mun"]);
  assert.deepEqual(ids("MCI,BHA"), ["mci-hul", "bha-ips"]);
  assert.deepEqual(ids("mci-hul,mci-hul,xyz-abc,,"), ["mci-hul"]);
  assert.deepEqual(ids(""), []);
});

test("sideStates: dark next to a snap or dark link, gold between 2 landed, cyan otherwise", () => {
  assert.deepEqual(sideStates(["gold", "gold", "cyan"]), ["gold", "cyan"]);
  assert.deepEqual(sideStates(["gold", "snap", "dark"]), ["dark", "dark"]);
  assert.deepEqual(sideStates(["cyan", "cyan"]), ["cyan"]);
  assert.deepEqual(sideStates(["gold"]), []);
});

test("legView: pick, fixture, state word and full time or kick-off line", () => {
  const won = legView(call("mci-hul"), "gold");
  assert.equal(won.pick, "MCI WIN"); assert.equal(won.fixture, "MCI v HUL");
  assert.equal(won.word, "LANDED"); assert.equal(won.line, "FT 2-1"); assert.equal(won.tone, "gold");
  const open = legView({ ...call("ars-mun"), ft: null }, "cyan");
  assert.equal(open.word, "TO PLAY"); assert.equal(open.line, "SUN 16:30");
  assert.equal(legView(call("bre-new"), "snap").word, "SNAPPED");
  assert.equal(legView(call("mci-hul"), "dark").word, "DARK");
});

test("legView: a live overlay shows WINNING / LOSING or the feed's full time", () => {
  const c = { ...call("ars-mun"), ft: null };
  assert.deepEqual((({ word, line, tone }) => ({ word, line, tone }))(legView(c, "cyan", { score: [1, 0], final: false, word: "WINNING", tone: "win", kind: "result" })), { word: "WINNING", line: "LIVE 1-0", tone: "gold" });
  assert.deepEqual((({ word, line, tone }) => ({ word, line, tone }))(legView(c, "cyan", { score: [0, 1], final: true, word: "MISS", tone: "lose", kind: "miss" })), { word: "SNAPPED", line: "FT 0-1", tone: "snap" });
  // an official result always wins over the overlay
  assert.equal(legView(call("mci-hul"), "gold", { score: [0, 0], final: true, tone: "lose", kind: "miss" }).word, "LANDED");
});

test("cardModel: our chain, real GW16 data", () => {
  const legs = legsFromParam(W16.chain.join(","), W16.calls).map(l => l.id === "ars-mun" ? { ...l, ft: null } : l); // ARS treated as unplayed so the test does not depend on live results
  const m = cardModel({ who: "us", legs, weeks: data.weeks, gw: 16 });
  const t = tally(data.weeks);
  assert.equal(m.title, "GW16"); assert.equal(m.who, "OUR CHAIN"); assert.equal(m.label, "OUR 3-LINK CHAIN");
  assert.equal(m.rule, "3 PICKS · ONE MISS SNAPS IT");
  assert.deepEqual(m.legs.map(l => [l.pick, l.word]), [["MCI WIN", "LANDED"], ["BHA WIN", "LANDED"], ["ARS WIN", "TO PLAY"]]);
  assert.deepEqual(m.sides, ["gold", "cyan"]);
  assert.equal(m.status.txt, "2 OF 3 LANDED · 1 TO PLAY");
  // record numbers come from the data, never hard-coded
  assert.equal(m.record.right, t.right); assert.equal(m.record.graded, t.graded);
  assert.equal(m.record.exact, t.exact); assert.equal(m.record.miss, t.miss); assert.equal(m.record.home, t.home);
  assert.equal(m.record.vsHome, (t.right - t.home > 0 ? "+" : "") + (t.right - t.home));
  assert.equal(m.record.head, "OUR RECORD · SINCE GW14");
  assert.equal(m.cta, "CAN YOU BEAT IT?"); assert.equal(m.url, SITE);
  assert.equal(m.file, "ball-and-chain-gw16-our-chain.png");
});

test("cardModel: a visitor's chain is MY CHAIN and snaps at the first miss", () => {
  const legs = legsFromParam("bre-new,mci-hul,ars-mun", W16.calls);
  const m = cardModel({ who: "you", legs, weeks: data.weeks, gw: 16 });
  assert.equal(m.who, "MY CHAIN"); assert.equal(m.label, "MY 3-LINK CHAIN");
  assert.equal(m.record.head, "BALL AND CHAIN RECORD · SINCE GW14");
  assert.deepEqual(m.legs.map(l => l.state), ["snap", "dark", "dark"]);
  assert.equal(m.status.kind, "snap"); assert.equal(m.status.txt, "SNAPPED AT LINK 1");
  assert.equal(m.file, "ball-and-chain-gw16-my-chain.png");
  assert.equal(cardModel({ who: "you", legs: legs.slice(0, 1), weeks: data.weeks }).rule, "1 PICK · IT HAS TO LAND");
  assert.equal(cardModel({ who: "you", legs: legs.slice(0, 1), weeks: data.weeks }).links, "1 LINK");
});

test("chainGrid: one straight row up to the max, then 2 rows", () => {
  assert.deepEqual(chainGrid(3), { perRow: 3, rows: 1 });
  assert.deepEqual(chainGrid(4), { perRow: 4, rows: 1 });
  assert.deepEqual(chainGrid(6), { perRow: 3, rows: 2 });
  assert.deepEqual(chainGrid(10, 5), { perRow: 5, rows: 2 });
  assert.deepEqual(chainGrid(5, 5), { perRow: 5, rows: 1 });
});

test("story keeps Instagram's top 250px and bottom 300px clear of key content", () => {
  assert.deepEqual([STORY.w, STORY.h, STORY.safeTop, STORY.safeBottom], [1080, 1920, 250, 300]);
});

test("copy rules: no dashes as punctuation, never 'small' in card text", () => {
  const src = readFileSync(new URL("../js/card-core.js", import.meta.url), "utf8") + readFileSync(new URL("../js/card-draw.js", import.meta.url), "utf8");
  const strings = src.match(/'[^'\n]*'|`[^`\n]*`/g).join(" ");
  assert.doesNotMatch(strings, /[–—]/);
  assert.doesNotMatch(strings, /\bsmall\b/i);
});

test("cardModel: a game at full time on the live feed lands the link and the status agrees", () => {
  const legs = legsFromParam(W16.chain.join(","), W16.calls).map(l => l.id === "ars-mun" ? { ...l, ft: null } : l); // ARS treated as unplayed so the test does not depend on live results
  const m = cardModel({ who: "us", legs, weeks: data.weeks, live: { "ars-mun": { score: [3, 2], final: true, kind: "result", word: "RESULT", tone: "win" } } });
  assert.deepEqual(m.legs.map(l => l.state), ["gold", "gold", "gold"]);
  assert.equal(m.legs[2].line, "FT 3-2"); assert.equal(m.status.txt, "CHAIN LANDED · 3 OF 3");
  const lv = cardModel({ who: "us", legs, weeks: data.weeks, live: { "ars-mun": { score: [0, 1], final: false, kind: "miss", word: "LOSING", tone: "lose" } } });
  assert.equal(lv.legs[2].word, "LOSING"); assert.equal(lv.legs[2].line, "LIVE 0-1"); assert.equal(lv.status.kind, "live");
});
