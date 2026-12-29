/** LynkBooking's engine on the page and in the cloud give the same answer to every act (contract/vectors/bookings.v1.json, made from core/bookings.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LiveBooking } from "../src/booklive.js";
import type { BkAsk, BkSource, BkUnit } from "../src/booklive.js";

type Args = unknown[]; interface Step { t: number; do: string; args: Args; out: unknown; all?: unknown[] }
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/bookings.v1.json", import.meta.url).pathname, "utf8")) as { people: Record<string, string>; cases: { zone: string; steps: Step[] }[] };
const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x));
for (const [n, c] of V.cases.entries()) test(`every act in ${c.zone}`, () => {
  let t = 0, code = 0; const L = new LiveBooking(Object.entries(V.people).map(([id, role]) => ({ id, role })), () => t, { code: () => `C${++code}`, digest: (x) => `d:${x}` }), S = (a: unknown): string => a as string, N = (a: unknown): number => a as number;
  const DO: Record<string, (a: Args) => unknown> = {
    add_place: (a) => L.addPlace(S(a[0]), S(a[1]), S(a[2])), add_unit: (a) => L.addUnit({ place: S(a[0]), name: S(a[1]), kind: a[2] as BkUnit["kind"], by: S(a[3]), fits: N(a[4]), hours: a[5] as BkUnit["hours"] }),
    add_service: (a) => L.addService({ by: S(a[0]), place: S(a[1]), name: S(a[2]), way: a[3] as "time", kind: a[4] as "appointment", price: N(a[5]), currency: S(a[6]), ...(a[7] as object) }),
    add_session: (a) => L.addSession({ by: S(a[0]), service: S(a[1]), from: N(a[2]), ...(a[3] === null ? {} : { minutes: N(a[3]) }), room: N(a[4]), ...(a[5] ? { seats: a[5] as string[] } : {}) }), block: (a) => L.block({ by: S(a[0]), unit: S(a[1]), from: N(a[2]), to: N(a[3]), why: S(a[4]), ...(a[5] ? { outside: S(a[5]) } : {}) }),
    hold: (a) => L.hold(S(a[0]), a[1] as BkAsk, { customer: S(a[2]), source: a[3] as BkSource, first: !!a[4], ...(a[5] === null ? {} : { for_s: N(a[5]) }) }), book: (a) => L.book(S(a[0])), paid: (a) => L.paid(S(a[0]), N(a[1]), S(a[2])), refunded: (a) => L.refunded(S(a[0]), N(a[1]), S(a[2])), answer: (a) => L.answer(S(a[0]), !!a[1], S(a[2])),
    call_off: (a) => L.callOff(S(a[0]), S(a[1])), cancel: (a) => L.cancel(S(a[0]), a[1] as "customer", S(a[2])), change: (a) => L.change(S(a[0]), a[1] as BkAsk, S(a[2])), tip: (a) => L.tip(S(a[0]), N(a[1]), S(a[2])), no_show: (a) => L.noShow(S(a[0]), S(a[1])), dispute: (a) => L.dispute(S(a[0]), S(a[1])), settle: (a) => L.settle(S(a[0]), !!a[1], S(a[2])), tick: () => L.tick(), wait: (a) => L.wait(S(a[0]), a[1] as BkAsk, S(a[2])), leave_wait: (a) => L.leaveWait(S(a[0]), S(a[1])),
    coming: (a) => L.coming(S(a[0]), S(a[1])), door: (a) => L.door(S(a[0]), S(a[1]), S(a[2])), self_in: (a) => L.selfIn(S(a[0]), S(a[1])), pass_on: (a) => L.passOn(S(a[0]), S(a[1]), S(a[2]), N(a[3])), keep: (a) => L.keep(S(a[0]), S(a[1])), name_hold: (a) => L.nameHold(S(a[0]), S(a[1])), to_units: (a) => L.toUnits(S(a[0]), a[1] as string[], S(a[2])),
    join: (a) => L.join(a[0] as Parameters<LiveBooking["join"]>[0]), settle_clash: (a) => L.settleClash(S(a[0]), a[1] as "cancel", S(a[2])), free: (a) => L.free(S(a[0]), S(a[1]), N(a[2])), day: (a) => L.day(S(a[0]), S(a[1]), S(a[2])), left: (a) => L.left(S(a[0])),
  };
  c.steps.forEach((s, i) => {
    t = s.t; assert.deepEqual(plain(DO[s.do]!(structuredClone(s.args)) ?? null), s.out, `case ${n}, step ${i}: ${s.do} ${JSON.stringify(s.args)}`);
    if (s.all) assert.deepEqual(plain(L.bookings.map((b) => ({ ...L.statusFor(b.id), owed_back: b.owed_back, units: b.units }))), s.all, `case ${n}, step ${i}: all bookings`);
  });
});
