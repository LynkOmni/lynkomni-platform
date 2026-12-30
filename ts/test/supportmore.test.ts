import test from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { newSudState } from "../src/supportdesk.js";
import { moreAct, smDays, smHold, smRelease } from "../src/supportmore.js";
import { smSays } from "../src/supporttalk.js";
import { newTbState, tbRows } from "../src/ticketboard.js";

import { SupportAutomations } from "../src/supportauto.js";
import { LiveHelp } from "../src/helplive.js";
import { LiveStatus } from "../src/statuslive.js";

const auto = (H: LiveSupport, help = new LiveHelp({ ana: "writer", lea: "editor" }, {})): SupportAutomations => new SupportAutomations(H, help, new LiveStatus({}, 0), (account) => ({ account, signedIn: true, businessStaff: false, partner: false, staff: false }));
const T = (k: string): string => k, AT = 1_000_000 * 1440 + 600;
const desk = (): LiveSupport => new LiveSupport([{ id: "ana", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 }, { id: "lea", desk: "technical", langs: ["en"], lead: true, online: false, last: 0 }, { id: "sam", desk: "safety", langs: ["en"], lead: true, online: false, last: 0 }]);
const ask = (H: LiveSupport, who: string, at: number, text = "The printer is silent"): string => { const id = H.open({ account: who, topic: "technical", side: "internal", asks: "business", service: "lynkpos", level: "help", lang: "en", country: "", text, at }).id!; H.person(id, at); return id; };

