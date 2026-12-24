/** Johnny's task GRW-02 (catalog/requirements.v1.json): "The right time for each customer". Johnny runs marketing operations at
 *  Microsoft with 2,000 invented people in Kigali (UTC+2), Paris (UTC+1) and Los Angeles (UTC-8). A launch lands in the night for
 *  some of them; each person's best hour is suggested from what they opened before; people who stopped opening get fewer messages.
 *  Passes when nothing goes out in anyone's quiet hours, best time is only a labelled suggestion inside consent and caps, a tenth is
 *  sent at once to compare, and too few people is said, never judged. Every figure is worked by hand beside it (TST-001).
 *  Minute 0 is midnight UTC. LynkGrow alone. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGrow, grOutbox, grDomainCheck } from "../src/growlive.js";
import type { GrPerson, GrContact, GrStep } from "../src/growlive.js";
import { GrowTime, gtLocal, gtAwake } from "../src/growtime.js";

const PEOPLE: GrPerson[] = [{ id: "grace", name: "Grace", role: "owner", business: "fabrikam" }, { id: "ana", name: "Ana", role: "manager", business: "fabrikam" }, { id: "johnny", name: "Johnny", role: "staff", business: "fabrikam" }];
const DAY = 1440, H = 60, TZ: Record<string, number> = { RW: 120, FR: 60, US: -480 };
const off = (c: GrContact): number => TZ[c.country]!;
const ONE: GrStep[] = [{ kind: "send", channel: "email", message: "News (sample)" }];
let clock = 0;
const land = (i: number): string => i <= 1000 ? "RW" : i <= 1500 ? "FR" : "US";
/** 1 to 1000 in Rwanda, 1001 to 1500 in France, 1501 to 2000 in the United States; every tenth never agreed to email. */
function team(n = 2000) {
  clock = 0;
  const box = grOutbox(), added = new Set(["mail.fabrikam.example"]), G = new LiveGrow(PEOPLE, "fabrikam", () => clock, box, grDomainCheck(added)), T = new GrowTime(G, off);
  G.addContacts(Array.from({ length: n }, (_, j) => { const i = j + 1; return { key: `c${i}`, name: `Sample ${i}`, email: `p${i}@sample.example`, country: land(i), language: "en", consent: (i % 10 ? { email: "asked" } : {}) as Record<string, string> }; }), "ana");
  G.addDomain("mail.fabrikam.example", "ana"); G.verifyDomain("mail.fabrikam.example", "ana"); G.setSeeds([{ name: "Test", email: "test@fabrikam.example", phone: "+250700000001" }], "ana");
  const seg = G.addSegment("Everyone", "dynamic", { rules: [{ field: "language", op: "eq", value: "en" }] }, "ana").id!;
  return { G, T, seg, box };
}
function ship(G: LiveGrow, seg: string, timing: "now" | "best", steps = ONE): string {
  const id = G.create({ name: "News", segment: seg, steps, domain: "mail.fabrikam.example", timing }, "ana").id!;
  assert.ok("entered" in G.simulate(id, "ana")); assert.ok(G.test(id, "ana").ok); assert.ok(G.submit(id, "ana").ok); assert.ok(G.approve(id, "grace").ok); assert.ok(G.launch(id, "grace").ok);
  return id;
}
/** Every hour until a moment. */
const until = (G: LiveGrow, to: number): void => { while (clock < to) { clock += H; G.tick(); } };

test("GRW-02: nobody is written to in their night, and a waiting message checks consent again", () => {
  const { G, seg } = team();
  // 09:00 UTC is 11:00 in Kigali, 10:00 in Paris and 01:00 in Los Angeles (quiet from 21:00 to 08:00).
  clock = 9 * H; const id = ship(G, seg, "now");
  assert.equal(G.sentBy(id), 1350);                                // 90% of 1,500 (Kigali and Paris); 10% never agreed
  assert.equal(G.count(id, "waiting"), 500);                       // all of Los Angeles waits, its consent is checked at the time
  assert.equal(G.reports.get(id)![0]!.reached, 2000);
  assert.ok(G.unsubscribe("c1501", "email", id).ok);               // withdraws while the message waits
  until(G, 15 * H); assert.equal(G.sentBy(id), 1350);              // 15:00 UTC is 07:00 there: still quiet
  until(G, 16 * H);                                                // 08:00 there
  assert.equal(G.sentBy(id), 1350 + 449);                          // 450 agreed, one withdrew
  assert.equal(G.reports.get(id)![0]!.reached, 2000);              // a message that waited is not counted twice
  assert.equal(G.reports.get(id)![0]!.skipped.no_consent, 200);    // 10% of 2,000, once each
  for (const s of G.sends.filter((x) => !x.test)) { const h = gtLocal(s.at, off(G.contacts.get(s.key)!)).hour; assert.ok(h >= 8 && h < 21, `${s.key} at ${h}`); }
  // the edges: 20:59 may go; 21:00 waits 11 hours; 07:59 waits one minute (UTC)
  assert.equal(gtAwake(20 * H + 59, 0), 20 * H + 59); assert.equal(gtAwake(21 * H, 0), DAY + 8 * H); assert.equal(gtAwake(7 * H + 59, 0), 8 * H);
  // half-hour zones and a zone west of UTC: Kathmandu (+345) at 00:00 UTC is 05:45, so 2 h 15 min to 08:00; Los Angeles at 03:00 UTC is 19:00 the day before
  assert.equal(gtAwake(0, 345), 135); assert.deepEqual(gtLocal(3 * H, -480), { hour: 19, start: -16 * H });
});

