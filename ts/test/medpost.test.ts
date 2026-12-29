/** The letters on the devices (ts/src/medpost.ts). The cloud here is a small stand-in; the real one is behind tests/test_health_door.py.
 *  Every expected figure is worked by hand beside it (TST-001). */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveCoverDesk } from "../src/medcover.js";
import type { MedLetter } from "../src/meddoor.js";
import { LiveMedPost, MedCoverPost, MedPlacePost, MedSupplyPost } from "../src/medpost.js";
import type { MedPostDoor } from "../src/medpost.js";
import { LiveSupplyDesk } from "../src/medsupply.js";

const ok = <X extends { ok: boolean }>(x: X): Extract<X, { ok: true }> => { assert.ok(x.ok, JSON.stringify(x)); return x as Extract<X, { ok: true }>; };
const why = (x: { ok: boolean; why?: string }): string | undefined => { assert.equal(x.ok, false, "it should have been refused"); return x.why; };
const DAY = 86_400, T = 100 * DAY;

/** One cloud, seen by each side through its own door. */
function cloud() {
  const c = { n: 0, on: true, lost: false, no: null as null | ((what: string, id: string) => string | null), letters: [] as MedLetter[], runs: [] as { ref: string; place: string; claims: string[]; cents: number; by: string; released: string | null; state: "prepared" | "released" | "paid" | "failed" }[], calls: [] as string[] };
  const net = (what: string, id: string): void => { if (!c.on) throw new TypeError("fetch failed"); c.calls.push(`${what} ${id}`); const w = c.no?.(what, id); if (w) throw new Error(w); }, gone = (): void => { if (c.lost) { c.lost = false; throw new TypeError("the answer was lost"); } };
  const step = (l: MedLetter, state: string, by: string | null, d: Record<string, unknown>): void => { l.state = state; l.n = ++c.n; l.history.push({ state, at: T, by, d: structuredClone(d) }); };
  const door = (me: string): MedPostDoor => ({
    async inbox(_by, after) { net("inbox", me); const l = c.letters.filter((x) => (x.from === me || x.to === me) && x.n > after); return { letters: structuredClone(l), at: Math.max(after, ...l.map((x) => x.n)) }; },
    async send(_by, kind, to, body) { net("send", String(body.id)); const old = c.letters.find((x) => x.kind === kind && x.id === body.id && x.from === me); if (!old) { const l: MedLetter = { n: 0, kind, id: String(body.id), from: me, to, state: "", body: structuredClone(body), history: [] }; c.letters.push(l); step(l, kind === "claim" ? "sent" : kind === "approval" ? "asked" : "ordered", null, {}); } gone(); return { state: "x", again: !!old }; },
    async answer(by, kind, id, other, to, d = {}) { net(to, id); const l = c.letters.find((x) => x.kind === kind && x.id === id && (x.from === other || x.to === other))!; if (l.state !== to) step(l, to, by, d); gone(); return { state: to, again: false }; },
    async recall(by, batch, item, reason) { net("recall", batch); const to = new Set(c.letters.filter((l) => l.kind === "supply" && l.to === me && l.history.some((h) => ((h.d.batches ?? []) as { batch: string }[]).some((b) => b.batch === batch))).map((l) => l.from)); for (const p of to) { const l: MedLetter = { n: 0, kind: "recall", id: batch, from: me, to: p, state: "", body: { id: batch, batch, item, why: reason }, history: [] }; c.letters.push(l); step(l, "called", by, {}); } return [...to]; },
    async payPrepare(by, place) { net("prepare", place); const l = c.letters.filter((x) => x.kind === "claim" && x.from === place && x.state === "approved"), r = { ref: `HP-${c.runs.length + 1}`, claims: l.map((x) => x.id), cents: l.reduce((a, x) => a + Number(x.history.at(-1)!.d.pays), 0) }; c.runs.push({ ...r, place, by, released: null, state: "prepared" }); return r; },
    async payRelease(by, ref) { net("release", ref); const r = c.runs.find((x) => x.ref === ref)!; r.released = by; r.state = "released"; },
    async payRuns() { net("runs", me); return structuredClone(c.runs); },
  });
  return { c, door, step };
}
const TEAM = [{ id: "alma", insurer: "ins", role: "claims" }, { id: "alex", insurer: "ins", role: "senior" }, { id: "sue", insurer: "ins", role: "senior" }, { id: "pat", insurer: "ins", role: "payments" }] as const;
/** The plan pays 80% of a visit; `limit` cents a year. */
function cover(limit = 100_000) {
  const k = cloud(), D = new LiveCoverDesk(TEAM, () => 100); ok(D.plan("alex", { insurer: "ins", id: "std", pays_bp: { C1: 8_000 }, needs_yes: [], limit_cents: limit })); ok(D.L.issue("alex", { insurer: "ins", member: "M1", plan: "std", from: 0, paid_to: 400, grace: 10 }));
  const P = new LiveMedPost("ins", k.door("ins"), (by) => TEAM.find((x) => x.id === by)?.role ?? "", () => k.c.on), desk = new MedCoverPost(D, P, k.door("ins")), place = new MedPlacePost(new LiveMedPost("north", k.door("north"), () => "billing", () => k.c.on));
  const both = async (): Promise<void> => { await place.P.round("rex"); await P.round("alma"); desk.sync(); await place.P.round("rex"); };
  const claim = (id: string, cents: number, day = 100): void => { place.claim("rex", "ins", { id, member: "M1", code: "C1", day, cents }); };
  return { ...k, D, P, desk, place, both, claim };
}

