/** Who may open which door, minute by minute; only the lock's own answer opens it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveProperty } from "../src/propertylive.js";
import { LiveUpkeep } from "../src/propertycare.js";
import { LiveAhead } from "../src/propertyahead.js";
import { LiveDoors } from "../src/propertydoors.js";

const at = (s: string): number => Date.parse(`${s}:00Z`) / 1000;
const make = () => {
  const c = { now: at("2026-01-05T09:00"), says: "open" as "open" | "refused" | null, slow: 0 }, day = (): string => new Date(c.now * 1000).toISOString().slice(0, 10);
  const H = new LiveProperty([["own", "owner"], ["man", "manager"], ["acc", "accountant"], ["car", "caretaker"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "owner" })), day, () => null), K = new LiveUpkeep(H, () => c.now), A = new LiveAhead(H, () => c.now);
  const p = H.addPlace("man", { name: "River House", kind: "building", currency: "USD", country: "XX", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01", fee_bp: 0, keep: 0, cost_limit: 0 }).id!, u = (name: string): string => H.addUnit("man", { place: p, name, kind: "home", area: 0 }).id!, a1 = u("A1"), a2 = u("A2");
  const l = H.write("man", { unit: a1, tenants: ["tom"], kind: "home", from: "2026-01-01", to: "2026-02-28", rent: 1000, every: "month", align: "start", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: { kinds: ["percent"], told_days: 60, months_between: 12, cap_bp: 500 }, late: null, words: "Standard" }).id!; H.agree(l, "own"); H.sign(l, "tom", H.hash(H.lease(l)!));
  const D = new LiveDoors(H, K, A, () => { c.now += c.slow; return c.says; }), d1 = D.add("man", { place: p, unit: a1, name: "A1", lock: "L1" }).id!, d2 = D.add("man", { place: p, unit: a2, name: "A2", lock: "L2" }).id!, street = D.add("man", { place: p, name: "Street door", lock: "L0" }).id!;
  return { c, H, K, A, D, p, a1, a2, d1, d2, street };
};

test("a tenant opens their own door and the shared one while the agreement runs, and nobody else's", () => {
  const { c, D, d1, d2, street, p } = make();
  assert.equal(D.add("car", { place: p, name: "x", lock: "L9" }).why, "not_allowed"); assert.equal(D.add("man", { place: p, name: "x", lock: "L1" }).why, "already");
  assert.deepEqual([d1, street, d2].map((d) => D.may("tom", d)), ["lives", "lives", null]); assert.equal(D.may("eve", street), null);
  c.now = at("2026-02-28T23:59"); assert.equal(D.may("tom", d1), "lives"); c.now = at("2026-03-01T00:01"); assert.equal(D.may("tom", d1), null); assert.equal(D.may("tom", street), null);
  assert.deepEqual(D.toChange(), [{ door: d1, since: "2026-02-28" }]); assert.equal(D.changed("acc", d1).why, "not_allowed"); D.changed("car", d1); assert.deepEqual(D.toChange(), []);
});

test("nobody at the business opens a home that is let, except for an urgent repair, and the tenant sees it", () => {
  const { D, K, d1, d2, street, p, a1 } = make();
  assert.deepEqual([d1, d2, street].map((d) => D.may("man", d)), [null, "empty", "shared"]); assert.equal(D.may("acc", street), null); assert.equal(D.open("man", d1).why, "no_right");
  K.report("tom", { place: p, unit: a1, kind: "gas", what: "Smell" }); assert.equal(D.may("man", d1), "urgent"); assert.ok(D.open("man", d1).ok);
  assert.deepEqual(D.mine("tom").map((x) => [x.who, x.state, x.right]), [["man", "refused", null], ["man", "open", "urgent"]]);
});

test("a repair opens the door only in the time the tenant said yes to, a viewing only around its own time", () => {
  const { c, D, K, A, d1, d2, street, p, a1, a2 } = make(), j = K.report("tom", { place: p, unit: a1, kind: "plumbing", what: "Tap" }).id!; K.give(j, "man", "car");
  K.visit(j, "man", at("2026-01-06T10:00"), at("2026-01-06T12:00")); c.now = at("2026-01-06T10:30"); assert.equal(D.may("car", d1), null, "no yes yet"); K.sayYes(j, "tom"); assert.equal(D.may("car", d1), "repair");
  c.now = at("2026-01-06T12:01"); assert.equal(D.may("car", d1), null);
  const v = A.addView("man", a2, at("2026-01-07T17:00"), at("2026-01-07T17:30")).id!; A.takeView(v, "zoe");
  const right = (t: string): unknown[] => { c.now = at(t); return [D.may("zoe", d2), D.may("zoe", street), D.may("zoe", d1)]; };
  assert.deepEqual(right("2026-01-07T16:49"), [null, null, null]); assert.deepEqual(right("2026-01-07T16:50"), ["viewing", "viewing", null]); assert.deepEqual(right("2026-01-07T17:30"), ["viewing", "viewing", null]); assert.deepEqual(right("2026-01-07T17:31"), [null, null, null]);
});

test("open only when the lock says so in time; nothing is kept for later", () => {
  const { c, D, d1 } = make(); c.says = null; assert.equal(D.open("tom", d1).why, "lock_away"); assert.deepEqual(D.silent(), [d1]); c.says = "refused"; assert.equal(D.open("tom", d1).why, "lock_refused");
  c.says = "open"; c.slow = 31; assert.equal(D.open("tom", d1).why, "lock_away"); c.slow = 30; assert.ok(D.open("tom", d1).ok); assert.deepEqual(D.silent(), []); assert.equal(D.mine("tom").filter((x) => x.state === "open").length, 1);
  c.slow = 0; c.now += 91 * 86_400; D.open("x", d1); assert.equal(D.mine("x").length, 1); assert.equal(D.seen("man").length, 1, "older ones are gone");
});

test("a guest comes in for the days said, and the business never sees a tenant or a guest come or go", () => {
  const { c, D, d1, d2, street } = make(); assert.equal(D.guest("man", d1, "mum", "2026-01-05", "2026-01-07").why, "not_allowed"); assert.equal(D.guest("tom", street, "mum", "2026-01-05", "2026-01-07").why, "not_allowed"); assert.equal(D.guest("tom", d1, "mum", "2026-01-05", "2026-01-19").why, "days");   // 15 days
  const g = D.guest("tom", d1, "mum", "2026-01-05", "2026-01-18").id!; assert.deepEqual([d1, street, d2].map((d) => D.may("mum", d)), ["guest", "guest", null]); D.open("mum", d1); D.open("tom", d1); D.open("man", street); D.open("eve", d1);
  assert.deepEqual(D.seen("man").map((x) => x.who), ["man", "eve"]); assert.deepEqual(D.seen("acc"), []); assert.deepEqual(D.mine("tom").map((x) => x.who), ["mum", "tom", "eve"]);
  for (let i = 0; i < 4; i++) assert.ok(D.guest("tom", d1, `f${i}`, "2026-01-05", "2026-01-05").ok); assert.equal(D.guest("tom", d1, "f5", "2026-01-05", "2026-01-05").why, "limit");
  assert.equal(D.takeBack("man", g).why, "nothing_waiting"); D.takeBack("tom", g); assert.equal(D.may("mum", d1), null); c.now = at("2026-03-01T09:00"); assert.equal(D.may("f1", d1), null);
});
