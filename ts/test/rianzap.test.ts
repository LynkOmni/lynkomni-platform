import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import * as Z from "../src/rianzap.js"; import * as F from "../src/rianfind.js"; import type { RzEntry, RzIndex } from "../src/rianfind.js"; import type { RzOwn, RzStore, RzTask } from "../src/rianzap.js"; const R = { ...Z, ...F };
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian-zap.v1.json", import.meta.url)), "utf8"));
const ix: Record<string, RzIndex> = Object.fromEntries(Object.entries(V.packs as Record<string, RzEntry[]>).map(([l, e]) => [l, R.rzIndex(e, true)]));
test("every language finds the same answers as the Python reference", () => {
  for (const [t, want] of V.words) assert.deepEqual(R.rzWords(t), want, t);
  for (const [lang, q, want] of V.matches) assert.deepEqual(R.rzMatch(ix[lang]!, q), want, `${lang} ${q}`);
});
test("own answers, the shop's records and the pack, in that order", () => {
  const book: RzOwn[] = [], s = [R.rzOwnPropose(book, "ama", "Do you deliver on Sunday?", " No, Monday to Saturday. ", "2026-12-25"), R.rzOwnPropose(book, "ama", " ", "x", "2026-12-25"), R.rzOwnPropose(book, "ama", "q".repeat(201), "x", "2026-12-25"),
    R.rzOwnDecide(book, "ama", "cashier", "own-1", true), R.rzOwnDecide(book, "eve", "owner", "own-1", true), R.rzOwnDecide(book, "eve", "owner", "own-1", true), R.rzOwnDecide(book, "eve", "owner", "own-9", true),
    R.rzOwnPropose(book, "joe", "do you DELIVER on sunday", "Yes, until noon.", "2026-12-26", "own-1"), R.rzOwnDecide(book, "eve", "manager", "own-2", true), R.rzOwnPropose(book, "joe", "Is parking free?", "Yes", "2026-12-26"), R.rzOwnDecide(book, "eve", "owner", "own-3", false)];
  assert.deepEqual(s, V.own.steps); assert.deepEqual(book, V.own.book);
  const own = R.rzIndex(R.rzOwnEntries(book)), shop = R.rzIndex(V.shop);
  for (const [q, now, want] of V.asks) assert.deepEqual(R.rzAsk(q, own, shop, ix["en"]!, now), want, q);
  for (const [q, near, ids, want] of V.meant) { assert.deepEqual(R.rzMeant(ix["en"]!, q, near), ids, q); assert.deepEqual(R.rzAsk(q, own, shop, ix["en"]!, { ai: true, online: true, tasks: true }, near), want, q); }
});
test("what is kept, forms and tasks", () => {
  for (const [q, want] of V.missed) assert.equal(R.rzMissed(ix["en"]!, q), want);
  assert.deepEqual(R.rzMissedList(V.missed_list[0]), V.missed_list[1]);
  for (const [q, want] of V.keys) assert.equal(R.rzReuseKey("en", q), want);
  const store: RzStore = new Map(); assert.ok(R.rzReusePut(store, "en", "What is VAT?", "A tax.", { help: "1" }, true)); assert.equal(R.rzReusePut(store, "en", "What do I owe?", "5", { books: "1" }, false), false);
  assert.equal(R.rzReuseGet(store, "en", "what is vat", { help: "1" }), "A tax."); assert.equal(R.rzReuseGet(store, "fr", "what is vat", { help: "1" }), null); assert.equal(R.rzReuseGet(store, "en", "what is vat", { help: "2" }), null); assert.equal(store.size, 0);
  for (const [k, o, s, r, want] of V.forms) assert.deepEqual(R.rzForm(k, o, s, r), want);
  for (const [t, r, c, want] of V.tasks) assert.deepEqual(R.rzTasksFor(t, r, c), want);
  const saved: RzTask[] = [], did = ([["free", "ama", "Close up", "Check the fridge", true], ["free", "ama", "close UP", "x", true], ["free", "joe", "Mine", "y", false], ["free", "joe", "", "y", false], ["free", "joe", "Third", "z", false], ["free", "joe", "Fourth", "z", false], ["max", "joe", "Fourth", "z", true]] as const).map((a) => R.rzTaskSave(saved, a[0], a[1], a[2], a[3], a[4]));
  assert.deepEqual(did, V.saved.steps); assert.deepEqual(saved, V.saved.rows); assert.deepEqual(R.rzTasksSeen(saved, "ama"), V.saved.ama); assert.deepEqual(R.rzTasksSeen(saved, "joe"), V.saved.joe);
});
