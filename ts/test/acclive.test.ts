import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks, sampleBooks, taxOf } from "../src/acclive.js";

const PEOPLE = [{ id: "u-amina", role: "staff" }, { id: "u-jean", role: "manager" }, { id: "u-owner", role: "owner" }];

test("a sale, a cost and money in post balanced entries and the statements follow them", () => {
  const L = new LiveBooks(PEOPLE);
  assert.ok(L.ownerIn({ date: "2026-11-01", amount: 100000, way: "bank", by: "u-owner" }).ok);
  assert.ok(L.sale({ date: "2026-11-02", net: 50000, taxBp: 1800, way: "cash", ref: "", by: "u-amina" }).ok);
  assert.ok(L.expense({ date: "2026-11-03", account: "6000", net: 20000, taxBp: 0, way: "bank", ref: "", by: "u-owner" }).ok);
  const r = L.report();
  assert.equal(r.balanced, true);
  assert.equal(r.income, 50000);
  assert.equal(L.balance("1000"), 50000 + taxOf(50000, 1800));
  assert.equal(L.balance("1020"), 80000);
  assert.equal(L.summary().tax_due, 9000);
});

test("a bill waits for another person whose role may approve its amount, then is owed, then paid", () => {
  const L = new LiveBooks(PEOPLE);
  const id = L.enterBill({ date: "2026-11-04", due: "2026-11-30", supplier: "Paper shop", account: "6000", net: 40000, taxBp: 0, by: "u-amina" }).id!;
  assert.equal(L.entries.length, 0, "nothing posts before approval");
  assert.equal(L.approveBill(id, "u-amina").why, "acl_why_own");
  assert.equal(L.approveBill(id, "u-jean").ok, true);
  assert.equal(L.summary().owed_to_suppliers, 40000);
  assert.equal(L.payBill(id, { date: "2026-11-10", way: "bank", by: "u-owner" }).ok, true);
  assert.equal(L.summary().owed_to_suppliers, 0);
  const big = L.enterBill({ date: "2026-11-04", due: "2026-11-30", supplier: "Builder", account: "6000", net: 900000, taxBp: 0, by: "u-jean" }).id!;
  assert.equal(L.approveBill(big, "u-amina").why, "acl_why_role", "staff may not approve a large bill");
});

test("unbalanced, unknown or locked entries never post; a journal and the lock date need a second person", () => {
  const L = new LiveBooks(PEOPLE);
  assert.equal(L.prepareJournal({ date: "2026-11-05", lines: [["6000", 100, 0], ["1000", 0, 90]], ref: "x", by: "u-jean" }).why, "acl_why_balance");
  assert.equal(L.prepareJournal({ date: "2026-11-05", lines: [["9999", 100, 0], ["1000", 0, 100]], ref: "x", by: "u-jean" }).why, "acl_why_account");
  const j = L.prepareJournal({ date: "2026-11-05", lines: [["6000", 100, 0], ["1000", 0, 100]], ref: "fix", by: "u-jean" }).id!;
  assert.equal(L.approvePending(j, "u-jean").ok, false);
  assert.equal(L.approvePending(j, "u-owner").ok, true);
  const lock = L.prepareLock("2026-11-30", "u-jean").id!;
  assert.equal(L.lock, null);
  L.approvePending(lock, "u-owner");
  assert.equal(L.lock, "2026-11-30");
  assert.equal(L.sale({ date: "2026-11-20", net: 1000, taxBp: 0, way: "cash", ref: "", by: "u-amina" }).why, "acl_why_locked");
  assert.equal(L.trail[0]?.ok, false, "the refusal is in the trail");
});

test("bank lines are matched only when a person confirms, and an unknown line can be recorded from itself", () => {
  const L = sampleBooks(PEOPLE, 1800);
  const s = L.suggestions();
  assert.ok(s.pairs.length >= 2);
  const [line, entry] = s.pairs[0]!;
  assert.ok(L.confirmMatch(line, entry).ok);
  const fee = L.bank.find((l) => l.amount === -2500)!;
  assert.ok(L.recordFromBank(fee.id, { account: "6100", by: "u-owner" }).ok);
  assert.equal(L.report().balanced, true);
  assert.ok(L.journalCsv().startsWith("entry,date,kind,reference,account,debit,credit"));
});

test("a reversal is a new entry approved by someone else and the original is never changed", () => {
  const L = new LiveBooks(PEOPLE);
  const e = L.sale({ date: "2026-11-02", net: 5000, taxBp: 0, way: "cash", ref: "", by: "u-amina" }).id!;
  const p = L.prepareReversal(e, { date: "2026-11-03", by: "u-amina" }).id!;
  assert.ok(L.approvePending(p, "u-jean").ok);
  assert.equal(L.entries.length, 2);
  assert.equal(L.balance("1000"), 0);
  assert.ok(L.entries[0]!.reversedBy);
});

test("own accounts sit under a chart account and add into it", () => {
  const L = new LiveBooks(PEOPLE);
  const rent = L.addAccount("Rent", "6000").id!;
  L.expense({ date: "2026-11-02", account: rent, net: 7000, taxBp: 0, way: "cash", ref: "", by: "u-owner" });
  assert.equal(L.tb()["6000"], 7000);
  assert.equal(L.addAccount("Rent", "6000").why, "acl_why_duplicate");
});
