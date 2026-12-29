import test from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { newSudState } from "../src/supportdesk.js";
import { quickAct, supportKey } from "../src/supportquick.js";

const T = (k: string, v?: Record<string, string | number>): string => (v ? `${k} ${JSON.stringify(v)}` : k), AT = 1_000_000 * 1440 + 600;
const desk = (): LiveSupport => new LiveSupport([{ id: "ana", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 }, { id: "lea", desk: "technical", langs: ["en"], lead: true, online: false, last: 0 }]);
const ask = (H: LiveSupport, who: string, at: number): string => { const id = H.open({ account: who, topic: "technical", side: "internal", asks: "business", service: "lynkpos", level: "help", lang: "en", country: "", text: "The printer is silent", at }).id!; H.person(id, at); return id; };

test("a break: nobody new, their own stay, and back again", () => {
  const H = desk(), a = ask(H, "ama", AT); H.assign(AT); assert.equal(H.find(a)!.helper, "ana");
  assert.equal(H.takeBreak("ana", "holiday"), false); assert.ok(H.takeBreak("ana", "lunch"));
  const b = ask(H, "kofi", AT + 1); H.assign(AT + 1); assert.equal(H.find(b)!.helper, null); assert.equal(H.find(a)!.helper, "ana");
  const st = newSudState("ana", AT + 2); assert.ok(quickAct(H, st, T, "break", "")); assert.equal(H.find(b)!.helper, "ana");
  H.takeBreak("ana", "lunch"); H.offline("ana", AT + 3); assert.equal(H.helpers[0]!.away, undefined);
});
test("several at once: each keeps its own rules, and what was not possible stays chosen", () => {
  const H = desk(), a = ask(H, "ama", AT), b = ask(H, "kofi", AT); H.assign(AT); const st = newSudState("ana", AT + 5);
  H.say("ana", a, "Turn it off and on.", AT + 2);
  quickAct(H, st, T, "several", ""); quickAct(H, st, T, "pickit", a); quickAct(H, st, T, "pickit", b);
  st.online = false; quickAct(H, st, T, "qdo", ""); assert.equal(st.msg?.level, "error"); assert.equal(H.find(a)!.step, "assigned"); st.online = true;
  quickAct(H, st, T, "qdo", ""); assert.equal(H.find(a)!.step, "resolved"); assert.equal(H.find(b)!.step, "assigned"); assert.deepEqual(st.quick.pick, [b]); assert.match(st.msg!.text, /"n":1,"m":1/);
  quickAct(H, st, T, "qwhat", "note"); quickAct(H, st, T, "qdo", ""); assert.ok(st.quick.wrong); st.quick.text = "Same printer as last week"; quickAct(H, st, T, "qdo", ""); assert.equal(st.quick.pick, null); assert.ok(H.find(b)!.messages.some((m) => m.from === "note"));
});
test("keys only while they are switched on", () => { const st = newSudState("ana", AT); assert.equal(supportKey(st, "S"), "sud:solve"); assert.equal(supportKey(st, "z"), ""); st.quick.keys = false; assert.equal(supportKey(st, "s"), ""); });
