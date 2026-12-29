/** A pass made from a key, the request log at the developer's own server, and who changed what (ts/src/devwatch.ts); figures worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEVELOPERS } from "../src/developers.generated.js";
import { LiveDev } from "../src/devlive.js";
import { DevMore } from "../src/devmore.js";
import { devSign } from "../src/devrules.js";
import { DevSafe } from "../src/devsafe.js";

const T = 1_800_000_000, D = 86400, S = "pos:sales.read", W = "invoicing:invoices.write", LOG = "https://log.example.com/in";
function world() { const at = { t: T }, X = new LiveDev(() => at.t), r = X.create("ana", "Till", [S, W]); if (!r.ok) throw new Error(); X.setRole(r.app.id, "ana", "ben", "developer"); X.allow("shop", r.app.id, S, true); X.plan = "starter"; const k = X.newKey(r.app.id, "ana", "live", true, { name: "Server" }); if (!k.ok) throw new Error(k.why); return { at, X, a: r.app, k, Q: X.watcher }; }
const why = (r: { ok: boolean; why?: string }): string => (r.ok ? "ok" : r.why ?? "");

test("a pass does less than its key and ends by itself", () => {
  const { at, X, a, k, Q } = world(), give = (who: string, scopes: string[], min: number, yes = true): string => why(Q.give(a.id, who, k.id, scopes, min, yes));
  assert.deepEqual([give("ana", [S], 5, false), give("ben", [S], 5), give("ana", [], 5), give("ana", ["hr:staff.read"], 5), give("ana", [S], 7)], ["prove", "rights", "scopes", "scopes", "time"]);
  const p = Q.give(a.id, "ana", k.id, [S], 5, true); assert.ok(p.ok); assert.equal(p.ends, T + 300); const go = (s = S): [number, unknown] => { const r = X.call(p.pass, s, "shop", s === S ? "GET" : "POST", null, s === S ? "" : "r1"); return [r.status, X.log.at(-1)!.code]; };
  assert.deepEqual(go(), [200, null]); assert.equal(X.log.at(-1)!.key, k.id); assert.deepEqual(go(W), [403, "scope_missing"]); at.t = T + 299; assert.deepEqual(go(), [200, null]); at.t = T + 300; assert.deepEqual(go(), [401, "key_ended"]);
  assert.ok(!X.keep().includes(p.pass), "only its mark is kept"); const q = Q.give(a.id, "ana", k.id, [S], 60, true); assert.ok(q.ok); const Y = LiveDev.from(X.keep(), () => at.t); assert.equal(Y.call(q.pass, S, "shop").status, 200); X.stopKey(a.id, "ana", k.id); X.call(q.pass, S, "shop"); assert.equal(X.log.at(-1)!.code, "key_stopped");
});
test("the request log goes to the developer's own server once and in order", () => {
  const { at, X, a, k, Q } = world(); X.call(k.key, S, "shop"); assert.equal(why(Q.setOut(a.id, "ben", "live", "http://log.example.com")), "url_https"); assert.equal(why(Q.setOut(a.id, "eve", "live", LOG)), "rights");
  const o = Q.setOut(a.id, "ana", "live", LOG); assert.ok(o.ok); assert.equal(Q.send(200), 0, "nothing from before"); at.t++; X.call(k.key, S, "shop"); X.call(k.key, S, "cafe"); const t = X.newKey(a.id, "ana", "test", false); assert.ok(t.ok); X.call(t.key, S, "");
  assert.equal(Q.send(500), 0); const b = a.out!.now!, body = JSON.parse(b.body) as { sequence: number; requests: { status: number; reason: string | null; business: string }[] }; assert.deepEqual([body.sequence, body.requests.map((r) => [r.status, r.reason, r.business])], [1, [[200, null, "shop"], [403, "no_consent", "cafe"]]]); assert.equal(b.signed, devSign([o.secret], at.t, b.body)); assert.ok(!b.body.includes(k.key));
  X.call(k.key, S, "shop"); at.t = a.out!.next - 1; assert.equal(Q.send(200), 0); at.t++; assert.equal(Q.send(200), 3, "the same batch again, then the next"); assert.deepEqual([a.out!.seq, a.out!.sent, a.out!.tries], [2, 3, 0]);
  X.call(k.key, S, "shop"); const from = at.t; for (let i = 0; i < 60 && a.out!.on === "on"; i++) { at.t = Math.max(at.t, a.out!.next); Q.send("no_answer"); } assert.equal(a.out!.on, "stopped"); assert.ok(at.t - from <= DEVELOPERS.webhooks.give_up_hours * 3600); assert.equal(Q.send(200), 0); assert.equal(why(Q.again(a.id, "ana")), "ok"); assert.equal(Q.send(200), 1);
  assert.equal(why(Q.stopOut(a.id, "ana")), "ok"); assert.equal(a.out, null); assert.equal(why(Q.stopOut(a.id, "ana")), "gone");
});
test("who changed what, the newest first, for one year", () => {
  const { at, X, a, k, Q } = world(), V = new DevSafe(X); a.did = []; X.editKey(a.id, "ana", k.id, true, { name: "Report" }); X.editKey(a.id, "ana", k.id, true, { networks: ["203.0.113.0/24"] }); const n = X.setNet(a.id, "ana", null, "Office", ["203.0.113.0/24"]); assert.ok(n.ok); X.dropNet(a.id, "ana", n.net.id); V.block(a.id, "ana", ["198.51.100.7"]); V.unblock(a.id, "ana", "198.51.100.7");
  const e = X.eventsFor(a)[0]!, h = X.addHook(a.id, "ben", "test", "https://a.example.com/x", [e]); assert.ok(h.ok); X.switchHook(a.id, "ben", h.hook.id, false); X.removeHook(a.id, "ben", h.hook.id); X.setRole(a.id, "ana", "eve", "viewer"); X.setRole(a.id, "ana", "eve", null); X.stopKey(a.id, "ana", k.id);
  assert.deepEqual(Q.changes(a).map((x) => `${x.by} ${x.what} ${x.how} ${x.about}`), ["ana keys stopped Report", "ana team deleted @eve", "ana team changed @eve viewer", "ben hooks deleted https://a.example.com/x", "ben hooks off https://a.example.com/x", "ben hooks made https://a.example.com/x", "ana blocked deleted 198.51.100.7", "ana blocked made 198.51.100.7", "ana nets deleted Office", "ana nets made Office: 203.0.113.0/24", "ana keys changed Report"]);
  assert.deepEqual([Q.changes(a, "", "ben").length, Q.changes(a, "nets").length, Q.changes(a, "log").length], [3, 2, 0]); const M = new DevMore(X); M.offer(a.id, "ana", "ben", true); M.accept(a.id, "ben", true); assert.deepEqual(Q.changes(a).slice(0, 2).map((x) => `${x.by} ${x.what} ${x.about}`), ["ben team @ben owner", "ana app @ben"]);
  at.t = T + 365 * D; assert.equal(Q.changes(a).length, 0);
});
