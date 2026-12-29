import assert from "node:assert/strict";
import { test } from "node:test";
import { AbroadDesk } from "../src/marketabroaddesk.js";
import { ItemsDesk, type MidItem, type MidLook } from "../src/marketitemsdesk.js";

const L: MidLook = { t: (k, v) => (v ? `${k}(${Object.values(v).join()})` : k), esc: (s) => s, num: String, lang: "en", money: (n) => String(n), parse: (x) => (/^\d+(\.\d{1,2})?$/.test(x) ? Math.round(Number(x) * 100) : null), decimals: 2, online: true };
const it = (id: string, name: string, price: number, more: Partial<MidItem> = {}): MidItem => ({ id, name, text: "", category: "pantry", price, live: true, on_hand_milli: 5000, unit: null, ways: null, code: null, ...more });
const desk = (): ItemsDesk => new ItemsDesk({ currency: "KES", items: [it("a", "Tea", 1000), it("b", "Rice", 500, { live: false })], stock: [{ code: "4006381333931", name: "Soda", price: 250 }] });
test("one item: every problem at once, filled from the shop's own stock by barcode", () => {
  const D = desk(); D.act("open:new", L); assert.equal(D.act("save", L), null); assert.match(D.html(L), /mkd_i_e_name[^]*mkd_i_e_kind[^]*mkd_o_e_price/);
  assert.equal(D.input("code", "4006381333931"), true); assert.match(D.html(L), /mkd_i_found\(Soda\)/); D.act("fill", L); D.input("category", "pantry"); D.input("stock", "1.5"); assert.equal(D.act("save", L), null); assert.match(D.html(L), /mkd_o_e_stock/); D.input("stock", "4"); D.input("amount", "0.5"); D.input("per", "l"); D.act("way:delivery", L);
  assert.deepEqual(D.act("save", L), { what: "items", one: true, rows: [{ name: "Soda", text: "", category: "pantry", price: 250, on_hand_milli: 4000, unit: { qty_milli: 500, per: "l" }, ways: ["pickup"], code: "4006381333931" }] });
  D.act("way:pickup", L); assert.equal(D.act("save", L), null); assert.match(D.html(L), /mkd_i_e_ways/); assert.equal(D.act("save", { ...L, online: false }), null);
});
test("many: a file with or without its line of names; good rows go, the others stay with their reason", () => {
  const D = desk(); D.file("Name,Kind,Price,Stock,Code\nOil,pantry,7,3,\n,pantry,2,,\noil,pantry,7,,\nSalt,pantry,1,,", "items.csv", L); const a = D.act("rows", L); assert.equal(a?.what, "items"); assert.deepEqual((a as { rows: { name: string }[] }).rows.map((x) => x.name), ["Oil", "Salt"]);
  D.kept(L, false, [1]); assert.match(D.html(L), /mkd_i_kept\(1\) mkd_i_left\(3\)/); assert.match(D.html(L), /mkd_i_e_double/); assert.match(D.html(L), /mkd_i_e_here/);
  const E = desk(); E.file("Oil;pantry;7;3;", "items.csv", L); assert.equal((E.act("rows", L) as { rows: unknown[] }).rows.length, 1);
});
test("changes to many are shown first, and only then made", () => {
  const D = desk(); D.act("all", L); D.act("change", L); D.input("by", "10"); assert.equal(D.act("do", L), null); D.act("show", L); assert.match(D.html(L), /1100/); assert.deepEqual(D.act("do", L), { what: "items_change", ids: ["a", "b"], change: { what: "percent", by: 10 } });
  D.input("by", "91"); D.act("show", L); assert.match(D.html(L), /mkd_i_e_by/); assert.equal(D.act("do", L), null); D.act("what:off", L); D.act("show", L); assert.match(D.html(L), /mkd_i_same\(1\)/); D.changed(L, 1); assert.match(D.html(L), /ms:i:undo/); assert.deepEqual(D.act("undo", L), { what: "items_undo" });
});
test("an item's own page: drafted words, problems beside their box, and two versions the shop decides about", () => {
  const D = desk(); D.act("open:a", L); D.act("page", L); assert.match(D.html(L), /mkp_asked/); D.act("p:draft", L); assert.match(D.html(L), /mkp_draft_need/); D.input("p:d:contents", "Black tea"); D.act("p:draft", L);
  assert.deepEqual(D.act("p:words", L), { what: "page_words", id: "a", text: "Tea\nmkp_contents: Black tea" }); D.act("p:add", L); assert.equal(D.act("p:save", L), null); assert.match(D.html(L), /mkp_e_empty/); D.input("p:h:0", "Brew it"); D.input("p:t:0", "Three minutes");
  assert.deepEqual(D.act("p:save", L), { what: "page", id: "a", details: { contents: "Black tea" }, parts: [{ head: "Brew it", text: "Three minutes", picture: null }] }); assert.equal(D.act("p:save", { ...L, online: false }), null);
  assert.equal(D.act("p:try", L), null); D.input("p:name", "Black tea"); assert.deepEqual(D.act("p:try", L), { what: "page_try", id: "a", v: { what: "name", name: "Black tea" } });
  D.d.items[0]!.page!.test = { v: { what: "name", name: "Black tea" }, a: { seen: 400, orders: 20 }, b: { seen: 400, orders: 44 } }; assert.match(D.html(L), /mkp_two_better/); assert.deepEqual(D.act("p:keep:b", L), { what: "page_keep", id: "a", use: "b" });
});
test("what is left of one sale is said beside the price", () => { const D = desk(); D.act("open:new", L); D.input("price", "10"); assert.match(D.left({ ...L, shareBps: 800 }), /920/); assert.equal(D.left(L), ""); });
test("other countries: a wrong row is said on its row, and an item is offered abroad only when its line is complete", () => {
  const A = new AbroadDesk({ home: "KE", currency: "KES", ready: true, rows: [{ to: "FR", fee: 1500, more: 500, days: [6, 12] }], items: [{ id: "s", name: "Shirt", category: "fashion" }], facts: {} }), o = { ...L, countries: [{ code: "KE", name: "Kenya" }, { code: "FR", name: "France" }] };
  assert.deepEqual(A.act("rows", o), { what: "abroad", rows: [{ to: "FR", fee: 1500, more: 500, days: [6, 12] }] }); A.html(o); A.input("mab:0:until", "3"); assert.equal(A.act("rows", o), null); assert.match(A.html(o), /mkd_a_e_days/);
  assert.deepEqual(A.act("facts", o), { what: "abroad_facts", facts: {} }); A.input("maf:0:what", "Cotton shirt"); assert.equal(A.act("facts", o), null); assert.match(A.html(o), /mkd_a_e_grams/);
  A.input("maf:0:grams", "250"); assert.deepEqual(A.act("facts", o), { what: "abroad_facts", facts: { s: { what: "Cotton shirt", origin: "KE", grams: 250, code: "" } } }); assert.equal(A.act("facts", { ...o, online: false }), null);
});
