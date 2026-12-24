/** Johnny's task CRM-07 (catalog/requirements.v1.json): "Campaign journey". Johnny runs marketing operations at Microsoft with
 *  invented sample people. A journey by email, text and in-app goes to 20,000 contacts with consent suppression, a lowered cap, a
 *  branch on opens and an unsubscribe in the middle; leads from forms go into LynkCRM's own lead engine with their source, campaign
 *  and consent; LynkCRM's customer view shows every part with its source and freshness. Passes when: nobody contacted without
 *  consent; unsubscribing stops at once; attribution shown as views. Proves MKT-001 to MKT-004 and C360-003. Every expected figure
 *  is worked by hand beside it (TST-001). The first three tests use LynkGrow alone; the fourth joins LynkCRM. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGrow, grDomainCheck, grOutbox, grCrmDoor, grLeadsDoor } from "../src/growlive.js";
import type { GrPerson, GrStep, GrSimulation } from "../src/growlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveLeads } from "../src/leadlive.js";
import { LiveSuccess } from "../src/successlive.js";
import { c360, c360Marketing, c360Billing, c360Usage, c360Success } from "../src/c360.js";

const PEOPLE: GrPerson[] = [
  { id: "grace", name: "Grace (owner)", role: "owner", business: "fabrikam" }, { id: "ana", name: "Ana (manager)", role: "manager", business: "fabrikam" },
  { id: "kofi", name: "Kofi (accountant)", role: "accountant", business: "fabrikam" }, { id: "johnny", name: "Johnny (staff)", role: "staff", business: "fabrikam" },
  { id: "zoe", name: "Zoe (another business)", role: "owner", business: "contoso" },
];
const DAY = 1440;
let clock = 0;
/** Day -1 is minute 0, day 0 is minute 1440 and so on. */
const day = (d: number): void => { clock = (d + 1) * DAY; };
const key = (i: number): string => `c${String(i).padStart(5, "0")}`;
const I = (k: string): number => Number(k.slice(1));

/** The 20,000 sample contacts. Email for everyone except every 100th; phone for even numbers; the app for every 4th.
 *  Email consent asked unless the number divides by 5; text consent asked for every 10th, given only under contract (not
 *  marketing) for every 6th that is not a 10th; in-app consent asked for every 4th. Languages en, fr, sw in turn; country RW
 *  for odd numbers and KE for even. */
type Row = Parameters<LiveGrow["addContacts"]>[0][number];
function audience(): Row[] {
  const rows: Row[] = [];
  for (let i = 1; i <= 20_000; i++) {
    const consent: Record<string, string> = {};
    if (i % 5 !== 0) consent.email = "asked";
    if (i % 10 === 0) consent.sms = "asked"; else if (i % 6 === 0) consent.sms = "contract";
    if (i % 4 === 0) consent.push = "asked";
    rows.push({ key: key(i), name: `Sample ${i}`, email: i % 100 === 0 ? "" : `p${i}@sample.example`, phone: i % 2 === 0 ? `+25078${String(i).padStart(7, "0")}` : "", app: i % 4 === 0,
      country: i % 2 ? "RW" : "KE", language: ["en", "fr", "sw"][i % 3]!, lifecycle: "customer", industry: "retail", source: "import", score: 0, consent });
  }
  return rows;
}
function team() {
  clock = 0;
  const box = grOutbox(), added = new Set<string>();
  const G = new LiveGrow(PEOPLE, "fabrikam", () => clock, box, grDomainCheck(added));
  return { G, box, added };
}
/** draft, simulate, test on the business's own list, review by someone else, launch: the lifecycle every campaign goes through. */
function ship(G: LiveGrow, id: string): void {
  assert.ok("entered" in G.simulate(id, "ana"));
  assert.ok(G.test(id, "ana").ok); assert.ok(G.submit(id, "ana").ok); assert.ok(G.approve(id, "grace").ok); assert.ok(G.launch(id, "grace").ok);
}
const JOURNEY: GrStep[] = [
  { kind: "send", channel: "email", message: "Rainy season launch (sample)" },          // 0
  { kind: "wait", days: 2 },                                                            // 1
  { kind: "split", event: "opened", yes: 3, no: 4 },                                    // 2
  { kind: "send", channel: "in_app", message: "Your offer (sample)", to: 5 },           // 3
  { kind: "send", channel: "text", message: "Your offer (sample)" },                    // 4
  { kind: "wait", days: 3 },                                                            // 5
  { kind: "send", channel: "email", message: "Last days (sample)" },                    // 6
];

