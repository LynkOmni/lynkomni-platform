import { test } from "node:test";
import assert from "node:assert/strict";
import { DataGrid } from "../src/datagrid.js";
import { AccView } from "../src/accview.js";

const t = (k: string, v?: Record<string, string | number>): string => (v ? `${k}${JSON.stringify(v)}` : k);

test("rows are typed, added, removed and pasted from a spreadsheet", () => {
  const g = new DataGrid("x", [{ key: "account", label: "a", kind: "choice", options: [["1000", "1000 Cash"], ["4000", "4000 Sales"]] }, { key: "amount", label: "b", kind: "amount" }], 1, { account: "1000" });
  assert.equal(g.filled().length, 0);
  g.input("x:paste", "4000\t12.50\n1000\t3\n"); assert.equal(g.act("x:fill"), 2);
  assert.deepEqual(g.rows, [{ account: "4000", amount: "12.50" }, { account: "1000", amount: "3" }]);
  g.act("x:add"); assert.equal(g.rows.length, 3); g.act("x:del:2"); assert.equal(g.rows.length, 2);
  assert.equal(g.act("y:add"), -1);
  assert.ok(g.html(t, (s) => s, "p", ["acl_why_amount", null]).includes("dg-why"));
});

test("LynkAcc takes a journal from the table and many statement lines at once", () => {
  const v = new AccView({ t, money: (n) => String(n), icon: () => "", chip: () => "", today: "2026-12-02", taxBp: () => 0 });
  v.who = "u-owner"; v.act("of:acc:kind:journal"); v.draw("acc_record");
  v.input("of:acc:grid:jl:0:account", "6000"); v.input("of:acc:grid:jl:0:debit", "10"); v.input("of:acc:grid:jl:0:credit", "5");
  v.input("of:acc:grid:jl:1:account", "1000"); v.input("of:acc:grid:jl:1:credit", "10");
  v.act("of:acc:save"); assert.equal(v.books.pending.length, 0);
  assert.ok(v.draw("acc_record").includes("acl_why_one_side"));
  v.input("of:acc:grid:jl:0:credit", ""); v.act("of:acc:save"); assert.equal(v.books.pending.length, 1);
  v.draw("acc_bank"); v.input("of:acc:grid:bl:paste", "2026-12-01\t500.00\ttransfer\tDeposit\n2026-12-02\t-20\tother\tFee"); v.act("of:acc:grid:bl:fill"); v.act("of:acc:banklines");
  assert.equal(v.books.bank.length, 2); assert.equal(v.books.bank[1]!.amount, -2000);
  const doc = v.docFor("acc_reports"); assert.ok(doc.sections.length >= 6 && doc.title.startsWith("of_page_acc_reports"));
});

test("a finished result is sent by email or as a statement in a chat, queued while offline", () => {
  let on = false;
  const v = new AccView({ t, money: (n) => String(n), icon: () => "", chip: (s) => `[${s}]`, today: "2026-12-02", taxBp: () => 0, online: () => on });
  v.act("of:acc:sample");
  v.act("of:acc:sendopen:acc_reports"); v.input("of:acc:sendto", "not-an-email"); v.act("of:acc:send:acc_reports");
  assert.equal(v.sends.items.length, 0); assert.equal(v.note?.text, "of_send_why_email");
  v.input("of:acc:sendto", "accountant@example.com"); v.act("of:acc:send:acc_reports");
  assert.equal(v.sends.items[0]!.state, "queued");
  on = true; v.draw("acc_reports"); assert.equal(v.sends.items[0]!.state, "sent");
  v.act("of:acc:sendopen:acc_reconcile"); v.act("of:acc:sendway:chat"); v.input("of:acc:sendcustomer", "Sample customer"); v.act("of:acc:send:acc_reconcile");
  assert.deepEqual([v.sends.items[0]!.way, v.sends.items[0]!.card, v.sends.items[0]!.to], ["chat", "statement", "Sample customer"]);
  v.sends.cloudAnswer(v.sends.items[0]!.id, "accepted"); assert.ok(v.draw("acc_reconcile").includes("[accepted]"));
});
