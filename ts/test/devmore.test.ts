/** LynkDev's own alarms, answer times, own events, a time of one's own, earlier versions and an app handed over (ts/src/devmore.ts); figures worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveDev } from "../src/devlive.js";
import { DevMore, devMoment, devSwift, devWindow, devWithin } from "../src/devmore.js";

const T = 1_800_000_000, D = 86400, S = "pos:sales.read", I = "invoicing:invoices.read";      // T is 2027-01-15 08:00 UTC
function world() { const at = { t: T }, X = new LiveDev(() => at.t), M = new DevMore(X), r = X.create("ana", "Till", [S, I]); if (!r.ok) throw new Error(); const a = r.app; X.setRole(a.id, "ana", "ben", "developer"); X.setRole(a.id, "ana", "lin", "viewer"); for (const s of a.scopes) X.allow("shop", a.id, s, true); const k = X.newKey(a.id, "ana", "live", true, { days: 90, scopes: [S, I] }); if (!k.ok) throw new Error(); return { at, X, M, a, k }; }
const why = (r: { ok: boolean; why?: string }): string => (r.ok ? "ok" : r.why ?? "");

test("half and almost all: a value that was measured", () => {
  const l = Array.from({ length: 20 }, (_, i) => 20 - i); assert.equal(devWithin(l, 50), 10); assert.equal(devWithin(l, 95), 19); assert.deepEqual(devSwift([7]), { half: 7, most: 7, n: 1 }); assert.equal(devSwift([]), null);
  const { X, M, a, k } = world(); for (const ms of [10, 20, 30]) { X.took = ms; X.call(k.key, S, "shop"); } X.took = 90; X.call(k.key, I, "shop"); const s = M.swift(a.id, T - 10, T);
  assert.deepEqual(s.ours, { half: 20, most: 90, n: 4 }); assert.deepEqual(s.slow.map((x) => [x.scope, x.at.most]), [[I, 90], [S, 30]]); assert.equal(s.server, null);
});
test("a time of one's own: a start before its end, in the days kept", () => {
  assert.equal(devMoment("2027-01-15"), T - 8 * 3600); assert.equal(devMoment("2027-01-15", true), T + 16 * 3600 - 1); assert.equal(devMoment("2027-01-15 08:30"), T + 1800); for (const x of ["2027-02-30", "15/1/2027", "2027-01-15 24:00", ""]) assert.equal(devMoment(x), null);
  assert.deepEqual(devWindow("2027-01-14", "2027-01-14", T), { ok: true, from: T - 32 * 3600, to: T - 8 * 3600 - 1 }); assert.deepEqual(devWindow("2027-01-15", "", T), { ok: true, from: T - 8 * 3600, to: T }); for (const [f, t] of [["2027-01-15", "2027-01-14"], ["2026-11-01", ""], ["2027-01-16", ""]] as const) assert.equal(devWindow(f, t, T).ok, false);
  const { at, X, a, k } = world(); X.call(k.key, S, "shop"); at.t = T + D; X.call(k.key, S, "shop"); assert.equal(X.seek(a.id, { from: T - 1, to: T + 1 }).length, 1); assert.equal(X.graph(a.id, 1, 1, T + 1)[0]!.good, 1);
});
test("an alarm shows at its number and is over by itself", () => {
  const { at, X, M, a, k } = world(), r = M.setAlarm(a.id, "ben", "no_consent", 3, 1); assert.ok(r.ok); const on = (): number[] => X.check(a.id).filter((x) => x.kind === "own" && x.ended === null).map((x) => x.n);
  X.call(k.key, S, "cafe"); X.call(k.key, S, "cafe"); assert.deepEqual(on(), []); at.t += 6; X.call(k.key, S, "cafe"); assert.deepEqual(on(), [3]); at.t = T + 3601; assert.deepEqual(on(), []);
  assert.equal(why(M.setAlarm(a.id, "lin", "any", 3, 1)), "rights"); for (const [w, n, h] of [["any", 0, 1], ["any", 1.5, 1], ["any", 3, 2], ["nothing", 3, 1]] as const) assert.equal(why(M.setAlarm(a.id, "ana", w, n, h)), "alarm"); assert.equal(why(M.dropAlarm(a.id, "ana", r.ok ? r.alarm.id : "")), "ok");
});
test("the app's own events hold no person", () => {
  const { X, M, a, k } = world(); assert.equal(why(M.own(k.key, "report.sent", "s-1")), "ok"); for (const [n, b] of [["Anna Smith", ""], ["x.y", "anna@example.com"], ["x.y", "+250 788"], ["", ""]] as const) assert.equal(why(M.own(k.key, n, b)), "event"); assert.equal(why(M.own("lk_live_none", "x.y")), "rights");
  assert.deepEqual(M.events(a.id, 0, T, "s-1").map((x) => x.name), ["report.sent"]); const Y = LiveDev.from(X.keep(), () => T); assert.equal(Y.apps[0]!.wrote.length, 1, "kept and read back");
});
test("an earlier version comes back, but no yes and no key does", () => {
  const { X, M, a, k } = world(); M.remember(a.id, "ana"); X.addHook(a.id, "ana", "live", "https://a.example.com/x", ["SaleRecorded"]); X.rename(a.id, "ana", "New"); X.askLess(a.id, "ana", [I]); M.remember(a.id, "ana"); assert.equal(M.remember(a.id, "ana"), false);
  assert.deepEqual(M.differs(a.id, 1).map((x) => [x.what, x.now, x.then]), [["name", "New", "Till"], ["scope", "no", "yes"]]); assert.equal(why(M.putBack(a.id, "ben", 1)), "rights"); assert.equal(why(M.putBack(a.id, "ana", 1)), "ok"); assert.deepEqual([a.name, a.scopes, a.past.length], ["Till", [I, S], 3]);
  assert.equal(X.gives("shop", a.id).has(I), false); assert.equal(X.call(k.key, I, "shop").status, 403); assert.ok(!JSON.stringify(a.past).includes("lkwh_"));
});
test("an app is handed over with two yeses, and old live keys end within a week", () => {
  const { at, X, M, a } = world(); assert.equal(why(M.offer(a.id, "ana", "kofi.dev")), "prove"); assert.equal(why(M.offer(a.id, "ben", "ben", true)), "rights"); assert.equal(why(M.offer(a.id, "ana", "ana", true)), "own_role"); assert.equal(why(M.offer(a.id, "ana", "Kofi", true)), "person"); assert.equal(why(M.offer(a.id, "ana", "kofi.dev", true)), "ok");
  assert.equal(M.offered("kofi.dev").length, 1); assert.equal(why(M.accept(a.id, "ben", true)), "rights"); assert.equal(why(M.accept(a.id, "kofi.dev")), "prove"); at.t = T + 7 * D; assert.equal(why(M.accept(a.id, "kofi.dev", true)), "gone"); at.t = T + D; assert.equal(why(M.accept(a.id, "kofi.dev", true)), "ok");
  assert.deepEqual([X.role(a, "kofi.dev"), X.role(a, "ana"), X.role(a, "ben"), a.keys[0]!.ends], ["owner", "developer", "developer", T + 8 * D]); assert.equal(M.passing(a), null); assert.deepEqual(M.needs("kofi.dev").map((x) => x.alert.kind), ["ending"]);
});
