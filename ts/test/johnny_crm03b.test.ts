/** Johnny's task CRM-03B (catalog/requirements.v1.json): "Deal room collaboration". Johnny manages enterprise sales at Microsoft with
 *  invented sample people and companies. The deal of CRM-03 worked by its team: notes that mention team members, tasks with owners
 *  and days, and each person's own email and calendar kept in step through a provider in the sandbox. Passes when only the team is
 *  told of a mention, every task has an owner and a date, nothing syncs without the person's consent and a synced meeting joins the
 *  timeline once. Proves COL-001. Every expected figure is worked by hand beside it (TST-001). Times are UTC. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDeals } from "../src/deallive.js";
import { LiveDealRoom, SandboxMailCalendar } from "../src/dealroomlive.js";
import type { DrRaw } from "../src/dealroomlive.js";

const TEAM = [{ id: "owner", role: "owner", team: "" }, { id: "johnny", role: "manager", team: "enterprise" }, { id: "ana", role: "staff", team: "enterprise" }, { id: "lee", role: "staff", team: "enterprise" },
  { id: "omar", role: "staff", team: "smb" }, { id: "zoe", role: "staff", team: "smb" }];

function setUp() {
  const clock = { t: "2027-01-11T08:00Z" }, crm = new LiveCRM(TEAM, () => clock.t.slice(0, 10)), D = new LiveDeals(crm, TEAM);
  const acc = (name: string): string => crm.addAccount({ name, country: "US" }, "ana").id!, con = (name: string, email: string, account: string): string => crm.addContact({ name, email, accounts: [{ account, role: "" }] }, "ana").id!;
  const contoso = acc("Contoso Ltd"), fabrikam = acc("Fabrikam Inc");
  const avery = con("Avery Brooks", "avery@contoso.example", contoso), morgan = con("Morgan Diaz", "morgan@contoso.example", contoso), robin = con("Robin Hale", "robin@fabrikam.example", fabrikam);
  assert.ok(D.savePipeline({ id: "P1", name: "Enterprise", chances: {}, exit: {}, playbook: {} }, "johnny").ok);
  const deal = (name: string, account: string, who: string): string => D.deal(Number(D.open({ name, account, pipeline: "P1", amount: 120_000_000, currency: "USD", close: "2027-03-31" }, who).id))!.id;
  const roll = deal("Contoso global rollout", contoso, "ana"), fab = deal("Fabrikam renewal", fabrikam, "lee");
  assert.ok(D.addMember(1, "lee", "sales_engineer", "ana").ok); assert.ok(D.addMember(1, "zoe", "legal", "ana").ok);
  const door = new SandboxMailCalendar(), signed = { on: true }, R = new LiveDealRoom(D, door, () => clock.t, () => signed.on);
  return { clock, crm, D, door, signed, R, contoso, avery, morgan, robin, roll, fab, deal };
}

test("CRM-03B: only the team is told, every task has an owner and a day, nothing syncs without consent, a meeting joins once", () => {
  const { clock, crm, D, door, signed, R, contoso, avery, morgan, robin, roll, fab, deal } = setUp();

  // 1. Notes. Only those who see the deal write; a mention reaches people of the deal team only, once each, never the writer.
  assert.equal(R.note(roll, "Hello", [], "omar").why, "dl_why_access"); assert.equal(R.view(roll, "omar"), null);
  assert.equal(R.note(roll, "Omar, please look", ["omar"], "ana").why, "dr_why_mention", "Omar is not on the team");
  assert.equal(R.note(roll, "Owner, please look", ["owner"], "ana").why, "dr_why_mention", "the owner may see the deal but is not on its team");
  assert.equal(R.note(roll, "  ", [], "ana").why, "dr_why_note");
  assert.deepEqual([R.notes.length, R.alerts.length], [0, 0], "a refused note tells nobody");
  const n1 = R.note(roll, "Legal wants the data terms before Friday. The price floor is confidential.", ["zoe", "lee", "zoe", "ana"], "ana").id!;
  //    Zoe, Lee, Zoe again and Ana herself: 4 names, 3 people, 2 told.
  assert.deepEqual(R.alerts.map((a) => [a.to, a.message, a.deal, a.ref]), [["zoe", "deal_mention", roll, n1], ["lee", "deal_mention", roll, n1]]);
  assert.ok(!JSON.stringify(R.alerts).includes("confidential"), "the message never repeats the note's words");
  assert.deepEqual([R.alertsFor("zoe").length, R.alertsFor("ana").length, R.alertsFor("omar").length], [1, 0, 0]);
  assert.equal(R.read(R.alertsFor("zoe")[0]!.id, "lee").why, "fa_why_state", "nobody reads another person's message"); assert.ok(R.read(R.alertsFor("zoe")[0]!.id, "zoe").ok);
  //    Taking a note back: the writer only; Lee's unread mention goes, Zoe's read one stays as history, the words are gone.
  assert.equal(R.takeBack(n1, "lee").why, "dr_why_own_note"); assert.ok(R.takeBack(n1, "ana").ok); assert.equal(R.takeBack(n1, "ana").why, "fa_why_state");
  assert.deepEqual([R.alertsFor("lee").length, R.alertsFor("zoe").length, R.view(roll, "lee")!.notes[0]!.text], [0, 1, ""]);

  // 2. Tasks: an owner on the team and a real day from today on, always.
  assert.equal(R.task(roll, { text: "Send the terms", owner: "", due: "2027-01-15" }, "ana").why, "dr_why_owner");
  assert.equal(R.task(roll, { text: "Send the terms", owner: "omar", due: "2027-01-15" }, "ana").why, "dr_why_owner");
  for (const due of ["", "2027-02-30", "2027-01-10", "Friday"]) assert.equal(R.task(roll, { text: "Send the terms", owner: "zoe", due }, "ana").why, "dr_why_due", due);
  const t1 = R.task(roll, { text: "Send the data terms", owner: "zoe", due: "2027-01-15" }, "ana").id!, t2 = R.task(roll, { text: "Prepare the demo", owner: "lee", due: "2027-01-13" }, "lee").id!, t3 = R.task(roll, { text: "Call the CFO", owner: "zoe", due: "2027-01-12" }, "johnny").id!;
  assert.deepEqual(R.alerts.filter((a) => a.message === "task_assigned").map((a) => [a.to, a.ref]), [["zoe", t1], ["zoe", t3]], "Lee gave the demo to himself: nobody is told");
  assert.deepEqual(R.mine("zoe").map((t) => t.id), [t3, t1], "nearest day first");
  assert.equal(R.done(t1, "lee").why, "dl_why_access", "not his, not given by him"); assert.equal(R.give(t1, "omar", "ana").why, "dr_why_owner");
  assert.ok(R.done(t3, "zoe").ok); assert.equal(R.done(t3, "zoe").why, "fa_why_state");
  //    A person with an open task cannot leave the team; once it has another owner they can, and the room closes to them at once.
  assert.equal(R.removeMember(roll, "zoe", "ana").why, "dr_why_open_tasks"); assert.equal(R.removeMember(roll, "ana", "johnny").why, "dl_why_person", "the deal keeps its owner");
  assert.equal(R.give(t1, "lee", "ana", "2027-01-09").why, "dr_why_due"); assert.ok(R.give(t1, "lee", "ana", "2027-01-18").ok);
  assert.equal(R.removeMember(roll, "zoe", "lee").why, "dl_why_access"); assert.ok(R.removeMember(roll, "zoe", "ana").ok);
  assert.deepEqual([R.view(roll, "zoe"), R.alertsFor("zoe").length, R.alerts.some((a) => a.to === "zoe")], [null, 0, false]);
  assert.ok(R.tasks.every((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.due) && !!t.owner)); assert.ok(R.tasks.filter((t) => !t.done).every((t) => D.byId(t.deal)!.team.some((m) => m.who === t.owner)));
  //    LynkProj shows the room's tasks beside the plan, as frozen copies: 1 plan step + 3 tasks = 4 steps.
  assert.ok(D.addPlanStep(1, { side: "buyer", text: "Share the security questions", due: "2027-01-20" }, "ana").ok);
  const plan = D.plans("lee").find((p) => p.deal === "Contoso global rollout")!; assert.deepEqual(plan.steps.map((s) => [s.n, s.side, s.owner, !!s.done]), [[1, "buyer", "", false], [2, "seller", "lee", false], [3, "seller", "lee", false], [4, "seller", "zoe", true]]);
  assert.ok(Object.isFrozen(plan.steps[1])); assert.equal(D.plans("omar").length, 0);

  // 3. Consent. No provider: soon. Nobody connects another person's mailbox, not even the owner. Asked is not consent.
  signed.on = false; assert.equal(R.ask("ana", "calendar", "ana").why, "dr_soon"); signed.on = true;
  assert.equal(R.ask("ana", "calendar", "owner").why, "dr_why_own"); assert.equal(R.pull("ana", "ana").why, "dr_why_connect");
  const ac = R.ask("ana", "calendar", "ana").id!; assert.equal(R.ask("ana", "calendar", "ana").why, "fa_why_state");
  const M = (uid: string, seq: number, subject: string, at: string, people: string[], o: Partial<DrRaw> = {}): DrRaw => ({ uid, seq, subject, at, minutes: 60, people, ...o });
  door.sample["cal-ana"] = [
    M("m1", 0, "Rollout workshop", "2027-01-14T14:00Z", ["ana@contosopartner.example", "Avery@Contoso.example", "stranger@elsewhere.example"]),
    M("m2", 0, "Dentist", "2027-01-13T09:00Z", ["ana@contosopartner.example"]),                                          // nobody LynkCRM knows
    M("m3", 0, "Salary talk with Avery", "2027-01-13T10:00Z", ["avery@contoso.example"], { private: true }),               // marked private
    M("m4", 0, "Before consent", "2027-01-08T10:00Z", ["avery@contoso.example"]),                                          // before the day of consent
    M("m5", 0, "Fabrikam call", "2027-01-13T11:00Z", ["robin@fabrikam.example"])];                                        // Ana is not on that deal
  assert.equal(R.pull("ana", "ana").why, "dr_why_connect", "asked, not granted"); assert.equal(R.items.length, 0);
  assert.equal(R.answer(ac, { granted: true }).why, "fa_why_state", "consent comes with its reference");
  assert.ok(R.answer(ac, { granted: true, ref: "cal-ana" }).ok); assert.equal(R.answer(ac, { granted: true, ref: "x" }).why, "fa_why_state", "answered once");
  assert.equal(R.pull("ana", "johnny").why, "dr_why_own", "not even her manager reads her calendar");
  //    m1 joins; m2, m3 and m5 are left where they are (3); m4 is never handed over.
  const p1 = R.pull("ana", "ana").pull!; assert.deepEqual([p1.joined, p1.already, p1.waiting, p1.left], [1, 0, 0, 3]);
  assert.deepEqual(R.view(roll, "lee")!.items.map((x) => [x.kind, x.subject, x.at, x.contacts, x.via]), [["meeting", "Rollout workshop", "2027-01-14T14:00Z", [avery], ["ana"]]]);
  const kept = JSON.stringify([R.items, R.waiting, R.pulls, R.log, crm.log]); for (const w of ["stranger", "Dentist", "Salary", "Before consent", "Fabrikam call"]) assert.ok(!kept.includes(w), `${w} is kept nowhere`);

  // 4. The same meeting joins once: read again, and from Lee's calendar too. Moved by an hour it updates its one line.
  const lc = R.ask("lee", "calendar", "lee").id!; assert.ok(R.answer(lc, { granted: true, ref: "cal-lee" }).ok);
  door.sample["cal-lee"] = [M("m1", 0, "Rollout workshop", "2027-01-14T14:00Z", ["avery@contoso.example"]), M("m5", 0, "Fabrikam call", "2027-01-13T11:00Z", ["robin@fabrikam.example"])];
  assert.deepEqual([R.pull("ana", "cloud").pull!.already, R.pull("lee", "lee").pull].map((x) => (typeof x === "number" ? x : [x!.joined, x!.already])), [1, [1, 1]]);
  door.sample["cal-ana"]![0] = M("m1", 1, "Rollout workshop", "2027-01-14T15:00Z", ["avery@contoso.example"]);
  assert.equal(R.pull("ana", "ana").pull!.updated, 1); assert.equal(R.pull("lee", "lee").pull!.updated, 0, "an older copy never takes it back");
  const m1 = R.items.filter((x) => x.uid === "m1"); assert.deepEqual([m1.length, m1[0]!.at, m1[0]!.via], [1, "2027-01-14T15:00Z", ["ana", "lee"]]);
  const lines = (): number => crm.timeline(contoso).filter((e) => e.kind === "deal_meeting").length; assert.equal(lines(), 1, "once on the customer's timeline");
  //    The provider does not answer: nothing counts as read, and it is said.
  const real = door.items.bind(door); door.items = () => null as never; const pulls = R.pulls.length; assert.equal(R.pull("ana", "ana").why, "mq_s_unknown"); assert.equal(R.pulls.length, pulls); door.items = real;
  door.sample["cal-ana"]![0] = M("m1", 2, "Rollout workshop", "2027-01-14T15:00Z", ["avery@contoso.example"], { cancelled: true });
  R.pull("ana", "ana"); assert.deepEqual([R.items.find((x) => x.uid === "m1")!.cancelled, lines()], [true, 1]);

  // 5. Tasks in a person's own calendar, only while it is connected. Lee's went live with t2 and t1 open: 2 entries. Zoe has none.
  assert.deepEqual(door.calendars["cal-lee"]!.map((e) => [e.uid, e.at, e.cancelled]), [[`task:${t2}`, "2027-01-13", false], [`task:${t1}`, "2027-01-18", false]]);
  assert.ok(R.done(t2, "lee").ok); assert.ok(R.give(t1, "ana", "ana").ok);
  assert.deepEqual([door.calendars["cal-lee"]!.map((e) => e.cancelled), door.calendars["cal-ana"]!.map((e) => [e.uid, e.cancelled])], [[true, true], [[`task:${t1}`, false]]]);
  door.sample["cal-ana"]!.push(M(`task:${t1}`, 0, "Send the data terms", "2027-01-18T00:00Z", ["avery@contoso.example"])); assert.equal(R.pull("ana", "ana").pull!.joined, 0, "its own task never comes back as a meeting");

  // 6. A meeting planned in the room goes to the planner's calendar and joins once when it is read back. Nobody is invited.
  assert.equal(R.plan(roll, { title: "Board review", at: "2027-01-10T09:00Z", minutes: 45, contacts: [morgan] }, "ana").why, "dr_why_meeting", "in the past");
  assert.equal(R.plan(roll, { title: "Board review", at: "2027-01-21T09:00Z", minutes: 45, contacts: [robin] }, "ana").why, "crl_why_missing", "a contact of another customer");
  const planned = R.plan(roll, { title: "Board review", at: "2027-01-21T09:00Z", minutes: 45, contacts: [morgan] }, "ana"); assert.ok(planned.ok, planned.why ?? "");
  const mt = R.items.find((x) => x.id === planned.id)!;
  assert.deepEqual(door.calendars["cal-ana"]!.at(-1), { uid: mt.uid, title: "Board review", at: "2027-01-21T09:00Z", minutes: 45, cancelled: false });
  door.sample["cal-ana"]!.push(M(mt.uid, 0, "Board review", "2027-01-21T09:00Z", ["morgan@contoso.example"])); R.pull("ana", "ana");
  assert.deepEqual([R.items.filter((x) => x.uid === mt.uid).length, lines()], [1, 2]);

  // 7. Email has its own consent. With two open deals at one customer the person chooses, and nobody else sees it before that.
  const second = deal("Contoso devices", contoso, "ana"); door.sample["mail-ana"] = [M("e1", 0, "Re: device prices", "2027-01-11T12:00Z", ["avery@contoso.example"]), M("e2", 0, "Lunch?", "2027-01-11T12:30Z", ["avery@contoso.example"])];
  R.pull("ana", "ana"); assert.equal(R.items.filter((x) => x.kind === "email").length + R.waiting.length, 0, "a calendar's consent is not an email consent");
  const am = R.ask("ana", "email", "ana").id!; assert.ok(R.answer(am, { granted: true, ref: "mail-ana" }).ok); assert.equal(R.pull("ana", "ana").pull!.waiting, 2);
  R.pull("ana", "ana"); assert.equal(R.waiting.length, 2, "waiting once each"); assert.ok(!JSON.stringify(R.view(roll, "lee")).includes("device prices"));
  const [w1, w2] = R.waiting; assert.equal(R.choose(w1!.id, second, "lee").why, "fa_why_state", "not Lee's to choose"); assert.equal(R.choose(w1!.id, fab, "ana").why, "dl_why_access");
  assert.ok(R.choose(w1!.id, second, "ana").ok); assert.ok(R.choose(w2!.id, "", "ana").ok); const again = R.pull("ana", "ana").pull!; assert.equal(again.waiting, 0);
  assert.deepEqual(R.view(second, "ana")!.items.map((x) => x.subject), ["Re: device prices"]); assert.equal(R.view(second, "lee"), null, "Lee is not on the devices deal");
  //    Taken out by the person who brought it, it never comes back.
  const e1 = R.items.find((x) => x.uid === "e1")!; assert.equal(R.takeOut(e1.id, "johnny").why, "dr_why_brought"); assert.ok(R.takeOut(e1.id, "ana").ok); R.pull("ana", "ana"); assert.equal(R.items.some((x) => x.uid === "e1"), false);

  // 8. Ended: nothing more comes in or goes out from that moment, and what already joined stays.
  assert.equal(R.end("ana", "calendar", "owner").why, "dr_why_own"); assert.ok(R.end("ana", "calendar", "ana").ok); assert.deepEqual(door.ended, ["cal-ana"]);
  const before = [R.items.length, door.calendars["cal-ana"]!.length]; door.sample["cal-ana"]!.push(M("m9", 0, "After the end", "2027-01-22T09:00Z", ["avery@contoso.example"]));
  assert.ok(R.end("ana", "email", "ana").ok); assert.equal(R.pull("ana", "cloud").why, "dr_why_connect"); assert.ok(R.task(roll, { text: "Send the minutes", owner: "ana", due: "2027-01-19" }, "lee").ok);
  assert.deepEqual([R.items.length, door.calendars["cal-ana"]!.length], before);
  //    A person may connect again later, with a new consent that starts on its own day.
  clock.t = "2027-01-20T08:00Z"; const a2 = R.ask("ana", "calendar", "ana").id!; assert.ok(R.answer(a2, { granted: false }).ok); assert.equal(R.pull("ana", "ana").why, "dr_why_connect", "refused is not consent");
  assert.ok(R.late(R.mine("ana")[0]!)); assert.deepEqual(R.mine("ana").map((t) => t.due), ["2027-01-18", "2027-01-19"]);
});
