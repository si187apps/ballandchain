import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { grade, tally, chainStates, chainSummary, outcome, isHedge, isConditional, shareCode, idsFromCode, outcomeLabel, scoreList, scoreText } from "../js/core.js";

const data = JSON.parse(readFileSync(new URL("../data/record.json", import.meta.url), "utf8"));
const wk = n => data.weeks.find(w => w.gw === n);
const find = (gw, h, a) => wk(gw).calls.find(c => c.h === h && c.a === a);
const S = (h, a) => ({ h, a });

test("outcome", () => {
  assert.equal(outcome(2, 1), "H"); assert.equal(outcome(0, 3), "A"); assert.equal(outcome(1, 1), "D");
});

test("single score call: exact 3, result 1, miss 0, open when unplayed", () => {
  const c = { call: S(2, 0), alts: [], picks: null };
  assert.equal(grade({ ...c, ft: [2, 0] }), "exact");
  assert.equal(grade({ ...c, ft: [1, 0] }), "result");
  assert.equal(grade({ ...c, ft: [1, 1] }), "miss");
  assert.equal(grade({ ...c, ft: null }), "open");
});

test("result-only call", () => {
  const c = { call: null, alts: [], picks: ["H"] };
  assert.equal(grade({ ...c, ft: [3, 0] }), "result");
  assert.equal(grade({ ...c, ft: [0, 0] }), "miss");
});

test("two-score hedge: either score is exact, and it is tagged", () => {
  const c = { call: S(2, 1), alts: [S(3, 1)], picks: null };
  assert.equal(isHedge(c), true);
  assert.equal(grade({ ...c, ft: [3, 1] }), "exact");
  assert.equal(grade({ ...c, ft: [2, 1] }), "exact");
  assert.equal(grade({ ...c, ft: [1, 0] }), "result");
  assert.equal(grade({ ...c, ft: [0, 0] }), "miss");
});

test("result hedge: draw or a Brentford win", () => {
  const c = { call: null, alts: [], picks: ["D", "A"] };
  assert.equal(isHedge(c), true);
  assert.equal(grade({ ...c, ft: [0, 2] }), "result");
  assert.equal(grade({ ...c, ft: [1, 1] }), "result");
  assert.equal(grade({ ...c, ft: [2, 0] }), "miss");
});

test("conditional call is graded on the branch that applied", () => {
  const base = { call: null, alts: [], picks: ["D"], cond: { if: "starts", applied: { picks: ["H"] } } };
  const met = { ...base, cond: { ...base.cond, happened: true } };
  const notMet = { ...base, cond: { ...base.cond, happened: false } };
  assert.equal(isConditional(met), true);
  assert.equal(grade({ ...met, ft: [3, 0] }), "result");
  assert.equal(grade({ ...notMet, ft: [3, 0] }), "miss");
  assert.equal(grade({ ...notMet, ft: [1, 1] }), "result");
});

test("real data: the conditional call, hedges and re-graded games", () => {
  const lee = find(16, "LEE", "FUL");
  assert.equal(lee.cond.happened, true);
  assert.match(lee.cond.evidence, /^Calvert-Lewin started, played 90 minutes and scored 2 \(official FPL data\)\.$/);
  assert.doesNotMatch(lee.cond.evidence, /element|fixture \d/);
  assert.equal(grade(lee), "result");
  assert.equal(grade(find(15, "FUL", "BRE")), "result");   // draw or a Brentford win, Brentford won 2-0
  assert.equal(grade(find(15, "CRY", "MUN")), "exact");    // 1-1 or 2-1 Palace, 2-1
  assert.equal(grade(find(14, "MUN", "COV")), "exact");    // 2-1 or 3-1, 3-1
  assert.equal(grade(find(14, "NFO", "BHA")), "exact");    // 1-1 or 0-0, 0-0
  assert.equal(grade(find(14, "CHE", "LIV")), "miss");
  for (const c of [find(14, "MUN", "COV"), find(15, "CRY", "MUN"), find(16, "LIV", "TOT")]) assert.equal(isHedge(c), true);
});

