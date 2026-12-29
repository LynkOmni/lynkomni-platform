/** The basket every selling device shares (ts/src/tillcart.ts) on the till's own rules: worked by hand. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { asciiDigits } from "../src/codefield.js";
import { StaffLock } from "../src/devicekit.js";
import { salePayload } from "../src/pos.js";
import { TillCart, tcNext, tcShop } from "../src/tillcart.js";
import { LiveTill } from "../src/tilllive.js";
import { TillPart } from "../src/tillpart.js";
const W: Record<string, string> = Object.assign({}, ...["pos", "shell", "fields"].map((d) => JSON.parse(readFileSync(new URL(`../../../web/${d}/strings.en.json`, import.meta.url), "utf8"))));
const t = (k: string, v: Record<string, string | number> = {}): string => (W[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m));
const I = [{ id: "bread", name: "Bread", price: 1000, category: "food" }, { id: "oil", name: "Oil", price: 3200, category: "food" }, { id: "wine", name: "Wine", price: 8000, category: "drinks", age: 18 }];
const kit = (): { C: TillCart; P: TillPart; T: LiveTill; back: unknown[]; who: { id: string }; clock: { at: number } } => {
  const S = new StaffLock([{ person: "c1", name: "Aline", role: "cashier", pin: "1234", duress: "8642" }, { person: "m1", name: "Eric", role: "manager", pin: "2580" }]), who = { id: "c1" }, clock = { at: 1_800_000_000 }, back: unknown[] = [];
  const T = new LiveTill(tcShop({ items: I, people: S.staff, currency: "XAF", offers: [{ id: "Three", kind: "n_for", from: 0, to: 9e9, skus: ["bread"], n: 3, price: 2400 }, { id: "SAVE10", kind: "percent", from: 0, to: 9e9, bp: 1000, code: "SAVE10" }] }), "CT", () => clock.at), C = new TillCart(T, () => I, () => who.id);
  return { C, T, back, who, clock, P: new TillPart(C, { t, icon: () => "", money: (n) => `${n}`, name: (x) => x, staff: S, who: () => who.id, now: () => clock.at, clock: () => "10:00", decimals: () => 0, digits: asciiDigits, gaveBack: (...x) => { back.push(x); } }) };
};
const pin = (P: TillPart, d: string): void => { for (const c of d) P.act(`pin:${c}`); };

test("the devices' own basket carries the offers into the sale: three breads 2400, a fourth at its price", () => {
  const { C } = kit(); C.add(I[0]!, 4000); C.add(I[1]!); const p = salePayload(C, "s", "CT-1", "XAF");            // 2400 + 1000 + 3200
  assert.equal(C.total(), 6600); assert.equal(p.total, 6600); assert.equal(p.discount_total, 600); assert.deepEqual(p.lines.map((l) => l.line_total), [3400, 3200]); assert.deepEqual(C.offers(), [["Three", 600]]); assert.equal(C.count(), 5);
  C.setQty("bread", 2000); assert.equal(C.total(), 5200); C.setQty("bread", 0); assert.equal(C.lines().length, 1); C.clear(); assert.equal(C.lines().length, 0); assert.equal(C.total(), 0);
});
test("a buyer's age is asked before anything is paid, a refusal takes the goods out, and a stopped item blocks an open basket", () => {
  const { C, P, T } = kit(); C.add(I[2]!); C.add(I[0]!); assert.ok(P.blocked()); assert.equal(P.ready(), false); assert.ok(P.html().includes("18 or older")); assert.equal(C.took({ payment_id: "p", method: "cash", amount: 9000 }), false); assert.equal(P.refused(), W["tp_why_age"]);
  P.act("tp:age:refused"); assert.deepEqual(C.lines().map((l) => l.product.id), ["bread"]); assert.equal(P.blocked(), false); assert.equal(P.goesOn(), false); assert.equal(P.view, ""); T.stop("bread", "m1", "x"); assert.ok(P.blocked()); assert.equal(P.ready(), false); assert.ok(P.html().includes(W["tp_why_stopped"]!)); P.act("tp:out:bread"); assert.equal(P.blocked(), false); C.add(I[0]!); assert.equal(P.refused(), W["tp_why_stopped"]);
});
test("a held basket is fetched once and the one being sold is kept too", () => {
  const { C, P, T } = kit(); C.add(I[0]!); P.act("tp:hold"); assert.equal(C.lines().length, 0); C.add(I[1]!); P.act("tp:open:held"); const h = T.held()[0]!; assert.ok(P.html().includes("bread")); P.act(`tp:fetch:${h.id}`); assert.equal(C.lines()[0]!.product.id, "bread"); assert.equal(T.held().length, 1); assert.equal(P.view, "");
});
test("a discount above the cashier's limit asks another person's own PIN; the cashier's PIN, or a wrong one, never opens it", () => {
  const { C, P } = kit(); C.add(I[1]!); P.act("tp:open:cut"); P.act("tp:why:damaged"); P.act("tp:give"); assert.equal(C.total(), 2880);                    // 10% is the cashier's own: 3200 less 320
  P.act("tp:open:cut"); P.act("tp:why:damaged"); P.act("tp:bp:3000"); P.act("tp:give"); assert.equal(P.view, "yes"); assert.equal(C.total(), 2880); const h = P.html(); assert.ok(h.includes("Eric") && !h.includes("Aline"));
  P.act("staff:pick:m1"); pin(P, "0000"); assert.equal(P.view, "yes"); pin(P, "2580"); assert.equal(P.view, ""); assert.equal(C.total(), 2240); assert.ok(!/MISSING:/.test(P.basketHtml()));
});
test("a code, and one sale paid in two ways: cash counts at once, the card on the provider's word, and a refusal leaves the rest to pay", () => {
  const { C, P, T } = kit(); C.add(I[1]!); P.act("tp:open:code"); P.input("code", "save 10"); P.act("tp:usecode"); assert.equal(C.total(), 2880); P.input("part", "٨٨٠"); assert.equal(P.takes(), 880); assert.ok(C.took({ payment_id: "a", method: "cash", amount: 880 }, 1000)); P.took(); assert.equal(C.due(), 2000); assert.ok(P.payHtml().includes("2000"));
  P.input("part", "2001"); assert.equal(P.takes(), 0); P.input("part", ""); assert.ok(C.took({ payment_id: "b", method: "card", amount: P.takes() })); assert.equal(C.due(), 0); assert.equal(C.sale()!.state, "paying"); C.answered("b", false); assert.equal(C.due(), 2000); assert.ok(C.took({ payment_id: "c", method: "mobile_money", amount: 2000 })); C.answered("c", true); assert.equal(C.sale()!.state, "done"); assert.equal(T.sales.filter((s) => s.state === "done").length, 1);
});
test("goods come back at what they really cost, with a second person on the seller's own sale, and never twice", () => {
  const { C, P, back } = kit(); C.add(I[0]!, 3000); assert.ok(C.took({ payment_id: "a", method: "cash", amount: 2400 }, 2400)); const id = C.id, line = C.sale()!.lines[0]!.id; C.clear(); P.act("tp:open:back"); P.act(`tp:sale:${id}`); P.act("tp:why:damaged");
  for (let k = 0; k < 3; k++) { P.act(`tp:take:${line}`); assert.equal(P.view, "yes"); P.act("staff:pick:m1"); pin(P, "2580"); assert.equal(P.view, "back"); } assert.deepEqual(back.map((x) => (x as unknown[])[3]), [800, 800, 800]); assert.ok(P.html().includes(W["tp_all_back"]!)); P.act(`tp:take:${line}`); assert.equal(back.length, 3);
  for (const v of ["more", "held", "cut", "code", "back"]) { C.add(I[1]!); P.act(`tp:open:${v}`); assert.ok(!/MISSING:|undefined|NaN/.test(P.html()), v); }
});

test("without a receipt: store credit at the lowest price with a manager's yes, then used on a sale, never twice", () => {
  const { C, P, T } = kit2(); P.act("tp:open:back"); assert.ok(P.html().includes(W["tp_no_paper"]!)); P.act("tp:open:nopaper"); P.act("tp:pick:oil"); P.act("tp:why:damaged"); P.act("tp:credit"); assert.equal(P.view, "yes"); P.act("staff:pick:m1"); pin(P, "2580"); assert.equal(P.view, "nopaper"); assert.ok(P.html().includes("12345 67890") && P.html().includes("3200")); assert.deepEqual(log.at(-1), ["credit", "1234567890", 3200, "oil", 1000, "damaged"]);
  C.add(I[0]!, 1000); P.act("tp:open:credit"); P.input("code", "999"); P.act("tp:usecredit"); assert.ok(P.html().includes(W["tp_why_card"]!)); P.input("code", "12345 67890"); P.act("tp:usecredit"); assert.deepEqual(log.at(-1), ["used", "1234567890", 1000]); assert.equal(T.stored["1234567890"], 2200); assert.equal(C.due(), 0); assert.equal(C.sale()!.state, "done");
});
test("paying in parts: cash first, goods stay, the last cash hands them over; or a manager gives the money back", () => {
  const { C, P, T } = kit2(); C.add(I[1]!); P.act("tp:open:later"); P.input("sum", "3200"); P.act("tp:keep"); assert.ok(P.html().includes(W["tp_why_over"]!)); P.input("sum", "1200"); P.act("tp:days:60"); P.act("tp:keep"); assert.equal(P.view, ""); assert.ok(P.said().includes("2000")); assert.equal(C.lines().length, 0);
  const id = T.sales.at(-1)!.id; P.act("tp:open:keep"); assert.ok(P.html().includes("2000")); P.act(`tp:pays:${id}`); P.input("sum", "2001"); P.act("tp:layin"); assert.ok(P.html().includes(W["tp_why_over"]!)); P.input("sum", "500"); P.act("tp:layin"); assert.ok(P.html().includes("1500")); P.act("tp:layin"); assert.deepEqual(log.slice(-4), [["took", id, 1200], ["took", id, 500], ["took", id, 1500], ["ended", id, "done", 3200]]); assert.equal(T.sale(id)!.state, "done");
  C.add(I[1]!); P.act("tp:open:later"); P.input("sum", "1000"); P.act("tp:keep"); const b = T.sales.at(-1)!.id; P.act("tp:open:keep"); P.act(`tp:pays:${b}`); P.act("tp:layoff"); assert.equal(P.view, "yes"); P.act("staff:pick:m1"); pin(P, "2580"); assert.equal(P.view, "keep"); assert.deepEqual(log.at(-1), ["ended", b, "back", 1000]); assert.equal(T.sale(b)!.state, "dropped");
});
test("the cash drawer: to the safe by the cashier alone, out only with a second person, never more than there is", () => {
  const { C, P, T } = kit2(); C.float(5000); P.act("tp:open:drawer"); P.input("sum", "5001"); P.act("tp:moveit"); assert.ok(P.html().includes(W["tp_why_drawer"]!)); P.input("sum", "3000"); P.act("tp:moveit"); assert.deepEqual(log.at(-1), ["moved", "safe", 3000, "tp_d_safe"]); P.act("tp:move:out"); P.input("sum", "500"); P.act("tp:moveit"); assert.ok(P.html().includes(W["tp_why_reason"]!)); P.act("tp:why:buy"); P.act("tp:moveit"); assert.equal(P.view, "yes"); P.act("staff:pick:m1"); pin(P, "2580"); assert.deepEqual(log.at(-1), ["moved", "out", 500, "tp_r_buy"]);
  assert.deepEqual(T.count(1500, "c1"), { ok: true, id: T.shifts[0]!.id, expected: 1500, diff: 0 }); /* 5000 - 3000 - 500 */
});
test("closing the drawer: a small difference closes at once, a larger one waits for its reason", () => {
  const { P } = kit2(), out: string[] = []; assert.equal(P.counted(-500, (w) => { out.push(w); }), true); assert.deepEqual(out, ["-"]); assert.equal(P.counted(-501, (w) => { out.push(w); }), false); assert.equal(P.view, "diff"); P.act("tp:closeit"); assert.equal(out.length, 1); assert.ok(P.html().includes(W["tp_why_reason"]!)); P.act("tp:why:miscount"); P.act("tp:closeit"); assert.deepEqual(out, ["-", W["tp_r_miscount"]]); assert.equal(P.view, "");
});
test("a basket held at the counter next door goes on here once, and is gone there", () => {
  const { C, P, T, clock } = kit2(), next = tcNext(T.shop, () => clock.at, ["bread", "oil"]); (P as unknown as { h: { tills: unknown } }).h.tills = () => [{ n: 2, till: next }]; assert.ok(P.moreHtml("").includes(">1</span>")); C.add(I[0]!); P.act("tp:open:held"); const h = P.html(), id = next.held()[0]!.id; assert.ok(h.includes("Counter 2") && h.includes("4200"));      // 1000 + 3200
  P.act(`tp:bring:2:${id}`); assert.equal(P.view, ""); assert.equal(C.total(), 4200); assert.equal(next.held().length, 0); assert.equal(T.held().length, 1); P.act("tp:open:held"); P.act(`tp:bring:2:${id}`); assert.ok(P.html().includes(W["tp_why_state"]!)); assert.equal(C.total(), 4200);
});
const log: unknown[][] = [];
/** The same kit with everything a full till offers. */
function kit2(): ReturnType<typeof kit> {
  const k = kit(), staff = new StaffLock([{ person: "c1", name: "Aline", role: "cashier", pin: "1234" }, { person: "m1", name: "Eric", role: "manager", pin: "2580" }]); log.length = 0; let cash = 5000;
  return { ...k, P: new TillPart(k.C, { t, icon: () => "", money: (n) => `${n}`, name: (x) => x, staff, who: () => k.who.id, now: () => k.clock.at, clock: () => "10:00", decimals: () => 0, digits: asciiDigits, code: () => "1234567890", gaveCredit: (...x) => { log.push(["credit", ...x]); }, usedCredit: (...x) => { log.push(["used", ...x]); },
    later: { took: (...x) => { log.push(["took", ...x]); }, ended: (...x) => { log.push(["ended", ...x]); } }, drawer: { cash: () => cash, moved: (m, n, w) => { cash += m === "in" ? n : -n; log.push(["moved", m, n, w]); } } }) };
}
test("piece 1 of every option: any amount, finding, how many, notes, the customer's own price, first tiles and a tip of any size", () => {
  const { T, clock } = kit(), S = new StaffLock([{ person: "c1", name: "Aline", role: "cashier", pin: "1234" }]), ANY = [{ id: "a-food", name: "Food", price: 0, category: "food" }];
  const T2 = new LiveTill({ ...T.shop, items: [...T.shop.items, { sku: "a-food", name: "Food", group: "food" }], prices: [...T.shop.prices, { sku: "bread", price: 900, from: 0, customers: "regular" }] }, "CT", () => clock.at), C = new TillCart(T2, () => [...I, ...ANY], () => "c1");
  const P = new TillPart(C, { t, icon: () => "", money: (n) => `${n}`, name: (x) => [...I, ...ANY].find((i) => i.id === x)?.name ?? x, staff: S, who: () => "c1", now: () => clock.at, clock: () => "", decimals: () => 0, digits: asciiDigits, kinds: () => [["a-food", "Food"]], buyers: () => [{ id: "g", name: "Grace", group: "regular" }], tips: () => true });
  P.act("tp:open:any"); P.input("sum", "1750"); P.act("tp:anyadd"); assert.equal(C.total(), 1750); assert.equal(P.view, "");
  P.act("tp:open:any"); P.act("tp:anyadd"); assert.ok(P.html().includes(W["tp_why_amount"]!)); P.act("tp:close"); assert.equal(P.view, "");
  P.act("tp:open:any"); P.input("sum", "250"); P.act("tp:anyadd"); assert.equal(C.lines().length, 2, "each amount is a line of its own"); assert.equal(C.total(), 2000);
  P.act("tp:open:find"); P.input("find", "2 x BRÉ"); assert.ok(P.html().includes("× 2")); assert.ok(!P.html().includes("Oil")); P.act("tp:add:bread"); assert.equal(C.total(), 4000); assert.equal(P.view, "");
  P.act("tp:open:find"); P.input("find", "zzz"); assert.ok(P.html().includes(W["tp_none_found"]!)); P.act("tp:close");
  const bread = C.lines().find((l) => l.product.id === "bread")!.line!; P.act(`tp:line1:${bread}`); P.input("qty", "24"); P.input("note", "  no   bag "); P.act("tp:lineok"); const l = C.lines().find((x) => x.line === bread)!;
  assert.equal(l.qtyMilli, 24000); assert.equal(l.note, "no bag"); assert.equal(C.total(), 2000 + 8 * 2400); P.act(`tp:line1:${bread}`); P.key("1"); P.key("2"); assert.equal(P.sell.qty, "12", "the first key replaces"); P.input("qty", "0"); P.act("tp:lineok"); assert.equal(P.view, "line1", "nothing is not a number of pieces"); P.input("qty", "1"); P.act("tp:lineok"); assert.equal(C.total(), 3000);
  C.add(I[0]!); assert.equal(C.lines().length, 4, "a piece with a note stays apart"); P.act("tp:open:buyer"); P.act("tp:buyer:g"); assert.equal(C.total(), 2000 + 1800); assert.ok(P.basketHtml().includes("Grace")); assert.ok(!JSON.stringify(salePayload(C, "s", "CT-1", "XAF")).match(/Grace|no bag/), "a name and a note are never in an event");
  P.act("tp:open:buyer"); P.act("tp:buyer:"); assert.equal(C.total(), 4000); P.act("tp:star:oil"); P.act("tp:star:wine"); P.act("tp:up:wine"); assert.deepEqual(P.sell.order(I).map((x) => x.id), ["wine", "oil", "bread"]);
  assert.equal(P.sell.tipOn(4000), 0, "nothing chosen in advance"); P.act("tp:tip:10"); assert.equal(P.sell.tipOn(4000), 400); P.act("tp:open:tipown"); P.input("sum", "350"); P.act("tp:tipok"); assert.ok(P.sell.tipHtml(4000).includes("4350")); assert.equal(P.sell.tipTake(4000), 350); assert.equal(P.sell.tipOn(4000), 400);
  P.shut(); assert.equal(P.sell.tipOn(4000), 0); P.act(`tp:plus:${bread}`); assert.equal(C.total(), 4400, "three breads: the offer takes both lines"); P.act(`tp:less:${bread}`); assert.equal(C.total(), 4000);
});
test("piece 2 of every option: a size, how it goes out, no tax, a swap, past sales, a name on a held basket, sold out, a new customer and an item's price", () => {
  const SH = [...I, { id: "shirt", name: "T-shirt", price: 1100, category: "home", choices: [{ id: "size", least: 1, most: 1, options: [{ id: "S", price: 0 }, { id: "M", price: 0 }] }] }], S = new StaffLock([{ person: "c1", name: "Aline", role: "cashier", pin: "1234" }, { person: "m1", name: "Eric", role: "manager", pin: "2580" }]), clock = { at: 1_800_000_000 };
  const T = new LiveTill(tcShop({ items: SH, people: S.staff, currency: "XAF", offers: [], sample_tax: true }), "CT", () => clock.at), C = new TillCart(T, () => SH, () => "c1"), used: string[] = [], kept: string[] = [], made: string[] = [], opened: number[] = [];
  const P = new TillPart(C, { t, icon: () => "", money: (n) => `${n}`, name: (x) => SH.find((i) => i.id === x)?.name ?? x, staff: S, who: () => "c1", now: () => clock.at, clock: () => "10:00", decimals: () => 0, digits: asciiDigits, code: () => "1234567890", stock: (_s, o) => (o === "S" ? 4 : 1), newBuyer: (b) => { b.id = "n1"; made.push(JSON.stringify(b)); return true; },
    keepItem: (x, n) => { kept.push(`${n}/${x.name}/${x.price}`); return x.id || "new1"; }, usedCredit: (_c, n) => { used.push(String(n)); }, drawer: { cash: () => 0, moved: (_k, n) => { opened.push(n); } } });
  assert.ok(P.tap(SH[3]!)); assert.ok(P.html().includes("4 left")); P.act("tp:opt:size:S"); assert.equal(P.view, ""); assert.deepEqual(C.lines()[0]!.chosen, ["S"]); assert.equal(salePayload(C, "s", "CT-1", "XAF").lines[0]!.product_name, "T-shirt · S"); P.tap(SH[3]!); assert.ok(P.html().includes("3 left")); P.act("tp:close"); assert.equal(P.view, "");
  assert.equal(C.worked()!.tax[0]!.tax, 100, "10% inside 1100"); P.act("tp:open:notax"); P.act("tp:notaxok"); assert.ok(P.html().includes(W["tp_why_paper"]!)); P.input("day:paper", "UN 2048"); P.act("tp:notaxok"); assert.equal(C.total(), 1000); assert.ok(P.basketHtml().includes("UN 2048")); P.act("tp:open:notax"); P.act("tp:notaxoff"); assert.equal(C.total(), 1100);
  C.add(SH[0]!); assert.equal(C.worked()!.tax.reduce((a, x) => a + x.tax, 0), 100 + 91, "1000 eaten here holds 91"); P.act("tp:open:how"); P.act("tp:hows:away"); assert.equal(C.worked()!.tax.reduce((a, x) => a + x.tax, 0), 100 + 48, "taken away it holds 48"); assert.equal(C.total(), 2100);
  P.act("tp:open:holdname"); P.input("day:name", "Red jacket"); P.act("tp:holdit"); assert.equal(C.lines().length, 0); P.act("tp:open:held"); assert.ok(P.html().includes("Red jacket")); P.act(`tp:fetch:${T.held()[0]!.id}`); assert.equal(C.total(), 2100); T.pay(C.id, "cash", 2100); const sold = C.id; C.id = "";
  P.act("tp:open:sales"); assert.ok(P.html().includes("CT-000001")); P.input("day:find", "2100"); assert.ok(P.html().includes("CT-000001")); P.input("day:find", "zzz"); assert.ok(P.html().includes(W["tp_none_found"]!)); P.act(`tp:saleof:${sold}`); assert.ok(P.html().includes("T-shirt")); P.act("tp:close"); P.act("tp:close");
  const bread = T.sale(sold)!.lines.find((l) => l.sku === "bread")!.id; P.act("tp:open:swap"); P.act(`tp:swapof:${sold}`); P.act("tp:dwhy:wrong_item"); P.act(`tp:swapit:${bread}`); assert.equal(P.view, "yes", "who sold it needs a second person"); P.act("staff:pick:m1"); pin(P, "2580"); assert.equal(P.view, ""); C.add(SH[1]!); assert.ok(P.basketHtml().includes("1000")); assert.equal(P.ready(), false); assert.deepEqual(used, ["1000"]); assert.equal(C.due(), 2200, "only the difference is paid"); assert.equal(P.ready(), true);
  T.pay(C.id, "cash", 2200); C.id = ""; P.act("tp:open:outs"); P.act("tp:outs:oil"); C.add(SH[1]!); assert.equal(P.refused(), W["tp_why_out"]); P.act("tp:outs:oil"); C.add(SH[1]!); assert.equal(C.total(), 3200);
  P.act("tp:open:newbuyer"); P.act("tp:buyerok"); assert.ok(P.html().includes(W["tp_why_name"]!)); P.input("day:name", "Amara Diallo"); P.input("day:company", "Diallo Foods"); P.act("tp:buyerok"); assert.equal(T.sale(C.id)!.buyer!.name, "Amara Diallo"); assert.ok(made[0]!.includes("Diallo Foods"));
  P.act("tp:open:item"); P.act("tp:itemof:oil"); P.input("sum", "3500"); P.act("tp:itemok"); assert.equal(P.view, "yes"); P.act("staff:pick:m1"); pin(P, "2580"); assert.deepEqual(kept, ["false/Oil/3500"]); C.clear(); C.add(SH[1]!); assert.equal(C.total(), 3500); P.shut();
  P.act("tp:open:item"); P.act("tp:itemof:"); P.input("day:name", "Honey"); P.input("day:barcode", "12"); P.input("sum", "800"); P.act("tp:itemok"); assert.ok(P.html().includes(W["tp_why_code13"]!)); P.act("tp:close"); P.act("tp:close");
  P.act("tp:open:drawer"); P.act("tp:move:open"); P.act("tp:moveit"); assert.deepEqual(opened, []); P.act("tp:why:change"); P.act("tp:moveit"); assert.deepEqual(opened, [0]); assert.ok(T.facts.some((f) => f.what === "drawer"));
  for (const v of ["pick", "how", "notax", "swap", "sales", "holdname", "outs", "newbuyer", "item", "itemform", "more"]) { P.act(`tp:open:${v}`); assert.ok(!/MISSING:|undefined/.test(P.html()), v); }
});

