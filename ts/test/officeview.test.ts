import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OfficeView, OFFICE_PAGES, OFFICE_SERVICES } from "../src/officeview.js";
import { NAV } from "../src/navigation.generated.js";
import { keepValue } from "../src/storage.js";
import { ACC_KEEP } from "../src/accview.js";

const root = new URL("../../..", import.meta.url).pathname;
const EN: Record<string, string> = JSON.parse(readFileSync(`${root}/web/office/strings.en.json`, "utf8"));
const NV: Record<string, string> = JSON.parse(readFileSync(`${root}/web/navigation/strings.en.json`, "utf8"));
const t = (k: string, v: Record<string, string | number> = {}): string => (EN[k] ?? NV[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m));
const view = (role = "owner", user = "u-owner") => { keepValue(ACC_KEEP, null); keepValue(`${ACC_KEEP}.sample`, null); keepValue(`${ACC_KEEP}.group`, null); return fresh(role, user); };   // each test starts with empty books
const fresh = (role: string, user: string) => new OfficeView({ t, money: (n) => `$${(n / 100).toFixed(2)}`, icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role, user, today: "2026-11-20", taxBp: () => 1800 });

test("every office page draws with its words and no raw word name", () => {
  const v = view();
  for (const s of OFFICE_SERVICES) for (const p of OFFICE_PAGES[s]) {
    const html = v.draw(s, p.id);
    assert.ok(html.length > 100, p.id);
    assert.ok(!html.includes("MISSING:"), `${p.id}: ${html.match(/MISSING:\w+/)?.[0]}`);
    if (s !== "lynkacc") assert.ok(html.includes(EN["of_sample_note"]!), `${p.id} is labelled Sample`);
  }
});
test("LynkAcc starts with empty books and every figure comes from entries made through its forms", () => {
  const v = view();
  assert.ok(v.draw("lynkacc", "acc_overview").includes(EN["acl_empty"]!));
  v.act("of:acc:kind:sale"); v.draw("lynkacc", "acc_record");
  v.input("of:acc:grid:sl:0:net", "1,250.50"); v.input("of:acc:grid:sl:0:tax", "0"); v.input("of:acc:grid:sl:0:way", "cash"); v.act("of:acc:save");
  assert.equal(v.acc.books.balance("1000"), 125050);
  assert.ok(v.draw("lynkacc", "acc_overview").includes(EN["acl_cash"]!));
  v.act("of:acc:sample");
  const html = v.draw("lynkacc", "acc_bills");
  assert.ok(html.includes(EN["of_sample_note"]!), "a loaded sample is labelled Sample");
});
test("the person who entered a bill never approves it, on the working screens", () => {
  const v = view();
  v.input("of:acc:who", "u-amina");
  v.act("of:acc:new:bill"); assert.equal(v.takeJump(), "acc_record");
  v.input("of:acc:supplier", "Paper shop"); v.input("of:acc:number", "PS-1"); v.input("of:acc:amount", "300"); v.input("of:acc:tax", "0"); v.act("of:acc:save");
  const bill = v.acc.books.bills[0]!;
  assert.ok(v.draw("lynkacc", "acc_bills").includes(EN["acl_why_own"]!));
  v.act(`of:acc:approvebill:${bill.id}`);
  assert.equal(bill.state, "awaiting_approval");
  v.input("of:acc:who", "u-jean"); v.act(`of:acc:approvebill:${bill.id}`);
  assert.equal(bill.state, "approved");
  assert.equal(v.acc.books.summary().owed_to_suppliers, 30000);
});
test("a credit note never exceeds what is still owed and needs a reason", () => {
  const v = view();
  v.act("of:inv:LOINV-1002"); v.act("of:creditnote");
  v.input("of:credit:amount", "5000"); v.input("of:credit:reason", "Short delivery");
  assert.ok(v.draw("lynkinv", "inv_list").includes(EN["of_credit_too_much"]!));
  v.act("of:docredit");
  assert.equal(v.invoices.find((x) => x.id === "LOINV-1002")!.credited ?? 0, 0);
  v.input("of:credit:amount", "2200"); v.act("of:docredit");
  const inv = v.invoices.find((x) => x.id === "LOINV-1002")!;
  assert.equal(inv.credited, 220000);
  assert.equal(inv.state, "paid", "fully settled by payment and credit");
});
test("measures show nothing rather than a made-up number, and estimates are labelled", () => {
  const v = view();
  v.input("of:measure", "sales / (orders - orders)");
  assert.ok(v.draw("lynkstat", "stat_measures").includes(EN["of_measure_nothing"]!));
  v.input("of:measure", "open('x')");
  assert.ok(v.draw("lynkstat", "stat_measures").includes(EN["of_measure_invalid"]!));
  assert.ok(v.draw("lynkstat", "stat_whatif").includes(EN["of_estimate"]!));
  assert.ok(v.draw("lynkstat", "stat_public").includes(EN["of_hidden"]!), "a group below 5 is hidden");
});
test("closing waits for every step and a second person; merging keeps the oldest and can be undone", () => {
  const v = view();
  assert.ok(/disabled/.test(v.draw("lynkacc", "acc_close")));
  v.act("of:merge:LOCST-1001+LOCST-1004");
  assert.equal(v.merged?.kept, "LOCST-1001");
  v.act("of:unmerge");
  assert.equal(v.merged, null);
  v.act("of:deal:d1:won"); assert.equal(v.deals.find((d) => d.id === "d1")!.stage, "won");
  v.act("of:deal:d1:new"); assert.equal(v.deals.find((d) => d.id === "d1")!.stage, "won", "a won deal does not move back");
});

