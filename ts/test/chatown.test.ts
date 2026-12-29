import { test } from "node:test";
import assert from "node:assert/strict";
import { OwnChats, findInChats } from "../src/chatown.js";
import type { OwnMsg } from "../src/chatown.js";

const at = (d: string): number => Date.parse(`${d}Z`) / 60_000;
const M: OwnMsg[] = [
  { id: "a", conv: "c1", text: "The blue shoes are back, size 42", at: at("2026-03-10T10:00"), kind: "text" }, { id: "b", conv: "c1", text: "Blue shoe laces", at: at("2026-07-02T10:00"), kind: "text" },
  { id: "c", conv: "c2", text: "", at: at("2026-03-20T10:00"), kind: "photo" }, { id: "d", conv: "c2", text: "Les chaussures bleues", at: at("2026-08-15T10:00"), kind: "text" }, { id: "e", conv: "c3", text: "靴のサイズは42です", at: at("2026-03-31T16:00"), kind: "text" },
];
const ids = (q: string, lang = "en", zone = "UTC", kinds = {}): string[] => findInChats(M, q, lang, zone, kinds).map((h) => h.msg.id);

test("search finds words, words that begin the same, months, years and kinds", () => {
  assert.deepEqual(ids("the blue shoes from March"), ["a"]); assert.deepEqual(ids("blue shoes"), ["b", "a"], "both words in both, the newest first"); assert.deepEqual(ids("photo March", "en", "UTC", { photo: "Photo", voice: "Voice message" }), ["c"]);
  assert.deepEqual(ids("chaussures août", "fr"), ["d"]); assert.deepEqual(ids("サイズ", "ja"), ["e"]); assert.deepEqual(ids("2025 shoes"), []); assert.deepEqual(ids("   "), []); assert.deepEqual(ids("dragon"), []);
});
test("a month is the reader's own month", () => { assert.deepEqual(ids("4月", "ja", "Asia/Tokyo"), []); assert.ok(findInChats(M, "size 42 March", "en", "UTC").some((h) => h.msg.id === "a")); assert.equal(findInChats([M[4]!], "April", "en", "Asia/Tokyo").length, 1, "16:00 UTC on 31 March is 1 April in Tokyo"); assert.equal(findInChats([M[4]!], "April", "en", "UTC").length, 0); });

test("folders and labels: one folder, many labels, and an empty one goes", () => {
  const o = new OwnChats(); assert.ok(o.put("folders", "Family", "c1").ok); assert.ok(o.put("folders", "Shops", "c1").ok); assert.deepEqual(o.of("folders", "c1"), ["Shops"]); assert.equal(o.folders.size, 1);
  o.put("labels", "Pay", "c1"); o.put("labels", "Rent", "c1"); o.put("labels", "pay", "c2"); assert.deepEqual([o.labels.size, o.of("labels", "c1")], [2, ["Pay", "Rent"]]); o.put("labels", "Rent", "c1"); assert.equal(o.labels.size, 1);
  assert.equal(o.put("labels", " ", "c1").why, "empty"); assert.equal(o.put("labels", "x".repeat(41), "c1").why, "long"); for (let n = 0; n < 9; n++) o.put("labels", `L${n}`, "c1"); assert.equal(o.put("labels", "One more", "c1").why, "full");
});
test("a quick word is one for a message and comes off again", () => { const o = new OwnChats(); o.quick("a", "thanks"); o.quick("a", "yes"); assert.equal(o.words.get("a"), "yes"); o.quick("a", "yes"); assert.equal(o.words.size, 0); assert.equal(o.quick("a", "buy" as never).why, "choice"); });

test("a locked chat shows nothing, is left out of search, and closes by itself", () => {
  const o = new OwnChats(), T = at("2026-09-01T09:00"), n = (t: number): number => o.find(M, "blue shoes", "en", "UTC", t).length; assert.equal(o.shows("c1", T), "all"); o.lock("c1"); assert.deepEqual([o.shows("c1", T), n(T)], ["covered", 0]);
  assert.equal(o.open("c1", false, T).why, "check"); assert.equal(o.free("c1", T).why, "check"); assert.ok(o.open("c1", true, T).ok); assert.deepEqual([o.shows("c1", T + 4), n(T + 4)], ["all", 2]); assert.deepEqual([o.shows("c1", T + 5), n(T + 5)], ["covered", 0]);
  o.open("c1", true, T); o.leave(); assert.equal(o.may("c1", T), false); o.lock("c1", true); assert.equal(o.shows("c1", T), "nothing"); o.open("c1", true, T); assert.ok(o.free("c1", T).ok); assert.equal(o.shows("c1", T), "all"); o.quiet = true; assert.equal(o.shows("c1", T), "covered"); assert.equal(o.open("c9", true, T).why, "missing");
});

test("a mark goes on and off; an archived chat comes back with a new message unless it is muted", () => {
  const o = new OwnChats(); assert.equal(o.mark("a", "c1"), true); assert.equal(o.marks.get("a"), "c1"); assert.equal(o.mark("a", "c1"), false); assert.equal(o.marks.size, 0);
  o.archive("c1"); o.archive("c2"); o.came("c1"); o.came("c2", true); assert.deepEqual([o.isAway("c1"), o.isAway("c2")], [false, true]); assert.equal(o.archive("c2"), false);
});
test("deleting takes a chat away on this side only up to now; a locked one must be opened first", () => {
  const o = new OwnChats(), T = at("2026-06-01T00:00"), c1 = M.filter((m) => m.conv === "c1"); o.mark("a", "c1"); o.quick("a", "thanks"); o.put("labels", "Shoes", "c1"); o.lock("c1");
  assert.equal(o.remove("c1", T).why, "check"); o.open("c1", true, T); assert.ok(o.remove("c1", T).ok); assert.deepEqual(o.left("c1", c1).map((m) => m.id), ["b"], "only what came after"); assert.deepEqual([o.marks.size, o.words.size, o.labels.size, o.isLocked("c1"), o.isGone("c1")], [0, 0, 0, false, true]);
  assert.equal(o.left("c2", M.filter((m) => m.conv === "c2")).length, 2);
});
test("the help is rated only once a chat ended, from 1 to 5, and writing again opens it", () => {
  const o = new OwnChats(); assert.equal(o.rate("c1", 4).why, "ended"); o.end("c1"); assert.equal(o.rate("c1", 6).why, "choice"); assert.equal(o.rate("c1", 2.5).why, "choice"); assert.ok(o.rate("c1", 4).ok); assert.ok(o.rate("c1", 5).ok); assert.equal(o.rates.get("c1"), 5); o.came("c1"); assert.equal(o.isOver("c1"), false);
});
