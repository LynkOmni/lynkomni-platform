import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { devClean, devCost, devCrossed, devEndpointProblem, devNextTry, devScopes, devSign, devVerify, devWrites } from "../src/devrules.js";
import { LiveDev, devInside, devNetwork } from "../src/devlive.js";
const V = JSON.parse(readFileSync(`${new URL("../../..", import.meta.url).pathname}/contract/vectors/developers.v1.json`, "utf8"));
const T = 1_800_000_000, SALES = "pos:sales.read", INVW = "invoicing:invoices.write", URL1 = "https://hooks.example.com/lynk";
test("the page's rules agree with the reference (contract/vectors/developers.v1.json)", () => {
  for (const c of V.endpoints) assert.equal(devEndpointProblem(c.url), c.expect, c.url);
  for (const c of V.scopes) assert.deepEqual(devScopes(c.scopes), c.expect);
  for (const [s, w] of Object.entries(V.writes)) assert.equal(devWrites(s), w, s);
  const g = V.signature; assert.equal(devSign(g.secrets, g.at, g.body), g.expect); for (const c of g.verify) assert.equal(devVerify(c.secret, c.header, g.body, c.now), c.expect);
  assert.deepEqual(V.next_try.map((_: unknown, n: number) => devNextTry(T, n)), V.next_try);
  for (const c of V.clean) assert.deepEqual(devClean(c.value), c.expect);
  for (const c of V.cost) assert.equal(devCost(...(c.args as [number, number, number, number])), c.expect);
  for (const c of V.crossed) assert.deepEqual(devCrossed(...(c.args as [number, number, number | null])), c.expect);
});
function shop() { const c = { t: T }; let i = 0; const d = new LiveDev(() => c.t, (n) => String(++i).padStart(n, "0")); const r = d.create("ana", "Till Reports", [SALES, INVW]); if (!r.ok) throw new Error(r.why); return { c, d, a: r.app }; }
const code = (x: { body: unknown }) => (x.body as { error?: { code: string } }).error?.code;
function live(d: LiveDev, id: string, o = {}): { key: string; id: string } { const k = d.newKey(id, "ana", "live", true, o); if (!k.ok) throw new Error(k.why); return k; }
test("a live key needs the person, the plan and the business; a stopped or ended key never works", () => {
  const { c, d, a } = shop(); assert.deepEqual(d.newKey(a.id, "ana", "live", false), { ok: false, why: "prove" }); d.plan = "free"; assert.deepEqual(d.newKey(a.id, "ana", "live", true), { ok: false, why: "plan" }); d.plan = "starter";
  const k = live(d, a.id, { networks: ["203.0.113.0/24"] }); assert.equal(code(d.call(k.key, SALES, "shop")), "wrong_network"); const go = () => d.call(k.key, SALES, "shop", "GET", null, "", "203.0.113.7");
  assert.equal(code(go()), "no_consent"); d.allow("shop", a.id, SALES, true); assert.equal(go().status, 200); d.allow("shop", a.id, SALES, false); assert.equal(code(go()), "no_consent"); d.allow("shop", a.id, SALES, true);
  const n = d.rollKey(a.id, "ana", k.id, true); assert.ok(n.ok); c.t = T + 86399; assert.equal(go().status, 200); c.t = T + 86400; assert.equal(code(go()), "key_ended");
  d.stopKey(a.id, "ana", n.ok ? n.id : ""); assert.equal(code(d.call(n.ok ? n.key : "", SALES, "shop", "GET", null, "", "203.0.113.7")), "key_stopped"); assert.ok(!JSON.stringify([d.apps, d.log]).includes(k.key));
});
test("a repeated request is done and counted once; the allowance and the limit hold", () => {
  const { d, a } = shop(); d.allow("shop", a.id, INVW, true); const k = live(d, a.id).key, go = (total: number, r: string) => d.call(k, INVW, "shop", "POST", { total }, r);
  assert.equal(code(go(1, "")), "repeat_key_needed"); const x = go(1, "one"), y = go(1, "one"); assert.deepEqual([x.body, x.again, y.again], [y.body, false, true]); assert.equal(code(go(2, "one")), "repeat_key_changed"); assert.deepEqual([...d.days], [["2027-01-15", 1]]);
  d.days.set("2027-01-15", 50000); assert.equal(code(go(3, "three")), "day_used_up"); d.setCap(100); assert.equal(go(3, "three").status, 200);
  d.days.set("2027-01-15", 52009); assert.equal(d.extra("2027-01"), 100); assert.equal(code(go(4, "four")), "cap_reached");     // 2,009 x 0.05 = 100.45 cents; one more is 100.5, 101
  assert.deepEqual(d.health(a.id).why[0]!.times, 1); assert.deepEqual(d.setCap(1.5), { ok: false, why: "cents" });
});
test("the team: nobody changes their own role, and a viewer only looks", () => {
  const { d, a } = shop(); assert.deepEqual(d.setRole(a.id, "ana", "ana", "viewer"), { ok: false, why: "own_role" }); assert.deepEqual(d.setRole(a.id, "ana", "K", "viewer"), { ok: false, why: "person" });
  assert.ok(d.setRole(a.id, "ana", "kofi", "developer").ok && d.setRole(a.id, "ana", "lin.w", "viewer").ok);
  assert.deepEqual([d.newKey(a.id, "kofi", "test", false).ok, d.newKey(a.id, "kofi", "live", true).ok, d.newKey(a.id, "lin.w", "test", false).ok, d.setRole(a.id, "kofi", "lin.w", null).ok], [true, false, false, false]);
});
test("notices: thin, signed, tried for three days, kept while an endpoint is stopped, dropped when permission ends", () => {
  const { c, d, a } = shop(); assert.deepEqual(d.addHook(a.id, "ana", "live", "https://10.0.0.1/x", ["SaleRecorded"]), { ok: false, why: "url_private" }); assert.deepEqual(d.addHook(a.id, "ana", "live", URL1, ["StockReceived"]), { ok: false, why: "events" });
  const h = d.addHook(a.id, "ana", "live", URL1, ["SaleRecorded"]); if (!h.ok) throw new Error(h.why);
  assert.equal(d.happened("shop", "SaleRecorded", "s0", "e0"), 0); d.allow("shop", a.id, SALES, true); assert.equal(d.happened("shop", "SaleRecorded", "s1", "e1"), 1); assert.equal(d.happened("shop", "SaleRecorded", "s1", "e1"), 0);
  d.deliver(); const s = h.hook.sends[0]!; assert.equal(s.state, "confirmed"); assert.ok(devVerify(h.secret, s.signed, s.body, T)); assert.deepEqual(JSON.parse(s.body).record, { field: "sale_id", id: "s1" });
  d.server = 503; d.happened("shop", "SaleRecorded", "s2", "e2"); for (let x = 0; x < 260_000; x += 600) { c.t = T + x; d.deliver(); } assert.equal(h.hook.on, "stopped"); d.happened("shop", "SaleRecorded", "s3", "e3");
  assert.deepEqual(h.hook.sends.map((x) => x.state), ["confirmed", "failed", "failed"]); assert.deepEqual(d.resend(a.id, "ana", h.hook.id), { ok: false, why: "off" }); d.switchHook(a.id, "ana", h.hook.id, true); d.server = 200; assert.deepEqual(d.resend(a.id, "ana", h.hook.id), { ok: true, n: 2 });
  d.deliver(); assert.ok(h.hook.sends.every((x) => x.state === "confirmed")); d.happened("shop", "SaleRecorded", "s4", "e4"); d.allow("shop", a.id, SALES, false); assert.equal(h.hook.sends[3]!.state, "failed");
});
test("networks", () => { assert.deepEqual([devInside("203.0.113.0/24", "203.0.113.255"), devInside("203.0.113.0/24", "203.0.114.0"), devInside("8.8.8.8", "8.8.8.8"), devNetwork("300.1.1.1"), devNetwork("1.1.1.1/33"), devNetwork("x")], [true, false, true, null, null, null]); });
