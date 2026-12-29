/** SUP-44 on a business's own desk (owner locked 2026-12-25): its assistant takes a customer through seven steps, stops for each yes, and hands over at
 *  step five without repeating. LynkSupport alone, no other service. Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { OwnHelpDesk } from "../src/ownhelp.js";

const T0 = Date.UTC(2027, 0, 5, 9) / 60_000;                                      // Tuesday 5 January 2027, 09:00; open 09:00 to 18:00; answers are promised in 4 hours: 13:00
const ASKS = [2, 4, 5, 7], seven = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ text: { en: `Step ${n}`, fr: `Étape ${n}` }, ask: ASKS.includes(n) }));
const desk = (): { D: OwnHelpDesk; g: string } => { const D = new OwnHelpDesk("plus", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), g = D.setGuide("ama", "", { name: "The card machine", kind: "", words: ["card machine"], steps: seven }, T0).id!; return { D, g }; };
test("SUP-44 on a business's desk: seven steps, a yes at each, handed over at step five without repeating", () => {
  const { D, g } = desk(), a = D.open({ customer: "jean", name: "Jean", way: "chat", text: "My card machine is silent", lang: "en", at: T0 }).id!, seen = () => D.forCustomer("jean", a)!.guide!;
  assert.deepEqual(D.assign(T0), []); assert.equal(D.find(a)!.promise, T0 + 240);                                 // nobody is taken from others; the promise stands
  for (let i = 0; i < 4; i++) { assert.deepEqual([seen().step, seen().ask, seen().did.length], [`Step ${i + 1}`, ASKS.includes(i + 1), i]); assert.equal(D.guideAnswer("jean", a, true, i, T0 + i).ok, true); assert.equal(D.guideAnswer("jean", a, true, i, T0 + i).ok, false); /* pressed twice counts once */ }
  assert.equal(seen().step, "Step 5"); D.guideAnswer("jean", a, false, 4, T0 + 5); assert.deepEqual(D.assign(T0 + 5), [{ ticket: a, helper: "ama" }]);
  const t = D.find(a)!; assert.deepEqual(t.guide!.did, ["Step 1", "Step 2", "Step 3", "Step 4"]); assert.equal(t.guide!.at, "Step 5"); assert.equal(D.guides[0]!.stops[4], 1); assert.equal(D.guideAnswer("jean", a, true, 4, T0 + 6).ok, false);
  assert.equal(t.promise, T0 + 240); D.say("ama", a, "I send a new cable today", T0 + 6, t.messages.length); D.solve("ama", a, T0 + 7); assert.equal(t.byAssistant, false);
  // all seven, then the customer says it is solved: one of two solved by the assistant
  const b = D.open({ customer: "luc", name: "Luc", way: "help_page", text: "card machine", lang: "fr", at: T0 + 8 }).id!; for (let i = 0; i < 7; i++) assert.equal(D.guideAnswer("luc", b, true, i, T0 + 9).ok, true);
  assert.deepEqual(D.forCustomer("luc", b)!.guide, { step: "", ask: true, did: [1, 2, 3, 4, 5, 6, 7].map((n) => `Étape ${n}`), of: 7 }); assert.equal(D.find(b)!.step, "waiting"); D.guideAnswer("luc", b, true, 7, T0 + 10); assert.equal(D.find(b)!.byAssistant, true); assert.equal((D.report("ama", T0 - 1, T0 + 60) as { byAssistant: number }).byAssistant, 1);
  assert.deepEqual([D.guides[0]!.runs, D.guides[0]!.solved], [2, 1]); assert.equal(D.removeGuide("ama", g, T0 + 11).ok, true);
});
test("never for something urgent, a language it is not written in, an email, or where the assistant is off; a word, a file or a wait brings a person", () => {
  const { D } = desk(), ask = (customer: string, x: object = {}): string => D.open({ customer, name: customer, way: "chat", text: "card machine", lang: "en", at: T0, ...x }).id!;
  assert.equal(D.find(ask("a", { lang: "de" }))!.guide, undefined); assert.equal(D.find(ask("b", { way: "email" }))!.guide, undefined); D.addRule("ama", { when: "opened", words: ["smoke"], then: "urgent", value: "" }, T0); assert.equal(D.find(ask("c", { text: "card machine: smoke!" }))!.guide, undefined);
  const w = ask("d"), f = ask("e"), i = ask("f"); D.write("d", w, "It smells", T0 + 1); D.attach("e", f, { id: "f1", name: "photo.jpg", size: 9 }, T0 + 1); assert.equal(D.find(w)!.guide!.why, "wrote"); assert.equal(D.find(f)!.guide!.why, "wrote");
  assert.deepEqual(D.freeTimes("f", i, T0), []); D.assign(T0 + 29); assert.equal(D.guided(D.find(i)!), true); D.assign(T0 + 30); assert.equal(D.find(i)!.guide!.why, "idle"); assert.equal(D.line("t1", T0 + 30).some((x) => x.id === i), true); // in the line: Ama already has her five
  // free plan: three pieces of automatic work, guides counted: one rule and two guides fill it
  D.tier = "free"; assert.equal(D.setGuide("ama", "", { name: "Two", kind: "", words: ["two"], steps: seven }, T0).ok, true); assert.deepEqual(D.setGuide("ama", "", { name: "Three", kind: "", words: ["three"], steps: seven }, T0), { ok: false, why: "limit", limit: 3 });
});
