/** A business's own help desk, used alone with no other LynkOmni service. Every figure below is worked by hand in the line beside it.
 *  Monday 4 January 2027, 09:00 UTC is minute 0 of the week here; the first hours are Monday to Saturday, 09:00 to 18:00 (540 minutes a day),
 *  an answer within 240 open minutes and a solution within 1,440. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { OwnHelpDesk, ohWay } from "../src/ownhelp.js";
import type { OhReport } from "../src/ownhelp.js";
import type { SpTier } from "../src/supportplan.js";

const MON = Date.UTC(2027, 0, 4, 9) / 60_000, day = (d: number, h: number, m = 0): number => Date.UTC(2027, 0, d, h, m) / 60_000;
const desk = (tier: SpTier = "plus"): OwnHelpDesk => new OwnHelpDesk(tier, { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }, (s) => s.replace(/\b\d{12,19}\b/g, "••••"));
const why = (r: { why?: string }): string => r.why ?? "ok";
const ask = (D: OwnHelpDesk, customer: string, text: string, at: number, x: Record<string, string> = {}): string => D.open({ customer, name: customer, way: "chat", text, lang: "en", at, ...x }).id!;

test("a customer's ticket from the first word to the rating, with the promise told before", () => {
  const D = desk(); const at = day(4, 16);                                                        // Monday 16:00: 120 open minutes left, 120 more on Tuesday from 09:00: 11:00
  assert.equal(D.promiseFor("t1", at), day(5, 11));
  const id = ask(D, "jean", "My bread order 4111111111111111 is late", at), t = D.find(id)!;
  assert.equal(t.promise, day(5, 11)); assert.match(t.ref, /^LOCASE-/); assert.equal(t.text.includes("4111"), false);
  assert.deepEqual(D.assign(at), [{ ticket: id, helper: "ama" }]);
  assert.equal(why(D.solve("ama", id, at)), "step");                                              // nothing is solved without an answer
  assert.equal(D.say("ama", id, "It leaves at five", at + 30, 1).ok, true); assert.equal(D.clock(id, at + 500)!.state, "met"); assert.equal(D.clock(id, at + 500)!.used, 30);
  D.note("ama", id, "Driver was ill", at + 31); D.waitFor("ama", id, at + 60);
  assert.equal(D.clock(id, day(6, 9), "solve")!.state, "paused");                                 // the business waits for the customer: no minute counts
  D.write("jean", id, "It came, thank you", day(5, 10)); D.solve("ama", id, day(5, 10, 20));
  assert.equal(D.clock(id, day(7, 9), "solve")!.used, 80);                                        // 60 on Monday until the wait, 20 on Tuesday after it
  const seen = D.forCustomer("jean", id)!; assert.equal(seen.messages.some((m) => m.text.includes("Driver")), false); assert.equal(seen.helper, "Ama"); assert.equal(D.forCustomer("paul", id), null);
  assert.equal(why(D.rate("paul", id, 5)), "not_found"); assert.equal(why(D.rate("jean", id, 9)), "stars"); assert.equal(D.rate("jean", id, 5).ok, true); assert.equal(why(D.rate("jean", id, 1)), "step");
});
test("two people never answer at once, and a message sent twice after no internet joins once", () => {
  const D = desk(); D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, MON);
  const id = ask(D, "jean", "Do you have rice?", MON, { origin: "phone-1" }); assert.equal(ask(D, "jean", "Do you have rice?", MON + 90, { origin: "phone-1" }), id); assert.equal(D.tickets.length, 1);
  D.assign(MON); assert.equal(why(D.say("ben", id, "Yes", MON + 1, 1)), "not_yours");
  D.write("jean", id, "Five bags please", MON + 2, "phone-2"); assert.equal(why(D.say("ama", id, "Yes, we have rice", MON + 3, 1)), "answered_since");
  assert.equal(D.say("ama", id, "Yes, five bags are ready", MON + 3, 2, "laptop-1").ok, true); D.say("ama", id, "Yes, five bags are ready", MON + 9, 2, "laptop-1"); D.write("jean", id, "Five bags please", MON + 9, "phone-2");
  assert.equal(D.find(id)!.messages.length, 3);
});
test("the same ready words to two customers in the same minute reach both", () => {
  const D = desk(), a = ask(D, "jean", "Late", MON), b = ask(D, "kofi", "Late", MON); D.assign(MON); for (const id of [a, b]) assert.equal(D.say("ama", id, "It leaves at five", MON + 1, 1).ok, true); assert.deepEqual([a, b].map((id) => D.find(id)!.messages.length), [2, 2]);
  D.say("ama", a, "It leaves at five", MON + 1, 2); assert.equal(D.find(a)!.messages.length, 2);          // pressed twice: once
});
test("the right person first: the kind of question, the language, passed once, then the lead to the end", () => {
  const D = desk(); D.setOnline("ama", false, MON);
  const money = D.addTeam("ama", { name: "Money" }, MON).id!, k = D.addKind("ama", { name: "Refund", team: money, words: ["money back", "remboursement"] }, MON).id!; D.addKind("ama", { name: "Opening hours", team: "t1", words: ["open"] }, MON);
  D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, MON); D.addPerson("ama", { id: "eve", name: "Eve", role: "helper", teams: [money], langs: ["en"] }, MON); D.addPerson("ama", { id: "luc", name: "Luc", role: "helper", teams: [money], langs: ["fr"] }, MON);
  for (const p of ["ben", "eve", "luc"]) D.setOnline(p, true, MON);
  const a = ask(D, "jean", "Je veux un remboursement", MON, { lang: "fr" }); assert.equal(D.find(a)!.kind, k); assert.equal(D.find(a)!.team, money); D.assign(MON); assert.equal(D.find(a)!.helper, "luc");
  D.setOnline("eve", false, MON); D.setOnline("luc", false, MON); const b = ask(D, "paul", "I want my money back", MON); assert.deepEqual(D.assign(MON), []); assert.equal(D.find(b)!.step, "waiting");   // Ben is free, but he cannot solve it
  assert.equal(why(D.pass("luc", a, "t1", " ", MON + 1)), "no_reason"); const told = D.find(a)!.promise; assert.equal(D.pass("luc", a, "t1", "About opening hours", MON + 60).ok, true); assert.equal(D.find(a)!.promise, told);
  D.assign(MON + 60); assert.equal(D.find(a)!.helper, "ben"); assert.equal(D.pass("ben", a, money, "Back again", MON + 61).lead, true); assert.deepEqual(D.assign(MON + 61), []); D.setOnline("ama", true, MON + 62); D.assign(MON + 62); assert.equal(D.find(a)!.helper, "ama"); assert.equal(why(D.pass("ama", a, "t1", "no", MON + 63)), "step");
});
test("a limit stops what the business adds and never a customer", () => {
  const D = desk("free"); assert.equal(D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, MON).ok, true); const third = { id: "eve", name: "Eve", role: "helper" as const, teams: ["t1"], langs: ["en"] };
  assert.deepEqual([why(D.addPerson("ama", third, MON, true)), D.addPerson("ama", third, MON, true).limit], ["limit", 2]); assert.equal(why(D.addTeam("ama", { name: "Money" }, MON)), "limit"); assert.equal(why(D.addHours("ama", "Night", { offset: 0, days: [1], open: 0, close: 60, holidays: [] }, MON)), "limit");
  for (let i = 0; i < 101; i++) assert.ok(ask(D, `c${i}`, "Hello", MON + i)); assert.equal(D.used(MON + 200, MON).tickets_a_month, 101);             // Free holds 100 a month; the 101st customer is answered too
  for (let i = 0; i < 20; i++) assert.equal(D.addReady("ama", { title: `a${i}`, text: { en: "Hi {name}" } }, MON).ok, true); assert.equal(D.addReady("ama", { title: "a21", text: { en: "Hi" } }, MON).limit, 20);
  D.tier = "plus"; for (const id of ["p3", "p4", "p5"]) assert.equal(D.addPerson("ama", { ...third, id }, MON).ok, true); assert.equal(why(D.addPerson("ama", third, MON)), "limit"); assert.equal(D.addPerson("ama", third, MON, true).ok, true);   // the sixth only with the owner's yes to its price
  assert.deepEqual([ohWay("free", "chat"), ohWay("free", "kiosk"), ohWay("pro", "text"), ohWay("pro", "text", ["text"]), ohWay("pro", "api")], [null, "plan", "partner", null, "plan"]);
});
test("rights: a helper answers and sets nothing up, nobody changes their own role, the last owner stays, and staff never work on their own ticket", () => {
  const D = desk(); D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, MON); D.setOnline("ben", true, MON);
  for (const r of [D.addTeam("ben", { name: "X" }, MON), D.addReady("ben", { title: "x", text: { en: "x" } }, MON), D.addPerson("ben", { id: "z", name: "Z", role: "owner", teams: ["t1"], langs: [] }, MON), D.setRole("ama", "ama", "helper", MON)]) assert.equal(r.why, "rights");
  assert.equal(why(D.removePerson("ama", "ama", MON)), "last_owner"); assert.equal(D.takeData("ben", MON), null);
  D.setOnline("ama", false, MON); const own = ask(D, "ben", "My own order", MON); assert.deepEqual(D.assign(MON), []); assert.equal(D.sees("ben", own), null); assert.equal(why(D.say("ben", own, "ok", MON, 1)), "own_ticket");
  const id = ask(D, "jean", "Hello", MON + 1); D.assign(MON + 1); assert.equal(D.find(id)!.helper, "ben"); D.removePerson("ama", "ben", MON + 2); assert.deepEqual([D.find(id)!.step, D.find(id)!.helper], ["waiting", null]);
});
test("hours: a holiday and new hours, and a promise already told never moves later", () => {
  const D = desk(); assert.equal(why(D.setHours("ama", "h1", { offset: 0, days: [], open: 0, close: 60, holidays: [] }, MON)), "hours");
  D.setHours("ama", "h1", { offset: 60, days: [1, 2, 3, 4, 5], open: 480, close: 1020, holidays: ["2027-01-05"] }, MON);                                         // 08:00 to 17:00 at UTC+1 is 07:00 to 16:00 UTC, closed on Tuesday 5 January
  const id = ask(D, "jean", "Hello", day(4, 14)); assert.equal(D.find(id)!.promise, day(6, 9));                                                                   // 120 minutes on Monday, 120 on Wednesday from 07:00
  D.setHours("ama", "h1", { offset: 60, days: [1], open: 480, close: 1020, holidays: [] }, day(4, 15)); assert.equal(D.find(id)!.promise, day(6, 9)); assert.equal(D.clock(id, day(6, 9) + 1)!.state, "missed");
});
test("rules: one sends, one warns the lead once, a try writes nothing, and what is switched off does nothing", () => {
  const D = desk(); const m = D.addTeam("ama", { name: "Deliveries" }, MON).id!, a = D.addReady("ama", { title: "Late", text: { en: "Sorry {name}, we look at {number}", fr: "Désolé {name}" } }, MON).id!;
  assert.equal(why(D.addRule("ama", { when: "late", words: [], then: "team", value: m }, MON)), "step"); const r = D.addRule("ama", { when: "opened", words: ["late"], then: "team", value: m }, MON).id!; D.addRule("ama", { when: "opened", words: ["late"], then: "ready_answer", value: a }, MON);
  const id = ask(D, "Jean", "My order is LATE!", MON); assert.equal(D.find(id)!.team, m); assert.equal(D.find(id)!.messages[1]!.text, `Sorry Jean, we look at ${D.find(id)!.ref}`); assert.equal(D.find(id)!.answered, null);   // a rule's words are not a person's answer
  assert.deepEqual(D.tick(MON + 179), []); assert.deepEqual(D.tick(MON + 180), [id]); assert.deepEqual(D.tick(MON + 181), []);                                   // 75% of 240 minutes is 180
  const n = JSON.stringify(D.tickets); assert.deepEqual({ ...D.tryRule(["late"]), refs: 0 }, { met: 1, of: 1, refs: 0 }); assert.equal(JSON.stringify(D.tickets), n);
  D.switchRule("ama", r, false, MON); assert.equal(D.find(ask(D, "Eve", "late again", MON + 200))!.team, "t1");
});
test("one problem behind many: each customer is told once in their language, after a person says yes", () => {
  const D = desk(), ids = Array.from({ length: 5 }, (_, i) => ask(D, `c${i}`, "The app is down", MON + i, { lang: i % 2 ? "fr" : "en" })); D.assign(MON + 9); D.tie("ama", ids[0]!, ids.slice(1), MON + 10);
  assert.equal(why(D.answerAll("ama", ids[0]!, { en: "Fixed" }, false, MON + 11)), "not_approved"); assert.equal(why(D.answerAll("ama", ids[0]!, { en: "Fixed", fr: "Réparé" }, true, MON + 11)), D.tier === "max" ? "" : "plan"); D.tier = "max"; D.find(ids[3]!)!.country = "CM"; assert.equal(D.answerAll("ama", ids[0]!, { en: "Fixed", fr: "Réparé", "fr@CM": "Réparé à Douala" }, true, MON + 12).told, 5); assert.equal(D.answerAll("ama", ids[0]!, { en: "Fixed" }, true, MON + 13).told, 0);
  assert.deepEqual(ids.map((x) => D.find(x)!.messages.at(-1)!.text), ["Fixed", "Réparé", "Fixed", "Réparé à Douala", "Fixed"]); assert.equal(why(desk("free").tie("ama", "x", [], MON)), "plan");
});
test("opened again within fourteen days with the same helper, later a new ticket tied to the old one", () => {
  const D = desk(), id = ask(D, "jean", "Broken lamp", MON); D.assign(MON); D.say("ama", id, "We send another", MON + 5, 1); D.solve("ama", id, MON + 6);
  D.write("jean", id, "Broken too", MON + 1440); assert.deepEqual([D.find(id)!.step, D.find(id)!.helper], ["with_helper", "ama"]); D.say("ama", id, "Sorry, again", MON + 1450, 3); D.solve("ama", id, MON + 1451);
  assert.equal(D.close(MON + 1451 + 20_160), 0); assert.equal(D.close(MON + 1452 + 20_160), 1); const r = D.write("jean", id, "Third one", MON + 30_000); assert.notEqual(r.id, id); assert.equal(D.find(r.id!)!.after, id);
});
test("the report is only what happened, and a plan looks back only so far", () => {
  const D = desk(), k = D.addKind("ama", { name: "Delivery", team: "t1", words: ["late"] }, MON).id!;
  const a = ask(D, "a", "late", MON), b = ask(D, "b", "late", MON + 1), c = ask(D, "c", "hello", MON + 2); ask(D, "d", "hello again", MON + 3); D.assign(MON + 4);
  D.say("ama", a, "x", MON + 10, 1); D.solve("ama", a, MON + 11); D.say("ama", b, "y", MON + 300, 1); D.solve("ama", b, MON + 301); assert.equal(why(D.assistantSolved("c", c, "z", MON + 5)), "step"); D.rate("a", a, 4);
  const e = ask(D, "e", "open today?", MON + 400); D.assistantSolved("e", e, "Yes, until six", MON + 401);
  const r = D.report("ama", MON, MON + 2000) as OhReport;                                                                                                         // five tickets; a and b by a person, e by the assistant; b was answered after its 240 minutes
  assert.deepEqual([r.tickets, r.solved, r.byAssistant, r.firstPerson, r.answeredCount, r.inTime, r.again, r.stars], [5, 3, 1, 2, 2, 1, 0, { count: 1, sum: 4 }]); assert.deepEqual(r.kinds, [{ id: "", n: 3 }, { id: k, n: 2 }]);
  assert.deepEqual(desk("free").report("ama", MON, MON + 8 * 1440), { ok: false, why: "plan", limit: 7 });
});
test("brands never mix, articles are found by the customer's words, and the owner takes everything away", () => {
  const D = desk("pro"); D.setOnline("ama", false, MON); D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"], brands: ["sea"] }, MON); D.setOnline("ben", true, MON);
  const hill = ask(D, "jean", "Hello", MON, { brand: "hill" }), sea = ask(D, "jean", "Hello there", MON, { brand: "sea" }); assert.deepEqual(D.assign(MON), [{ ticket: sea, helper: "ben" }]); assert.equal(D.sees("ben", hill), null);
  const p = D.addArticle("ama", { title: { en: "Return an item" }, text: { en: "Bring it within 30 days" }, live: false }, MON).id!; assert.deepEqual(D.search("How do I return a lamp?", "en"), []); D.showArticle("ama", p, true, MON); assert.equal(D.search("How do I return a lamp?", "en")[0]!.id, p);
  const all = D.takeData("ama", MON)!; assert.equal(all.tickets.length, 2); all.tickets[0]!.text = "changed"; assert.equal(D.find(hill)!.text, "Hello"); assert.ok(D.actions("ama")!.some((x) => x.what === "data_taken")); assert.equal(desk("plus").actions("ama"), null);
});
