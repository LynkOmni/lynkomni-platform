/** Johnny's task GRW-03 (catalog/requirements.v1.json): "A launch through live channels on a bad day". Johnny sends to 5,000 invented
 *  people by email and 500 by text at Microsoft while the main email partner refuses, loses answers and reports late and twice.
 *  Passes when nobody gets a message twice, nobody who withdrew gets one at all, only the partner's signed notice confirms, and an
 *  unsigned channel never launches. Every figure is worked by hand beside it (TST-001). LynkGrow alone, sandbox partners. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGrow, grDomainCheck } from "../src/growlive.js";
import type { GrChannel, GrPerson, GrStep } from "../src/growlive.js";
import { GrowDelivery, SandboxSendPartner } from "../src/growsend.js";
import type { GdAnswer } from "../src/growsend.js";

const PEOPLE: GrPerson[] = [{ id: "grace", name: "Grace", role: "owner", business: "fabrikam" }, { id: "ana", name: "Ana", role: "manager", business: "fabrikam" }];
const MAIL: GrStep[] = [{ kind: "send", channel: "email", message: "Launch (sample)" }], TEXT: GrStep[] = [{ kind: "send", channel: "text", message: "Launch (sample)" }];
let clock = 0;
function team(n: number, on: GrChannel[] = ["email", "text"]) {
  clock = 0;
  const main = new SandboxSendPartner("main"), spare = new SandboxSendPartner("spare"), text = new SandboxSendPartner("text"), app = new SandboxSendPartner("own"), signed = new Set<GrChannel>(on);
  const D = new GrowDelivery({ email: [main, spare], text: [text], in_app: [app] }, () => clock, (c) => signed.has(c));
  const G = new LiveGrow(PEOPLE, "fabrikam", () => clock, D, grDomainCheck(new Set(["mail.fabrikam.example"]))); D.G = G;
  G.addContacts(Array.from({ length: n }, (_, j) => ({ key: `c${j + 1}`, name: `Sample ${j + 1}`, email: `p${j + 1}@sample.example`, phone: `+25078${String(j + 1).padStart(7, "0")}`, app: true, language: "en", consent: { email: "asked", sms: "asked", push: "asked" } })), "ana");
  G.addDomain("mail.fabrikam.example", "ana"); G.verifyDomain("mail.fabrikam.example", "ana"); G.setSeeds([{ name: "Test", email: "test@fabrikam.example", phone: "+250700000001" }], "ana");
  const seg = G.addSegment("Everyone", "dynamic", { rules: [{ field: "language", op: "eq", value: "en" }] }, "ana").id!;
  const ready = (steps: GrStep[]): string => { const id = G.create({ name: "Launch", segment: seg, steps, domain: "mail.fabrikam.example" }, "ana").id!; G.simulate(id, "ana"); G.test(id, "ana"); G.submit(id, "ana"); G.approve(id, "grace"); return id; };
  return { G, D, main, spare, text, app, signed, ready };
}
const run = (D: GrowDelivery, minutes: number): void => { for (let i = 0; i < minutes; i++) { D.pump(); clock++; } };
const real = (p: SandboxSendPartner): string[] => p.got.filter((m) => !m.test).map((m) => m.to);

test("GRW-03: an unsigned channel never launches, and a signed one keeps its pace", () => {
  const { G, D, main, signed, ready } = team(5000, []);
  const mail = ready(MAIL); assert.equal(G.launch(mail, "grace").why, "channel_off");
  const own = ready([{ kind: "send", channel: "in_app", message: "In the app" }]); assert.ok(G.launch(own, "grace").ok);   // in-app needs no partner
  signed.add("email"); assert.equal(G.launch(mail, "grace").entered, 5000);
  D.pump(); assert.equal(main.got.length, 600);                    // the email pace: 600 a minute, the 1 test message among them
  clock++; run(D, 8);                                              // 5,001 emails: 600 x 8 = 4,800, so the ninth minute sends the last 201
  assert.equal(main.got.length, 5001); assert.equal(new Set(real(main)).size, 5000);
  assert.deepEqual(D.states(mail), { queued: 0, sent: 0, accepted: 5000, confirmed: 0, failed: 0 });      // accepted is not "delivered"
  assert.ok(D.items.filter((i) => i.state === "accepted").every((i) => i.to === ""));                     // no address is kept
});

test("GRW-03: a refusal goes to the spare, a lost answer is looked up first, and nobody is written to twice", () => {
  const { G, D, main, spare, ready } = team(10);
  const id = ready(MAIL); main.answers = ["accepted"]; D.pump(); clock++;          // the test message first
  // ten people: 3 accepted, 3 refused for now, 2 answers lost after arriving, 1 bad address, 1 accepted
  main.answers = ["accepted", "accepted", "accepted", "later", "later", "later", "unknown", "unknown", "never", "accepted"] as GdAnswer[];
  assert.ok(G.launch(id, "grace").ok); D.pump();
  assert.deepEqual(D.states(id), { queued: 0, sent: 2, accepted: 7, confirmed: 0, failed: 1 });            // 3 + 3 by the spare + 1
  assert.equal(real(main).length, 6); assert.equal(real(spare).length, 3);          // main holds 4 accepted and the 2 whose answer was lost
  assert.equal(G.why("c9", "email"), "hard_bounce");
  clock += 9; D.pump(); assert.equal(D.states(id).sent, 2);                         // the look-up is after 10 minutes
  clock += 1; D.pump(); assert.deepEqual(D.states(id), { queued: 0, sent: 0, accepted: 9, confirmed: 0, failed: 1 });
  const all = [...real(main), ...real(spare)]; assert.equal(all.length, 9); assert.equal(new Set(all).size, 9);
});

test("GRW-03: an answer lost before it arrived is tried again, and a dead partner ends in failed, never in silence", () => {
  const { G, D, main, spare, ready } = team(1);
  const id = ready(MAIL); D.pump(); clock++;
  main.lost = true; main.answers = ["unknown", "accepted"]; assert.ok(G.launch(id, "grace").ok); D.pump(); assert.equal(D.states(id).sent, 1);
  clock += 10; D.pump(); assert.equal(D.states(id).accepted, 1); assert.equal(real(main).length, 1);
  // both partners refuse everything: tried at once, then after 5, 30, 120 and 720 more minutes, then failed
  const b = team(1), jd = b.ready(MAIL); b.D.pump(); clock++;
  b.main.answers = Array<GdAnswer>(5).fill("later"); b.spare.answers = Array<GdAnswer>(5).fill("later"); assert.ok(b.G.launch(jd, "grace").ok);
  const start = clock; const tried: number[] = [];
  for (let m = 0; m < 1000; m++) { if (b.D.pump()) tried.push(clock - start); clock++; }
  assert.deepEqual(tried, [0, 5, 35, 155, 875]); assert.deepEqual(b.D.states(jd), { queued: 0, sent: 0, accepted: 0, confirmed: 0, failed: 1 });
  assert.equal(b.D.items.find((i) => !i.test)!.why, "later"); assert.equal(spare.got.length, 0);
  // answers lost every time: 5 tries, then failed
  const c = team(1), je = c.ready(MAIL); c.D.pump(); clock++; c.main.lost = true; c.main.answers = Array<GdAnswer>(9).fill("unknown"); assert.ok(c.G.launch(je, "grace").ok);
  run(c.D, 200); assert.equal(c.D.states(je).failed, 1); assert.equal(c.D.items.find((i) => !i.test)!.tries, 5); assert.equal(real(c.main).length, 0);
});

test("GRW-03: notices arrive late, twice, out of order and from the wrong partner; each counts once", () => {
  const { G, D, ready } = team(6);
  const id = ready(MAIL); D.pump(); clock++; assert.ok(G.launch(id, "grace").ok); D.pump();
  const m = (k: string): string => G.sends.find((s) => s.key === k && !s.test)!.id, ev = (k: string, e: string): number => G.contacts.get(k)!.events.filter((x) => x.kind === e).length;
  assert.equal(D.notice("spare", "n0", m("c1"), "delivered").why, "unknown");      // not the partner that holds it
  assert.equal(D.notice("main", "n0", "nobody", "delivered").why, "unknown");
  assert.ok(D.notice("main", "n1", m("c1"), "delivered").ok);
  D.notice("main", "n2", m("c2"), "opened"); assert.equal(D.notice("main", "n2", m("c2"), "opened").why, "again"); D.notice("main", "n3", m("c2"), "delivered");
  assert.equal(ev("c2", "opened"), 1); assert.equal(D.item(m("c2"))!.state, "confirmed");   // opened before delivered: it arrived
  D.notice("main", "n4", m("c3"), "hard_bounce"); D.notice("main", "n5", m("c3"), "delivered"); assert.equal(D.item(m("c3"))!.state, "failed");
  D.notice("main", "n6", m("c4"), "delivered"); D.notice("main", "n7", m("c4"), "complaint"); assert.equal(G.why("c4", "text"), "complaint");
  D.notice("main", "n8", m("c5"), "unsubscribed"); assert.equal(G.why("c5", "email"), "unsubscribed"); assert.equal(G.why("c5", "text"), null);
  // c1, c2, c4 and c5 arrived, c3 bounced, c6 was never reported and is not claimed
  assert.deepEqual(D.states(id), { queued: 0, sent: 0, accepted: 1, confirmed: 4, failed: 1 });
});

test("GRW-03: whoever withdraws while a text waits its turn never gets it", () => {
  const { G, D, text, ready } = team(500);
  const id = ready(TEXT); run(D, 1); assert.ok(G.launch(id, "grace").ok);
  // 60 texts a minute. After 5 minutes 300 are gone and 200 wait; 20 of those withdraw.
  run(D, 5); assert.equal(real(text).length, 300);
  for (let i = 401; i <= 420; i++) assert.ok(G.unsubscribe(`c${i}`, "text", id).ok);
  run(D, 5); assert.equal(real(text).length, 480);                 // 180 more: three minutes
  assert.deepEqual(D.states(id), { queued: 0, sent: 0, accepted: 480, confirmed: 0, failed: 20 });
  assert.ok(D.items.filter((i) => i.state === "failed").every((i) => i.why === "unsubscribed" && i.to === ""));
});
