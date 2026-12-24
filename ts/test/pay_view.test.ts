/** LynkHR's payroll page (ts/src/payview.ts) by its own buttons: a run goes from the page to LynkAcc and is paid, an open shift is
 *  posted by a button of its own, and a run in another currency shows that currency. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PayView, moneyIn } from "../src/payview.js";
import { WorkforceView } from "../src/workforceview.js";
import { LiveBooks } from "../src/acclive.js";

const t = (k: string): string => k, money = (n: number): string => `€${n}`;
test("the payroll page posts a run to LynkAcc and marks it paid; posting an open shift is another button", () => {
  const books = new LiveBooks([{ id: "owner", role: "owner" }, { id: "acc", role: "manager" }] as never); books.gl.entity = { ...books.gl.entity, currency: "EUR" };
  const wf = new WorkforceView({ t, money, icon: () => "", today: "2027-02-10", currency: () => "EUR" } as never), v = new PayView({ t, money, icon: () => "", today: "2027-02-10", wf, books: () => books });
  assert.ok(v.act("wk:py:sample")); const id = v.P.runs[0]!.id; assert.equal(v.P.runs[0]!.state, "approved");
  const page = v.draw("hr_payroll"); assert.ok(page.includes(`data-act="wk:py:post:${id}"`)); assert.ok(v.draw("hr_time").includes('data-act="wk:py:postopen"'));
  const shifts = v.P.openShifts.length;
  v.act(`wk:py:post:${id}`); assert.equal(v.P.runs[0]!.state, "posted", "the run, not an open shift"); assert.equal(v.P.openShifts.length, shifts);
  assert.ok(books.approvePending(v.P.runs[0]!.journal!, "acc").ok);
  v.act(`wk:py:send:${id}`); v.act(`wk:py:confirm:${id}`); assert.equal(v.P.runs[0]!.state, "paid");
  for (const [k, x] of [["osd", "2027-02-12"], ["oss", "09:00"], ["ose", "17:00"], ["osb", "30"]]) v.input(`wk:py:f:${k}`, x!);
  v.act("wk:py:postopen"); assert.equal(v.P.openShifts.length, shifts + 1);
});
test("money in another currency is written with its own code and decimals", () => {
  assert.equal(moneyIn(money, 12_345, "EUR", "EUR"), "€12345"); assert.equal(moneyIn(money, 12_345, "USD", "EUR"), "USD 123.45"); assert.equal(moneyIn(money, -12_345, "JPY", "EUR"), "-JPY 12345");
});
