/** An app on a practice copy of the business, and the yes to an app's own terms (ts/src/hubcopy.ts). Worked by hand; the same cases as tests/test_hub_copy.py. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { HubCopy } from "../src/hubcopy.js";
import { LiveDev } from "../src/devlive.js";
import { LiveHub, hbMore, type HbPage } from "../src/hublive.js";

const T = 1_800_000_000, DAY = 86400, SALES = "pos:sales.read", INV = "invoicing:invoices.write";
function world(terms = "") {
  const at = { t: T }, X = new LiveDev(() => at.t), H = new LiveHub(X), Y = new HubCopy(X, H), r = X.create("ana", "Bill Maker", [SALES, INV]); assert.ok(r.ok); const id = r.ok ? r.app.id : "";
  const p: HbPage = { name: "Bill Maker", short: "Each day in one picture.", long: "x".repeat(90), notes: "The first version.", kind: "app", group: "sell", seen_by: "everyone", privacy: "https://example.com/p", help: "https://example.com/h", permissions: { [SALES]: { why: "It reads the sales.", needed: true }, [INV]: { why: "It makes the bill.", needed: false } }, price: null, leave_hook: "", more: { ...hbMore(), terms } };
  H.write(id, "ana", p); const w = H.row(id)!; w.sent = T; for (let i = 0; i < 2 && w.sent !== null; i++) H.look(id, true); return { at, X, H, Y, id };
}
test("on a practice copy the app works also where it changes things, and the real business stays shut", () => {
  const { at, X, H, Y, id } = world(), r = Y.start("shop", id, [SALES, INV]); assert.ok(r.ok); if (!r.ok) return; Y.work(r.copy); assert.equal(r.copy.ends, T + 14 * DAY);
  assert.deepEqual(Y.asked(r.copy), [{ scope: INV, times: 1 }, { scope: SALES, times: 1 }]); assert.deepEqual(Y.did(r.copy).map((d) => [d.kind, d.did]), [["invoicing.invoices", "made"]]); assert.ok(X.log.every((q) => q.env === "test" && q.status === 200)); assert.equal([...X.days.values()].length, 0, "practice is never counted or paid for");
  assert.equal(H.inside(id, "shop"), undefined); assert.equal(X.gives("shop", id).size, 0); const key = X.app(id)!.keys[0]!.id, ask = (b: string): number => X.call("", SALES, b, "GET", null, "", undefined, "/v1/pos/sales", key).status;
  assert.equal(ask("shop"), 403); assert.equal(ask(r.copy.id), 200); at.t = T + 14 * DAY; assert.equal(ask(r.copy.id), 403); assert.deepEqual(Y.of("shop"), []);
});
test("what the app needs must be ticked, once for each app, at most five at once, and only what was ticked works", () => {
  const { X, Y, id } = world(); assert.deepEqual(Y.start("shop", id, [INV]), { ok: false, why: "needed" }); const r = Y.start("shop", id, [SALES]); assert.ok(r.ok); assert.deepEqual(Y.start("shop", id, [SALES]), { ok: false, why: "copy_on" });
  if (r.ok) { Y.work(r.copy); const key = X.app(id)!.keys[0]!.id; assert.equal(X.call("", INV, r.copy.id, "POST", {}, "k", undefined, "/v1/invoicing/invoices", key).status, 403); } Y.end("shop", id); assert.deepEqual(Y.of("shop"), []);
  for (let i = 0; i < 5; i++) Y.list.push({ id: `bt_x${i}`, app: `other${i}`, business: "shop", at: T, ends: T + DAY, scopes: new Set(), doc: { name: "x", ahead: 0, n: 0, records: [] } }); assert.deepEqual(Y.start("shop", id, [SALES]), { ok: false, why: "copy_many" });
});
test("an app with terms of its own is joined only with a yes to exactly those", () => {
  const { H, id } = world("https://example.com/terms"); assert.deepEqual(H.join("shop", id, [SALES]), { ok: false, why: "terms" }); assert.deepEqual(H.join("shop", id, [SALES], true, "", "https://example.com/other"), { ok: false, why: "terms" }); assert.ok(H.join("shop", id, [SALES], false, "", "https://example.com/terms").ok);
});
