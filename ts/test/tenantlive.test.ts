import test from "node:test";
import assert from "node:assert/strict";
import { LiveProperty, letAdd } from "../src/propertylive.js";
import type { LetTerms } from "../src/propertylive.js";
import { LiveTogether, LiveUpkeep } from "../src/propertycare.js";
import { LiveTenant } from "../src/tenantlive.js";

let day = "2026-11-01"; const now = (): number => Date.parse(`${day}T09:00:00Z`) / 1000;
const staff = [["mia", "manager"], ["olu", "owner"], ["leo", "letting"], ["bea", "accountant"], ["cal", "caretaker"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "manager" }));
/** A1 let to Nadia for 900.00 a month and A2 to Tom and Iris for 1 000.01, both from 1 November and due on the 5th. */
function home() {
  day = "2026-11-01"; const h = new LiveProperty(staff, () => day), care = new LiveUpkeep(h, now), T = new LiveTenant(h, care, now), place = h.addPlace("mia", { name: "River House", kind: "building", currency: "EUR", country: "XX", owners: [{ owner: "Ann", bp: 10000 }], from: day }).id!;
  const u = (n: string): string => h.addUnit("mia", { place, name: n, kind: "home" }).id!, let_ = (unit: string, tenants: string[], rent: number): string => { const id = h.write("leo", { unit, tenants, kind: "home", from: day, to: null, rent, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: rent, notice_days: 30, rise: null, late: null, words: "" } as LetTerms).id!; h.agree(id, "mia"); for (const t of tenants) h.sign(id, t, h.hash(h.lease(id)!)); return id; };
  const a1 = u("A1"), a2 = u("A2"), a = let_(a1, ["Nadia"], 90000), b = let_(a2, ["Tom", "Iris"], 100001); h.billAll("bea"); return { h, care, T, place, a1, a2, a, b };
}

test("a part of the rent, and never more than is open", () => {
  const { h, T, a } = home(); assert.equal(T.pay("Tom", a, 100).why, "not_allowed"); assert.equal(T.pay("Nadia", a, 90001).why, "more_than_open"); assert.equal(T.pay("Nadia", a, 0).why, "amount");
  const p = T.pay("Nadia", a, 40000).id!; assert.equal(T.open(a), 90000, "nothing counts before the provider says so"); assert.equal(T.pay("Nadia", a, 100).why, "pay_waiting"); h.answer(p, true); assert.equal(T.open(a), 50000);
});

test("people who share a home: 60 and 40 of 1 000.01 is 600.01 and 400.00, only when both said yes", () => {
  const { h, T, b } = home(), parts = [{ person: "Tom", bp: 6000 }, { person: "Iris", bp: 4000 }];
  assert.equal(T.split("Tom", b, [{ person: "Tom", bp: 6000 }, { person: "Iris", bp: 3999 }]).why, "not_100"); assert.equal(T.split("Nadia", b, parts).why, "not_allowed"); T.split("Tom", b, parts); assert.equal(T.part("Iris", b), 100001, "until then the whole rent is everybody's");
  T.splitYes("Iris", b, true); assert.equal(T.part("Tom", b) + T.part("Iris", b), 100001); assert.equal(T.part("Iris", b), 40000);
  h.answer(T.pay("Iris", b, 40000).id!, true); assert.equal(T.part("Iris", b), 0); assert.equal(T.part("Tom", b), 60001); assert.equal(h.owed(b, "2026-11-05"), 60001, "the landlord still counts one rent");
  T.split("Tom", b, [{ person: "Tom", bp: 0 }, { person: "Iris", bp: 10000 }]); assert.equal(T.part("Iris", b), 0, "a new idea changes nothing before both said yes"); T.splitYes("Iris", b, false); assert.equal(T.waiting(b), undefined);
});

