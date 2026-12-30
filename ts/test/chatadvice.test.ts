import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PaidAdvice } from "../src/chatadvice.js";
import { cdAdvice } from "../src/chatdoors.js";
import { LiveBooking } from "../src/booklive.js";

const T = 29_900_000, HOUR = { adviser: "ama", what: "Fix my fridge (sample)", by: "time" as const, price: 3000, currency: "RWF", minutes: 30, hours: 0, licensed: null }, ASK = { ...HOUR, by: "question" as const, minutes: 0, hours: 24, price: 900 };
const start = (A: PaidAdvice, at = T): string => { const o = A.offer(HOUR).id!, s = A.buy(o, "ben", true, at, { start: T + 60 }).id!; A.partner(s, { ref: `p-${s}`, paid: true, amount: 3000 }, at + 1); return s; };

test("the price and a yes first; nothing starts before the partner confirmed; the same time is never sold twice", () => {
  const A = new PaidAdvice("plus"), o = A.offer(HOUR).id!; assert.equal(new PaidAdvice("free").offer(HOUR).ok, false); for (const bad of [{ price: 0 }, { price: 9.5 }, { minutes: 5 }, { currency: "x" }, { what: " " }]) assert.equal(A.offer({ ...HOUR, ...bad }).ok, false);
  assert.equal(A.buy(o, "ben", false, T, { start: T + 60 }).why, "yes"); assert.equal(A.buy(o, "ama", true, T, { start: T + 60 }).why, "own"); assert.equal(A.buy(o, "kid", true, T, { start: T + 60, child: true }).why, "child"); const s = A.buy(o, "ben", true, T, { start: T + 60 }).id!;
  assert.equal(A.buy(o, "cal", true, T, { start: T + 80 }).why, "taken"); assert.equal(A.arrive(s, "ama", T + 60).ok, false, "not paid yet"); assert.equal(A.partner(s, { ref: "p1", paid: true, amount: 2999 }, T + 2).why, "amount"); assert.equal(A.partner(s, { ref: "p1", paid: true, amount: 3000 }, T + 2).ok, true); assert.equal(A.sales.get(s)!.state, "ready");
  const x = A.buy(o, "cal", true, T, { start: T + 90 }).id!; A.partner(x, { ref: "p2", paid: false, amount: 0 }, T + 3); assert.equal(A.sales.get(x)!.owed, 0); assert.equal(A.buy(o, "dee", true, T, { start: T + 90 }).ok, true, "a payment that failed frees the time");
  A.partner(x, { ref: "p3", paid: true, amount: 3000 }, T + 9); assert.equal(A.sales.get(x)!.owed, 3000, "money that comes after all is owed back whole");
});
test("the clock counts only while both are there, stops with the line, warns and ends by itself", () => {
  const A = new PaidAdvice("max"), s = start(A); assert.equal(A.arrive(s, "eve", T + 60).ok, false); A.arrive(s, "ben", T + 55); A.arrive(s, "ama", T + 57); assert.equal(A.left(s, T + 60), 30, "early minutes are not counted"); assert.equal(A.left(s, T + 70), 20);
  A.away(s, "ben", T + 70); assert.equal(A.left(s, T + 78), 20); A.arrive(s, "ben", T + 78); assert.equal(A.warn(s, T + 92), false); assert.equal(A.warn(s, T + 93), true); A.tick(T + 98); const x = A.sales.get(s)!; assert.deepEqual([x.state, x.used, x.owed], ["done", 30, 0]); assert.equal(A.arrive(s, "ben", T + 99).ok, false, "no minute more without a new yes");
});
test("who does not come, or leaves early, decides what is owed; given back only as the partner says", () => {
  const A = new PaidAdvice("max"), a = start(A); A.arrive(a, "ben", T + 60); A.tick(T + 70); assert.deepEqual([A.sales.get(a)!.why, A.sales.get(a)!.owed], ["adviser_absent", 3000]);
  assert.equal(A.returned(a, "r1", 3001).ok, false); assert.equal(A.returned(a, "r1", 3000).ok, true); assert.equal(A.returned(a, "r1", 3000).ok, true); assert.equal(A.sales.get(a)!.back, 3000, "the same notice twice counts once"); assert.equal(A.returned(a, "r2", 1).ok, false);
  const b = start(A); A.arrive(b, "ama", T + 60); A.tick(T + 71); assert.deepEqual([A.sales.get(b)!.why, A.sales.get(b)!.owed], ["customer_absent", 0]);
  const B = new PaidAdvice("max"), c = start(B); B.arrive(c, "ama", T + 60); B.arrive(c, "ben", T + 60); B.finish(c, "ama", T + 71); assert.equal(B.sales.get(c)!.owed, 1900, "19 of 30 minutes, whole minor units"); const D = new PaidAdvice("max"), d = start(D); D.arrive(d, "ama", T + 60); D.arrive(d, "ben", T + 60); D.finish(d, "ben", T + 71); assert.equal(D.sales.get(d)!.owed, 0);
  const E = new PaidAdvice("max"), e = start(E); E.arrive(e, "ama", T + 58); E.away(e, "ama", T + 59); E.arrive(e, "ben", T + 61); E.tick(T + 119); assert.equal(E.sales.get(e)!.state, "ready"); E.tick(T + 120); assert.equal(E.sales.get(e)!.owed, 3000, "came and left before it began");
  const F = new PaidAdvice("max"), f = start(F); assert.equal(F.cancel(f, "ben", T + 59).ok, true); assert.equal(F.sales.get(f)!.owed, 3000); assert.equal(F.cancel(f, "ben", T + 59).ok, false);
});
test("one question: hidden until it is paid, answered in time or owed back, one clearing up for nothing", () => {
  const A = new PaidAdvice("plus"), o = A.offer(ASK).id!, s = A.buy(o, "ben", true, T, { question: "Why does it leak? (sample)" }).id!; assert.equal(A.buy(o, "ben", true, T, { question: " " }).ok, false); assert.equal(A.question(s, "ama"), null); A.partner(s, { ref: "p", paid: true, amount: 900 }, T + 1); assert.equal(A.question(s, "ama"), "Why does it leak? (sample)"); assert.equal(A.question(s, "eve"), null);
  assert.equal(A.answer(s, "eve", "x", T + 2).ok, false); assert.equal(A.answer(s, "ama", "The hose is loose. (sample)", T + 2).ok, true); assert.equal(A.clearUp(s, "ben", "Which hose? (sample)", T + 3).ok, true); A.tick(T + 3 + 24 * 60); assert.equal(A.sales.get(s)!.owed, 0, "the first answer was given"); assert.equal(A.clearUp(s, "ben", "And?", T + 5000).why, "once");
  const l = A.buy(o, "cal", true, T, { question: "Is it safe? (sample)" }).id!; A.partner(l, { ref: "q", paid: true, amount: 900 }, T); assert.equal(A.answer(l, "ama", "Yes", T + 24 * 60).why, "late"); assert.equal(A.sales.get(l)!.owed, 900);
});
test("law, health, money and tax open only with the lawyer's yes and a checked licence, also at the moment of buying", () => {
  assert.equal(new PaidAdvice("max").offer({ ...HOUR, licensed: "law" }).why, "licence"); let ok = true; const A = new PaidAdvice("max", undefined, (k, who) => ok && k === "law" && who === "ama"); const o = A.offer({ ...HOUR, licensed: "law" }).id!; assert.ok(o); assert.equal(A.offer({ ...HOUR, licensed: "health" }).ok, false); ok = false; assert.equal(A.buy(o, "ben", true, T, { start: T + 60 }).why, "licence");
});
test("joined with LynkBooking: its calendar holds the time, and a time lost before the payment is owed back", () => {
  let t = T * 60, n = 0; const B = new LiveBooking([{ id: "o", role: "owner" }], () => t, { code: () => `C${++n}`, digest: (c) => `d${c}` }), pl = B.addPlace("Desk", "Africa/Kigali", "o").id!, u = B.addUnit({ place: pl, name: "Ama", kind: "person", by: "o" }).id!, sv = B.addService({ place: pl, name: "Advice", way: "time", kind: "appointment", price: 0, currency: "RWF", minutes: 30, needs: [[u]], by: "o" });
  assert.ok(sv.ok, sv.why); const A = new PaidAdvice("max", cdAdvice(B, (m) => (m === 30 ? sv.id! : null), () => u)), o = A.offer(HOUR).id!, s = A.buy(o, "ben", true, T, { start: T + 60 }).id!; assert.equal(A.buy(o, "cal", true, T, { start: T + 75 }).why, "taken"); A.partner(s, { ref: "p", paid: true, amount: 3000 }, T + 1); assert.equal(B.bookings[0]!.state, "confirmed");
  A.cancel(s, "ben", T + 2); assert.equal(B.bookings[0]!.state, "cancelled"); const l = A.buy(o, "cal", true, T + 2, { start: T + 60 }).id!; t += 11 * 60; A.partner(l, { ref: "p2", paid: true, amount: 3000 }, T + 13); assert.deepEqual([A.sales.get(l)!.why, A.sales.get(l)!.owed], ["taken", 3000]);
});

