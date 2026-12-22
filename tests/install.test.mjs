import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { installMode, showSaveStrip, DISMISS_DAYS } from "../js/install-core.js";

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15";

test("installMode: iPhone and iPad get the sheet, Android the 1 tap button, desktop nothing", () => {
  assert.equal(installMode(iphone, "iPhone", 5), "ios");
  assert.equal(installMode(mac, "MacIntel", 5), "ios");
  assert.equal(installMode(android, "Linux armv8l", 5), "android");
  assert.equal(installMode(mac, "MacIntel", 0), "none");
  assert.equal(installMode("", "", 0), "none");
});

test("installMode: hidden once the page runs as an installed app", () => {
  assert.equal(installMode(iphone, "iPhone", 5, true), "none");
  assert.equal(installMode(android, "Linux", 5, true), "none");
});

const man = JSON.parse(readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
test("manifest: name, scope, standalone, dark colours, icons that exist", () => {
  assert.equal(man.name, "Ball and Chain"); assert.equal(man.short_name, "Ball and Chain");
  assert.equal(man.start_url, "/"); assert.equal(man.scope, "/");
  assert.equal(man.display, "standalone");
  assert.equal(man.background_color, "#07090F"); assert.equal(man.theme_color, "#07090F");
  assert.ok(man.icons.some(i => i.sizes === "192x192"));
  assert.ok(man.icons.some(i => i.sizes === "512x512" && i.purpose === "any"));
  assert.ok(man.icons.some(i => i.sizes === "512x512" && i.purpose === "maskable"));
  for (const i of man.icons) assert.ok(readFileSync(new URL(".." + i.src.replace("/ballandchain", ""), import.meta.url)).length > 1000);
});

test("every page links the manifest, touch icon and theme colour, and all asset versions agree", () => {
  for (const f of ["../index.html", "../record/index.html", "../coach/index.html"]) {
    const h = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.match(h, /rel="manifest" href="\/manifest.webmanifest"/, f);
    assert.match(h, /rel="apple-touch-icon"/, f);
    assert.match(h, /name="theme-color"/, f);
    assert.match(h, /apple-mobile-web-app-capable/, f);
    assert.doesNotMatch(h, /v=11/, f);
  }
  for (const f of ["app.js", "coach.js", "coach-core.js", "live-core.js", "install.js", "ads.js", "freehit.js", "freehit-core.js", "card.js", "card-core.js", "card-draw.js"]) {
    assert.doesNotMatch(readFileSync(new URL("../js/" + f, import.meta.url), "utf8"), /\?v=(?!27)\d+/, f);
  }
  for (const f of ["../index.html", "../record/index.html", "../coach/index.html", "../privacy/index.html", "../card.html"]) {
    const h = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.doesNotMatch(h, /"\/js\/[\w-]+\.js\?v=(?!27)\d+/, f);
    assert.doesNotMatch(h, /site\.css\?v=(?!30)\d+/, f);
  }
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(sw, /const CACHE = 'bc-v32'/);
  assert.match(sw, /\/css\/site\.css\?v=30/);
});

test("service worker never touches other origins and is network first for pages and json", () => {
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(sw, /url\.origin !== self\.location\.origin/);
  assert.match(sw, /startsWith\('\/'\)/);
  assert.doesNotMatch(sw, /live\.si187apps|coach\.si187apps/);
  assert.match(sw, /networkFirst/);
});

test("showSaveStrip: phones and tablets only, not installed, hidden 30 days after dismiss", () => {
  const now = Date.UTC(2026, 11, 20), day = 86400000;
  assert.equal(showSaveStrip({ mode: "ios", now }), true);
  assert.equal(showSaveStrip({ mode: "android", now }), true);
  assert.equal(showSaveStrip({ mode: "none", now }), false);                       // desktop
  assert.equal(showSaveStrip({ mode: "ios", standalone: true, now }), false);       // installed
  assert.equal(showSaveStrip({ mode: "ios", dismissedAt: String(now - 29 * day), now }), false);
  assert.equal(showSaveStrip({ mode: "ios", dismissedAt: String(now - 31 * day), now }), true);
  assert.equal(showSaveStrip({ mode: "ios", dismissedAt: "junk", now }), true);
  assert.equal(DISMISS_DAYS, 30);
});

test("share links and text use ballandchain.si187apps.com, never the old domain", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  const idx = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(app, /SITE = 'https:\/\/ballandchain\.si187apps\.com'/);
  assert.match(app, /linkFor = legs => `\$\{SITE\}\/\?c=/);
  assert.match(idx, /https:\/\/ballandchain\.si187apps\.com\/\?c=/);
  for (const t of [app, idx]) assert.doesNotMatch(t, /(?<![\w.])si187apps\.com\/\?c=/);
  assert.match(idx, /wa\.me\/\?text=|id="sn-wa"/);
});
