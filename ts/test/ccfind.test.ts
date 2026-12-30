/** Find a chat on the inbox page (ts/src/ccview.ts): the result opens the chat at the message. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CcView } from "../src/ccview.js";

const words = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf8")), EN: Record<string, string> = { ...words("chat"), ...words("office") };
test("a search shows each chat once with its words marked, and opens it at the message", () => {
  const v = new CcView({ t: (k, o) => { const s = EN[k]; if (s === undefined) return k; return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", today: "2027-01-12", lang: () => "en" });
  v.act("of:cc:sample"); const h0 = v.draw("cht_inbox"); assert.ok(h0.includes("ccFind") && !h0.includes("cc-found"));
  const m = v.X.messages.find((x) => x.fromCustomer && !x.text.includes("<"))!, word = m.text.split(" ").sort((a, b) => b.length - a.length)[0]!;
  v.input("of:cc:f:find", word); v.act("of:cc:find"); const h = v.draw("cht_inbox"); assert.ok(h.includes("cc-found") && h.includes("<mark>"), h.slice(0, 200));
  const act = /data-act="(of:cc:hit:[^"]+)"/.exec(h)![1]!; v.act(act); assert.equal(v.draw("cht_inbox").split("data-ch-here").length, 2); assert.ok(!v.draw("cht_inbox").includes("data-ch-here"), "only once, then the newest message again");
  v.input("of:cc:f:find", "<b>zz"); assert.ok(v.draw("cht_inbox").includes(EN["of_no_match"]!)); v.act("of:cc:findoff"); assert.ok(!v.draw("cht_inbox").includes(EN["of_no_match"]!));
});

test("a hurtful message is covered in the chat, the search and the pins until the reader opens it", () => {
  const v = new CcView({ t: (k, o) => { const s = EN[k]; if (s === undefined) return k; return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", today: "2027-01-12", lang: () => "en" });
  v.act("of:cc:sample"); const m = v.X.messages.find((x) => x.text.includes("idiot"))!, page = (): string => v.draw("cht_inbox"); v.act(`of:cc:open:${m.conv}`);
  assert.ok(!page().includes("you idiot") && page().includes(EN["cc_cv_show"]!)); v.input("of:cc:f:find", "answer me"); v.act("of:cc:find"); assert.ok(page().includes("cc-found") && !page().includes("idiot"));
  v.act(`of:cc:pin:${m.id}`); assert.ok(!page().includes("idiot")); v.act("of:cc:findoff"); v.act(`of:cc:show:${m.id}`); assert.ok(page().includes("you idiot")); v.act(`of:cc:hide:${m.id}`); assert.ok(!page().includes("idiot"));
  v.act("of:cc:cvoff"); assert.ok(page().includes("you idiot")); v.input("of:cc:who", "ben"); assert.ok(!page().includes("you idiot"), "one person's choice is only theirs");
  assert.ok(!page().includes("ccCover")); v.input("of:cc:who", "max"); assert.ok(page().includes("ccCover")); v.input("of:cc:f:cover", "ab"); v.act("of:cc:cvwords"); assert.ok(page().includes("3 to 40"));
  v.input("of:cc:f:cover", "wrong number"); v.act("of:cc:cvwords"); v.act(`of:cc:open:${v.X.messages.find((x) => x.text.includes("wrong number"))!.conv}`); assert.ok(page().includes(EN["cc_cv_show"]!));
  v.input("of:cc:who", "ana"); v.act(`of:cc:open:${m.conv}`); v.act("of:cc:tolead"); assert.equal(v.X.conv(m.conv)!.assignee, "max"); assert.ok(v.X.messages.includes(m), "nothing is deleted");
});

test("the customer is reminded, reminded a last time, paused, and only a lead ends it", () => {
  const v = new CcView({ t: (k, o) => { const s = EN[k]; if (s === undefined) return k; return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", today: "2027-01-12", lang: () => "en" });
  v.act("of:cc:sample"); const m = v.X.messages.find((x) => x.text.includes("idiot"))!, page = (p = "cht_inbox"): string => v.draw(p); v.act(`of:cc:open:${m.conv}`); v.act("of:cc:try:open");
  const n = (k: string): number => page().split(EN[k]!.split("{")[0]!).length - 1; assert.equal(n("ch_line_remind"), 2, "the team and the customer read the same line");
  const say = (text: string): void => { v.input("of:cc:f:try", text); v.act("of:cc:try:send"); };
  say("You idiot"); assert.ok(page().includes(EN["ch_rude_ask"]!)); assert.equal(v.X.of(m.conv).at(-1)!.text.includes("You idiot"), false, "asked before anything is sent"); v.act("of:cc:try:edit"); assert.ok(!page().includes(EN["ch_rude_ask"]!));
  v.act("of:cc:try:sendany"); assert.equal(n("ch_line_last_reminder"), 2); say("You idiot"); v.act("of:cc:try:sendany"); assert.ok(page().includes("This chat is paused until")); assert.ok(!page().includes("ccTry"), "no box while it is paused");
  assert.equal(v.X.fromCustomer(m.conv, "Hello", v.now).why, "paused"); assert.equal(v.X.fromCustomer(m.conv, "I want to end my life", v.now).ok, true, "a cry for help always comes through"); assert.ok(page().includes("I want to end my life"));
  v.act("of:cc:try:mistake"); assert.ok(!page("cht_board").includes(EN["cc_mn_list"]!), "only leads see the list"); v.input("of:cc:who", "max"); assert.ok(page("cht_board").includes(EN["cc_mn_says"]!));
  v.act("of:cc:mnopen"); assert.equal(v.X.fromCustomer(m.conv, "Hello", v.now).ok, true); v.act("of:cc:warn"); v.act("of:cc:mnend"); assert.equal(v.X.fromCustomer(m.conv, "Hello", v.now).why, "ended"); assert.ok(page().includes("The team ended this chat"));
  v.act("of:cc:mnopen"); v.input("of:cc:who", "ana"); v.act("of:cc:mnend"); assert.equal(v.X.fromCustomer(m.conv, "Hello again", v.now + 5).ok, true, "a team member cannot end it");
});

test("a reminder that was wrong is taken back with an apology, and by hand one more can be sent", () => {
  const v = new CcView({ t: (k, o) => { const s = EN[k]; if (s === undefined) return k; return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", today: "2027-01-12", lang: () => "en" });
  v.act("of:cc:sample"); const m = v.X.messages.find((x) => x.text.includes("idiot"))!; v.act(`of:cc:open:${m.conv}`); v.act("of:cc:try:open"); v.act(`of:cc:nothurt:${m.id}`); const h = v.draw("cht_inbox"); assert.ok(h.includes(EN["ch_line_reminder_mistake"]!) && h.includes("you idiot"), "open for everyone, and the customer reads the apology");
  v.X.fromCustomer(m.conv, "You are a pumpkin", v.now); v.act("of:cc:warn"); assert.equal(v.draw("cht_inbox").split("If hurtful messages go on").length - 1, 4, "two reminders, each on both sides"); v.act("of:cc:warn"); assert.equal(v.draw("cht_inbox").split("If hurtful messages go on").length - 1, 4, "never twice for one message");
});

test("where a customer is: only for who answers the chat or a lead, and gone when the time is over or the customer stops", () => {
  const v = new CcView({ t: (k, o) => { const s = EN[k]; if (s === undefined) return k; return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", today: "2027-01-12", lang: () => "en" });
  v.act("of:cc:sample"); const c = v.X.convs.find((x) => x.channel === "text" && x.assignee)!, page = (who: string): string => { v.input("of:cc:who", who); v.act(`of:cc:open:${c.id}`); return v.draw("cht_inbox"); }, at = (c.last + 60) as number;
  const other = c.assignee === "ana" ? "ben" : "ana"; v.shares(c.id, [1, 2], at); assert.ok(page(c.assignee!).includes("ccPlace")); assert.ok(page("max").includes("ccPlace"), "a lead"); assert.ok(!page(other).includes("ccPlace"), "nobody else");
  v.shares(c.id, [1, 2], 0); assert.ok(!page(c.assignee!).includes("ccPlace")); assert.ok(page(c.assignee!).includes(EN["cc_pl_over"]!)); v.shares(c.id, [1, 2], at); assert.ok(page(c.assignee!).includes("ccPlace")); v.act("of:cc:tick:60"); assert.ok(!page(c.assignee!).includes("ccPlace"), "the time is over");
});
