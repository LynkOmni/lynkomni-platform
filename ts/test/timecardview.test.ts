/** The timecards on the page (LynkAttend, EVERY OPTION piece 1): what a press does, and what it never does. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AttendDesk } from "../src/attenddesk.js";
import { TimecardPage } from "../src/timecardview.js";
const NOW = Date.UTC(2026, 11, 30, 9), plan = { price_usd: 0, people_included: 50, extra_person_cents: 150, branches: 3, managers: 3, door_devices: null };
const make = (mayManage = true): { d: AttendDesk; p: TimecardPage; seen: [string, Record<string, unknown>][]; press: (a: string) => boolean } => {
  const seen: [string, Record<string, unknown>][] = [], d = new AttendDesk((t, x) => seen.push([t, x]), { free: plan, plus: plan, pro: plan, max: plan }, () => NOW);
  const p = new TimecardPage(d, { now: () => NOW, tz: () => "Africa/Kigali", locale: () => "en", look: () => ({ t: (k: string) => k, icon: () => "", clock: String, money: String, online: true, partner: true, mayManage }) });
  return { d, p, seen, press: (a) => d.act(`at:c:${a}`, { online: true, partner: true }) };
};
test("ready cards are confirmed together, one with a missing check-out stays out until it is fixed", () => {
  const { d, p, seen, press } = make(); p.html(); press("all"); assert.deepEqual(d.people.map((x) => p.card(x.id).state), ["manager", "waiting", "manager", "manager"]);
  const who = d.people[1]!.id, open = p.card(who).recs.find((r) => r.out === null)!; press(`open:${who}`); press("yes"); assert.match(p.html(), /ppl_tc_no_open/);
  press(`change:${open.id}`); d.input("at:c:to", "17:00"); press("save"); press("yes"); press("person"); assert.equal(p.card(who).state, "both"); assert.match(p.html(), /cs_col_before/);
  assert.deepEqual(seen.map((x) => [x[0], Object.keys(x[1]).sort().join(), x[1]["reason"]]), [["AttendanceCorrected", "by,reason,record_id", "missed_check_out"]]);
  press("back"); assert.equal(p.card(who).state, "both"); press("back"); assert.equal(p.card(who).state, "person"); press("yes");
  const first = p.card(who).recs[0]!.id; press(`cross:${first}`); assert.equal(p.card(who).state, "both"); press(`cross:${first}`); const c = p.card(who); assert.equal(c.state, "changed"); assert.ok(c.diff! < 0); assert.equal(c.recs[0]!.gone, true);
});
test("a rule is saved only when it is right, a night shift ends the next day, and staff change nothing", () => {
  const { d, p, press } = make(); press("mealon"); d.input("at:c:after", "20"); press("rule"); assert.deepEqual(p.rule, {}); d.input("at:c:after", "360"); d.input("at:c:step", "15"); press("rule"); assert.deepEqual(p.rule, { step: 15, meal: { after: 360, minutes: 30 } });
  const who = d.people[2]!.id; press(`open:${who}`); press("add"); for (const [k, v] of [["day", "2026-12-26"], ["from", "22:00"], ["to", "06:00"]]) d.input(`at:c:${k}`, v!); press("save"); assert.equal(p.card(who).recs.at(-1)!.out, 1800);
  const s = make(false); s.p.html(); s.press("all"); assert.ok(s.d.people.every((x) => s.p.card(x.id).state === "waiting")); assert.match(s.p.html(), /fd_ask_manager/);
});
