import test from "node:test";
import assert from "node:assert/strict";
import { MyExpenses, xpSample } from "../src/myexpenses.js";
import { ptStatement, ptStatementDoc } from "../src/portalbuyer.js";
import { PT_SAMPLE } from "../src/portalsample.generated.js";
import type { PtView } from "../src/portallive.js";

const look = (online = true) => { const late: (() => void)[] = []; let on = online; return { late, go: (x: boolean) => { on = x; }, c: { t: (k: string) => k, icon: () => "", lang: () => "en", today: () => "2026-12-25", prefix: "xp:", online: () => on, money: (n: number) => (n / 100).toFixed(2), decimals: () => 2, chip: (s: string) => `[${s}]`, later: (f: () => void) => { late.push(f); }, draw: () => undefined } }; };

test("a person begins a claim, adds what they paid and sends it to their manager; they never approve it", () => {
  const X = xpSample("2026-12-25", 100, "USD", (k) => k), h = look(), M = new MyExpenses(h.c as never, X, "me");
  assert.equal(X.claims.length, 2); assert.equal(X.claims[0]!.state, "approved"); assert.equal(X.total(X.claims[0]!), 10200);   // 12.00 + 90.00
  M.act("xp:new"); assert.match(M.html(), /xp_need_title/);
  M.input("xp:title", "Trade fair"); M.act("xp:new"); const c = X.claims[2]!; assert.equal(c.title, "Trade fair");
  M.input("xp:shop", "Metro"); M.input("xp:amount", "0"); M.act("xp:add"); assert.match(M.html(), /pay_why_amount/);
  M.input("xp:amount", "30.00"); M.act("xp:add"); assert.match(M.html(), /xp_need_receipt/, "above 25.00 a receipt is needed"); assert.equal(c.lines.length, 0);
  M.input("xp:amount", "19.50"); M.act("xp:add"); assert.equal(c.lines[0]!.amount, 1950);
  M.act(`xp:send:${c.id}`); assert.equal(c.state, "submitted"); assert.equal(X.approve(c.id, "me").ok, false, "nobody approves their own");
});
test("offline a claim waits on the device and is sent when the network is back", () => {
  const X = xpSample("2026-12-25", 100, "USD", (k) => k), h = look(false), M = new MyExpenses(h.c as never, X, "me"); M.act("xp:send:EXP-1002");
  assert.match(M.html(), /xp_waits/); assert.match(M.html(), /\[queued\]/); h.go(true); h.late.splice(0).forEach((f) => f()); assert.doesNotMatch(M.html(), /\[queued\]/);
});
test("the statement ends on what LynkInv says is owed, and each invoice's lines add up to its total", () => {
  for (const v of PT_SAMPLE.views as unknown as PtView[]) {
    const rows = ptStatement(v); assert.equal(rows.at(-1)!.balance, v.open - v.credit); assert.ok(!rows.some((r) => r.what === "*"));
    for (const i of v.invoices) assert.equal(i.lines.reduce((s, l) => s + l.total, 0), i.total);
    assert.equal(ptStatementDoc(v, (k) => k, (n) => String(n), "2026-12-01", "en", "ltr").sections[0]!.table!.rows.length, rows.length);
  }
  const [t1] = PT_SAMPLE.views as unknown as PtView[]; assert.equal(ptStatement({ ...t1!, open: t1!.open - 700 }, "2026-12-02").at(-1)!.out, 700, "a write-off is its own line");
});
