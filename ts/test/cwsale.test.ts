import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwSale } from "../src/cwsale.js";
import type { CwCtx } from "../src/cwview.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("office") }, T0 = Date.UTC(2026, 11, 22, 9, 0) / 60_000;
const make = (sell?: CwCtx["sell"]) => {
  const I = new LiveInbox(), v = new CwSale({ ...(sell ? { sell } : {}), t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${(n / 100).toFixed(2)}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T0, business: () => "Kivu Fresh Market", currency: () => "USD" });
  return { I, v, put: (k: string, x: string): void => { v.input(`of:cw:f:${k}`, x); }, tap: (a: string): boolean | null => { v.act(`of:cw:${a}`); return v.note ? v.note.ok : null; } };
};
const yes = (h: string, i = 0): string => new RegExp(`of:cw:(saleyes:${i}:[^"]+)"`).exec(h)![1]!;

test("a chat becomes a quote and an order, and every gap in the form is told", () => {
  const { I, v, put, tap } = make(); assert.ok(!v.draw("cht_sale").includes("of:cw:sale\"")); const c = I.open("chat", "Aline", "", "en", "Shoes", T0).id!; I.fromCustomer(c, "Two pairs, size 42?", T0);
  let h = v.draw("cht_sale"); assert.ok(h.includes('value="Aline"'), "the name the chat knows is there"); assert.equal(tap("sale"), false); assert.equal(v.note!.text, EN["sd_why_empty"]);
  put("salewhat", "Shoes, size 42"); assert.equal(tap("sale"), false); assert.equal(v.note!.text, EN["ld_why_email"]); put("salemail", "aline@example.com"); assert.equal(tap("sale"), false); assert.equal(v.note!.text, EN["cw_why_money"]);
  put("saleprice", "45.50"); put("salecount", "0"); assert.equal(tap("sale"), false); assert.equal(v.note!.text, EN["cs_why_amount"]); put("salecount", "2"); assert.ok(tap("sale")); assert.equal(v.note!.text, EN["cw_sale_ready"]);
  h = v.draw("cht_sale"); assert.ok(h.includes("$91.00") && h.includes("2 × Shoes, size 42") && h.includes(EN["cw_st_open"]!));                             // 2 × 45.50
  assert.ok(tap(yes(h))); h = v.draw("cht_sale"); assert.ok(h.includes(EN["bu_r_ordered"]!) && !h.includes("saleyes")); assert.ok(v.draw("cht_deals").includes("2 × Shoes, size 42"), "the same card stands under Agreed in chat");
});

test("a no ends it, and a guest is never named by a number", () => {
  const { I, v, put, tap } = make(), g = I.open("chat", "gu-7", "", "en", "", T0).id!; I.fromCustomer(g, "Rice?", T0); assert.ok(!v.draw("cht_sale").includes('value="gu-7"'));
  put("salename", "Ben"); put("salewhat", "Rice"); put("salemail", "ben@example.com"); put("saleprice", "4"); put("salecount", "1"); assert.ok(tap("sale")); assert.ok(tap("saleno:0")); assert.ok(v.draw("cht_sale").includes(EN["so_rejected"]!)); assert.equal(tap("saleno:9"), false);
});

test("an item from the price list goes to the other services, and their own refusal is shown in their words", () => {
  let why = "so_why_customer"; const seen: string[] = [], road = { lead: () => ({ ok: true, id: "1" }), quote: () => (why ? { ok: false, why } : { ok: true, id: "Q-1001" }), see: () => ({ total: 12_000, print: "p1", state: "ready" as const }), yes: () => ({ ok: true }), refuse: () => ({ ok: true }), order: (_q: string, by: string) => { seen.push(by); return { ok: true, id: "SO-1001" }; } };
  const { I, v, put, tap } = make(() => ({ road, items: [{ sku: "R5", what: "Rice, five kilos", price: 6_000 }], country: "RW", by: "u-jean" })), c = I.open("chat", "Aline", "", "en", "", T0).id!; I.fromCustomer(c, "Rice?", T0); v.draw("cht_sale");
  put("saleitem", "R5"); assert.ok(!v.draw("cht_sale").includes("cw_saleprice"), "the price is LynkInv's"); put("salemail", "aline@example.com"); put("salecount", "2"); assert.equal(tap("sale"), false); assert.equal(v.note!.text, EN["so_why_customer"]);
  why = ""; assert.ok(tap("sale")); const h = v.draw("cht_sale"); assert.ok(h.includes("$120.00")); assert.ok(tap(yes(h))); assert.ok(v.draw("cht_sale").includes("SO-1001")); assert.deepEqual(seen, ["u-jean"]);
});
