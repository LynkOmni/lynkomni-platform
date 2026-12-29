import { test } from "node:test";
import assert from "node:assert/strict";
import { MapOpened, moNote } from "../src/mapopened.js";
import type { MoAsk, MoHost, MoThing } from "../src/mapopened.js";

test("a note is short and never holds a contact", () => {
  assert.equal(moNote("Best in the evening, 2 tables of 4"), ""); assert.equal(moNote("x".repeat(121)), "long");
  for (const x of ["Call 0712 345 678", "+254 712-123-456", "me@example.com", "see www.example.com", "https://x.y", "０７１２３４５６７"]) assert.equal(moNote(x), "contact", x);
});
const host = (o: Partial<MoHost>): MoHost => ({ t: (k) => k, esc: (s) => s, num: (n) => `${n}`, day: (t) => `${t}`, ago: (s) => `${s} s`, now: () => 1000, typed: {}, btn: (a, x) => `[${a}|${x}]`, field: (i) => `<${i}>`, open: () => Promise.resolve(null), ask: () => Promise.resolve(null), show: () => undefined, chosen: () => null, keep: () => true, again: () => undefined, ...o });
const wait = (): Promise<void> => new Promise((r) => { setTimeout(r, 5); });
test("a link that has ended says so and nothing more; without internet it waits", async () => {
  assert.equal(MapOpened.ok("abcdefghijklmnop_-12"), true); assert.equal(MapOpened.ok("6GCRPR8C"), false);
  const O = new MapOpened(host({})); await O.start("abcdefghijklmnop"); assert.equal(O.state, "gone"); assert.match(O.html(), /mp_op_gone/);
  const N = new MapOpened(host({ open: () => Promise.reject(new Error("offline")) })); await N.start("abcdefghijklmnop"); assert.equal(N.state, "offline"); assert.match(N.html(), /mp_op_offline.*op-again/s);
});
test("voting, adding and writing ask the cloud, and only its answer is shown", async () => {
  const asked: MoAsk[] = [], base: MoThing = { kind: "list", name: "Trip", ends: 9000, may_add: true, places: [{ item: "1", name: "A", at: [1, 1], votes: 2, notes: [{ id: "n", by: "Ama", text: "Nice" }] }] };
  let answer: MoThing | null = { ...base, places: [{ ...base.places[0]!, votes: 3, voted: true }] };
  const typed: Record<string, string> = {}, O = new MapOpened(host({ typed, open: () => Promise.resolve(base), ask: (_c, a) => { asked.push(a); return Promise.resolve(answer); }, chosen: () => ({ name: "", at: [5, 5] }) }));
  await O.start("abcdefghijklmnop"); assert.match(O.html(), /♥ 2/); O.act("vote", "1"); assert.match(O.html(), /♥ 2/); await wait(); assert.match(O.html(), /♥ 3/);
  O.act("write", "1"); typed["op-note"] = "call 0712345678"; O.act("say", "1"); assert.match(O.html(), /mp_op_contact/); typed["op-note"] = "Evening"; answer = null; O.act("say", "1"); await wait(); assert.match(O.html(), /mp_op_no/);
  O.act("add", ""); assert.match(O.html(), /mp_k_e_person/); typed["op-name"] = "Cafe"; O.act("add", ""); await wait();
  assert.deepEqual(asked, [{ op: "vote", item: "1", on: true }, { op: "note", item: "1", text: "Evening" }, { op: "add", name: "Cafe", at: [5, 5] }]);
  assert.doesNotMatch(O.html(), /op-off/); O.close(); assert.equal(O.html(), "");
});
