import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aiCaptain, topByPredicted, isDifferential, actualFor, gradeCaptains, gradeWeek, runningScore, simonWeek, phase, samePlayer, AI_URL } from "../js/coach-core.js";

// Shape copied from the real Coach files (GW15 after results were added).
const P = (name, team, predicted, ownership, actual) => ({ name, team, pos: "MID", price: 8, ownership, predicted, fixtures: [], reason: "", ...(actual != null ? { actual } : {}) });
const gw15 = {
  gw: 15, deadline_utc: "2026-12-12T13:30:00Z", results_added: true,
  captains: [P("B.Fernandes", "MUN", 7.4, 21.8, 3), P("Haaland", "MCI", 6.9, 77.3, 6), P("Barnes", "NEW", 5.4, 23.9, 3), P("Wirtz", "LIV", 4.9, 35.2, 3), P("Mbeumo", "MUN", 4.9, 12.9, 6)],
  differentials: [P("McGinn", "AVL", 4.3, 4.0, 6), P("Elanga", "NEW", 4.0, 2.3, 0), P("Muniz", "FUL", 4.0, 1.1, 2)]
};
const gw16 = { gw: 16, deadline_utc: "2026-12-19T11:00:00Z", captains: [P("Haaland", "MCI", 6.8, 78.6), P("Groß", "BHA", 6.2, 49.9)], differentials: [P("Mateta", "CRY", 4.7, 3.8)] };

test("Coach file URL", () => {
  assert.equal(AI_URL(16), "https://coach.si187apps.com/captain-picks/data/gw16.json");
});

test("the Coach's captain is its first pick", () => {
  assert.equal(aiCaptain(gw15).name, "B.Fernandes");
  assert.equal(aiCaptain(null), null);
  assert.equal(aiCaptain({ captains: [] }), null);
});

test("top by predicted points keeps the Coach's order on ties", () => {
  assert.deepEqual(topByPredicted(gw15.captains, 5).map(p => p.name), ["B.Fernandes", "Haaland", "Barnes", "Wirtz", "Mbeumo"]);
  assert.deepEqual(topByPredicted([P("A", "X", 1, 1), P("B", "X", 3, 1), P("C", "X", 3, 1)], 2).map(p => p.name), ["B", "C"]);
});

test("differential means owned by under 10%", () => {
  assert.equal(isDifferential(P("x", "X", 1, 9.9)), true);
  assert.equal(isDifferential(P("x", "X", 1, 10)), false);
});

test("player match ignores accents and case, respects team", () => {
  assert.equal(samePlayer({ name: "Gross", team: "BHA" }, { name: "Groß", team: "BHA" }), false); // ß is not ss: keep it strict
  assert.equal(samePlayer({ name: "groß", team: "BHA" }, { name: "Groß", team: "BHA" }), true);
  assert.equal(samePlayer({ name: "Mbeumo", team: "MUN" }, { name: "Mbeumo", team: "BRE" }), false);
});

test("actual points come from Simon's entry first, then the Coach's file", () => {
  assert.equal(actualFor({ name: "Haaland", team: "MCI" }, gw15), 6);
  assert.equal(actualFor({ name: "Saka", team: "ARS", actual: 9 }, gw15), 9);
  assert.equal(actualFor({ name: "Saka", team: "ARS" }, gw15), null);
  assert.equal(actualFor({ name: "Haaland", team: "MCI" }, gw16), null);
});

test("one gameweek: more actual points wins, level is a draw, missing points is ungraded", () => {
  assert.equal(gradeCaptains(8, 3), "W");
  assert.equal(gradeCaptains(3, 3), "D");
  assert.equal(gradeCaptains(2, 3), "L");
  assert.equal(gradeCaptains(null, 3), null);
  assert.equal(gradeCaptains(2, undefined), null);
});

test("grade a week from Simon's picks against the real Coach captain", () => {
  const g = gradeWeek({ gw: 15, captain: { name: "Haaland", team: "MCI" } }, gw15);
  assert.equal(g.result, "W");
  assert.equal(g.simon.actual, 6);
  assert.equal(g.coach.actual, 3);
  assert.equal(gradeWeek({ gw: 16, captain: { name: "Haaland", team: "MCI" } }, gw16), null, "no points yet");
  assert.equal(gradeWeek({ gw: 15 }, gw15), null, "no Simon captain");
});

