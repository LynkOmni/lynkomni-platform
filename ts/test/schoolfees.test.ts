/** LynkSchool's admissions and fees: every expected amount and place is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveAdmissions } from "../src/schooladmit.js";
import type { SdFact } from "../src/saverdoor.js";
import { saverDoor } from "../src/saverdoor.js";
import { LiveSaver, stStart } from "../src/savertool.js";
import { LiveFees, sfSplit } from "../src/schoolfees.js";

const make = () => {
  const c = { day: "2026-09-07", t: 0 };
  const s = new LiveSchool([{ id: "head", name: "Ama", role: "head" }, { id: "own", name: "Olga", role: "owner" }, { id: "off", name: "Omar", role: "office" }, { id: "bur", name: "Bea", role: "bursar" }, { id: "ta", name: "Tia", role: "teacher" }], () => c.day, () => ++c.t);
  const term = s.addTerm("head", "Term 1", "2026-09-07", "2026-12-18").id!, cls = s.addClass("off", "Primary 1", "ta", [{ subject: "Reading", teacher: "ta" }]).id!;
  return { c, s, term, cls };
};

test("the list follows the published order alone and a person makes every offer", () => {
  const { c, s, cls } = make(), a = new LiveAdmissions(s);
  const R = { name: "Next year", cls, places: 2, from: "2026-09-07", to: "2026-09-30", order: ["sibling", "distance"] as const };
  assert.equal(a.open("off", R).why, "not_allowed"); assert.equal(a.open("head", { ...R, order: ["sibling", "sibling"] }).why, "order");
  const r = a.open("head", R).id!;
  const f1 = a.apply(r, "mum1", [{ name: "Ana", facts: { distance_m: 900 } }, { name: "Abe", facts: { distance_m: 900 } }]);
  assert.equal(a.apply(r, "mum1", [{ name: "ana" }]).why, "already_applied");
  const bo = a.apply(r, "dad2", [{ name: "Bo", facts: { sibling: true, distance_m: 5000 } }]).id!, cy = a.apply(r, "aunt3", [{ name: "Cy", facts: { distance_m: 300 } }]).id!, di = a.apply(r, "mum4", [{ name: "Di" }]).id!;
  const [ana, abe] = f1.ids as [string, string];
  // a sibling first, then by distance, equals by when they applied (the form lists Ana first), no distance known last
  assert.deepEqual(a.list(r).map((x) => x.child.name), ["Bo", "Cy", "Ana", "Abe", "Di"]);
  assert.equal(a.offer("off", bo, 7).why, "not_allowed"); assert.equal(a.offer("head", cy, 7).why, "out_of_order");
  a.offer("head", bo, 7); a.offer("head", cy, 7);
  assert.equal(a.offer("head", ana, 7).why, "no_place");
  for (const k of [ana, abe, di]) a.wait("head", k);
  assert.deepEqual([ana, abe, di].map((k) => a.number(k)), [1, 2, 3]);
  assert.equal(a.answer("mum1", bo, true).why, "no_child");                          // someone else's child
  const l = a.answer("dad2", bo, true).id!; assert.equal(s.learner(l)!.cls, cls); assert.equal(s.guardians[0]!.person, "dad2");
  c.day = "2026-09-14"; assert.equal(a.free(r), 0);                                  // Cy's offer still holds on its last day
  c.day = "2026-09-15"; assert.equal(a.free(r), 1); assert.equal(a.child(cy)!.state, "declined");
  assert.ok(a.offer("own", ana, 3).ok);
  assert.equal(a.apply(r, "x", [{ name: "Eve" }]).ok, true); c.day = "2026-10-01"; assert.equal(a.apply(r, "y", [{ name: "Flo" }]).why, "not_open");
});

test("a refusal has a reason and is looked at again by someone else", () => {
  const { s, cls } = make(), a = new LiveAdmissions(s), r = a.open("head", { name: "N", cls, places: 1, from: "2026-09-07", to: "2026-09-30", order: ["entrance_mark"] }).id!;
  const k = a.apply(r, "mum", [{ name: "Ana" }]).id!, z = a.apply(r, "dad", [{ name: "Zed" }]).id!;
  assert.equal(a.entrance("off", k, 10_001).why, "figure"); a.entrance("off", k, 7200);
  assert.deepEqual(a.list(r).map((x) => x.child.id), [k, z]);                        // a mark comes before no mark
  assert.equal(a.refuse("head", k, "").why, "reason_missing"); a.refuse("head", k, "Below the level needed");
  assert.equal(a.askAgain("dad", k, "x").why, "no_child"); a.askAgain("mum", k, "She was ill that day");
  assert.equal(a.lookAgain("head", k, true, "Test again").why, "own_work"); assert.ok(a.lookAgain("own", k, true, "Test again").ok);
  assert.equal(a.child(k)!.state, "waiting");
});

test("fees, help, parts and a family's one statement add up exactly", () => {
  const { c, s, term, cls } = make(), f = new LiveFees(s, "XAF");
  const kid = (n: string, home: string): string => { const l = s.enrol("off", { name: n, adult: false, cls }).id!; if (home) s.addGuardian("off", l, `${home}-mum`, home, "Mother"); return l; };
  const ana = kid("Ana", "h1"), abe = kid("Abe", "h1"), bo = kid("Bo", "h2"), cy = kid("Cy", "");
  assert.equal(f.setPlan("ta", { cls, term, items: [{ name: "Tuition", amount: 100 }], due: c.day }).why, "not_allowed");
  assert.equal(f.setPlan("bur", { cls, term, items: [{ name: "Tuition", amount: 99.5 }], due: c.day }).why, "amount");
  f.setPlan("bur", { cls, term, items: [{ name: "Tuition", amount: 75_001 }, { name: "Books", amount: 9_000 }], due: "2026-09-30" });   // 84,001 in full
  const h1 = f.addHelp("bur", { learner: abe, term, kind: "sibling", from: "School", bp: 1000 }).id!;                                    // a tenth: 8,400 (8,400.1, rounded down)
  const h2 = f.addHelp("bur", { learner: bo, term, kind: "sponsor", from: "Hope Fund", amount: 90_000 }).id!;                            // more than the fee
  const first = f.billClass("bur", cls, term);
  assert.deepEqual([first.made.length, first.nobody, first.waiting], [1, [cy], [abe, bo]]);
  assert.equal(f.approveHelp(h1, "bur").why, "not_allowed"); f.approveHelp(h1, "head"); f.approveHelp(h2, "own");
  assert.equal(f.billClass("bur", cls, term).made.length, 2); assert.equal(f.billClass("bur", cls, term).made.length, 0);              // once each
  const bill = (l: string) => f.bills.find((b) => b.learner === l)!;
  assert.deepEqual([bill(ana).total, bill(abe).total, bill(bo).total], [84_001, 75_601, 0]);
  assert.equal(f.setPlan("bur", { cls, term, items: [{ name: "Tuition", amount: 1 }], due: c.day }).why, "already_billed");
  assert.deepEqual(sfSplit(84_001, 3), [28_001, 28_000, 28_000]);
  f.inParts("off", bill(ana).id, ["2026-09-10", "2026-10-10", "2026-11-10"]);
  f.pay("off", "h1", 30_000, "cash");                                                // Ana's first part 28,001, then 1,999 of Abe's, due 30 September
  assert.deepEqual([f.owed(bill(ana).id), f.owed(bill(abe).id)], [56_000, 73_602]);
  const p = f.pay("h1-mum", "h1", 200_000, "link").id!;
  assert.equal(f.statement("h1-mum")!.owed, 129_602);                                // nothing counts before the provider's answer
  f.providerAnswer(p, true); f.providerAnswer(p, true); f.providerAnswer(p, false);
  assert.deepEqual((({ paid, owed, late, credit }) => ({ paid, owed, late, credit }))(f.statement("h1-mum")!), { paid: 230_000, owed: 0, late: 0, credit: 70_398 });   // 230,000 less 159,602
  assert.ok(!JSON.stringify(f.statement("h2-mum")).includes("Hope Fund")); assert.equal(f.statement("nobody"), null);
});

test("late money is shown and never stops a learner", () => {
  const { c, s, term, cls } = make(), f = new LiveFees(s, "XAF"), l = s.enrol("off", { name: "Ana", adult: false, cls }).id!;
  s.addGuardian("off", l, "mum", "h1", "Mother"); f.setPlan("bur", { cls, term, items: [{ name: "Tuition", amount: 60_000 }], due: "2026-09-10" }); f.billClass("bur", cls, term);
  f.inParts("bur", f.bills[0]!.id, ["2026-09-10", "2026-10-10"]);
  c.day = "2026-09-11";
  assert.deepEqual(f.forecast(), { late: 30_000, days: [{ due: "2026-10-10", amount: 30_000 }] });
  assert.ok(s.tick("ta", cls, c.day, l, "present").ok);
  const w = s.addWork("ta", { cls, subject: "Reading", term, title: "Test", max: 10, weight: 10_000 }).id!; s.mark("ta", w, l, 9);
  assert.ok(s.publish(s.draft("ta", l, term, "Reads well").id!, "head").ok); assert.equal(s.view("mum", l)!.cards.length, 1);
});

test("LynkSaver for the children of one family: the bigger discount counts, a sponsor's money still does", () => {
  const { s, term, cls } = make(), f = new LiveFees(s, "KES"), S = new LiveSaver({ country: "", tier: "pro", practice: true, role: () => "owner", ceiling: 2500 }), A = "lynkschool.children", D = "2026-09-07";
  S.keep(D, "o", stStart(A, "r1", "Brothers and sisters")); S.effect(D, "o", "r1", []); assert.equal(S.switchOn(D, "o", "r1", S.fullRate(A)), ""); const told: SdFact[] = []; f.saver = saverDoor(() => S, A, (x) => { told.push(x); });          // 2 = 5%, 3 = 10%
  const kid = (n: string, home: string): string => { const l = s.enrol("off", { name: n, adult: false, cls }).id!; s.addGuardian("off", l, `${home}-mum`, home, "Mother"); return l; };
  const a = kid("Ana", "h1"), b = kid("Bo", "h1"), c = kid("Cy", "h1"), d = kid("Di", "h2"), e = kid("Eve", "h2"); assert.ok(f.setPlan("bur", { cls, term, items: [{ name: "Tuition", amount: 60_000 }], due: "2026-09-30" }).ok);
  const h = (l: string, kind: "sibling" | "sponsor", bp: number): void => { assert.ok(f.approveHelp(f.addHelp("bur", { learner: l, term, kind, from: "The school", bp }).id!, "head").ok); };
  h(c, "sibling", 1000); h(c, "sponsor", 5000); h(e, "sibling", 2000); assert.ok(f.billClass("bur", cls, term).ok);
  // h1: 600.00; two at 5% off 1,140.00, so 540.00; three at 10% off 1,620.00, so 480.00, less the sponsor's 300.00 = 180.00 (the 10% by hand, 60.00, is smaller). h2: 600.00; the 20% by hand, 120.00, is more than LynkSaver's 60.00
  assert.deepEqual([a, b, c, d, e].map((l) => f.bills.find((x) => x.learner === l)!.total), [60_000, 54_000, 18_000, 60_000, 48_000]);
  assert.deepEqual(f.bills.find((x) => x.learner === c)!.lines.map((x) => x.name), ["Tuition", "LynkSaver 3", "sponsor"]);
  assert.ok(f.pay("off", "h1", 114_000, "cash").ok); assert.deepEqual(told.map((x) => [x.rest.length, x.pays, x.saver, x.cash]), [[0, 60_000, false, true], [1, 54_000, true, true]]);          // the first two are paid in full, Cy's is not
});
