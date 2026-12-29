/** Send later, put aside and tasks on the team inbox (ts/src/chatlater.ts) and on the inbox page (ts/src/ccview.ts). Sample people only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CcView } from "../src/ccview.js";
import { LaterDesk } from "../src/chatlater.js";
import { LiveInbox } from "../src/inboxlive.js";

const NOON = Date.UTC(2027, 0, 12, 12) / 60_000;
const make = () => { const I = new LiveInbox(); I.addAgent({ id: "ama", name: "Ama" }); I.addAgent({ id: "ben", name: "Ben" }); I.addAgent({ id: "eye", name: "Eye", role: "observer" }); const c = I.open("email", "c1", "hill", "en", "", NOON).id!; I.fromCustomer(c, "Is it ready?", NOON); return { I, c, D: new LaterDesk(I) }; };
test("an answer goes out once at its time, with a card number hidden", () => {
  const { I, c, D } = make(); assert.ok(D.plan(c, "ama", "Ready. Card 4111 1111 1111 1111", NOON + 60, NOON).ok); assert.ok(!D.items[0]!.text.includes("4111 1111")); assert.equal(D.plan(c, "ben", "Yes", NOON + 60, NOON).why, "one"); assert.equal(D.plan(c, "eye", "Yes", NOON + 60, NOON).why, "role");
  assert.equal(D.tick(NOON + 59), 0); assert.equal(D.tick(NOON + 60), 1); assert.equal(D.tick(NOON + 61), 0); assert.equal(I.customerView(c).length, 2); assert.equal(I.unanswered(c).length, 0);
});
test("it stops when the customer writes, a colleague answers, or the chat is given to someone else", () => {
  let x = make(); x.D.plan(x.c, "ama", "Soon", NOON + 60, NOON); x.I.fromCustomer(x.c, "Never mind", NOON + 1); x.D.tick(NOON + 1); assert.equal(x.D.items[0]!.why, "customer");
  x = make(); x.D.plan(x.c, "ama", "Soon", NOON + 60, NOON); x.I.write(x.c, "ben", "note", "I look into it", NOON + 1); x.D.tick(NOON + 1); assert.equal(x.D.items[0]!.state, "waiting", "a note is no answer"); x.I.write(x.c, "ben", "public", "Yes", NOON + 2, true); x.D.tick(NOON + 2); assert.equal(x.D.items[0]!.why, "answered");
  x = make(); x.D.plan(x.c, "ama", "Soon", NOON + 60, NOON); x.I.assign(x.c, "ben", NOON + 1); x.D.tick(NOON + 1); assert.equal(x.D.items[0]!.why, "other");
});
test("a chat put aside comes back when the customer writes, and before its promised answer is late", () => {
  const { I, c, D } = make(), due = I.reply(I.conv(c)!, NOON)!.due!; assert.ok(D.aside(c, "ama", NOON + 60 * 1440, NOON).ok); assert.equal(D.until(c, NOON), due - 15); assert.equal(D.until(c, due - 15), null);
  D.aside(c, "ama", NOON + 60, NOON); I.fromCustomer(c, "Hello?", NOON + 1); assert.equal(D.until(c, NOON + 1), null);
});
const EN: Record<string, string> = JSON.parse(readFileSync(new URL("../../../web/office/strings.en.json", import.meta.url), "utf8"));
test("on the page: later, aside, a task and a draft bill, each with a word of its own", () => {
  const bills: unknown[] = [], v = new CcView({ t: (k, o) => { const s = EN[k]; if (s === undefined) return k; return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", today: "2027-01-12", lang: () => "en", bill: (...a) => { bills.push(a); return { ok: true }; } });
  v.act("of:cc:sample"); const m = v.X.messages.find((x) => x.fromCustomer && !["solved", "closed"].includes(v.X.conv(x.conv)!.state) && !v.X.conv(x.conv)!.assignee)!, page = (p = "cht_inbox"): string => v.draw(p);
  const go = () => { v.act(`of:cc:open:${m.conv}`); }; go(); page(); v.act("of:cc:later"); assert.ok(page().includes(EN["sd_why_empty"]!));
  v.input("of:cc:f:text", "It is on its way"); v.input("of:cc:f:when", "other"); assert.ok(page().includes("ccWday")); v.input("of:cc:f:wday", "2026-13-40"); v.input("of:cc:f:wtime", "09:00"); v.act("of:cc:later"); assert.ok(page().includes(EN["cc_lt_past"]!)); v.input("of:cc:f:when", ""); v.act("of:cc:later"); assert.ok(v.later.waiting(m.conv)); assert.ok(page().includes("It is on its way"));
  v.act(`of:cc:use:${m.id}`); assert.ok(page().includes("ccTtext") && page().includes("ccBwhat")); v.input("of:cc:f:bsum", "45.00"); v.act("of:cc:makebill"); assert.equal(bills.length, 1); v.act(`of:cc:use:${m.id}`); v.act("of:cc:maketask"); assert.equal(v.later.open().length, 1);
  v.act("of:cc:aside"); assert.ok(page().includes(EN["cc_aside_rule"]!)); const h = page("cht_later"); for (const k of ["cc_later_title", "dr_tasks", "cc_aside", "cc_later_no"]) assert.ok(h.includes(EN[k]!), k); assert.ok(!/>cc_|>of_page/.test(h));
  v.act(`of:cc:task:${v.later.tasks[0]!.id}`); assert.equal(v.later.open().length, 0); v.act("of:cc:tick:1440"); page(); assert.equal(v.later.items[0]!.state, "sent");
});
