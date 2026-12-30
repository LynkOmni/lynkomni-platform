/** Visitors in full (EVERY OPTION, piece 3): the same answers as core/visitors.py, and what the desk and the kiosk do, and never do. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AttendDesk } from "../src/attenddesk.js";
import { vdCalendar, vdFixProblems, vdHours, vdKindProblems, vdMatch, vdSetProblems, VisitDesk } from "../src/visitdesk.js";
import { LiveVisits, vpAct, vpAsksManager, vpComing, vpFindHost, vpInput, vpKioskHtml, vpNextDay, vpPassRead, vpPassText, vpProblems, vpSlip, vpState, vpStep, vpUnanswered } from "../src/visitorlive.js";

const M = JSON.parse(readFileSync(new URL("../../../contract/vectors/visitors.v1.json", import.meta.url), "utf8")).more;
test("the same answers as the Python reference", () => {
  for (const [k, want] of M.kinds) assert.deepEqual(vdKindProblems(k), want); for (const [k, a, un, boss] of M.answers) assert.deepEqual([vpUnanswered(k, a), vpAsksManager(k, a)], [un, boss]);
  for (const [s, want] of M.settings) assert.deepEqual(vdSetProblems(s, M.people.map((p: { id: string }) => p.id)), want); for (const [x, want] of M.passes) assert.equal(vpPassRead(x), want, x); for (const [x, want] of M.typed) assert.equal(vpFindHost(x, M.people), want, x);
  for (const [v, d, on, next] of M.days) assert.deepEqual([vpComing(v, d), vpNextDay(v, d)], [on, next], d); for (const [v, z, want] of M.hours) assert.deepEqual(vdHours(v, z), want, z); for (const [c, want] of M.fixes) assert.deepEqual(vdFixProblems(M.entry, c, M.now), want, JSON.stringify(c));
  for (const [w, d, s, want] of M.ask) assert.equal(vdMatch(M.row, w, d, s), want); for (const [d, want] of M.drafts) assert.deepEqual(vpProblems(d, "2027-01-10"), want); for (const [v, k, a, d, want] of M.steps) assert.equal(vpStep(v, null, d, false, k, a), want);
  assert.equal(vdCalendar(M.calendar[0], M.calendar[1]), M.calendar[2]);
});

const NOW = Date.UTC(2027, 0, 11, 9), plan = { price_usd: 0, people_included: 50, extra_person_cents: 150, branches: 3, managers: 2, door_devices: null };
function make(boss = true) {
  const at = { now: NOW }, said: string[] = [], d = new AttendDesk(() => undefined, { free: plan, plus: plan, pro: plan, max: plan }, () => at.now); let n = 0, c = 0;
  const s = new LiveVisits({ now: () => at.now, tz: () => "UTC", id: () => `i${++n}`, digits: () => String(100000 + ++c), people: () => d.people, signOut: (id) => d.visitorOut(id), emit: (t, p) => { said.push(JSON.stringify([t, p])); },
    signIn: (v, doc, waits, more) => { d.vdraft = { name: v.name, host: v.host, doc, guardian: false }; d.visitorIn(waits, { with: more.with, visit: v.id, answers: more.answers, at: at.now }); return d.visitors[0]!.id; } });
  const t = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), desk = new VisitDesk(d, s, { now: () => at.now, tz: () => "UTC", locale: () => "en", place: () => "Shop", dir: () => "ltr", boss: () => boss, me: () => "g", look: () => ({ t, icon: () => "", clock: String, money: String, online: true, partner: true, mayManage: boss }) });
  const press = (...l: string[]): void => { for (const a of l) d.act(`at:v:${a}`, { online: true, partner: true }); }, type = (o: Record<string, string>): void => { for (const [k, v] of Object.entries(o)) assert.ok(d.input(`at:v:${k}`, v), k); };
  const code = (x: string): void => { s.kiosk = LiveVisits.fresh(); for (const y of x) vpAct(`vp:d:${y}`, s); }, k = (...l: string[]): void => { for (const a of l) vpAct(`vp:${a}`, s); }, html = (): string => vpKioskHtml(s, d.people, { t, icon: () => "", day: (x) => x, time: String, boss: false, place: "Shop" });
  return { at, said, d, s, desk, press, type, code, k, html, t, look: { t, icon: () => "", day: (x: string) => x, time: String, boss: false, place: "Shop" } };
}
test("a kind asks its own questions and has its own paper; an answer asks for a manager and the visitor is not told why", () => {
  const { d, s, desk, press, type, code, k, html, said } = make(); press("kind:contractor", "qadd"); press("ksave"); assert.match(desk.html(), /ppl_vk_e_long/); assert.equal(s.set.kinds[1]!.questions.length, 0, "an empty question is not saved");
  type({ "qt:0": "Which company?" }); press("qadd", "qyn:1"); type({ "qt:1": "Are you well?", "qa:1": "no", ktitle: "Site rules" }); press("ksave"); assert.deepEqual(s.papers, {}, "a title without a text"); type({ ktext: "Wear a helmet." }); press("ksave"); assert.equal(s.papers["contractor"]!.version, 1);
  const [a, b] = d.people; press("new"); type({ names: "Ama Mensah\nKofi Boateng", vhost: a!.id, vkind: "contractor", group: "Roof team" }); press("more", `tell:${b!.id}`, "every"); type({ until: "2027-01-25", start: "08:00", end: "17:00" }); const q = s.set.kinds[1]!.questions; type({ [`a:${q[0]!.id}`]: "Sun Ltd" }); press("save");
  assert.equal(s.visits.length, 2); const v = s.visits[0]!; assert.deepEqual([v.group, v.kind, v.every, v.tell, v.paper], ["Roof team", "contractor", 7, [b!.id], true]); assert.match(desk.html(), /Site rules|<svg/); assert.match(desk.passBody(v, "100001"), /<svg/); assert.equal(desk.calendar(v).split("BEGIN:VEVENT").length, 4, "three Mondays");
  code(v.code); assert.equal(s.kiosk.step, "paper"); assert.match(html(), /Wear a helmet/); k("agree"); vpInput("vp:sign", "Ama Mensah", s); k("signed"); assert.equal(s.kiosk.step, "ask"); assert.doesNotMatch(html(), /Which company/, "answered before the visit"); k("asked"); assert.equal(s.kiosk.step, "ask"); k(`ka:${q[1]!.id}:no`, "asked"); assert.equal(s.kiosk.step, "doc");
  k("with:1", "with:1", "doc:official"); assert.equal(s.kiosk.waits, true); assert.match(html(), /vp_k_hold/); assert.doesNotMatch(html(), /Are you well|manager/); const x = d.visitors[0]!; assert.deepEqual([x.state, x.with, x.answers![q[0]!.id]], ["waiting_for_manager", 2, "Sun Ltd"]); assert.doesNotMatch(said.join(), /Mensah|Sun Ltd|Roof|10000/);
});
test("without an invitation: the kiosk never says whether it knows the name, a manager is always asked, and nothing stays when they walk away", () => {
  const { d, s, desk, press, type, k, html } = make(); k("walk"); assert.equal(s.kiosk.step, "code", "off until a manager switches it on"); press("walkin", "dsave"); assert.equal(s.set.walk_in, false); assert.match(desk.html(), /ppl_vk_e_person/); type({ fallback: d.people[0]!.id }); press("dsave"); assert.equal(s.set.walk_in, true);
  k("walk", "walkon"); assert.deepEqual(s.kiosk.miss, ["name", "host"]); vpInput("vp:kname", "Tom Okello", s); vpInput("vp:khost", "Nobody Known", s); k("walkon"); assert.equal(s.visits.length, 0); s.kiosk = LiveVisits.fresh(); assert.equal(s.visits.length, 0, "they walked away");
  k("walk"); vpInput("vp:kname", "Tom Okello", s); vpInput("vp:khost", "Nobody Known", s); k("walkon", "doc:official"); assert.equal(d.visitors[0]!.host, d.people[0]!.id); assert.equal(d.visitors[0]!.state, "waiting_for_manager"); for (const p of d.people) assert.ok(!html().includes(p.name)); assert.match(html(), /ppl_vk_out_code 100/);
});
test("a badge holds only what was chosen; the visitor signs out with their own code", () => {
  const { d, s, press, code, k, look } = make(); press("badgeon", "part:day", "part:with", "dsave"); s.invite({ names: ["Ama"], host: d.people[0]!.id, from: "2027-01-11", until: "2027-01-11", start: 480, end: 1020, paper: false }, { id: "g", boss: true }); const v = s.visits[0]!;
  code(v.code); k("with:1", "doc:work"); assert.deepEqual(vpSlip(s, d.people, look), ["Ama", "ppl_vk_k_guest", `ppl_at_visiting ${d.people[0]!.name}`, "ppl_vk_with_n 1"]); d.openFire(); assert.equal(d.fire!.visitors.length, 1);
  code(v.code); assert.equal(s.kiosk.step, "out"); k("leave"); assert.equal(s.kiosk.step, "bye"); assert.equal(d.visitors[0]!.state, "left"); assert.equal(vpState(v, "2027-01-11"), "expected"); assert.equal(vpPassRead(vpPassText(v.code)), v.code);
});
test("the list: found by words, corrected beside the old line, deleted when asked, and everybody signed out after their time", () => {
  const { at, d, s, desk, press, type, code, k } = make(); s.invite({ names: ["Ama Mensa"], host: d.people[0]!.id, from: "2027-01-11", until: "2027-01-11", start: 480, end: 600, paper: false }, { id: "g", boss: true }); code(s.visits[0]!.code); k("doc:official"); assert.doesNotMatch(desk.html(), /ppl_vk_late/); at.now += 90 * 60_000;
  assert.match(desk.html(), /ppl_vk_late 1/); const x = d.visitors[0]!; press(`open:${x.id}`, "sure"); press("del"); assert.equal(x.gone, undefined, "nobody inside is deleted"); press("outall"); assert.equal(x.state, "left"); x.out = at.now; press(`open:${x.id}`, `open:${x.id}`);
  type({ xname: "Ama Mensah" }); press("fix"); assert.equal(x.name, "Ama Mensa", "no reason yet"); type({ xwhy: "Typed wrong" }); press("fix"); assert.equal(x.name, "Ama Mensah"); assert.equal(x.was![0]!.name, "Ama Mensa"); assert.match(desk.html(), /Typed wrong/); type({ find: "mensah a" }); assert.match(desk.html(), new RegExp(`open:${x.id}`)); type({ find: "zz" }); assert.doesNotMatch(desk.html(), new RegExp(`open:${x.id}`)); type({ find: "" });
  press("del"); assert.equal(x.name, "Ama Mensah", "asked twice first"); press("sure", "del"); assert.equal(x.gone, true); assert.doesNotMatch(JSON.stringify([d.visitors, s.visits]) + desk.html(), /Mensa/);
});
test("a parcel is handed over with a name; staff who are no manager see no settings, no answers and correct nothing", () => {
  const { d, desk, press, type } = make(false), p = d.people[0]!; press("padd"); assert.match(desk.html(), /ppl_vk_e_person/); type({ pfor: p.id, pfrom: "<b>Post" }); press("padd"); const x = desk.parcels[0]!; assert.ok(!desk.html().includes("<b>Post")); press(`pgive:${x.id}`); type({ pto: " " }); press(`pgiven:${x.id}`); assert.equal(x.given, null); type({ pto: "Eric" }); press(`pgiven:${x.id}`); assert.equal(x.given!.to, "Eric");
  assert.doesNotMatch(desk.html(), /visit_kinds|visit_door|visits_check|ppl_vk_del/); press("walkin", "dsave", "knew"); assert.doesNotMatch(desk.html(), /ksave/); desk.sample(); press(`open:${d.visitors[0]!.id}`); type({ xname: "X", xwhy: "y" }); press("fix", "sure", "del"); assert.equal(d.visitors[0]!.gone, undefined); assert.notEqual(d.visitors[0]!.name, "X");
});