test("running score with no Simon picks starts at the first gameweek, 0-0-0", () => {
  const cfg = JSON.parse(readFileSync(new URL("../data/coach.json", import.meta.url), "utf8"));
  const t = runningScore(cfg.weeks, { 15: gw15, 16: gw16 }, cfg.firstGw);
  assert.deepEqual([t.w, t.d, t.l, t.graded, t.startGw], [0, 0, 0, 0, 17]);
});

test("running score adds up W-D-L and skips ungraded weeks", () => {
  const weeks = [
    { gw: 16, captain: { name: "Haaland", team: "MCI" } },
    { gw: 15, captain: { name: "Wirtz", team: "LIV" } },
    { gw: 14, captain: { name: "Saka", team: "ARS", actual: 2 } }
  ];
  const gw14 = { gw: 14, results_added: true, captains: [P("B.Fernandes", "MUN", 5.7, 20.3, 16)], differentials: [] };
  const t = runningScore(weeks, { 14: gw14, 15: gw15, 16: gw16 }, 17);
  assert.deepEqual([t.w, t.d, t.l, t.graded], [0, 1, 1, 2]);
  assert.deepEqual(t.weeks.map(w => w.gw), [14, 15]);
  assert.equal(t.startGw, 14);
});

test("Simon's picks are never invented: the config ships empty and has the right shape", () => {
  const cfg = JSON.parse(readFileSync(new URL("../data/coach.json", import.meta.url), "utf8"));
  assert.equal(typeof cfg.currentGw, "number");
  assert.ok(Array.isArray(cfg.weeks));
  for (const w of cfg.weeks) {
    assert.equal(typeof w.gw, "number");
    if (w.captain) assert.ok(w.captain.name && w.captain.team);
  }
  assert.equal(simonWeek(cfg, 16), cfg.weeks.find(w => w.gw === 16) || null);
});

test("phase: open before the deadline, locked after, graded once points land", () => {
  assert.equal(phase(gw16, new Date("2026-12-18T00:00:00Z")), "open");
  assert.equal(phase(gw16, new Date("2026-12-20T00:00:00Z")), "locked");
  assert.equal(phase(gw15), "graded");
  assert.equal(phase(null), "none");
});

// ---- round 8: page rebuild logic ----
import { deviceStore, isCoachFile, probeGws, gwsToLoad, pickWeeks, captainSlots, lastWeek, IOS_URL, PLAY_URL } from "../js/coach-core.js";

test("store links are the tracked bcsite pair", () => {
  assert.match(IOS_URL, /ct=bcsite/);
  assert.match(PLAY_URL, /utm_source%3Dbcsite/);
});

test("deviceStore: iPhone and iPad get the App Store, Android gets Play, desktop gets both", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
  assert.equal(deviceStore(iphone, "iPhone", 5), "ios");
  assert.equal(deviceStore(mac, "MacIntel", 5), "ios");          // iPadOS asks for the desktop site
  assert.equal(deviceStore(android, "Linux armv8l", 5), "android");
  assert.equal(deviceStore(mac, "MacIntel", 0), "desktop");
  assert.equal(deviceStore("", "", 0), "desktop");
});

test("a missing Coach file (HTML page, null, empty) never counts", () => {
  assert.equal(isCoachFile(null), false);
  assert.equal(isCoachFile("<!doctype html>"), false);
  assert.equal(isCoachFile({ gw: 18, captains: [] }), false);
  assert.equal(isCoachFile(gw16), true);
});

test("pickWeeks shows the newest published gameweek, falls back when the next is missing", () => {
  const gw17 = { ...gw16, gw: 17, deadline_utc: "2026-12-26T11:00:00Z" };
  assert.deepEqual(probeGws(17), [19, 18, 17, 16]);
  let w = pickWeeks([null, null, gw17, gw16]);
  assert.equal(w.next.gw, 17); assert.equal(w.prev.gw, 16);
  w = pickWeeks([null, gw16, gw15]);                 // GW17 not out yet
  assert.equal(w.next.gw, 16); assert.equal(w.prev.gw, 15);
  w = pickWeeks([gw17]);
  assert.equal(w.next.gw, 17); assert.equal(w.prev, null);
  assert.deepEqual(pickWeeks([]), { next: null, prev: null });
});

