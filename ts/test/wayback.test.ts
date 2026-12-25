import test from "node:test";
import assert from "node:assert/strict";
import { ScreenTrail } from "../src/history.js";
import { HISTORY_RULES } from "../src/history.generated.js";
import { wayArrive, wayBackHtml, wayBackTo, wayRecent } from "../src/wayback.js";

const NAMES: Record<string, string> = { "/": "Home", "/orders": "Orders & bookings", "/orders/a": "Order A", "/wallet": "Wallet" };
const tick = () => new Promise((r) => setTimeout(r, 0));
const look = { t: (k: string) => k, name: (a: string) => NAMES[a] ?? "" };
const make = (at = "/") => { const S = { at }; const T = new ScreenTrail<{ at: string }>(HISTORY_RULES, { address: () => S.at, snapshot: () => ({ ...S }), restore: (c) => { Object.assign(S, c); }, flowOf: (a) => (a.startsWith("/pay") ? "payment" : null) }, { device: "phone" }); return { S, T, go: (a: string) => { S.at = a; const to = wayBackTo(T); T.seen(); assert.equal(wayBackTo(T), to, a); return to; } }; };

test("the arrow names the place Back really goes to, asked before or after the draw", async () => {
  const { S, T, go } = make(); assert.equal(wayBackTo(T), null); assert.equal(wayBackHtml(look, null), "");
  assert.equal(go("/orders"), "/"); assert.equal(go("/orders/a"), "/orders"); assert.match(wayBackHtml(look, wayBackTo(T)), /aria-label="key_back: Orders &amp; bookings"/);
  T.back(); await tick(); assert.equal(S.at, "/orders"); assert.equal(wayBackTo(T), "/");
  go("/pay"); go("/pay/way"); assert.equal(go("/wallet"), "/orders"); T.back(); await tick(); assert.equal(S.at, "/orders");   // a finished payment is never behind
  assert.equal(wayBackHtml(look, "/unknown"), "");
});
test("a page opened from a link has its whole path behind it", async () => {
  const { S, T } = make("/orders/a"); wayArrive(T, [{ address: "/", copy: { at: "/" } }, { address: "/orders", copy: { at: "/orders" } }]);
  assert.equal(wayBackTo(T), "/orders"); T.back(); await tick(); assert.equal(S.at, "/orders"); T.back(); await tick(); assert.equal(S.at, "/"); T.back(); await tick(); assert.equal(S.at, "/"); T.forward(); await tick(); T.forward(); await tick(); assert.equal(S.at, "/orders/a");
});
test("Recent: newest first, never this place, nothing without a name, gone at sign-out", () => {
  const { T, go } = make(); go("/orders"); go("/hidden"); go("/wallet"); go("/pay");
  assert.deepEqual(wayRecent(look, T.nav.trail.recent(), "/wallet").map((r) => r.name), ["Orders & bookings", "Home"]);
  T.clear("sign_out"); assert.deepEqual(wayRecent(look, T.nav.trail.recent(), "/pay"), []);
});
test("an address typed in a chat becomes a link only where the page may draw one, without the sentence's own marks", async () => {
  const { chatWords } = await import("../src/chatlinks.js"), out = (href: string): string => `[${href}]`;
  assert.match(chatWords("See https://a.example/x."), /^See <a href="https:\/\/a\.example\/x" target="_blank".*data-outlink>.*<\/a>\.$/);
  assert.equal(chatWords("See (https://a.example/x?b=1&c=2), <b> or https://b.example/y_(z)!", "", out), "See ([https://a.example/x?b=1&c=2]), &lt;b&gt; or [https://b.example/y_(z)]!");
  assert.equal(chatWords("javascript:alert(1) www.a.example", "", out), "javascript:alert(1) www.a.example");
});
