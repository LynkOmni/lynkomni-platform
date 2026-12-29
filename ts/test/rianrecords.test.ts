import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rqAway, rqBills, rqBooked, rqCash, rqDay, rqDue, rqSold, rqGain, rqOwed, rqThan, rqTop, rqFind, rqTell, rqWaits } from "../src/rianrecords.js";
import type { RqRecord } from "../src/rianrecords.js";

const root = new URL("../../../", import.meta.url), read = (p: string): any => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const words = (lang: string): ((k: string, v?: Record<string, string | number>) => string) => { const d = read(lang === "en" ? "web/rian/strings.en.json" : `web/rian/i18n/${lang}.json`), w = d.texts ?? d; return (k, v = {}) => String(w[k] ?? k).replace(/\{(\w+)\}/g, (m, x: string) => String(v[x] ?? m)); };
const all = { items: [{ id: "a", name: "Rice", on_hand: 9500 }], prices: [{ id: "a", name: "Rice", currency: "RWF", price: 1200, cost: 900 }], invoices: [{ id: "INV-1", customer: "Contoso", due: "2026-12-01", left: 500, currency: "RWF" }, { id: "INV-2", customer: "Contoso", due: "2027-01-05", left: 70, currency: "USD" }, { id: "INV-3", customer: "Contoso", due: "2026-11-01", left: 30, currency: "RWF", held: "dispute" as const }] };
const ctx = { t: words("en"), money: (n: number, c: string): string => `${c} ${n}`, count: String, day: (d: string): string => d, today: "2026-12-26", canRead: ["stock", "invoices"], role: "owner" };

