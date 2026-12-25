import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PeopleView } from "../src/peopleview.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("shell"), ...words("chat"), ...words("emulators/account-site"), ...words("people") };
const NAMES: Record<string, string> = { "aline.m": "Aline", "mum.w": "Mum", "ben.k": "Ben", "sam.o": "Sam", "grace.k": "Grace" };
const make = async () => { let T = 29_600_000; const o = { on: true }; const v = new PeopleView({ t: (k, x) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(x?.[n] ?? "")); }, icon: () => "", chip: () => "", clock: () => "10:00", prefix: "pp:", me: () => "grace.k", online: () => o.on, now: () => T, again: () => undefined, name: (u) => NAMES[u] ?? u });
  assert.ok(v.html().includes("practice version")); await v.start(); const tap = async (a: string): Promise<string> => { v.act(`pp:${a}`); await v.settled(); return v.html(); }; return { v, tap, o, wait: (n: number): void => { T += n; } }; };

test("the list: a friend, a stranger who asks, an invitation; a yes opens, a no lets it go", async () => {
  const { v, tap } = await make(); let h = v.html(); assert.ok(h.includes("Ben wants to chat with you") && h.includes("Mum invites you to a group") && h.includes("Sunday lunch") && h.includes("Yes, gladly!")); h = await tap("no:ben.k"); assert.ok(!h.includes("Ben wants")); const g = [...v.me!.chats.values()].find((c) => c.kind === "group")!.id; h = await tap(`yes:${g}`); assert.ok(h.includes("Grace joined") && h.includes("People in this group") && h.includes("Mum")); v.input("chat", "I bring bread"); h = await tap("send"); assert.ok(h.includes("I bring bread")); assert.equal(v.draft, "");
});
test("writing: to a friend, to somebody new, to nobody; and what cannot be done is said with a way on", async () => {
  const { v, tap, wait } = await make(); await tap("open:aline.m"); v.input("chat", "See you at noon"); let h = await tap("send"); const l = v.me!.chats.get("aline.m")!.lines.at(-1)!; assert.equal(l.state, "confirmed"); assert.ok(h.includes(`pp:back:${l.id}`)); h = await tap(`back:${l.id}`); assert.ok(h.includes("Message taken back") && !h.includes("See you at noon")); wait(61); assert.ok(!v.html().includes("Take back"));
  h = await tap("safety"); assert.match(h, /(\d{5} ){11}\d{5}/); await tap("all"); v.input("pp:to", "@Sam.O"); v.input("pp:first", "Hello Sam"); h = await tap("write"); assert.ok(h.includes("<h2 dir=\"auto\">Sam</h2>")); assert.equal(v.me!.chats.get("sam.o")!.state, "open"); await tap("all"); v.input("pp:to", "nobody.x"); v.input("pp:first", "Hi"); assert.ok((await tap("write")).includes("Nobody has this username.")); v.input("pp:first", " "); assert.ok((await tap("write")).includes("Write something first."));
});
test("without internet a message waits and says so; back online it goes once", async () => {
  const { v, tap, o } = await make(); await tap("open:aline.m"); o.on = false; v.input("chat", "Later"); await tap("send"); assert.equal(v.me!.chats.get("aline.m")!.lines.at(-1)!.state, "queued"); o.on = true; await tap("open:aline.m"); assert.equal(v.me!.chats.get("aline.m")!.lines.at(-1)!.state, "confirmed"); assert.equal(v.me!.chats.get("aline.m")!.lines.filter((l) => l.text === "Later").length, 1);
});
test("a report sends only what was ticked, blocks, and tells nobody; a group is made, filled and left", async () => {
  const { v, tap } = await make(); await tap("open:aline.m"); let h = await tap("report"); assert.ok(h.includes("Nothing else is sent.")); const id = v.me!.chats.get("aline.m")!.lines[0]!.id; await tap(`pick:${id}`); v.input("pp:reason", "abuse"); h = await tap("send_report"); assert.ok(h.includes("Aline is not told") && h.includes("Unblock")); assert.deepEqual(v.post.reports[0]!.texts, [EN["pp_s_hello"]]); h = await tap("unblock:aline.m"); assert.ok(!h.includes("Unblock"));
  v.input("pp:group", "Trip"); h = await tap("group"); assert.ok(h.includes(">Trip</h2>")); h = await tap("invite"); assert.ok(h.includes("joined")); const c = v.me!.chats.get(v.open)!; assert.equal(c.members.length, 2); v.input("pp:days", "7"); await v.settled(); assert.equal(c.days, 7); h = await tap(`remove:${c.members[1]!.who}`); assert.ok(h.includes("was removed")); h = await tap("leave"); assert.equal(c.state, "left"); v.input("pp:group", " "); await tap("all"); assert.ok((await tap("group")).includes("Write something first."));
});
