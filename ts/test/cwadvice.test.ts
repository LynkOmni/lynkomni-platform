import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwAdvice } from "../src/cwadvice.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("shell"), ...words("office") };
const make = () => {
  let T = 29_600_000; const I = new LiveInbox(), v = new CwAdvice({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${n}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T, business: () => "Kivu Fresh Market", currency: () => "USD" });
  const c = I.open("chat", "Aline", "", "en", "Shoes", T).id!; I.fromCustomer(c, "Can you call me?", T); return { v, c, wait: (n: number): void => { T += n; }, tap: (x: string): string => { v.act(`of:cw:${x}`); return v.note?.text ?? ""; }, h: () => v.draw("cht_advice") };
};

test("sell an hour: price, payment, a clock that stops with the line, and money back when you end early", () => {
  const { v, tap, h } = make(), put = (k: string, x: string): boolean => v.input(`of:cw:f:${k}`, x); put("avwhat", "Fix my fridge"); put("avprice", "30.00"); put("avlen", "4"); assert.notEqual(tap("avoffer"), EN["fw_ok_saved"]); put("avlen", "30"); assert.equal(tap("avoffer"), EN["fw_ok_saved"]);
  assert.ok(h().includes("Fix my fridge")); tap("avbuy:av-1"); assert.ok(h().includes(EN["acl_waiting"]!)); tap("avpaid:as-2"); const id = /avgo:([\w-]+)/.exec(h())?.[1] ?? /avpaid:([\w-]+)/.exec(h())![1]!; tap(`avpaid:${id}`); assert.ok(h().includes(EN["cw_av_ready"]!)); tap(`avgo:${id}`); assert.ok(h().includes("Time left: 30 minutes"));
  tap(`avlater:${id}`); assert.ok(h().includes("Time left: 20 minutes")); tap(`avdrop:${id}`); assert.ok(h().includes(EN["cw_av_stopped"]!)); tap(`avgo:${id}`); tap(`avend:${id}`); assert.ok(h().includes("To give back: $2000")); tap(`avback:${id}`); assert.ok(h().includes("Given back: $2000") && !h().includes("To give back"));
});
test("sell one answer: the question shows only once it is paid", () => {
  const { v, tap, h } = make(), put = (k: string, x: string): boolean => v.input(`of:cw:f:${k}`, x); put("avby", "question"); put("avwhat", "Ask me"); put("avprice", "9"); put("avlen", "24"); tap("avoffer"); tap("avbuy:av-1"); assert.ok(!h().includes(EN["cw_av_q"]!)); const id = /avpaid:([\w-]+)/.exec(h())![1]!; tap(`avpaid:${id}`); assert.ok(h().includes(EN["cw_av_q"]!));
  assert.equal(tap(`avanswer:${id}`), EN["sd_why_empty"]); put("avsay", "The hose is loose."); assert.equal(tap(`avanswer:${id}`), EN["cw_sc_sent"]); assert.ok(h().includes("The hose is loose.") && h().includes(EN["of_done"]!)); tap("avstop:av-1"); assert.ok(!h().includes("avbuy:"));
});
