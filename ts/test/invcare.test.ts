/** LynkInv, every option the leaders have, pieces 2 and 3: the customer, messages, repeats, costs passed on, reports and proposals.
 *  Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInvoices, ivStep } from "../src/invlive.js";
import { LiveInvCare } from "../src/invcare.js";
import { LiveBooks } from "../src/acclive.js";
import type { LiveSales } from "../src/saleslive.js";

const people = [{ id: "o", role: "owner" }, { id: "m", role: "manager" }];
const start = (day = "2026-12-10"): { L: LiveInvoices; C: LiveInvCare; c: string; at: (d: string) => void } => { let d = day; const L = new LiveInvoices(people, () => d); const c = L.addCustomer({ name: "Kofi", currency: "USD", terms: "net_14", channels: ["email"] }).id!; return { L, C: new LiveInvCare(L, () => d), c, at: (x) => { d = x; } }; };
const send = (L: LiveInvoices, c: string, unit: number, tax = 1800, more = {}): string => L.issue(L.draft({ customer: c, lines: [{ text: "Work", qty: 1000, unit, tax_bp: tax }], more }, "o").id!, "o").id!;

test("Paid early: the discount is taken off with its tax by a credit note, once; a day too late nothing is taken off", () => {
  const { L, c, at } = start(), B = new LiveBooks(people.map((p) => ({ ...p, name: p.id })) as never); B.startIn("US"); L.link(B);
  const a = send(L, c, 10_000, 1800, { early: { bp: 200, days: 10 } }), b = send(L, c, 10_000, 1800, { early: { bp: 200, days: 10 } });   // 118.00; 2 % = 2.36; pay 115.64 until 20 December
  assert.deepEqual(L.early(L.inv(a)!), { off: 236, pay: 11564, until: "2026-12-20" }); at("2026-12-20"); L.receive({ customer: c, currency: "USD", amount: 11564, way: "cash", ref: "", invoices: [a] }, "o");
  assert.equal(L.inv(a)!.state, "paid"); const cn = L.invoices.find((i) => i.kind === "credit_note")!; assert.deepEqual([cn.of, cn.total, cn.tax], [a, -236, -36]);   // 236 x 18 / 118 = 36
  at("2026-12-21"); L.receive({ customer: c, currency: "USD", amount: 11564, way: "cash", ref: "", invoices: [b] }, "o"); assert.equal(L.open(L.inv(b)!), 236); assert.equal(L.invoices.filter((i) => i.kind === "credit_note").length, 1);
});
test("A customer's details are checked together; no reminders to one customer, or for one invoice; own days", () => {
  const { L, c, at } = start(); assert.equal(L.changeCustomer(c, { off_bp: 10000 }).why, "ivd_why_off"); assert.equal(L.changeCustomer(c, { name: "K", early: { bp: 200, days: 0 } }).why, "ivc_why_early"); assert.equal(L.customers[0]!.name, "Kofi"); assert.equal(L.changeCustomer(c, { people: [{ name: "Ama", job: "", email: "ama", gets: true }] }).why, "ivc_why_people"); assert.equal(L.changeCustomer(c, { people: [{ name: "Ama", job: "", email: "", phone: "12", gets: false }] }).why, "gw_why_bad_phone");
  assert.ok(L.changeCustomer(c, { people: [{ name: "Ama", job: "Buyer", email: "ama@example.com", gets: true }, { name: "Yaw", job: "", email: "", gets: false }] }).ok); assert.deepEqual(new LiveInvCare(L, () => "").to(L.customers[0]!), ["ama@example.com"]);
  assert.equal(L.setReminders({ before: 3, friendly: 5, firm: 5, final: 9 }).why, "ivc_why_days"); assert.ok(L.setReminders({ before: 0, friendly: 2, firm: 4, final: 6 }).ok); const a = send(L, c, 1000), b = send(L, c, 1000); L.inv(b)!.quiet = true;   // due 24 December
  at("2026-12-25"); assert.deepEqual(L.tick(), { overdue: 2, reminders: 0 }); at("2026-12-26"); assert.equal(L.tick().reminders, 1); assert.deepEqual([L.inv(a)!.reminders, L.inv(b)!.reminders], [["friendly"], []]); L.changeCustomer(c, { quiet: true }); at("2026-12-28"); assert.equal(L.tick().reminders, 0);
});
test("Own words: the blanks are filled, an unknown one is refused", () => {
  const { C } = start(), fill = { name: "Kofi", no: "INV-1", amount: "5 USD", date: "2026-12-24", business: "Us" }; assert.equal(C.setMail("issued", { subject: "Hi {nmae}", text: "x" }).why, "ivc_why_blank"); assert.equal(C.setMail("issued", { subject: " ", text: "x" }).why, "ivc_why_mail");
  assert.deepEqual(C.mail("issued", { subject: "A {no}", text: "{name}" }, fill), { subject: "A INV-1", text: "Kofi" }); assert.ok(C.setMail("issued", { subject: "{business}: {no}", text: "Pay {amount} by {date}" }).ok); assert.deepEqual(C.mail("issued", { subject: "A", text: "B" }, fill), { subject: "Us: INV-1", text: "Pay 5 USD by 2026-12-24" });
});
test("Repeats: every rhythm from its first day, several items, a free start, an end by day or by number", () => {
  assert.deepEqual([1, 2, 3].map((n) => ivStep("2026-12-31", n, { unit: "month", n: 1 })), ["2027-01-31", "2027-02-28", "2027-03-31"]); assert.equal(ivStep("2026-12-31", 1, { unit: "week", n: 2 }), "2027-01-14"); assert.equal(ivStep("2024-02-29", 1, { unit: "month", n: 12 }), "2025-02-28");
  const { L, c, at } = start("2026-12-01"); assert.equal(L.addSubscription({ customer: c, text: "Care", price: 1000, tax_bp: 0, start: "2026-12-01", every: { unit: "day", n: 0 } }).why, "ivc_why_every"); assert.equal(L.addSubscription({ customer: c, text: "Care", price: 1000, tax_bp: 0, start: "2026-12-01", ends: "2026-12-01" }).why, "ivc_why_ends");
  assert.ok(L.addSubscription({ customer: c, text: "Care", price: 1000, tax_bp: 0, start: "2026-12-01", every: { unit: "week", n: 1 }, times: 4, more: [{ text: "Soap", qty: 2000, unit: 150, tax_bp: 0 }], off: { bp: 10000, times: 1 } }).ok);
  at("2027-03-01"); assert.equal(L.runSubscriptions("o").length, 3); assert.equal(L.subs[0]!.state, "ended"); assert.deepEqual(L.invoices.map((i) => i.total), [1300, 1300, 1300]); assert.deepEqual(L.runSubscriptions("o"), []);   // four times, the first free: 10.00 + 2 x 1.50
  assert.ok(L.addSubscription({ customer: c, text: "Half", price: 1000, tax_bp: 1800, start: "2027-03-01", ends: "2027-05-01", off: { bp: 5000, times: 1 } }).ok); at("2027-06-01"); assert.equal(L.runSubscriptions("o").length, 2); assert.deepEqual(L.invoices.slice(-2).map((i) => i.total), [590, 1180]);   // 5.00 + 0.90, then 11.80
});
test("Costs are passed on once, with what we add, and come back when the draft is dropped", () => {
  const { L, C, c } = start(), B = new LiveBooks(people.map((p) => ({ ...p, name: p.id })) as never); B.startIn("US"); B.actor = "o"; L.link(B); assert.ok(B.ownerIn({ date: "2026-12-01", amount: 100_000, way: "bank", by: "o" }).ok);
  const acct = Object.entries(B.chart()).find(([k, a]) => a!.type === "expense" && B.plain(k))![0]; const r = B.expense({ date: "2026-12-02", account: acct, net: 5_000, taxBp: 0, way: "bank", ref: "Taxi", by: "o" }); assert.ok(r.ok, r.why ?? "");
  const K = C.costs(B); assert.equal(K.length, 1); assert.equal(C.passOn({ customer: c, costs: [], addBp: 0, taxBp: 0 }, "o").why, "ivc_why_costs"); const d = C.passOn({ customer: c, costs: [{ id: K[0]!.id, amount: 5_000, text: "Taxi" }], addBp: 1000, taxBp: 1800 }, "o"); assert.ok(d.ok); assert.equal(L.inv(d.id!)!.total, 6490);   // 50.00 + 10 % = 55.00; 18 % = 9.90
  assert.equal(C.costs(B).length, 0); assert.equal(C.passOn({ customer: c, costs: [{ id: K[0]!.id, amount: 1, text: "x" }], addBp: 0, taxBp: 0 }, "o").why, "iv_why_twice"); L.dropDraft(d.id!); assert.equal(C.costs(B).length, 1);
});
test("Reports: sold, tax by rate with credit notes taken off, days to pay, money that should come in", () => {
  const { L, C, c, at } = start("2026-12-01"), a = send(L, c, 10_000), b = send(L, c, 5_000, 0); L.creditNote(a, 1_180, "Late", "o");   // 118.00 and 50.00; 11.80 back = 10.00 + 1.80
  assert.deepEqual(C.sold("customer", "2026-12-01", "2026-12-31", "USD"), [{ key: c, name: "Kofi", n: 2, amount: 14_000 }]); assert.deepEqual(C.tax("2026-12-01", "2026-12-31", "USD"), [{ name: "18%", net: 9_000, tax: 1_620 }, { name: "0%", net: 5_000, tax: 0 }]); assert.equal(C.sold("item", "2026-12-01", "2026-12-31", "USD").reduce((s, x) => s + x.amount, 0), 14_000);
  at("2026-12-21"); L.receive({ customer: c, currency: "USD", amount: 5_000, way: "cash", ref: "", invoices: [b] }, "o"); assert.deepEqual(C.daysToPay("2026-12-01", "2026-12-31"), [{ customer: c, name: "Kofi", n: 1, days: 20, late: 1 }]);
  at("2026-12-01"); L.addSubscription({ customer: c, text: "Care", price: 1_000, tax_bp: 0, start: "2026-12-10", every: { unit: "week", n: 1 }, times: 2 }); const W = C.coming(4, "USD"); assert.deepEqual(W.map((w) => [w.from, w.owed, w.repeats]), [["2026-12-01", 0, 0], ["2026-12-08", 0, 1_000], ["2026-12-15", 10_620, 1_000], ["2026-12-22", 0, 0]]);   // 118.00 - 11.80 due 15 December
});
test("A proposal holds one to four sent quotes of one customer; choosing one turns the others down", () => {
  const { C } = start(), Q = [["Q-1", "Kofi", "issued"], ["Q-2", "Kofi", "viewed"], ["Q-3", "Yaa", "issued"], ["Q-4", "Kofi", "draft"]].map(([no, customer, state]) => ({ no, customer, state, lines: [], orderDiscBp: 0, day: "2026-12-10" })), S = { quotes: Q, respond: (no: string, a: string) => { const q = Q.find((x) => x.no === no)!; if (!["issued", "viewed"].includes(q.state!)) return { ok: false, why: "so_why_state" }; q.state = a; return { ok: true, id: no }; }, lineNet: () => 0 } as unknown as LiveSales;
  const part = [{ heading: "Roof", text: "New", picture: null }]; assert.equal(C.propose({ customer: "Kofi", title: "", parts: part, quotes: ["Q-1"] }, S).why, "ivc_why_words"); assert.equal(C.propose({ customer: "Kofi", title: "Roof", parts: part, quotes: [] }, S).why, "ivc_why_quotes"); assert.equal(C.propose({ customer: "Kofi", title: "Roof", parts: part, quotes: ["Q-1", "Q-3"] }, S).why, "ivc_why_other");
  const d = C.propose({ customer: "Kofi", title: "Roof", parts: part, quotes: ["Q-1", "Q-4"] }, S).id!; assert.equal(C.sendProposal(d, S).why, "ivc_why_unsent"); assert.ok(C.propose({ customer: "Kofi", title: "Roof", parts: part, quotes: ["Q-1", "Q-2"] }, S, d).ok); assert.ok(C.sendProposal(d, S).ok); assert.ok(C.choose(d, "Q-2", S).ok);
  assert.deepEqual(Q.map((q) => q.state), ["rejected", "accepted", "issued", "draft"]); assert.equal(C.choose(d, "Q-1", S).ok, false); assert.deepEqual([C.quotes(S, "2026-12-01", "2026-12-31").won.n, C.quotes(S, "2026-12-01", "2026-12-31").lost.n, C.quotes(S, "2026-12-01", "2026-12-31").open.n], [1, 1, 1]);
});