test("the phone and the cloud agree on every step of 160 sales", () => {
  type V = { offer: { price: number; minutes: number; hours: number; by: "time" | "question"; currency: string }; steps: [string, (string | number | boolean)[], number, string][]; end: unknown[] };
  const all = (JSON.parse(readFileSync(new URL("../../../contract/vectors/chat-world.v1.json", import.meta.url).pathname, "utf8")) as { advice: V[] }).advice; assert.equal(all.length, 160); const ends = new Set<string>();
  all.forEach((v, i) => {
    const A = new PaidAdvice("max"), o = A.offer({ ...HOUR, ...v.offer, licensed: null }).id!, s = A.buy(o, "ben", true, 30_000_000, { start: 30_000_060, question: "Why? (sample)" }).id!, x = A.sales.get(s)!;
    for (const [k, a, at, why] of v.steps) { const w = a[0] as string, r = k === "partner" ? A.partner(s, { ref: w, paid: a[1] as boolean, amount: a[2] as number }, at) : k === "returned" ? A.returned(s, w, a[1] as number) : k === "arrive" ? A.arrive(s, w, at) : k === "finish" ? A.finish(s, w, at) : k === "answer" ? A.answer(s, w, a[1] as string, at) : k === "clear_up" ? A.clearUp(s, w, a[1] as string, at) : k === "cancel" ? A.cancel(s, w, at) : k === "away" ? A.away(s, w, at) : A.tick(at); assert.equal(r?.why ?? "", why, `${i} ${k} ${w} ${at}`); }
    assert.deepEqual([x.state, x.used, x.owed, x.back, x.why, x.answer, x.cleared], v.end, String(i)); ends.add(`${x.state} ${x.why}`);
  });
  assert.ok(ends.size >= 8, [...ends].join(", "));
});
