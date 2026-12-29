/** LynkDev's desk beside the leader's: named and narrowed keys, requests found and grouped, one notice sent again (ts/src/devlive.ts, devdesk.ts). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { dkCareful, dkScopes } from "../src/devdesk.js";
import { LiveDev } from "../src/devlive.js";

const T = 1_800_000_000, H = 3600, URL1 = "https://shop.example.com/lynkomni";
function world() {
  const at = { t: T }, X = new LiveDev(() => at.t), r = X.create("ana", "Till", ["pos:sales.read", "stock:stock.read", "invoicing:invoices.read", "invoicing:invoices.write", "crm:contacts.read"]); assert.ok(r.ok); if (!r.ok) throw new Error(); const a = r.app; X.setRole(a.id, "ana", "ben", "developer");
  const key = (o: Parameters<LiveDev["newKey"]>[4], env: "test" | "live" = "live") => { const k = X.newKey(a.id, "ana", env, true, o); assert.ok(k.ok); return k.ok ? k : { key: "", id: "" }; }; for (const s of a.scopes) X.allow("shop", a.id, s, true); return { at, X, a, key };
}
test("a key has a name and a note, ends on its day, and can be changed without a new one", () => {
  const { X, a, key } = world(), k = key({ name: "  Nightly report  ", note: "Server 2", days: 30, scopes: ["pos:sales.read"], networks: ["203.0.113.0/24"] }), it = a.keys[0]!;
  assert.deepEqual([it.name, it.note, it.ends, it.scopes], ["Nightly report", "Server 2", T + 30 * 86400, ["pos:sales.read"]]);
  const say = (o: Parameters<LiveDev["editKey"]>[4], proved = false, who = "ana") => { const r = X.editKey(a.id, who, k.id, proved, o); return r.ok ? "ok" : r.why; };
  assert.equal(say({ name: "Report" }), "ok"); assert.equal(it.name, "Report"); assert.equal(say({ scopes: ["pos:sales.read", "stock:stock.read"] }), "prove", "more for a live key asks again who it is"); assert.equal(say({ scopes: ["pos:sales.read", "stock:stock.read"] }, true), "ok");
  assert.equal(say({ scopes: ["pos:sales.read"] }), "ok", "less never asks"); assert.equal(say({ networks: [] }), "prove", "from everywhere is more"); assert.equal(say({ networks: ["nowhere"] }), "network"); assert.equal(say({ scopes: ["hr:staff.read"] }, true), "scopes"); assert.equal(say({ name: "x" }, true, "ben"), "rights", "a developer does not change a live key");
  assert.equal(X.call(k.key, "stock:stock.read", "shop", "GET", null, "", "203.0.113.9").status, 403);
});
test("a replaced key works on for the time chosen, and keeps its name and permissions", () => {
  const { at, X, a, key } = world(), k = key({ name: "Till 1", scopes: ["pos:sales.read"] }), bad = X.rollKey(a.id, "ana", k.id, true, 5); assert.equal(bad.ok ? "" : bad.why, "time"); const n = X.rollKey(a.id, "ana", k.id, true, 168); assert.ok(n.ok);
  assert.deepEqual([a.keys[1]!.name, a.keys[1]!.scopes, a.keys[0]!.ends], ["Till 1", ["pos:sales.read"], T + 7 * 86400]); at.t = T + 7 * 86400 - 1; assert.equal(X.call(k.key, "pos:sales.read", "shop").status, 200); at.t++; assert.equal(X.call(k.key, "pos:sales.read", "shop").status, 401);
  const now = key({}); X.rollKey(a.id, "ana", now.id, true, 0); assert.equal(X.call(now.key, "pos:sales.read", "shop").status, 401, "at once is at once");
});
test("what a key never used is named only once it has worked", () => {
  const { X, a, key } = world(), k = key({ scopes: ["pos:sales.read", "stock:stock.read"] }); assert.deepEqual(X.neverUsed(a.id, k.id), []); X.call(k.key, "pos:sales.read", "shop"); assert.deepEqual(X.neverUsed(a.id, k.id), ["stock:stock.read"]); X.call(k.key, "stock:stock.read", "none");
  assert.deepEqual(X.neverUsed(a.id, k.id), ["stock:stock.read"], "a refused request is not a use");
});
test("requests are found by every part, grouped by reason, and one shows all of itself but never a card number", () => {
  const { at, X, a, key } = world(), one = key({ scopes: ["pos:sales.read"] }), two = key({ scopes: ["stock:stock.read", "invoicing:invoices.write"] }); X.call(one.key, "pos:sales.read", "shop"); X.call(one.key, "stock:stock.read", "shop"); at.t += 2 * H; X.call(one.key, "stock:stock.read", "shop"); X.call(two.key, "stock:stock.read", "other", "GET", null, "", "198.51.100.7");
  const n = (q: Parameters<LiveDev["seek"]>[1]) => X.seek(a.id, q).length; assert.deepEqual([n({}), n({ bad: true }), n({ hours: 1 }), n({ key: two.id }), n({ code: "scope_missing" }), n({ business: "other" }), n({ scope: "pos:sales.read" }), n({ method: "POST" })], [4, 3, 2, 1, 2, 1, 1, 0]);
  assert.deepEqual(X.groups(a.id, 24).map((g) => [g.code, g.times, g.last, g.keys.length]), [["scope_missing", 2, T + 2 * H, 1], ["no_consent", 1, T + 2 * H, 1]]);
  const r = X.seek(a.id, { business: "other" })[0]!; assert.equal(r.address, "198.51.100.7"); assert.equal((r.got as { error: { code: string } }).error.code, "no_consent"); assert.deepEqual(X.seek(a.id, { about: r.id }).map((x) => x.id), [r.id]);
  X.call(two.key, "invoicing:invoices.write", "shop", "POST", { customer: "Ama" }, "r1"); assert.deepEqual(X.log.at(-1)!.sent, ["customer"], "of a real business only the names of the fields are kept");
  const t = key({}, "test"); X.call(t.key, "invoicing:invoices.write", "shop", "POST", { customer: "4111 1111 1111 1111" }, "r2"); assert.ok(!JSON.stringify(X.log).includes("1111 1111")); assert.equal(X.seek(a.id, {}).length, 6);
  // four parts of an hour each, ending now: two hours ago is in the second part, now in the last
  assert.deepEqual(X.graph(a.id, 4, 4).map((g) => [g.good, g.bad]), [[0, 0], [1, 1], [0, 0], [1, 2]].map((x, i) => (i === 3 ? [X.seek(a.id, { hours: 1 }).filter((y) => y.status < 400).length, X.seek(a.id, { hours: 1, bad: true }).length] : x)));
});
test("every try of a notice is kept, one can be sent again, and an address can change what it hears", () => {
  const { at, X, a } = world(), h = X.addHook(a.id, "ana", "live", URL1, ["SaleRecorded"], false, "Our server"); assert.ok(h.ok); if (!h.ok) return; X.server = 500; X.happened("shop", "SaleRecorded", "s1", "e1"); X.deliver(); const s = h.hook.sends[0]!; assert.equal(h.hook.note, "Our server"); assert.deepEqual(s.log, [{ at: T, said: "500" }]);
  X.server = 200; at.t += 13 * H; X.deliver(); assert.deepEqual([s.state, s.log.length], ["confirmed", 2]); assert.ok(X.resendOne(a.id, "ana", h.hook.id, s.id).ok, "also one that arrived"); X.deliver(); assert.equal(s.log.length, 3); assert.equal(s.n, 1, "the same number, so the app knows it");
  X.allow("shop", a.id, "pos:sales.read", false); const no = X.resendOne(a.id, "ana", h.hook.id, s.id); assert.equal(no.ok ? "" : no.why, "rights"); assert.ok(X.noteHook(a.id, "ana", h.hook.id, "New").ok); assert.equal(X.setEvents(a.id, "ana", h.hook.id, []).ok, false); assert.ok(X.removeHook(a.id, "ana", h.hook.id).ok); assert.equal(a.hooks.length, 0);
});
test("the ready choices give what they say, and a careful permission is named; a file of an earlier version still opens", () => {
  const { X, a, key } = world(); assert.deepEqual(dkScopes(a, "read", []).some((s) => s.endsWith(".write")), false); assert.equal(dkScopes(a, "all", []).length, a.scopes.length); assert.deepEqual(dkScopes(a, "own", ["pos:sales.read", "hr:staff.read"]), ["pos:sales.read"]); assert.deepEqual(dkCareful(a.scopes), ["crm:contacts.read"]);
  key({}); X.addHook(a.id, "ana", "test", URL1, ["SaleRecorded"]); const old = JSON.parse(X.keep()) as { apps: { keys: Record<string, unknown>[]; hooks: Record<string, unknown>[] }[] }; for (const p of old.apps) { for (const k of p.keys) { delete k["name"]; delete k["note"]; } for (const h of p.hooks) delete h["note"]; }
  const Y = LiveDev.from(JSON.stringify(old), () => T); assert.equal(Y.apps[0]!.keys[0]!.name, ""); assert.equal(Y.apps[0]!.hooks[0]!.note, "");
});
