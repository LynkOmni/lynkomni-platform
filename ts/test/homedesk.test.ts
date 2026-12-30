/** Asking to change a home, papers of a house, meetings, money asked of the owners, a note on a repair, paid in one year (catalog/property.v1.json desk). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { hdType, LiveHomeDesk } from "../src/homedesk.js";
import { LiveTogether, LiveUpkeep } from "../src/propertycare.js";
import { LiveProperty } from "../src/propertylive.js";
import { LiveTenant } from "../src/tenantlive.js";

function make() {
  const c = { day: "2026-12-01", t: Date.parse("2026-12-01T09:00:00Z") / 1000 }, h = new LiveProperty([["man", "manager"], ["own", "owner"], ["leo", "letting"], ["bea", "accountant"], ["cal", "caretaker"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "manager" })), () => c.day);
  const place = h.addPlace("man", { name: "River House", kind: "building", currency: "EUR", country: "FR", owners: [{ owner: "Ann", bp: 6667 }, { owner: "Ben", bp: 3333 }], from: c.day, fee_bp: 1000 }).id!, u = h.addUnit("man", { place, name: "A1", kind: "home", area: 5000 }).id!, u2 = h.addUnit("man", { place, name: "A2", kind: "home", area: 5000 }).id!;
  const id = h.write("leo", { unit: u, tenants: ["Nadia"], kind: "home", from: c.day, to: null, rent: 90_000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "x" }).id!; h.agree(id, "man"); h.sign(id, "Nadia", h.hash(h.lease(id)!));
  return { c, h, place, u, u2, id, D: new LiveHomeDesk(h, () => c.t), K: new LiveUpkeep(h, () => c.t) };
}
const pdf = (n = 20): Uint8Array => { const b = new Uint8Array(n); b.set([0x25, 0x50, 0x44, 0x46, 0x2d]); return b; };
test("asking to change a home: a no says why, and the answer never changes", () => {
  const { D, id } = make(); assert.equal(D.ask("Zed", id, "Shelf").why, "not_allowed"); assert.equal(D.ask("Nadia", id, " ").why, "what"); const w = D.ask("Nadia", id, "Shelf").id!;
  assert.equal(D.answer("bea", w, true).why, "not_allowed"); assert.equal(D.answer("leo", w, false).why, "reason"); assert.ok(D.answer("leo", w, true, "Fill the holes").ok); assert.equal(D.answer("man", w, false, "no").why, "nothing_waiting"); assert.equal(D.takeBack("Nadia", w).ok, false);
  assert.deepEqual(D.wishesOf("Zed", id), []); assert.equal(D.wishesOf("Nadia", id)[0]!.words, "Fill the holes"); for (let i = 0; i < 5; i++) assert.ok(D.ask("Nadia", id, `x${i}`).ok); assert.equal(D.ask("Nadia", id, "six").why, "limit");
});
test("papers of a house: a second person, only for who lives there, the kind from the bytes", () => {
  const { D, place, h, id } = make(); assert.equal(hdType(new TextEncoder().encode("MZ program")), null); assert.equal(D.addPaper("leo", place, { title: "Rules", file: { name: "rules.pdf", data: new TextEncoder().encode("MZ") } }).why, "file_kind"); assert.equal(D.addPaper("leo", place, { title: "Rules", file: { name: "r.pdf", data: pdf(5_000_001) } }).why, "file_big");
  const p = D.addPaper("leo", place, { title: "Rules", file: { name: "r.txt", data: pdf() } }).id!; assert.equal(D.papers[0]!.file!.type, "application/pdf"); assert.deepEqual(D.papersFor("Nadia"), []); assert.equal(D.okPaper("leo", p).why, "own_work"); assert.ok(D.okPaper("man", p).ok); assert.equal(D.papersFor("Nadia").length, 1); assert.deepEqual(D.papersFor("Zed"), []);
  D.endPaper("leo", p); assert.equal(D.papers[0]!.file, null); assert.deepEqual(D.papersFor("Nadia"), []); void h; void id;
});
test("a meeting: homes count by weight, notes need a second person, only owners' speakers see it", () => {
  const { D, c, h, place, u, u2 } = make(), G = new LiveTogether(h, place, () => c.t); G.setWeights("man", { [u]: 3, [u2]: 1 }, { [u]: "Ann", [u2]: "Ben" }); assert.equal(D.call("man", G, { what: "Yearly", where: "Hall", at: c.t - 1, agenda: ["Roof"] }).why, "days");
  const m = D.call("man", G, { what: "Yearly", where: "Hall", at: c.t + 100, agenda: ["Roof", " "] }).id!; assert.equal(D.meetingsFor("Ann", G)[0]!.agenda.length, 1); assert.deepEqual(D.meetingsFor("Nadia", G), []); assert.equal(D.here("man", m, u, G).why, "not_ended"); assert.equal(D.write("man", m, "x").why, "not_ended");
  c.t += 200; assert.deepEqual(D.meetingsFor("Ann", G), []); D.here("man", m, u, G); assert.equal(D.shareHere(D.meetings[0]!, G), 7500); assert.ok(D.write("man", m, "Agreed").ok); assert.equal(D.okNotes("man", m).why, "own_work"); assert.ok(D.okNotes("own", m).ok); assert.equal(D.meetingsFor("Ben", G)[0]!.notes, "Agreed"); assert.equal(D.here("man", m, u2, G).ok, false); assert.ok(!("here" in D.meetingsFor("Ben", G)[0]!));
});
test("money asked of the owners: by share, a second person, only the provider's answer counts, nothing lost", () => {
  const { h, place, id, c } = make(); assert.equal(h.askOwners("leo", place, 100_00, "Roof", c.day).why, "not_allowed"); assert.ok(h.askOwners("bea", place, 100_00, "Roof", "2026-12-20").ok); assert.deepEqual(h.putins.map((x) => x.amount), [6667, 3333]);
  const [a, b] = h.putins.map((x) => x.id) as [string, string]; assert.equal(h.putIn(a, "Ann").ok, false); assert.equal(h.approveAsk(a, "bea").ok, false); h.approveAsk(a, "man"); assert.equal(h.putIn(a, "Ben").ok, false); assert.ok(h.putIn(a, "Ann").ok); const at = (): number => h.statement(place, c.day, c.day).find((x) => x.owner === "Ann")!.closing; assert.equal(at(), 0);
  h.putInAnswer(a, false); assert.equal(at(), 0); h.putIn(a, "Ann"); h.putInAnswer(a, true); h.putInAnswer(a, true); assert.equal(at(), 6667); assert.equal(h.free(place, "Ann"), 6667); assert.equal(h.dropAsk(a, "man").ok, false); assert.ok(h.dropAsk(b, "man").ok);
  h.billAll("bea"); h.pay("bea", id, 90_000, "cash"); h.cost("bea", { place, kind: "repair", what: "Roof", amount: 100_00, day: c.day }); h.okCost(h.costs[0]!.id, "man"); const pr = h.proof(place); assert.equal(pr.put_in, 6667); assert.ok(pr.whole); assert.equal(pr.owners, 90_000 - 9_000 - 10_000 + 6_667);
  c.day = "2026-12-02"; const s = h.statement(place, c.day, c.day).find((x) => x.owner === "Ann")!; assert.equal(s.put, 0); assert.equal(s.opening, s.closing);
});
test("a note for whoever comes is gone when the job closes; what was paid in one year adds up", () => {
  const { h, K, place, u, id, c } = make(), T = new LiveTenant(h, K, () => c.t), j = K.report("Nadia", { place, unit: u, kind: "flood", what: "Water", entry: " A dog " }).id!, job = K.jobs[0]!; assert.equal(job.entry, "A dog"); K.give(j, "man", "cal"); assert.ok(K.finish(j, "cal", { note: "Done", cost: 0 }).ok); assert.ok(K.fixed(j, "Nadia", true).ok); assert.ok(!("entry" in job));
  h.billAll("bea"); h.pay("bea", id, 100_000, "cash"); assert.deepEqual(T.year("Nadia", id, 2026), { rows: [{ kind: "rent", amount: 90_000 }], ahead: 10_000, total: 100_000 }); assert.equal(T.year("Zed", id, 2026), null); assert.ok(T.papers("Nadia").some((p) => p.kind === "year" && p.at === 2026));
});