test("CRM-07 on its own: 20,000 contacts, consent, a lowered cap, a branch on opens and an unsubscribe in the middle", () => {
  const { G, box, added } = team();
  assert.equal(G.addContacts(audience(), "johnny").why, "rights", "staff have no LynkGrow rights");
  assert.equal(G.addContacts(audience(), "ana").value, 20_000);
  // Suppressions brought in before anything is sent (each set worked out below, none overlapping another):
  //   do not contact: 19,951 to 20,000                                   = 50
  //   earlier hard bounces: 1 + 250k up to 19,950 (k = 0 to 79)          = 80
  //   earlier email unsubscribes: 2 + 400k up to 19,950 (k = 0 to 49)    = 50  (even, so never one of the odd hard bounces)
  for (let i = 19_951; i <= 20_000; i++) G.suppress(key(i), "do_not_contact", "all", "ana");
  for (let i = 1; i <= 19_950; i += 250) G.suppress(key(i), "hard_bounce", "email", "ana");
  for (let i = 2; i <= 19_950; i += 400) G.suppress(key(i), "unsubscribed", "email", "ana");

  // The cap is only ever lowered: email 3 a week in the register, Ana asks 4 (refused), then 2.
  assert.equal(G.setCap("email", 4, "ana").why, "cap_raise");
  assert.equal(G.setCap("email", 2, "johnny").why, "rights");
  assert.ok(G.setCap("email", 2, "ana").ok);
  // Email goes only from a domain the email partner has checked: SPF, DKIM and DMARC.
  assert.ok(G.addDomain("mail.fabrikam.example", "ana").ok);
  assert.equal(G.verifyDomain("mail.fabrikam.example", "ana").why, "domain_records", "records not added yet");
  added.add("mail.fabrikam.example");
  assert.ok(G.verifyDomain("mail.fabrikam.example", "ana").ok);
  assert.ok(G.setSeeds([{ name: "Ana test", email: "ana.test@fabrikam.example", phone: "+250700000001" }, { name: "Grace test", email: "grace.test@fabrikam.example", phone: "+250700000002" }], "ana").ok);

  // Day -1: the newsletter to every 8th contact from 1 (1, 9, 17 ... 19,993) = 2,500 people.
  day(-1);
  const news = G.addSegment("Newsletter list", "static", { keys: Array.from({ length: 2_500 }, (_, j) => key(1 + 8 * j)) }, "ana").id!;
  const N = G.create({ name: "December newsletter", segment: news, steps: [{ kind: "send", channel: "email", message: "News (sample)" }], domain: "mail.fabrikam.example" }, "ana").id!;
  ship(G, N);
  // Not entered: do not contact 19,953 + 8k up to 20,000 (k = 0 to 5) = 6; earlier hard bounce on 1 + 1,000k (k = 0 to 19) = 20.
  //   Entered 2,500 - 6 - 20 = 2,474. No email consent where the number is 25 + 40k up to 19,950 (k = 0 to 498) = 499.
  //   Sent 2,474 - 499 = 1,975.
  assert.equal(G.count(N, "done"), 2_474);
  assert.equal(G.sentBy(N, "email"), 1_975);
  assert.equal(G.logCount("skipped", N, "do_not_contact"), 6);
  assert.equal(G.logCount("skipped", N, "hard_bounce"), 20);
  assert.equal(G.logCount("skipped", N, "no_consent"), 499);

  // Day 0: the journey to everyone (a dynamic segment of the three languages = 20,000 people), goal: a purchase.
  day(0);
  const all = G.addSegment("Everyone in en, fr, sw", "dynamic", { rules: [{ field: "language", op: "in", value: ["en", "fr", "sw"] }] }, "ana").id!;
  // Preview (MKT-002), the consent check: 20,000 matched; do not contact 50, unsubscribed 50, hard bounce 80; no consent: numbers
  //   dividing by 5 up to 19,950 = 3,990 (none of them among the 130 above, which leave 1 or 2 when divided by 5); no address: every
  //   100th, all already counted as no consent; cap 0 (the newsletter's 1,975 have 1 email of 2). Eligible 20,000 - 4,170 = 15,830.
  const pv = G.preview(all, "email");
  assert.equal(pv.matched, 20_000);
  assert.deepEqual(pv.skipped, { do_not_contact: 50, unsubscribed: 50, hard_bounce: 80, no_consent: 3_990 });
  assert.equal(pv.eligible, 15_830);
  assert.equal(G.addSegment("Rwanda", "dynamic", { rules: [{ field: "country", op: "eq", value: "RW" }] }, "ana").ok, true);
  assert.equal(G.members(G.segments.at(-1)!.id).length, 10_000, "odd numbers");

  const A = G.create({ name: "Rainy season launch", segment: all, steps: JOURNEY, goal: "purchased", domain: "mail.fabrikam.example" }, "ana").id!;
  const sentBefore = G.sends.length, boxBefore = box.count;
  const sim = G.simulate(A, "ana") as GrSimulation;
  // The simulation runs a copy with nobody opening or buying: entered 20,000 - 180 = 19,820; step 0 email sent 15,830, no consent 3,990;
  //   the split sends all 19,820 down "no"; step 4 text: text consent asked for every 10th up to 19,950 = 1,995 (none among the 180),
  //   no consent 19,820 - 1,995 = 17,825; step 6 email on day 5: the 1,975 newsletter people now have 2 emails in 7 days (capped),
  //   15,830 - 1,975 = 13,855 sent, 3,990 no consent.
  assert.equal(sim.entered, 19_820);
  assert.deepEqual(sim.notEntered, { do_not_contact: 50, unsubscribed: 50, hard_bounce: 80 });
  assert.deepEqual([sim.steps[0]!.sent, sim.steps[0]!.skipped], [15_830, { no_consent: 3_990 }]);
  assert.deepEqual([sim.steps[2]!.yes, sim.steps[2]!.no], [0, 19_820]);
  assert.deepEqual([sim.steps[4]!.sent, sim.steps[4]!.skipped], [1_995, { no_consent: 17_825 }]);
  assert.deepEqual([sim.steps[6]!.sent, sim.steps[6]!.skipped], [13_855, { no_consent: 3_990, cap: 1_975 }]);
  assert.equal(sim.written, 0);
  assert.equal(G.sends.length, sentBefore, "the simulation wrote nothing");
  assert.equal(box.count, boxBefore, "and sent nothing");
  ship(G, A);
  assert.equal(G.count(A, "active") + G.count(A, "waiting"), 19_820);
  // Step 0 sent at once: 15,830.
  assert.equal(G.sentBy(A, "email"), 15_830);

  // Day 0: hard bounces on 11 + 500k (k = 0 to 39) = 40 (all had consent: 11 + 500k leaves 1 when divided by 5); a complaint from 7.
  const step0 = new Map(G.sends.filter((s) => s.campaign === A).map((s) => [s.key, s.id]));
  for (let i = 11; i <= 20_000; i += 500) assert.ok(G.bounce(step0.get(key(i))!, true).ok);
  assert.ok(G.complaint(step0.get(key(7))!).ok);
  // Day 1: unsubscribes from 3 + 1,000k (k = 0 to 19) = 20, in the middle of the journey; they leave it at once.
  day(1);
  for (let i = 3; i <= 20_000; i += 1000) assert.ok(G.unsubscribe(key(i), "email", A).ok);
  assert.equal(G.count(A, "exited"), 61, "40 bounces + 1 complaint + 20 unsubscribes");
  // Opens from everyone emailed whose number divides by 3, except those who left:
  //   emailed and divisible by 3: multiples of 3 up to 19,950 = 6,650, less multiples of 15 (no consent) 1,330 = 5,320, less the
  //   unsubscribed-before 2 + 400k with k = 1, 4 ... 49 (17) and hard bounces 1 + 250k with k = 2, 5 ... 77 (26) = 5,277;
  //   less this week's bounces 11 + 500k with k = 2, 5 ... 38 (13) and unsubscribes 3 + 1,000k with k = 0, 3 ... 18 (7) = 5,257.
  let opens = 0;
  for (const [k] of step0) if (I(k) % 3 === 0 && !G.entries.some((e) => e.campaign === A && e.key === k && e.state === "exited")) { G.event(k, "opened", A); opens++; }
  assert.equal(opens, 5_257);

  // Day 2: the split. Yes (opened) 5,257 to in-app; no 19,820 - 61 - 5,257 = 14,502 to text.
  day(2); G.tick();
  const rep = G.reports.get(A)!;
  assert.deepEqual([rep[2]!.yes, rep[2]!.no], [5_257, 14_502]);
  // In-app needs the app and in-app consent (every 4th): openers that divide by 12 = multiples of 12 up to 19,950 (1,662) less
  //   multiples of 60 (332) = 1,330 (none of the left-out sets are multiples of 4). 5,257 - 1,330 = 3,927 without in-app consent.
  assert.deepEqual([rep[3]!.sent, rep[3]!.skipped], [1_330, { no_consent: 3_927 }]);
  // Text: every 10th up to 19,950 = 1,995, none of them emailed (they divide by 5) so none opened; the "contract" consents count as
  //   none for marketing: 14,502 - 1,995 = 12,507 without text consent.
  assert.deepEqual([rep[4]!.sent, rep[4]!.skipped], [1_995, { no_consent: 12_507 }]);

  // Day 4: purchases from every multiple of 21 (the goal). Still in the journey: multiples of 21 up to 19,950 (950) less those
  //   kept out (unsubscribed before 7,602 and 16,002; hard bounces 2,751, 8,001, 13,251, 18,501) = 944, less those who left this
  //   week (bounces 4,011 and 14,511; unsubscribe 3,003) = 941.
  day(4);
  for (let i = 21; i <= 20_000; i += 21) G.event(key(i), "purchased", "");
  // Day 5: goals leave first (941); the last email: email consent among the 19,759 still in = 15,830 emailed - 61 left - 751 buyers
  //   who had consent (941 less the 190 multiples of 105) = 15,018; no consent 18,818 - 15,018 = 3,800; capped: the newsletter's
  //   1,975 less its buyers (105 + 168t with t not a multiple of 5 = 95, less 8,001 kept out = 94) = 1,881; sent 15,018 - 1,881 = 13,137.
  day(5); G.tick();
  assert.equal(G.count(A, "goal"), 941);
  assert.deepEqual([rep[6]!.sent, rep[6]!.skipped], [13_137, { no_consent: 3_800, cap: 1_881 }]);
  assert.equal(G.count(A, "done"), 18_818);
  assert.equal(G.logCount("skipped", A, "cap"), 1_881);

  // Nobody contacted without consent, nothing after an unsubscribe, nothing to a hard bounce or a complaint.
  const real = G.sends.filter((s) => !s.test);
  assert.equal(real.filter((s) => s.channel === "email" && I(s.key) % 5 === 0).length, 0);
  assert.equal(real.filter((s) => s.channel === "text" && I(s.key) % 10 !== 0).length, 0);
  assert.equal(real.filter((s) => s.channel === "in_app" && I(s.key) % 4 !== 0).length, 0);
  const gone = new Set([...Array.from({ length: 20 }, (_, k) => key(3 + 1000 * k)), ...Array.from({ length: 40 }, (_, k) => key(11 + 500 * k)), key(7)]);
  assert.equal(real.filter((s) => gone.has(s.key) && s.at > 1440).length, 0, "after leaving: not one more message");
  assert.equal(real.filter((s) => I(s.key) >= 19_951).length, 0, "do not contact");
  // Every send and every skip is in the compliance log: 1,975 + 15,830 + 1,330 + 1,995 + 13,137 = 34,267 sends.
  assert.equal(G.logCount("sent"), 34_267);
  assert.equal(real.length, 34_267);
  // Test sends went only to the business's own list: 2 people × (1 newsletter step + 4 journey send steps) = 10, marked test.
  assert.equal(G.sends.filter((s) => s.test).length, 10);
  assert.equal(box.count, 34_277);

  // Attribution (MKT-004), a view: each of the 941 buyers spent 100.00 (10,000 minor units) on day 4. Buyers with email consent
  //   (751) were touched by the launch; the 94 newsletter people among them also by the newsletter the day before. Buyers without
  //   email consent (190) were touched only if texted, the multiples of 210 (95); 95 were untouched.
  //   First touch: newsletter 94 × 10,000 = 940,000; launch (751 - 94 + 95) × 10,000 = 7,520,000; untouched 950,000.
  //   Last touch: launch (751 + 95) × 10,000 = 8,460,000. Linear: the 94 split 5,000 and 5,000: newsletter 470,000, launch
  //   470,000 + 657 × 10,000 + 95 × 10,000 = 7,990,000. Each adds up to 941 × 10,000 = 9,410,000.
  const buys = G.entries.filter((e) => e.campaign === A && e.state === "goal").map((e) => ({ key: e.key, at: 5 * DAY, amount: 10_000 }));
  const first = G.attribution("first_touch", buys), last = G.attribution("last_touch", buys), lin = G.attribution("linear", buys);
  assert.equal(first.label, "view");
  assert.deepEqual(first.rows, [{ campaign: A, credit: 7_520_000 }, { campaign: N, credit: 940_000 }]);
  assert.deepEqual(last.rows, [{ campaign: A, credit: 8_460_000 }]);
  assert.deepEqual(lin.rows, [{ campaign: A, credit: 7_990_000 }, { campaign: N, credit: 470_000 }]);
  for (const v of [first, last, lin]) { assert.equal(v.untouched, 950_000); assert.equal(v.total, 9_410_000); }
});

