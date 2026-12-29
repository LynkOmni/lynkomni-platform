/** LynkChat's page "Phone lines" (ts/src/cwlines.ts), pressed as a shop would press it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwLines } from "../src/cwlines.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("shell"), ...words("office") };
const make = () => {
  let T = 29_600_000; const I = new LiveInbox(), v = new CwLines({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `${n}`, today: "2026-12-29", lang: () => "en", inbox: () => I, now: () => T, business: () => "Kivu Fresh Market", currency: () => "USD" });
  return { I, v, wait: (n: number): void => { T += n; }, tap: (x: string): string => { v.act(`of:cw:${x}`); return v.note?.text ?? ""; }, h: () => v.draw("cht_lines"), chats: (): void => { for (const n of ["Aline", "Paul", "<b>Rose</b>"]) I.fromCustomer(I.open("chat", n, "", "en", "Shoes", T).id!, "Hello", T); } };
};

test("a call rings, is answered and noted, and the next one rings by itself", () => {
  const { v, wait, tap, h, chats } = make(); assert.ok(h().includes(EN["sd_none"]!), "without a chat there is nobody to call"); chats(); assert.ok(h().includes(EN["cw_cl_soon"]!), "it says that no real phone rings");
  tap("plin:main"); assert.ok(h().includes("Ringing: Ama")); tap("plin:main"); assert.ok(h().includes("Place in line: 1")); tap("planswer:pc-1"); assert.ok(h().includes("Talking to Ama") && h().includes(EN["cw_ln_talks"]!)); wait(2);
  assert.equal(tap("plaway:Ama"), EN["cw_ln_busy"]); tap("plend:pc-1"); assert.ok(h().includes(EN["cw_ln_notes"]!) && h().includes("Place in line: 1")); tap("plready:Ama"); assert.ok(h().includes("Ringing: Ama")); assert.ok(!h().includes("<b>Rose"));
});

test("an urgent line goes first, a call back keeps its place, and nobody rings into nothing", () => {
  const { v, tap, h, chats } = make(); chats(); tap("plin:main"); tap("planswer:pc-1"); tap("plin:main"); tap("plin:urgent"); assert.deepEqual(v.phones.waiting().map((c) => c.line), ["urgent", "main"]);
  tap("plback:pc-2"); assert.ok(h().includes(EN["cw_ln_keeps"]!)); assert.equal(tap("plshop"), ""); assert.equal(tap("plin:main"), `${EN["cw_ln_closed"]} ${EN["cw_ln_write"]}`); assert.ok(h().includes(EN["cw_ln_open"]!)); tap("plshop"); tap("plend:pc-1"); tap("plaway:Ama"); assert.equal(v.phones.call("pc-3")!.how, "write", "the last person steps away, so the caller is asked to write");
  assert.equal(v.phones.call("pc-2")!.state, "waiting", "the promised call back stays"); assert.equal(tap("plin:main"), "Nobody takes calls now. The caller is asked to write in the chat."); tap("plon:Ben"); assert.ok(h().includes("Ringing: Ben")); tap("planswer:pc-2"); assert.ok(h().includes(EN["cw_ln_none"]!)); tap("plnone:pc-2"); assert.equal(v.phones.call("pc-2")!.tries, 1);
});

test("a ring nobody takes goes on, and after two of them the person counts as away", () => {
  const { v, tap, h, chats } = make(); chats(); tap("plon:Ben"); tap("plin:main"); assert.equal(v.phones.call("pc-1")!.to, "Ama"); tap("pllater"); assert.equal(v.phones.call("pc-1")!.to, "Ben"); for (let i = 0; i < 4; i++) tap("pllater"); assert.equal(v.phones.call("pc-1")!.how, "write"); assert.ok(!h().includes(EN["cw_ln_ready"]!));
});

test("a new line needs a name and a number that makes sense", () => {
  const { v, tap, h } = make(); assert.equal(tap("pladd"), EN["sd_why_empty"]); v.input("of:cw:f:plname", "Repairs"); v.input("of:cw:f:plmost", "0"); assert.equal(tap("pladd"), EN["cw_ln_why_most"]); v.input("of:cw:f:plmost", "12"); v.input("of:cw:f:plfirst", "yes"); assert.equal(tap("pladd"), EN["fw_ok_saved"]); assert.ok(h().includes("Repairs")); assert.equal([...v.phones.lines.values()].at(-1)!.urgent, true);
});
