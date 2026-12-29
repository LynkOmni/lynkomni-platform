import test from "node:test";
import assert from "node:assert/strict";
import { LiveProperty } from "../src/propertylive.js";
import type { LetTerms } from "../src/propertylive.js";
import { LiveUpkeep } from "../src/propertycare.js";
import { LivePropertyMany } from "../src/propertymany.js";

let day = "2026-01-01"; const now = (): number => Date.parse(`${day}T09:00:00Z`) / 1000;
function set() {
  day = "2026-01-01"; const h = new LiveProperty([["mia", "manager"], ["olu", "owner"], ["leo", "letting"], ["cal", "caretaker"], ["bea", "accountant"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "manager" })), () => day), care = new LiveUpkeep(h, now), M = new LivePropertyMany(h, care), place = h.addPlace("mia", { name: "River House", kind: "building", currency: "EUR", country: "XX", owners: [{ owner: "Ann", bp: 10000 }], from: day }).id!;
  const let_ = (n: string, who: string, rent: number, to: string | null, cap: number | null): string => { const unit = h.addUnit("mia", { place, name: n, kind: "home" }).id!, id = h.write("leo", { unit, tenants: [who], kind: "home", from: day, to, rent, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: cap === null ? null : { kinds: ["percent"], told_days: 30, months_between: 3, cap_bp: cap }, late: null, words: "" } as LetTerms).id!; h.agree(id, "mia"); h.sign(id, who, h.hash(h.lease(id)!)); return id; };
  const a = let_("A1", "Nadia", 90000, "2026-12-31", 500), b = let_("A2", "Tom", 100050, "2026-12-31", null), c = let_("A3", "Iris", 80000, null, null), d = let_("A4", "Karl", 70000, "2026-11-30", 200); day = "2026-11-02"; return { h, care, M, place, a, b, c, d };
}
test("a new year for many: 3 percent on 900.00 is 927.00 and on 1 000.50 is 1 030.52, from the day after the end", () => {
  const { h, M, place, a, b, c, d } = set(); assert.deepEqual(M.ending(place, 180).map((x) => x.lease.id), [d, a, b]); assert.deepEqual(M.ending(place, 40).map((x) => x.lease.id), [d]); const q = { place, months: 12, bp: 300, words: "A new year." };
  assert.equal(M.prepare("mia", { ...q, leases: [a, d] }).why, "not_in_agreement", "Karl's agreement allows 2 percent"); assert.equal(M.prepare("mia", { ...q, leases: [c] }).why, "changed", "no end, so no new year"); const y = M.prepare("mia", { ...q, leases: [a, b] }).id!; assert.deepEqual(M.years[0]!.list.map((x) => [x.from, x.to, x.rent]), [["2027-01-01", "2027-12-31", 92700], ["2027-01-01", "2027-12-31", 103052]]);
  assert.equal(M.approve(y, "mia").why, "own_work"); assert.deepEqual(M.ending(place, 180).map((x) => x.lease.id), [d], "a list that waits holds them"); h.notice(b, "tenant", "Tom", day, "2026-12-15"); const r = M.approve(y, "olu"); assert.deepEqual([r.made, r.left], [1, 1]); assert.equal(M.years[0]!.list[1]!.why, "changed"); assert.deepEqual(M.signed(y), { yes: 0, of: 1 });
  const l = h.lease(a)!; assert.equal(h.ends(l), "2026-12-31", "nothing changes before the tenant signs"); h.signPage(a, 0, "Nadia", h.pageHash(l, 0)); assert.equal(h.ends(l), "2027-12-31"); assert.equal(h.rentOn(l, "2027-01-15"), 92700); assert.deepEqual(M.signed(y), { yes: 1, of: 1 });
});
test("a text is approved by somebody else, keeps the one in use until then, and holds only gaps that can be filled", () => {
  const { M } = set(), t = { name: "Home, one year", kind: "home" as const, words: "{home} is let to {tenants} from {from}.", lawyer: "" }; assert.equal(M.setText("cal", t).why, "not_allowed"); assert.equal(M.setText("mia", { ...t, words: "{price}" }).why, "gap"); const a = M.setText("mia", t).id!; assert.deepEqual(M.ready("home"), []); assert.equal(M.okText(a, "mia").why, "own_work"); M.okText(a, "olu");
  assert.equal(M.fill(a, { home: "A1", tenants: "Nadia", rent: "", from: "1 January", notice: "" }), "A1 is let to Nadia from 1 January."); const b = M.setText("mia", { ...t, words: "New words." }).id!; assert.equal(M.ready("home")[0]!.id, a); M.okText(b, "olu"); assert.deepEqual(M.ready("home").map((x) => [x.id, x.version]), [[b, 2]]); assert.deepEqual(M.ready("business"), []);
});
test("the week shows who goes where, two visits at once, and what has no time yet with danger first", () => {
  const { h, care, M, place } = set(), u = h.units, at = now(), rep = (i: number, who: string, kind: "plumbing" | "flood"): string => care.report(who, { place, unit: u[i]!.id, kind, what: kind }).id!, a = rep(0, "Nadia", "plumbing"), b = rep(1, "Tom", "plumbing"), c = rep(2, "Iris", "plumbing"), d = rep(3, "Karl", "flood"); for (const j of [a, b]) care.give(j, "mia", "cal"); care.visit(a, "mia", at + 86400, at + 90000); care.visit(b, "mia", at + 88000, at + 95000); care.sayYes(a, "Nadia");
  const w = M.week("mia", place, at); assert.deepEqual(w.visits.map((x) => [x.job.id, x.day, x.yes, x.clash]), [[a, 1, true, true], [b, 1, false, true]]); assert.deepEqual(w.none.map((j) => j.id), [d, c]); assert.deepEqual(M.week("bea", place, at).visits, []); assert.equal(M.week("mia", place, at + 8 * 86400).visits.length, 0);
});
