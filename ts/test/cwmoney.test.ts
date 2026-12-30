import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwMoney } from "../src/cwmoney.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("shell"), ...words("office") };
const make = () => {
  let T = 29_600_000; const I = new LiveInbox(), v = new CwMoney({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${n}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T, business: () => "Kivu Fresh Market", currency: () => "USD" });
  const c = I.open("chat", "Aline", "", "en", "Shoes", T).id!; I.fromCustomer(c, "Can you call me?", T); return { v, c, wait: (n: number): void => { T += n; }, tap: (x: string): string => { v.act(`of:cw:${x}`); return v.note?.text ?? ""; }, h: (p = "cht_bills") => v.draw(p) };
};

test("a bill adds up exactly, part by part, and a refund follows the partner's steps", () => {
  const { v, tap, h } = make(), put = (k: string, x: string): boolean => v.input(`of:cw:f:${k}`, x); put("bltotal", "0"); assert.equal(tap("blsplit"), EN["cw_why_number"]); put("bltotal", "10.00"); put("blpeople", "3"); tap("blsplit"); assert.ok(h().includes("$334") && h().includes("$333") && h().includes("Still to pay: $1000"));
  assert.ok(!h().includes("of:cw:blback"), "nothing paid, nothing to give back"); tap("blpaid:0"); assert.ok(h().includes("Still to pay: $666")); put("blback", "3.35"); assert.equal(tap("blback"), EN["cw_bl_most"]); put("blback", "3.34"); tap("blback"); assert.ok(h().includes(EN["cw_bl_asked"]!) && !h().includes(EN["cw_bl_returned"]!));
  tap("blnews"); assert.ok(h().includes(EN["cw_bl_sent"]!) && !h().includes(EN["cw_bl_returned"]!)); tap("blnews"); tap("blnews"); assert.ok(h().includes(EN["cw_bl_returned"]!) && !h().includes("of:cw:blnews")); tap("blpaid:1"); tap("blpaid:2"); assert.ok(h().includes(`<strong>${EN["of_state_paid"]}</strong>`));
});
test("LynkOmni first and free; a partner only without it, with its price before sending", () => {
  const { v, tap, h } = make(), has = (x: string): string => { v.input("of:cw:f:ouhas", x); return h("cht_outside"); }; assert.ok(has("app").includes(EN["hb_free"]!)); assert.ok(has("rich").includes("The partner's price: $4")); assert.ok(has("text").includes("The partner's price: $3")); assert.equal(tap("ousend"), EN["pa_ok_delivered"]); assert.ok(has("none").includes(EN["cw_ou_wait"]!) && !has("none").includes("ousend")); assert.equal(tap("ousend"), "");
});
