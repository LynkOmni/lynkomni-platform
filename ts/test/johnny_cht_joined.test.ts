/** Johnny's CHAT tasks again, joined with LynkOmni's real services (rule 3 of claude/lynkomni-support-chat-leader-tasks.md): CHT-24 on
 *  LynkStock, CHT-27 on LynkInv, CHT-32 and CHT-37 on LynkCRM. Every expected figure is worked out by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveStock } from "../src/stocklive.js";
import { LiveInvoices } from "../src/invlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { RefundMirror, SharedBaskets } from "../src/chatdeal.js";
import { MyData, Senders } from "../src/chattrust.js";
import { cdCrmPlace, cdRefund, cdStock, cdYes } from "../src/chatdoors.js";

const DAY = "2026-12-14", D = Date.parse(`${DAY}T09:00:00Z`) / 60_000, PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }];

test("CHT-24 joined: 200 baskets on LynkStock while the last 30 coats also sell at the counter, online and by phone", () => {
  const st = new LiveStock(); st.people = PEOPLE as never; assert.ok(st.addWarehouse("KGL", "Kigali").ok); for (const [sku, n] of [["COAT", 30], ["HAT", 5_000]] as const) { assert.ok(st.addItem(sku, sku).ok); assert.ok(st.receive({ sku, wh: "KGL", qty: n * 1000, unitCost: 100, ref: `G-${sku}`, day: DAY }).ok); }
  const S = cdStock(st, "KGL", (s) => ({ COAT: 4_999, HAT: 725 })[s] ?? null, () => DAY), B = new SharedBaskets(S), ids = Array.from({ length: 200 }, () => B.open()); for (const id of ids) { B.change(id, "customer", "1", { sku: "COAT", add: 1 }); B.change(id, "seller", "2", { sku: "HAT", add: 3 }); }
  // before every third basket one coat is sold in another place, turn by turn: 1 elsewhere for 3 baskets. After 21 baskets 7 + 21 = 28; then the 8th elsewhere is 29, and basket 22 takes the 30th.
  let elsewhere = 0, sold = 0; for (const [i, id] of ids.entries()) { if (i % 3 === 0 && S.free("COAT") > 0) { const where = ["counter", "online", "phone"][elsewhere % 3]!; assert.ok(st.sell({ sku: "COAT", wh: "KGL", qty: 1000, ref: `${where}-${i}`, day: DAY }).ok); elsewhere++; } if (B.agree(id, B.see(id).rev).ok) sold++; }
  assert.deepEqual([elsewhere, sold], [8, 22]); assert.equal(S.free("COAT"), 0); assert.equal(st.flags.length, 0, "nothing sold that does not exist"); assert.equal(st.usable("HAT", "KGL", DAY), (5_000 - 66) * 1000);
  B.cancel(ids.find((x) => B.all.get(x)!.state === "agreed")!); assert.equal(S.free("COAT"), 1); assert.equal(S.free("HAT"), 5_000 - 63);
});

test("CHT-27 joined: 1,200 refunds of LynkInv in 6 currencies, 40 refused: the chat says exactly what LynkInv says", () => {
  const L = new LiveInvoices(PEOPLE as never, () => DAY), M = new RefundMirror(), R = cdRefund(L, M), cur = ["USD", "EUR", "GBP", "JPY", "RWF", "XAF"], cust = cur.map((c) => L.addCustomer({ name: `Traveller ${c}`, currency: c }).id!);
  for (const [i, c] of cur.entries()) assert.ok(L.confirmReceipt(L.receive({ customer: cust[i]!, currency: c, amount: 2_100_000, way: "card" as never, ref: "fares" }, "johnny").id!, true, "johnny").ok);          // 200 fares of about 10,000 each held as credit
  const ids = Array.from({ length: 1_200 }, (_, i) => { const r = R.ask(cust[i % 6]!, cur[i % 6]!, 9_900 + (i % 50), "card" as never, D + i); assert.ok(r.ok, r.why); return r.id!; }); assert.ok(ids.every((id) => M.state(id) === "with_partner" && !M.maySayReturned(id, 1)));
  for (const [i, id] of ids.entries()) assert.ok(R.confirm(id, i >= 40, "johnny", D + 2_000 + i).ok); assert.equal(R.confirm(ids[0]!, true, "johnny", D + 9_000).ok, false);
  for (const id of ids) assert.equal(M.state(id) === "returned", L.refunds.find((f) => f.id === id)!.state === "confirmed"); const t = Object.values(M.totals()); assert.equal(t.length, 6);
  // asked: 1,200 x 9,900 + 24 x (0 + ... + 49 = 1,225) = 11,880,000 + 29,400; refused: the first 40, 40 x 9,900 + (0 + ... + 39 = 780)
  assert.deepEqual([t.reduce((s, x) => s + x.asked, 0), t.reduce((s, x) => s + x.refused, 0), t.reduce((s, x) => s + x.returned, 0)], [11_909_400, 396_780, 11_512_620]); assert.equal(cust.reduce((s, c, i) => s + L.creditOf(c, cur[i]!), 0), 6 * 2_100_000 - 11_512_620);
});

const crmWith = (n: number): { crm: LiveCRM; ids: string[] } => { const crm = new LiveCRM(PEOPLE as never, () => DAY); return { crm, ids: Array.from({ length: n }, (_, i) => crm.addContact({ name: `Person ${i} Sample`, email: `p${i}@example.com`, tz: i % 2 ? "Asia/Tokyo" : "Africa/Kigali" }, "johnny").id!) }; };
test("CHT-32 joined: LynkCRM's yes and no decide who gets the offer", () => {
  const { crm, ids } = crmWith(1_200), S = new Senders(); S.add("shop", [], D - 200_000); for (const [i, id] of ids.entries()) if (i % 4 !== 0) assert.ok(crm.consent(id, "chat", true, "johnny").ok); for (const [i, id] of ids.entries()) if (i % 12 === 1) assert.ok(crm.consent(id, "chat", false, "johnny").ok);
  // 1,200 people: 300 never said yes, 100 took it back: 800 left
  assert.equal(cdYes(crm, S, "shop", (z) => z, D), 800); const r = S.offer("shop", "o1", "max", D); assert.equal(r.send.length, 800); assert.ok(r.send.every((x) => crm.mayContact(x.person, "chat", true)));
  crm.consent(r.send[0]!.person, "chat", false, "johnny"); cdYes(crm, S, "shop", (z) => z, D + 9_000); assert.equal(S.offer("shop", "o2", "max", D + 11_520).send.length, 799);
});
test("CHT-37 joined: a person is deleted in LynkCRM too, by LynkCRM's own rule", () => {
  const { crm, ids } = crmWith(3), M = new MyData(); let open = true; M.places.push(cdCrmPlace(crm, "shop", "johnny", (id) => (open && id === ids[1] ? "open_order" : null))); assert.equal(M.know(ids[0]!).length, 1); assert.deepEqual(M.forget(ids[0]!), { removed: 1, kept: [], left: 0 }); assert.equal(M.know(ids[0]!).length, 0); assert.ok(!JSON.stringify([crm.contacts, crm.log]).includes("p0@example.com"));
  assert.equal(M.forget(ids[1]!).kept[0]!.why, "open_order"); assert.ok(JSON.stringify(crm.contacts).includes("p1@example.com")); open = false; assert.equal(M.later(), 1); assert.ok(!JSON.stringify([crm.contacts, crm.log]).includes("p1@example.com")); assert.ok(JSON.stringify(crm.contacts).includes("p2@example.com"));
});
