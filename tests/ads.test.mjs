import test from "node:test";
import assert from "node:assert/strict";
import { slotState, resolvePage, shouldLoadAdsense, readConsent, hasCreative, RAIL_MIN_WIDTH, MAX_FEED, adsenseSrc } from "../js/ads-core.js";
import { readFileSync } from "node:fs";

const IDS = ["rail-left", "rail-right", "feed-1", "feed-2", "bottom"];
const img = { kind: "display", img: "https://x.test/a.png", href: "https://x.test/", alt: "a" };
const cfg = (slots = {}, extra = {}) => ({ enabled: true, adsenseClient: "ca-pub-1234567890", slots, ...extra });
const W = 1920;

test("shipped config is disabled and renders nothing anywhere", () => {
  const shipped = JSON.parse(readFileSync(new URL("../data/ads.json", import.meta.url)));
  assert.equal(shipped.enabled, false);
  for (const page of ["calls", "record", "coach"]) {
    const r = resolvePage({ ids: IDS, cfg: shipped, page, width: W, consent: "accepted" });
    assert.ok(Object.values(r).every(s => !s.show));
  }
});

test("enabled config with empty creatives still renders nothing", () => {
  const empty = Object.fromEntries(IDS.map(i => [i, { kind: "display", adsenseSlot: "", html: "", href: "", img: "", alt: "" }]));
  const r = resolvePage({ ids: IDS, cfg: cfg(empty), page: "calls", width: W, consent: "accepted" });
  assert.ok(Object.values(r).every(s => !s.show && s.reason === "no-creative"));
});

test("betting never shows on coach, shows elsewhere", () => {
  const c = cfg({ "feed-1": { ...img, kind: "betting" } });
  assert.equal(slotState({ id: "feed-1", cfg: c, page: "coach", width: W }).reason, "betting-on-coach");
  assert.equal(slotState({ id: "feed-1", cfg: c, page: "calls", width: W, consent: "accepted" }).show, true);
  assert.equal(slotState({ id: "feed-1", cfg: c, page: "record", width: W, consent: "accepted" }).kind, "betting");
});

test("betting never shows on coach even in preview", () => {
  for (const id of IDS) assert.equal(slotState({ id, cfg: null, page: "coach", width: W, preview: true }).kind === "betting", false);
  assert.equal(slotState({ id: "bottom", cfg: null, page: "calls", width: W, preview: true }).kind, "betting");
});

test("rails need a wide viewport", () => {
  const c = cfg({ "rail-left": img });
  assert.equal(slotState({ id: "rail-left", cfg: c, page: "calls", width: RAIL_MIN_WIDTH - 1 }).reason, "too-narrow");
  assert.equal(slotState({ id: "rail-left", cfg: c, page: "calls", width: RAIL_MIN_WIDTH }).show, true);
  assert.equal(slotState({ id: "rail-left", cfg: null, page: "calls", width: 390, preview: true }).show, false);
});

test("in-feed capped at 2 per page", () => {
  const c = cfg({ "feed-1": img, "feed-2": img });
  assert.equal(MAX_FEED, 2);
  const r = resolvePage({ ids: ["feed-1", "feed-2", "feed-3", "feed-4"], cfg: c, page: "calls", width: W });
  assert.equal(r["feed-1"].show && r["feed-2"].show, true);
  assert.equal(r["feed-3"].reason, "unknown-slot");
});

test("adsense needs client, valid format and consent", () => {
  const s = { kind: "display", adsenseSlot: "123" };
  assert.equal(slotState({ id: "bottom", cfg: cfg({ bottom: s }), page: "calls", width: W, consent: null }).reason, "no-consent");
  assert.equal(slotState({ id: "bottom", cfg: cfg({ bottom: s }), page: "calls", width: W, consent: "declined" }).reason, "no-consent");
  assert.equal(slotState({ id: "bottom", cfg: cfg({ bottom: s }, { adsenseClient: "" }), page: "calls", width: W, consent: "accepted" }).reason, "no-adsense-client");
  assert.equal(slotState({ id: "bottom", cfg: cfg({ bottom: { ...s, kind: "betting" } }), page: "calls", width: W, consent: "accepted" }).reason, "betting-via-adsense");
  const st = slotState({ id: "bottom", cfg: cfg({ bottom: s }), page: "calls", width: W, consent: "accepted" });
  assert.equal(st.show && st.adsense, true);
});

test("adsense script loads only when enabled, client set, consent and an adsense slot is visible", () => {
  const s = { bottom: { kind: "display", adsenseSlot: "123" } };
  const states = c => resolvePage({ ids: IDS, cfg: c, page: "calls", width: W, consent: "accepted" });
  assert.equal(shouldLoadAdsense(cfg(s), "accepted", states(cfg(s))), true);
  assert.equal(shouldLoadAdsense(cfg(s), "declined", states(cfg(s))), false);
  assert.equal(shouldLoadAdsense(cfg(s, { enabled: false }), "accepted", states(cfg(s, { enabled: false }))), false);
  assert.equal(shouldLoadAdsense(cfg({ bottom: img }), "accepted", states(cfg({ bottom: img }))), false);
  assert.match(adsenseSrc("ca-pub-1"), /^https:\/\/pagead2\.googlesyndication\.com\//);
});

test("image creatives must be https with a link; bad kind hidden", () => {
  assert.equal(hasCreative({ img: "http://x/a.png", href: "https://x" }), false);
  assert.equal(hasCreative({ img: "https://x/a.png" }), false);
  assert.equal(slotState({ id: "bottom", cfg: cfg({ bottom: { ...img, kind: "popup" } }), page: "calls", width: W }).reason, "bad-kind");
});

test("consent reader mirrors the cookie banner", () => {
  const mk = (v, d) => ({ getItem: k => (k === "si187_cookie_consent" ? v : d) });
  const now = Date.now();
  assert.equal(readConsent(mk("accepted", String(now - 1000)), now), "accepted");
  assert.equal(readConsent(mk("accepted", String(now - 400 * 86400000)), now), null);
  assert.equal(readConsent(mk(null, null), now), null);
});

test("betting needs accepted consent for any creative type", () => {
  const c = cfg({ "feed-1": { ...img, kind: "betting" } });
  const st = consent => slotState({ id: "feed-1", cfg: c, page: "calls", width: W, consent });
  assert.equal(st("declined").show, false);
  assert.equal(st("declined").reason, "no-consent");
  assert.equal(st(null).show, false);
  assert.equal(st(null).reason, "no-consent");
  assert.equal(st("accepted").show, true);
  assert.equal(st("accepted").kind, "betting");
});

test("display direct creative needs no consent", () => {
  const c = cfg({ "feed-1": img });
  assert.equal(slotState({ id: "feed-1", cfg: c, page: "calls", width: W, consent: null }).show, true);
  assert.equal(slotState({ id: "feed-1", cfg: c, page: "calls", width: W, consent: "declined" }).show, true);
});
