import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OwnChatView } from "../src/ownchatview.js";
import { CHAT_SIGNS } from "../src/chatfiles.js";
import type { OcMsg } from "../src/ownchatview.js";
import type { ChatMsg } from "../src/chatview.js";

let no = "", door: ((x: string, f: string, to: string) => string | null | undefined) | null = null;
const T0 = Date.parse("2026-12-29T10:00:00Z"), said: string[] = [], checks: string[] = [];
const view = (): OwnChatView => new OwnChatView({ t: (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k), icon: () => "", esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), lang: () => "en", clock: () => "today", chats: () => ["a", "b"].map((id) => ({ id, name: id })), name: (c) => c, said: () => ({ lang: "fr", text: "" }), chip: (s) => s,code: () => "abc", link: (c) => `https://x/#join=${c}`, money: (n) => String(n), bytes: (n) => `${n} B`, now: () => T0, draw: () => undefined, online: () => true, emit: (x) => said.push(x), words: (m) => m.text, by: (m) => (m.out ? "you" : "shop"), check: (c) => checks.push(c), save: () => undefined, dir: () => "ltr", here: async () => no, reads: (x, f, to) => (door ? door(x, f, to) : undefined) });
const msg = (id: string, conv: string, text: string, out = false): OcMsg => ({ id, conv, author: out ? "customer" : "business", out, text, at: T0 - 3600_000, state: "accepted" });
const file = (name: string, bytes: number[]): { name: string; size: number; type: string; arrayBuffer: () => Promise<ArrayBuffer> } => ({ name, size: bytes.length, type: "", arrayBuffer: async () => new Uint8Array(bytes).buffer });
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1];

