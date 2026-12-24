/** LynkTrace beyond the business's own walls (section 7B; catalog/shipping.v1.json network, share, last_mile, fixes, tender): sample
 *  company Contoso Medical, invented carriers. Every expected figure is worked by hand beside it. Hours are 3 600 s. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveTrace } from "../src/tracelive.js";
import { LiveTraceWide, twOneSlip } from "../src/tracewide.js";

const T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600, DIG = "a".repeat(64);
const PEOPLE = [{ id: "olga", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dan", role: "dispatcher" }, { id: "dee", role: "driver" }, { id: "RoadCo", role: "carrier" }, { id: "SkyCo", role: "carrier" }, { id: "SlowCo", role: "carrier" }];
const leg = (carrier: string, from: string, to: string, leave: number, arrive: number, cost = 0) => ({ mode: "road" as const, carrier, from, to, leave: T + leave * H, arrive: T + arrive * H, cost, currency: "USD" });
function world() { let t = T; const l = new LiveTrace(PEOPLE, () => t), w = new LiveTraceWide(l, (_, c) => c === "K7M4P2"); return { l, w, at: (h: number) => { t = T + h * H; } }; }

test("a carrier reports only its own shipments, in the words agreed; an unknown word waits for a person", () => {
  const { l, w, at } = world(), a = l.send({ ref: "CM-1001", weights: [900], legs: [leg("RoadCo", "shop", "home", 0, 5)], by: "johnny" }).id!;
  l.send({ ref: "CM-2002", weights: [900], legs: [leg("SkyCo", "shop", "home", 0, 5)], by: "johnny" });
  assert.equal(w.join("RoadCo", { COLLECTED: "picked_up" }, "dan").why, "not_allowed");
  assert.equal(w.join("dee", { X: "picked_up" }, "olga").why, "not_a_carrier");
  assert.ok(w.join("RoadCo", { COLLECTED: "picked_up" }, "olga").ok);
  at(1);
  const say = (id: string, word: string, ref = "CM-1001", h = 1) => w.report({ id, carrier: "RoadCo", ref, piece: 1, word, t: T + h * H });
  assert.ok(say("1", "COLLECTED").ok); assert.ok(say("1", "COLLECTED").ok);
  assert.equal(l.get(a)!.scans.length, 1, "the same report twice changes nothing");
  assert.equal(say("2", "COLLECTED", "CM-2002").why, "no_shipment", "not theirs reads the same as not there");
  assert.equal(say("2", "COLLECTED", "CM-9").why, "no_shipment");
  assert.equal(say("3", "DEPOT IN").held, true);
  assert.equal(l.get(a)!.scans.length, 1, "it moves nothing");
  assert.equal(w.settle("RoadCo:3", "at_hub", "dan").why, "not_allowed");
  assert.ok(w.settle("RoadCo:3", "at_hub", "johnny").ok); assert.equal(w.settle("RoadCo:3", null, "johnny").why, "nothing_waiting");
  assert.equal(l.get(a)!.scans.at(-1)!.step, "at_hub");
  at(2); assert.equal(say("4", "DEPOT IN", "CM-1001", 2).held, undefined, "the word is agreed from now on");
  assert.equal(say("5", "constructor", "CM-1001", 2).held, true, "a word of the machine itself is only an unknown word");
  // straight to the engine, a carrier still reaches only its own legs
  assert.equal(l.scan(a, { id: "x", piece: 1, step: "at_hub", t: T, by: "SkyCo" }).why, "not_allowed");
  assert.equal(l.leg(a, 0, "left", T, "SkyCo").why, "not_allowed"); assert.ok(l.leg(a, 0, "left", T, "RoadCo").ok);
  assert.ok(w.unplug("RoadCo", "olga").ok); assert.equal(say("6", "COLLECTED").why, "not_joined");
});

test("one shipment or lane is shown for a set time, without carrier, price or place", () => {
  const { l, w, at } = world(), a = l.send({ ref: "CM-1", weights: [500, 500], legs: [leg("RoadCo", "shop", "clinic", 0, 5, 900)], by: "johnny" }).id!;
  l.send({ ref: "CM-2", weights: [500], legs: [leg("RoadCo", "shop", "clinic", 0, 6)], by: "johnny" }); l.send({ ref: "CM-3", weights: [500], legs: [leg("RoadCo", "shop", "elsewhere", 0, 6)], by: "johnny" });
  const S = { what: { from: "shop", to: "clinic" }, to: "City clinic", days: 2, digest: DIG, by: "dan" };
  assert.equal(w.share({ ...S, by: "dee" }).why, "not_allowed"); assert.equal(w.share({ ...S, days: 31 }).why, "days"); assert.equal(w.share({ ...S, digest: "secret" }).why, "digest");
  const id = w.share(S).id!; assert.equal(w.share(S).why, "digest", "one digest, one share");
  const seen = w.openShare(DIG)!;
  assert.deepEqual(seen.map((x) => x.ref), ["CM-1", "CM-2"]);
  assert.deepEqual(Object.keys(seen[0]!).sort(), ["arrive", "delivered", "early", "late", "pieces", "problem", "ref", "step"]);
  assert.ok(!JSON.stringify(seen).includes("RoadCo") && !JSON.stringify(seen).includes("900"));
  l.problem(a, "weather", "dee"); assert.equal(w.openShare(DIG)![0]!.problem, true);
  l.handOver(a, { pieces: [1, 2], from: "sender", to: "receiver", method: "code", proof_ok: true, t: T, by: "dee" });
  assert.deepEqual(w.openShare(DIG)!.map((x) => x.ref), ["CM-2"], "what arrived leaves the lane");
  assert.equal(w.shares[0]!.opened.length, 3, "every opening is written down");
  at(48); assert.equal(w.openShare(DIG), null, "2 days of 24 h are over");
  w.share({ ...S, digest: "b".repeat(64) }); assert.ok(w.openShare("b".repeat(64))); assert.ok(w.stopShare("s2", "johnny").ok); assert.equal(w.openShare("b".repeat(64)), null);
  assert.equal(w.stopShare(id, "dee").why, "not_allowed");
});

test("the receiver picks a window with room, before two hours to go, and moves it three times at most", () => {
  const { l, w, at } = world(), mk = (ref: string) => l.send({ ref, weights: [500], legs: [leg("Own", "shop", "home", 0, 3)], by: "johnny" }).id!, a = mk("A"), b = mk("B");
  const win = (from: number, room = 1) => w.offerWindow({ from: T + from * H, to: T + (from + 2) * H, room, by: "dan" }).id!;
  assert.equal(w.offerWindow({ from: T, to: T + H, room: 1, by: "dan" }).why, "times");
  const early = win(1), w1 = win(6), w2 = win(10), w3 = win(14), w4 = win(18), w5 = win(22);
  assert.equal(w.pick(a, early).why, "not_offered", "1 to 3 h: the goods come at 3 h and the choice closed 2 h before");
  assert.ok(w.pick(a, w1).ok); assert.equal(w.pick(b, w1).why, "not_offered", "its one place is taken");
  assert.ok(w.pick(a, w1).ok, "the same window again is no move");
  assert.ok(w.pick(a, w2).ok); assert.ok(w.pick(b, w1).ok, "the place is free again");
  assert.ok(w.pick(a, w3).ok); assert.ok(w.pick(a, w4).ok); assert.equal(w.pick(a, w5).why, "moved_enough");
  at(4.5); assert.equal(w.pick(b, w5).why, "too_late", "6 h less 2 h is 4 h");
});

test("three visits with nobody home leave the pickup point or the way back; the code locks after five wrong ones", () => {
  const { l, w, at } = world(), a = l.send({ ref: "A", weights: [500], legs: [leg("Own", "shop", "home", 0, 3)], by: "johnny" }).id!;
  const ids = [6, 30, 54, 78].map((h) => w.offerWindow({ from: T + h * H, to: T + (h + 2) * H, room: 5, by: "dan" }).id!);
  w.pick(a, ids[0]!); at(7);
  assert.deepEqual(w.missed(a, "dee").offer, ["new_time", "pickup_point", "return_to_sender"]);
  assert.equal(w.missed(a, "dee").why, "already_open", "one visit is one miss");
  assert.ok(w.pick(a, ids[1]!).ok); assert.equal(w.visits[0]!.moves, 0, "a visit missed is not a move"); assert.equal(l.get(a)!.issues[0]!.next, "new_time");
  at(31); w.missed(a, "dee"); w.pick(a, ids[2]!); at(55);
  assert.deepEqual(w.missed(a, "dee").offer, ["pickup_point", "return_to_sender"]);
  assert.equal(w.pick(a, ids[3]!).why, "no_more_visits");
  l.handOver(a, { pieces: [1], from: "sender", to: "pickup_point", method: "code", proof_ok: false, t: T + 55 * H, by: "dee" });
  const D = { pieces: [1], from: "pickup_point" as const, by: "dee" };
  assert.deepEqual([4, 3, 2, 1, 0].map(() => w.deliver(a, { ...D, code: "0" }).left), [4, 3, 2, 1, 0]);
  assert.equal(w.deliver(a, { ...D, code: "K7M4P2" }).why, "code_locked"); assert.equal(w.unlock(a, "dee").why, "not_allowed"); assert.ok(w.unlock(a, "johnny").ok);
  assert.ok(w.deliver(a, { ...D, code: "K7M4P2" }).ok); assert.equal(l.receiverView(a)!.step, "delivered"); assert.equal(l.chain(a).whole, true);
});

test("a wrong number is corrected only when one number is one slip away, and only once a person says yes", () => {
  assert.ok(twOneSlip("1234", "1243") && twOneSlip("1234", "124") && twOneSlip("1234", "1934") && twOneSlip("123", "1234") && twOneSlip("", "1"));
  assert.ok(!twOneSlip("1234", "1234") && !twOneSlip("1234", "4321") && !twOneSlip("1234", "12") && !twOneSlip("1234", "2143"));
  const { l, w, at } = world(), a = l.send({ ref: "CM-4417", weights: [500, 500], legs: [leg("Own", "shop", "home", 0, 3)], by: "johnny" }).id!;
  l.send({ ref: "CM-8850", weights: [500], legs: [leg("Own", "shop", "home", 0, 3)], by: "johnny" });
  assert.equal(w.nearest("CM-9999"), null); const f = w.wrongNumber("CM-4471")!;
  assert.equal(f.suggest, "CM-4417"); assert.equal(w.known("CM-4471"), null, "a draft changes nothing");
  assert.equal(w.answerFix(f.id, true, "dee").why, "not_allowed"); w.answerFix(f.id, true, "dan"); assert.equal(w.known("CM-4471"), "CM-4417"); assert.equal(w.known("CM-8850"), "CM-8850");
  l.send({ ref: "CM-4418", weights: [500], legs: [leg("Own", "shop", "home", 0, 3)], by: "johnny" });
  assert.equal(w.nearest("CM-441"), null, "two are near: a guess is never made");
  at(1); l.scan(a, { id: "1", piece: 1, step: "at_hub", place: "hub-1", t: T + H, by: "dee" }); l.leg(a, 0, "left", T, "dee");
  assert.deepEqual(w.look().map((x) => [x.what, x.piece, x.now, x.suggest]), [["scan_missing", 2, "hub-1", null]]); assert.equal(w.look().length, 0, "drafted once");
  at(27); assert.equal(w.look().length, 0, "due at 3 h: 24 h of quiet end at 27 h"); at(27.5); assert.deepEqual(w.look().map((x) => x.what), ["no_word"]);
});

test("carriers are asked for a price, a person books, and only the carrier's yes makes it so", () => {
  const { l, w, at } = world();
  for (const c of ["RoadCo", "SkyCo", "SlowCo"]) w.join(c, { P: "picked_up" }, "olga");
  // five finished legs of RoadCo, four on time: 4 of 5 is 8 000 basis points
  for (let i = 0; i < 5; i++) { const id = l.send({ ref: `H${i}`, weights: [1_000], legs: [leg("RoadCo", "shop", "clinic", 0, i ? 3 : 1, 100)], by: "johnny" }).id!; at(2); l.leg(id, 0, "left", T, "RoadCo"); l.leg(id, 0, "came", T + 2 * H, "RoadCo"); at(0); }
  const s = l.send({ ref: "BIG", weights: [40_000], legs: [leg("Own", "shop", "port", 10, 20), leg("Own", "port", "clinic", 22, 30)], by: "johnny" }).id!;
  const Q = { shipment: s, leg: 0, carriers: ["RoadCo", "SkyCo", "SlowCo"], until: T + 5 * H, by: "dan" };
  assert.equal(w.ask({ ...Q, until: T + 11 * H }).why, "time", "never after it should leave"); const id = w.ask(Q).id!; assert.equal(w.ask(Q).why, "already_asked");
  const o = (carrier: string, price: number, arrive: number, currency = "USD") => w.offer(id, { carrier, price, currency, arrive: T + arrive * H });
  assert.ok(o("RoadCo", 52_000, 20).ok); assert.ok(o("RoadCo", 48_000, 21).ok); assert.ok(o("SkyCo", 45_000, 24).ok); assert.ok(o("SlowCo", 100, 21, "RWF").ok); assert.equal(o("RoadCo", 1.5, 21).why, "offer");
  assert.deepEqual(w.compare(id, "johnny")!.map((g) => [g.currency, g.offers.map((x) => [x.carrier, x.price, x.on_time_bp])]), [["RWF", [["SlowCo", 100, null]]], ["USD", [["SkyCo", 45_000, null], ["RoadCo", 48_000, 8_000]]]]);
  assert.equal(w.compare(id, "dan"), null, "costs are for the owner, a manager or the accountant");
  at(5); assert.equal(o("SkyCo", 1, 21).why, "closed");
  assert.equal(w.book(id, "SkyCo", "dan").why, "not_allowed"); assert.ok(w.book(id, "SkyCo", "johnny").ok); assert.equal(l.get(s)!.legs[0]!.carrier, "Own", "not yet");
  assert.equal(w.answered(id, "SkyCo", true).why, "misses_next_leg", "24 h, and the next leg leaves at 22 h"); assert.ok(w.answered(id, "SkyCo", false).ok);
  assert.equal(w.book(id, "SkyCo", "johnny").why, "said_no"); w.book(id, "RoadCo", "johnny"); assert.ok(w.answered(id, "RoadCo", true).ok); assert.ok(w.answered(id, "RoadCo", true).ok); assert.equal(w.answered(id, "RoadCo", false).why, "already_said");
  const L = l.get(s)!.legs[0]!; assert.deepEqual([L.carrier, L.cost, L.arrive], ["RoadCo", 48_000, T + 21 * H]); assert.equal(w.book(id, "SkyCo", "johnny").why, "already_booked");
});

test("a carrier's own tracking page: a secure address, their number, and never for the receiver", () => {
  let t = 1_800_000_000; const L = new LiveTrace([{ id: "o", role: "owner" }, { id: "d", role: "driver" }, { id: "RoadCo", role: "carrier" }], () => t), W = new LiveTraceWide(L);
  const id = L.send({ ref: "A 1", weights: [1000], by: "o", legs: [{ mode: "road", carrier: "RoadCo", from: "a", to: "b", leave: t, arrive: t + 60, cost: 0, currency: "USD" }] }).id!;
  assert.equal(W.setPage("RoadCo", "https://roadco.example/t/{ref}", "o").why, "not_joined"); W.join("RoadCo", { GO: "picked_up" }, "o");
  for (const bad of ["http://roadco.example/{ref}", "https://roadco.example/track", "javascript:alert(1)//{ref}", "https://roadco.example/{ref}/{ref}", "https://roadco/{ref}", "https://x@roadco.example/{ref}", "https://roadco.example/\"{ref}"]) assert.equal(W.setPage("RoadCo", bad, "o").why, "page", bad);
  assert.equal(W.setPage("RoadCo", "https://roadco.example/t/{ref}", "d").why, "not_allowed"); assert.equal(W.theirPage(id, 0), null);
  assert.ok(W.setPage("RoadCo", "https://roadco.example/t/{ref}?a=1", "o").ok); assert.equal(W.theirPage(id, 0), "https://roadco.example/t/A%201?a=1");
  assert.equal(W.setNumber(id, 0, "RC<1>", "o").why, "number"); assert.ok(W.setNumber(id, 0, "RC/47", "o").ok); assert.equal(W.theirPage(id, 0), "https://roadco.example/t/RC%2F47?a=1");
  W.join("RoadCo", { GONE: "picked_up" }, "o"); assert.ok(W.theirPage(id, 0), "new words keep the page"); assert.ok(!JSON.stringify(L.receiverView(id)).includes("roadco"));
  W.unplug("RoadCo", "o"); assert.equal(W.theirPage(id, 0), null); t++;
});
