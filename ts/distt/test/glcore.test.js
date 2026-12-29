import { test } from "node:test";
import assert from "node:assert/strict";
import { convert, fxLines, verifyAudit, GlCore } from "../src/glcore.js";
import { LiveBooks } from "../src/acclive.js";
const people = [{ id: "u-prep", role: "accountant" }, { id: "u-ctrl", role: "manager" }, { id: "u-owner", role: "owner" }];
const books = () => { const b = new LiveBooks(people); let t = 0; b.now = () => `2026-12-31 10:${String(t++ % 60).padStart(2, "0")}`; b.gl.setEntity({ id: "MSFT-US", name: "Contoso Software Inc. (sample)", jurisdiction: "US", currency: "USD", fiscal_start: "07-01", time_zone: "America/Los_Angeles" }, "u-owner"); return b; };
test("an entity needs a real jurisdiction, currency, fiscal start and time zone", () => {
    const g = new GlCore();
    assert.equal(g.setEntity({ name: "Sample Ltd", jurisdiction: "us", currency: "USD" }, "u").why, "gl_why_jurisdiction");
    assert.equal(g.setEntity({ name: "Sample Ltd", jurisdiction: "IE", currency: "XYZ" }, "u").why, "gl_why_currency");
    assert.equal(g.setEntity({ name: "Sample Ltd", jurisdiction: "IE", currency: "EUR", fiscal_start: "02-30" }, "u").why, "gl_why_fiscal");
    assert.equal(g.setEntity({ name: "Sample Ltd", jurisdiction: "IE", currency: "EUR", fiscal_start: "07-01", time_zone: "Mars/Base" }, "u").why, "gl_why_time_zone");
    assert.ok(g.setEntity({ name: "Sample Ltd", jurisdiction: "IE", currency: "EUR", fiscal_start: "07-01", time_zone: "Europe/Dublin" }, "u").ok);
    assert.equal(g.businessDate("2026-12-31T23:30:00Z"), "2026-12-31");
    g.setEntity({ time_zone: "Asia/Tokyo" }, "u");
    assert.equal(g.businessDate("2026-12-31T23:30:00Z"), "2027-01-01", "the business date is the entity's own day");
});
test("currency conversion is exact and rounds half up between minor units", () => {
    // EUR 1,234.57 at 1.0825 = USD 1,336.42 (1336.422...): whole fractions, never floats
    assert.equal(convert(123457, "EUR", "USD", { num: 10825, den: 10000, source: "central_bank", date: "2026-12-31" }), 133642);
    // JPY has no minor unit: JPY 150,000 at 0.0067 USD = USD 1,005.00
    assert.equal(convert(150000, "JPY", "USD", { num: 67, den: 10000, source: "central_bank", date: "2026-12-31" }), 100500);
    // half up: 0.5 cent goes up
    assert.equal(convert(1, "EUR", "USD", { num: 1, den: 2, source: "manual", date: "2026-12-31" }), 1);
    const fx = fxLines([["6000", 100, 0], ["6000", 100, 0], ["2000", 0, 200]], "EUR", "USD", { num: 1, den: 3, source: "manual", date: "2026-12-31" });
    assert.deepEqual(fx.lines, [["6000", 33, 0], ["6000", 33, 0], ["2000", 0, 67], ["6700", 1, 0]], "a rounding difference is its own visible line, never hidden");
});
test("a journal goes draft, submitted, approved, posted; never approved by its preparer; posts once per key", () => {
    const b = books();
    const d = b.draftJournal({ date: "2026-12-31", docDate: "2026-12-30", lines: [["6000", 50000, 0], ["2010", 0, 50000]], ref: "Accrued audit fee", by: "u-prep", key: "close:2026-12:audit" });
    assert.ok(d.ok);
    assert.equal(b.drafts[0].state, "draft");
    assert.ok(b.submitDraft(d.id, "u-prep").ok);
    const p = b.drafts[0].pending;
    assert.equal(b.approvePending(p, "u-prep").why, "acl_why_own");
    const r = b.approvePending(p, "u-ctrl");
    assert.ok(r.ok);
    const e = b.entries.find((x) => x.id === r.id);
    assert.equal(e.state, "posted");
    assert.equal(e.docDate, "2026-12-30");
    assert.equal(e.key, "close:2026-12:audit");
    assert.deepEqual(e.hist.map((h) => h.state), ["draft", "submitted", "approved", "posted"]);
    assert.equal(b.drafts[0].state, "posted");
    // the same key again returns the journal already posted
    const again = b.draftJournal({ date: "2026-12-31", lines: [["6000", 50000, 0], ["2010", 0, 50000]], ref: "Accrued audit fee", by: "u-prep", key: "close:2026-12:audit" });
    b.submitDraft(again.id, "u-prep");
    const r2 = b.approvePending(b.drafts[1].pending, "u-ctrl");
    assert.equal(r2.id, r.id);
    assert.equal(b.entries.length, 1, "posted once");
});
test("a reversal names its reason and authority; a correction posts both journals or neither; archived stays readable", () => {
    const b = books();
    const d = b.draftJournal({ date: "2026-12-31", lines: [["6000", 1000, 0], ["2000", 0, 1000]], ref: "Wrong account", by: "u-prep", parties: ["", "Fabrikam (sample)"] });
    b.submitDraft(d.id, "u-prep");
    const e = b.approvePending(b.drafts[0].pending, "u-ctrl").id;
    assert.equal(b.reverseJournal(e, { date: "2026-12-31", reason: "", authority: "", by: "u-prep" }).why, "gl_why_reason");
    const c = b.correctJournal(e, { date: "2026-12-31", lines: [["6100", 1000, 0], ["2000", 0, 1000]], reason: "Wrong expense account", authority: "Controller", by: "u-prep" });
    assert.ok(c.ok);
    assert.ok(b.approvePending(c.id, "u-ctrl").ok);
    assert.equal(b.stateOf(e), "corrected");
    assert.equal(b.entries.length, 3);
    assert.equal(b.balance("6000"), 0);
    assert.equal(b.balance("6100"), 1000);
    const fix = b.entries[2];
    assert.equal(fix.corrects, e);
    assert.equal(fix.reason, "Wrong expense account");
    assert.equal(fix.authority, "Controller");
    assert.ok(b.archiveJournal(e, "u-ctrl").ok);
    assert.equal(b.stateOf(e), "archived");
    assert.equal(b.balance("6100"), 1000, "archiving changes no figure");
});
test("dimensions are required where the account says, and a closed value takes no new posting", () => {
    const b = books();
    b.gl.addDimValue("cost_centre", "CC-100", "Cloud engineering", "u-owner");
    b.gl.addDimValue("project", "P-AZ", "Azure region build", "u-owner");
    b.gl.require("6000", ["cost_centre"], "u-owner");
    assert.equal(b.draftJournal({ date: "2026-12-31", lines: [["6000", 100, 0], ["1020", 0, 100]], ref: "x", by: "u-prep" }).why, "gl_why_needs_dimension");
    assert.equal(b.draftJournal({ date: "2026-12-31", lines: [["6000", 100, 0], ["1020", 0, 100]], dims: [{ cost_centre: "CC-999" }, {}], ref: "x", by: "u-prep" }).why, "gl_why_dimension_value");
    assert.ok(b.draftJournal({ date: "2026-12-31", lines: [["6000", 100, 0], ["1020", 0, 100]], dims: [{ cost_centre: "CC-100", project: "P-AZ" }, {}], ref: "x", by: "u-prep" }).ok);
    b.gl.closeDimValue("cost_centre", "CC-100", "2027-01-01", "u-owner");
    assert.equal(b.draftJournal({ date: "2027-01-02", lines: [["6000", 100, 0], ["1020", 0, 100]], dims: [{ cost_centre: "CC-100" }, {}], ref: "x", by: "u-prep" }).why, "gl_why_dimension_closed");
});
test("a foreign-currency journal keeps its transaction amounts, rate and source; parallel ledgers report apart", () => {
    const b = books();
    const rate = { num: 10825, den: 10000, source: "central_bank", date: "2026-12-31" };
    const d = b.draftJournal({ date: "2026-12-31", lines: [["6000", 123457, 0], ["2000", 0, 123457]], parties: ["", "Northwind GmbH (sample)"], currency: "EUR", rate, ref: "EUR invoice", by: "u-prep" });
    assert.ok(d.ok);
    b.submitDraft(d.id, "u-prep");
    const id = b.approvePending(b.drafts[0].pending, "u-ctrl").id;
    const e = b.entries.find((x) => x.id === id);
    assert.deepEqual(e.cur, { code: "EUR", rate, tx: [[123457, 0], [0, 123457]] });
    assert.equal(b.balance("6000"), 133642);
    // a local-GAAP-only adjustment is left out of the leading ledger's reports
    const local = b.gl.addLedger("local_gaap", "u-owner").id;
    const a = b.draftJournal({ date: "2026-12-31", lines: [["6000", 500, 0], ["2010", 0, 500]], ledgers: [local], ref: "Local GAAP provision", by: "u-prep" });
    b.submitDraft(a.id, "u-prep");
    b.approvePending(b.drafts[1].pending, "u-ctrl");
    assert.equal(b.balance("6000"), 133642, "the leading ledger does not see it");
    b.readLedger = local;
    assert.equal(b.balance("6000"), 134142, "the local ledger does");
    b.readLedger = null;
    assert.equal(b.draftJournal({ date: "2026-12-31", lines: [["6000", 1, 0], ["2010", 0, 1]], ledgers: ["L9"], ref: "x", by: "u-prep" }).why, "gl_why_ledger");
});
test("statistical and memorandum journals never reach the trial balance", () => {
    const b = books();
    assert.equal(b.gl.recordMemo({ cls: "statistical", date: "2026-12-31", account: "6300", measure: "", qty: 221000, amount: 0, ref: "Head count", by: "u-prep" }).why, "gl_why_statistical");
    assert.ok(b.gl.recordMemo({ cls: "statistical", date: "2026-12-31", account: "6300", measure: "head_count", qty: 221000, amount: 0, ref: "Head count", by: "u-prep" }).ok);
    assert.ok(b.gl.recordMemo({ cls: "memorandum", date: "2026-12-31", account: "2600", measure: "guarantee", qty: 0, amount: 500000000, ref: "Bank guarantee given", by: "u-prep" }).ok);
    assert.deepEqual(b.tb(), b.tb("2026-12-31"));
    assert.equal(Object.values(b.tb()).every((v) => v === 0), true);
});
test("master records keep dated versions and a quality score, and a used one is never deleted", () => {
    const g = new GlCore();
    assert.ok(g.setMaster("supplier", "SUP-1", { name: "Fabrikam (sample)", owner: "AP team" }, { from: "2026-01-01", source: "file", by: "u" }).ok);
    assert.ok(g.setMaster("supplier", "SUP-1", { name: "Fabrikam Inc. (sample)", owner: "AP team" }, { from: "2026-07-01", source: "typed", by: "u" }).ok);
    assert.equal(g.setMaster("supplier", "SUP-1", { name: "x" }, { from: "2026-03-01", source: "typed", by: "u" }).why, "gl_why_back_dated");
    assert.equal(g.masterOn("supplier", "SUP-1", "2026-03-15").data["name"], "Fabrikam (sample)");
    assert.equal(g.masterOn("supplier", "SUP-1", "2026-12-31").data["name"], "Fabrikam Inc. (sample)");
    assert.equal(g.quality("supplier", "SUP-1").score, 100);
    g.setMaster("supplier", "SUP-2", { name: "fabrikam inc. (sample)" }, { from: "2026-07-01", source: "api", by: "u" });
    assert.deepEqual(g.quality("supplier", "SUP-2"), { score: 60, failed: ["has_owner", "no_duplicate_name"] });
    assert.equal(g.deleteMaster("supplier", "SUP-1", true, "u").why, "gl_why_in_use");
    assert.ok(g.closeMaster("supplier", "SUP-1", "2027-01-01", "u").ok);
    assert.equal(g.masterOn("supplier", "SUP-1", "2027-02-01"), null);
});
test("every sensitive action is a link in a chain that shows the first change made to it", () => {
    const b = books();
    const d = b.draftJournal({ date: "2026-12-31", lines: [["6000", 10, 0], ["1020", 0, 10]], ref: "a", by: "u-prep" });
    b.submitDraft(d.id, "u-prep");
    b.approvePending(b.drafts[0].pending, "u-ctrl");
    assert.ok(b.gl.audit.length >= 3);
    assert.equal(b.gl.verify(), -1);
    const copy = b.gl.audit.map((l) => ({ ...l }));
    copy[1].by = "someone-else";
    assert.equal(verifyAudit(copy), 1, "the changed link is named");
    assert.equal(verifyAudit(b.gl.audit.filter((_, i) => i !== 0)), 0, "a removed link breaks the chain");
    // kept and restored, the chain is whole
    const again = LiveBooks.restore(people, b.snapshot());
    assert.equal(again.gl.verify(), -1);
    assert.equal(again.gl.entity.id, "MSFT-US");
});
