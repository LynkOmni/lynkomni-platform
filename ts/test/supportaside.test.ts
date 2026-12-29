/** What was set aside is a lead's to see and to make a ticket of; a question written down opens general help only, and never says an address in a number. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { newSasState, supportAsideAct, supportAsideHtml } from "../src/supportaside.js";
const L = { t: (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc: (s: string): string => s.replace(/</g, "&lt;"), when: String }, AT = 29985660;
const desk = (): LiveSupport => new LiveSupport([{ id: "ana", desk: "general", langs: ["en"], lead: false, online: true, last: 0 }, { id: "lea", desk: "general", langs: ["en"], lead: true, online: false, last: 0 }]);
test("a lead makes a ticket of an email set aside, a helper cannot", () => {
  const H = desk(), s = newSasState([{ id: 1, from: "jean@example.com", subject: "Late <b>", text: "Where is it", why: "too_many", at: AT }]), go = (me: string, act: string, online = true): void => { supportAsideAct(H, s, L, me, online, "en", AT, act); };
  go("ana", "sas:aside"); assert.equal(supportAsideHtml(L, s, false).includes("jean@"), false); assert.ok(supportAsideHtml(L, s, true).includes("Late &lt;b>")); go("ana", "sas:make:1"); assert.equal(H.cases.length, 0); go("lea", "sas:make:1", false); assert.equal(H.cases.length, 0); assert.equal(s.msg?.text, "offline");
  go("lea", "sas:make:1"); assert.equal(H.cases.length, 1); assert.equal(s.mails.length, 0); assert.deepEqual([H.cases[0]!.topic, H.cases[0]!.mail, H.cases[0]!.helper], ["general", { sure: true }, "ana"]);
});
test("a question written down needs an address and words, and goes to who can solve it", () => {
  const H = desk(), s = newSasState(), go = (act: string): void => { supportAsideAct(H, s, L, "ana", true, "fr", AT, act); }; go("sas:for"); go("sas:save"); assert.ok(supportAsideHtml(L, s, false).includes("sup_text_missing")); assert.equal(H.cases.length, 0);
  s.ask!.email = { text: "Eva@example.com", valid: true }; s.ask!.text = "How do I print?"; go("sas:save"); assert.equal(s.ask, null); assert.equal(H.cases[0]!.lang, "fr"); assert.equal(H.cases[0]!.helper, "ana"); assert.equal(H.cases[0]!.ref.includes("eva"), false);
});
