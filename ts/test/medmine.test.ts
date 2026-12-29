/** My health on the person's own phone (ts/src/medmine.ts). */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveMedMine, MedSandMine, medUsual } from "../src/medmine.js";
import type { MedOp } from "../src/medcare.js";

const T = 1_800_000_000, DAY = 86_400, op = (n: number, kind: string, d: Record<string, unknown>): MedOp => ({ id: `d1:${n}`, at: Math.floor(T / 60) - 100 + n, by: "ama", p: "P1", kind, d }) as MedOp;
function phone() {
  const net = { on: true, t: T }, sand = new MedSandMine(() => net.on, () => net.t, () => "NEWCARDCODE23456"); sand.records = [{ place: "north", p: "P1", entries: [op(1, "allergy", { to: "penicillin" }), op(2, "rx", { item: "Paracetamol", qty: 20, warned: [], reason: null, how: "1 a day" }), op(3, "order", { test: "potassium" }), op(4, "result", { order: "d1:3", a_person_will_call: true })] }];
  sand.seen = [{ place: "north", by: "rosa", at: T - DAY, what: "record", why: null, role: "reception", name: "Rosa", odd: true }]; const L = new LiveMedMine(sand, () => net.on, () => net.t); return { net, sand, L };
}
test("the record is read with the clinic's own engine, and a dangerous result has no value here", async () => {
  const { L } = phone(); assert.equal(L.at, 0); assert.equal(await L.round(), true); assert.equal(await L.round(), false, "nothing new"); const [r] = L.records(); assert.deepEqual(r!.M.allergies("P1"), ["penicillin"]); assert.equal(r!.M.rx("P1")[0]!.qty, 20);
  const o = r!.M.orders("P1")[0]!; assert.deepEqual([o.result, r!.called.has(o.id)], [null, true]); assert.equal(L.at, T);
});
test("without internet the last copy stays, a stop waits and is never shown as done", async () => {
  const { net, sand, L } = phone(); L.share("lake", T + 7 * DAY); assert.equal(L.shares().length, 0, "not yet"); assert.equal(L.waits("lake"), "share"); await L.round(); assert.deepEqual(L.shares(), [{ place: "lake", until: T + 7 * DAY, stopping: false }]);
  net.on = false; L.stop("lake"); await L.round(); assert.deepEqual(L.shares().map((s) => s.stopping), [true]); assert.equal(sand.on.length, 1); assert.equal(L.records().length, 1);
  const again = new LiveMedMine(sand, () => net.on, () => net.t, L.keep()); net.on = true; await again.round(); assert.equal(sand.on.length, 0); assert.deepEqual([again.shares().length, again.waits("lake")], [0, null]);
});
test("a yes that never left the phone is taken back, one that ran out is not sent, and a no says why", async () => {
  const { net, sand, L } = phone(); net.on = false; L.share("lake", T + DAY); L.stop("lake"); assert.equal(L.waits("lake"), null); L.share("lake", T + DAY); net.t += 2 * DAY; net.on = true; await L.round(); assert.equal(sand.on.length, 0);
  sand.no.set("lake", "soon"); L.share("lake", net.t + DAY); await L.round(); assert.deepEqual([L.no.get("lake"), L.waits("lake")], ["soon", null]);
});
test("signed out leaves nothing; a question goes once; a code and a new card need the internet", async () => {
  const { net, sand, L } = phone(); await L.round(); const x = L.looks()[0]!; L.why(x); L.why(x); await L.round(); assert.equal(sand.asked.length, 1); assert.equal(L.askedWhy(x), true);
  sand.codes.set("K7P2M9QRT4", { place: "lake", p: "Q", entries: [] }); net.on = false; assert.deepEqual(await L.link("k7p2-m9qrt4"), { ok: false, why: "offline" }); assert.deepEqual(await L.card(), { ok: false, why: "offline" }); net.on = true;
  assert.deepEqual(await L.link("AAAA"), { ok: false, why: "unknown" }); assert.deepEqual(await L.link("k7p2-m9qrt4"), { ok: true }); assert.equal(L.records().length, 2); assert.deepEqual(await L.card(), { ok: true, code: "NEWCARDCODE23456" });
  sand.no.set("", "signed_out"); assert.equal(await L.round(), true); assert.deepEqual([L.records().length, L.looks().length, L.at, JSON.stringify(L.keep()).includes("penicillin")], [0, 0, 0, false]);
});
test("the cover is the cloud's own; a claim is looked at again once, and never said to be asked before the cloud has it", async () => {
  const { net, sand, L } = phone(), claim = (id: string, state: string) => ({ place: "north", insurer: "ins", id, code: "C1", day: 20_000, cents: 5_000, state, pays: null, why: "Not in this plan", name: "Ines", asked: false });
  sand.sure = { covers: [{ insurer: "ins", member: "M-1", state: "covered", paid_to: 21_000, left_cents: 6_000 }], claims: [claim("K-1", "refused"), claim("K-2", "approved"), claim("K-3", "refused"), claim("K-4", "refused")] }; await L.round(); assert.equal(L.cover().covers[0]!.left_cents, 6_000);
  net.on = false; L.lookAgain("north", "K-1"); L.lookAgain("north", "K-1"); L.lookAgain("north", "K-2"); assert.deepEqual([L.keep().out.length, L.looksAgain("north", "K-1"), L.looksAgain("north", "K-2")], [1, "waits", null], "only a refused one, and once"); L.share("lake", T + DAY); assert.equal(L.keep().out.length, 2);
  net.on = true; assert.equal(await L.round(), true); assert.equal(L.looksAgain("north", "K-1"), "asked"); L.lookAgain("north", "K-1"); assert.equal(L.keep().out.length, 0);
  L.lookAgain("north", "K-3"); sand.sure.claims[2]!.state = "appealed"; await L.round(); assert.deepEqual([L.looksAgain("north", "K-3"), L.cover().claims[2]!.state], [null, "appealed"], "the clinic was quicker");
  L.lookAgain("north", "K-4"); sand.no.set("K-4", "not_connected"); await L.round(); assert.equal(L.looksAgain("north", "K-4"), "no");
  const { cover: _c, ...old } = L.keep(); assert.deepEqual(new LiveMedMine(sand, () => true, () => T, old as never).cover().claims, [], "a copy from an earlier version");
});
test("visits, notes, illnesses and results come together from every place, with the laboratory's own range", async () => {
  const { sand, L, net } = phone(), R = { unit: "mg/dL", places: 0, usual: [70, 100] }; sand.names = { north: "North Clinic", lake: "Lake Hospital" }; sand.people = { "north|ama": { name: "Ama", role: "doctor" } }; sand.next = [{ place: "north", at: T + DAY }];
  sand.records = [{ place: "north", p: "P1", entries: [op(1, "arrived", {}), op(2, "note", { text: "Cough", topic: null, fixes: null, why: null }), op(3, "note", { text: "Cough, three days", topic: null, fixes: "d1:2", why: "x" }), op(4, "order", { test: "glucose" }), op(5, "result", { order: "d1:4", value: 112, critical: false, ...R }), op(6, "problem", { what: "Asthma", topic: null }), op(7, "rx", { item: "Paracetamol", qty: 20, warned: [], reason: null, how: "1 a day" })] },
    { place: "lake", p: "Q", entries: [{ ...op(1, "order", { test: "glucose" }), p: "Q", at: 100 }, { ...op(2, "result", { order: "d1:1", value: 92, critical: false, ...R }), p: "Q", at: 200 }] }]; await L.round();
  const [v, old] = L.visits(); assert.deepEqual([v!.notes, v!.people, v!.medicines.length, v!.tests.length, old!.place], [[{ text: "Cough, three days", by: "Ama" }], [{ name: "Ama", role: "doctor" }], 1, 1, "lake"]);
  assert.deepEqual(L.overTime(L.tests()[0]!).map((x) => x.value), [92, 112], "both places, the oldest first"); assert.deepEqual([medUsual(L.tests()[0]!), medUsual(L.tests()[1]!), medUsual({ value: 5, range: null })], ["above", "inside", null]); assert.deepEqual(L.problems().map((x) => [x.what, x.over]), [["Asthma", null]]);
  assert.equal(L.coming().length, 1); net.t += 2 * DAY; assert.equal(L.coming().length, 0, "a visit that has passed is no coming visit"); assert.deepEqual([L.nameOf("north"), L.nameOf("x")], ["North Clinic", null]);
});
test("a place is found by the beginning of its words, never without the internet, and never one that is already the person's own", async () => {
  const { sand, L, net } = phone(); sand.names = { north: "North Clinic", hill: "Clinique Élise" }; await L.round(); assert.deepEqual(await L.find("elise cli"), { ok: true, places: [{ place: "hill", name: "Clinique Élise", country: "" }] }); assert.deepEqual(await L.find("north"), { ok: true, places: [] }, "their own already"); assert.deepEqual(await L.find("el"), { ok: false, why: "name" });
  L.share("hill", net.t + DAY); await L.round(); assert.equal(L.nameOf("hill"), "Clinique Élise"); net.on = false; assert.deepEqual(await L.find("clinique"), { ok: false, why: "offline" });
});
test("a child's record is its own, more medicine is asked for once, and a mistake is pointed at without typing", async () => {
  const { sand, L, net } = phone(); sand.codeName = "Zoe"; sand.codes.set("K7P2M9QRT4", { place: "north", p: "C1", entries: [{ ...op(1, "allergy", { to: "latex" }), p: "C1" }] });
  sand.records[0]!.entries.push(op(8, "dispensed", { rx: "d1:2", from: [{ batch: "B", qty: 20 }] })); assert.deepEqual(await L.link("K7P2M9QRT4", true), { ok: true }); assert.equal(L.records().length, 1, "never mixed"); const [c] = L.family(); assert.equal(c!.name, "Zoe");
  const Z = new LiveMedMine(sand.of(c!.who), () => net.on, () => net.t); await Z.round(); assert.deepEqual(Z.records()[0]!.M.allergies("C1"), ["latex"]); assert.deepEqual(L.records()[0]!.M.allergies("P1"), ["penicillin"]);
  const m = (): string | null => L.medicines()[0]!.more; assert.equal(m(), "may"); net.on = false; L.askMore("north", "d1:2"); L.askMore("north", "d1:2"); assert.deepEqual([m(), L.keep().out.length], ["waits", 1]); net.on = true; await L.round(); assert.equal(m(), "asked");
  sand.records[0]!.entries.push(op(9, "again_answer", { rx: "d1:2", yes: false, why: "Come and see me first" })); await L.round(); assert.deepEqual([m(), L.medicines()[0]!.why], ["no", "Come and see me first"]);
  L.mend("north", "d1:2", "day"); assert.equal(L.mending("north", "d1:2"), "waits"); await L.round(); assert.deepEqual([L.mending("north", "d1:2"), sand.mended], ["asked", ["north|d1:2|day"]]);
});
