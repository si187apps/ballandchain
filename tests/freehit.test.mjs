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

test("both teams are 3-4-3 with 11 starters and 4 on the bench", () => {
  for (const t of [w.coach, w.simon]) {
    const n = pos => t.players.filter(p => p.pos === pos).length;
    assert.equal(t.players.length, 11);
    assert.deepEqual([n("GK"), n("DEF"), n("MID"), n("FWD")], [1, 3, 4, 3]);
    assert.equal(t.formation, "3-4-3");
    assert.equal(t.bench.length, 4);
  }
});

test("7 starters are shared and the 4 differences are keeper, Bogle v Kayode, Fernandes v Rogers, Gibbs-White v Dango", () => {
  const c = compare(w);
  assert.deepEqual(c.shared.sort(), ["Barry", "De Cuyper", "Gabriel", "Groß", "Haaland", "Thiago", "Ødegaard"]);
  assert.equal(c.differences.length, 4);
  assert.deepEqual(c.differences.map(d => [d.pos, d.coach.name, d.simon.name]),
    [["GK", "Kinsky", "Verbruggen"], ["DEF", "Bogle", "Kayode"], ["MID", "B.Fernandes", "Rogers"], ["MID", "Gibbs-White", "Dango"]]);
  for (const d of c.differences) assert.ok(d.note.length > 20, d.coach.name + " has a note");
});

test("bench totals are computed from the bench rows", () => {
  const sum = t => Math.round(t.bench.reduce((s, b) => s + b.predicted, 0) * 10) / 10;
  assert.equal(sum(w.coach), 8.8);
  assert.equal(sum(w.simon), 14.2);
  assert.deepEqual(w.simon.bench.map(b => [b.role, b.name]), [["Sub keeper", "Kinsky"], ["1st sub", "Wirtz"], ["2nd sub", "Bogle"], ["3rd sub", "van Ewijk"]]);
  assert.deepEqual(w.coach.bench.map(b => [b.role, b.name]), [["Sub keeper", "Dubravka"], ["1st sub", "Thomas"], ["2nd sub", "Ahoka"], ["3rd sub", "van Ewijk"]]);
  assert.equal(w.benchNoteAll, "Bench points only count if a starter does not play.");
});

test("captain is Haaland for both teams", () => {
  assert.equal(captainOf(w.coach).name, "Haaland");
  assert.equal(captainOf(w.simon).name, "Haaland");
  assert.equal(w.coach.players.filter(p => p.captain).length, 1);
  assert.equal(w.simon.players.filter(p => p.captain).length, 1);
});

test("predicted totals match the players with the captain counted twice", () => {
  assert.equal(w.coach.predicted, 62.7);
  assert.equal(w.simon.predicted, 58.7);
  assert.ok(Math.abs(computedTotal(w.coach) - w.coach.predicted) <= 0.15, String(computedTotal(w.coach)));
  assert.ok(Math.abs(computedTotal(w.simon) - w.simon.predicted) <= 0.15, String(computedTotal(w.simon)));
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
  assert.match(h, /\/js\/freehit\.js\?v=28/);
  const js = readFileSync(new URL("../js/freehit.js", import.meta.url), "utf8");
  assert.match(js, /IOS_URL/);
  assert.match(js, /PLAY_URL/);
  assert.doesNotMatch(js, /bet|gambl/i);
});

test("disclaimer, bench summary and honest note 4 are data driven", () => {
  assert.equal(w.disclaimer, "Squads will be locked in and updated by Simon ready for the GW17 preview.");
  assert.match(w.benchSummary, /^Simon's bench is 5\.4 points stronger, and the Coach's sub keeper, Dubravka, is Spurs' backup, so he will not play\.$/);
  const bt = t => Math.round(t.bench.reduce((s, b) => s + b.predicted, 0) * 10) / 10;
  assert.equal(Math.round((bt(w.simon) - bt(w.coach)) * 10) / 10, 5.4);
  assert.equal(w.notes[3], "We'll score both teams on real points after GW17.");
  const js = readFileSync(new URL("../js/freehit.js", import.meta.url), "utf8");
  assert.match(js, /w\.disclaimer/);
  assert.match(js, /w\.benchSummary/);
  assert.match(js, /Get captain picks and chip advice for your own squad in FPL Coach AI\./);
  assert.doesNotMatch(js, /Build your own Free Hit/);
  assert.doesNotMatch(w.disclaimer + w.benchSummary, /[—–]| - |\bsmall\b/i);
});
