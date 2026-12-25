/** LynkTrace's care of the goods (ts/src/tracecare.ts; TRACKING UPDATE 72.9), for the invented company Contoso. Every expected figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveTrace } from "../src/tracelive.js";
import { LiveTraceCare } from "../src/tracecare.js";
import type { TkItem } from "../src/tracecare.js";

const T = 1_800_000_000, H = 3600;
const PEOPLE = [{ id: "olga", role: "owner" }, { id: "max", role: "manager" }, { id: "pia", role: "hub" }, { id: "dan", role: "driver" }, { id: "sam", role: "staff" }];
const item = (code: string, qty: number, each: number, more: Partial<TkItem> = {}): TkItem => ({ code, name: `Item ${code}`, qty, each, origin: "", tariff: "", ...more });
function world(weights = [10_000, 10_000], legs = 1) {
  let t = T; const L = new LiveTrace(PEOPLE, () => t), K = new LiveTraceCare(L);
  const send = (ref: string, w = weights): string => L.send({ ref, weights: w, by: "max", legs: Array.from({ length: legs }, (_, i) => ({ mode: "road" as const, carrier: "Own", from: `p${i}`, to: `p${i + 1}`, leave: T + i * 10 * H, arrive: T + (i * 10 + 5) * H, cost: 0, currency: "USD" })) }).id!;
  return { L, K, send, at: (h: number) => { t = T + h * H; }, now: () => t };
}

test("packing: only what was ordered, never too many, short only with a manager's reason", () => {
  const { K, send } = world(), id = send("A-1");
  assert.ok(K.expect(id, [item("pump", 3, 20_000), item("hose", 5, 1_500)], "USD", "pia").ok);
  const pack = (piece: number, code: string, qty: number, lot = "") => K.pack(id, { piece, code, qty, lot, by: "pia" }).why ?? "ok";
  assert.deepEqual([pack(1, "PUMP ", 2, "L7"), pack(1, "valve", 1), pack(2, "pump", 2), pack(2, "pump", 1), pack(3, "hose", 1), pack(2, "hose", 0)], ["ok", "not_ordered", "too_many", "ok", "no_piece", "qty"]);
  assert.deepEqual(K.labels(id), [], "no label before the boxes are shut");
  assert.equal(K.close(id, { by: "pia" }).why, "short");
  assert.equal(K.close(id, { by: "pia", short: "Hoses come next week" }).why, "not_allowed");
  assert.ok(K.close(id, { by: "max", short: "Hoses come next week" }).ok);
  assert.deepEqual([K.packing(id).ready, K.packing(id).short, pack(2, "hose", 1)], [false, "Hoses come next week", "closed"]);
  assert.deepEqual(K.labels(id).map((l) => l.text), ["A-1 1/2", "A-1 2/2"]);
  assert.deepEqual([K.read("A-1 2/2"), K.read("A-1 2/3"), K.read("A-1 0/2")], [{ shipment: id, piece: 2 }, null, null]);
  assert.deepEqual(K.goods(id), { lines: [{ code: "pump", name: "Item pump", qty: 3, origin: "", tariff: "", worth: 60_000 }], total: 60_000, currency: "USD" }, "3 x 20 000; the hoses were not packed");
});

test("a weight that is off says Please check", () => {
  const { K, send } = world([10_000, 400]), id = send("A-2");
  // 5 % of 10 000 g is 500 g; for the 400 g box 5 % is 20 g, so the least of 50 g counts.
  assert.deepEqual([K.weigh(id, 1, 10_500, "pia").check, K.weigh(id, 1, 10_501, "pia").check, K.weigh(id, 2, 450, "pia").check, K.weigh(id, 2, 349, "pia").check], [false, true, false, true]);
  assert.deepEqual(K.packing(id).check, [1, 2]);
});

test("ballot papers from the store to the polling place: seals read, two people, and a seal that differs", () => {
  const { L, K, send, at } = world(), id = send("BOX-9");
  assert.equal(K.close(id, { seals: { 1: "S-100", 2: "s-100" }, two: true, by: "pia" }).why, "seal_twice");
  assert.ok(K.close(id, { seals: { 1: "S-100", 2: "S-101" }, two: true, by: "pia" }).ok);
  assert.equal(L.handOver(id, { pieces: [1, 2], from: "sender", to: "rider", method: "signature", proof_ok: true, t: T, by: "dan" }).why, "check_first", "nobody goes round the check");
  const hand = (from: "sender" | "rider", to: "rider" | "receiver", h: number, seals: Record<number, string>, witness?: string) => K.handOver(id, { pieces: [1, 2], from, to, method: "signature", proof_ok: true, t: T + h * H, by: "dan", seals, ...(witness ? { witness } : {}) });
  assert.deepEqual([hand("sender", "rider", 0, { 1: "S-100" }, "pia").why, hand("sender", "rider", 0, { 1: "S-100", 2: "S-101" }).why, hand("sender", "rider", 0, { 1: "S-100", 2: "S-101" }, "dan").why, hand("sender", "rider", 0, { 1: "S-100", 2: "S-101" }, "ghost").why], ["seal_unread", "second_person", "second_person", "second_person"]);
  assert.deepEqual(hand("sender", "rider", 0, { 1: "s-100", 2: "S-101" }, "pia").differs, []);
  at(3);
  assert.deepEqual(hand("rider", "receiver", 2, { 1: "S-100", 2: "S-777" }, "max").differs, [2], "kept, because the box really moved, and shown");
  assert.deepEqual([L.chain(id).whole, K.boxes.get(id)!.witnesses.map((w) => w.who)], [true, ["pia", "max"]]);
});

test("a border paper must be there before that part starts, or a manager says why not", () => {
  const { L, K, send, at } = world([10_000], 2), id = send("X-1");
  assert.equal(K.needPaper(id, 1, "Invoice for customs", "", "pia").why, "paper_name", "who asks for it is always written");
  assert.ok(K.needPaper(id, 1, "Invoice for customs", "Our customs agent", "pia").ok); assert.ok(K.needPaper(id, 1, "Origin paper", "Our customs agent", "pia").ok);
  at(11); assert.ok(L.leg(id, 0, "left", T, "dan").ok); assert.ok(L.leg(id, 0, "came", T + 5 * H, "dan").ok);
  assert.equal(L.leg(id, 1, "left", T + 10 * H, "dan").why, "paper_missing");
  K.paper(id, 1, "invoice for customs", "inv.pdf", "pia"); assert.deepEqual(K.papersMissing(id, 1), ["Origin paper"]);
  assert.deepEqual([K.goWithout(id, 1, "Sent ahead by email", "pia").why, K.goWithout(id, 1, "", "max").why, K.goWithout(id, 1, "Sent ahead by email", "max").ok, L.leg(id, 1, "left", T + 10 * H, "dan").ok], ["not_allowed", "reason", true, true]);
  assert.equal(K.expect(id, [item("a", 1, 1, { tariff: "84.13" })], "USD", "pia").why, "tariff");
  assert.ok(K.expect(id, [item("a", 1, 1, { tariff: "841370", origin: "RW" })], "USD", "pia").ok);
});

test("a claim: at most what the box was worth, once, in time, approved by someone else, answered by them", () => {
  const { L, K, send, at } = world(), id = send("C-1");
  K.expect(id, [item("pump", 3, 20_000), item("hose", 5, 1_500)], "USD", "pia");
  K.pack(id, { piece: 1, code: "pump", qty: 2, by: "pia" }); K.pack(id, { piece: 2, code: "pump", qty: 1, by: "pia" }); K.pack(id, { piece: 2, code: "hose", qty: 5, by: "pia" }); K.close(id, { seals: { 2: "S-1" }, by: "pia" });
  at(1); K.handOver(id, { pieces: [1, 2], from: "sender", to: "rider", method: "photo", proof_ok: true, t: T, by: "dan", seals: { 2: "S-2" } }); L.problem(id, "damaged", "dan");
  // Box 2: 1 x 20 000 + 5 x 1 500 = 27 500.
  const claim = (amount: number, by = "pia", pieces = [2]) => K.claim(id, { pieces, why: "damaged", amount, to: "Fabrikam Cover", until: T + 48 * H, files: ["photo-1"], by });
  assert.equal(K.worth(id, [2]), 27_500);
  assert.equal(claim(27_501).why, "too_much"); const c = claim(27_500, "max").id!; assert.ok(c); assert.equal(claim(100).why, "claimed");
  assert.deepEqual(K.file(c), { chain_whole: true, gaps: 0, seals_differ: [2], weight_check: [], cold: null, problems: ["damaged"], files: ["photo-1"] });
  assert.deepEqual([K.sent(c, "max").why, K.approve(c, "max").why, K.approve(c, "pia").why, K.approve(c, "olga").ok], ["not_approved", "own", "not_allowed", true]);
  at(49); assert.equal(K.sent(c, "max").why, "too_late"); at(40); assert.ok(K.sent(c, "max").ok);
  const say = (what: "paid" | "part" | "refused", amount: number, evidence = "letter.pdf") => K.answer(c, { what, amount, evidence, by: "max" }).why ?? "ok";
  assert.deepEqual([say("paid", 20_000), say("refused", 1), say("part", 27_500), say("part", 20_000, ""), say("part", 20_000)], ["answer_amount", "answer_amount", "answer_amount", "file", "ok"]);
  assert.equal(K.claims[0]!.state, "answered");
});

test("a recalled lot is found in every box, also after a split and a return, and the numbers add up", () => {
  const { L, K, send, at } = world([1_000, 1_000, 1_000]), ids = ["R-1", "R-2"].map((r) => send(r));
  for (const id of ids) { K.expect(id, [item("milk", 60, 100)], "USD", "pia"); [1, 2, 3].forEach((p) => K.pack(id, { piece: p, code: "milk", qty: 20, lot: p === 3 ? "L9" : "L8", by: "pia" })); K.close(id, { by: "pia" }); }
  at(2); const [a, b] = ids as [string, string], leg = (r: string) => [{ mode: "road" as const, carrier: "Own", from: "p0", to: r, leave: T + 2 * H, arrive: T + 4 * H, cost: 0, currency: "USD" }];
  const split = L.split(a, [2], "R-1B", leg("z"), "max").id!;                                  // box 2 of R-1 goes another way as box 1 of R-1B
  const give = (id: string, p: number) => L.handOver(id, { pieces: [p], from: "sender", to: "receiver", method: "code", proof_ok: true, t: T + H, by: "dan" });
  assert.ok(give(a, 1).ok); assert.ok(give(b, 1).ok); assert.ok(L.comeBack(b, [1], "R-2B", leg("p0"), "max").ok);
  // Lot L8: boxes 1 and 2 of both, 4 x 20 = 80: one delivered, one came back, R-1B's box and R-2's box 2 still on the way.
  const r = K.recall("milk", "l8", "May have gone sour", "max").reach!;
  assert.equal(r.qty, 80); assert.equal([...r.held, ...r.tell, ...r.back].reduce((n, x) => n + x.qty, 0), 80);
  assert.deepEqual([r.held, r.tell, r.back], [[{ shipment: split, piece: 1, qty: 20 }, { shipment: b, piece: 2, qty: 20 }], [{ shipment: a, piece: 1, qty: 20 }], [{ shipment: b, piece: 1, qty: 20 }]]);
  assert.equal(give(split, 1).why, "held_back"); assert.ok(give(b, 3).ok, "lot L9 is not held");
  assert.deepEqual([K.letGo(split, 1, "Tested, it is good", "max").why, K.letGo(split, 1, "Tested, it is good", "pia").why, K.letGo(split, 1, "Tested, it is good", "olga").ok, give(split, 1).ok], ["own", "not_allowed", true, true]);
  assert.equal(K.recall("milk", "L1", "x", "max").why, "not_found"); assert.equal(K.reach("milk").qty, 120);
});
