/** LynkChat's CHAT pages for selling and working (ts/src/cwshop.ts): real results from what people type and tap. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwShop } from "../src/cwshop.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("office") }, T0 = Date.UTC(2026, 11, 22, 10, 0) / 60_000;
const make = () => {
  const I = new LiveInbox(), v = new CwShop({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${(n / 100).toFixed(2)}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T0, business: () => "Kivu Fresh Market", currency: () => "USD" });
  const put = (k: string, x: string): void => { v.input(`of:cw:f:${k}`, x); }, tap = (a: string): boolean | null => { v.act(`of:cw:${a}`); return v.note ? v.note.ok : null; }; return { I, v, put, tap };
};

test("several shops answer one request; none sees another's offer or the person, until one is chosen", () => {
  const { v, put, tap } = make(); assert.equal(tap("askadd"), false); put("wish", "Rice"); put("wishn", "0"); assert.equal(tap("askadd"), false); put("wishn", "2"); tap("askadd"); put("wish", "Beans"); put("wishn", "3"); tap("askadd"); assert.ok(tap("asksend"));
  put("seat", "Lake Shop"); assert.ok(!v.draw("cht_ask").includes(`<strong>Aline`)); put("p0", "4.50"); put("p1", "2.00"); assert.ok(tap("askoffer"));
  put("seat", "Hill Store"); let d = v.draw("cht_ask"); assert.ok(!d.includes("$4.50") && d.includes(EN["cw_name_hidden"]!)); assert.equal(tap("askoffer"), false, "an offer needs a price"); put("p0", "4.00"); assert.ok(tap("askoffer"));
  put("seat", "person"); d = v.draw("cht_ask"); assert.ok(d.includes("$15.00") && d.includes("$8.00") && d.includes("Missing: 3 × Beans")); assert.ok(tap("askchoose:1"));
  put("seat", "Lake Shop"); assert.ok(v.draw("cht_ask").includes("You were chosen. The customer is Aline.")); put("seat", "Hill Store"); d = v.draw("cht_ask"); assert.ok(d.includes(EN["cw_not_chosen"]!) && !d.includes("You were chosen")); put("p0", "1.00"); assert.equal(tap("askoffer"), false);
});

test("two hands fill one basket, stock moves once, and an order is repeated at today's price", () => {
  const { v, put, tap } = make(); put("good", "Rice"); put("goodp", "4.50"); put("goodn", "3"); assert.ok(tap("item")); tap("more:0:customer"); tap("more:0:seller"); tap("more:0:seller"); tap("more:0:customer"); assert.equal(tap("basket"), false); assert.equal(v.note!.text, EN["cw_why_short"]); assert.equal(v.goods.get("Rice")!.stock, 3);
  tap("less:0"); assert.ok(v.draw("cht_basket").includes("Total: $13.50")); assert.ok(tap("basket")); assert.equal(v.goods.get("Rice")!.stock, 0); assert.ok(tap("care:0:return")); assert.equal(tap("care:0:return"), false); assert.ok(tap("care:0:repair")); assert.equal(v.cards.care[0]!.receipt.startsWith("receipt:"), true);
  put("good", "Rice"); put("goodp", "5.00"); put("goodn", "9"); tap("item"); assert.ok(tap("again:0")); assert.ok(v.draw("cht_basket").includes("Total: $15.00")); assert.equal(v.orders[0]!.total, 1_350, "the first order keeps its price"); assert.ok(tap("nudge:0")); assert.equal(v.cards.due(T0).length, 0); assert.equal(v.cards.due(T0 + 1440).length, 1);
});

test("an answer written without internet goes once, or is held when a colleague was first", () => {
  const { I, v, put, tap } = make(); const c = I.open("chat", "Ama", "", "en", "Hours", T0 - 9).id!; I.fromCustomer(c, "Open today?", T0 - 9); assert.equal(tap(`offwrite:${c}`), false); put("otext", "Yes, until six."); assert.ok(tap(`offwrite:${c}`)); assert.equal(I.customerView(c).length, 1);
  tap("offback"); assert.equal(v.note!.text, "Sent: 1. Held: 0."); assert.equal(I.customerView(c).length, 2); tap("offback"); assert.equal(I.customerView(c).length, 2);
  I.fromCustomer(c, "And Sunday?", T0); put("otext", "Closed."); tap(`offwrite:${c}`); assert.ok(tap(`offother:${c}`)); tap("offback"); assert.equal(v.note!.text, "Sent: 0. Held: 1."); assert.ok(v.draw("cht_offline").includes(EN["cw_held_title"]!)); assert.ok(!I.customerView(c).some((m) => m.text === "Closed."));
});

test("a customer reaches their own branch, or an open one that speaks their language", () => {
  const { v, put, tap } = make(); put("bname", "Lake"); put("blang", "en"); for (const bad of ["", "8:75", "25", "noon"]) { put("bopen", bad); put("bclose", "18:00"); assert.equal(tap("branch"), false, bad); assert.equal(v.note!.text, EN["cw_why_hours"], bad); } put("bopen", "18:00"); put("bclose", "8"); assert.equal(tap("branch"), false); assert.equal(v.note!.text, EN["cw_why_hours"]); put("bopen", "00:00"); put("bclose", "23:59"); assert.ok(tap("branch")); put("bname", "Hill"); put("blang", "fr, en"); assert.ok(tap("branch"));
  put("clang", "fr"); tap("comes"); assert.equal(v.note!.text, "Goes to: Hill"); tap("comes:0"); assert.equal(v.note!.text, "Goes to: Lake"); assert.deepEqual(v.branches.totals().branch, { Hill: 1, Lake: 1 });
});