test("GRW-02: the best hour rests on the person's own history, then on a group of enough people, then on the default", () => {
  const { G, T, seg } = team();
  const put = (key: string, hourLocal: number, times: number, kind: "opened" | "clicked" | "purchased" = "opened"): void => { const c = G.contacts.get(key)!; for (let d = 1; d <= times; d++) c.events.push({ kind, campaign: "OLD", at: d * DAY + hourLocal * H - off(c) }); };
  clock = 30 * DAY + 9 * H;
  put("c1", 19, 5); put("c1", 9, 4);                              // own: 5 at 19:00 against 4 at 09:00
  put("c2", 14, 3); put("c2", 11, 3);                             // equal: the earlier hour
  put("c3", 23, 9); put("c3", 12, 1);                             // mostly opens at 23:00, which is quiet: 12:00
  put("c4", 18, 4);                                               // 4 is not enough: the group
  put("c5", 7, 8);                                                // only in quiet hours: the group
  put("c6", 16, 9, "purchased");                                  // buying is not reading
  assert.deepEqual(T.pick(G.contacts.get("c1")!), { hour: 19, basis: "own", from: 9 });
  assert.deepEqual(T.pick(G.contacts.get("c2")!), { hour: 11, basis: "own", from: 6 });
  assert.deepEqual(T.pick(G.contacts.get("c3")!), { hour: 12, basis: "own", from: 10 });
  // Kigali's group: 9 + 6 + 10 + 4 + 8 = 37 events of 5 people. Hours: 19 has 5, 9 has 4, 18 has 4, so 19:00.
  for (const k of ["c4", "c5", "c6"]) assert.deepEqual(T.pick(G.contacts.get(k)!), { hour: 19, basis: "group", from: 37 });
  // France: 4 people with 40 events is under 5 people, so the default and never "the four of them"
  for (const k of ["c1001", "c1002", "c1003", "c1004"]) put(k, 17, 10);
  clock += DAY;                                                    // the groups are worked out once a day
  assert.deepEqual(T.pick(G.contacts.get("c1005")!), { hour: 10, basis: "default", from: 0 });
  // over the whole audience: 7 with their own hour (c1, c2, c3 and the four in France), 997 by group, 996 by the default
  const s = T.suggest(seg);
  assert.deepEqual([s.label, s.people, s.basis], ["suggestion", 2000, { own: 7, group: 997, default: 996 }]);
  assert.equal(s.hours[19], 998); assert.equal(s.hours[10], 996); assert.equal(s.hours[17], 4); assert.equal(s.hours.reduce((a, b) => a + b, 0), 2000);
  // history older than 90 days no longer counts
  clock = 130 * DAY; assert.equal(T.pick(G.contacts.get("c1")!).basis, "default");
});

