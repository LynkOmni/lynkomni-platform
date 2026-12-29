/** When a shared mailbox is open, who is on duty, and how long people wait for their answer. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FileSql } from "../hosts/node/store.js";
import { Mailbox, type Arrival } from "../src/mailbox.js";
import { clockOf, dueAfter, nextDuty, onDuty, openBetween, NO_CLOCK, type Clock } from "../src/rota.js";
import { toParcel, NO_PROOF, type Parcel } from "../src/parcel.js";
import type { Draft } from "../src/build.js";
import { mail, T0, who } from "./help.js";
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, Z = "Africa/Douala", at = (d: number, h: number, m = 0): number => Date.UTC(2026, 11, 28 + d, h - 1, m);   // Monday 28 December 2026, on the clock of Douala
const CLOCK: Clock = { on: true, within: 240, week: [null, ...Array.from({ length: 5 }, () => ({ from: 480, to: 1020 })), null], shut: [Date.UTC(2027, 0, 1)], turns: false, shifts: [{ person: "ama", days: [1, 2, 3], from: 480, to: 780 }, { person: "kofi", days: [1, 2, 3, 4, 5], from: 720, to: 1020 }, { person: "lena", days: [5], from: 1320, to: 360 }] };

test("the time runs only while the mailbox is open: nights, weekends and closed days don't count", () => {
  assert.equal(dueAfter(CLOCK, at(0, 9), 240, Z), at(0, 13)); assert.equal(dueAfter(CLOCK, at(0, 15), 240, Z), at(1, 10), "two hours today and two tomorrow"); assert.equal(dueAfter(CLOCK, at(0, 20), 240, Z), at(1, 12)); assert.equal(dueAfter(CLOCK, at(0, 13), 240, Z), at(0, 17), "exactly at closing time");
  assert.equal(dueAfter(CLOCK, at(3, 16), 240, Z), at(7, 11), "New Year's Day is closed and the weekend too"); assert.equal(openBetween(CLOCK, at(3, 16), at(7, 11), Z), 240); assert.equal(openBetween(CLOCK, at(0, 18), at(1, 7), Z), 0);
  const spring = { ...CLOCK, week: Array.from({ length: 7 }, () => ({ from: 0, to: 1440 })), shut: [] }; assert.equal(openBetween(spring, Date.UTC(2027, 2, 27, 23), Date.UTC(2027, 2, 28, 22), "Europe/Berlin"), 23 * 60, "the day on which the clocks go forward has 23 hours");
  assert.equal(dueAfter({ ...CLOCK, week: Array(7).fill(null) }, at(0, 9), 60, Z) > at(300, 0), true, "never open is never due");
});
test("who is on duty now and who comes next, also through the night", () => {
  assert.deepEqual(onDuty(CLOCK, at(0, 9), Z), ["ama"]); assert.deepEqual(onDuty(CLOCK, at(0, 12, 30), Z), ["ama", "kofi"]); assert.deepEqual(onDuty(CLOCK, at(0, 17), Z), []); assert.deepEqual(onDuty(CLOCK, at(4, 23), Z), ["lena"]); assert.deepEqual(onDuty(CLOCK, at(5, 5), Z), ["lena"], "her night of Friday ends on Saturday"); assert.deepEqual(onDuty(CLOCK, at(5, 6), Z), []);
  assert.equal(nextDuty(CLOCK, at(0, 18), Z), at(1, 8)); assert.equal(nextDuty(CLOCK, at(5, 6), Z), at(7, 8)); assert.equal(nextDuty(NO_CLOCK, at(0, 9), Z), null);
});
test("what can't work is refused with its reason", () => {
  const no = (x: Partial<Clock>, code: string): void => { assert.throws(() => clockOf({ ...CLOCK, ...x }), { code }); };
  no({ within: 0 }, "time_wrong"); no({ within: 1.5 }, "time_wrong"); no({ week: Array(7).fill(null) }, "never_open"); no({ week: [null] }, "time_wrong"); no({ week: [{ from: 600, to: 600 }, null, null, null, null, null, null] }, "time_wrong"); no({ shifts: [{ person: "ama", days: [], from: 1, to: 2 }] }, "day_missing"); no({ shifts: [{ person: "", days: [1], from: 1, to: 2 }] }, "person_unknown"); no({ shifts: [{ person: "ama", days: [1], from: 5, to: 5 }] }, "time_wrong");
  assert.deepEqual(clockOf({ ...CLOCK, shut: [Date.UTC(2027, 0, 1, 15), Date.UTC(2027, 0, 1)] }).shut, [Date.UTC(2027, 0, 1)]); assert.equal(clockOf({ ...NO_CLOCK, week: Array(7).fill(null) }).on, false, "switched off it may be closed all week");
});

const HELP = "help@x.example", how = (now: number, x: Partial<Arrival> = {}): Arrival => ({ wroteTo: HELP, steps: [], path: [], up: "", answered: false, bill: false, mine: [HELP], now, ...x });
const parcel = async (d: Partial<Draft> & { from: Draft["from"] }, now: number): Promise<Parcel> => { const p = (await toParcel(mail({ to: [who(HELP)], ...d }), d.from.address, NO_PROOF, now)).parcel; return { ...p, raw: `co/t/main/raw/${p.family}` }; };
const shared = (c: Clock = CLOCK): Mailbox => { const b = new Mailbox(new FileSql(":memory:"), "help"); b.setZone(Z); b.setClock(c, T0); return b; };
const came = async (b: Mailbox, n: number, now: number, o: Partial<Draft> = {}): Promise<number> => { const p = await parcel({ from: who(`c${n}@y.example`, `Client ${n}`), subject: `Q${n}`, mid: `q${n}.${now}@y`, ...o }, now); b.deliver(p, how(now)); return b.thread(b.list("inbox", { limit: 200 }).rows.find((r) => r.subject === `Q${n}`)?.thread ?? 0)[0]?.thread ?? 0; };
const rings = (b: Mailbox, now: number): { key: string; people?: string[] }[] => b.jobs(now).filter((j) => (j.kind === "ring" && String(j.key).startsWith("clock:")) || j.kind === "alert").map((j) => ({ key: String(j.key), ...(j.data["people"] ? { people: j.data["people"] as string[] } : {}) }));

test("a conversation waits from the first email nobody has answered until an answer goes out or it is put away", async () => {
  const b = shared(), t1 = at(0, 9); await came(b, 1, t1); await came(b, 2, t1 + HOUR); await came(b, 3, t1 + 2 * HOUR); await came(b, 9, t1, { more: [["Auto-Submitted", "auto-replied"]] });
  let w = b.waitingList(t1 + 3 * HOUR); assert.deepEqual(w.rows.map((r) => [r.subject, r.waited, r.left]), [["Q1", 180, 60], ["Q2", 120, 120], ["Q3", 60, 180]]); assert.equal(w.late, 0);
  b.keepOwn({ ...await parcel({ from: who(HELP), to: [who("c1@y.example")], subject: "Re: Q1", mid: "a1@x", refs: [`q1.${t1}@y`] }, t1 + 3 * HOUR) }, t1 + 3 * HOUR); b.act({ threads: [w.rows[1]!.thread] }, "archive", { now: t1 + 3 * HOUR });
  w = b.waitingList(at(0, 16)); assert.deepEqual(w.rows.map((r) => [r.subject, r.left]), [["Q3", -60]]); assert.equal(w.late, 1); assert.deepEqual(w.kept, { answered: 1, late: 0, usual: 180 });
  b.setClock({ ...CLOCK, within: 480 }, at(0, 16)); assert.equal(b.waitOf(w.rows[0]!.thread, at(0, 16))!.left, 180, "new times count for those who wait already"); b.setClock({ ...CLOCK, on: false }, at(0, 16)); assert.equal(b.waitingList(at(0, 16)).count, 0);
  b.setClock(CLOCK, at(0, 16)); assert.deepEqual(b.waitingList(at(0, 16)).rows.map((r) => [r.subject, r.since]), [["Q3", at(0, 11)]], "switched on later it finds who waits already");
});
test("help is called when a quarter is left and once more when it is over, each once, and only those on duty hear it", async () => {
  const b = shared(); await came(b, 1, at(0, 9)); assert.deepEqual(rings(b, at(0, 9)).map((r) => r.people), [["ama"]]); assert.equal(b.nextWake()! <= at(0, 12), true); b.tick(at(0, 12)); b.tick(at(0, 12, 5)); assert.deepEqual(rings(b, at(0, 12, 5)).filter((r) => r.key.startsWith("clock:")).map((r) => [r.key.split(":").pop(), r.people]), [["soon", ["ama", "kofi"]]]);
  b.tick(at(0, 13)); b.tick(at(0, 14)); assert.deepEqual(rings(b, at(0, 14)).filter((r) => r.key.startsWith("clock:")).map((r) => [r.key.split(":").pop(), r.people]), [["soon", ["ama", "kofi"]], ["late", undefined]], "when it is over everybody hears it");
  const n = shared(); await came(n, 1, at(0, 20)); assert.deepEqual(rings(n, at(1, 7, 59)), []); assert.deepEqual(rings(n, at(1, 8)).map((r) => r.people), [["ama"]], "an email in the evening waits for the first who works");
});
test("new conversations go to the person on duty who has the fewest, and to the next one who comes when nobody works", async () => {
  const b = shared({ ...CLOCK, turns: true }); for (let i = 1; i <= 4; i++) await came(b, i, at(0, 12, 30) + i * MIN); const g = b.waitingList(at(0, 13)).rows.map((r) => r.given?.person); assert.deepEqual(g, ["ama", "kofi", "ama", "kofi"]);
  await came(b, 5, at(0, 19)); assert.equal(b.waitingList(at(0, 19)).rows.find((r) => r.subject === "Q5")!.given, null); assert.equal(b.nextWake()! <= at(1, 8), true); b.tick(at(1, 8)); assert.equal(b.waitingList(at(1, 8)).rows.find((r) => r.subject === "Q5")!.given?.person, "ama");
  b.leftHere("ama"); assert.deepEqual(b.clock(at(1, 8)).clock.shifts.map((s) => s.person), ["kofi", "lena"], "who leaves the mailbox leaves the shifts too");
});
