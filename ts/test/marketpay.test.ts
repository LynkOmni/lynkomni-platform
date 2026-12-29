import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mpBack, mpCompanyProblem } from "../src/marketpay.js";
import { mkAct, mkHtml, mkInput, mkReceive, mkStart } from "../src/marketview.js";
import type { MkLook, MkWorld } from "../src/marketview.js";
import type { MkListing } from "../src/market.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).paying;
test("a company on the bill and money going back agree with the cloud", () => { for (const c of V.company) assert.equal(mpCompanyProblem(c.name, c.number), c.out, `${c.name}|${c.number}`); for (const c of V.back) assert.deepEqual(mpBack(c.amount, c.left), c.out); });
const t = (k: string, v?: Record<string, string | number>): string => (v ? `${k}(${Object.values(v).join(",")})` : k), esc = (s: string): string => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
const look = { t, esc, num: (n: number) => String(n), money: (n: number, c: string) => `${n} ${c}`, icon: () => "", btn: { primary: "p", secondary: "s" }, lang: "en", searchHint: "", amountHint: "", listHint: "" } as unknown as MkLook;
const item = (id: string, price: number): MkListing => ({ id, shop: "s", name: `Item ${id}`, category: "pantry", price, currency: "KES", live: true, in_stock: true, listed: 1 });
const world = (): MkWorld => ({ listings: [item("a", 500)], shops: [{ id: "s", name: "Shop", handle: "shop", avatarHtml: "", own: null, metres: 100, show_offers: false, pays_up_to: 0 }], offers: [], currency: "KES", shareBps: 0, online: true,
  wallet: { s: { cards: [{ id: "g1", held: 200, ends: "AAAA" }], rewards: [{ id: "r", what: "Free <tea>" }], look: (c: string) => (c === "7F3A90BC12DE" ? { id: "g2", held: 900, ends: "12DE" } : null) } } } as unknown as MkWorld);
const start = (w: MkWorld) => { const s = mkStart(); mkAct(s, w, "add:a"); mkAct(s, w, "receive:s"); mkAct(s, w, "way:pickup"); return s; };
test("the shop's cards pay first, in the order chosen, and what is left is asked for", () => {
  const w = world(), s = start(w); mkAct(s, w, "p_card:g1"); assert.equal(mkReceive(s, w, "s").rest, 300); assert.match(mkHtml(s, w, look), /mko_p_left.*300 KES.*mk_to_pay/s);
  mkInput(s, "p_code", "1111", () => null, w); mkAct(s, w, "p_use"); assert.match(mkHtml(s, w, look), /mko_p_unknown/); mkInput(s, "p_code", "7f3a-90bc-12de", () => null, w); mkAct(s, w, "p_use"); const r = mkReceive(s, w, "s"); assert.deepEqual([r.cards, r.rest], [[{ id: "g1", amount: 200 }, { id: "g2", amount: 300 }], 0]);
  const h = mkHtml(s, w, look); assert.match(h, /mko_p_place/); assert.doesNotMatch(h, /mk:cash/); assert.doesNotMatch(h, /<tea>/); mkAct(s, w, "p_card:g1"); assert.equal(mkReceive(s, w, "s").cards.length, 1);
});
test("a bill for a company needs its name, and a regular order takes no card", () => {
  const w = world(), s = start(w); mkAct(s, w, "p_company"); assert.equal(mkAct(s, w, "pay"), null); assert.match(mkHtml(s, w, look), /mko_p_e_name/); mkInput(s, "p_name", "Corner Shop", () => null, w); assert.equal(mkAct(s, w, "pay"), "pay"); mkInput(s, "p_number", "12--", () => null, w); assert.equal(mkAct(s, w, "pay"), null);
  mkAct(s, w, "receive:s"); assert.deepEqual([s.pay.company, s.pay.name], [false, "Corner Shop"]);
});
