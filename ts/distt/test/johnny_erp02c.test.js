/** Johnny's task ERP-02C (catalog/requirements.v1.json): "Payment runs across several companies", at Microsoft with invented sample
 *  companies, suppliers and figures. One group run pays approved bills of a US parent (dollars, an account number and bank code) and an
 *  Irish subsidiary (euros, an IBAN), each from its own account, its own books and its own bank file; a third company joins the next
 *  run once its account is approved, and a bill entered in two companies is held in both until somebody says who owes it. Passes when
 *  each company's payables agree with its own books and no bill is paid from another company's account. Every expected figure is worked
 *  out by hand beside it (TST-001). Proves AP-005. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveSuppliers } from "../src/suplive.js";
import { LiveAP } from "../src/aplive.js";
import { LiveGroupPay } from "../src/grouppaylive.js";
const clock = { day: "2027-01-04" };
/** One company: its own people, books, suppliers and payment engine. */
function company(currency, people) {
    const books = new LiveBooks(people);
    books.gl.entity = { ...books.gl.entity, currency };
    const sups = new LiveSuppliers(people, books, () => clock.day), ap = new LiveAP(people, books, sups, () => clock.day);
    const supplier = (name, bank, cur = currency) => {
        const r = sups.add({ name, legal_name: `${name} Ltd`, tax_id: "GB123456789", country: "GB", currency: cur, terms: 30, bank: { ...bank, holder: `${name} Ltd` } }, "ana");
        assert.ok(r.ok, r.why);
        assert.ok(sups.approve(r.id, "owner").ok);
    };
    const bill = (name, number, net, taxBp, by = "ana", okBy = "owner") => {
        const r = ap.enterBill({ supplier: name, number, date: "2027-01-04", account: "6000", net, taxBp, due: "2027-01-20" }, by);
        assert.ok(r.ok, r.why ?? "");
        const a = ap.approveBill(r.id, okBy);
        assert.ok(a.ok, a.why ?? "");
        return r.id;
    };
    return { books, sups, ap, supplier, bill };
}
const CONTOSO = { iban: "GB82 WEST 1234 5698 7654 32" }, FABRIKAM = { account: "000123456789", bankCode: "021000021" }, ADATUM = { account: "5566778899", bankCode: "026009593" };
const US_BANK = { account: "4400110022", bankCode: "021000021", holder: "Microsoft Sample Inc" }, IE_BANK = { iban: "IE29 AIBK 9311 5212 3456 78", holder: "Microsoft Sample Ireland Ltd" };
test("ERP-02C: one group run, two companies, each paid from its own account and agreeing with its own books", () => {
    clock.day = "2027-01-04";
    // Johnny is a manager in the US companies only; Sean manages Ireland; Ana is an accountant in all three.
    const us = company("USD", [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "accountant" }]);
    const ie = company("EUR", [{ id: "sean", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "accountant" }]);
    const xb = company("USD", [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "accountant" }]);
    const g = new LiveGroupPay(() => clock.day);
    // 1. The companies join, each with its own code; the same books never join twice.
    assert.equal(g.join({ code: "us-01", name: "Microsoft Sample Inc", books: us.books, ap: us.ap }, "owner").why, "gp_why_code");
    assert.equal(g.join({ code: "US01", name: "Microsoft Sample Inc", books: us.books, ap: us.ap }, "ana").why, "gp_why_keeper", "an accountant pays, an owner or manager sets up");
    for (const [code, name, c] of [["US01", "Microsoft Sample Inc", us], ["IE01", "Microsoft Sample Ireland Ltd", ie], ["US02", "Microsoft Sample Gaming LLC", xb]])
        assert.ok(g.join({ code, name, books: c.books, ap: c.ap }, "owner").ok);
    assert.equal(g.join({ code: "US03", name: "Again", books: us.books, ap: us.ap }, "owner").why, "gp_why_code");
    // 2. Each company's own account, approved by a second person of that company; one account is never two companies'.
    const b1 = g.askBank("US01", US_BANK, "johnny"), b2 = g.askBank("IE01", IE_BANK, "sean");
    assert.ok(b1.ok && b2.ok);
    assert.equal(g.askBank("US02", { ...US_BANK, holder: "Microsoft Sample Gaming LLC" }, "johnny").why, "gp_why_account_shared");
    assert.equal(g.askBank("IE01", US_BANK, "johnny").why, "gp_why_keeper", "Johnny has no role in Ireland");
    assert.equal(g.decideBank(b1.id, true, "johnny").why, "so_why_own");
    assert.equal(g.decideBank(b2.id, true, "johnny").why, "gp_why_keeper");
    assert.ok(g.decideBank(b1.id, true, "owner").ok);
    assert.ok(g.decideBank(b2.id, true, "owner").ok);
    const b3 = g.askBank("US02", { account: "4400110099", bankCode: "021000021", holder: "Microsoft Sample Gaming LLC" }, "johnny");
    assert.ok(b3.ok);
    // 3. Approved bills, due 20 January:
    //    US01: Contoso C-100 10,000.00; Fabrikam F-7 2,400.00 + 10% = 2,640.00; Adatum A-55 800.00.
    //    IE01: Contoso C-901 4,000.00 + 23% = 4,920.00 euros.   US02: Fabrikam F-9 1,500.00; Adatum A-55 800.00 again.
    us.supplier("Contoso", CONTOSO);
    us.supplier("Fabrikam", FABRIKAM);
    us.supplier("Adatum", ADATUM);
    ie.supplier("Contoso", CONTOSO);
    xb.supplier("Fabrikam", FABRIKAM);
    xb.supplier("Adatum Corp", ADATUM);
    us.bill("Contoso", "C-100", 1_000_000, 0);
    us.bill("Fabrikam", "F-7", 240_000, 1000);
    us.bill("Adatum", "A-55", 80_000, 0);
    ie.bill("Contoso", "C-901", 400_000, 2300);
    xb.bill("Fabrikam", "F-9", 150_000, 0);
    xb.bill("Adatum Corp", "a 055", 80_000, 0);
    assert.deepEqual(g.agree().map((x) => [x.code, x.currency, x.list, x.control, x.agrees]), [["US01", "USD", 1_344_000, 1_344_000, true], ["IE01", "EUR", 492_000, 492_000, true], ["US02", "USD", 230_000, 230_000, true]]);
    // 4. Adatum's bill was entered in both US companies (another spelling, another supplier name, the same bank account): held in both.
    const twin = g.twins();
    assert.equal(twin.length, 1);
    assert.deepEqual(twin[0].bills.map((x) => [x.code, x.number]), [["US01", "A-55"], ["US02", "a 055"]]);
    // 5. Ana prepares one run for all three. US02 is left out: its account still waits for a second person.
    //    US01 pays 10,000.00 + 2,640.00 = 12,640.00 dollars; IE01 pays 4,920.00 euros; the two are never added together.
    const r1 = g.propose("2027-01-31", ["US01", "IE01", "US02"], "ana");
    assert.ok(r1.ok);
    assert.deepEqual(g.run(r1.id).left, [{ code: "US02", why: "gp_why_bank_waiting" }]);
    assert.deepEqual(g.totals(r1.id), [{ currency: "EUR", total: 492_000, paid: 0, payments: 1 }, { currency: "USD", total: 1_264_000, paid: 0, payments: 2 }]);
    const U = g.part(r1.id, "US01"), I = g.part(r1.id, "IE01");
    assert.deepEqual([U.id, I.id], ["PAY-US01-1001", "PAY-IE01-1001"], "two companies never share a payment reference");
    assert.deepEqual(U.left.map((x) => [x.bill, x.why]), [["A-55", "gp_why_twin_open"]]);
    // 6. Each part is approved in its own company, by someone with that role there who did not prepare it.
    assert.equal(g.approve(r1.id, "US01", "ana").why, "acl_why_own");
    assert.equal(g.approve(r1.id, "IE01", "johnny").why, "acl_why_role");
    assert.equal(g.send(r1.id, "ana").why, "ap_why_not_approved");
    assert.ok(g.approve(r1.id, "US01", "johnny").ok);
    const s1 = g.send(r1.id, "ana");
    assert.deepEqual([s1.ok, s1.sent, s1.waiting], [true, ["US01"], ["IE01"]], "a company still waiting never holds up the other");
    assert.equal(g.state(r1.id), "prepared");
    assert.ok(g.approve(r1.id, "IE01", "sean").ok);
    assert.deepEqual(g.send(r1.id, "ana").sent, ["IE01"]);
    assert.equal(g.state(r1.id), "sent");
    // 7. One bank file per company: its own name, account, currency and total, and nothing of the other's.
    const uf = us.ap.rail.files, jf = ie.ap.rail.files;
    assert.deepEqual([uf.length, jf.length, xb.ap.rail.files.length], [1, 1, 0]);
    assert.ok(uf[0].file.includes("<Dbtr><Nm>Microsoft Sample Inc</Nm></Dbtr><DbtrAcct><Id><Othr><Id>4400110022</Id></Othr></Id></DbtrAcct><DbtrAgt><FinInstnId><Othr><Id>021000021</Id></Othr></FinInstnId></DbtrAgt>"));
    assert.ok(uf[0].file.includes("<NbOfTxs>2</NbOfTxs><CtrlSum>12640.00</CtrlSum>") && !uf[0].file.includes("EUR") && !uf[0].file.includes("C-901"));
    assert.ok(jf[0].file.includes("<Dbtr><Nm>Microsoft Sample Ireland Ltd</Nm></Dbtr><DbtrAcct><Id><IBAN>IE29AIBK93115212345678</IBAN></Id></DbtrAcct>"));
    assert.ok(jf[0].file.includes('<CtrlSum>4920.00</CtrlSum>') && jf[0].file.includes('Ccy="EUR">4920.00<') && !jf[0].file.includes("USD"));
    // 8. The partner's answers: Contoso confirmed in both; Fabrikam's payment fails and stays to pay. A reference of the other company
    //    is refused. US01 paid 10,000.00, IE01 4,920.00.
    clock.day = "2027-01-05";
    assert.equal(g.answer(r1.id, "IE01", U.items[0].e2e, "confirmed").why, "acl_why_state");
    assert.ok(g.answer(r1.id, "US01", U.items[0].e2e, "confirmed").ok);
    assert.ok(g.answer(r1.id, "US01", U.items[1].e2e, "failed", "Account closed").ok);
    assert.ok(g.answer(r1.id, "IE01", I.items[0].e2e, "confirmed").ok);
    assert.equal(g.state(r1.id), "done");
    assert.deepEqual(g.totals(r1.id).map((t) => [t.currency, t.paid]), [["EUR", 492_000], ["USD", 1_000_000]]);
    assert.deepEqual([us, ie, xb].map((c) => c.books.balance("1020")), [-1_000_000, -492_000, 0], "each bank account paid only its own bills");
    //    still owed: US01 2,640.00 + 800.00 = 3,440.00; IE01 nothing; US02 2,300.00.
    assert.deepEqual(g.agree().map((x) => [x.list, x.control, x.agrees, x.suspense]), [[344_000, 344_000, true, 0], [0, 0, true, 0], [230_000, 230_000, true, 0]]);
    // 9. Who owes A-55? Not Ana, who entered both, and not Sean, who has no role there; Johnny says US02, with a reason.
    const key = g.twins()[0].key;
    assert.equal(g.settleTwin(key, "US02", "Gaming ordered it", "ana").why, "acl_why_own");
    assert.equal(g.settleTwin(key, "US02", "Gaming ordered it", "sean").why, "gp_why_keeper");
    assert.equal(g.settleTwin(key, "US02", " ", "johnny").why, "so_why_reason");
    assert.ok(g.settleTwin(key, "US02", "Gaming ordered it: order PO-88", "johnny").ok);
    // 10. The next run: US02's account is approved; it pays 1,500.00 + 800.00 = 2,300.00. US01 pays Fabrikam's 2,640.00 and never A-55.
    assert.ok(g.decideBank(b3.id, true, "owner").ok);
    const r2 = g.propose("2027-01-31", ["US01", "IE01", "US02"], "ana");
    assert.ok(r2.ok);
    assert.deepEqual(g.run(r2.id).left, [{ code: "IE01", why: "acl_why_nothing_due" }]);
    assert.deepEqual(g.part(r2.id, "US01").left.map((x) => [x.bill, x.why]), [["A-55", "gp_why_twin_other"]]);
    assert.deepEqual(g.totals(r2.id), [{ currency: "USD", total: 494_000, paid: 0, payments: 3 }]);
    assert.equal(g.propose("2027-01-31", ["US01"], "ana").why, "acl_why_waiting_already", "a bill is never in two runs at once");
    //     US01's part is taken back (Fabrikam has not sent its new account): the other company goes on.
    assert.equal(g.withdraw(r2.id, "US01", "", "johnny").why, "so_why_reason");
    assert.ok(g.withdraw(r2.id, "US01", "Waiting for Fabrikam's new account", "johnny").ok);
    assert.ok(g.approve(r2.id, "US02", "johnny").ok);
    assert.deepEqual(g.send(r2.id, "ana").sent, ["US02"]);
    for (const x of g.part(r2.id, "US02").items)
        assert.ok(g.answer(r2.id, "US02", x.e2e, "confirmed").ok);
    assert.equal(g.state(r2.id), "done");
    assert.equal(xb.books.balance("1020"), -230_000);
    assert.deepEqual(g.agree().map((x) => [x.code, x.list, x.agrees]), [["US01", 344_000, true], ["IE01", 0, true], ["US02", 0, true]]);
    // 11. The company's own payments page cannot get round the group: another company's account is refused, its own is taken.
    const own = us.ap.propose("2027-01-31", "ana");
    assert.ok(own.ok);
    assert.ok(us.ap.approveRun(own.id, "johnny").ok);
    assert.equal(us.ap.send(own.id, { name: "Microsoft Sample Inc", iban: IE_BANK.iban, currency: "USD" }).why, "gp_why_not_own_account");
    assert.equal(us.ap.send(own.id, { name: "Microsoft Sample Inc", account: US_BANK.account, bankCode: US_BANK.bankCode, currency: "EUR" }).why, "gp_why_not_own_account");
    assert.ok(us.ap.send(own.id, { name: "Microsoft Sample Inc", account: US_BANK.account, bankCode: US_BANK.bankCode, currency: "USD" }).ok);
    // 12. Everything is on record, refusals included.
    assert.ok(g.log.some((x) => x.what === "refused" && x.who === "johnny" && x.why === "acl_why_role"));
    assert.deepEqual(g.log.filter((x) => x.what === "withdrawn").map((x) => x.why), ["Waiting for Fabrikam's new account"]);
});
