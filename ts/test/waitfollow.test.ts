/** What a family, a tenant and somebody who applied see move, from the real engines. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { REGISTER as TRACKING } from "../src/tracking.generated.js";
import { LiveProperty } from "../src/propertylive.js";
import { LiveSchool } from "../src/schoollive.js";
import { LiveAdmissions } from "../src/schooladmit.js";
import { LiveFees } from "../src/schoolfees.js";
import { wfAgreement, wfApplication, wfDeposit, wfFee, wfRental, wfReport } from "../src/waitfollow.js";
import type { WfMove } from "../src/waitfollow.js";

const seen: WfMove[] = [], at = (m: WfMove | null): string | null => { if (m) seen.push(m); return m && m.state; };
const school = () => {
  const c = { day: "2026-09-07", t: 0 }, s = new LiveSchool([["head", "head"], ["own", "owner"], ["off", "office"], ["bur", "bursar"], ["ta", "teacher"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "head" })), () => c.day, () => ++c.t);
  return { c, s, term: s.addTerm("head", "Term 1", "2026-09-07", "2026-12-18").id!, cls: s.addClass("off", "Primary 1", "ta", [{ subject: "Reading", teacher: "ta" }]).id! };
};

test("an application is followed to its answer, and a second look is a tracker of its own", () => {
  const { c, s, cls } = school(), a = new LiveAdmissions(s), r = a.open("head", { name: "N", cls, places: 1, from: "2026-09-07", to: "2026-09-30", order: ["date_applied"] }).id!;
  const ana = a.apply(r, "mum", [{ name: "Ana" }]).id!, bo = a.apply(r, "dad", [{ name: "Bo" }]).id!, of = (k: string): string | null => at(wfApplication(a.child(k)!));
  assert.equal(of(ana), "received"); a.offer("head", ana, 7); a.wait("head", bo); assert.deepEqual([of(ana), of(bo)], ["offered", "waiting"]);
  c.day = "2026-09-15"; a.free(r); assert.equal(of(ana), "withdrawn");                 // the offer's last day passed without an answer
  a.refuse("head", bo, "Full"); assert.equal(of(bo), "refused"); const first = wfApplication(a.child(bo)!).record;
  a.askAgain("dad", bo, "Please look again"); assert.equal(of(bo), "received"); assert.equal(wfApplication(a.child(bo)!).record, `${first}:2`);
  a.lookAgain("own", bo, true, "A place is free"); assert.equal(of(bo), "waiting"); a.offer("head", bo, 7); a.answer("dad", bo, true); assert.equal(of(bo), "accepted");
});

test("a bill moves only on confirmed money, and a report card only once a head approved it", () => {
  const { s, term, cls } = school(), f = new LiveFees(s, "XAF"), l = s.enrol("off", { name: "Ana", adult: false, cls }).id!; s.addGuardian("off", l, "mum", "h1", "Mother");
  f.setPlan("bur", { cls, term, items: [{ name: "Tuition", amount: 60_000 }], due: "2026-09-30" }); f.billClass("bur", cls, term); const b = f.bills[0]!.id;
  assert.equal(at(wfFee(f, b)), "due"); f.pay("off", "h1", 20_000, "cash"); assert.equal(at(wfFee(f, b)), "part_paid");
  const p = f.pay("mum", "h1", 40_000, "link").id!; assert.equal(at(wfFee(f, b)), "part_paid"); f.providerAnswer(p, true); assert.equal(at(wfFee(f, b)), "paid"); assert.equal(wfFee(f, "none"), null);
  s.tick("ta", cls, "2026-09-07", l, "present"); const w = s.addWork("ta", { cls, subject: "Reading", term, title: "Test", max: 10, weight: 10_000 }).id!; s.mark("ta", w, l, 9);
  const d = s.draft("ta", l, term, "Reads well").id!, card = () => s.cards.find((x) => x.id === d)!; assert.equal(wfReport(card(), false), null);
  s.publish(d, "head"); assert.equal(at(wfReport(card(), false)), "ready"); assert.equal(at(wfReport(card(), true)), "read");
  s.publish(s.draft("ta", l, term, "Reads very well", "A word was wrong").id!, "head"); assert.equal(at(wfReport(card(), false)), "replaced");
});

test("an agreement and the deposit after it are followed; a deduction waits for the tenant only once approved", () => {
  const c = { day: "2025-12-01" }, h = new LiveProperty([["own", "owner"], ["man", "manager"], ["acc", "accountant"], ["let", "letting"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "owner" })), () => c.day, () => null);
  const place = h.addPlace("man", { name: "River House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01", fee_bp: 800, keep: 0, cost_limit: 0 }).id!, unit = h.addUnit("man", { place, name: "A1", kind: "home", area: 5000 }).id!;
  const id = h.write("let", { unit, tenants: ["tom"], kind: "home", from: "2026-01-01", to: "2026-02-28", rent: 100000, every: "month", align: "start", due_in: 4, extras: [], steps: [], free: [], deposit: 100000, notice_days: 30, rise: { kinds: ["percent"], told_days: 60, months_between: 12, cap_bp: 500 }, late: null, words: "Standard" }).id!, st = (): string | null => at(wfAgreement(h, id)), dep = (): string | null => at(wfDeposit(h, id));
  assert.equal(st(), null); h.agree(id, "man"); assert.equal(st(), "to_sign"); h.sign(id, "tom", h.hash(h.lease(id)!)); assert.equal(st(), "signed"); h.takeDeposit("acc", id, 100000, "scheme", "S-1"); assert.equal(dep(), null);
  c.day = "2026-01-01"; assert.equal(st(), "running"); c.day = "2026-03-01"; assert.equal(st(), "ended"); assert.equal(dep(), "counting");
  h.keepBack("acc", id, { reason: "damage", amount: 30000, was: "Door whole", is: "Door broken" }); assert.equal(dep(), "counting"); h.okKeep(id, 0, "man"); assert.equal(dep(), "asked");
  h.says(id, 0, "tom", false); assert.equal(dep(), "counting"); h.giveBack("own", id); assert.equal(dep(), "counting"); h.decided(id, 0, "own", 10000); assert.equal(dep(), "counting"); h.giveBack("own", id); assert.equal(dep(), "back");   // 70,000, then 20,000
  h.setAsks("man", unit, ["income"]); const x = h.apply("zoe", unit, { income: "3000" }); if (x.ok) { const a = h.applied.find((y) => y.id === x.id)!; assert.equal(at(wfRental(a)), "received"); h.screen(a.id, "zoe"); assert.equal(at(wfRental(a)), "checking"); }
});

test("every state said is a step of the register, and nothing else is said", () => {
  const kinds = new Map(TRACKING.kinds.map((k) => [k.id as string, new Set(k.steps.flatMap((s) => s.on.map((o) => (o as { state?: string }).state)))]));
  assert.ok(seen.length > 20); for (const m of seen) { assert.ok(kinds.get(m.kind)!.has(m.state), `${m.kind} ${m.state}`); assert.deepEqual(Object.keys(m).sort(), ["kind", "record", "state"]); }
});
