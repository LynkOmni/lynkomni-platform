/** My health on the person's own phone (ts/src/medmine.ts). */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveMedMine, MedSandMine } from "../src/medmine.js";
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