test("a decision shows only when the cloud has it, and until then it waits and says so", async () => {
  const { c, D, P, desk, place, both, claim } = cover(); claim("K1", 5_000); assert.ok(place.P.waits("claim", "K1")); await both(); assert.equal(place.P.waits("claim", "K1"), undefined);
  assert.equal(D.todo("ins").length, 1); assert.equal(why(desk.decide("pat", "K1", "approved")), "role"); ok(desk.decide("alma", "K1", "approved"));
  assert.equal(D.L.claims.get("K1")!.state, "sent", "nothing is done yet"); assert.equal(D.log.filter((x) => x.kind === "claim_approved").length, 0); assert.equal(P.waits("claim", "K1")!.fail, null); assert.equal(why(desk.decide("alma", "K1", "refused", { why: "x" })), "unknown", "one step at a time");
  await both(); assert.deepEqual([D.L.claims.get("K1")!.state, D.L.claims.get("K1")!.pays, D.L.claims.get("K1")!.by], ["approved", 4_000, "alma"]); assert.equal(place.P.letter("claim", "K1")!.state, "approved"); assert.equal(c.letters.length, 1);
});
test("without internet steps go later in their order, and a lost answer writes nothing twice", async () => {
  const { c, place, both, claim, D, desk } = cover(); c.on = false; claim("K1", 1_000); claim("K1", 1_000); claim("K2", 2_000); await place.P.round("rex"); assert.equal(place.P.steps().length, 2); assert.equal(c.letters.length, 0);
  const kept = place.P.keep(); c.on = true; c.lost = true; const again = new MedPlacePost(new LiveMedPost("north", cloudDoor(c, "north"), () => "billing", () => c.on, kept)); await again.P.round("rex"); assert.equal(again.P.steps().length, 2, "a restart keeps them"); await again.P.round("rex"); assert.equal(again.P.steps().length, 0); assert.deepEqual(c.letters.map((l) => l.id), ["K1", "K2"]);
  place.P.drop("claim|K1|ins"); place.P.drop("claim|K2|ins"); await both(); c.on = false; ok(desk.decide("alma", "K1", "approved")); await both(); assert.equal(D.L.claims.get("K1")!.state, "sent"); c.on = true; await both(); assert.equal(D.L.claims.get("K1")!.state, "approved");
});
const cloudDoor = (c: ReturnType<typeof cloud>["c"], me: string): MedPostDoor => { const k = cloud(); Object.defineProperty(k, "c", { value: c }); return { ...k.door(me), async send(_by, kind, to, body) { const old = c.letters.find((x) => x.id === body.id); if (!old) c.letters.push({ n: ++c.n, kind, id: String(body.id), from: me, to, state: "sent", body, history: [{ state: "sent", at: T, by: null, d: {} }] }); if (c.lost) { c.lost = false; throw new TypeError("the answer was lost"); } return { state: "sent", again: !!old }; }, async inbox(_by, after) { return { letters: structuredClone(c.letters.filter((l) => l.n > after)), at: c.n }; } }; };
test("a refusal keeps its reason and stops only that letter", async () => {
  const { c, place, claim } = cover(); c.no = (w, id) => (w === "send" && id === "K1" ? "licence" : null); claim("K1", 1_000); claim("K2", 1_000); await place.P.round("rex"); assert.equal(place.P.waits("claim", "K1")!.fail, "licence"); assert.deepEqual(c.letters.map((l) => l.id), ["K2"]);
  const n = c.calls.length; await place.P.round("rex"); assert.ok(!c.calls.slice(n).some((x) => x === "send K1"), "never tried again by itself"); c.no = (w, id) => (w === "send" && id === "K1" ? "ours" : null); place.P.again("claim|K1|ins"); claim("K3", 1_000); await place.P.round("rex"); assert.deepEqual(place.P.steps().map((x) => [x.key, x.fail]), [["claim|K1|ins", null]], "our own failure holds back only its own letter"); c.no = null; await place.P.round("rex"); assert.equal(place.P.steps().length, 0);
});
test("two answers that both wait never pass the yearly limit together", async () => {
  const { c, D, desk, both, claim } = cover(5_000); claim("K1", 5_000); claim("K2", 5_000); await both(); c.on = false;
  ok(desk.decide("alma", "K1", "approved"));                                                              // 80% of 5 000 is 4 000 of the 5 000 that are left
  assert.equal(why(desk.decide("alma", "K2", "approved")), "over_the_limit"); ok(desk.decide("alma", "K2", "part_approved", { pays: 1_000, why: "The rest of the year" })); c.on = true; await both(); assert.deepEqual(["K1", "K2"].map((k) => D.L.claims.get(k)!.pays), [4_000, 1_000]);
});
test("a question, an appeal to somebody else, and money only with the internet and two people", async () => {
  const { c, D, desk, place, both, claim, step } = cover(); claim("K1", 5_000); await both(); ok(desk.decide("alex", "K1", "asked", { why: "Which day?" })); await both(); assert.equal(why(place.mend("rex", "K1", " ")), "reason"); ok(place.mend("rex", "K1", "The 9th")); await both(); assert.equal(D.L.claims.get("K1")!.times, 2);
  ok(desk.decide("alex", "K1", "refused", { why: "Too late" })); await both(); ok(place.appeal("rex", "K1", "It was in time")); await both(); assert.deepEqual(D.openAppeals("ins").map((a) => a.why), ["It was in time"]); assert.equal(why(desk.settleAppeal("alex", "K1", "approved", "x")), "another_person"); assert.equal(D.openAppeals("ins").length, 1, "the try changed nothing");
  ok(desk.settleAppeal("sue", "K1", "approved", "In time")); await both(); assert.equal(D.L.claims.get("K1")!.pays, 4_000); assert.equal(D.openAppeals("ins").length, 0);
  c.on = false; assert.equal(why(await desk.prepare("pat", "north")), "offline"); c.on = true; ok(await desk.prepare("pat", "north")); const run = [...D.runs.values()][0]!; assert.deepEqual([run.id, run.cents, run.state], ["HP-1", 4_000, "prepared"]); assert.equal(why(await desk.release("pat", "HP-1")), "another_person"); ok(await desk.release("alex", "HP-1")); assert.equal(D.runs.get("HP-1")!.state, "released"); assert.equal(D.L.claims.get("K1")!.state, "approved");
  c.runs[0]!.state = "paid"; step(c.letters[0]!, "paid", null, {}); await both(); ok(await desk.pays("pat")); assert.equal(D.L.claims.get("K1")!.state, "paid"); assert.equal(D.report("ins", 0).paid, 4_000);
});
test("the insurer's own rule, and an approval before treatment", async () => {
  const { D, desk, place, both, claim } = cover(); ok(D.rule("alex", "ins", ["C1"], 3_000)); claim("K1", 2_000); claim("K2", 9_000, 99); await both(); assert.deepEqual(desk.runRule(), { yes: ["K1"], left: 1 }); assert.deepEqual(desk.runRule(), { yes: [], left: 1 }); await both(); assert.equal(D.L.claims.get("K1")!.by, "alex");
  assert.equal(place.approval("ama", "ins", { id: "A1", member: "M1", code: "C1", cents: 100, emergency: true }).treat_now, true); await both(); assert.equal(D.waitingApprovals("ins").length, 1); assert.equal(why(desk.answerApproval("pat", "A1", true)), "role"); assert.equal(why(desk.answerApproval("alma", "A1", false)), "reason"); ok(desk.answerApproval("alma", "A1", true)); assert.equal(D.waitingApprovals("ins").length, 1); await both(); assert.equal(D.waitingApprovals("ins").length, 0);
});