test("paying by itself: told three days before, taken on the day, never above the most, ended at once", () => {
  const { h, T, a } = home(); assert.equal(T.askStanding("Nadia", a, 95000).ok, true); assert.deepEqual(T.runStanding(), [], "nothing before the provider said yes"); T.standingAnswer("Nadia", a, true); assert.deepEqual(T.runStanding(), [], "four days before is too early");
  day = "2026-11-02"; assert.deepEqual(T.runStanding().map((x) => [x.what, x.amount, x.day]), [["soon", 90000, "2026-11-05"]]); assert.deepEqual(T.runStanding(), [], "told once"); assert.equal(h.pays.length, 0);
  day = "2026-11-05"; T.runStanding(); T.runStanding(); assert.deepEqual(h.pays.map((p) => [p.way, p.amount, p.state]), [["standing", 90000, "sent"]]); h.answer(h.pays[0]!.id, true); assert.equal(T.open(a), 0);
  day = "2026-12-01"; h.billAll("bea"); T.order("Nadia", a)!.most = 80000; day = "2026-12-02"; assert.deepEqual(T.runStanding().map((x) => x.what), ["held"]); day = "2026-12-05"; T.runStanding(); assert.equal(h.pays.length, 1, "more than the most: nothing is taken");
  day = "2027-01-01"; h.billAll("bea"); T.order("Nadia", a)!.most = 95000; day = "2027-01-02"; const t = T.runStanding()[0]!; assert.equal(T.leaveOut("Nadia", a, t.bill).ok, true); day = "2027-01-06"; T.runStanding(); assert.equal(h.pays.length, 1, "one payment left out");
  T.endStanding("Nadia", a); day = "2027-02-01"; h.billAll("bea"); day = "2027-02-05"; assert.deepEqual(T.runStanding(), []); assert.equal(h.pays.length, 1);
});

test("it was paid by hand after the tenant was told: it is not taken a second time", () => {
  const { h, T, a } = home(); T.askStanding("Nadia", a, 95000); T.standingAnswer("Nadia", a, true); day = "2026-11-02"; T.runStanding(); h.answer(T.pay("Nadia", a, 90000).id!, true); day = "2026-11-05"; T.runStanding(); assert.equal(h.pays.length, 1);
});

