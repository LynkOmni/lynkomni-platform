import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OfficeView, OFFICE_PAGES, OFFICE_SERVICES } from "../src/officeview.js";
import { NAV } from "../src/navigation.generated.js";

const root = new URL("../../..", import.meta.url).pathname;
const EN: Record<string, string> = JSON.parse(readFileSync(`${root}/web/office/strings.en.json`, "utf8"));
const NV: Record<string, string> = JSON.parse(readFileSync(`${root}/web/navigation/strings.en.json`, "utf8"));
const t = (k: string, v: Record<string, string | number> = {}): string => (EN[k] ?? NV[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m));
const view = (role = "owner", user = "u-owner") => new OfficeView({ t, money: (n) => `$${(n / 100).toFixed(2)}`, icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role, user, today: "2026-11-20", taxBp: () => 1800 });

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
  v.act("of:acc:kind:sale"); v.input("of:acc:amount", "1,250.50"); v.input("of:acc:tax", "0"); v.input("of:acc:way", "cash"); v.act("of:acc:save");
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
  v.input("of:acc:supplier", "Paper shop"); v.input("of:acc:amount", "300"); v.input("of:acc:tax", "0"); v.act("of:acc:save");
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
