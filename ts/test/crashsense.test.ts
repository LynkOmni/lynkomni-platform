/** "Are you OK?" after a crash (LynkSentry; catalog/protection.v1.json crash). Every figure is worked by hand beside it. Readings come
 *  five a second; 1 000 is the earth's own pull. The readings are made up for the test, not from a real crash. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { LiveKnock } from "../src/crashsense.js";
import type { KnAsk } from "../src/crashsense.js";
import { LiveSentry } from "../src/sentrylive.js";
import { mlCrash } from "../src/movelinks.js";

const S = 1_000;
function phone(link = { up: true }) {
  let t = 0; const sentry = new LiveSentry([{ id: "olga", role: "owner" }, { id: "ann", role: "driver" }], () => Math.floor(t / 1000)), rings: number[] = [];
  const raise = (a: KnAsk): boolean => link.up && mlCrash(sentry, { id: a.id, about: "ann", t: Math.floor(a.t / 1000), answered_ok: false }).ok;
  const k = new LiveKnock({ raise, ring: (l) => { rings.push(l); }, fine: (a) => { const i = sentry.incidents.find((x) => x.alarms.some((y) => y.id === `crash:${a.id}`)); return link.up && !!i && sentry.heard(i.id, "ann").ok; } }); k.turn(true);
  const run = (seconds: number, speed: number | null, pull = 1_000): void => { for (let i = 0; i < seconds * 5; i++) { t += 200; k.read({ t, pull, speed_mms: speed }); } };
  const knock = (pull: number, speed: number | null): void => { t += 200; k.read({ t, pull, speed_mms: speed }); };
  const wait = (seconds: number): void => { for (let i = 0; i < seconds; i++) { t += S; k.tick(t); } };
  return { k, sentry, rings, run, knock, wait, now: () => t };
}

test("50 km an hour, a hard knock, standing still: it asks, and silence for a minute calls for help", () => {
  const p = phone(); p.run(20, 13_900); p.knock(6_000, 13_900); p.run(6, 0); const a = p.k.now_asking!; assert.ok(a); assert.equal(a.until - a.t, 65_000, "five seconds to be sure it stands, then sixty to answer");
  p.wait(58); assert.equal(p.sentry.incidents.length, 0, "a little time is left"); p.wait(2); const i = p.sentry.incidents[0]!; assert.deepEqual([i.kind, i.level, i.about], ["crash", "urgent", "ann"]); assert.ok(p.rings.length > 50); p.wait(60); assert.equal(p.sentry.incidents.length, 1, "once");
  assert.ok(p.k.fineAfterAll(p.now())); assert.equal(i.steps.at(-1)!.what, "safe"); assert.equal(i.closed, null, "a person still closes it"); assert.equal(p.k.fineAfterAll(p.now()), false);
});
test("I am fine tells nobody; I need help does not wait", () => {
  const p = phone(); p.run(20, 13_900); p.knock(6_000, 13_900); p.run(6, 0); p.wait(10); p.k.answer(p.now(), true); p.wait(120); assert.equal(p.sentry.incidents.length, 0);
  const q = phone(); q.run(20, 13_900); q.knock(6_000, 13_900); q.run(6, 0); q.k.answer(q.now(), false); assert.equal(q.sentry.incidents.length, 1); assert.equal(q.k.answer(q.now(), true), null);
});
test("a pothole, a dropped phone, a slammed door and a parked car ask nothing", () => {
  const a = phone(); a.run(20, 13_900); a.knock(6_000, 13_900); a.run(40, 13_000); assert.equal(a.k.asks.length, 0, "it drove on"); a.run(5, 0); assert.equal(a.k.asks.length, 0, "and stopped at a light much later");
  const b = phone(); b.run(20, 13_900); b.knock(100, 13_900); b.knock(100, 13_900); b.knock(9_000, 13_900); b.run(10, 0); assert.equal(b.k.asks.length, 0, "0.4 seconds without any pull: it fell");
  const c = phone(); c.run(20, 0); c.knock(9_000, 0); c.run(10, 0); assert.equal(c.k.asks.length, 0, "it was not driving"); const d = phone(); d.run(20, 6_000); d.knock(9_000, 6_000); d.run(10, 0); assert.equal(d.k.asks.length, 0, "22 km an hour is under the line of 25");
  const e = phone(); e.run(20, 13_900); e.knock(3_900, 13_900); e.run(10, 0); assert.equal(e.k.asks.length, 0, "hard braking");
});
test("with no internet the call waits on the phone and goes as soon as there is a link; said fine before that, nothing goes", () => {
  const link = { up: false }, p = phone(link); p.run(20, 13_900); p.knock(6_000, 13_900); p.run(6, 0); p.wait(70); assert.equal(p.k.asks[0]!.what, "silent"); assert.equal(p.k.asks[0]!.gone, false); assert.equal(p.sentry.incidents.length, 0); link.up = true; p.wait(1); assert.equal(p.sentry.incidents.length, 1); assert.equal(p.k.asks[0]!.gone, true);
  const l2 = { up: false }, q = phone(l2); q.run(20, 13_900); q.knock(6_000, 13_900); q.run(6, 0); q.wait(70); assert.ok(q.k.fineAfterAll(q.now())); l2.up = true; q.wait(5); assert.equal(q.sentry.incidents.length, 0);
});
test("switched off it feels nothing; a pause ends by itself and lasts two hours at most", () => {
  const p = phone(); p.k.turn(false); p.run(20, 13_900); p.knock(6_000, 13_900); p.run(6, 0); assert.equal(p.k.asks.length, 0); p.k.turn(true); assert.equal(p.k.pause(p.now(), 121), false); assert.ok(p.k.pause(p.now(), 1)); p.run(20, 13_900); p.knock(6_000, 13_900); p.run(6, 0); assert.equal(p.k.asks.length, 0);
  p.run(60, 13_900); p.knock(6_000, 13_900); p.run(6, 0); assert.equal(p.k.asks.length, 1); p.knock(8_000, 0); p.run(6, 0); assert.equal(p.k.asks.length, 1, "the same crash");
});

test("the cases the phone apps are held to are current (tools/crash_vectors.mjs)", () => {
  assert.match(execFileSync(process.execPath, [new URL("../../../tools/crash_vectors.mjs", import.meta.url).pathname, "--check"], { encoding: "utf8" }), /current/);
});