test("the list: all, unread, marked, archived, and nothing of a locked chat", () => {
  const v = view(), rows = [{ id: "a", unread: 1, at: 1 }, { id: "b", unread: 0, at: 2 }, { id: "c", unread: 0, at: null }], ids = (): string[] => v.shown(rows).map((r) => r.id);
  v.act("away:x", "b"); v.act("mark:m1", "a"); assert.deepEqual(ids(), ["a", "c"]); v.act("list:archived", ""); assert.deepEqual(ids(), ["b"]); v.act("list:marked", ""); assert.deepEqual(ids(), ["a"]); v.act("list:unread", ""); assert.deepEqual(ids(), ["a"]);
  v.act("list:all", ""); assert.deepEqual(v.act("lock:a", "a"), { back: true }); assert.equal(v.last("a", "secret"), "oc_locked"); assert.equal(v.may("a"), false); v.act("open:a", ""); assert.deepEqual(checks, ["a"]); assert.equal(v.may("a"), false, "asking alone opens nothing"); v.opened("a"); assert.equal(v.last("a", "secret"), "secret");
});
test("search goes through every chat and opens it at the message; a removed message is never found", () => {
  const v = view(), all = [msg("m1", "a", "Two blue shoes"), msg("m2", "b", "Blue bread", true), { ...msg("m3", "b", "blue"), removed: true }]; v.q = "blue";
  const h = v.topHtml(all); assert.ok(h.includes("oc:go:a:m1") && h.includes("oc:go:b:m2") && !h.includes("m3")); assert.deepEqual(v.act("go:a:m1", "").go, { conv: "a", msg: "m1" }); assert.equal(v.here, "m1"); v.q = "dragon"; assert.ok(v.topHtml(all).includes("rp_nothing"));
});
test("one message: answer it, mark it, a quick word only for the other side's, and nothing for a removed one", () => {
  const v = view(), theirs = msg("m1", "a", "Hi"), mine = msg("m2", "a", "Hello", true); assert.ok(v.moreFor(theirs).includes("oc:word:m1:thanks")); assert.ok(!v.moreFor(mine).includes("oc:word")); assert.equal(v.moreFor({ ...mine, removed: true }), "");
  v.act("word:m1:thanks", "a"); assert.ok(v.noteOf(theirs).includes("oc_q_thanks")); v.act("reply:m1", "a"); assert.ok(v.beforeHtml("a", [theirs]).includes("Hi")); assert.equal(v.takeOut().replyTo, "m1"); assert.equal(v.answerTo, "");
});
test("a file is judged by its bytes; a photo goes only as drawn again", async () => {
  const v = view(); let drawn = 0; const redraw = async (): Promise<{ src: string; ratio: string }> => { drawn += 1; return { src: "data:image/webp;base64,AA", ratio: "3 / 2" }; };
  await v.take(file("run.jpg", [0x4d, 0x5a, 0x90, 0, 0]), redraw); assert.equal(v.file, null); assert.ok(v.beforeHtml("a", []).includes("oc_refused")); await v.take(file("empty.txt", []), redraw); assert.equal(v.file, null);
  await v.take({ ...file("big.zip", [1]), size: 9e9 }, redraw); assert.ok(v.beforeHtml("a", []).includes("oc_big(")); assert.equal(v.file, null);
  await v.take(file("loaf.jpg", JPEG), redraw); assert.equal(drawn, 1); assert.equal(v.file!.kind, "photo"); assert.match(v.file!.print, /^[0-9a-f]{64}$/); const got = v.takeOut().file!; assert.equal(v.files.get(got.id), got); assert.ok(v.fileHtml(got).includes("data:image/webp"));
  await v.take(file("list.txt", [65, 66]), redraw); assert.equal(v.file!.kind, "file"); v.leave(); assert.equal(v.file, null, "a file never lands in another chat");
  await v.take(file("broken.jpg", JPEG), async () => { throw new Error("no picture"); }); assert.equal(v.file, null);
});
test("ending, rating, deleting and a copy", () => {
  const v = view(); v.act("end:a", "a"); assert.deepEqual(said, ["ConversationClosed"]); assert.ok(v.beforeHtml("a", []).includes("oc_rate_5")); v.act("rate:a:4", "a"); assert.ok(v.beforeHtml("a", []).includes("oc_rated"));
  v.act("delete", "a"); assert.ok(v.chatHtml("a", "Shop", false).includes("oc_delete_ask(Shop)")); assert.deepEqual(v.act("gone:a", "a"), { back: true }); assert.ok(v.own.isGone("a"));
  const rows = v.doc("b", "Shop", [msg("1", "b", "Hi"), { ...msg("2", "b", "", true), removed: true }, { ...msg("3", "b", ""), line: { kind: "joined" } } as ChatMsg]).sections[0]!.table!.rows; assert.deepEqual(rows, [["today", "shop", "Hi"], ["today", "you", "ch_removed"]]); assert.equal(v.act("save:b:pdf", "b").save, "pdf"); assert.equal(v.act("save:b:exe", "b").save, undefined);
});
test("every small picture has its name on the page", () => { const w = JSON.parse(readFileSync("../web/emulators/account-site/strings.en.json", "utf8")) as Record<string, unknown>, s = (w["texts"] ?? w) as Record<string, unknown>; for (const [id] of CHAT_SIGNS) assert.ok(s[`oc_e_${id}`], id); });
test("a message in another language is read in one's own; a changed number is never shown", () => {
  const v = view(); door = () => "We open at 8."; const r = v.read("m", "Nous ouvrons à 8 h.", "fr"); assert.equal(r.text, "We open at 8."); assert.ok(r.note.includes("oc:orig:m")); v.act("orig:m", "a"); assert.equal(v.read("m", "Nous ouvrons à 8 h.", "fr").text, "Nous ouvrons à 8 h.");
  door = () => "We open at 9."; const bad = v.read("n", "Nous ouvrons à 8 h.", "fr"); assert.equal(bad.text, "Nous ouvrons à 8 h."); assert.ok(bad.note.includes("could_not_translate")); assert.deepEqual(v.read("k", "Hello", undefined), { text: "Hello", note: "" }); assert.equal(v.read("k", "Hello", "en").note, ""); door = null;
});
test("a bill offers Pay until the provider says it is paid", () => { const v = view(); assert.ok(v.billHtml("b", { amount: "18.50", what: "Bread", paid: false }).includes("oc:pay:b")); const p = v.billHtml("b", { amount: "18.50", what: "Bread", paid: true }); assert.ok(p.includes("oc_paid") && !p.includes("oc:pay")); });
test("sharing a place needs the person's yes, has an end, and stops at once", async () => {
  const v = view(); no = "blocked"; assert.equal(await v.share("a", "Shop", 15), ""); assert.equal(v.places.size, 0); no = ""; assert.equal(await v.share("a", "Shop", 17), "", "only the set times");
  v.act("why:meeting", "a"); const id = await v.share("a", "Shop", 15); assert.ok(v.isShared(id)); assert.ok(v.placeHtml(id).includes("oc_here_who(Shop)")); const two = await v.share("a", "Shop", 60); assert.deepEqual([v.isShared(id), v.isShared(two)], [false, true], "one at a time"); v.act(`unshare:${two}`, "a"); assert.equal(v.isShared(two), false);
  const three = await v.share("a", "Shop", 60); v.act("end:a", "a"); assert.equal(v.isShared(three), false); assert.ok(v.placeHtml(three).includes("oc_here_over"));
});