test("GRW-02: best time waits less than a day, keeps a tenth to compare and says when it cannot judge", () => {
  const { G, T, seg } = team();
  G.contacts.forEach((c) => { if (land(Number(c.key.slice(1))) === "RW") for (let d = 1; d <= 5; d++) c.events.push({ kind: "opened", campaign: "OLD", at: d * DAY + 19 * H - 120 }); });
  clock = 20 * DAY + 9 * H; const at = clock, id = ship(G, seg, "best");
  // every tenth of 2,000 people is timed "now" (200: 100 Kigali, 50 Paris, 50 Los Angeles). They are c1, c11, c21 and so on, and all agreed.
  // At launch: Kigali's 100 (11:00) and Paris's 50 (10:00) go; Paris's best hour is the default 10:00, which is now: 450, of whom 400 agreed.
  assert.equal(G.sentBy(id), 100 + 50 + 400);
  until(G, at + 23 * H);
  // Kigali's other 900 at 19:00 local, 17:00 UTC: 800 agreed; Los Angeles: 50 at 08:00 and 450 (400 agreed) at 10:00 local, 18:00 UTC
  assert.equal(G.sentBy(id), 1800); assert.equal(G.count(id, "waiting"), 0);
  const kigali = G.sends.filter((s) => !s.test && s.campaign === id && s.at === 20 * DAY + 17 * H); assert.equal(kigali.length, 800);
  assert.ok(G.sends.every((s) => s.test || s.at - at < DAY));
  // 40% of the timed 1,600 open (640) and 30% of the 200 sent at once (60): 4,000 less 3,000 basis points
  const got = G.sends.filter((s) => !s.test && s.campaign === id), timed = new Map(G.entries.filter((e) => e.campaign === id).map((e) => [e.key, e.timed]));
  got.filter((s) => timed.get(s.key) === "best").slice(0, 640).forEach((s) => G.event(s.key, "opened", id)); got.filter((s) => timed.get(s.key) === "now").slice(0, 60).forEach((s) => G.event(s.key, "opened", id));
  assert.deepEqual(T.compare(id), { best: { sent: 1600, opened: 640 }, now: { sent: 200, opened: 60 }, enough: true, lift: 1000 });
  // a small shop: 50 people, 45 agreed, 5 sent at once: shown, never judged
  const s = team(50); clock = 9 * H; const j = ship(s.G, s.seg, "best"); until(s.G, 33 * H);
  assert.deepEqual(s.T.compare(j), { best: { sent: 40, opened: 0 }, now: { sent: 5, opened: 0 }, enough: false, lift: null });
});

test("GRW-02: a tired customer gets fewer messages, never more, and only once a person switches it on", () => {
  const { G, T, seg } = team(20);
  // four campaigns in four weeks to 18 people who agreed (20 less c10 and c20); c1 opens none, c2 one, c3 all
  const ids: string[] = [];
  for (let w = 0; w < 4; w++) { clock = w * 7 * DAY + 9 * H; const id = ship(G, seg, "now"); ids.push(id); G.event("c3", "opened", id); if (w === 0) G.event("c2", "opened", id); }
  clock = 3 * 7 * DAY + 10 * H;
  assert.equal(T.suggestLimit("c1", "email"), 1);                  // 0 of 4
  assert.equal(T.suggestLimit("c2", "email"), null);               // 1 of 4 is 2,500 basis points, not under it
  assert.equal(T.suggestLimit("c3", "email"), null); assert.equal(T.suggestLimit("c10", "email"), null);
  assert.equal(G.why("c1", "email"), null);                        // not switched on: only the business's cap of 3 a week
  assert.equal(T.setTired(true, "johnny").why, "rights"); assert.ok(T.setTired(true, "ana").ok); assert.equal(G.why("c1", "email"), "cap"); assert.equal(G.why("c3", "email"), null);
  // the business's own cap is lower still: the lower one always wins
  assert.ok(G.setCap("email", 1, "grace").ok); assert.equal(G.why("c3", "email"), "cap");
  assert.ok(G.setCap("email", 0, "grace").ok); clock += 8 * DAY; assert.equal(G.why("c1", "email"), "cap");
});

test("GRW-02: the choice is part of what is approved, and the simulation tells the truth about it", () => {
  const { G, seg } = team();
  const steps: GrStep[] = [{ kind: "send", channel: "email", message: "One" }, { kind: "wait", days: 1 }, { kind: "send", channel: "email", message: "Two" }];
  clock = 9 * H; const id = G.create({ name: "Two letters", segment: seg, steps, domain: "mail.fabrikam.example", timing: "best" }, "ana").id!;
  const sim = G.simulate(id, "ana"); assert.ok("entered" in sim); if (!("entered" in sim)) return;
  assert.deepEqual([sim.entered, sim.steps[0]!.sent, sim.steps[2]!.sent, sim.written], [2000, 1800, 1800, 0]); assert.equal(G.sends.length, 0);
  assert.ok(G.test(id, "ana").ok);
  assert.equal(G.edit(id, { timing: "now" }, "ana").why, "not_draft");
  assert.ok(G.submit(id, "ana").ok); assert.ok(G.sendBack(id, "grace", "Send at once instead").ok);
  assert.ok(G.edit(id, { timing: "now" }, "ana").ok);
  assert.equal(G.test(id, "ana").why, "simulate_first");           // a new time is a new version
  assert.ok("entered" in G.simulate(id, "ana")); assert.ok(G.test(id, "ana").ok); assert.ok(G.submit(id, "ana").ok);
  assert.equal(G.approve(id, "ana").ok, false); assert.ok(G.approve(id, "grace").ok);
});
