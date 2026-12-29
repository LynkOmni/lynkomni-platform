import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwCall } from "../src/cwcall.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("shell"), ...words("office") };
const make = () => {
  let T = 29_600_000; const I = new LiveInbox(), v = new CwCall({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${n}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T, business: () => "Kivu Fresh Market", currency: () => "USD" });
  const c = I.open("chat", "Aline", "", "en", "Shoes", T).id!; I.fromCustomer(c, "Can you call me?", T); return { v, c, wait: (n: number): void => { T += n; }, tap: (x: string): string => { v.act(`of:cw:${x}`); return v.note?.text ?? ""; }, h: () => v.draw("cht_calls") };
};

test("a practice call says that it is one, is never recorded, and goes on after the line drops", () => {
  const { v, c, wait, tap, h } = make(); assert.ok(h().includes(EN["cw_cl_soon"]!) && h().includes("No call is ever recorded.")); tap(`callnow:${c}`); tap(`callnow:${c}`); assert.equal(v.calls.calls.size, 1); wait(4); assert.ok(h().includes("On the call: 4 min"));
  assert.ok(!/callrec|callyes|callvm|vmwrite|vmread/.test(h()), "no button records anything"); assert.equal(v.act("of:cw:callrec"), false); assert.equal(v.act(`of:cw:callvm:${c}`), false);
  tap("calldrop"); wait(10); assert.ok(h().includes("within 20 minutes")); tap("callon"); wait(2); assert.ok(h().includes("On the call: 6 min"), "4 before and 2 after; the 10 of silence do not count"); tap("callend"); assert.ok(h().includes("Voice call: 6 min"));
});

test("a line that stays down too long ends the call, and a call back is asked for", () => {
  const { v, c, wait, tap, h } = make(); tap(`callnow:${c}`); wait(3); tap("calldrop"); wait(31); assert.equal(tap("callon"), EN["cw_why_ended"]); assert.ok(h().includes("Voice call: 3 min"));
  v.input("of:cw:f:callback", "60"); tap(`callback:${c}`); assert.ok(h().includes("Call back in 60 minutes")); assert.equal(tap("callend"), EN["sd_why_state"]);
});

test("captions, a marked picture and an interpreter; the words are gone when the call ends", () => {
  const { c, tap, h } = make(); tap(`callvideo:${c}`); assert.ok(h().includes("The customer's marks: 5.")); tap("callspot"); tap("callmark"); assert.ok(h().includes("Your marks: 1."));
  tap("capon"); tap("capnext"); assert.ok(h().includes("Pouvez-vous venir</span>") && h().includes(EN["cw_sp_live"]!)); tap("capnext"); assert.ok(h().includes(EN["cw_sp_s1"]!) && h().includes("Pouvez-vous venir dimanche ? La pièce coûte 25."), "the original stays beside it");
  tap("helpask"); assert.ok(h().includes("can join for")); tap("helpyes"); assert.ok(h().includes(EN["cw_sp_here"]!)); tap("capnext"); tap("capnext"); assert.ok(h().includes(EN["cw_sp_unclear"]!)); assert.equal(tap("callend"), ""); assert.ok(!h().includes("Pouvez-vous") && !h().includes(EN["cw_sp_s1"]!));
});