test("season tally", () => {
  const t = tally(data.weeks);
  // expectations are derived from the data (an independent count), never hard-coded, so automatic result updates cannot break this
  const all = data.weeks.flatMap(w => w.calls).filter(c => !c.todo), played = all.filter(c => c.ft);
  const g = c => grade(c), cnt = k => played.filter(c => g(c) === k).length;
  assert.deepEqual({ calls: t.calls, graded: t.graded, right: t.right, exact: t.exact, miss: t.miss, pts: t.pts, home: t.home },
    { calls: all.length, graded: played.length, right: cnt("exact") + cnt("result"), exact: cnt("exact"), miss: cnt("miss"),
      pts: 3 * cnt("exact") + cnt("result"), home: played.filter(c => c.ft[0] > c.ft[1]).length });
  assert.equal(t.right + t.miss, t.graded);
  const per = data.weeks.map(w => tally([w]));
  assert.equal(per.reduce((n, x) => n + x.exact, 0), t.exact);
});

test("data is well formed: every call has a way to be graded, GW16 ids unique, chain ids exist", () => {
  for (const w of data.weeks) for (const c of w.calls.filter(c => !c.todo)) {
    assert.ok(c.call || (c.picks && c.picks.length) || c.cond, `${w.gw} ${c.h} v ${c.a}`);
    assert.ok(c.said);
    assert.ok(c.ft === null || (Array.isArray(c.ft) && c.ft.length === 2));
  }
  const w16 = wk(16);
  assert.equal(w16.calls.length, 10);
  assert.equal(new Set(w16.calls.map(c => c.id)).size, 10);
  for (const id of w16.chain) assert.ok(w16.calls.some(c => c.id === id));
});

test("chain: first miss snaps it and the rest go dark", () => {
  const leg = (call, ft) => ({ call, alts: [], picks: null, ft });
  assert.deepEqual(chainStates([leg(S(1, 0), [1, 0]), leg(S(2, 0), null), leg(S(1, 1), null)]), ["gold", "cyan", "cyan"]);
  assert.deepEqual(chainStates([leg(S(1, 0), [0, 1]), leg(S(2, 0), [2, 0]), leg(S(1, 1), null)]), ["snap", "dark", "dark"]);
  assert.equal(chainSummary([leg(S(1, 0), [1, 0]), leg(S(2, 0), [2, 0])]).kind, "gold");
  const ours = wk(16).chain.map(id => wk(16).calls.find(c => c.id === id));
  assert.equal(chainSummary(ours).short, "3/3");
});

test("share codes round trip", () => {
  const w16 = wk(16);
  const legs = w16.chain.map(id => w16.calls.find(c => c.id === id));
  const code = shareCode(legs);
  assert.deepEqual(idsFromCode(code, w16.calls).sort(), [...w16.chain].sort());
  assert.deepEqual(idsFromCode("nope-???", w16.calls), []);
});

test("pick display: single score win", () => {
  const c = { h: "LIV", a: "TOT", call: S(2, 1), alts: [], picks: null };
  assert.equal(outcomeLabel(c), "LIV WIN"); assert.deepEqual(scoreList(c), ["2-1"]);
  assert.equal(outcomeLabel({ ...c, call: S(0, 1) }), "TOT WIN");
});
test("pick display: draw with two scores", () => {
  const c = find(14, "NFO", "BHA");
  assert.equal(outcomeLabel(c), "DRAW"); assert.equal(scoreText(c), "1-1 · 0-0");
});
test("pick display: double chance with three scores (Forest v Everton)", () => {
  const c = find(16, "NFO", "EVE");
  assert.equal(outcomeLabel(c), "NFO OR DRAW"); assert.equal(scoreText(c), "1-1 · 1-0 · 2-0");
  assert.equal(outcomeLabel({ h: "FUL", a: "BRE", call: null, alts: [], picks: ["D", "A"] }), "BRE OR DRAW");
  assert.equal(outcomeLabel({ h: "FUL", a: "BRE", call: S(1, 0), alts: [S(0, 1)], picks: null }), "FUL OR BRE");
});
test("pick display: outcome-only call has no scores", () => {
  const c = find(16, "BOU", "COV");
  assert.equal(outcomeLabel(c), "BOU WIN"); assert.deepEqual(scoreList(c), []); assert.equal(scoreText(c), "");
});
test("pick display: conditional shows the applied branch (Leeds v Fulham)", () => {
  const c = find(16, "LEE", "FUL");
  assert.equal(outcomeLabel(c), "LEE WIN"); assert.deepEqual(scoreList(c), []);
  const un = { ...c, cond: { ...c.cond, happened: false } };
  assert.equal(outcomeLabel(un), "DRAW");
});
