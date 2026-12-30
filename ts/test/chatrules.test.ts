// Rules in LynkChat (ts/src/chatrules.ts and the page of ts/src/cwrules.ts): tried first, switched on by a second person, each step once,
// nothing old is acted on, and an automatic answer never goes while a person has the chat.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ChatRules, CR_OWNER } from "../src/chatrules.js";
import type { CrIf, CrRule, CrThen } from "../src/chatrules.js";
import { CwRules } from "../src/cwrules.js";
import { IN_ASSISTANT, LiveInbox } from "../src/inboxlive.js";

const T0 = Date.UTC(2026, 11, 22, 10, 0) / 60_000, NO: CrIf = { words: "", label: "", channel: "", lang: "", priority: "", open: "" }, NIX: CrThen = { reply: "", group: "", priority: "", label: "", note: "" };
const rule = (o: Partial<Omit<CrRule, "if" | "then">> & { if?: Partial<CrIf>; then?: Partial<CrThen> }): CrRule => ({ name: "Refunds first", when: "chat_message", minutes: 5, ...o, if: { ...NO, ...o.if }, then: { ...NIX, ...o.then } });
function world() {
  const I = new LiveInbox(); let now = T0; I.addAgent({ id: "ana", name: "ana", groups: ["en"], langs: ["en"] }); I.addAgent({ id: "max", name: "max", role: "lead", groups: ["fr"], langs: ["fr", "en"] });
  const R = new ChatRules(() => I, () => now), chat = (text: string, who = "c1", lang = "en"): string => { const c = I.open("chat", who, "Kivu", lang, "", now).id!; I.fromCustomer(c, text, now); return c; };
  const on = (r: CrRule, by = "max", yes: string = CR_OWNER): string => { const id = R.add(by, r).id!; assert.ok(R.try(by, id).ok); assert.ok(R.ask(by, id).ok); assert.ok(R.yes(yes, id).ok); return id; };
  return { I, R, chat, on, go: (m: number) => { now += m; }, at: () => now };
}
test("a rule is tried first, and somebody else switches it on; agents and people who left may not", () => {
  const { R, chat, I } = world(); chat("I want a refund"); chat("Hello", "c2"); const r = rule({ if: { words: "REFUND" }, then: { priority: "high" } });
  assert.equal(R.add("ana", r).why, "role"); const id = R.add("max", r).id!; assert.equal(R.ask("max", id).why, "simulate"); const t = R.try("max", id); assert.deepEqual([t.runs, t.acts], [1, 1]); assert.equal(I.convs[0]!.priority, "normal");
  assert.ok(R.ask("max", id).ok); assert.equal(R.yes("max", id).why, "own"); assert.equal(R.yes("ana", id).why, "role"); assert.ok(R.yes(CR_OWNER, id).ok); R.look(); assert.equal(I.convs[0]!.priority, "normal");   // what was there before is left alone
});
test("each step is done once: answer, priority, label, note, group, in this order, and the customer still waits for a person", () => {
  const { R, I, chat, on } = world(); const s = I.addSaved("Refund", "We look at your refund.", { variants: { fr: "Nous regardons votre remboursement." } }).id!; R.look();
  on(rule({ if: { words: "refund" }, then: { priority: "high", label: "refunds", note: "Check the receipt first", reply: s, group: "fr" } })); const c = chat("A refund please", "c1", "fr"); assert.equal(R.look(), 1); assert.equal(R.look(), 0);
  const v = I.conv(c)!; assert.equal(v.priority, "high"); assert.deepEqual(v.tags, ["refunds"]); assert.equal(v.group, "fr"); const said = I.of(c).filter((m) => m.kind === "public" && !m.fromCustomer); assert.deepEqual(said.map((m) => [m.author, m.text]), [[IN_ASSISTANT, "Nous regardons votre remboursement."]]);
  assert.equal(I.unanswered(c).length, 1); assert.ok(I.of(c).some((m) => m.kind === "note" && m.text === "Check the receipt first")); I.fromCustomer(c, "refund again", T0 + 1); R.look(); assert.equal(I.of(c).filter((m) => m.author === IN_ASSISTANT).length, 1);   // the same answer once to each chat
  assert.ok(!JSON.stringify(R.F.runs).includes("refund please"));                                                                    // no run keeps the customer's words
});
test("an automatic answer never goes while a person has the chat", () => {
  const { R, I, chat, on } = world(); const s = I.addSaved("Hi", "We will be with you soon.").id!; R.look(); on(rule({ when: "chat_waiting", minutes: 5, then: { reply: s } })); const c = chat("Hello"); I.assign(c, "ana", T0); const b = chat("Hello", "c2");
  R.look(); assert.equal(I.of(b).filter((m) => m.author === IN_ASSISTANT).length, 0);
});
test("waiting counts the business's open minutes and fires once for each mark", () => {
  const { R, I, chat, on, go } = world(); R.look(); on(rule({ when: "chat_waiting", minutes: 15, then: { label: "waited" } })); const c = chat("Hello"); go(10); R.look(); assert.deepEqual(I.conv(c)!.tags, []); go(6); assert.equal(R.look(), 1); go(20); assert.equal(R.look(), 0); assert.deepEqual(I.conv(c)!.tags, ["waited"]);
});
test("everything filled in must be true; a solved chat takes a label; pause, resume and remove", () => {
  const { R, I, chat, on, at } = world(); R.look(); const a = on(rule({ name: "French", when: "chat_opened", if: { lang: "fr", channel: "chat", priority: "normal", open: "yes" }, then: { label: "french" } })), b = on(rule({ name: "Done", when: "chat_solved", if: { label: "french" }, then: { label: "done" } }));
  const e = chat("Hello", "c1"), f = chat("Bonjour", "c2", "fr"); R.look(); assert.deepEqual([I.conv(e)!.tags, I.conv(f)!.tags], [[], ["french"]]);
  I.setState(f, "solved", "max", at()); R.look(); assert.deepEqual(I.conv(f)!.tags, ["french", "done"]);
  assert.ok(R.pause("max", a).ok); const g = chat("Salut", "c3", "fr"); R.look(); assert.deepEqual(I.conv(g)!.tags, []); assert.ok(R.resume("max", a).ok); R.look(); assert.deepEqual(I.conv(g)!.tags, []); assert.ok(R.remove("max", b).ok); assert.deepEqual(R.list().map((x) => x.name), ["French"]);
});
test("what cannot be right is refused with its reason", () => {
  const { R, I } = world(); const own = I.addSaved("Mine", "Hello", { owner: "ana" }).id!, blank = I.addSaved("Name", "Hello {name}").id!, why = (r: CrRule): string => R.add("max", r).why!;
  assert.equal(why(rule({})), "nothing"); assert.equal(why(rule({ name: " ", then: { label: "x" } })), "name"); assert.equal(why(rule({ then: { reply: own } })), "reply"); assert.equal(why(rule({ then: { reply: blank } })), "blanks"); assert.equal(why(rule({ when: "chat_solved", then: { priority: "high" } })), "solved"); assert.equal(why(rule({ if: { words: "x".repeat(61) }, then: { label: "x" } })), "words"); assert.equal(why(rule({ when: "chat_waiting", minutes: 7, then: { label: "x" } })), "wait");
});
test("the page: write, try, ask, switch on, and see what the rule did", () => {
  const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN = { ...words("fields"), ...words("office") }, { I, chat } = world();
  const v = new CwRules({ t: (k: string, o?: Record<string, string | number>) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_m: string, n: string) => String(o?.[n] ?? "")), icon: () => "", money: String, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T0, business: () => "Kivu", currency: () => "USD" } as unknown as ConstructorParameters<typeof CwRules>[0]);
  const put = (k: string, x: string): void => { v.input(`of:cw:f:${k}`, x); }, tap = (a: string): boolean | null => { v.act(`of:cw:${a}`); return v.note ? v.note.ok : null; }, id = (a: string): string => new RegExp(`of:cw:${a}:([^"]+)`).exec(v.draw("cht_rules"))![1]!;
  assert.ok(v.draw("cht_rules").includes(EN["cw_ru_none"]!)); assert.equal(tap("ruadd"), false); assert.equal(v.note!.text, EN["fw_why_name"]); put("runame", "Refunds"); put("ruwords", "refund"); assert.equal(tap("ruadd"), false); put("ruset", "urgent"); assert.ok(tap("ruadd")); assert.ok(!v.draw("cht_rules").includes("ruask"));
  assert.ok(tap(`rutry:${id("rutry")}`)); assert.ok(tap(`ruask:${id("ruask")}`)); assert.equal(tap(`ruyes:${id("ruyes")}`), false); put("ruwho", CR_OWNER); assert.ok(tap(`ruyes:${id("ruyes")}`)); const c = chat("My refund?"); const d = v.draw("cht_rules"); assert.equal(I.conv(c)!.priority, "urgent"); assert.ok(d.includes("Has run 1 times") && d.includes("Chat 1") && !/cw_ru_|fw_step_/.test(d));
});