function supply() {
  const k = cloud(), items = new Map([["para", { item: "para", cents: 20, cold: false, controlled: false }]]), places = new Map([["north", { place: "north", licence_to: 900, controlled_to: null, min_days: 0 }]]);
  const team = [{ id: "tom", supplier: "sup", role: "orders" }, { id: "nils", supplier: "sup", role: "warehouse" }, { id: "vera", supplier: "sup", role: "senior" }] as const, D = new LiveSupplyDesk("sup", team, items, places, () => 100); ok(D.receive("nils", { batch: "B1", item: "para", qty: 100, expiry: 500 }));
  const P = new LiveMedPost("sup", k.door("sup"), (by) => team.find((x) => x.id === by)?.role ?? "", () => k.c.on), desk = new MedSupplyPost(D, P), place = new MedPlacePost(new LiveMedPost("north", k.door("north"), () => "pharmacist", () => k.c.on));
  const both = async (): Promise<void> => { await place.P.round("pia"); await P.round("vera"); desk.sync(); await place.P.round("pia"); }; return { ...k, D, P, desk, place, both };
}
test("an order goes the whole way: promised, packed, sent, counted, answered and ordered again", async () => {
  const { D, desk, place, both } = supply(); place.order("pia", "sup", "O1", [{ item: "para", qty: 70 }]); place.order("pia", "sup", "O2", [{ item: "para", qty: 60 }]); place.order("pia", "sup", "O3", [{ item: "gold", qty: 1 }]); await both(); assert.deepEqual(D.todo().map((x) => x.order.id), ["O1", "O2"]); assert.deepEqual([...desk.odd], [["O3", "item"]]);
  assert.equal(why(desk.accept("nils", "O1", 102)), "role"); ok(desk.accept("tom", "O1", 102)); assert.equal(D.L.orders.get("O1")!.state, "ordered"); assert.equal(why(desk.accept("tom", "O2", 102)), "not_enough", "70 of the 100 are promised in an answer that still waits");
  await both(); assert.equal(D.L.orders.get("O1")!.state, "accepted"); ok(D.pack("nils", "O1", ["B1"])); ok(desk.send("nils", "O1")); assert.equal(D.L.orders.get("O1")!.state, "accepted"); await both(); assert.equal(D.L.orders.get("O1")!.state, "sent"); assert.deepEqual(place.sent("O1"), [{ item: "para", batch: "B1", qty: 70, expiry: 500 }]);
  assert.equal(why(place.arrive("pia", "O1", {})), "count_all"); ok(place.arrive("pia", "O1", { B1: { counted: 68, damaged: 3 } })); await both(); assert.deepEqual(D.problemsOf("O1").map((p) => [p.kind, p.qty]), [["short", 2], ["damaged", 3]]);
  assert.equal(ok(desk.answer("tom", "O1/B1/short", "send_again")).left, 1); assert.equal(ok(desk.answer("tom", "O1/B1/damaged", "send_again")).left, 0); assert.equal(D.openProblems().length, 2, "until the cloud has it"); await both(); assert.equal(D.openProblems().length, 0);
  const more = place.toOrderAgain("O1"); assert.deepEqual(more, { id: "O1-R", lines: [{ item: "para", qty: 5 }] }); place.order("pia", "sup", more!.id, more!.lines); assert.equal(place.toOrderAgain("O1"), null, "never twice"); await both(); assert.equal(D.todo().some((x) => x.order.id === "O1-R"), true);
});
test("a recall holds the batch at once, also without internet, and stays open until every place has answered", async () => {
  const { c, D, desk, place, both } = supply(); place.order("pia", "sup", "O1", [{ item: "para", qty: 70 }]); await both(); ok(desk.accept("tom", "O1", 102)); await both(); ok(D.pack("nils", "O1", ["B1"])); ok(desk.send("nils", "O1")); await both();
  c.on = false; assert.equal(why(desk.recall("nils", "B1", "x")), "role"); ok(desk.recall("vera", "B1", "Wrong label")); assert.equal(D.shelf.get("B1")!.hold, "recall"); await both(); assert.equal(place.recalls().length, 0); c.on = true; await both(); assert.deepEqual(place.recalls(), [{ supplier: "sup", batch: "B1", item: "para", why: "Wrong label" }]);
  assert.deepEqual(D.recalls()[0]!.waiting, ["north"]); assert.equal(D.notices.length, 1, "one notice for one place"); ok(place.kept("pia", "B1", 12)); assert.equal(place.recalls().length, 0); await both(); assert.deepEqual([D.recalls()[0]!.waiting, D.notices[0]!.kept, D.notices[0]!.sent], [[], 12, 70]);
});