test("both languages of the finder agree on every shared case", () => {
  const v = read("contract/vectors/rian-records.v1.json"); let n = 0;
  for (const c of v.cases) for (const [q, want] of c.asked) { assert.deepEqual(rqFind(q, words(c.lang), v.records as RqRecord[]), want, `${c.lang}: ${q}`); n++; }
  for (const [q, want] of v.asked_waits) assert.deepEqual(rqFind(q, words("en"), v.waits as RqRecord[]), want, q);
  for (const [l, q, want] of v.owed) assert.equal(rqOwed(q, words(l)), want, q);
  for (const [l, q, want] of v.booked) assert.deepEqual(rqBooked(q, words(l), "2026-12-26"), want, q);
  for (const [l, q, want] of v.away) assert.deepEqual(rqAway(q, words(l), "2026-12-26"), want, q);
  for (const [l, q, want] of v.cash) assert.equal(rqCash(q, words(l), "2026-12-26"), want, q);
  for (const [l, q, want] of v.bills) assert.deepEqual(rqBills(q, words(l), "2026-12-26", v.suppliers), want, q);
  for (const [l, q, want] of v.due) assert.deepEqual(rqDue(q, words(l), "2026-12-26"), want, q);
  for (const [l, q, want] of v.gain) assert.deepEqual(rqGain(q, words(l), "2026-12-26"), want, q);
  for (const [l, q, want] of v.than) assert.deepEqual(rqThan(q, words(l), "2026-12-26"), want, q);
  for (const [l, q, want] of v.top) assert.deepEqual(rqTop(q, words(l), "2026-12-26"), want, q);
  for (const [l, q, want] of v.sold) assert.deepEqual(rqSold(q, words(l), "2026-12-26", v.records.filter((r: string[]) => r[0] === "item").map((r: string[]) => [r[1], r[2]])), want, q);
  for (const [l, q, want] of v.days) assert.deepEqual(rqDay(q, words(l), "2026-12-26"), want, q);
  assert.ok(n > 60);
});
test("the answer is the figure in the records: no cost, no currencies added together, a dispute counted apart", () => {
  assert.deepEqual(rqTell("How much does rice cost?", all, ctx), { q: "What does Rice cost?", a: "RWF 1200" });
  assert.deepEqual(rqTell("rice in stock", all, ctx), { q: "How much Rice is in stock?", a: "9.5" });
  const owes = rqTell("What does Contoso owe?", all, ctx)!; assert.match(owes.a, /^RWF 500\nUSD 70\n• INV-1: RWF 500 · Days late: 25\n• INV-2: USD 70 · 2027-01-05\nLeft out .*: 1$/);
  assert.equal(rqTell("Is INV-1 overdue?", all, ctx)!.a, "RWF 500 · Days late: 25"); assert.equal(rqTell("Is INV-2 late?", all, ctx)!.a, "USD 70 · 2027-01-05"); assert.equal(rqTell("Is Contoso late?", all, ctx)!.a, owes.a);
  const more = { ...all, invoices: [...all.invoices, { id: "INV-4", customer: "Contoso", due: "2026-10-01", left: 0, currency: "RWF", paid: "2026-09-28" }, { id: "INV-5", customer: "Fabrikam", due: "2026-10-01", left: 0, currency: "RWF", paid: "2026-10-03" }] };
  assert.deepEqual(rqTell("Is INV-4 paid?", more, ctx), { q: "INV-4 · Contoso", a: "Paid · 2026-09-28" }); assert.equal(rqTell("Is INV-1 paid?", more, ctx)!.a, "RWF 500 · Days late: 25"); assert.equal(rqTell("When is INV-2 due?", more, ctx)!.a, "USD 70 · 2027-01-05");
  assert.equal(rqTell("What does Contoso owe?", more, ctx)!.a, owes.a); assert.equal(rqTell("What does Fabrikam owe?", more, ctx)!.a, "RWF 0\nINV-5 · Paid · 2026-10-03"); assert.equal(rqTell("Is INV-4 paid?", more, { ...ctx, role: "cashier" }), null);
  assert.match(rqTell("How much does everyone owe us together?", more, ctx)!.a, /^Owed to you: RWF 500 · USD 70 \(2\)\nLate: RWF 500 \(1\)/);   // what is not due yet belongs to the total
  assert.deepEqual(rqTell("What is due in January?", more, ctx), { q: "Owed to you · 2027-01-01 – 2027-01-31", a: "USD 70 (1)\n• INV-2 · Contoso: USD 70 · 2027-01-05" }); assert.equal(rqTell("What is due today?", more, ctx)!.a, "0 (0)");
  const both = rqTell("rice", all, ctx)!; assert.equal(both.q, "From your records"); assert.doesNotMatch(both.a, /900/);
});
test("what the person may not read is never told", () => {
  assert.equal(rqTell("What does Contoso owe?", all, { ...ctx, canRead: ["stock"] }), null); assert.equal(rqTell("How much does rice cost?", all, { ...ctx, canRead: ["invoices"] }), null);
  assert.equal(rqTell("What does Contoso owe?", all, { ...ctx, role: "cashier" }), null); assert.ok(rqTell("How much does rice cost?", all, { ...ctx, role: "cashier" }));
});
test("a person asks where something is: what goes on now comes before what has ended", () => {
  const t = words("en"), all = [{ title: "Order from Umoja Shop", says: "On the way · Arrives about 14:30", ended: false, more: true }, { title: "Order from City Pharmacy", says: "Delivered", ended: true, more: true }, { title: "Repair · Umoja Shop", says: "Diagnosing", ended: false }];
  assert.deepEqual(rqWaits("Where is my parcel?", all, t), { q: "Order from Umoja Shop", a: "On the way · Arrives about 14:30" }); assert.deepEqual(rqWaits("where is my order from City Pharmacy", all, t), { q: "Order from City Pharmacy", a: "Delivered" });
  assert.equal(rqWaits("Is my repair ready?", all, t)!.a, "Diagnosing"); assert.equal(rqWaits("Cancel my order", all, t), null); assert.equal(rqWaits("Where is my order?", [], t), null);
});
test("the sales of a day come from the books, for the owner and a manager only", () => {
  const c = { ...ctx, canRead: ["sales", "costs", "stock"] }, rows = { ...all, sales: [{ day: "2026-12-25", amount: 100, currency: "RWF" }, { day: "2026-12-25", amount: 50, currency: "RWF" }, { day: "2026-12-24", amount: 9, currency: "USD" }], costs: [{ day: "2026-12-20", amount: 7, currency: "RWF" }] };
  assert.deepEqual(rqTell("How much did we sell yesterday?", rows, c), { q: "Sales · 2026-12-25", a: "RWF 150\nUSD 0" }); assert.equal(rqTell("costs yesterday", rows, c)!.a, "RWF 0");
  assert.deepEqual(rqTell("How much did we sell last week?", { ...rows, sales: [{ day: "2026-12-14", amount: 5, currency: "RWF" }, { day: "2026-12-20", amount: 6, currency: "RWF" }, ...rows.sales] }, c), { q: "Sales · 2026-12-14 – 2026-12-20", a: "RWF 11\nUSD 0" }); assert.equal(rqTell("sales last month", rows, c), null);
  const box = { ...rows, items: [{ id: "a", name: "Rice 5 kg", on_hand: 0, coming: 0 }, { id: "b", name: "Rice 25 kg", on_hand: 0, coming: 0 }], sold: [{ item: "a", day: "2026-12-15", quantity: 2500 }, { item: "a", day: "2026-12-20", quantity: 1000 }, { item: "b", day: "2026-12-21", quantity: 9000 }] } as unknown as Parameters<typeof rqTell>[1];
  assert.deepEqual(rqTell("How much rice 5 kg did we sell last week?", box, c), { q: "Rice 5 kg · Sales · 2026-12-14 – 2026-12-20", a: "3.5" }); assert.deepEqual(rqTell("How much rice did we sell last week?", box, { ...c, role: "stock_staff" }), { q: "Sales · 2026-12-14 – 2026-12-20", a: "Rice 5 kg: 3.5\nRice 25 kg: 0" });
  const two = { ...rows, sales: [{ day: "2026-11-30", amount: 700, currency: "RWF" }, { day: "2026-12-15", amount: 900, currency: "RWF" }, { day: "2026-12-22", amount: 50, currency: "RWF" }], costs: [{ day: "2026-12-16", amount: 1000, currency: "RWF" }] } as unknown as Parameters<typeof rqTell>[1];
  assert.deepEqual(rqTell("What profit did we make last week?", two, c), { q: "2026-12-14 – 2026-12-20", a: "Sales: RWF 900\nCosts: RWF 1000\nWhat is left: RWF -100" });
  assert.equal(rqTell("What profit did we make in November?", two, c), null); assert.equal(rqTell("What profit did we make last week?", { ...two, costs: [] }, c), null); assert.equal(rqTell("What profit did we make last week?", two, { ...c, role: "cashier" }), null);
  assert.deepEqual(rqTell("Did we sell more than last month?", two, c), { q: "Sales", a: "2026-12-01 – 2026-12-26: RWF 950\n2026-11-01 – 2026-11-30: RWF 700" });
  assert.deepEqual(rqTell("What did we sell most this month?", box, c), { q: "Sales · 2026-12-01 – 2026-12-26", a: "1. Rice 25 kg: 9\n2. Rice 5 kg: 3.5" }); assert.equal(rqTell("best sellers in November", box, c), null);
  assert.equal(rqTell("How much rice did we sell last week?", box, { ...c, role: "cashier" }), null); assert.equal(rqTell("rice sales in November", box, c), null);
  assert.equal(rqTell("How much did we sell yesterday?", rows, { ...c, role: "cashier" }), null); assert.equal(rqTell("sales yesterday", all, c), null);
});
test("what the business itself owes comes from its suppliers' bills, never mixed with what customers owe", () => {
  const bills = [{ id: "KP-7", supplier: "Kivu Paper", due: "2026-12-20", left: 300, currency: "RWF" }, { id: "KP-9", supplier: "Kivu Paper", due: "2026-12-30", left: 450, currency: "RWF" }, { id: "UF-1", supplier: "Umoja Foods", due: "2026-12-24", left: 80, currency: "RWF" }, { id: "UF-2", supplier: "Umoja Foods", due: "2026-12-24", left: 999, currency: "RWF", held: true }], own = { ...all, bills };
  assert.deepEqual(rqTell("What do we owe Kivu Paper?", own, ctx), { q: "Owed to suppliers · Kivu Paper", a: "RWF 750 (2)\n• KP-7 · Kivu Paper: RWF 300 · Days late: 6\n• KP-9 · Kivu Paper: RWF 450 · 2026-12-30" });   // 300 + 450
  assert.deepEqual(rqTell("Which bills are due this week?", own, ctx), { q: "Owed to suppliers · 2026-12-21 – 2026-12-27", a: "RWF 80 (1)\n• UF-1 · Umoja Foods: RWF 80 · Days late: 2\nWaiting for approval: 1" });
  assert.match(rqTell("How much do we owe?", own, ctx)!.a, /^RWF 830 \(3\)/); assert.match(rqTell("Which bills are late?", own, ctx)!.a, /^RWF 380 \(2\)/); assert.match(rqTell("How much does everyone owe us together?", own, ctx)!.a, /^Owed to you: RWF 500/);
  assert.equal(rqTell("What do we owe Kivu Paper?", own, { ...ctx, role: "cashier" }), null); assert.equal(rqTell("What do we owe Kivu Paper?", all, ctx), null); assert.equal(rqTell("How much do we owe?", { ...all, bills: [] }, ctx)!.a, "0 (0)");
});
test("the money there is now comes from the books, account by account", () => {
  const own = { ...all, cash: [{ name: "Bank", amount: 9000, currency: "RWF" }, { name: "Cash", amount: 400, currency: "RWF" }, { name: "USD account", amount: 70, currency: "USD" }] };
  assert.deepEqual(rqTell("How much money do we have in the bank?", own, ctx), { q: "From your records · 2026-12-26", a: "RWF 9400 · USD 70\n• Bank: RWF 9000\n• Cash: RWF 400\n• USD account: USD 70" });
  assert.equal(rqTell("bank balance", own, { ...ctx, role: "cashier" }), null); assert.equal(rqTell("bank balance last month", own, ctx), null);
});
test("who is on leave comes from LynkHR for whom the asker may see, and never says why", () => {
  const own = { ...all, away: (from: string, to: string) => [{ name: "Ana", from: "2026-12-24", to: "2026-12-31" }, { name: "Lee", from: null, to: null }].filter((x) => !x.from || x.from <= to && x.to! >= from) };
  assert.deepEqual(rqTell("Who is on leave today?", own, ctx), { q: "On leave · 2026-12-26", a: "• Ana: 2026-12-24 – 2026-12-31\n• Lee" });
  assert.equal(rqTell("Who is on leave today?", { ...all, away: () => [] }, ctx)!.a, "Nobody"); assert.equal(rqTell("Who is on leave today?", all, ctx), null); assert.equal(rqTell("Who is on sick leave?", own, ctx), null);
});
test("what is booked comes from LynkBooking, and never for whom", () => {
  const row = (day: string, start: number, what: string) => ({ id: what, day, start, end: start + 45, with: what, state: "confirmed" as const }), rows = [row("2026-12-26", 545, "Haircut · Chair 1"), row("2026-12-27", 600, "Yoga (12)")], own = { ...all, booked: (from: string, to: string) => rows.filter((x) => x.day >= from && x.day <= to) }, on = { ...ctx, canRead: [...ctx.canRead, "bookings"] };
  assert.deepEqual(rqTell("What bookings do we have today?", own, on), { q: "From your records · 2026-12-26", a: "Booking: 1\n• 09:05 – 09:50 · Haircut · Chair 1" });
  assert.equal(rqTell("bookings this week", own, on)!.a, "Booking: 2\n• 2026-12-26 · 09:05 – 09:50 · Haircut · Chair 1\n• 2026-12-27 · 10:00 – 10:45 · Yoga (12)"); assert.equal(rqTell("What bookings do we have today?", own, ctx), null);
});