test("CRM-07 on its own: the lifecycle, rights, tests, sending domains, soft bounces and an experiment", () => {
  const { G, box, added } = team();
  const rows = Array.from({ length: 1_000 }, (_, j) => ({ key: key(j + 1), name: `S${j + 1}`, email: `s${j + 1}@sample.example`, phone: "", app: false, language: "en", country: "RW", consent: { email: "asked" } }));
  G.addContacts(rows, "ana");
  const seg = G.addSegment("All", "dynamic", { rules: [{ field: "language", op: "eq", value: "en" }] }, "ana").id!;
  const steps: GrStep[] = [{ kind: "experiment", variants: [{ name: "A", bp: 4500, to: 1 }, { name: "B", bp: 4500, to: 2 }], holdout_bp: 1000 },
    { kind: "send", channel: "email", message: "Subject A (sample)", to: 3 }, { kind: "send", channel: "email", message: "Subject B (sample)" }];
  assert.equal(G.create({ name: "Test", segment: seg, steps }, "johnny").why, "rights");
  assert.equal(G.create({ name: "Test", segment: seg, steps: [{ ...steps[0]!, holdout_bp: 1500 }, steps[1]!, steps[2]!] }, "ana").why, "experiment_shares", "45 + 45 + 15 is not 100");
  assert.equal(G.create({ name: "Test", segment: seg, steps: [{ kind: "wait", days: 91 }] }, "ana").why, "wait");
  const C = G.create({ name: "Subject test", segment: seg, steps, domain: "news.fabrikam.example" }, "ana").id!;
  assert.equal(G.submit(C, "ana").why, "test_first");
  assert.equal(G.test(C, "ana").why, "simulate_first");
  G.simulate(C, "ana");
  assert.equal(G.test(C, "ana").why, "test_list");
  assert.equal(G.setSeeds([{ name: "x", email: "s5@sample.example" }], "ana").why, "test_customer", "a customer is never a test address");
  assert.equal(G.setSeeds(Array.from({ length: 11 }, (_, j) => ({ name: `t${j}`, email: `t${j}@fabrikam.example` })), "ana").why, "test_many");
  G.setSeeds([{ name: "Ana test", email: "ana.test@fabrikam.example", phone: "+250700000001" }], "ana");
  assert.equal(G.test(C, "ana").why, "domain", "email from an unchecked domain is refused");
  G.addDomain("news.fabrikam.example", "ana"); added.add("news.fabrikam.example"); G.verifyDomain("news.fabrikam.example", "ana");
  assert.equal(G.test(C, "ana").value, 2, "1 test address × 2 send steps");
  // An edit after the test makes the draft simulate and test again.
  assert.ok(G.submit(C, "ana").ok);
  assert.equal(G.edit(C, { goal: null }, "ana").why, "not_draft");
  assert.equal(G.approve(C, "ana").why, "own", "the builder never approves");
  assert.equal(G.approve(C, "kofi").why, "rights");
  assert.equal(G.approve(C, "zoe").why, "rights", "another business");
  assert.equal(G.sendBack(C, "grace", " ").why, "reason");
  assert.ok(G.sendBack(C, "grace", "Use the brand subject (sample)").ok);
  assert.equal(G.campaign(C)!.state, "draft");
  assert.equal(G.launch(C, "grace").why, "not_approved");
  ship(G, C);
  // Every hundred entrants are split exactly by the shares: holdout 10, A 45, B 45. 1,000 entrants: 100, 450, 450.
  const r = G.reports.get(C)!;
  assert.deepEqual(r[0]!.variants, { holdout: 100, A: 450, B: 450 });
  assert.equal(G.sends.filter((s) => !s.test && s.message.startsWith("Subject A")).length, 450);
  assert.equal(G.sends.filter((s) => !s.test && s.message.startsWith("Subject B")).length, 450);
  // Sent back once, so tested twice: 2 test messages each time; then 450 + 450 to customers.
  assert.equal(box.count, 2 + 2 + 900);
  // Soft bounces: 3 in 30 days stop email for that person; 2 do not.
  // Entrant 50 is in slot 49 of its hundred: A (the first 10 slots are the holdout, so entrants 1 to 10 got nothing).
  const s1 = G.sends.find((s) => s.key === key(50) && !s.test)!.id;
  assert.equal(G.bounce(s1, false).value, 1); assert.equal(G.bounce(s1, false).value, 2);
  assert.equal(G.why(key(50), "email"), null);
  assert.equal(G.bounce(s1, false).value, 3);
  assert.equal(G.why(key(50), "email"), "soft_bounces");
  // Pausing stops the clock; closing ends every waiting entry. A closed campaign is final.
  const W = G.create({ name: "Drip", segment: seg, steps: [{ kind: "wait", days: 1 }, { kind: "send", channel: "email", message: "Later (sample)" }], domain: "news.fabrikam.example" }, "ana").id!;
  ship(G, W);
  assert.ok(G.pause(W, "grace").ok);
  clock += 2 * DAY; G.tick();
  assert.equal(G.sentBy(W), 0, "paused: nothing sent");
  assert.equal(G.close(W, "grace").value, 1_000);
  assert.equal(G.resume(W, "grace").why, "not_paused");
});

