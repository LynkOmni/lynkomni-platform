/** The rarer appointments of a guest (ts/src/bookclinic.ts inside ts/src/bookcare.ts), each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { AmDoses, AmPublic } from "../src/apptlive.js";
import type { CarePart } from "../src/bookcare.js";
import type { BcLook } from "../src/bookcust.js";
import { mpOpen } from "../src/bookhub.js";

const T0 = Date.parse("2027-03-01T08:00:00Z") / 1000;   // a Monday, 10:00 in Kigali
/** The service's earlier part, inside its full page (ts/src/offerview.ts). */
const older = (p: unknown): unknown => (p as { part?: unknown }).part ?? p;
function make() {
  let t = T0, n = 0; const w = (k: string, v: Record<string, string | number> = {}): string => `${k}(${Object.values(v).join()})`, look = { t: w, esc: (s: string) => s, icon: () => "", lang: "en", locale: "en", money: (x: number) => `$${(x / 100).toFixed(2)}`, num: (x: number) => String(x) } as unknown as BcLook;
  const H = mpOpen({ look: () => look, me: "me", by: "op", online: () => true, now: () => t, zone: () => "Africa/Kigali", currency: () => "USD", unit: () => 100, code: () => `C${++n}` });
  const buy = (): string => { const r = H.act("pay"); if (r?.do !== "pay") throw new Error((older(H.part()) as { S: { why: string } }).S.why || JSON.stringify(r)); assert.ok(H.part().paid(r.order, r.amount, "p")); return r.order; };
  return { H, C: older(H.part("appointment")) as CarePart, go: (s: number): void => { t = s; }, buy, open: (id: string): string => { H.start("appointment", "2027-03-02"); H.act(`one:${id}`); return H.html(); } };
}
test("an office gives one place for each person, keeps some for the desk, and takes no money", () => {
  const { H, C, open } = make(), h = open("office"); assert.ok(h.includes("bc_q_desk(10)") && h.includes("mp:there") && !h.includes("mp:pay")); H.act("there"); const a = C.S.id; assert.equal(H.order(a)!.state, "booked"); assert.equal(H.order(a)!.paid, 0); assert.equal(C.Q.office.online, 1);
  const again = open("office"); assert.ok(again.includes("bc_q_limit()") && !again.includes("mp:there")); H.act("there"); assert.equal(C.S.why, "bc_q_limit"); H.act(`order:${a}`); H.act("open:cancel"); H.act("cancel"); assert.equal(C.Q.office.online, 0); assert.ok(open("office").includes("mp:there"));
  const P = new AmPublic(3, 1); assert.deepEqual(["a", "b", "c"].map((x) => P.take("d", x, "online")), ["ok", "ok", "full"]); assert.equal(P.take("d", "c", "desk"), "ok");   // three places, one of them for the desk
});
test("a day in three steps: each has its room, with quiet minutes between", () => {
  const { H, C, open, buy } = make(); assert.ok(open("spa").includes("09:00 AM–10:00 AM bc_q_massage()") && H.html().includes("10:15 AM–10:45 AM bc_q_steam()") && H.html().includes("11:00 AM–11:30 AM bc_q_tea()"));
  const a = buy(); open("spa"); buy(); assert.ok(!open("spa").includes("mp:time:540")); assert.equal(C.Q.rooms.clashes(), 0); H.act(`order:${a}`); H.act("open:cancel"); H.act("cancel"); assert.equal(H.order(a)!.back, 0); assert.ok(open("spa").includes("mp:time:540"));   // two massage rooms; 23 hours before, so nothing goes back
});
test("a nurse who comes home: her round is known, and late means free to cancel", () => {
  const { H, C, open, buy, go } = make(); assert.ok(open("home").includes("bc_q_between(10:00 AM,12:00 PM)")); H.act("time:600"); const a = buy(), o = H.order(a)!; assert.ok(H.html().includes("bc_q_about("));
  const r = C.Q.round(o); assert.equal(r.late, false); assert.ok(r.at >= o.at && r.at <= o.at + 7200); C.Q.behind.set(a, 240); const late = C.Q.round(o); assert.ok(late.late && H.html().includes("bc_q_late(")); go(o.at - 3600); H.act("open:cancel"); assert.deepEqual(H.act("cancel"), { do: "back", order: a, amount: 2500 });   // an hour before, and still all of it
});
test("a vaccine: the second dose is kept, and a day outside the right ones is for the nurse", () => {
  const { H, C, open, buy } = make(); assert.ok(open("jab").includes("bc_q_range(21,42)")); H.input("second", "28"); const a = buy(); assert.deepEqual(C.more.get(a)!.days.map((x) => new Date(x * 1000).toISOString().slice(0, 16)), ["2027-03-02T07:00", "2027-03-30T07:00"]); assert.ok(H.html().includes("bc_q_kept()"));
  H.act("open:second"); H.input("second_to", "14"); assert.ok(H.html().includes("bc_q_soon()") && !H.html().includes('data-act="mp:second"')); H.act("second"); assert.equal(C.Q.seconds.get(a), 28); H.input("second_to", "49"); assert.ok(H.html().includes("bc_q_far()")); H.input("second_to", "35"); H.act("second"); assert.equal(new Date(C.more.get(a)!.days[1]! * 1000).toISOString().slice(0, 10), "2027-04-06");
  const D = new AmDoses(4, 5, [21, 42]); assert.deepEqual([D.first(), D.first(), D.first()], [true, true, false]); D.gives_back(); assert.equal(D.first(), true);   // four doses are two people
  H.act("open:cancel"); H.act("cancel"); assert.equal(C.Q.doses.left(), 20);
});
test("a talk at an hour that is day for all three", () => {
  const { C, open, buy } = make(), t = C.Q.talk()!; assert.equal(new Date(t * 1000).toISOString(), "2027-03-02T12:00:00.000Z"); const h = open("talk"); assert.ok(h.includes("Leo: 12:00 PM") && h.includes("Nia: 07:00 AM") && !h.includes("mpday")); buy(); assert.equal(C.orders.get(C.S.id)!.at, t);   // 07:00 in New York is the last of the three to begin
});
test("who may see a child's visit, someone who leaves, someone who stands in, and a place that moved", () => {
  const { H, C } = make(); H.now = "appointment"; C.sample("clinic_child"); const a = C.S.id; assert.ok(H.html().includes("bc_q_who_how()") && C.Q.sees.get(a)!.get("grand")!.may.has("see")); H.input("may_cancel_grand", "", true); assert.ok(C.Q.sees.get(a)!.get("grand")!.may.has("cancel")); H.input("may_see_grand", "", false); assert.equal(C.Q.sees.get(a)!.get("grand")!.may.size, 0);
  C.sample("clinic_leaves"); const b = C.S.id; H.act("choose:keep"); assert.equal(C.S.did, "bc_q_wait_did()"); assert.equal(C.Q.leaving.get(b)!.state()[0]!.now, "wait"); C.sample("clinic_leaves"); assert.deepEqual(H.act("choose:money"), { do: "back", order: C.S.id, amount: 2000 }); C.sample("clinic_stand"); assert.ok(H.html().includes("bc_q_stand()") && H.html().includes("mp:open:cancel"));
  C.sample("clinic_moved"); assert.ok(H.html().includes("bc_q_moved(12 Lake Road)")); assert.deepEqual(C.sample("clinic_fee"), { do: "back", order: C.S.id, amount: 2000 }); assert.ok(H.html().includes("bc_q_fee($20.00)"));
});
