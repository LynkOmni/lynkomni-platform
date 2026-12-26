/** A desk on the live bookings (ts/src/deskcloud.ts): what it sends and what comes back are those of services/bookings.py (contract/vectors/booking-desk.v1.json). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BookHouse } from "../src/bookhouse.js";
import { DeskCloud } from "../src/deskcloud.js";
import type { BdAnswer } from "../src/bookcloud.js";
import type { DkAct } from "../src/deskcloud.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/booking-desk.v1.json", import.meta.url).pathname, "utf8")) as { business: string; t: number; place: string; unit: string; service: string; guest_code: string; people: Record<string, string>; sold: string; clash: string; steps: { t: number; op: string; a: { list?: DkAct[] }; out: BdAnswer }[] };
const H = 3600, people = Object.entries(V.people).map(([id, role]) => ({ id, role })), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 3));
function desk(steps = [...V.steps], kept: string | null = null) {
  const w = { now: V.t, on: true, box: kept, no: [] as string[], k: 0, c: 0, sent: 0 };
  const D = new DeskCloud(V.business, people, () => `DESK${String(++w.c).padStart(6, "0")}`, async (op, a) => { if (!w.on) throw new Error("no net"); const s = steps.shift()!; try { assert.equal(op, s.op); assert.deepEqual(JSON.parse(JSON.stringify(a)), s.a); } catch (e) { console.error(e); throw e; } w.sent++; return structuredClone(s.out); }, { now: () => w.now, after: () => undefined, refused: (op, why) => w.no.push(`${op}:${why}`), keep: (s) => { w.box = s; }, kept: () => w.box, key: () => `k${++w.k}` });
  D.book.by = "dee"; return { D, B: D.book, w, steps };
}
test("a morning without internet: sold, paid, let in, moved and blocked at the desk, and the cloud agrees with each", async () => {
  const { D, B, w, steps } = desk(); assert.ok(await D.flush()); w.on = false; const at = (h: number, m = 0): number => V.t + h * H + m * 60, ask = (h: number) => ({ start: at(h), guests: 1 });
  w.now = at(0, 10); const a = B.hold(V.service, ask(4), { customer: "Rosa Diaz", source: "front_desk" }).id!; assert.equal(D.waits, 0, "nothing is sold while it is only looked at"); assert.ok(B.paid(a, 5000, "cash:1").code);
  w.now = at(0, 11); assert.equal(B.door(V.guest_code.toLowerCase(), V.place, "dee").answer, "ok", "a ticket the cloud gave is known here without internet"); assert.equal(B.door(V.guest_code, V.place, "dee").answer, "used");
  w.now = at(0, 12); assert.equal(B.change(a, { start: at(5) }, "dee").code, "DESK000002"); w.now = at(0, 13); assert.ok(B.book(B.hold(V.service, ask(6), { customer: "Bo Li", source: "front_desk" }).id!).code); w.now = at(0, 14); assert.ok(B.block({ unit: V.unit, from: at(9), to: at(10), why: "break", by: "max" }).ok);
  await rest(); assert.equal(D.waits, 6); assert.ok(D.waiting(a)); assert.equal(steps.length, V.steps.length - 1); w.on = true; w.now = at(3); assert.ok(await D.flush()); assert.equal(D.waits, 0); assert.equal(w.box, null); assert.deepEqual(w.no, ["sell:clash"]);
  assert.equal(B.get(a)!.id, V.sold, "the page may go on with the name it had"); assert.ok(!D.waiting(a)); assert.equal(B.get(V.clash)!.clash, "full"); assert.equal(B.get(V.clash)!.customer, "Bo Li");
  B.settleClash(V.clash, { move: { start: at(7) } }, "max"); await rest(); assert.equal(B.get(V.clash)!.clash, null); w.now = at(3, 1); assert.equal(B.arrive(a, V.place, "dee").answer, "ok"); await rest(); assert.equal(B.get(a)!.state, "checked_in"); assert.equal(steps.length, 2);
});
test("what waited is still there after a restart, and is sent once in its order", async () => {
  const one = desk(); await one.D.flush(); one.w.on = false; one.w.now = V.t + 600; one.B.paid(one.B.hold(V.service, { start: V.t + 4 * H, guests: 1 }, { customer: "Rosa Diaz", source: "front_desk" }).id!, 5000, "cash:1"); await rest();
  const sent: string[] = [], D = new DeskCloud(V.business, people, () => "", async (op, a) => { if (op === "acts") { const l = a["list"] as DkAct[]; sent.push(...l.map((x) => x.op)); return { ok: true, done: l.map((x) => ({ key: x.key, ok: true, why: null, id: "b1", clash: false })) }; } return structuredClone(V.steps[0]!.out); }, { now: () => V.t, after: () => undefined, refused: () => undefined, kept: () => one.w.box });
  assert.equal(D.waits, 2); await D.flush(); assert.deepEqual(sent, ["sell", "cash"]); assert.equal(D.waits, 0);
});
test("the cloud takes something back: the desk is told why and shows what is true", async () => {
  const D = new DeskCloud(V.business, people, () => "X", async (op, a) => op === "acts" ? { ok: true, done: (a["list"] as DkAct[]).map((x) => ({ key: x.key, ok: false, why: "not_allowed", id: null, clash: false })) } : structuredClone(V.steps[0]!.out), { now: () => V.t, after: () => undefined, refused: (o, y) => no.push(`${o}:${y}`) }), no: string[] = [];
  await D.flush(); D.book.block({ unit: V.unit, from: V.t + 9 * H, to: V.t + 10 * H, why: "", by: "max" }); assert.equal(D.book.busy.length, 1); await rest(); assert.deepEqual(no, ["block:not_allowed"]); assert.equal(D.book.busy.length, 0);
});
test("a front desk device on it sells and lets in, and leaves the booking events to the cloud", async () => {
  const { D, w } = desk(); await D.flush(); w.on = false; w.now = V.t + 600; const said: string[] = [], h = new BookHouse(() => w.now, "UTC", "USD", { code: () => "", digest: (x) => x }, people, (e) => said.push(e.type), false, { B: D.book, place: V.place });
  const o = h.offers(1).find((x) => x.from === V.t + 4 * H)!, r = h.walkIn(o.key, 1, "Rosa Diaz", false); assert.ok(r.ok && r.code); assert.ok(h.cash(r.id!, false).ok); const guest = D.book.bookings.find((b) => b.customer === "cu1")!; assert.equal(h.arrive(guest.id, "dee", false).answer, "ok"); assert.deepEqual(said, ["PaymentRecorded"]); assert.deepEqual(D.jobs.map((j) => j.op), ["sell", "cash", "door"]);
});
test("a pass and a gift at the desk without internet: each pays for a place once, and the cloud agrees with what is left", async () => {
  const { D, B, w, steps } = desk(V.steps.slice(-3)), X = D.plus, q = V.t + 4 * H; assert.ok(await D.flush()); w.on = false; w.now = q; w.k = Number((V.steps.at(-2)!.a.list![0] as DkAct).key.slice(1)) - 1; w.c = 4;
  const ps = X.sellPass({ name: "Ten cuts", services: [V.service], uses: 10, days: 90, price: 40000, currency: "USD", customer: "Rosa Diaz", by: "dee" }).id!; assert.ok(X.passPaid(ps, 40000, "cash:ps1").ok);
  const place = (h: number, customer: string): string => B.hold(V.service, { start: V.t + h * H, guests: 1 }, { customer, source: "front_desk" }).id!; const a = place(28, "Rosa Diaz"); assert.ok(X.usePass(a, ps).code); assert.equal(X.usesLeft(ps), 9);
  const g = X.gift({ amount: 8000, currency: "USD", days: 365, code: "gift-0001" }).id!; assert.ok(X.giftPaid(g, 8000, "cash:gf2").ok); const b = place(30, "Bo Li"); assert.equal(X.useGift(b, "GIFT 0001", "GIFT0002").rest, 3000, "80.00 less 50.00");
  assert.ok(X.setRules(V.service, { notice_s: 7200 }, "max").ok); await rest(); assert.equal(D.waits, 9); w.on = true; assert.ok(await D.flush()); assert.equal(steps.length, 0); assert.deepEqual(w.no, []);
  assert.equal(X.passes.length, 1); assert.equal(X.usesLeft(X.passes[0]!.id), 9); assert.deepEqual(X.gifts.map((x) => [x.amount, !!x.used]), [[8000, true], [3000, false]]); assert.equal(X.rules.get(V.service)!.notice_s, 7200); assert.equal(B.hold(V.service, { start: q + H, guests: 1 }, { customer: "x", source: "front_desk" }).why, "too_soon");
});
