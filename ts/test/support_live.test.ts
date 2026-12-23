/** LynkSupport (build section 6): the engine keeps the promises of catalog/support.v1.json. Every figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport, suDesk, suNever, suOpen, suPack, suPromise, suRank } from "../src/supportlive.js";
import type { SuAsk, SuHelper } from "../src/supportlive.js";

const MON = Date.UTC(2026, 11, 21) / 60_000;                     // Monday 21 December 2026, 00:00 UTC
const at = (day: number, h: number, m = 0): number => MON + day * 1440 + h * 60 + m;
const ask = (x: Partial<SuAsk> = {}): SuAsk => ({ account: "ama", topic: "technical", side: "internal", asks: "person", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "My printer stopped", at: at(0, 9), ...x });
const team = (): SuHelper[] => [
  { id: "ana", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 },
  { id: "bilal", desk: "technical", langs: ["en", "ar"], lead: false, online: true, last: 0 },
  { id: "lea", desk: "technical", langs: ["en"], lead: true, online: false, last: 0 },
  { id: "sam", desk: "safety", langs: ["en"], lead: true, online: true, last: 0 }];
const asked = (s: LiveSupport, x: Partial<SuAsk> = {}): string => { const id = s.open(ask(x)).id!; const c = s.find(id)!; if (c.step === "assistant") s.person(id, c.at); return id; };

test("the desk: a fast topic first, then who asks, the Storefront side, a service's own desk, the topic", () => {
  const d = (x: Partial<SuAsk>) => suDesk(ask(x));
  assert.equal(d({ topic: "fraud", side: "external", asks: "organisation" }), "security");
  assert.equal(d({ asks: "organisation", side: "external" }), "organisations");
  assert.equal(d({ side: "external", topic: "payments" }), "storefront");
  assert.equal(d({ service: "lynkguard" }), "guard");
  assert.equal(d({ service: "lynkguard", topic: "billing" }), "billing");
  assert.equal(d({ topic: "privacy" }), "account");
});

test("the promise shown before writing counts only open minutes", () => {
  // help: 480 minutes. Monday 19:00 leaves 60 before closing at 20:00; 420 more from Tuesday 06:00 is 13:00
  assert.deepEqual(suPromise(ask(), at(0, 19)), { desk: "technical", minutes: 480, due: at(1, 13), open: true });
  // priority: 240. Saturday 19:30 leaves 30; Sunday is closed; 210 from Monday 06:00 is 09:30
  assert.equal(suPromise(ask({ level: "priority" }), at(5, 19, 30)).due, at(7, 9, 30));
  assert.equal(suPromise(ask({ topic: "safety" }), at(6, 3)).due, at(6, 3, 15));              // the fast lane is open on Sunday night
  assert.equal(suOpen("technical", at(0, 20)), false); assert.equal(suOpen("technical", at(0, 19, 59)), true);
});

test("LynkAssist first, then a warm hand-over with what was tried", () => {
  const s = new LiveSupport(team()), id = s.open(ask()).id!;
  s.assistSays(id, "Switch it off and on.", "printer_help", at(0, 9, 1));
  assert.equal(s.clocks(id, at(0, 12)), null);                                               // no clock while only LynkAssist answers
  assert.ok(s.person(id, at(0, 9, 2)).ok);
  assert.deepEqual(s.handover(id), { question: "My printer stopped", tried: ["printer_help"], answers: ["Switch it off and on."] });
  assert.equal(s.assistSays(id, "x", "", at(0, 9, 3)).why, "step");
  assert.equal(s.open(ask({ text: "  " })).why, "empty");
  const f = s.open(ask({ topic: "safety" })).id!; assert.equal(s.find(f)!.step, "waiting");   // never made to talk to LynkAssist
});

test("place in line, and a range only from enough real waits", () => {
  const s = new LiveSupport(team()); for (const h of s.helpers) h.online = h.id === "ana";
  const waits = [2, 4, 6, 8, 20];
  waits.forEach((w, i) => { asked(s, { account: `p${i}`, at: at(0, 10) - w }); });
  const early = asked(s, { account: "early", at: at(0, 9, 59) });
  assert.deepEqual(s.place(early, at(0, 9, 59)), { position: 6, low: null, high: null });       // nobody was served yet: not known
  assert.equal(s.assign(at(0, 10)).length, 5);                                                // ana holds at most 5
  // the middle half of 2 4 6 8 20: 25% of 5 is the 2nd, 75% the 4th
  assert.deepEqual(s.place(early, at(0, 10)), { position: 1, low: 4, high: 8 });
  assert.deepEqual(s.place(early, at(0, 11)), { position: 1, low: null, high: null });         // an hour later those waits no longer count
  assert.equal(suRank([2, 4, 6, 8, 20], 25), 4);
  assert.ok(s.messageMe(early, at(0, 10, 1)).ok); assert.equal(s.place(early, at(0, 10, 1)), null); assert.equal(s.find(early)!.promise, at(0, 9, 59) + 480);
});

test("the line: fast lane, level, then who asked first; closed desks give nothing and nothing is dropped", () => {
  const s = new LiveSupport(team());
  const a = asked(s, { account: "a", at: at(0, 9) }), b = asked(s, { account: "b", at: at(0, 9, 5), level: "dedicated" });
  assert.deepEqual(s.line("technical").map((c) => c.id), [b, a]);
  const night = asked(s, { account: "n", at: at(0, 22) }); assert.equal(s.find(night)!.written, true); assert.equal(s.find(night)!.promise, at(1, 14));
  assert.deepEqual(s.assign(at(0, 23)), []);
  assert.equal(s.assign(at(1, 6)).length, 3);
});

test("the right helper: language, the same one within 3 days, back in line at the old place", () => {
  const s = new LiveSupport(team());
  const x = asked(s, { lang: "ar" }); assert.deepEqual(s.assign(at(0, 9)), [{ case: x, helper: "bilal" }]);
  s.say("bilal", x, "Hello", at(0, 9, 10)); s.resolve("bilal", x, at(0, 9, 20));
  const y = asked(s, { lang: "en", at: at(2, 9) }); assert.deepEqual(s.assign(at(2, 9)), [{ case: y, helper: "bilal" }]);    // 2 days: the same helper
  const z = asked(s, { account: "kofi", at: at(2, 9, 1) }); assert.equal(s.assign(at(2, 9, 1))[0]!.helper, "ana");
  const later = asked(s, { account: "late", at: at(2, 9, 2) });
  assert.deepEqual(s.offline("ana", at(2, 9, 30)), [z]); assert.equal(s.line("technical")[0]!.id, z); assert.equal(s.line("technical")[1]!.id, later);
});

test("clocks stop for a person's answer, pause while waiting for the person, and are raised once before they break", () => {
  const s = new LiveSupport(team()), id = asked(s); s.assign(at(0, 9));
  assert.equal(s.clocks(id, at(0, 14, 59))!.reply.state, "running");                          // 359 of 480
  assert.equal(s.clocks(id, at(0, 15))!.reply.state, "at_risk");                              // 360 of 480 is exactly 75%
  assert.deepEqual(s.raise(at(0, 15)), [{ case: id, lead: "lea" }]); assert.deepEqual(s.raise(at(0, 16)), []);
  s.note("ana", id, "Looks like the cable", at(0, 15, 5)); assert.equal(s.find(id)!.answered, null);         // a note is no answer
  const h = s.find(id)!.helper!;
  assert.ok(s.say(h, id, "Is the cable in?", at(0, 16), true).ok);
  assert.deepEqual(s.clocks(id, at(3, 10))!.reply, { target: 480, elapsed: 420, state: "met", due: null });
  assert.deepEqual(s.clocks(id, at(3, 10))!.resolve, { target: 2520, elapsed: 420, state: "paused", due: null });
  s.write(id, "Yes", at(1, 7));                                                                // Tuesday 07:00: the clock goes on
  assert.equal(s.clocks(id, at(1, 9))!.resolve.elapsed, 540);                                 // 420 + 120
  assert.equal(s.clocks(id, at(1, 9))!.resolve.due, at(3, 14));                               // 1980 left: 660 Tue, 840 Wed, 480 Thu from 06:00
  assert.ok(s.resolve(h, id, at(1, 9)).ok); assert.equal(s.clocks(id, at(9, 9))!.resolve.state, "met");
  assert.equal(s.resolve(h, id, at(1, 9)).why, "not_yours");
});

test("reopening within 14 days keeps the case and the helper; after it a new linked case opens", () => {
  const s = new LiveSupport(team()), id = asked(s); s.assign(at(0, 9)); const h = s.find(id)!.helper!;
  assert.equal(s.resolve(h, id, at(0, 10)).why, "no_answer");
  s.say(h, id, "Fixed", at(0, 10)); s.resolve(h, id, at(0, 10));
  assert.equal(s.write(id, "Again", at(14, 10)).id, id); assert.equal(s.find(id)!.step, "assigned"); assert.equal(s.find(id)!.helper, h);
  assert.equal(s.clocks(id, at(14, 10))!.resolve.elapsed, 60);                                 // the days in between do not count
  s.resolve(h, id, at(14, 11));
  assert.deepEqual(s.closeOld(at(28, 11)), []); assert.deepEqual(s.closeOld(at(28, 11, 1)), [id]);
  const n = s.write(id, "Once more", at(28, 12)).id!; assert.notEqual(n, id); assert.equal(s.find(n)!.after, id); assert.equal(s.find(n)!.step, "waiting");
});

test("a person who waited is not left with a helper who went home", () => {
  const s = new LiveSupport(team()), id = asked(s); s.assign(at(0, 9)); const h = s.find(id)!.helper!;
  s.say(h, id, "Try this", at(0, 10), true); s.offline(h, at(0, 11)); s.write(id, "No luck", at(0, 12));
  assert.equal(s.find(id)!.step, "waiting"); assert.notEqual(s.assign(at(0, 12))[0]!.helper, h);
});

test("joining keeps both histories and the earlier promise; only the same person's cases", () => {
  const s = new LiveSupport(team()), a = asked(s), b = asked(s, { at: at(0, 11), text: "It still does not print", level: "dedicated" }), o = asked(s, { account: "kofi" });
  assert.equal(s.join("ana", a, o, "same", at(0, 11)).why, "person"); assert.equal(s.join("ana", a, b, " ", at(0, 11)).why, "reason"); assert.equal(s.join("sam", a, b, "same", at(0, 11)).why, "desk");
  assert.ok(s.join("ana", a, b, "same printer", at(0, 11, 5)).ok);
  assert.deepEqual(s.find(a)!.messages.map((m) => m.origin), [a, b]); assert.equal(s.find(a)!.promise, at(0, 12));   // 60 minutes from 11:00, before 17:00
  assert.equal(s.find(b)!.messages.length, 1); assert.equal(s.forPerson("ama", b)!.id, a);
  s.write(b, "Hello?", at(0, 11, 10)); assert.equal(s.find(a)!.messages.length, 3);
});

test("incident mode: a person links, one message per step, one closing note, the fast lane stays apart", () => {
  const s = new LiveSupport(team()), a = asked(s), a2 = asked(s, { text: "Also this" }), ng = asked(s, { account: "obi", country: "NG", lang: "yo" }); asked(s, { topic: "safety", account: "x" });
  assert.equal(s.incident("inc1", ["lynkpos"], ["GH"], false).why, "not_confirmed"); s.incident("inc1", ["lynkpos"], ["GH"], true);
  assert.deepEqual(s.looksLike("inc1"), [a, a2]); assert.equal(s.link("ana", ng, "inc1", at(0, 10)).why, "not_this_incident");
  s.link("ana", a, "inc1", at(0, 10)); s.link("ana", a2, "inc1", at(0, 10));
  assert.deepEqual(s.incidentStep("inc1", "fixing", at(0, 11)), [{ account: "ama", lang: "en", step: "fixing", incident: "inc1" }]);
  assert.deepEqual(s.incidentStep("inc1", "fixing", at(0, 11, 5)), []); assert.deepEqual(s.incidentStep("inc1", "investigating", at(0, 11, 6)), []);
  assert.equal(s.incidentStep("inc1", "resolved", at(0, 12)).length, 1); assert.equal(s.find(a2)!.step, "resolved"); assert.equal(s.find(ng)!.step, "waiting");
  assert.equal(s.find(a)!.answered, null);                                                     // a closing note is never counted as a helper's answer
});

test("data opens only with the person's yes, for this case, helper and time", () => {
  const s = new LiveSupport(team()), id = asked(s); s.assign(at(0, 9)); const h = s.find(id)!.helper!;
  assert.equal(s.askConsent("sam", id, "diagnostics", 30, "to see").why, "not_yours"); assert.equal(s.askConsent(h, id, "diagnostics", 45, "to see").why, "minutes"); assert.equal(s.askConsent(h, id, "screen", 60, "to see").why, "minutes");
  const k = s.askConsent(h, id, "diagnostics", 30, "To see why printing stops").id!;
  assert.equal(s.maySee(h, id, "diagnostics", at(0, 10)), false); assert.equal(s.answerConsent("kofi", k, true, at(0, 10)).why, "unknown");
  s.answerConsent("ama", k, true, at(0, 10));
  assert.equal(s.maySee(h, id, "diagnostics", at(0, 10, 29)), true); assert.equal(s.maySee(h, id, "diagnostics", at(0, 10, 30)), false); assert.equal(s.maySee(h, id, "records", at(0, 10, 1)), false);
  assert.ok(s.endConsent("ama", k, at(0, 10, 5)).ok); assert.equal(s.maySee(h, id, "diagnostics", at(0, 10, 6)), false); assert.equal(s.consentsOf("ama").length, 1);
  assert.deepEqual(suPack({ online: false, app_version: "0.259.0", customer_name: "Ama" }), [{ field: "app_version", value: "0.259.0" }, { field: "online", value: "false" }]);
  assert.ok(suNever("reset_credentials")); assert.equal(suNever("view_case"), false);
});

test("a screen is viewed with its own yes each time, never a protected one, ended by either side", () => {
  const s = new LiveSupport(team()), id = asked(s); s.assign(at(0, 9)); const h = s.find(id)!.helper!;
  assert.equal(s.startView(h, id, at(0, 10)).why, "consent");
  s.answerConsent("ama", s.askConsent(h, id, "screen", 15, "To see the printer page").id!, true, at(0, 10));
  const v = s.startView(h, id, at(0, 10)).id!;
  assert.equal(s.sees(v, "settings", at(0, 10, 1)), true); for (const p of ["payment", "pin", "signature", "cash_count", "vote"]) assert.equal(s.sees(v, p, at(0, 10, 1)), false);
  assert.equal(s.sees(v, "settings", at(0, 10, 15)), false);
  assert.ok(s.endView("ama", v, at(0, 10, 5)).ok); assert.equal(s.sees(v, "settings", at(0, 10, 6)), false); assert.equal(s.startView(h, id, at(0, 10, 7)).why, "ask_again");
  s.answerConsent("ama", s.askConsent(h, id, "screen", 15, "Once more").id!, true, at(0, 10, 8)); const v2 = s.startView(h, id, at(0, 10, 8)).id!;
  s.say(h, id, "Done", at(0, 10, 9)); s.resolve(h, id, at(0, 10, 10)); assert.equal(s.sees(v2, "settings", at(0, 10, 11)), false);     // solved: everything closes
});

test("help is offered once per record; the person never sees a note; a restricted desk stays closed", () => {
  const s = new LiveSupport(team());
  assert.equal(s.offer("ama", "payout_failed", "p1"), true); assert.equal(s.offer("ama", "payout_failed", "p1"), false); assert.equal(s.offer("ama", "birthday", "p1"), false);
  assert.ok(s.answerOffer("ama", "payout_failed", "p1", false).ok); assert.equal(s.answerOffer("ama", "payout_failed", "p1", true).why, "unknown");
  const id = asked(s, { topic: "safety" }); s.note("sam", id, "Check the seller", at(0, 9, 1));
  assert.equal(s.forPerson("ama", id)!.messages.length, 1); assert.equal(s.forPerson("ama", id)!.step, "received"); assert.equal(s.forPerson("kofi", id), null);
  assert.equal(s.forHelper("ana", id), null); assert.equal(s.forHelper("sam", id)!.id, id);
});
