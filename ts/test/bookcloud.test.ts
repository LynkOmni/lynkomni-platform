/** LynkBooking's customer page against the cloud (ts/src/bookcloud.ts): the calls and the answers are those of services/bookings.py (contract/vectors/booking-door.v1.json). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BookCloud } from "../src/bookcloud.js";
import type { BdAnswer } from "../src/bookcloud.js";
import { LiveBooking } from "../src/booklive.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/booking-door.v1.json", import.meta.url).pathname, "utf8")) as { business: string; t: number; services: { cut: string; yoga: string }; session: string; steps: { t: number; op: string; a: object; out: BdAnswer }[] };
const H = 3600, cut = `${V.business}.${V.services.cut}`, yoga = `${V.business}.${V.services.yoga}`, session = `${V.business}.${V.session}`;
function page(): { C: BookCloud; B: LiveBooking; why: string[]; codes: Map<string, string>; left: () => number } {
  const l = V.steps.slice(0, V.steps.findIndex((x) => x.op === "shelf")), why: string[] = [], codes = new Map<string, string>(), B = new LiveBooking([], () => V.t, { code: () => { throw new Error("no code is made on the page"); }, digest: (c) => c }); let k = 0;
  const C = new BookCloud(async (m, op, a) => { const n = l.findIndex((x) => x.op === op), s = l[n]!; assert.ok(n >= 0 && n < 2, `${op} is not what comes next`); l.splice(n, 1); assert.equal(m, V.business); assert.deepEqual(JSON.parse(JSON.stringify(a)), s.a, op); return structuredClone(s.out); }, { me: "me", after: () => undefined, refused: (w) => why.push(w), code: (b, c) => void codes.set(b, c), key: () => `k${++k}` }, B);
  return { C, B, why, codes, left: () => l.length };
}
test("looking, holding, booking, moving, a time that is gone, paying and cancelling, all as the cloud says", async () => {
  const { C, B, why, codes, left } = page(); assert.ok(await C.open(V.business)); const day = "2026-12-09", free = (): number[] => B.free(cut, day, 1);
  assert.ok(!free().includes(V.t + 30 * H) && free().includes(V.t + 32 * H)); assert.equal(B.left(session).room, 1); const q = B.quote(cut, { start: V.t + 32 * H, guests: 1 }); assert.ok(typeof q !== "string" && q.total === 5000);
  const id = await C.hold(cut, { start: V.t + 32 * H, guests: 1 }); assert.ok(id); assert.equal(B.get(id!)!.state, "held"); assert.ok((await C.own_step("book", id!))?.ok); assert.equal(B.get(id!)!.state, "confirmed"); assert.equal(codes.get(id!), "CODE000003");
  assert.ok(await C.own_step("change", id!, { ask: { start: V.t + 33 * H, guests: 1 } })); assert.equal(B.get(id!)!.from, V.t + 33 * H); assert.equal(codes.get(id!), "CODE000004"); assert.ok(free().includes(V.t + 32 * H));
  assert.equal(await C.hold(cut, { start: V.t + 30 * H, guests: 1 }), null); assert.deepEqual(why, ["full"]);
  const y = await C.hold(yoga, { session, guests: 1 }); assert.equal(B.left(session).room, 0); const p = await C.pay(y!); assert.equal(p!.code, "PAYCODE"); assert.deepEqual(p!.parts, [{ who: "1", amount: 1500, paid: false }]); assert.deepEqual(C.parts.get(y!), p!.parts);
  assert.ok(await C.own_step("cancel", id!)); assert.equal(B.get(id!)!.state, "cancelled"); assert.equal(left(), 0); assert.ok(!JSON.stringify(B.bookings).includes("cu2"));
});
test("without a connection nothing is held or booked, what was shown stays, and the same try later is one place", async () => {
  const keys: string[] = []; let on = true, n = 0; const B = new LiveBooking([], () => V.t, { code: () => "", digest: (c) => c }), why: string[] = [];
  const C = new BookCloud(async (_, op, a) => { if (op === "hold") keys.push(a["key"] as string); if (!on) throw new Error("no net"); return structuredClone(op === "hold" ? V.steps.find((x) => x.op === "hold")!.out : V.steps.find((x) => x.op === op)!.out); }, { me: "me", after: () => undefined, refused: (w) => why.push(w), code: () => undefined, key: () => `t${++n}` }, B);
  await C.open(V.business); const was = B.services.length, a = { start: V.t + 32 * H, guests: 1 }; on = false; assert.equal(await C.hold(cut, a), null); assert.deepEqual(why, ["offline"]); assert.equal(B.services.length, was); assert.equal(B.bookings.filter((b) => b.customer === "me").length, 0); on = true; assert.ok(await C.hold(cut, a)); assert.deepEqual(keys, ["t1", "t1"]);
});
test("a second press while the cloud thinks does nothing", async () => { let calls = 0; const B = new LiveBooking([], () => V.t, { code: () => "", digest: (c) => c }), C = new BookCloud(async (_, op) => { calls += Number(op === "hold"); return structuredClone(V.steps.find((x) => x.op === op)!.out); }, { me: "me", after: () => undefined, refused: () => undefined, code: () => undefined }, B); await C.open(V.business); const a = { start: V.t + 32 * H, guests: 1 }; await Promise.all([C.hold(cut, a), C.hold(cut, a)]); assert.equal(calls, 1); });
