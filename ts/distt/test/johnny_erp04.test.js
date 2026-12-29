/** Johnny's task ERP-04 (catalog/requirements.v1.json): "Revenue under contracts", at Microsoft with invented sample customers and
 *  figures. A licence, a cloud subscription and support sold together for one price with a discount, shared out by standalone
 *  selling price; quarterly billing through LynkInv; the deferred revenue schedule month by month; a mid-year change (50 more seats
 *  at a discount, prospective); and a support renewal billed a year ahead (deferred revenue). Recognised revenue must match the
 *  independent schedule below, and the contract asset and liability in LynkAcc must agree with the engine. Every expected figure is
 *  worked out beside it (TST-001). Proves REV-001 and REV-002. Amounts in US cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveInvoices } from "../src/invlive.js";
import { LiveRevenue, rvShare } from "../src/revlive.js";
/** Rounded half away from zero, as the books do: a × b / d. */
const md = (a, b, d) => { const n = a * b, q = Math.floor((2 * Math.abs(n) + d) / (2 * d)); return n < 0 ? -q : q; };
test("ERP-04: revenue under contracts matches the independent schedule, and the books agree", () => {
    const clock = { day: "2027-01-02" };
    const books = new LiveBooks([{ id: "u-acc", role: "manager" }, { id: "u-fin", role: "manager" }, { id: "owner", role: "owner" }, { id: "u-bill", role: "manager" }]);
    books.now = () => `${clock.day} 10:00`;
    const inv = new LiveInvoices([{ id: "u-bill", role: "manager" }, { id: "u-fin", role: "manager" }, { id: "owner", role: "owner" }], () => clock.day);
    inv.link(books);
    const rev = new LiveRevenue(books.gl.entity.currency, () => clock.day);
    rev.users = [{ id: "u-acc", role: "accountant" }, { id: "u-fin", role: "finance" }, { id: "u-pm", role: "project_manager" }, { id: "owner", role: "owner" }];
    inv.contracts = rev;
    // 1. Contract C1 with Northwind Traders (sample), signed 1 January 2027: a perpetual licence (control passes on 1 January), a cloud
    //    subscription and support, each for the calendar year 2027. Standalone selling prices (Microsoft's own list): licence 500,000.00,
    //    subscription 300,000.00, support 200,000.00 = 1,000,000.00. Contract price 900,000.00 (a 10% discount).
    const lines = [
        { kind: "licence", text: "Perpetual licence (sample)", ssp: 50_000_000, delivered: "2027-01-01" },
        { kind: "subscription", text: "Cloud subscription, 500 seats (sample)", ssp: 30_000_000, start: "2027-01-01", end: "2027-12-31" },
        { kind: "support", text: "Premier support (sample)", ssp: 20_000_000, start: "2027-01-01", end: "2027-12-31" },
    ];
    //    Only an accountant or the owner sets up; the currency is the organisation's; finance approves, never the preparer.
    assert.equal(rev.create({ customer: "Northwind Traders (sample)", day: "2027-01-01", currency: rev.base, price: 90_000_000, lines }, "u-fin").why, "rv_why_role");
    assert.equal(rev.create({ customer: "Northwind Traders (sample)", day: "2027-01-01", currency: "XYZ", price: 90_000_000, lines }, "u-acc").why, "rv_why_currency");
    const c1 = rev.create({ customer: "Northwind Traders (sample)", ref: "MS-2027-001", day: "2027-01-01", currency: rev.base, price: 90_000_000, lines }, "u-acc");
    assert.ok(c1.ok, c1.why);
    //    Shared out by relative selling price: 900,000.00 × 5/10 = 450,000.00; × 3/10 = 270,000.00; the last takes the rest, 180,000.00.
    const C1 = rev.contract(c1.id);
    assert.deepEqual(C1.obligations.map((o) => o.alloc), [45_000_000, 27_000_000, 18_000_000]);
    assert.deepEqual(rvShare(100, [1, 1, 1]), [33, 33, 34], "the parts always add up to the whole");
    //    Billing before approval is refused; the preparer cannot approve.
    assert.equal(rev.billingLines(c1.id, 1), "rv_why_state");
    assert.equal(rev.approve(c1.id, "u-acc").why, "rv_why_own");
    assert.ok(rev.approve(c1.id, "u-fin").ok);
    // 2. Contract C2 with Contoso (sample): support renewal for 2027 at its selling price 120,000.00, billed a year ahead.
    const c2 = rev.create({ customer: "Contoso (sample)", ref: "MS-2027-002", day: "2027-01-01", currency: rev.base, price: 12_000_000, lines: [{ kind: "support", text: "Standard support (sample)", ssp: 12_000_000, start: "2027-01-01", end: "2027-12-31" }] }, "u-acc");
    assert.ok(rev.approve(c2.id, "owner").ok);
    // 3. LynkInv bills the contracts (source "contract", the contract as ref). Above 5,000.00 an invoice waits for a second person.
    const nw = inv.addCustomer({ name: "Northwind Traders (sample)", currency: inv.base, terms: "net_30" }).id;
    const co = inv.addCustomer({ name: "Contoso (sample)", currency: inv.base, terms: "net_30" }).id;
    const bill = (customer, contract, amount, text) => {
        const d = inv.draft({ customer, lines: [{ text, qty: 1000, unit: amount, tax_bp: 0 }], source: "contract", ref: contract }, "u-bill");
        assert.ok(d.ok, d.why);
        assert.equal(inv.issue(d.id, "u-bill").id, "awaiting_approval");
        const r = inv.approve(d.id, "u-fin");
        assert.ok(r.ok, r.why);
        return r.id;
    };
    //    2 January: C1's first quarter, 225,000.00; C2's year, 120,000.00. Nothing is earned yet, so both go to contract liabilities.
    bill(nw, c1.id, 22_500_000, "Q1 2027 (sample)");
    bill(co, c2.id, 12_000_000, "Support 2027 (sample)");
    assert.equal(books.balance("2520"), 34_500_000, "billing never recognises revenue by itself");
    assert.equal(books.balance("4010") + books.balance("4020") + books.balance("4030"), 0);
    // 4. The independent schedule (by day over each period; a month is revenue to its last day less revenue to the month before):
    //    Licence: 45,000,000 in January (control passed on 1 January).
    //    Subscription to a day = 27,000,000 × days / 365; support (C1) = 18,000,000 × days / 365; C2 = 12,000,000 × days / 365.
    //    January (31 days): 27,000,000 × 31 / 365 = 2,293,150.68 → 2,293,151; 18,000,000 × 31 / 365 = 1,528,767.12 → 1,528,767;
    //                       12,000,000 × 31 / 365 = 1,019,178.08 → 1,019,178.
    //    February (to day 59): 4,364,383.56 → 4,364,384 less 2,293,151 = 2,071,233; 2,909,589.04 → 2,909,589 less 1,528,767 = 1,380,822;
    //                       1,939,726.03 → 1,939,726 less 1,019,178 = 920,548.
    //    March (to day 90): 6,657,534.25 → 6,657,534 (2,293,150); 4,438,356.16 → 4,438,356 (1,528,767); 2,958,904.11 → 2,958,904 (1,019,178).
    //    April (to 120): 8,876,712 (2,219,178); 5,917,808 (1,479,452); 3,945,205 (986,301).
    //    May (to 151): 11,169,863 (2,293,151); 7,446,575 (1,528,767); 4,964,384 (1,019,179).
    //    June (to 181): 13,389,041 (2,219,178); 8,926,027 (1,479,452); 5,950,685 (986,301).
    const SCHEDULE = {
        "2027-01": [45_000_000, 2_293_151, 1_528_767, 0, 1_019_178], "2027-02": [0, 2_071_233, 1_380_822, 0, 920_548], "2027-03": [0, 2_293_150, 1_528_767, 0, 1_019_178],
        "2027-04": [0, 2_219_178, 1_479_452, 0, 986_301], "2027-05": [0, 2_293_151, 1_528_767, 0, 1_019_179], "2027-06": [0, 2_219_178, 1_479_452, 0, 986_301],
    };
    const approveMonth = (m) => {
        clock.day = `${m === "2027-12" ? "2028-01" : `${m.slice(0, 5)}${String(Number(m.slice(5)) + 1).padStart(2, "0")}`}-02`;
        const r = rev.recognise(m, books, "u-acc");
        assert.ok(r.ok, `${m} ${r.why}`);
        const run = rev.runs.find((x) => x.month === m);
        assert.equal(books.approvePending(run.journal, "u-acc").why, "acl_why_own", "the preparer never approves the month");
        assert.ok(books.approvePending(run.journal, "u-fin").ok);
        assert.ok(books.gl.posted(`rev:${m}`));
    };
    // The engine's month per line: what it had recognised after the month less what it had after the month before.
    const history = new Map(), months = [];
    const keep = (m) => { months.push(m); for (const c of [c1.id, c2.id])
        for (const o of rev.contract(c).obligations)
            history.set(`${o.id}@${m}`, o.recognised); };
    const got = (m) => {
        const prev = months[months.indexOf(m) - 1];
        const p = (c, n) => { const o = rev.contract(c).obligations[n]; return o ? (history.get(`${o.id}@${m}`) ?? 0) - (prev ? history.get(`${o.id}@${prev}`) ?? 0 : 0) : 0; };
        return [p(c1.id, 0), p(c1.id, 1), p(c1.id, 2), p(c1.id, 3), p(c2.id, 0)];
    };
    //    The month runs in order: February before January is refused; a run is never repeated.
    assert.equal(rev.recognise("2027-02", books, "u-acc").why, "rv_why_order");
    for (const m of ["2027-01", "2027-02", "2027-03"]) {
        approveMonth(m);
        keep(m);
        assert.deepEqual(got(m), SCHEDULE[m], m);
    }
    assert.equal(rev.recognise("2027-03", books, "u-acc").why, "rv_why_twice");
    //    January's journal: debit contract liabilities 225,000.00 (C1, all it had) + 10,191.78 (C2) = 235,191.78 and contract assets
    //    263,219.18 (C1 earned 488,219.18 and was billed 225,000.00); credit licences 450,000.00, subscriptions 22,931.51 and support
    //    15,287.67 + 10,191.78 = 25,479.45. Debits 498,410.96 = credits 498,410.96.
    assert.deepEqual(rev.runs[0].lines, [["1160", 26_321_918, 0], ["2520", 23_519_178, 0], ["4010", 0, 45_000_000], ["4020", 0, 2_293_151], ["4030", 0, 2_547_945]]);
    //    End of March: C1 earned 45,000,000 + 6,657,534 + 4,438,356 = 56,095,890, billed 22,500,000 → contract asset 33,595,890.
    //    C2 billed 12,000,000, earned 2,958,904 → contract liability 9,041,096.
    assert.deepEqual(rev.position(rev.contract(c1.id)), { liability: 0, asset: 33_595_890 });
    assert.deepEqual(rev.position(rev.contract(c2.id)), { liability: 9_041_096, asset: 0 });
    assert.equal(books.balance("1160"), 33_595_890);
    assert.equal(books.balance("2520"), 9_041_096);
    // 5. 1 April: C1's second quarter, 225,000.00, uses up the contract asset first (no liability yet): asset 11,095,890.
    clock.day = "2027-04-01";
    bill(nw, c1.id, 22_500_000, "Q2 2027 (sample)");
    assert.equal(books.balance("1160"), 11_095_890);
    assert.equal(books.balance("2520"), 9_041_096);
    for (const m of ["2027-04", "2027-05", "2027-06"]) {
        approveMonth(m);
        keep(m);
        assert.deepEqual(got(m), SCHEDULE[m], m);
    }
    // 6. The mid-year change, 1 July: 50 more seats for the rest of the year at 60,000.00 (their selling price is 80,000.00). The rest of
    //    the contract is distinct, so the change is prospective. Selling prices from 1 July: subscription 150,000.00, support 100,000.00.
    //    Left unearned on 30 June: subscription 27,000,000 − 13,389,041 = 13,610,959; support 18,000,000 − 8,926,027 = 9,073,973.
    //    Pool = 13,610,959 + 9,073,973 + 6,000,000 = 28,684,932, shared by 150 : 100 : 80 (of 330):
    //    subscription 28,684,932 × 150 / 330 = 13,038,605.45 → 13,038,605; support × 100 / 330 = 8,692,403.64 → 8,692,404;
    //    seats take the rest, 6,953,923. Each runs evenly over 1 July to 31 December (184 days).
    clock.day = "2027-07-01";
    const [S, P] = [C1.obligations[1].id, C1.obligations[2].id];
    const seats = { kind: "subscription", text: "50 more seats (sample)", ssp: 8_000_000, start: "2027-07-01", end: "2027-12-31" };
    assert.equal(rev.change({ contract: c1.id, kind: "prospective", day: "2027-07-01", reason: "Customer added 50 seats", priceChange: 6_000_000, ssp: { [S]: 15_000_000 }, add: [seats] }, "u-acc").why, "rv_why_ssp");
    const ch = rev.change({ contract: c1.id, kind: "prospective", day: "2027-07-01", reason: "Customer added 50 seats", priceChange: 6_000_000, ssp: { [S]: 15_000_000, [P]: 10_000_000 }, add: [seats] }, "u-acc");
    assert.ok(ch.ok, ch.why);
    assert.equal(rev.recognise("2027-07", books, "u-acc").why, "rv_why_change_waiting", "a change waiting for approval holds the month");
    assert.equal(rev.approveChange(ch.id, "u-acc").why, "rv_why_own");
    assert.ok(rev.approveChange(ch.id, "u-fin").ok);
    assert.equal(C1.obligations[1].alloc, 13_389_041 + 13_038_605);
    assert.equal(C1.obligations[2].alloc, 8_926_027 + 8_692_404);
    assert.equal(C1.obligations[3].alloc, 6_953_923);
    assert.equal(rev.priceOf(C1), 96_000_000);
    //    Nothing already recognised changes: the first half stays as it was.
    assert.equal(C1.obligations[1].recognised, 13_389_041);
    //    The second half, to a day: subscription 13,038,605 × days / 184, support 8,692,404 × days / 184, seats 6,953,923 × days / 184.
    //    July (31): 2,196,720.65 → 2,196,721; 1,464,481.11 → 1,464,481; 1,171,584.85 → 1,171,585. C2 continues as before.
    //    August (62): 4,393,442.65 → 4,393,443 (2,196,722); 2,928,962.22 → 2,928,962 (1,464,481); 2,343,169.70 → 2,343,170 (1,171,585).
    //    September (92): 6,519,302.50 → 6,519,303 (2,125,860); 4,346,202 (1,417,240); 3,476,961.50 → 3,476,962 (1,133,792).
    //    October (123): 8,716,024 (2,196,721); 5,810,683 (1,464,481); 4,648,546 (1,171,584).
    //    November (153): 10,841,884 (2,125,860); 7,227,923 (1,417,240); 5,782,338 (1,133,792).
    //    December (184): the rest, 13,038,605 (2,196,721); 8,692,404 (1,464,481); 6,953,923 (1,171,585).
    Object.assign(SCHEDULE, {
        "2027-07": [0, 2_196_721, 1_464_481, 1_171_585, 1_019_178], "2027-08": [0, 2_196_722, 1_464_481, 1_171_585, 1_019_178], "2027-09": [0, 2_125_860, 1_417_240, 1_133_792, 986_301],
        "2027-10": [0, 2_196_721, 1_464_481, 1_171_584, 1_019_179], "2027-11": [0, 2_125_860, 1_417_240, 1_133_792, 986_301], "2027-12": [0, 2_196_721, 1_464_481, 1_171_585, 1_019_178],
    });
    //    Billing: C1's third quarter 225,000.00 and the seats 60,000.00.
    bill(nw, c1.id, 22_500_000, "Q3 2027 (sample)");
    bill(nw, c1.id, 6_000_000, "50 more seats, July to December (sample)");
    for (const m of ["2027-07", "2027-08", "2027-09"]) {
        approveMonth(m);
        keep(m);
        assert.deepEqual(got(m), SCHEDULE[m], m);
    }
    clock.day = "2027-10-01";
    bill(nw, c1.id, 22_500_000, "Q4 2027 (sample)");
    for (const m of ["2027-10", "2027-11", "2027-12"]) {
        approveMonth(m);
        keep(m);
        assert.deepEqual(got(m), SCHEDULE[m], m);
    }
    // 7. The year in total: every column adds up to what was shared out, and every month in the books is the schedule.
    const sum = (i) => Object.values(SCHEDULE).reduce((a, r) => a + r[i], 0);
    assert.deepEqual([sum(0), sum(1), sum(2), sum(3), sum(4)], [45_000_000, 26_427_646, 17_618_431, 6_953_923, 12_000_000]);
    assert.equal(books.balance("4010"), 45_000_000);
    assert.equal(books.balance("4020"), 26_427_646 + 6_953_923);
    assert.equal(books.balance("4030"), 17_618_431 + 12_000_000);
    //    Billed 4 × 225,000.00 + 60,000.00 = 960,000.00 = earned; C2 billed and earned 120,000.00: both contracts complete, nothing left.
    assert.equal(rev.contract(c1.id).state, "completed");
    assert.equal(rev.contract(c2.id).state, "completed");
    assert.equal(books.balance("1160"), 0);
    assert.equal(books.balance("2520"), 0);
    assert.deepEqual(rev.balances(), { liability: 0, asset: 0 });
    assert.equal(books.balance("1100"), 108_000_000, "customers owe what they were billed (nothing was paid in this task)");
    // 8. Remaining performance obligations, as at 30 June: subscription 27,000,000 − 13,389,041 = 13,610,959; support 9,073,973;
    //    C2 12,000,000 − 5,950,685 = 6,049,315, all within twelve months (before the July change). Shown by the second test.
});
test("ERP-04 helpers: the remaining obligations and the doors", () => {
    const clock = { day: "2027-06-30" };
    const books = new LiveBooks([{ id: "u-acc", role: "manager" }, { id: "u-fin", role: "manager" }]);
    const rev = new LiveRevenue(books.gl.entity.currency, () => clock.day);
    rev.users = [{ id: "u-acc", role: "accountant" }, { id: "u-fin", role: "finance" }, { id: "u-pm", role: "project_manager" }];
    const c = rev.create({ customer: "Contoso (sample)", day: "2027-01-01", currency: rev.base, price: 12_000_000, lines: [{ kind: "support", text: "Support (sample)", ssp: 12_000_000, start: "2027-01-01", end: "2027-12-31" }] }, "u-acc");
    rev.approve(c.id, "u-fin");
    //    On 30 June 5,950,685 is earned (181 days); 6,049,315 is left, all within twelve months.
    assert.deepEqual(rev.remaining("2027-06-30").map((r) => [r.left, r.within12, r.later, r.unscheduled]), [[6_049_315, 6_049_315, 0, 0]]);
    assert.equal(md(12_000_000, 181, 365), 5_950_685);
    assert.deepEqual(rev.statusFor("Contoso (sample)").map((x) => [x.price, x.billed, x.recognised, x.left]), [[12_000_000, 0, 0, 12_000_000]]);
});
