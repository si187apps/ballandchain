import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { percents, isClosed, readStored, writeStored, viewState, loadResults, castVote, votesLine, storageKey } from "../js/vote-core.js";

const vote = { poll: "gw17-freehit", api: "https://votes.example", closesAt: "2026-12-26T11:00:00Z" };
const mem = (init = {}) => { const m = { ...init }; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, m }; };
const reply = (status, body) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => body });

test("percent maths", () => {
  assert.deepEqual(percents({ coach: 0, simon: 0 }), { coach: 0, simon: 0 });
  assert.deepEqual(percents({ coach: 7, simon: 5 }), { coach: 58, simon: 42 });
  assert.deepEqual(percents({ coach: 1, simon: 2 }), { coach: 33, simon: 67 });
  assert.deepEqual(percents({ coach: 5, simon: 0 }), { coach: 100, simon: 0 });
  assert.deepEqual(percents(null), { coach: 0, simon: 0 });
  for (const [a, b] of [[1, 1], [3, 7], [13, 14], [99, 1]]) { const p = percents({ coach: a, simon: b }); assert.equal(p.coach + p.simon, 100); }
});

test("deadline and wording", () => {
  assert.equal(isClosed(vote, new Date("2026-12-26T10:59:59Z")), false);
  assert.equal(isClosed(vote, new Date("2026-12-26T11:00:00Z")), true);
  assert.equal(isClosed({}, new Date()), false);
  assert.equal(votesLine(1), "1 vote so far");
  assert.equal(votesLine(12), "12 votes so far");
  assert.equal(votesLine(0), "0 votes so far");
});

test("localStorage restore", () => {
  const s = mem();
  assert.equal(readStored(s, vote.poll), null);
  assert.equal(writeStored(s, vote.poll, "simon"), true);
  assert.equal(s.m[storageKey(vote.poll)], "simon");
  assert.equal(readStored(s, vote.poll), "simon");
  assert.equal(readStored(mem({ bc_vote_gw17: "x" }), "gw17"), null);
  assert.equal(readStored({ getItem() { throw new Error("blocked"); } }, vote.poll), null);
  assert.equal(writeStored({ setItem() { throw new Error("blocked"); } }, vote.poll, "coach"), false);
});

test("state machine", () => {
  assert.equal(viewState({ stored: null, closed: false, unavailable: false }), "idle");
  assert.equal(viewState({ stored: "coach", closed: false, unavailable: false }), "voted");
  assert.equal(viewState({ stored: "coach", closed: true, unavailable: false }), "closed");
  assert.equal(viewState({ stored: null, closed: false, unavailable: true }), "unavailable");
  assert.equal(viewState({ stored: "coach", closed: true, unavailable: true }), "unavailable");
});

test("loadResults ok, bad status, bad body, network error, timeout", async () => {
  let seen;
  const r = await loadResults(async (u, i) => { seen = [u, i.method]; return reply(200, { counts: { coach: 7, simon: 5 }, total: 12 })(); }, vote);
  assert.deepEqual(r, { kind: "ok", counts: { coach: 7, simon: 5 }, total: 12 });
  assert.deepEqual(seen, ["https://votes.example/results?poll=gw17-freehit", "GET"]);
  assert.equal((await loadResults(reply(500, {}), vote)).kind, "unavailable");
  assert.equal((await loadResults(reply(200, { nope: 1 }), vote)).kind, "unavailable");
  assert.equal((await loadResults(async () => { throw new Error("offline"); }, vote)).kind, "unavailable");
  const t0 = Date.now();
  assert.equal((await loadResults(() => new Promise(() => {}), vote, 30)).kind, "unavailable");
  assert.ok(Date.now() - t0 < 1000);
});

test("castVote: 200, 409, 403, 400, network", async () => {
  let sent;
  const ok = await castVote(async (u, i) => { sent = [u, i.method, JSON.parse(i.body)]; return reply(200, { counts: { coach: 7, simon: 6 }, total: 13 })(); }, vote, "simon");
  assert.deepEqual(ok, { kind: "voted", counts: { coach: 7, simon: 6 }, total: 13 });
  assert.deepEqual(sent, ["https://votes.example/vote", "POST", { poll: "gw17-freehit", choice: "simon" }]);
  const dup = await castVote(reply(409, { error: "already_voted", counts: { coach: 7, simon: 5 } }), vote, "coach");
  assert.equal(dup.kind, "already"); assert.equal(dup.total, 12);
  const closed = await castVote(reply(403, { error: "closed", counts: { coach: 9, simon: 9 } }), vote, "coach");
  assert.equal(closed.kind, "closed"); assert.equal(closed.total, 18);
  assert.equal((await castVote(reply(400, { error: "bad" }), vote, "coach")).kind, "unavailable");
  assert.equal((await castVote(async () => { throw new Error("x"); }, vote, "coach")).kind, "unavailable");
  let called = false;
  assert.equal((await castVote(async () => { called = true; }, vote, "nobody")).kind, "unavailable");
  assert.equal(called, false);
});

test("wiring: data, page, privacy, service worker", () => {
  const d = JSON.parse(readFileSync(new URL("../data/freehit.json", import.meta.url), "utf8"));
  assert.deepEqual(d.vote, { poll: "gw17-freehit", api: "https://votes.si187apps.com", closesAt: "2026-12-26T11:00:00Z" });
  const js = readFileSync(new URL("../js/freehit.js", import.meta.url), "utf8");
  assert.match(js, /vote-core\.js\?v=22/);
  const p = readFileSync(new URL("../privacy/index.html", import.meta.url), "utf8");
  assert.match(p, /FREE HIT VOTE/); assert.match(p, /21 December 2026/); assert.doesNotMatch(p, /20 December 2026/);
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(sw, /votes\.si187apps\.com/);
  assert.match(sw, /url\.origin !== self\.location\.origin/);
});
