import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nameOf, betStatus, legStates, decimalOdds, fractionText, settledOdds, returns, profit, totals, money, signedMoney, isBetsFile, latestWeek } from "../js/bets-core.js";

const all = JSON.parse(readFileSync(new URL("../data/bets.json", import.meta.url), "utf8"));
const data = { bets: all.bets.filter(b => b.gw === 16) }, wk17 = all.bets.filter(b => b.gw === 17), b17 = t => wk17.find(b => b.tier === t);
const by = t => data.bets.find(b => b.tier === t);
const H = (...e) => e.map(([at, f, dec, bk]) => ({ at, fractional: f, decimal: dec, bookmaker: bk, source: "Oddschecker" }));
const mk = (results, extra = {}) => ({ stake: 10, kickoff: "2026-12-21T20:00:00Z", oddsHistory: [], legs: results.map(r => ({ label: "x", result: r })), ...extra });

test("data: Simon's bets, 1 / 4 / 5 links, moon shot has its own 5 legs", () => {
  assert.ok(isBetsFile(data));
  assert.equal(data.bets.length, 3);
  assert.deepEqual(data.bets.map(b => b.tier), ["banker", "hot", "long"]);
  assert.deepEqual(data.bets.map(b => b.legs.length), [1, 4, 5]);
  assert.deepEqual(by("banker").legs.map(l => l.label), ["Both teams to score"]);
  assert.deepEqual(by("hot").legs.map(l => l.label), [
    "Both teams to score", "Over 2.5 goals",
    "Nicolas Jackson (Villa) 1+ shot on target in the first half", "Morgan Rogers (Chelsea) 1+ shot on target"]);
  assert.deepEqual(by("long").legs.map(l => l.label), [
    "Both teams to score", "Over 2.5 goals", "Nicolas Jackson (Villa) to score in the first half", "Morgan Rogers (Chelsea) 1+ shot on target", "Draw"]);
  assert.deepEqual(data.bets.map(nameOf), ["Banker", "Long shot", "Moon shot"]);
  assert.equal(nameOf({ tier: "hot" }), "Long shot", "falls back to the tier name when a bet has no name field");
  assert.equal(nameOf({ tier: "long", name: "Renamed" }), "Renamed", "the data name wins, so a rename is one line of data");
  assert.deepEqual(data.bets.map(b => b.id), ["gw16-che-avl-banker", "gw16-che-avl-hot", "gw16-che-avl-long"], "ids stay stable");
  for (const b of data.bets) {
    assert.equal(b.gw, 16); assert.equal(b.fixture, "che-avl"); assert.equal(b.kickoff, "2026-12-21T20:00:00Z");
    assert.equal(b.stake, { banker: 10, hot: 2.5, long: 1 }[b.tier]); assert.ok(Array.isArray(b.oddsHistory)); assert.ok(b.oddsHistory.length || b.oddsNote, "every bet shows a price or a note");
    for (const l of b.legs) assert.ok(l.result === null || typeof l.result === "boolean", "a leg result is null, true or false");
    assert.equal(betStatus(b), b.legs.some(l => l.result === false) ? "lost" : b.legs.every(l => l.result === true) ? "landed" : "pending", "status is always derived from the legs");
  }
});

test("status: any false = lost, all true = landed, otherwise pending", () => {
  assert.equal(betStatus(mk([true, true, true])), "landed");
  assert.equal(betStatus(mk([true, false, null])), "lost");
  assert.equal(betStatus(mk([null, false])), "lost");
  assert.equal(betStatus(mk([true, null, true])), "pending");
  assert.equal(betStatus(mk([null])), "pending");
  assert.equal(betStatus(mk([])), "pending");
});

test("link states: first false snaps the chain and everything after goes dark", () => {
  assert.deepEqual(legStates(mk([true, null, null]).legs), ["gold", "cyan", "cyan"]);
  assert.deepEqual(legStates(mk([true, false, true, null]).legs), ["gold", "snap", "dark", "dark"]);
});