test("CRM-07 on its own: unsubscribing stops at once in every running journey; a suppression always wins over a later import", () => {
  const { G, added } = team();
  G.addContacts([{ key: "a", name: "A", email: "a@sample.example", language: "en", consent: { email: "asked" } }], "ana");
  G.addDomain("m.fabrikam.example", "ana");
  const seg = G.addSegment("A", "static", { keys: ["a"] }, "ana").id!;
  G.setSeeds([{ name: "t", email: "t@fabrikam.example", phone: "+250700000001" }], "ana");
  const mk = (name: string) => G.create({ name, segment: seg, steps: [{ kind: "wait", days: 1 }, { kind: "send", channel: "email", message: name }], domain: "m.fabrikam.example" }, "ana").id!;
  added.add("m.fabrikam.example");
  G.verifyDomain("m.fabrikam.example", "ana");
  const one = mk("One"), two = mk("Two");
  ship(G, one); ship(G, two);
  assert.ok(G.unsubscribe("a", "email", one).ok);
  assert.equal(G.count(one, "exited") + G.count(two, "exited"), 2, "both journeys, at once");
  // A later import saying "consent asked" again never undoes the unsubscribe (the suppression wins).
  G.addContacts([{ key: "a", consent: { email: "asked" } }], "ana");
  assert.equal(G.why("a", "email"), "unsubscribed");
  clock += 2 * DAY; G.tick();
  assert.equal(G.sentBy(one) + G.sentBy(two), 0);
  assert.equal(G.logCount("unsubscribed"), 1);
  assert.equal(G.logCount("exited"), 2);
});

