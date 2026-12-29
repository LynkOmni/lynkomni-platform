import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInvoices } from "../src/invlive.js";
import { saverDoor } from "../src/saverdoor.js";
import { LiveSaver, stStart } from "../src/savertool.js";

const AREA = "lynkinv.contracts";
function set(on = true) {
  const clock = { day: "2027-01-04" }, L = new LiveInvoices([{ id: "johnny", role: "accountant" }], () => clock.day), S = new LiveSaver({ country: "", tier: "pro", practice: true, role: () => "owner", ceiling: 2500 });
  if (on) { assert.deepEqual(S.keep(clock.day, "o", stStart(AREA, "r1", "Two or more")), []); S.effect(clock.day, "o", "r1", []); assert.equal(S.switchOn(clock.day, "o", "r1", S.fullRate(AREA)), ""); }          // 2 = 5%, 3 = 10%
  L.saver = saverDoor(() => S, AREA);
  const c = L.addCustomer({ name: "Fabrikam Inc.", currency: "USD", terms: "net_30", channels: [], owner: "johnny" }).id!, sub = (text: string, price: number): string => L.addSubscription({ customer: c, text, price, tax_bp: 0, start: "2027-01-04" }).id!;
  return { clock, L, a: sub("Care", 10_000), b: sub("Backup", 6_000), d: sub("Desk", 4_000), nets: (ids: string[]) => ids.map((n) => L.inv(n)!.net) };
}
test("several subscriptions of one client cost less, and more again when one ends", () => {
  // three at 10% off: 90.00, 54.00, 36.00; the dearest ends: 57.00 and 38.00 at 5%; one left: its own price
  const x = set(), first = x.L.runSubscriptions("johnny"); assert.deepEqual(x.nets(first), [9_000, 5_400, 3_600]); assert.match(x.L.inv(first[0]!)!.lines[0]!.text, /LynkSaver 3 \(10%\)$/);
  x.L.cancel(x.a); x.clock.day = "2027-02-04"; assert.deepEqual(x.nets(x.L.runSubscriptions("johnny")), [5_700, 3_800]);
  x.L.pause(x.b, true); x.clock.day = "2027-03-04"; assert.deepEqual(x.nets(x.L.runSubscriptions("johnny")), [4_000]);
});
test("a new price in the middle of a period is worked from what was really paid", () => {
  // Desk goes from 40.00 to 80.00: at 10% off 36.00 to 72.00; 36.00 more x 16 of 31 days = 18.58
  const x = set(); x.L.runSubscriptions("johnny"); x.clock.day = "2027-01-19"; const r = x.L.changePlan(x.d, 8_000, "johnny"); assert.equal(x.L.inv(r.id!)!.net, 1_858);
});
test("without a rule nothing changes", () => { const x = set(false); assert.deepEqual(x.nets(x.L.runSubscriptions("johnny")), [10_000, 6_000, 4_000]); });
test("a rule of another area never touches a subscription", () => {
  const x = set(false), S = new LiveSaver({ country: "", tier: "pro", practice: true, role: () => "owner", ceiling: 2500 }); S.keep("2027-01-04", "o", stStart("lynkpos.sale", "p1", "At the till")); S.effect("2027-01-04", "o", "p1", []); S.switchOn("2027-01-04", "o", "p1", S.fullRate("lynkpos.sale"));
  x.L.saver = saverDoor(() => S, AREA); assert.deepEqual(x.nets(x.L.runSubscriptions("johnny")), [10_000, 6_000, 4_000]);
});
