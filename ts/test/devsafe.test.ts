/** LynkAPI's front door as a developer sees it (ts/src/devsafe.ts): the checks of one request, blocked addresses and unsafe live keys; figures worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEVELOPERS } from "../src/developers.generated.js";
import { LiveDev } from "../src/devlive.js";
import { DevSafe, dvSteps } from "../src/devsafe.js";

const T = 1_800_000_000, D = 86400, S = "pos:sales.read", W = "invoicing:invoices.write";
function world() { const at = { t: T }, X = new LiveDev(() => at.t), r = X.create("ana", "Till", [S, W]); if (!r.ok) throw new Error(); X.setRole(r.app.id, "ana", "ben", "developer"); X.allow("shop", r.app.id, S, true); const k = X.newKey(r.app.id, "ana", "live", true, { name: "Server" }); if (!k.ok) throw new Error(k.why); return { at, X, a: r.app, k, Q: new DevSafe(X) }; }
const why = (r: { ok: boolean; why?: string }): string => (r.ok ? "ok" : r.why ?? "");
const said = (X: LiveDev): string => dvSteps(X.log.at(-1)!).map((s) => `${s.step}:${s.state[0]}`).join(" ");

test("every check of a request in its order: passed, stopped here, not reached", () => {
  const { at, X, a, k } = world(); X.call(k.key, S, "shop"); assert.equal(said(X), "key:p network:p scope:p yes:p limit:p answer:p");
  X.call(k.key, S, "cafe"); assert.equal(said(X), "key:p network:p scope:p yes:s limit:n answer:n"); X.call(k.key, "crm:contacts.read", "shop"); assert.equal(said(X), "key:p network:p scope:s yes:n limit:n answer:n");
  const p = X.newKey(a.id, "ana", "test", false); assert.ok(p.ok); X.call(p.key, W, "", "POST", { customer: "c" }); assert.equal(said(X), "key:p network:p scope:p repeat:s limit:n answer:n"); X.call(p.key, W, "", "POST", { customer: 5 }, "r1"); assert.equal(said(X), "key:p network:p scope:p repeat:p limit:p answer:s");
  at.t++; for (let i = 0; i < 26; i++) X.call(p.key, S, ""); assert.equal(X.log.at(-1)!.code, "too_fast"); assert.equal(said(X), "key:p network:p limit:s scope:n answer:n"); X.stopKey(a.id, "ana", k.id); X.call(k.key, S, "shop"); assert.equal(said(X), "key:s network:n scope:n yes:n limit:n answer:n");
  const ours = new Set(["no_key", "bad_key"]); for (const code of Object.keys(DEVELOPERS.errors)) if (!ours.has(code)) assert.equal(dvSteps({ code: code as never, env: "live", method: "POST", again: false }).filter((s) => s.state === "stopped").length, 1, code);
});
test("a blocked address is never answered, whatever the key's own list says, until the owner takes it off", () => {
  const { X, a, k, Q } = world(); assert.equal(why(Q.block(a.id, "ben", ["203.0.113.7"])), "rights"); assert.equal(why(Q.block(a.id, "ana", ["here"])), "network"); assert.equal(why(Q.block(a.id, "ana", [])), "network"); assert.equal(why(Q.block(a.id, "ana", ["203.0.113.7", "198.51.100.0/24"])), "ok");
  assert.equal(why(X.editKey(a.id, "ana", k.id, true, { networks: ["203.0.113.0/24"] })), "ok"); const from = (x: string): number => X.call(k.key, S, "shop", "GET", null, "", x).status; assert.deepEqual([from("203.0.113.7"), from("203.0.113.8"), from("198.51.100.9")], [403, 200, 403]); assert.equal(X.log.at(-1)!.code, "address_blocked");
  assert.deepEqual(LiveDev.from(X.keep(), () => T).apps[0]!.blocked, a.blocked, "kept and read back"); assert.equal(why(Q.unblock(a.id, "ben", "203.0.113.7")), "rights"); assert.equal(why(Q.unblock(a.id, "ana", "203.0.113.7")), "ok"); assert.equal(from("203.0.113.7"), 200); assert.equal(why(Q.unblock(a.id, "ana", "203.0.113.7")), "gone");
  assert.equal(why(Q.block(a.id, "ana", Array.from({ length: 50 }, (_, i) => `10.0.0.${i}`))), "many", "50 and the one that is there");
});
test("an unsafe live key is shown with its reason, and a practice key never is", () => {
  const { at, X, a, k, Q } = world(), look = (): string[] => Q.look(a.id).map((x) => `${x.key === k.id ? "k" : "?"}:${x.risk}:${x.n}`); X.newKey(a.id, "ana", "test", false); assert.deepEqual(look(), ["k:networks:0"]);
  for (let i = 1; i <= 4; i++) X.call(k.key, S, "shop", "GET", null, "", `10.0.0.${i}`); assert.deepEqual(look(), ["k:networks:0"]); X.call(k.key, S, "cafe", "GET", null, "", "10.0.0.9"); assert.deepEqual(look(), ["k:networks:0"], "a refused one does not count"); X.call(k.key, S, "shop", "GET", null, "", "10.0.0.5"); assert.deepEqual(look(), ["k:many:5", "k:networks:0"]);
  X.editKey(a.id, "ana", k.id, true, { networks: ["10.0.0.0/24"] }); at.t = T + D + 1; assert.deepEqual(look(), []); at.t = T + 90 * D; assert.deepEqual(look(), []); at.t++; assert.deepEqual(look(), ["k:idle:90"]); X.stopKey(a.id, "ana", k.id); assert.deepEqual(look(), []);
});