test("odds parse: decimal numbers, decimal strings, fractions, nothing", () => {
  assert.equal(decimalOdds(4.5), 4.5); assert.equal(decimalOdds("4.5"), 4.5); assert.equal(decimalOdds("7/2"), 4.5);
  assert.equal(decimalOdds(null), null); assert.equal(decimalOdds(""), null); assert.equal(decimalOdds(1), null); assert.equal(decimalOdds("x"), null);
  assert.equal(fractionText(4.5), "7/2"); assert.equal(fractionText(2), "1/1"); assert.equal(fractionText(1.8333), "5/6"); assert.equal(fractionText(null), null);
});

test("returns and P/L use the last price at or before kick-off", () => {
  const h = H(["2026-12-20T23:44:00Z", "5/6", 1.83, "A"], ["2026-12-21T18:00:00Z", "7/2", 4.5, "B"], ["2026-12-21T21:00:00Z", "10/1", 11, "C"]);
  assert.equal(settledOdds(mk([true], { oddsHistory: h })).bookmaker, "B", "a price after kick-off never counts");
  const landed = mk([true, true], { oddsHistory: h });
  assert.equal(returns(landed), 45); assert.equal(profit(landed), 35);
  assert.equal(returns(mk([true], { oddsHistory: H(["2026-12-20T23:44:00Z", "5/6", 1.83, "A"]) })), 18.3);
  assert.equal(returns(mk([true], { oddsHistory: H(["2026-12-20T23:44:00Z", "7/2", null, "A"]) })), 45, "fraction alone is enough");
  assert.equal(profit(mk([false], { oddsHistory: h })), -10);
  assert.equal(profit(mk([null], { oddsHistory: h })), 0);
  assert.equal(returns(mk([true])), null); assert.equal(profit(mk([true])), null);
  assert.equal(money(45), "£45"); assert.equal(money(33.3), "£33.30"); assert.equal(signedMoney(35), "+£35"); assert.equal(signedMoney(-10), "-£10"); assert.equal(signedMoney(0), "£0");
});

test("running totals", () => {
  const t = totals([mk([true], { oddsHistory: H(["2026-12-20T23:44:00Z", "2/1", 3, "A"]) }), mk([false], { oddsHistory: H(["2026-12-20T23:44:00Z", "4/1", 5, "A"]) }), mk([null])]);
  assert.deepEqual(t, { placed: 3, landed: 1, lost: 1, pending: 1, staked: 30, returned: 30, profit: 10, complete: true });
  const p = totals(data.bets);
  const st = data.bets.map(betStatus), n = k => st.filter(x => x === k).length;
  assert.equal(p.placed, data.bets.length); assert.equal(p.lost, n("lost")); assert.equal(p.landed, n("landed")); assert.equal(p.pending, n("pending"));
  assert.equal(p.placed, p.lost + p.landed + p.pending); assert.equal(p.staked, data.bets.reduce((a, b) => a + b.stake, 0));
  assert.equal(p.profit, p.returned - p.staked + data.bets.filter(b => betStatus(b) === "pending").reduce((a, b) => a + b.stake, 0), "profit = returns - stake of settled bets");
  assert.equal(totals([mk([true])]).complete, false, "landed with no odds recorded cannot give a profit figure");
});

