/** LynkHR, piece 4 (EVERY OPTION): hours off, notice, exit questions, contracts signed, the calendar file, the first day ahead and the payslip as
 *  paper. Every figure is worked out by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveWorkforce } from "../src/workforcelive.js";
import { hdCalendar, LiveHrDesk } from "../src/hrdesklive.js";
import { LiveSign } from "../src/signlive.js";
import { LivePeople } from "../src/hrpeoplelive.js";
import { FbView } from "../src/feedview.js";
import { WorkView } from "../src/workview.js";

const setup = () => {
  let day = "2026-11-02"; const w = new LiveWorkforce(() => day); w.users = [{ id: "owner", role: "owner" }, { id: "hr", role: "hr" }]; w.addUnit({ id: "CO", name: "Harbour", kind: "company", parent: null }, "owner");
  for (const [p, up] of [["M", null], ["A", "M"], ["B", "M"]] as [string, string | null][]) w.addPosition({ id: p, title: `Job ${p}`, unit: "CO", reportsTo: up, budget: 1, currency: "EUR" }, "owner");
  const who: Record<string, string> = {}; for (const [p, d] of [["M", "2020-01-01"], ["A", "2020-01-01"], ["B", "2026-12-01"]]) who[p!] = w.hire({ ref: "", name: `Person ${p}`, kind: "permanent", day: d!, position: p!, country: "DE", reason: "x" }, "owner").id!;
  w.setPolicy({ id: "DE", country: "DE", since: 2020, week: ["mon", "tue", "wed", "thu", "fri"], holidays: [], kinds: { annual: { perYear: 4, accrual: "upfront", carryCap: 0, waitingMonths: 0 }, unpaid: { perYear: null, accrual: "upfront", carryCap: 0, waitingMonths: 0 } } }, "owner");
  const vault = new Map<string, string>(); let n = 0; const v = { put: (x: string): string => { vault.set(`R${++n}`, x); return `R${n}`; }, get: (r: string): string => vault.get(r) ?? "", drop: (r: string): void => { vault.delete(r); } };
  return { w, who, v, d: new LiveHrDesk(w, v, () => "EUR 40,000"), at: (x: string) => { day = x; w.renamed(); } };
};

test("hours add up to half days, never less fair than that", () => {
  const { w, who } = setup(), a = who["A"]!, ask = (day: string, start: number, end: number, kind = "annual") => w.requestHours({ person: a, kind, day, start, end }, a);
  assert.equal(ask("2026-11-09", 540, 780).why, "lr_why_hours", "240 minutes is half a day"); assert.equal(ask("2026-11-08", 540, 600).why, "lr_why_hours", "a Sunday"); assert.equal(ask("2026-11-09", 540, 600, "unpaid").why, "lr_why_hours_kind"); assert.equal(ask("2026-11-09", 600, 540).why, "lr_why_hours");
  const one = ask("2026-11-09", 540, 720).id!; w.decideLeave(one, true, who["M"]!); assert.equal(w.balance(a, "annual").taken, 0, "3 hours is not yet half a day"); assert.equal(w.awayOn(a, "2026-11-09"), false, "not away for the day");
  assert.equal(ask("2026-11-09", 700, 760).why, "wf_why_overlap"); const two = ask("2026-11-10", 540, 660).id!; assert.equal(w.balance(a, "annual").asked, 1, "3 + 2 = 5 hours: one half day of 4"); w.decideLeave(two, true, who["M"]!); assert.equal(w.balance(a, "annual").taken, 1); assert.equal(w.balance(a, "annual").available, 3);
  assert.ok(w.decideLeave(w.requestLeave({ person: a, kind: "annual", from: "2026-11-12", to: "2026-11-12" }, a).id!, true, "owner").ok); assert.equal(w.balance(a, "annual").available, 1);
  // 1 hour is open from before; 3 more make a full half day with nothing left over: exactly the last one; after it nothing is left for another hour
  assert.ok(ask("2026-11-13", 540, 720).ok); assert.equal(w.balance(a, "annual").available, 0); assert.equal(ask("2026-11-16", 540, 600).why, "wf_why_balance");
});
test("a person gives notice, somebody else confirms it, and until then nothing changes", () => {
  const { w, who } = setup(), a = who["A"]!; assert.equal(w.giveNotice("2026-11-01", a).why, "wf_why_day"); assert.equal(w.giveNotice("2026-12-31", "owner").why, "wf_why_not_on_staff"); const id = w.giveNotice("2026-12-31", a).id!; assert.equal(w.leftOn(a), null); assert.equal(w.giveNotice("2026-12-30", a).why, "wf_why_twice");
  assert.ok(w.dropNotice(a).ok); assert.equal(w.changes.some((c) => c.id === id), false); const two = w.giveNotice("2026-12-31", a).id!; assert.equal(w.decideChange(two, true, a).why, "wf_why_own"); assert.equal(w.decideChange(two, true, who["M"]!).why, "wf_why_role"); assert.ok(w.decideChange(two, true, "hr").ok); assert.equal(w.leftOn(a), "2026-12-31"); assert.equal(w.dropNotice(a).ok, false); assert.equal(w.giveNotice("2026-12-31", a).why, "wf_why_twice");
});
test("somebody who starts later fills in their own details already", () => {
  const { w, who, v } = setup(), P = new LivePeople(w, v, { done: () => [], mark: () => ({ ok: true }) }), b = who["B"]!; assert.ok(P.coming(b)); assert.equal(P.coming(who["A"]!), false); assert.ok(P.askBank(b, "DE89370400440532013000", b).ok); assert.ok(P.setContact(b, { name: "Sam", phone: "+4930123456" }, b).ok); assert.equal(P.contact("hr", b)?.name, "Sam"); assert.equal(P.directory(who["A"]!).some((p) => p.id === b), false, "not in the directory yet");
});
test("a contract is signed first by the person, then by whoever sent it, and the step is done", () => {
  const { w, d, who } = setup(), b = who["B"]!, S = new LiveSign(() => w.today()), l = d.makeLetter({ kind: "contract", person: b, model: "{organisation} {name} {pay}" }, "hr", { kind: (k) => k }).id!, L = d.letters[0]!;
  assert.equal(d.sendToSign(l, who["M"]!, "M", S).why, "wf_why_role"); assert.ok(d.sendToSign(l, "hr", "HR", S).ok); assert.equal(d.sendToSign(l, "hr", "HR", S).why, "wf_why_twice"); assert.equal(d.signsAs(L, "hr", S), "", "the person signs first"); assert.equal(d.signLetter(l, who["A"]!, S).why, "sg_why_not_yours");
  assert.ok(d.signLetter(l, b, S).ok); assert.deepEqual(w.person(b)!.joining, []); assert.ok(d.signLetter(l, "hr", S).ok); assert.equal(S.state(S.requests[0]!), "completed"); assert.deepEqual(w.person(b)!.joining, ["contract_signed"]);
  const t = d.makeLetter({ kind: "contract", person: b, model: "{name} {pay}" }, "hr", { kind: (k) => k }).id!; d.sendToSign(t, "hr", "HR", S); d.letters[1]!.text += "."; assert.equal(d.signLetter(t, b, S).why, "sg_why_changed", "a changed text is never signed");
});
test("the questions to people who leave go to LynkSurvey without anybody's name, once", () => {
  const { w, d, who } = setup(), a = who["A"]!, fb = new FbView({ t: (k) => k, icon: () => "", today: "2026-11-02" }), door = fb.exitDoor(), done = new Set<string>(); assert.deepEqual(door.surveys(), []); fb.act("of:fb:sample"); const [s] = door.surveys(); assert.ok(s, "the sample's anonymous survey is live");
  assert.ok(fb.X.surveys.some((x) => !x.anonymous && !door.surveys().some(([i]) => i === x.id)), "a survey with names is never offered"); assert.ok(d.setExit(s![0], door.places()[0]![0], "hr").ok); const go = () => d.answerExit({ lang: "sw", score: 4, comment: "More light" }, a, door, [...done], () => done.add("exit_interview"));
  assert.equal(go().why, "lr_why_exit", "nobody who stays"); w.decideChange(w.giveNotice("2026-12-31", a).id!, true, "owner"); const n = fb.X.answers.length; assert.ok(go().ok); assert.equal(fb.X.answers.length, n + 1); assert.equal(fb.X.answers.at(-1)!.contact, null); assert.equal(JSON.stringify(fb.X.answers.at(-1)).includes(a), false); assert.equal(go().why, "lr_why_exit", "once");
});
test("a calendar file holds whole days and hours, in the open standard", () => {
  const { w, d, who } = setup(), a = who["A"]!; w.decideLeave(w.requestLeave({ person: a, kind: "annual", from: "2026-11-12", to: "2026-11-13" }, a).id!, true, "owner"); w.requestLeave({ person: a, kind: "annual", from: "2026-11-20", to: "2026-11-20" }, a); d.answerHome(d.askHome("2026-11-05", "2026-11-05", a).id!, true, "hr");
  const text = hdCalendar([...d.dates(a, "Leave", "Home, sweet"), { ref: "X", title: "Hours", from: "2026-11-09", to: "2026-11-09", start: 570, minutes: 90 }], 0), l = text.split("\r\n"); assert.equal(l.filter((x) => x === "BEGIN:VEVENT").length, 3, "what is only asked stays out");
  for (const x of ["DTSTART;VALUE=DATE:20261105", "DTEND;VALUE=DATE:20261106", "SUMMARY:Home\\, sweet", "DTSTART;VALUE=DATE:20261112", "DTEND;VALUE=DATE:20261114", "DTSTART:20261109T093000", "DTEND:20261109T110000", "DTSTAMP:19700101T000000Z"]) assert.ok(l.includes(x), x); assert.equal(text.endsWith("END:VCALENDAR\r\n"), true);
});
test("the pages draw it all, with every word there", () => {
  const read = (x: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${x}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN: Record<string, string> = { ...read("office"), ...read("shell"), ...read("fields"), ...read("work") };
  const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m)); }, fb = new FbView({ t, icon: () => "", today: "2026-11-25" }), g = globalThis as { document?: unknown }; g.document = { documentElement: { lang: "en", dir: "ltr" }, querySelector: () => null };
  const v = new WorkView({ t, money: (n) => String(n), icon: () => "", chip: (s) => s, nav: {} as never, today: "2026-11-25", exitSurvey: () => fb.exitDoor() }), E = v.wf.E; v.act("wk:wf:sample"); v.act("wk:py:sample"); const id = (r: string): string => E.person(r)!.id, page = (who: string, p: string): string => { v.input("wk:wf:who", who); return v.draw("lynkhr", p); }, mia = id("E-DE-S1");
  assert.ok(page("hr", "hr_joining").includes(EN["lr_exit_none"]!)); fb.act("of:fb:sample"); page("hr", "hr_joining"); v.act("wk:lh:setexit"); assert.ok(v.desk.desk.exit);
  page(mia, "hr_joining"); v.input("wk:lh:f:nod", "2026-12-31"); v.act("wk:lh:notice"); assert.ok(page(mia, "hr_joining").includes("wk:lh:unnotice")); assert.ok(page("hr", "hr_waiting").includes("Mia Schulz")); E.decideChange(E.noticeOf(mia)!.id, true, "owner"); assert.ok(page(mia, "hr_joining").includes("wk:lh:exs:5")); v.act("wk:lh:exs:4"); v.act("wk:lh:exit"); assert.ok(v.draw("lynkhr", "hr_joining").includes(EN["lr_exit_ok"]!));
  page(mia, "hr_leave"); for (const [k, x] of [["hod", "2026-12-01"], ["hos", "09:00"], ["hoe", "10:30"]]) v.input(`wk:lh:f:${k}`, x!); v.act("wk:lh:hours"); assert.ok(v.draw("lynkhr", "hr_leave").includes(EN["wf_ok_saved"]!)); assert.ok(page(id("E-DE-M1"), "hr_waiting").includes("09:00–10:30"));
  page("hr", "hr_letters"); v.input("wk:lh:f:ltkind", "contract"); v.input("wk:lh:f:ltwho", mia); v.act("wk:lh:makeletter"); const l = v.desk.desk.letters.find((x) => x.kind === "contract")!; assert.ok(l, "made"); assert.ok(v.draw("lynkhr", "hr_letters").includes(`wk:lh:tosign:${l.id}`)); v.act(`wk:lh:tosign:${l.id}`); page(mia, "hr_letters"); v.act(`wk:lh:letter:${l.id}`); assert.ok(v.draw("lynkhr", "hr_letters").includes(`wk:lh:sign:${l.id}`)); v.act(`wk:lh:sign:${l.id}`); assert.ok(page("hr", "hr_waiting").includes(EN["lr_sign"]!));
  const r = v.pay.P.runs[0] ?? v.pay.P.calculate("2026-11", "hr"); assert.ok(r.id, JSON.stringify(r)); v.pay.run = r.id!; const p1 = v.pay.P.run(r.id!)!.slips[0]!.person; page("owner", "hr_payroll"); v.act(`wk:py:slipopen:${r.id}:${p1}`); assert.ok(v.draw("lynkhr", "hr_payroll").includes(`wk:py:slip:${r.id}:${p1}:pdf`));
  const s = E.hire({ ref: "E-NEW", name: "New Person", kind: "permanent", day: "2026-12-15", position: "IE-S3", country: "IE", reason: "x" }, "owner").id!; assert.ok(page(s, "hr_record").includes(EN["lr_before"]!)); assert.ok(page(s, "hr_joining").length > 400); assert.ok(page("hr", "hr_joining").includes("New Person")); delete g.document;
});
