/** What helps the person, who else is on a ticket, earned skills, a rest and LynkAssist's practice (SUPPORT 14.13 to 14.18, 15.28). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import type { SuTopic } from "../src/supportlive.js";
import { scBlank, scHistory, scRehearse } from "../src/supportcare.js";
import { SUPPORT_RULES } from "../src/support.generated.js";
const T0 = Date.UTC(2027, 0, 4, 9) / 60_000, D = 1440;
const team = (): LiveSupport => new LiveSupport([{ id: "ana", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 }, { id: "lea", desk: "technical", langs: ["en"], lead: true, online: true, last: 1 }]);
const ask = (S: LiveSupport, topic: SuTopic = "technical", account = "ama", at = T0, issue?: string): string => { const id = S.open({ account, topic, side: "internal", asks: "business", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "Call me on +233 20 000 1111, the printer stopped", at, ...(issue ? { issue } : {}) }).id!; S.person(id, at); return id; };
test("more time: kept only with a yes, reminders and closing come twice as late", () => {
  const S = team(); assert.deepEqual(S.setNeeds("ama", ["more_time"], false), []); assert.deepEqual(S.setNeeds("ama", ["more_time", "other"], true), ["more_time"]);
  const id = ask(S); S.assign(T0); S.say("ana", id, "Which light?", T0 + 1, true); assert.deepEqual(S.silent(T0 + 1 + 3 * D), []); assert.equal(S.silent(T0 + 1 + 6 * D)[0]?.what, "remind"); assert.deepEqual(S.silent(T0 + 1 + 11 * D), []); assert.equal(S.silent(T0 + 1 + 20 * D)[0]?.what, "solved");
});
test("someone else on the ticket: both say yes, they write and never decide, it ends at once, and never on a personal one", () => {
  const S = team(), id = ask(S), own = ask(S, "privacy"); assert.equal(S.invite("ama", own, "kofi", "colleague", T0).why, "personal"); assert.equal(S.invite("kofi", id, "kofi", "colleague", T0).why, "not_yours");
  assert.equal(S.invite("ama", id, "@Kofi", "for_me", T0).ok, true); assert.equal(S.forPerson("kofi", id), null); assert.equal(S.write(id, "hello", T0, "kofi").why, "not_yours");
  S.answerInvite("kofi", id, true, T0); assert.ok(S.forPerson("kofi", id)); assert.equal(S.write(id, "It is the red light", T0, "kofi").ok, true); assert.equal(S.find(id)!.messages.at(-1)!.who, "kofi");
  S.assign(T0); const k = S.askConsent("ana", id, "diagnostics", 15, "why").id!; assert.equal(S.answerConsent("kofi", k, true, T0).ok, false);
  S.letGo("ama", id, "kofi", T0 + 1); assert.equal(S.forPerson("kofi", id), null); assert.equal(S.write(id, "still me", T0 + 2, "kofi").ok, false);
  for (const w of ["b", "c", "d", "e", "f"]) assert.equal(S.invite("ama", id, w, "colleague", T0).ok, true); assert.equal(S.invite("ama", id, "g", "colleague", T0).why, "full");
});
test("a skill is earned: samples with nothing personal, read by a lead, and real tickets only after five good ones", () => {
  const S = team(); S.helpers.push({ id: "new", desk: "technical", langs: ["en"], lead: false, online: false, last: 0, skills: [] }); assert.equal(S.sample("new", "devices", scBlank).why, "none");
  for (let i = 0; i < 6; i++) { const id = ask(S, "technical", `p${i}`, T0, "printer"); S.assign(T0); const h = S.find(id)!.helper!; S.say(h, id, "Fixed", T0); S.resolve(h, id, T0); S.review(h === "lea" ? "ana" : "lea", id, true, "clear", T0); if (h === "lea") S.find(id)!.review = { by: "x", good: true, why: "clear", at: T0 }; }
  for (let i = 0; i < 5; i++) { const id = S.sample("new", "devices", scBlank).id!, p = S.practice.at(-1)!; assert.equal(p.text.includes("233"), false); assert.equal(S.judge("lea", id, true).why, "step"); S.sendSample("new", id, "Turn it off and on"); assert.equal(S.judge("new", id, true).ok, false); assert.equal(S.judge("ana", id, true).why, "desk"); assert.equal(S.judge("lea", id, true).won, i === 4); }
  assert.deepEqual(S.helpers[2]!.skills, ["devices"]);
});
test("a covered message stays, the lead knows, and the helper rests for ten minutes without a new ticket", () => {
  const S = team(); S.helpers[1]!.online = false; const id = ask(S); S.assign(T0); assert.equal(S.mayRest("ana", T0), false); S.say("ana", id, "Hello", T0); S.write(id, "ugly words", T0); const n = S.find(id)!.messages.length - 1;
  assert.equal(S.cover("ana", id, n - 1, T0).ok, false); assert.equal(S.cover("ana", id, n, T0).ok, true); assert.equal(S.find(id)!.messages[n]!.text, "ugly words"); assert.equal(S.rough("lea", T0 + 1).length, 1); assert.equal(S.rough("ana", T0 + 1).length, 0);
  assert.equal(S.rest("ana", T0 + 1).ok, true); assert.equal(S.rest("ana", T0 + 2).ok, false); ask(S, "technical", "b", T0 + 2); assert.equal(S.assign(T0 + 3).length, 0); assert.equal(S.assign(T0 + 11).length, 1);
});
test("LynkAssist practises every known issue in every language, and one broken rule holds the change back", () => {
  const good = scRehearse(team, ["en", "fr", "ar", "sw"], T0); assert.deepEqual(good.wrong, []); assert.equal(good.n, 4 * SUPPORT_RULES.routing.issues.length); assert.equal(good.ready, true);
  const broken = (): LiveSupport => { const S = team(); S.person = () => ({ ok: false, why: "step" }); return S; }; const b = scRehearse(broken, ["en"], T0); assert.equal(b.ready, false); assert.ok(b.wrong.some((w) => w.rule === "no_person"));
});
test("the person's own copy holds what was said and done, never a note", () => {
  const S = team(), id = ask(S); S.assign(T0); S.note("ana", id, "secret note", T0); S.say("ana", id, "Hello", T0 + 1); S.resolve("ana", id, T0 + 2);
  const d = scHistory(S.find(id)!, { t: (k) => k, when: String, name: (x) => x, lang: "en", dir: "ltr", me: "ama" }), all = JSON.stringify(d); assert.equal(all.includes("secret note"), false); assert.ok(all.includes("Hello")); assert.ok(all.includes("sud_h_solved"));
});
test("a changed problem: its tickets wait until someone gave one good answer to the lead's sample", () => {
  const S = team(); assert.deepEqual(S.freshFor("ana"), []); assert.equal(S.release({ change: [{ id: "printer" }] }).ok, true); assert.deepEqual(S.freshFor("ana"), [{ issue: "printer", sample: false }]);
  const id = ask(S, "technical", "ama", T0, "printer"); assert.equal(S.assign(T0).length, 0); assert.equal(S.sampleFresh("ana", "printer").why, "none"); assert.equal(S.writeSample("ana", "printer", "x").why, "desk"); assert.equal(S.writeSample("lea", "printer", " ").why, "empty");
  S.helpers[1]!.online = false; assert.equal(S.writeSample("lea", "printer", "The printer stopped after the update").ok, true); const p = S.sampleFresh("ana", "printer").id!; S.sendSample("ana", p, "Turn it off"); S.judge("lea", p, false); assert.equal(S.assign(T0).length, 0);
  const q = S.sampleFresh("ana", "printer").id!; assert.notEqual(q, p); S.sendSample("ana", q, "Update the driver, then print a test page"); assert.equal(S.judge("lea", q, true).won, true); assert.deepEqual(S.freshFor("ana"), []); assert.equal(S.assign(T0)[0]!.case, id);
});

test("a hurtful message: covered by itself, the person reminded, paused after the last one, and never on what cannot wait", () => {
  const S = team(), id = ask(S), c = S.find(id)!; S.assign(T0); const steps = (): (string | undefined)[] => S.find(id)!.lines.filter((l) => l.kind === "remind").map((l) => l.step);
  S.write(id, "Answer me, you idiot", T0 + 1); assert.equal(c.messages.at(-1)!.covered, true); S.write(id, "you idiot", T0 + 1); assert.deepEqual(steps(), ["remind"], "written before the reminder could be read");
  S.write(id, "you idiot", T0 + 5); S.write(id, "you idiot", T0 + 9); assert.deepEqual(steps(), ["remind", "last", "pause"]); assert.equal(S.write(id, "hello", T0 + 10).why, "paused"); assert.equal(S.write(id, "I want to end my life", T0 + 10).ok, true); assert.equal(S.write(id, "hello", T0 + 24).ok, true, "15 minutes later");
  assert.equal(S.saysMistake("ama").ok, true); assert.equal(S.mannersOf("ama")!.asked, true); const n = c.messages.findIndex((m) => m.covered); assert.equal(S.notHurtful("ana", id, n, T0 + 25).ok, true); assert.equal(c.messages[n]!.covered, undefined); assert.equal(steps().at(-1), "sorry");
  const safe = ask(S, "complaint", "kofi"); S.assign(T0); for (const t of [1, 5, 9, 13]) S.write(safe, "you idiot", T0 + t); assert.equal(S.write(safe, "hello", T0 + 14).ok, true, "a complaint is never paused"); assert.ok(!S.find(safe)!.lines.some((l) => l.step === "pause"));
});