test("odds render: pending, note, single snapshot, updated snapshot", async () => {
  globalThis.document = { getElementById: () => null };
  globalThis.fetch = () => new Promise(() => {});
  const { oddsLine, betHTML } = await import("../js/bets.js");
  const pend = { ...by("hot"), oddsHistory: [], oddsNote: null, legs: by("hot").legs.map(l => ({ ...l, result: null })) };
  assert.equal(oddsLine(pend), "Odds at publication: added shortly");
  assert.equal(oddsLine(by("banker")), "Best odds 1/2 at bet365, as of 23:50, 20 Dec. £10 returns £15.");
  const h = betHTML(pend);
  assert.match(h, /Odds at publication: added shortly/); assert.match(h, /Pending/); assert.match(h, /LONG SHOT/); assert.doesNotMatch(h, /returns|HOT BET/);
  assert.equal((h.match(/class="lk lk-cyan"/g) || []).length, 4);
  assert.equal(oddsLine({ ...by("long"), oddsNote: "Not priced as one bet on Oddschecker" }), "Not priced as one bet on Oddschecker");
  const one = { ...by("banker"), oddsHistory: H(["2026-12-20T23:44:00Z", "5/6", 1.83, "Bet365"]) };
  assert.equal(oddsLine(one), "Best odds 5/6 at Bet365, as of 23:44, 20 Dec. £10 returns £18.30.");
  const two = { ...by("banker"), oddsHistory: H(["2026-12-20T23:44:00Z", "5/6", 1.83, "Bet365"], ["2026-12-21T18:00:00Z", "7/4", 2.75, "Betfred"]) };
  assert.equal(oddsLine(two), "Best odds 7/4 at Betfred. Updated 18:00, 21 Dec. First price 5/6 at Bet365, as of 23:44, 20 Dec. £10 returns £27.50.");
});

test("pages carry the section, the 18+ line with the BeGambleAware link, and no banned wording", () => {
  for (const f of ["../index.html", "../record/index.html"]) {
    const h = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.match(h, /18\+ \| Gamble responsibly \| <a href="https:\/\/www\.begambleaware\.org\/"[^>]*>BeGambleAware\.org<\/a>/, f);
    assert.match(h, /\/js\/bets\.js\?v=34/, f);
    assert.doesNotMatch(h, /guarantee/i, f);
  }
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(home, /OUR GW18 BETS/);
  assert.ok(home.indexOf('id="bets-home"') > home.indexOf('class="ourchain"'));
  assert.ok(home.indexOf('id="bets-home"') < home.indexOf('class="simon"'));
  assert.match(readFileSync(new URL("../record/index.html", import.meta.url), "utf8"), /BET CHAINS/);
});

test("GW17: chain 10, long shot 2.50, Sunday chain 10 and not placed yet", () => {
  assert.deepEqual(wk17.map(b => [b.name, b.stake, b.legs.length]), [["Our chain", 10, 4], ["Long shot", 2.5, 6], ["Sunday chain", 10, 3]]);
  const rec = JSON.parse(readFileSync(new URL("../data/record.json", import.meta.url), "utf8")).weeks.find(w => w.gw === 17);
  assert.deepEqual(b17("chain").legs.map(l => l.fixture), rec.chain, "the bet is the same chain the page shows");
  for (const b of wk17) {
    const kos = b.legs.map(l => rec.calls.find(c => c.id === l.fixture).ko);
    assert.deepEqual(kos, [...kos].sort(), "links run in kick-off order"); assert.equal(b.kickoff, kos[0]);
  }
  const rest = b17("hot").legs.filter(l => !["avl-lee", "tot-bou", "new-mci"].includes(l.fixture)).map(l => l.label);
  assert.deepEqual(rest, b17("chain").legs.slice(0, 3).map(l => l.label), "long shot carries the chain's own links");
  assert.deepEqual(wk17.map(returns), [72, 178.55, 90.2]);
  assert.ok(latestWeek(all.bets).every(b => b.gw === 18), "home shows GW18 only");
});

test("record totals: real stakes, and a planned bet does not count", () => {
  assert.equal(totals(data.bets).staked, 13.5); assert.equal(totals(data.bets).profit, -13.5);
  const pend = wk17.map(b => ({ ...b, legs: b.legs.map(l => ({ ...l, result: null })) }));
  const planned = pend.map(b => ({ ...b, planned: b.tier === "sunday" })), t = totals(planned);
  assert.equal(t.placed, 2); assert.equal(t.staked, 12.5);
});
