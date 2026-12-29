/** From chat to sale (ts/src/chatsale.ts): alone, and joined with LynkCRM and LynkInv. Sample people and test money; every figure worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { Agreements } from "../src/chatdeal.js";
import { cdRoad } from "../src/chatdoors.js";
import { ChatSale, saOwn } from "../src/chatsale.js";
import type { SaAsk } from "../src/chatsale.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveLeads } from "../src/leadlive.js";
import { LiveSales } from "../src/saleslive.js";
import { LiveStock } from "../src/stocklive.js";
import { TaxBook } from "../src/taxlive.js";

const T = Date.UTC(2026, 11, 1, 9, 0) / 60_000, DAY = "2026-12-01", PEOPLE = [{ id: "ana", role: "staff" }, { id: "johnny", role: "manager" }, { id: "owner", role: "owner" }];
const ASK: SaAsk = { name: "Dana Park", email: "dana@example.com", phone: "", lang: "fr", country: "US", currency: "USD", items: [{ sku: "SURF-15", what: "Laptop 15", quantity: 3, price: 120_000 }] };
const chat = (): { I: LiveInbox; c: string } => { const I = new LiveInbox(), c = I.open("chat", "Dana Park", "me", "fr", "Laptops", T).id!; I.fromCustomer(c, "Three laptops, please", T); return { I, c }; };

test("alone: the ask, a card the customer says yes to, and an order, each once", () => {
  const { I, c } = chat(), A = new Agreements(), S = new ChatSale(I, saOwn(A, "me", () => ({ day: "2026-12-08", zone: "Africa/Kigali" })));
  assert.equal(S.start(c, { ...ASK, email: "" }, "ana", T).why, "reach"); assert.equal(S.start(c, { ...ASK, items: [{ ...ASK.items[0]!, quantity: 1.5 }] }, "ana", T).why, "terms"); assert.equal(S.start("nope", ASK, "ana", T).why, "conversation");
  const lead = S.start(c, ASK, "ana", T).id; assert.equal(S.start(c, ASK, "ana", T).id, lead); assert.equal(S.shown(c, T), null); assert.equal(S.yes(c, "", T).why, "wait");
  const q = S.quote(c, "ana", T).id; assert.equal(S.quote(c, "ana", T).id, q); assert.equal(A.all.size, 1);
  const seen = S.shown(c, T)!; assert.deepEqual([seen.total, seen.state], [360_000, "ready"]);                                            // 3 × 1,200.00
  A.counter(q!, "dana@example.com", { what: "3 × Laptop 15", price: 350_000, currency: "USD", quantity: 1, date: null, notes: "" }, T); assert.equal(S.yes(c, seen.print, T).why, "changed", "the card changed since it was shown");
  A.counter(q!, "me", { what: "3 × Laptop 15", price: 355_000, currency: "USD", quantity: 1, date: null, notes: "" }, T); const now = S.shown(c, T)!; assert.equal(now.total, 355_000);
  const o = S.yes(c, now.print, T); assert.ok(o.ok); assert.equal(S.yes(c, now.print, T).id, o.id, "pressed twice, ordered once"); assert.equal(S.all.length, 1); assert.ok(S.start(c, ASK, "ana", T).ok, "a finished sale leaves room for the next"); assert.equal(S.all.length, 2);
});

test("alone: a card ends by itself, and a no ends the sale", () => {
  const { I, c } = chat(), S = new ChatSale(I, saOwn(new Agreements(), "me", () => ({ day: "2026-12-02", zone: "UTC" }))); S.start(c, ASK, "ana", T); S.quote(c, "ana", T); const p = S.shown(c, T)!.print;
  assert.equal(S.shown(c, T + 3 * 1440)!.state, "ended"); assert.equal(S.yes(c, p, T + 3 * 1440).why, "ended");
  const d = chat(), R = new ChatSale(d.I, saOwn(new Agreements(), "me", () => ({ day: "2026-12-02", zone: "UTC" }))); R.start(d.c, ASK, "ana", T); R.quote(d.c, "ana", T); assert.ok(R.refuse(d.c, T).ok); assert.equal(R.of(d.c), undefined);
});

const joined = () => {
  const books = new LiveBooks(PEOPLE as never), stock = new LiveStock(), tax = new TaxBook(), sales = new LiveSales(PEOPLE, books, stock, tax, () => DAY), crm = new LiveCRM(PEOPLE, () => DAY), L = new LiveLeads(crm, () => `${DAY}T09:00Z`); sales.seller = { country: "US", business: true };
  tax.setCode({ code: "STD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1800 }], compound: false, account: "2100", box: "1" }); stock.addItem("SURF-15", "Laptop 15"); stock.receive({ sku: "SURF-15", wh: "SEA", qty: 10_000, unitCost: 90_000, ref: "GRN-1", day: DAY });
  sales.setPrice({ sku: "SURF-15", price: 125_000, taxCode: "STD", goods: true, wh: "SEA" }); L.setMembers([{ id: "ana", langs: ["en", "fr"], products: [], capacity: 9 }]); L.setRules([], "ana"); return { books, stock, sales, crm, L };
};

test("joined: LynkCRM keeps one lead, account and contact, LynkInv one quote and one order, and nothing is typed twice", () => {
  const { stock, sales, crm, L } = joined(), { I, c } = chat(), S = new ChatSale(I, cdRoad(L, sales));
  assert.ok(S.start(c, ASK, "ana", T).ok); assert.equal(L.leads.length, 1); const l = L.leads[0]!; assert.deepEqual([l.touches[0]!.source, l.language, l.email, l.consents.length], ["chat", "fr", "dana@example.com", 0], "an ask is never a yes to offers");
  assert.ok(S.quote(c, "ana", T).ok, S.quote(c, "ana", T).why); S.quote(c, "ana", T); assert.deepEqual([crm.accounts.length, crm.contacts.length, sales.quotes.length], [1, 1, 1]);
  const seen = S.shown(c, T)!; assert.equal(seen.total, 375_000);                                                                            // LynkInv's own price today, 3 × 1,250.00, not the chat's
  const o = S.yes(c, seen.print, T); assert.ok(o.ok, o.why); assert.equal(S.yes(c, seen.print, T).id, o.id); assert.equal(sales.orders.length, 1); assert.deepEqual([sales.orders[0]!.quote, sales.orders[0]!.lines[0]!.qty], [sales.quotes[0]!.no, 3_000]);
  assert.equal(stock.holds.reduce((n, h) => n + h.held, 0), 3_000);                                                                           // three laptops kept for her
  const again = I.open("email", "Dana Park", "me", "fr", "More", T).id!; I.fromCustomer(again, "One more", T); S.start(again, { ...ASK, items: [{ ...ASK.items[0]!, quantity: 1 }] }, "ana", T); S.quote(again, "ana", T); assert.deepEqual([crm.accounts.length, crm.contacts.length, sales.quotes.length], [1, 1, 2]);
});

test("joined: a quote that needs a manager is not shown until it is approved, and a revised one needs a new yes", () => {
  const { sales, L } = joined(), { I, c } = chat(), S = new ChatSale(I, cdRoad(L, sales)); S.start(c, ASK, "ana", T); S.quote(c, "ana", T); const no = S.of(c)!.quote, old = S.shown(c, T)!.print, q = sales.q(no)!;
  q.state = "in_review"; assert.equal(S.shown(c, T), null); assert.equal(S.yes(c, old, T).why, "wait"); q.state = "issued"; q.lines[0]!.price = 110_000; assert.equal(S.yes(c, old, T).why, "changed"); assert.ok(S.yes(c, S.shown(c, T)!.print, T).ok);
});
