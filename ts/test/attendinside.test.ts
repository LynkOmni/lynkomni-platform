/** Everyone inside, events, devices and the report (EVERY OPTION, piece 4): the same answers as core/attend_inside.py, and what a press does. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AttendDesk } from "../src/attenddesk.js";
import { ainDrill, ainEarned, ainEventWrong, ainHeard, ainLineOk, ainNames, ainReport, ainRoll, ainSessionWrong } from "../src/attendinside.js";
import { AttendInsidePage } from "../src/attendinsideview.js";
const C = JSON.parse(readFileSync(new URL("../../../contract/vectors/attend-rules.v1.json", import.meta.url), "utf8")).inside;
test("the same answers as the Python reference", () => {
  for (const [p, m, w] of C.roll) assert.deepEqual(ainRoll(p, m), w); for (const [a, w] of C.drill) assert.deepEqual(ainDrill(a[0], a[1], a[2], a[3]), w); for (const [t, w] of C.names) assert.deepEqual(ainNames(t), w); for (const [e, w] of C.event) assert.deepEqual(ainEventWrong(e), w, JSON.stringify(e));
  for (const [x, e, w] of C.session) assert.deepEqual(ainSessionWrong(x, e), w); for (const [s, h, n, now, w] of C.earned) assert.deepEqual(ainEarned(s, h, n, now[0], now[1]), w); for (const [a, w] of C.heard) assert.equal(ainHeard(a[0], a[1], a[2]), w); for (const [r, b, f, l, p, w] of C.report) assert.deepEqual(ainReport(r, b, f, l, p), w); for (const [t, w] of C.line) assert.equal(ainLineOk(t), w);
});
const NOW = Date.UTC(2026, 11, 30, 9), H = 3_600_000, plan = { price_usd: 0, people_included: 50, extra_person_cents: 150, branches: 3, managers: 2, door_devices: 1 };
function make(mayManage = true, tier: "plus" | "pro" = "pro") {
  const at = { now: NOW }, d = new AttendDesk(() => undefined, { free: plan, plus: plan, pro: plan, max: plan }, () => at.now); d.tier = tier; const recs: { person: string; place: string; inAt: number; outAt: number | null }[] = [];
  const p = new AttendInsidePage(d, { now: () => at.now, tz: () => "UTC", locale: () => "en", dir: () => "ltr", places: () => [{ id: "a", name: "Shop" }, { id: "b", name: "North" }], recs: () => recs, letters: () => "ABCDEFGHJK", look: () => ({ t: (k: string, v: Record<string, unknown> = {}) => [k, ...Object.values(v)].join(" "), icon: () => "", clock: String, money: String, online: true, partner: true, mayManage }) });
  return { at, d, p, recs, press: (...l: string[]) => { for (const a of l) d.act(`at:i:${a}`, { online: true, partner: true }); }, type: (o: Record<string, string>) => { for (const [k, v] of Object.entries(o)) assert.ok(d.input(`at:i:${k}`, v), k); } };
}
test("a drill counts who came with a visitor, stops the clock when the last is safe and keeps no name", () => {
  const { at, d, p, press, type } = make(); d.vdraft = { name: "Ama Mensah", host: d.people[0]!.id, doc: "official", guardian: false }; d.visitorIn(false, { with: 2 }); d.people[1]!.state = "in"; type({ points: "Gate\nYard" }); press("points", "drill"); const v = d.visitors[0]!.id, s = d.people[1]!.id;
  assert.match(p.fireHtml(), /ppl_at_fire_count 4/); press(`safe:${v}~1`, `miss:${s}`); assert.match(p.fireHtml(), /<bdi>Yard<\/bdi>: 3/); at.now += 240_000; press(`safe:${s}~0`); assert.match(p.fireHtml(), /ppl_ai_all_safe/); at.now += 600_000; press("end"); assert.deepEqual(p.drills, [{ at: NOW, seconds: 240, n: 4, safe: 4, missing: 0, all: true }]); assert.doesNotMatch(p.fireHtml(), /Mensah/);
  press("fire", "end"); assert.equal(p.drills.length, 1, "a real alarm is not a drill"); type({ points: "Gate\ngate" }); press("points"); assert.match(p.fireHtml(), /ppl_ai_e_points/); assert.deepEqual(p.points, ["Gate", "Yard"]);
});
test("a certificate only after enough sessions that are over, only with the right plan, and its code is found", () => {
  const { p, press, type } = make(); press("eadd"); assert.equal(p.events.length, 0); type({ ename: "First aid", efrom: "2026-12-29", eto: "2026-12-30", need: "60" }); press("eadd"); const e = p.events[0]!; for (const [n, d, a, b] of [["One", "2026-12-29", "08:00", "10:00"], ["Two", "2026-12-29", "11:00", "12:00"], ["Three", "2026-12-30", "08:00", "10:00"]] as const) { type({ sname: n, sday: d, sstart: a, send: b }); press("sadd"); }
  type({ sname: "Out", sday: "2026-12-31" }); press("sadd"); assert.equal(e.sessions.length, 3); type({ people: "Ama Mensah;1\nama MENSAH\nKofi" }); press("padd"); assert.equal(e.people.length, 2); const [a, k] = e.people; press(`here:${a!.id}~${e.sessions[0]!.id}`, `here:${a!.id}~${e.sessions[1]!.id}`, `here:${k!.id}~${e.sessions[0]!.id}`); assert.doesNotMatch(p.eventsHtml(), /ppl_ai_cert_print/, "Three is not over at 09:00");
  press(`sdrop:${e.sessions[2]!.id}`); assert.match(p.eventsHtml(), new RegExp(`at:i:cert:${a!.id}`)); assert.doesNotMatch(p.eventsHtml(), new RegExp(`at:i:cert:${k!.id}`)); a!.code = "ABCDEFGHJK"; assert.match(p.certBody(e, a!), /Ama Mensah.*First aid.*ppl_ai_here_n 2 2/s); type({ code: " abcdefghjk" }); press("check"); assert.match(p.eventsHtml(), /ppl_ai_real First aid/); type({ code: "Z" }); press("check"); assert.match(p.eventsHtml(), /ppl_ai_no_cert/);
});
test("a device is named, locked and unlocked within the plan; the line stands at the door; the report counts and staff change nothing", () => {
  const { at, d, p, press, type, recs } = make(), x = d.devices[0]!; type({ [`dn~${x.id}`]: "Front door" }); press(`dname:${x.id}`, `lock:${x.id}`); assert.equal(x.name, "Front door"); d.devices.push({ id: "z", name: "Kiosk", locked: false, last: NOW }); press(`unlock:${x.id}`); assert.equal(x.locked, true, "one device in this plan"); at.now += 16 * 60_000; assert.match(p.devicesHtml(), /ppl_ai_quiet/);
  type({ line: "x".repeat(161) }); press("line"); assert.equal(d.line, null); type({ line: "Closed at 5" }); press("urgent", "line"); assert.deepEqual(d.line, { text: "Closed at 5", urgent: true }); const [a, b] = d.people; recs.push({ person: a!.id, place: "a", inAt: NOW, outAt: NOW + 8 * H }, { person: b!.id, place: "b", inAt: NOW, outAt: NOW + H }, { person: b!.id, place: "b", inAt: NOW + H, outAt: null });
  press("by:place"); assert.match(p.reportHtml(), /North.*1:00.*<td[^>]*>2<.*<td[^>]*>1</s); type({ rfrom: "2026-12-31" }); assert.match(p.reportHtml(), /ppl_ap_e_leave/); assert.match(p.placesHtml(), /North.*<td[^>]*>1</s);
  const s = make(false); s.type({ line: "Hello", ename: "E", efrom: "2026-12-30", eto: "2026-12-30" }); s.press("line", "eadd", "drill"); assert.deepEqual([s.d.line, s.p.events.length, s.p.roll?.drill], [null, 0, true], "a drill or an alarm never waits for a manager");
});
