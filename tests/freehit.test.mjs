import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pickWeek, compare, computedTotal, captainOf, actualTotal, isFreeHitFile, YOUTUBE_URL, money } from "../js/freehit-core.js";

const data = JSON.parse(readFileSync(new URL("../data/freehit.json", import.meta.url), "utf8"));
const w = pickWeek(data);

test("loads the GW17 week", () => {
  assert.ok(isFreeHitFile(data));
  assert.equal(w.gw, 17);
  assert.equal(w.deadline_utc, "2026-12-26T11:00:00Z");
  assert.equal(w.budget, 101.6);
  assert.equal(pickWeek(data, 99).gw, 17, "unknown gw falls back to the newest");
  assert.equal(pickWeek({ weeks: [] }), null);
  assert.equal(pickWeek(null), null);
});

test("Simon is 3-4-3 and the Coach is 3-5-2, each with 11 starters and 4 on the bench", () => {
  for (const [t, shape, f] of [[w.coach, [1, 3, 5, 2], "3-5-2"], [w.simon, [1, 3, 4, 3], "3-4-3"]]) {
    const n = pos => t.players.filter(p => p.pos === pos).length;
    assert.equal(t.players.length, 11);
    assert.deepEqual([n("GK"), n("DEF"), n("MID"), n("FWD")], shape);
    assert.equal(t.formation, f);
    assert.equal(t.bench.length, 4);
    assert.equal(t.players.filter(p => p.vice).map(p => p.name).join(), "B.Fernandes");
  }
});

test("5 starters are shared and all 6 differences are paired, even across formations", () => {
  const c = compare(w);
  assert.deepEqual(c.shared.sort(), ["B.Fernandes", "De Cuyper", "Groß", "Haaland", "Neto"]);
  assert.deepEqual(c.differences.map(d => [d.pos, d.coach.name, d.simon.name, d.poll]), [
    ["GK", "Raya", "Verbruggen", "gw17-fh-gk"], ["DEF", "Muharemović", "Gvardiol", null], ["DEF", "Hume", "Branthwaite", "gw17-fh-def"],
    ["MID", "Gibbs-White", "Dango", "gw17-fh-mid1"], ["FWD", "Delap", "Thiago", "gw17-fh-mid2"], ["MID/FWD", "Wirtz", "Barry", null]]);
  for (const d of c.differences) assert.ok(d.note.length > 20, d.coach.name + " has a note");
});

test("bench totals are computed from the bench rows", () => {
  const sum = t => Math.round(t.bench.reduce((s, b) => s + b.predicted, 0) * 10) / 10;
  assert.equal(sum(w.coach), 13.1);
  assert.equal(sum(w.simon), 13.6);
  assert.deepEqual(w.simon.bench.map(b => [b.role, b.name]), [["Sub keeper", "Roefs"], ["1st sub", "Rudoni"], ["2nd sub", "Konsa"], ["3rd sub", "Robertson"]]);
  assert.deepEqual(w.coach.bench.map(b => [b.role, b.name]), [["Sub keeper", "Kinsky"], ["1st sub", "Barry"], ["2nd sub", "O'Nien"], ["3rd sub", "Thomas"]]);
  assert.equal(w.benchNoteAll, "Bench points only count if a starter does not play.");
});

test("captain is Haaland for both teams", () => {
  assert.equal(captainOf(w.coach).name, "Haaland");
  assert.equal(captainOf(w.simon).name, "Haaland");
  assert.equal(w.coach.players.filter(p => p.captain).length, 1);
  assert.equal(w.simon.players.filter(p => p.captain).length, 1);
});

test("predicted totals match the players with the captain counted twice", () => {
  assert.equal(w.coach.predicted, 66.8);
  assert.equal(w.simon.predicted, 63.1);
  assert.ok(Math.abs(computedTotal(w.coach) - w.coach.predicted) <= 0.25, String(computedTotal(w.coach)));
  assert.ok(Math.abs(computedTotal(w.simon) - w.simon.predicted) <= 0.25, String(computedTotal(w.simon)));
});

test("shared players carry identical price, fixture and prediction in both teams", () => {
  const byName = new Map(w.simon.players.map(p => [p.name, p]));
  for (const p of w.coach.players) {
    const s = byName.get(p.name);
    if (!s) continue;
    assert.deepEqual([s.price, s.fx, s.predicted, s.team, s.pos], [p.price, p.fx, p.predicted, p.team, p.pos], p.name);
  }
});

test("actual points show only when present", () => {
  assert.equal(actualTotal(w.coach), null);
  const t = { players: [{ actual: 5, captain: true }, { actual: 2 }] };
  assert.equal(actualTotal(t), 12);
  assert.equal(actualTotal({ players: [{ predicted: 1 }], actual: 40 }), 40);
});

test("vote goes to the YouTube channel, no fake vote counts, no dashes or banned words in copy", () => {
  assert.equal(YOUTUBE_URL, "https://www.youtube.com/@BallandChain187");
  assert.equal(money(4.5), "£4.5m");
  const raw = JSON.stringify(data);
  assert.doesNotMatch(raw, /votes?":\s*\d/);
  for (const s of [JSON.stringify(w.notes), JSON.stringify(w.diffNotes), w.story, w.budgetNote, w.benchNoteAll, w.simon.benchNote, w.coach.built, w.simon.built]) {
    assert.doesNotMatch(s, /[—–]| - /);
    assert.doesNotMatch(s, /\bsmall\b|guarantee/i);
  }
});

test("coach page wires the section, scripts and tracked store links, with no betting", () => {
  const h = readFileSync(new URL("../coach/index.html", import.meta.url), "utf8");
  assert.match(h, /id="freehit"/);
  assert.match(h, /\/js\/freehit\.js\?v=31/);
  const js = readFileSync(new URL("../js/freehit.js", import.meta.url), "utf8");
  assert.match(js, /IOS_URL/);
  assert.match(js, /PLAY_URL/);
  assert.doesNotMatch(js, /bet|gambl/i);
});

test("disclaimer, bench summary and honest note 4 are data driven", () => {
  assert.match(w.disclaimer, /as of Tue 22 Dec\. Either squad may change .*Sat 26 Dec 11:00/);
  assert.equal(w.benchSummary, "Simon's bench is 0.5 points stronger: 13.6 v 13.1.");
  const bt = t => Math.round(t.bench.reduce((s, b) => s + b.predicted, 0) * 10) / 10;
  assert.equal(Math.round((bt(w.simon) - bt(w.coach)) * 10) / 10, 0.5);
  assert.equal(w.notes[3], "We'll score both teams on real points after GW17.");
  const js = readFileSync(new URL("../js/freehit.js", import.meta.url), "utf8");
  assert.match(js, /w\.disclaimer/);
  assert.match(js, /w\.benchSummary/);
  assert.match(js, /Get captain picks and chip advice for your own squad in FPL Coach AI\./);
  assert.doesNotMatch(js, /Build your own Free Hit/);
  assert.doesNotMatch(w.disclaimer + w.benchSummary, /[—–]| - |\bsmall\b/i);
});
