/** The plan of LynkAttend on the page (EVERY OPTION, piece 2): what a press does, and what it never does. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AttendDesk } from "../src/attenddesk.js";
import { AttendPlanPage } from "../src/attendplanview.js";
const NOW = Date.UTC(2026, 11, 30, 9), TODAY = Math.floor(NOW / 864e5), MON = TODAY - 2, plan = { price_usd: 0, people_included: 50, extra_person_cents: 150, branches: 3, managers: 2, door_devices: null }, iso = (d: number): string => new Date(d * 864e5).toISOString().slice(0, 10);
const make = (mayManage = true): { d: AttendDesk; p: AttendPlanPage; press: (a: string) => boolean; type: (o: Record<string, string>) => void } => {
  const d = new AttendDesk(() => undefined, { free: plan, plus: plan, pro: plan, max: plan }, () => NOW);
  const p = new AttendPlanPage(d, { now: () => NOW, tz: () => "Africa/Kigali", locale: () => "en", country: () => "RW", place: () => "Shop", look: () => ({ t: (k: string) => k, icon: () => "", clock: String, money: String, online: true, partner: true, mayManage }) });
  return { d, p, press: (a) => d.act(`at:p:${a}`, { online: true, partner: true }), type: (o) => { for (const [k, v] of Object.entries(o)) d.input(`at:p:${k}`, v); } };
};
test("one day changes for one person, a shift in use stays, and a pattern is used for the people picked", () => {
  const { d, p, press, type } = make(), [a, , , e] = d.people.map((x) => x.id) as [string, string, string, string]; assert.deepEqual(p.on(a, MON), ["shift", "s1"]); press(`day:${a}~${MON}`); type({ shift: "off" }); press("dset"); assert.deepEqual(p.on(a, MON), ["off", null]);
  press(`day:${a}~${MON}`); type({ shift: "pattern" }); press("dset"); assert.deepEqual(p.on(a, MON), ["shift", "s1"]); press("sdrop:s1"); assert.ok(p.shifts["s1"]); assert.match(p.shiftsHtml(), /ppl_ap_e_used/);
  press("form:use"); press("use"); assert.match(p.shiftsHtml(), /ppl_ap_e_use/); press(`pick:${e}`); type({ from: iso(MON + 9) }); press("use"); assert.equal(p.plans[e]!.from, MON + 7); assert.deepEqual(p.on(e, MON + 7), ["leave", null]); assert.deepEqual(p.on(e, MON + 10), ["shift", "s1"]);
  assert.equal(d.extPlan!.end(a, NOW), 900);                                         // the missing check-out waits for this person's own shift
});
test("too many away is shown first and saved only when sure; the same day twice is refused; the door follows", () => {
  const { d, p, press, type } = make(), a = d.people[0]!; type({ most: "1" }); press("most"); assert.equal(p.most, 1); press("form:leave"); type({ from: iso(MON + 7), to: iso(MON + 7) }); press("leave"); assert.equal(p.leaves.length, 1); assert.match(p.leaveHtml(), /ppl_ap_over/); press("leave:sure"); assert.equal(p.leaves.length, 2);
  press("form:leave"); type({ from: iso(MON + 7), to: iso(MON + 9) }); press("leave"); assert.match(p.leaveHtml(), /ppl_ap_e_twice/); press("form:leave"); press("form:leave"); type({ from: iso(TODAY), part: "whole", to: iso(TODAY) }); press("leave"); assert.equal(a.onLeave, true); assert.ok(p.leaveHtml().includes("at:p:hol:"));
});
test("groups, managers within the plan, handing over; staff change nothing", () => {
  const { d, p, press, type } = make(), [a, b, c] = d.people.map((x) => x.id) as [string, string, string]; press("form:group"); type({ name: "Bar" }); press("group"); type({ [`grp~${a}`]: "Bar" }); assert.equal(d.groupOf[a], "Bar"); press(`mg:${b}~0`); assert.deepEqual(p.managers[b], ["Bar"]);
  press(`mgr:${c}`); assert.equal(c in p.managers, false); assert.match(p.groupsHtml(), /ppl_ap_e_managers/); press("form:hand"); press("hand"); assert.match(p.groupsHtml(), /ppl_ap_e_hand/); type({ takes: a }); press("hand"); assert.equal(p.hands.length, 1); press("gdrop:0"); assert.equal(d.groupOf[a], undefined); assert.deepEqual(p.managers[b], []);
  const s = make(false); s.press("form:shift"); s.press(`mgr:${s.d.people[1]!.id}`); assert.ok(s.d.people[1]!.id in s.p.managers); assert.match(s.p.groupsHtml(), /fd_ask_manager/);
});