test("captainSlots: Coach alone until Simon names a captain, then side by side (fixture)", () => {
  const gw17 = { ...gw16, gw: 17 };
  const none = captainSlots({ currentGw: 17, firstGw: 17, weeks: [] }, gw17);
  assert.equal(none.pair, false); assert.equal(none.simon, null); assert.equal(none.coach.name, "Haaland");
  const fx = JSON.parse(readFileSync(new URL("./fixtures/coach_simon_gw17.json", import.meta.url)));
  const both = captainSlots(fx, gw17);
  assert.equal(both.pair, true); assert.equal(both.simon.name, "Saka"); assert.equal(both.coach.name, "Haaland");
  assert.equal(captainSlots(fx, gw16).pair, false);  // his GW17 pick never shows against GW16
});

test("lastWeek before results: predicted figures, no verdict", () => {
  const prev = { ...gw16, crowd_favourite: { name: "Haaland", ownership: 78.6, predicted: 6.8, rank: 1 } };
  const lw = lastWeek(prev);
  assert.equal(lw.graded, false);
  assert.equal(lw.coach.name, "Haaland"); assert.equal(lw.crowd.name, "Haaland"); assert.equal(lw.crowd.predicted, 6.8);
  assert.equal(lw.same, true); assert.equal(lw.verdict, null); assert.equal(lw.difTotal, null);
  assert.deepEqual(lw.difs.map(p => p.name), ["Mateta"]);
});

test("lastWeek after results: Coach's captain v the most-owned captain, differentials total", () => {
  const prev = { ...gw15, crowd_favourite: { name: "Haaland", ownership: 77.3, predicted: 6.9, rank: 2 }, crowd_captain: { name: "Haaland", actual: 6 } };
  const lw = lastWeek(prev);
  assert.equal(lw.graded, true);
  assert.equal(lw.coach.actual, 3); assert.equal(lw.crowd.actual, 6); assert.equal(lw.crowd.team, "MCI");
  assert.equal(lw.same, false); assert.equal(lw.verdict, "behind"); assert.equal(lw.margin, -3);
  assert.equal(lw.difTotal, 8);
  assert.equal(lastWeek({ ...prev, crowd_captain: { name: "B.Fernandes", actual: 3 } }).verdict, "level");
  assert.equal(lastWeek(null), null);
});

// ---- Simon's captain and 3 differentials head to head (fixture only, never real picks) ----
import { simonLast } from "../js/coach-core.js";

test("simonLast: Simon's captain and 3 differentials with actual points from the Coach file", () => {
  const cfg = { weeks: [{ gw: 15, captain: { name: "Haaland", team: "MCI" }, differentials: [{ name: "McGinn", team: "AVL" }, { name: "Muniz", team: "FUL" }, { name: "Elanga", team: "NEW" }] }] };
  const s = simonLast(cfg, gw15);
  assert.equal(s.captain.actual, 6);
  assert.deepEqual(s.difs.map(p => p.actual), [6, 2, 0]);
  assert.equal(s.difTotal, 8);
});

test("simonLast: a player the Coach does not list stays without points, no total", () => {
  const cfg = { weeks: [{ gw: 15, captain: { name: "Saka", team: "ARS" }, differentials: [{ name: "McGinn", team: "AVL" }, { name: "Nobody", team: "BHA" }] }] };
  const s = simonLast(cfg, gw15);
  assert.equal(s.captain.actual, undefined);
  assert.equal(actualFor(cfg.weeks[0].captain, gw15), null);
  assert.equal(s.difTotal, null);
  assert.equal(simonLast(cfg, { ...gw15, gw: 14 }), null);
});

test("simonLast: his own actual wins, and an empty weeks list gives nothing", () => {
  const cfg = { weeks: [{ gw: 15, captain: { name: "Saka", team: "ARS", actual: 9 } }] };
  assert.equal(simonLast(cfg, gw15).captain.actual, 9);
  assert.equal(simonLast({ weeks: [] }, gw15), null);
  assert.equal(simonLast(null, gw15), null);
});