test("a receipt only for confirmed money; its code gives a stranger the day and the amount and nothing more", () => {
  const { h, T, a } = home(), p = T.pay("Nadia", a, 90000).id!; assert.equal(T.receipt("Nadia", p), null); h.answer(p, true); const r = T.receipt("Nadia", p)!; assert.equal(T.receipt("Tom", p), null); assert.match(r.code, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.deepEqual(r.put.map((x) => x.amount), [90000]); assert.deepEqual(T.checkReceipt(r.code.toLowerCase().replace(/-/g, " ")), { real: true, day: "2026-11-01", amount: 90000, currency: "EUR" }); assert.deepEqual(T.checkReceipt("0000-0000-0000"), { real: false }); assert.deepEqual(T.checkReceipt(""), { real: false });
  assert.deepEqual(T.papers("Nadia").map((x) => x.kind).sort(), ["agreement", "receipt", "year"]);
});

test("the list for moving in is read from what happened", () => {
  const { h, care, T, a, a1 } = home(), done = (): string[] => T.begin(a).filter((x) => x.done).map((x) => x.step), all = (): string[] => T.begin(a).map((x) => x.step);
  assert.deepEqual(all(), ["signed", "deposit", "first_rent", "written"], "no key and no meter were written down here"); assert.deepEqual(done(), ["signed"]);
  h.takeDeposit("bea", a, 90000, "scheme", "S-1"); h.answer(T.pay("Nadia", a, 90000).id!, true); const k = care.addKey("cal", a1, "Front door").id!; assert.deepEqual(done(), ["signed", "deposit", "first_rent"]); care.keyOut(k, "cal", "Nadia");
  const c = care.look("cal", { unit: a1, kind: "move_in", items: [{ room: "Kitchen", item: "Tap", found: "good", note: "", photos: [] }] }).id!; care.signLook(c, "Nadia"); assert.deepEqual(done(), ["signed", "deposit", "first_rent", "written", "keys"]);
  h.notice(a, "tenant", "Nadia", day, "2026-12-05"); assert.deepEqual(T.leaving(a), [{ step: "notice", done: true }, { step: "looked", done: false }, { step: "keys", done: false }, { step: "deposit_back", done: false }]); care.keyBack(k, "cal"); assert.equal(T.leaving(a)[2]!.done, true);
});

test("the tenant's own times: the office takes one and it is a yes to that time only", () => {
  const { care, T, place, a1 } = home(), j = care.report("Nadia", { place, unit: a1, kind: "plumbing", what: "Tap" }).id!, at = now() + 86400; assert.equal(T.offerTimes(j, "Tom", [{ from: at, to: at + 7200 }]).why, "closed");
  assert.equal(T.offerTimes(j, "Nadia", [{ from: at, to: at + 7200 }, { from: at + 3600, to: at + 9000 }]).why, "days", "two that overlap"); assert.equal(T.offerTimes(j, "Nadia", [{ from: at, to: at + 7 * 3600 }]).why, "days"); assert.equal(T.offerTimes(j, "Nadia", [{ from: at + 86400, to: at + 90000 }, { from: at, to: at + 7200 }]).ok, true);
  care.give(j, "cal", "cal"); assert.equal(care.mayEnter(j), false); assert.equal(T.takeTime(j, "cal", 0).ok, true); assert.equal(care.jobs[0]!.visit!.from, at); assert.equal(care.mayEnter(j), true); assert.equal(T.takeTime(j, "cal", 1).why, "nothing_waiting");
  care.visit(j, "cal", at + 86400, at + 90000); assert.equal(care.mayEnter(j), false, "another time needs a new yes");
  assert.equal(T.addPhotos(j, "Nadia", ["a", "b"]).ok, true); assert.equal(T.addPhotos(j, "Nadia", ["c", "d", "e", "f"]).why, "photos"); assert.equal(T.addPhotos(j, "Tom", ["x"]).why, "not_allowed");
});

test("a notice is read by a second person unless it is urgent, and the office sees how many homes, never who", () => {
  const { T, place } = home(), d = { place, title: "Water off", text: "On Friday from 9 to 11.", until: letAdd(day, 5) }; const n = T.post("mia", { ...d, kind: "ordinary" }).id!; assert.deepEqual(T.noticesFor("Nadia"), []); assert.equal(T.okNotice(n, "mia").why, "own_work"); assert.equal(T.okNotice(n, "cal").why, "not_allowed"); T.okNotice(n, "olu");
  T.post("cal", { ...d, title: "Gas smell", kind: "urgent" }); assert.deepEqual(T.noticesFor("Nadia").map((x) => x.title), ["Gas smell", "Water off"]); assert.deepEqual(T.noticesFor("Zed"), []); assert.ok(!("read" in T.noticesFor("Nadia")[0]!)); T.sawNotice(n, "Tom"); T.sawNotice(n, "Iris"); assert.deepEqual(T.readBy(n), { homes: 1, of: 2 });
  assert.equal(T.post("mia", { ...d, kind: "ordinary", until: letAdd(day, 91) }).why, "days"); day = letAdd(day, 6); assert.deepEqual(T.noticesFor("Nadia"), []);
});

test("a shared space is never booked twice, and nobody sees who took it", () => {
  const { h, T, place } = home(), g = new LiveTogether(h, place, now), s = g.addSpace("mia", "Garden", 4, 1).id!, at = now() + 86400; assert.equal(T.book("Zed", g, s, at, at + 3600).why, "not_allowed"); const b = T.book("Nadia", g, s, at, at + 3600).id!; assert.equal(T.book("Tom", g, s, at + 1800, at + 5400).why, "taken");
  assert.deepEqual(T.spaces("Tom", g)[0]!.taken, [{ from: at, to: at + 3600, mine: null }]); assert.equal(T.unbook("Tom", g, b).why, "not_allowed"); assert.equal(T.unbook("Nadia", g, b).ok, true); assert.equal(T.book("Tom", g, s, at, at + 3600).ok, true);
});

test("an event of the building: a second person looks first, and only the number of people is seen", () => {
  const { T, place } = home(), at = now() + 5 * 86400, d = { place, title: "Garden day", text: "Bring a plant.", from: at, to: at + 7200 }; assert.equal(T.addEvent("bea", d).why, "not_allowed"); assert.equal(T.addEvent("mia", { ...d, to: at }).why, "days"); const e = T.addEvent("mia", d).id!; assert.deepEqual(T.eventsFor("Nadia"), []); assert.equal(T.okEvent(e, "mia").why, "own_work"); T.okEvent(e, "olu");
  assert.equal(T.come("Zed", e, 1).why, "not_allowed"); assert.equal(T.come("Nadia", e, 11).why, "limit"); T.come("Nadia", e, 2); T.come("Tom", e, 3); const x = T.eventsFor("Nadia")[0]!; assert.deepEqual([x.people, x.mine], [5, 2]); assert.ok(!JSON.stringify(x).includes("Tom")); T.come("Nadia", e, 0); assert.equal(T.people(e), 3); day = "2026-11-09"; assert.deepEqual(T.eventsFor("Tom"), []);
});
test("a tenant shows their own insurance by its insurer and last day, and may take it back", () => {
  const { T, a } = home(); assert.equal(T.showProof("Tom", a, "Insurer A", "2027-01-01").why, "not_allowed"); assert.equal(T.showProof("Nadia", a, "Insurer A", "2026-10-01").why, "days"); T.showProof("Nadia", a, "Insurer A", "2027-01-01"); T.showProof("Nadia", a, "Insurer B", "2027-06-01"); assert.deepEqual(T.proofs.map((p) => p.insurer), ["Insurer B"]); assert.equal(T.dropProof("Nadia", a).ok, true); assert.equal(T.proofs.length, 0);
});
