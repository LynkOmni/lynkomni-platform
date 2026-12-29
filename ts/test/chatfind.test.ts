/** The team's search on the device (ts/src/chatfind.ts), over the real inbox. Sample people only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { findInInbox } from "../src/chatfind.js";
import { owAsk } from "../src/chatown.js";
import { LiveInbox } from "../src/inboxlive.js";

const NOON = Date.UTC(2027, 0, 12, 12) / 60_000;
const make = () => {
  const I = new LiveInbox(); I.addAgent({ id: "ama", name: "Ama" }); const a = I.open("chat", "c1", "hill", "en", "", NOON - 40_000).id!, b = I.open("email", "c2", "lake", "fr", "", NOON).id!;
  I.fromCustomer(a, "Do you have rice?", NOON - 40_000); I.write(a, "ama", "note", "Allergic to nuts", NOON - 39_999); I.fromCustomer(b, "Avez-vous du riz ?", NOON);
  const find = (q: string, who = "ama", more: { channel?: string; state?: string } = {}, lang = "en") => findInInbox(I, who, { ...owAsk(q, lang), channel: "", state: "", ...more, lang }, (o) => ({ hill: "Hill Farm", lake: "Lake Hotel" })[o] ?? o);
  return { I, a, b, find };
};
test("a word, a customer, a month and a note of the team each find the chat", () => {
  const { a, b, find } = make(); for (const q of ["rice", "ri", "hill", "Hill rice", "December", "2026", "nuts", "rice December 2026"]) assert.equal(find(q).at(-1)?.conv, a, q);
  assert.deepEqual(find("riz janvier", "ama", {}, "fr").map((h) => h.conv), [b]); assert.deepEqual(find("rice January"), []); assert.deepEqual(find("", "ama", { channel: "email" }).map((h) => h.conv), [b]); assert.deepEqual(find(""), []);
});
test("a stranger and someone who left find nothing", () => { const { I, find } = make(); assert.deepEqual(find("rice", "eve"), []); I.agent("ama")!.gone = true; assert.deepEqual(find("rice"), []); });
