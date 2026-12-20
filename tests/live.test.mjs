import test from "node:test";
import assert from "node:assert/strict";
import { matchLive, provisional, shouldPoll, legWord } from "../js/live-core.js";

const call = (o = {}) => ({ id: "x", h: "BHA", a: "IPS", ko: "2026-12-20T14:00:00Z", ft: null, call: { h: 2, a: 0 }, alts: [], picks: null, ...o });
const feed = games => ({ gw: 16, games });
const g = (h, a, hs, as, started = true, finished = false) => ({ h, a, hs, as, min: 50, started, finished });

test("matchLive pairs by home + away and ignores calls that already have ft", () => {
  const calls = [call({ id: "a" }), call({ id: "b", h: "NFO", a: "EVE" }), call({ id: "c", h: "ARS", a: "MUN" }), call({ id: "d", h: "SUN", a: "CRY", ft: [1, 1] })];
  const m = matchLive(calls, feed([g("BHA", "IPS", 1, 0), g("NFO", "EVE", 0, 0, true, true), g("ARS", "MUN", null, null, false), g("SUN", "CRY", 0, 2)]));
  assert.deepEqual(m, { a: { state: "live", score: [1, 0] }, b: { state: "ft", score: [0, 0] } });
});
test("matchLive tolerates null, empty and malformed feeds", () => {
  assert.deepEqual(matchLive([call()], null), {});
  assert.deepEqual(matchLive([call()], {}), {});
  assert.deepEqual(matchLive([call()], feed([g("BHA", "IPS", null, 1)])), {});
});
test("matchLive does not match swapped home and away", () => {
  assert.deepEqual(matchLive([call()], feed([g("IPS", "BHA", 1, 0)])), {});
});

test("provisional uses grade(): exact, result, miss", () => {
  assert.deepEqual(provisional(call(), [2, 0]), { kind: "exact", word: "WINNING", tone: "win", final: false, score: [2, 0] });
  assert.deepEqual(provisional(call(), [1, 0]), { kind: "result", word: "WINNING", tone: "win", final: false, score: [1, 0] });
  assert.deepEqual(provisional(call(), [0, 1]), { kind: "miss", word: "LOSING", tone: "lose", final: false, score: [0, 1] });
  assert.equal(provisional(call(), [0, 0]).word, "LOSING");
});
test("provisional final words, hedge and result-only picks, input not mutated", () => {
  const c = call();
  assert.equal(provisional(c, [2, 0], true).word, "EXACT");
  assert.equal(provisional(c, [3, 0], true).word, "RESULT");
  assert.equal(provisional(c, [0, 3], true).word, "MISS");
  assert.equal(c.ft, null);
  const hedge = call({ call: { h: 1, a: 2 }, alts: [{ h: 1, a: 3 }] });
  assert.equal(provisional(hedge, [1, 3]).word, "WINNING");   // matches a hedge alternate: still just WINNING while live
  assert.equal(provisional(hedge, [1, 3], true).word, "EXACT"); // the celebration waits for full time
  assert.equal(provisional(hedge, [0, 1]).word, "WINNING");
  const pick = call({ call: null, picks: ["H"] });
  assert.equal(provisional(pick, [1, 0]).word, "WINNING");
  assert.equal(provisional(pick, [1, 1]).word, "LOSING");
});

const T = s => new Date(s);
test("shouldPoll: window opens 15 minutes before kick-off", () => {
  const calls = [call()];
  assert.equal(shouldPoll(calls, T("2026-12-20T13:44:00Z")), false);
  assert.equal(shouldPoll(calls, T("2026-12-20T13:45:00Z")), true);
  assert.equal(shouldPoll(calls, T("2026-12-20T15:30:00Z")), true);
});
test("shouldPoll: stops when record has ft, feed says finished, or the game is long past", () => {
  const now = T("2026-12-20T15:30:00Z");
  assert.equal(shouldPoll([call({ ft: [1, 0] })], now), false);
  assert.equal(shouldPoll([call()], now, feed([g("BHA", "IPS", 1, 0, true, true)])), false);
  assert.equal(shouldPoll([call()], now, feed([g("BHA", "IPS", 1, 0)])), true);
  assert.equal(shouldPoll([call()], T("2026-12-20T18:01:00Z")), false);
});
test("shouldPoll: keeps polling while any other call is live", () => {
  const calls = [call(), call({ h: "NFO", a: "EVE", ko: "2026-12-20T16:30:00Z" })];
  const f = feed([g("BHA", "IPS", 1, 0, true, true)]);
  assert.equal(shouldPoll(calls, T("2026-12-20T16:20:00Z"), f), true);
  assert.equal(shouldPoll(calls, T("2026-12-20T16:00:00Z"), f), false);
});

test("live words: only WINNING or LOSING while live, never ON EXACT", () => {
  const nfo = call({ h: "NFO", a: "EVE", call: { h: 1, a: 1 }, alts: [{ h: 1, a: 0 }, { h: 2, a: 0 }], picks: ["H", "D"] });
  for (const sc of [[0, 0], [1, 0], [1, 1], [2, 0], [3, 2], [0, 1], [1, 2]]) {
    const w = provisional(nfo, sc).word;
    assert.ok(w === "WINNING" || w === "LOSING", `${sc} gave ${w}`);
  }
  assert.equal(provisional(nfo, [1, 0]).word, "WINNING");
  assert.equal(provisional(nfo, [0, 1]).word, "LOSING");
});
test("legWord: chain leg labels", () => {
  assert.equal(legWord(provisional(call(), [1, 0])), "WINNING · LIVE 1-0");
  assert.equal(legWord(provisional(call(), [0, 2])), "LOSING · LIVE 0-2");
  assert.equal(legWord(provisional(call(), [2, 0], true)), "LANDED · FT 2-0");
  assert.equal(legWord(provisional(call(), [0, 2], true)), "SNAPPED · FT 0-2");
});
