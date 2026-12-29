/** One answer for a shared problem (ts/src/chatknown.ts) and its part on the live board. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CcView } from "../src/ccview.js";
import { KnownDesk } from "../src/chatknown.js";
import { LiveInbox } from "../src/inboxlive.js";

const make = (): { I: LiveInbox; K: KnownDesk; write: (who: string, text: string, at: number, lang?: string) => string } => {
  const I = new LiveInbox(), K = new KnownDesk(I, (t) => /a person/.test(t)); I.guard = { may: () => "", heard: (c, m) => { K.heard(c, m); } };
  for (const [id, role] of [["ana", "agent"], ["max", "lead"], ["lea", "lead"]] as const) I.addAgent({ id, name: id, role, groups: [], langs: [] });
  return { I, K, write: (who, text, at, lang = "en") => { const had = I.convs.find((c) => c.customer === who), id = had?.id ?? I.open("chat", who, "", lang, "", at).id!; I.fromCustomer(id, text, at); return id; } };
};
const LATE = { title: "Late", lang: "en", ask: ["delivery late"], say: "We are working on it.", done: "Back to normal." };

test("switched on by a lead who did not write it, answers once, and a person has the next message", () => {
  const { I, K, write } = make(); assert.equal(K.save({ ...LATE, say: "" }, "ana").why, "empty"); assert.equal(K.save({ ...LATE, say: "Hello {name}" }, "ana").why, "placeholder");
  const id = K.save(LATE, "max").id!; write("early", "my delivery is late", 5); assert.equal(I.messages.length, 1, "nothing is said while it is off");
  assert.equal(K.start(id, "ana", 4, 10).why, "role"); assert.equal(K.start(id, "max", 4, 10).why, "own"); assert.equal(K.start(id, "lea", 3, 10).why, "state", "only the hours of the rules"); assert.equal(K.start(id, "lea", 4, 10).ok, true);
  const a = write("p1", "Hi, my delivery is late!", 11); assert.equal(I.of(a).at(-1)!.text, "We are working on it."); assert.equal(I.conv(a)!.state, "pending");
  write("p1", "delivery still late", 12); assert.equal(I.of(a).length, 3, "once for each customer"); assert.equal(I.unanswered(a).length, 1, "and now it waits for a person");
  for (const [w, t] of [["p2", "delivery late, I want a person"], ["p3", "you idiot, delivery late"], ["p4", "delivery late, I want to end my life"], ["p5", "where is my order"]] as const) assert.equal(I.of(write(w, t, 13)).length, 1, t);
  const f = write("p6", "delivery late", 14, "fr"); assert.equal(I.of(f).length, 1, "no words in French yet"); assert.equal(I.of(write("p7", "delivery late", 10 + 240)).length, 1, "it ends by itself after four hours");
});

test("everybody it answered is told once when it is fixed, but not where a person has the chat", () => {
  const { I, K, write } = make(), id = K.save(LATE, "ana").id!; K.start(id, "max", 1, 0); const a = write("p1", "delivery late", 1), b = write("p2", "delivery late", 2); I.write(b, "ana", "public", "Hello, I am looking at it", 3, true);
  assert.equal(K.fix(id, "ana", 5).why, "role"); assert.deepEqual(K.fix(id, "max", 5), { ok: true, told: 1, left: [b] }); assert.equal(I.of(a).at(-1)!.text, "Back to normal."); assert.equal(K.fix(id, "max", 6).ok, false); assert.equal(I.of(write("p3", "delivery late", 7)).length, 1);
});

test("the board points out what many write about, and only then", () => {
  const { K, write } = make(), at = 20_000; for (let n = 0; n < 60; n++) write(`old${n}`, n < 3 ? "card refused" : "where is my order", at - 5_000 + n);
  for (let n = 0; n < 4; n++) write(`new${n}`, "card refused again", at - 10); assert.deepEqual(K.rush(at), [], "four customers are not many");
  write("new4", "card refused", at - 5); assert.deepEqual(K.rush(at).map((r) => [r.word, r.customers]), [["card", 5], ["refused", 5]]);
  const id = K.save({ ...LATE, ask: ["card refused"] }, "ana").id!; K.start(id, "max", 1, at); assert.deepEqual(K.rush(at), [], "a notice answers it already");
});

test("the live board shows it, the next language joins, and it says why it refuses", () => {
  const EN: Record<string, string> = JSON.parse(readFileSync(new URL("../../../web/office/strings.en.json", import.meta.url), "utf8"));
  const v = new CcView({ t: (k, o) => { const s = EN[k]; if (s === undefined) return k; return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", today: "2027-01-12", lang: () => "en" }), page = (): string => v.draw("cht_board"), put = (k: string, x: string): void => { v.input(`of:cc:f:${k}`, x); };
  v.act("of:cc:sample"); assert.ok(page().includes("Customers told: 1") && page().includes("Deliveries are late today")); assert.ok(!page().includes("of:cc:kpfix"), "a team member only writes");
  put("kpt", "Card <b>"); put("kpa", "card refused"); put("kps", "We know."); v.act("of:cc:kpsave"); assert.ok(page().includes(EN["sd_why_empty"]!)); put("kpd", "It works again."); v.act("of:cc:kpsave"); assert.ok(page().includes("Card &lt;b&gt;") && !page().includes("Card <b>"));
  put("kpl", "fr"); put("kpa", "carte"); put("kps", "Nous le savons."); put("kpd", "Merci."); v.act("of:cc:kpsave"); assert.equal(page().split("Card &lt;b&gt;</bdi>").length, 2, "one subject, two languages");
  v.input("of:cc:who", "max"); v.act("of:cc:kpon:kp2"); assert.ok(page().includes("Customers told: 0")); v.act("of:cc:kpfix:kp1"); assert.ok(page().includes("Fixed. Customers told: 1"));
});