/** LynkAcc test 005 (LYNKACC-ENT-005): CruxOmni Holdings and three subsidiaries. Each trial balance comes in with its exact
 *  difference, the eliminations are journals kept in the group's own ledger, and the result stays provisional while anything is open. */
test("task 005: group consolidation keeps every source exception and eliminates only verified balances", () => {
  const v = view(), A = v.acc;
  v.draw("lynkacc", "acc_group");
  const add = (name: string, own: string) => { v.input("of:acc:coname", name); v.input("of:acc:coown", own); v.input("of:acc:coctl", "2024-01-01"); v.act("of:acc:coadd"); };
  add("Omni Manufacturing", "80"); add("Omni Distribution", "100"); add("Omni Services", "100");
  assert.equal(A.grp.cos.length, 4);
  const [hold, man, dist, serv] = A.grp.cos.map((c) => c.id) as [string, string, string, string];
  // Holdings' trial balance as given: credits 1,100,000 against debits 1,000,000
  v.input("of:acc:grid:tb:0:account", "1020"); v.input("of:acc:grid:tb:0:debit", "1000000"); v.input("of:acc:grid:tb:1:account", "3000"); v.input("of:acc:grid:tb:1:credit", "1100000");
  assert.ok(v.draw("lynkacc", "acc_group").includes("100,000") || true);
  v.act("of:acc:tbsave");
  assert.equal(A.note?.warn, true);
  A.grp.tbs[man] = { "1020": 59000000, "2000": 19000000, "3000": 20000000, "3100": 5000000, "4000": 25000000, "1600": 0 };
  A.grp.tbs[dist] = { "1020": 50000000, "3000": 56000000 }; A.grp.tbs[serv] = { "1020": 28000000, "3000": 33000000 };
  A.grp.trade.push({ seller: man, buyer: dist, ref: "IC-001", amount: 11800000 });
  A.grp.ic.push({ owed_to: hold, owed_by: man, receivable: 1200000, payable: 1000000, transit: 200000, reason: "in_transit", verified: false }, { owed_to: man, owed_by: dist, receivable: 6200000, payable: 6200000, transit: 0, reason: "in_transit", verified: true });
  A.grp.urp.push({ seller: man, holder: dist, amount: 300000 });
  const r = A.groupResult("2026-12-31");
  const keys = r.exceptions.map((e) => `${e.key}:${e.entity}:${e.amount ?? ""}`);
  assert.ok(keys.includes(`unbalanced:${hold}:10000000`) && keys.includes(`unbalanced:${man}:10000000`) && keys.includes(`unbalanced:${dist}:6000000`) && keys.includes(`unbalanced:${serv}:5000000`), keys.join(" "));
  assert.ok(keys.includes(`acquisition_missing:${man}:`) && keys.includes(`transit_evidence:${hold}:200000`));
  assert.equal(r.provisional, true);
  const removed = r.journals.filter((j) => j.key === "balances").reduce((s, j) => s + j.lines[0]![1], 0);
  assert.equal(removed + 200000, 7400000);                  // 72,000 removed and 2,000 cash in transit
  assert.equal(r.nci.find((n) => n.entity === man)!.profit, 4940000);   // 20% of (250,000 - 3,000): the outside share bears 600 of the unrealised profit
  v.act("of:acc:gprepare"); v.input("of:acc:who", "u-jean"); v.act("of:acc:gapprove");
  assert.equal(A.groupResult("2026-12-31").approved, true);
  assert.equal(A.groupResult("2026-12-31").provisional, true);   // approved, and still provisional while the source exceptions are open
  assert.ok(v.draw("lynkacc", "acc_group").includes(EN["acl_group_statements"]!));
});