// ---- the Coach held to account, exclusions ----
import { resultsFor, applyResults, gradePick, smashed, summarisePicks, applyExclusions, lastWeek as lastWeekFn } from "../js/coach-core.js";
const cfgReal = JSON.parse(readFileSync(new URL("../data/coach.json", import.meta.url), "utf8"));
const gw16full = { gw: 16, deadline_utc: "2026-12-19T11:00:00Z", captains: [P("Haaland", "MCI", 6.8, 78.6)], differentials: [P("Mateta", "CRY", 4.7, 3.8), P("Gomez", "BHA", 4.5, 4.8), P("Kluivert", "BOU", 3.9, 1.5)], crowd_favourite: { name: "Haaland", ownership: 78.6, predicted: 6.8, rank: 1 } };

test("gradePick: beat, missed, matched, and null without both numbers", () => {
  assert.equal(gradePick(6.8, 13), "beat");
  assert.equal(gradePick(4.7, 2), "missed");
  assert.equal(gradePick(4, 4), "matched");
  assert.equal(gradePick(4, null), null);
  assert.ok(smashed(4.5, 16));
  assert.ok(!smashed(6.8, 13));
});

test("GW16 results merge onto the Coach file and grade every pick", () => {
  const res = resultsFor(cfgReal, 16);
  assert.equal(res.final, true);
  assert.match(res.source, /official FPL data, 20 Dec 2026/);
  const f = applyResults(gw16full, res);
  assert.equal(f.captains[0].actual, 13);
  assert.equal(f.captains[0].asCaptain, 26);
  assert.deepEqual(f.differentials.map(p => p.actual), [2, 16, 2]);
  assert.equal(phase(f), "graded");
  assert.deepEqual([f.captains[0], ...f.differentials].map(p => gradePick(p.predicted, p.actual)), ["beat", "missed", "beat", "missed"]);
  assert.equal(gw16full.captains[0].actual, undefined, "does not mutate the feed object");
  assert.equal(lastWeekFn(f).graded, true);
  assert.equal(resultsFor(cfgReal, 99), null);
  assert.equal(applyResults(gw16full, null), gw16full);
});

test("summary line is honest and counts the beats", () => {
  const f = applyResults(gw16full, resultsFor(cfgReal, 16));
  const s = summarisePicks([f.captains[0], ...f.differentials]);
  assert.equal(s, "Haaland beat his prediction, Gómez smashed it, Mateta and Kluivert fell short. 2 of 4 Coach picks beat their prediction.");
  assert.equal(summarisePicks([P("A", "X", 3, 1)]), null);
});

test("GW17: Mateta is excluded, Neto and Havertz remain, with the reason", () => {
  const gw17d = [P("Neto", "CHE", 5, 5.1), P("Mateta", "CRY", 4.9, 3.7), P("Havertz", "ARS", 4.4, 6.3)];
  const { kept, excluded } = applyExclusions(gw17d, cfgReal, 17);
  assert.deepEqual(kept.map(p => p.name), ["Neto", "Havertz"]);
  assert.equal(excluded.length, 1);
  assert.equal(excluded[0].name, "Mateta");
  assert.equal(excluded[0].reason, "75% fit with a thigh injury and playing Arsenal. A risk, not a differential.");
  assert.equal(applyExclusions(gw17d, cfgReal, 16).kept.length, 3, "only applies to GW17");
});

test("coach page has the exclusion note slot and no sentence dashes in the new copy", () => {
  const h = readFileSync(new URL("../coach/index.html", import.meta.url), "utf8");
  assert.match(h, /id="dif-note"/);
  assert.doesNotMatch(JSON.stringify(cfgReal.results) + JSON.stringify(cfgReal.exclude), /[—–]| - |\bsmall\b/i);
});

test("the running score keeps every gameweek Simon has played, not just last week", () => {
  const weeks = [17, 18, 19, 20, 21].map(gw => ({ gw, captain: { name: "X", team: "MCI" } }));
  assert.deepEqual(gwsToLoad({ currentGw: 21, weeks }), [23, 22, 21, 20, 17, 18, 19]);
  assert.deepEqual(gwsToLoad({ currentGw: 17, weeks: [] }), [19, 18, 17, 16]);
});