test("an answer waits ten seconds, can be taken back, and then goes once", () => {
  const H = desk(), a = ask(H, "ama", AT); H.assign(AT); const st = newSudState("ana", AT + 1); st.open = a; st.draft = "Try again";
  assert.ok(smHold(H, st, T, "Try again", {}, 5000)); assert.equal(st.more.hold!.until, 15_000); assert.equal(st.draft, ""); assert.equal(H.find(a)!.answered, null);
  moreAct(H, auto(H), st, T, "unsend", ""); assert.equal(st.draft, "Try again"); assert.equal(st.more.hold, null); assert.equal(smRelease(H, st, T), false); assert.equal(H.find(a)!.answered, null);
  smHold(H, st, T, "Try again", {}, 0); assert.ok(smRelease(H, st, T)); assert.equal(smRelease(H, st, T), false); assert.equal(H.find(a)!.messages.filter((m) => m.from === "helper").length, 1);
});
test("send and solve is one step; without a link or with another helper on it the words come back", () => {
  const H = desk(), a = ask(H, "ama", AT), b = ask(H, "kofi", AT); H.assign(AT); const st = newSudState("ana", AT + 1); st.open = a;
  smHold(H, st, T, "Done", { solve: true }, 0); st.online = false; assert.equal(smRelease(H, st, T), false); assert.equal(st.draft, "Done"); assert.equal(st.msg!.level, "error"); st.online = true;
  smHold(H, st, T, "Done", { solve: true }, 0); assert.ok(smRelease(H, st, T)); assert.equal(H.find(a)!.step, "resolved"); assert.equal(st.open, b);
  smHold(H, st, T, "Hello", {}, 0); H.find(b)!.helper = "lea"; assert.equal(smRelease(H, st, T), false); assert.equal(st.msg!.text, "sud_moved"); assert.equal(st.draft, "Hello");
  assert.equal(smHold(H, st, T, "  ", {}, 0), false);
});
test("ready answers: the team's only from a lead, one's own seen by nobody else, the name and the number filled in", () => {
  const H = desk(), a = ask(H, "ama", AT); H.assign(AT); const st = newSudState("ana", AT + 1); st.open = a;
  assert.equal(H.addReady("ana", "Hello", "Hello {name}", true).why, "lead"); const r = H.addReady("lea", "Hello", "Hello {name}, ticket {number}", true).id!; H.addReady("ana", "Mine", "x", false);
  assert.equal(H.readyOf("lea").length, 1); assert.equal(H.readyOf("ana").length, 2); assert.equal(H.readyOf("sam").length, 0); assert.equal(H.dropReady("ana", r), false);
  moreAct(H, auto(H), st, T, "mput", r); assert.equal(st.draft, `Hello ama, ticket ${H.find(a)!.ref}`); st.draft = "One"; moreAct(H, auto(H), st, T, "mput", r); assert.match(st.draft, /^One\nHello/);
  moreAct(H, auto(H), st, T, "mkeep", "own"); assert.equal(st.more.tried, "ready"); assert.equal(H.addReady("lea", "Hello", "New", true).id, r); assert.equal(H.addReady("lea", "Long", "x".repeat(2001), true).why, "text");
});
test("aside: only after an answer, back when the day comes or the person writes, and the promise goes on", () => {
  const H = desk(), a = ask(H, "ama", AT); H.assign(AT); const day = smDays(AT)[0]!; assert.equal(day, (Math.floor(AT / 1440) + 1) * 1440 + 360);
  assert.equal(H.setAside("ana", a, day, AT).why, "no_answer"); H.say("ana", a, "I look at it", AT + 1); assert.ok(H.setAside("ana", a, day, AT + 2).ok); const c = H.find(a)!, due = H.clocks(a, AT + 3)!.resolve.due;
  assert.ok(H.isAside(c, day - 1)); assert.equal(H.isAside(c, day), false); assert.ok(due !== null); H.write(a, "Any news?", AT + 9); assert.equal(H.isAside(c, AT + 10), false);
  assert.equal(H.setAside("ana", a, AT + 31 * 1440, AT).why, "time"); assert.equal(H.setAside("lea", a, day, AT).why, "not_yours");
});
test("labels come from the lead's list; following only what one may open", () => {
  const H = desk(), a = ask(H, "ama", AT); H.assign(AT); assert.equal(H.addLabel("ana", "Printers").why, "lead"); H.addLabel("lea", "Printers"); H.addLabel("lea", "printers"); assert.deepEqual(H.labelsOf("ana"), ["Printers"]);
  assert.ok(H.label("ana", a, "Printers").ok); assert.equal(H.label("ana", a, "Else").why, "unknown"); const f = newTbState().f; assert.equal(tbRows(H, "ana", { ...f, label: "Printers" }).length, 1); assert.equal(tbRows(H, "ana", { ...f, label: "x" }).length, 0);
  assert.equal(H.follow("sam", a), false); assert.ok(H.follow("lea", a)); assert.equal(H.followed("lea")[0]!.news, false); H.say("ana", a, "Hi", AT + 1); assert.equal(H.followed("lea")[0]!.news, true); H.sawIt("lea", a); assert.equal(H.followed("lea")[0]!.news, false); H.follow("lea", a); assert.equal(H.followed("lea").length, 0);
  H.dropLabel("lea", "Printers"); assert.deepEqual(H.find(a)!.labels, []);
});
test("solved tickets like this one, and words with a rating without a name", () => {
  const H = desk(), a = ask(H, "ama", AT); H.assign(AT); H.say("ana", a, "Change the paper", AT + 1); H.resolve("ana", a, AT + 2); assert.equal(H.rateSay("ama", a, "Good", AT + 3).ok, false); H.rate("ama", a, 4, AT + 3); H.rateSay("ama", a, "Good", AT + 3);
  const b = ask(H, "kofi", AT + 5, "My printer is silent again"); H.assign(AT + 5); assert.deepEqual(H.alike("ana", b).map((x) => x.answer), ["Change the paper"]); assert.deepEqual(H.alike("sam", b), []);
  assert.deepEqual(H.ratedWords("lea"), [{ stars: 4, text: "Good" }]); assert.deepEqual(H.ratedWords("ana"), []); H.rateSay("ama", a, " ", AT + 4); assert.deepEqual(H.ratedWords("lea"), []);
});
test("bold and lists are drawn, everything else stays text", () => {
  const e = (s: string): string => s.replace(/</g, "&lt;"); assert.equal(smSays(e, "a * b <i>"), "a * b &lt;i>"); assert.match(smSays(e, "**Now** <b>\n- one\n- two\nend"), /<strong>Now<\/strong> &lt;b><ul[^>]*><li>one<\/li><li>two<\/li><\/ul>end/); assert.ok(!smSays(e, "[x](javascript:1) **y**").includes("<a"));
});
test("a thank you leaves a solved ticket solved, in the ticket's language and in English; anything more opens it", () => {
  const H = desk(), a = ask(H, "ama", AT); H.assign(AT); H.say("ana", a, "Fixed", AT + 1); H.resolve("ana", a, AT + 2); const c = H.find(a)!; c.lang = "fr";
  H.write(a, "Merci !", AT + 3); H.write(a, "thanks, thank you", AT + 3); assert.equal(c.step, "resolved"); assert.ok(H.onlyThanks("谢谢", "zh-Hans")); assert.equal(H.onlyThanks("Merci ?", "fr"), false);
  H.write(a, "Merci, mais il ne marche pas", AT + 4); assert.equal(c.step, "assigned");
});
test("an article from a ticket: no name, address or number, never one's own yes, no typed money", () => {
  const H = desk(), a = ask(H, "ama", AT); H.assign(AT); const help = new LiveHelp({ ana: "writer", lea: "editor" }, {}), A = auto(H, help); assert.equal(A.articleFrom("ana", a, "Ama Doe"), null);
  H.say("ana", a, "Hello Ama, call +250 788 123 456 or a@b.com.\n\nChange the paper roll.", AT + 1); const x = A.articleFrom("ana", a, "Ama Doe")!; assert.ok(!/Ama|788|a@b/.test(x.text)); assert.match(x.text, /Change the paper roll/);
  assert.equal(A.saveArticle("ana", a, "Paper", "It costs $5").why, "typed"); assert.equal(A.saveArticle("ana", a, " ", "x").ok, false); assert.ok(A.saveArticle("ana", a, "Paper", x.text).ok); assert.deepEqual(A.articlesWaiting("ana"), []);
  const w = A.articlesWaiting("lea"); assert.equal(w.length, 1); assert.ok(A.answerArticle("lea", w[0]!.id, false, AT).ok); assert.equal(help.get(w[0]!.id)!.state, "draft"); help.submit("ana", w[0]!.id); assert.ok(A.answerArticle("lea", w[0]!.id, true, AT).ok); assert.equal(help.get(w[0]!.id)!.state, "published");
});
test("day by day, for a lead only", () => {
  const H = desk(), a = ask(H, "ama", AT); H.assign(AT); H.say("ana", a, "Fixed", AT + 1); H.resolve("ana", a, AT + 1440); assert.deepEqual(H.days("ana", 3, AT), []);
  const d = H.days("lea", 3, AT + 1441); assert.deepEqual(d.map((x) => [x.came, x.solved]), [[0, 0], [1, 0], [0, 1]]);
});
