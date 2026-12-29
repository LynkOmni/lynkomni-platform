/** Working without the internet on a business's own help desk: what is written waits, goes once and in order, and is never sent over somebody else's answer. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { OwnHelpDesk } from "../src/ownhelp.js";
import { OwnWaiting } from "../src/ownwait.js";

const AT = Date.UTC(2027, 0, 4, 9) / 60_000;
function desk(): { D: OwnHelpDesk; id: string; W: OwnWaiting } {
  const D = new OwnHelpDesk("max", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }); D.setOnline("ama", true, AT);
  const id = D.open({ customer: "jean", name: "Jean", way: "chat", text: "Late", lang: "en", at: AT }).id!; D.assign(AT); return { D, id, W: new OwnWaiting() };
}
test("an answer, a note and Mark solved wait, then go once and in the order they were written", () => {
  const { D, id, W } = desk(), T = D.find(id)!; W.add({ by: "ama", ticket: id, what: "say", text: "It leaves today", at: AT, read: 1 }); W.add({ by: "ama", ticket: id, what: "note", text: "Call the driver", at: AT }); W.add({ by: "ama", ticket: id, what: "solve", at: AT, read: 1 }); W.add({ by: "ama", ticket: id, what: "solve", at: AT, read: 1 });
  assert.equal(W.on("ama", id).length, 3); assert.equal(T.messages.length, 1); assert.equal(T.step, "with_helper"); const r = W.send(D, AT + 5); assert.equal(r.sent.length, 3); assert.equal(r.back.length, 0);
  assert.deepEqual(T.messages.map((m) => m.from), ["customer", "helper", "note"]); assert.equal(T.step, "solved"); assert.equal(W.send(D, AT + 6).sent.length, 0); assert.equal(T.messages.length, 3);
});
test("the customer wrote meanwhile: the answer comes back to be read again, and the ticket is not solved without it", () => {
  const { D, id, W } = desk(), T = D.find(id)!, first = W.add({ by: "ama", ticket: id, what: "say", text: "It leaves today", at: AT, read: 1 }); W.add({ by: "ama", ticket: id, what: "solve", at: AT, read: 1 }); D.write("jean", id, "Please cancel it", AT + 1);
  const r = W.send(D, AT + 5); assert.deepEqual(r.back.map((x) => [x.what, x.why]), [["say", "answered_since"], ["solve", "answered_since"]]); assert.equal(T.step, "with_helper"); assert.equal(T.messages.length, 2);
  assert.equal(W.send(D, AT + 6).back.length, 0); assert.equal(W.drop(first.key)!.text, "It leaves today"); assert.equal(W.on("ama", id).length, 1);
});
test("only the steps that can wait are kept, a solved ticket is never solved over a new message, and each person has their own", () => {
  const { D, id, W } = desk(); D.say("ama", id, "On its way", AT, 1); W.add({ by: "ama", ticket: id, what: "solve", at: AT, read: 2 }); D.write("jean", id, "Still nothing", AT + 1); assert.equal(W.send(D, AT + 5).back[0]!.why, "answered_since"); assert.equal(D.find(id)!.step, "with_helper"); assert.equal(W.on("ben", id).length, 0);
  const X = new OwnWaiting(); X.add({ by: "jean", ticket: id, what: "write", text: "Order 2101", at: AT + 2 }); assert.equal(X.send(D, AT + 6).sent.length, 1); assert.equal(D.find(id)!.messages.at(-1)!.text, "Order 2101");
});
