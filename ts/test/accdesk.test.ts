import test from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { cqAnswer, cqEnd, cqInvite, cqMay, cqOpen, cqRows } from "../src/accclients.js";

const P = [{ id: "o", role: "owner" }, { id: "g", role: "manager" }, { id: "s", role: "staff" }];
const ok = (r: { ok: boolean; why: string | null; id: string | null }): string => { assert.ok(r.ok, r.why ?? ""); return r.id ?? ""; };
function books(): LiveBooks { const B = new LiveBooks(P); B.actor = "g"; ok(B.ownerIn({ date: "2026-10-01", amount: 500_000, way: "bank", by: "g" })); ok(B.ownerIn({ date: "2026-10-01", amount: 50_000, way: "cash", by: "g" })); return B; }
function bill(B: LiveBooks, n: string, net: number, date = "2026-10-02"): string { const id = ok(B.enterBill({ date, supplier: "Ada", account: "6000", net, taxBp: 1_000, by: "s", number: n })); ok(B.approveBill(id, "g")); return id; }

test("a cheque pays a supplier only once somebody else signed it, and its number is used once", () => {
  const B = books(), id = bill(B, "7", 10_000), W = { acct: "1020", no: 41, payee: "Ada", date: "2026-10-05", amount: 11_000, words: "one hundred and ten", what: "Bill 7", bills: ["7"], by: "s" };
  assert.equal(B.writeCheque({ ...W, words: " " }).why, "cq_why_words"); assert.equal(B.writeCheque({ ...W, amount: 11_001 }).why, "cq_why_not_owed"); const c = ok(B.writeCheque(W)); assert.equal(B.balance("1020"), 500_000); assert.equal(B.writeCheque({ ...W, no: 42 }).why, "cq_why_not_owed"); assert.equal(B.nextCheque("1020"), 42);
  assert.equal(B.signCheque(c, "s").why, "acl_why_own"); ok(B.signCheque(c, "g")); assert.equal(B.balance("1020"), 489_000); assert.equal(B.owedTo("Ada"), 0); assert.equal(B.bills.find((b) => b.id === id)!.state, "paid"); assert.equal(B.writeCheque({ ...W, payee: "Somebody", account: "6000" }).why, "cq_why_no_used");
  const l = ok(B.addBankLine({ date: "2026-10-09", amount: -11_000, ref: "CHQ 41" })); assert.equal(B.stopCheque(c, { date: "2026-10-08", why: "", by: "g" }).why, "gl_why_reason"); ok(B.confirmMatch(l, B.cheques[0]!.entry!)); assert.equal(B.cleared(B.cheques[0]!), "2026-10-09"); assert.equal(B.stopCheque(c, { date: "2026-10-10", why: "lost", by: "g" }).why, "cq_why_cleared");
  ok(B.unmatch(l)); ok(B.stopCheque(c, { date: "2026-10-10", why: "lost", by: "g" })); assert.equal(B.balance("1020"), 500_000); assert.equal(B.owedTo("Ada"), 11_000); assert.equal(B.bills.find((b) => b.id === id)!.state, "approved"); assert.equal(B.writeCheque(W).why, "cq_why_no_used");
  const L = LiveBooks.restore(P, B.snapshot()); assert.equal(L.cheques[0]!.why, "lost"); assert.equal(L.nextCheque("1020"), 42);
});
test("customers' cheques wait in the drawer, go to the bank together with cash, and one that comes back is owed again", () => {
  const B = books(); for (const [who, n] of [["Kojo", 30_000], ["Esi", 12_000]] as const) { ok(B.sale({ date: "2026-10-03", net: n, taxBp: 0, way: "credit", ref: `S-${who}`, by: "s", customer: who })); ok(B.received({ date: "2026-10-04", amount: n, way: "cheque", ref: `CH-${who}`, by: "s", customer: who })); }
  assert.equal(B.chequesHeld().length, 2); assert.equal(B.balance("1040"), 42_000); assert.equal(B.balance("1020"), 500_000); const ids = B.chequesHeld().map((h) => h.entry);
  assert.equal(B.makeDeposit({ date: "2026-10-03", acct: "1020", cash: 0, cheques: ids, ref: "", by: "s" }).why, "cq_why_before"); assert.equal(B.makeDeposit({ date: "2026-10-05", acct: "1020", cash: 0, cheques: [], ref: "", by: "s" }).why, "cq_why_empty"); const d = ok(B.makeDeposit({ date: "2026-10-05", acct: "1020", cash: 8_000, cheques: ids, ref: "slip 1", by: "s" }));
  assert.equal(B.balance("1020"), 550_000); assert.equal(B.balance("1040"), 0); assert.equal(B.balance("1000"), 42_000); assert.equal(B.chequesHeld().length, 0); const l = ok(B.addBankLine({ date: "2026-10-05", amount: 50_000, ref: "DEPOSIT" })); ok(B.confirmMatch(l, d));
  const back = ok(B.addBankLine({ date: "2026-10-12", amount: -12_500, ref: "RETURNED", kind: "cheque" })), e = B.returnable(back).find((x) => x.party === "Esi")!; ok(B.returnedCheque(back, { receipt: e.id, by: "s" })); ok(B.approvePending(B.pending[0]!.id, "o")); assert.equal(B.owedBy("Esi"), 12_000); assert.equal(B.balance("6110"), 500);
});
test("a credit card has its own statement, is paid like a move, and never counts as money in the bank", () => {
  const B = books(); assert.equal(B.addCard({ name: "Card 4417 1234 5678 9012", issuer: "X", limit: null, plus: true, by: "g" }).why, "cq_why_card_no"); const c = ok(B.addCard({ name: "Travel card", issuer: "My bank", limit: 100_000, plus: true, by: "g" })); assert.ok(!B.banks.codes().includes(c)); assert.equal(B.summary().bank, 500_000);
  ok(B.useBank(c)); ok(B.importStatement({ name: "card.csv", format: "csv", hash: "h", rows: [{ date: "2026-10-04", amount: 4_000, ref: "FUEL" }], by: "s" })); assert.equal(B.bank[0]!.amount, -4_000); B.recordDirect = true; ok(B.recordFromBank(B.bank[0]!.id, { account: "6000", by: "s" })); assert.equal(B.balance(c), 4_000); assert.equal(B.balance("6000"), 4_000);
  ok(B.moveMoney({ date: "2026-10-20", from: "1020", to: c, amount: 4_000, ref: "", by: "g" })); assert.equal(B.balance(c), 0); assert.equal(B.moveMoney({ date: "2026-10-20", from: c, to: "1020", amount: 1, ref: "", by: "g" }).why, "acl_why_account");
});
test("what is usual for a supplier: the last bill, until the person sets it", () => {
  const B = books(); assert.equal(B.usualFor("Ada"), null); bill(B, "1", 5_000); assert.deepEqual(B.usualFor("ada"), { account: "6000", taxBp: 1_000, set: false }); assert.equal(B.setUsual("Ada", { account: "4000", taxBp: 0 }).why, "acl_why_account"); ok(B.setUsual("Ada", { account: "6120", taxBp: 0 })); assert.deepEqual(B.usualFor("ADA"), { account: "6120", taxBp: 0, set: true });
});
test("an accountant sees a business only while it lets him in, and every look is written there", () => {
  const A = books(), B = books(); bill(B, "9", 1_000); ok(B.addBankLine({ date: "2026-10-05", amount: 5, ref: "?" })); const I = { name: "Yaa", handle: "@yaa.books", from: "2026-10-01", until: "2026-12-31" }; assert.equal(cqInvite(B, { ...I, by: "g" }).why, "cq_why_owner"); ok(cqInvite(B, { ...I, by: "o" })); assert.equal(cqInvite(B, { ...I, by: "o" }).why, "cq_why_helper_in");
  const C = [{ id: "a", name: "A", books: A }, { id: "b", name: "B", books: B }]; assert.deepEqual(cqRows(C, "yaa.books", "2026-10-10").map((r) => [r.id, r.ok]), [["b", false]]); assert.equal(cqOpen(C[1]!, "yaa.books", "2026-10-10").why, "cq_why_not_in"); ok(cqAnswer(B, "yaa.books", true));
  const r = cqRows(C, "yaa.books", "2026-10-10")[0]!; assert.equal(r.bank, 1); assert.equal(r.approve, 0); ok(cqOpen(C[1]!, "yaa.books", "2026-10-10")); assert.equal(B.trail[0]!.key, "cq_t_looked"); assert.equal(cqMay(B, "yaa.books", "2027-01-01"), null); ok(cqEnd(B, "yaa.books")); assert.deepEqual(cqRows(C, "yaa.books", "2026-10-10"), []);
});