// ---- piece 3: gift cards, points, on the house, online orders and tables
import { LiveRewards } from "../src/rewardslive.js";
import { rpSample } from "../src/roomplan.js";
import { TablePart } from "../src/tablepart.js";
import { tillDoors } from "../src/tilldoors.js";
import { TillOrders, TO_CODE, toSample } from "../src/tillorders.js";
const kit3 = (o: { cash?: number } = {}): { C: TillCart; P: TillPart; B: TablePart; T: LiveTill; R: LiveRewards; ev: [string, Record<string, unknown>][]; ask: ((ok: boolean) => void)[]; seen: string[] } => {
  void o; const S = new StaffLock([{ person: "c1", name: "Aline", role: "cashier", pin: "1234", duress: "8642" }, { person: "c2", name: "Kofi", role: "cashier", pin: "1111" }, { person: "m1", name: "Eric", role: "manager", pin: "2580" }]), ev: [string, Record<string, unknown>][] = [], ask: ((ok: boolean) => void)[] = [], seen: string[] = []; let n = 0, digit = 0; const id = (): string => `id${++n}`;
  const items = [...I, { id: "svc", name: "Service", price: 0, category: "food" }], T = new LiveTill(tcShop({ items, people: S.staff, currency: "XAF", offers: [] }), "CT", () => 1_800_000_000), C = new TillCart(T, () => items, () => "c1"), R = new LiveRewards(), web = toSample([{ name: "Bread", price: 1000 }, { name: "Oil", price: 3200 }], 1_800_000_000);
  assert.ok(R.setProgramme("owner", { points: { every: 100, give: 1 }, rewards: [{ id: "small", name: "small", cost: 30 }] }).ok);
  const P: TillPart = new TillPart(C, { t, icon: () => "", money: (x) => `${x}`, name: (x) => x, staff: S, who: () => "c1", now: () => 1_800_000_000, clock: () => "10:00", decimals: () => 0, digits: asciiDigits, buyers: () => [{ id: "b1", name: "Grace" }], rewards: () => R, rewardOff: { small: 500 }, today: () => "2027-01-15", giftWays: () => [["cash", "Cash"], ["card", "Card"]], online: (u) => new TillOrders({ orders: () => web.list, moveOrder: web.move }, u),
    ...tillDoors(C, { emit: (a, b) => { ev.push([a, b]); }, currency: () => "XAF", id, digit: () => digit++ % 10, record: () => ({ sale_id: id() }), handed: () => undefined, shelf: () => undefined, paid: () => { seen.push(`paid:${C.due()}`); }, gift: (way, _n, done) => { if (way === "cash") done(true); else ask.push(done); }, drawer: { cash: () => 0, add: () => undefined } }) });
  const B: TablePart = new TablePart(C, [{ sku: "bread", name: "Bread" }, { sku: "oil", name: "Oil" }], (s) => items.find((x) => x.id === s)?.price ?? null, { t, icon: () => "", money: (x) => `${x}`, name: (x) => x, clock: () => "10:00", now: () => 1_800_000_000, who: () => "c1", id, service: "svc", limits: () => ({ tables: null, split: true }), emit: (a, b) => { ev.push([a, b]); }, second: (run, d) => P.second(run, d), manager: (p) => p === "m1", team: () => S.staff.map((x) => ({ id: x.person, name: x.name })), room: () => rpSample(t, (x) => x, String), decimals: () => 0, digits: asciiDigits, card: { soon: () => false, ask: (_n, done) => { ask.push(done); }, pay: (x) => { seen.push(`held:${x}`); } },
    pay: (x) => { P.asks(x); if (P.ready()) seen.push(`pay:${x}`); }, resumed: () => undefined });
  return { C, P, B, T, R, ev, ask, seen };
};
const boss = (P: TillPart): void => { P.act("staff:pick:m1"); pin(P, "2580"); };
test("a gift card holds money only when it was paid, pays a part of a sale once, and is never a sale itself", () => {
  const { C, P, T, ev, ask } = kit3(); P.act("tp:open:gift"); P.input("sum", "5000"); P.act("tp:giftok"); const code = "0123456789"; assert.equal(T.stored[code], 5000); assert.deepEqual(ev[0], ["GiftCardSold", { card_id: "id1", amount: 5000, currency: "XAF", method: "cash", top_up: false }]); assert.equal(T.sales.length, 0);
  P.act("tp:giftway:card"); P.input("club:code", "01234 56789"); P.input("sum", "2000"); P.act("tp:giftok"); assert.equal(T.stored[code], 5000); assert.ok(P.html().includes(W["tp_gift_wait"]!)); ask.pop()!(true); assert.equal(T.stored[code], 7000); assert.equal(ev[1]![1]["top_up"], true); assert.equal(ev[1]![1]["card_id"], "id1");
  P.input("club:code", "01234 56789"); P.input("sum", "900"); P.act("tp:giftok"); ask.pop()!(false); assert.equal(T.stored[code], 7000); assert.ok(P.html().includes(W["tp_gift_no_pay"]!));
  P.input("club:code", "9999999999"); P.input("sum", "900"); P.act("tp:giftok"); assert.ok(P.html().includes(W["tp_why_gift"]!)); P.act("tp:close"); P.act("tp:close");
  C.add(I[1]!, 3000); P.act("tp:open:credit"); P.input("code", code); P.act("tp:usecredit"); assert.equal(C.due(), 9600 - 7000); assert.equal(T.stored[code], 0); assert.equal(C.sale()!.pays[0]!.way, "gift_card"); assert.equal(ev.at(-1)![1]["voucher_id"], "id1"); assert.ok(P.paidHtml().includes("Gift card"));
});
test("points: the customer says yes, a sale gives them once, a reward comes off beside the price and is used once, a return takes its points back", () => {
  const { C, P, T, R } = kit3(); C.add(I[1]!); P.act("tp:open:club"); assert.ok(P.html().includes(W["tp_club_who"]!)); P.act("tp:open:buyer"); P.act("tp:buyer:b1"); P.act("tp:open:club"); assert.ok(P.html().includes(W["tp_club_rule"]!)); assert.equal(R.members.size, 0);
  P.act("tp:clubjoin"); assert.ok(P.html().includes("From this sale: 32")); P.act("tp:clubtake:small"); assert.equal(C.total(), 3200); assert.ok(P.html().includes(W["tp_why_points"]!)); C.took({ payment_id: "p1", method: "cash", amount: 3200 }); P.basketHtml(); P.basketHtml(); assert.equal(R.balance("b1", "2027-01-15"), 32);
  P.shut(); C.id = ""; C.add(I[0]!, 2000); T.buyer(C.id, { id: "b1", name: "Grace" }); P.act("tp:open:club"); P.act("tp:clubtake:small"); assert.equal(C.total(), 1500); assert.equal(R.balance("b1", "2027-01-15"), 2); assert.ok(P.basketHtml().includes("Reward")); P.act("tp:open:club"); assert.ok(P.html().includes("disabled")); C.took({ payment_id: "p2", method: "cash", amount: 1500 }); P.basketHtml(); assert.equal(R.balance("b1", "2027-01-15"), 17); assert.equal(R.mine("b1", "2027-01-15").length, 0);
  const first = T.sales[0]!; assert.ok(T.giveBack(first.id, { [first.lines[0]!.id]: 1000 }, "m1", "x").ok); P.basketHtml(); assert.equal(R.balance("b1", "2027-01-15"), 0);
});
test("on the house: a manager's own yes, the goods still go, and a sale that costs nothing ends with its receipt", () => {
  const { C, P, T, seen } = kit3(); C.add(I[0]!); C.add(I[1]!); const l = C.sale()!.lines[0]!.id; P.act(`tp:line1:${l}`); assert.ok(P.html().includes("On the house")); P.act("tp:open:free"); P.act("tp:why:waited"); P.act("tp:freeok"); assert.equal(P.view, "yes"); assert.equal(C.total(), 4200); boss(P); assert.equal(C.total(), 3200); assert.equal(C.lines().length, 2); assert.equal(T.facts.at(-1)!.what, "on_house"); assert.equal(T.facts.at(-1)!.amount, 1000);
  P.act(`tp:line1:${C.sale()!.lines[1]!.id}`); P.act("tp:open:free"); P.act("tp:why:gift"); P.act("tp:freeok"); boss(P); assert.equal(C.total(), 0); assert.equal(P.ready(), false); assert.deepEqual(seen, ["paid:0"]); assert.equal(T.sales[0]!.state, "done"); assert.ok(T.sales[0]!.receipt);
});
test("online orders: the one that waits first, refused only with a reason, handed over only on the buyer's code", () => {
  const { P } = kit3(); assert.ok(P.moreHtml("x").includes("tp-ring")); P.act("tp:open:orders"); assert.ok(P.html().indexOf("LOORD-4408") < P.html().indexOf("LOORD-1937")); P.act("tp:ordhand:o1"); P.input("ord:code", TO_CODE); P.act("tp:ordgive"); assert.ok(P.html().includes(W["tp_why_state"]!)); P.act("tp:close"); P.act("tp:ordyes:o1"); P.act("tp:ordready:o1"); P.act("tp:ordhand:o1"); P.input("ord:code", "654321"); P.act("tp:ordgive"); assert.ok(P.html().includes(W["tp_why_handcode"]!)); P.input("ord:code", TO_CODE); P.act("tp:ordgive"); assert.ok(!P.html().includes("LOORD-7215"));
  P.act("tp:ordask:o2"); P.act("tp:ordno"); assert.ok(P.html().includes(W["tp_why_reason"]!)); P.act("tp:ordwhy:closed"); P.act("tp:ordno"); assert.ok(!P.html().includes("LOORD-4408")); assert.ok(!P.moreHtml("x").includes("tp-ring"));
});
test("a table: the room of LynkLayout, a dish on the house, another waiter, a card held and paid from, and opened again without charging twice", () => {
  const { C, B, P, T, ev, ask, seen } = kit3(); assert.ok(B.html().includes("tb-spot") && B.html().includes("tb:sit:2")); B.act("tb:sit:2"); B.act("tb:open"); const id = B.now(); B.act("tb:dish:bread"); B.act("tb:dish:oil"); assert.ok(B.html().includes("Aline")); B.act("tb:waiter"); assert.ok(!B.html().includes("handto:c1")); B.act("tb:handto:c2"); assert.ok(B.html().includes("Kofi"));
  const d = B.tables.get(id)!.dishes; assert.deepEqual(d.map((x) => x.by), ["c1", "c1"]); B.act(`tb:house:${d[0]!.id}`); B.act("tb:why:waited"); B.act("tb:houseok"); boss(P); assert.equal(B.tables.owed(id).total, 3200); B.act("tb:send:1");
  B.act("tb:hold"); B.input("sum", "5000"); B.act("tb:holdok"); assert.equal(B.tables.get(id)!.hold!.state, "sent"); B.act("tb:totable"); B.act("tb:bill"); assert.ok(!B.html().includes("payheld")); ask.pop()!(true); assert.ok(B.html().includes("payheld")); assert.equal(C.sale()!.lines.length, 2); assert.equal(C.total(), 3200);
  B.act(`tb:payheld:${B.tables.get(id)!.bills[0]!.id}`); assert.deepEqual(seen, ["held:3200"]); C.took({ payment_id: "p", method: "card", amount: 3200 }); B.began("p"); B.tipped("p", 300); C.answered("p", true); assert.ok(B.answered("p", true)); const x = B.tables.done()[0]!; assert.equal(x.hold!.state, "free"); assert.deepEqual(x.tips, { c1: 300 });
  C.id = ""; B.act("tb:paidlist"); assert.ok(B.html().includes("Aline 300")); B.act(`tb:reopen:${id}`); B.act("tb:why:more"); B.act("tb:againok"); boss(P); assert.equal(B.view, "table"); assert.equal(B.tables.owed(id).total, 0); assert.equal(ev.filter(([e]) => e === "TableOpened").length, 2); B.act("tb:dish:bread"); B.act("tb:send:1"); B.act("tb:bill"); assert.equal(C.total(), 1000); assert.equal(C.sale()!.lines.length, 1); const b = B.tables.get(id)!.bills[0]!; B.act(`tb:pay:${b.id}`); C.took({ payment_id: "q", method: "cash", amount: 1000 }); B.began("q"); B.answered("q", true); assert.equal(B.tables.done()[0]!.bills.reduce((a, y) => a + y.amount, 0), 4200); assert.equal(T.sales.filter((s) => s.state === "done").length, 2);
});