test("CRM-07 joined with LynkCRM: consent kept there wins, forms become leads, and the customer view shows every part with its source", () => {
  clock = 0;
  const TEAM = [{ id: "ana", role: "manager" }, { id: "grace", role: "owner" }];
  const crm = new LiveCRM(TEAM, () => "2027-01-04"), leads = new LiveLeads(crm, () => "2027-01-04T08:00Z");
  leads.setMembers([{ id: "ana", langs: ["en"], products: [], capacity: 5 }]);
  leads.setRules([], "ana");
  const acct = crm.addAccount({ name: "Northwind (sample)", country: "RW" }, "ana").id!;
  const amina = crm.addContact({ name: "Amina (sample)", email: "amina@northwind.example", accounts: [{ account: acct, role: "buyer" }], lang: "en" }, "ana").id!;
  crm.consent(amina, "email", true, "ana");
  const G = new LiveGrow(PEOPLE, "fabrikam", () => clock, grOutbox(), grDomainCheck(new Set(["m.fabrikam.example"])), grCrmDoor(crm), grLeadsDoor(leads));
  G.addContacts([{ key: "amina", name: "Amina (sample)", email: "amina@northwind.example", country: "RW", language: "en", consent: { email: "asked" } },
    { key: "ben", name: "Ben (sample)", email: "ben@sample.example", country: "KE", language: "en", consent: { email: "asked", sms: "asked" } }], "ana");
  assert.equal(G.why("amina", "email"), null);
  // Consent withdrawn in LynkCRM stops LynkGrow at once (LynkCRM owns consent).
  crm.consent(amina, "email", false, "ana");
  assert.equal(G.why("amina", "email"), "no_consent");
  crm.consent(amina, "email", true, "ana");
  // An unsubscribe in LynkGrow is written to LynkCRM's consent too.
  G.addDomain("m.fabrikam.example", "ana"); G.verifyDomain("m.fabrikam.example", "ana");
  const seg = G.addSegment("Both", "static", { keys: ["amina", "ben"] }, "ana").id!;
  G.setSeeds([{ name: "t", email: "t@fabrikam.example", phone: "+250700000001" }], "ana");
  const C = G.create({ name: "Spring demo days", segment: seg, steps: [{ kind: "send", channel: "email", message: "Join us (sample)" }], domain: "m.fabrikam.example" }, "ana").id!;
  ship(G, C);
  assert.equal(G.sentBy(C), 2);
  G.event("amina", "opened", C); G.event("amina", "clicked", C);
  // A form from the campaign becomes a lead in LynkCRM's own engine with its source, campaign and the consent given; once per campaign.
  assert.ok(G.event("ben", "form_sent", C).ok);
  assert.ok(G.event("ben", "form_sent", C).ok);
  assert.equal(leads.leads.length, 1);
  const L = leads.leads[0]!;
  assert.deepEqual([L.touches[0]!.source, L.touches[0]!.campaign], ["form", "Spring demo days"]);
  assert.deepEqual(L.consents.map((c) => c.channel).sort(), ["email", "sms"]);
  assert.equal(G.logCount("lead"), 1);
  G.unsubscribe("amina", "email", C);
  assert.equal(crm.mayContact(amina, "email", true), false, "written to LynkCRM");

  // Customer 360 (C360-003): every part a frozen copy with where it came from and when it was read.
  const S = new LiveSuccess(() => "2027-01-04");
  S.users = [{ id: "csm", role: "csm" }];
  const sub = S.addSubscription({ account: "Northwind (sample)", billTo: "x", start: "2027-01-01", months: 12, seats: 50, unit: 36_000 }, "csm").id!;
  S.setInputs(sub, { activeSeats: 40, urgentCases: 0, overdueDays: 0, lastTouch: "2027-01-03" }, "csm");
  const stamp = (m: number): string => `minute ${m}`;
  const facets = c360({ marketing: c360Marketing(G, stamp), billing: c360Billing(() => 120_000, (m) => `RWF ${m}`, () => "2027-01-04"),
    success: c360Success(S, () => "2027-01-04"), usage: c360Usage(S, () => "2027-01-04") }, { name: "Northwind (sample)", emails: ["amina@northwind.example"] });
  assert.deepEqual(facets.map((f) => [f.area, f.from]), [["marketing", "lynkgrow"], ["success", "lynkcrm_success"], ["billing", "lynkacc"], ["usage", "lynkcrm_success"]]);
  const mk = facets[0]!;
  assert.deepEqual(mk.lines.map((l) => [l.label, l.value]), [["c3_sent", 1], ["c3_opened", 1], ["c3_clicked", 1], ["c3_journeys", 0], ["c3_left", ""]]);
  assert.deepEqual(mk.lines[4]!.words, ["gr_ch_email"], "shown as the channel's word");
  assert.deepEqual(facets[1]!.lines, [{ label: "c3_health_green", value: `${sub}: ${S.health(sub, "2027-01-04").score}` }]);
  assert.equal(mk.at, `minute ${clock}`);
  assert.throws(() => { (mk.lines as unknown as { value: number | string }[])[0]!.value = 9; }, "a frozen copy: changed only where it lives");
  assert.deepEqual(facets[3]!.lines, [{ label: "c3_seats", value: `${sub}: 40/50` }]);
});
