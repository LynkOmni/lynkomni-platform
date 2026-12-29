/** Johnny's LynkFiles tasks FIL-02 to FIL-15 (catalog/requirements.v1.json; FIL-16 to FIL-20 are in tests/test_johnny_fil.py), on the
 *  real contract, signing and agreement engines with LynkFiles on its own. Johnny works at Microsoft; every customer, signer and figure
 *  is an invented sample. TST-001: every expected figure and date is worked out by hand beside it. Money is whole cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveContracts } from "../src/contractlive.js";
import { LiveAgreements, agMoney } from "../src/agreelive.js";
import { ContractView } from "../src/contractview.js";
import { AgreeView } from "../src/agreeview.js";
const PEOPLE = [{ id: "johnny", role: "staff" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }];
const T = { start: "2027-01-01", end: "2027-12-31", value: 120_000_000, currency: "USD", renewal: "auto", notice_days: 60, term_months: 12 };
function make(day) {
    const clock = { day }, k = new LiveContracts(PEOPLE, () => clock.day);
    k.saveClause("scope", "Scope", "Microsoft supplies laptops and care plans.");
    k.saveClause("pay", "Payment", "Invoices are paid within 30 days.");
    k.saveClause("law", "Governing law", "The law named in the order form applies.");
    const draft = (o = {}, kind = "master", parent = null, title = "Supply agreement", account = "Fabrikam (sample)", clauses = ["scope", "pay", "law"]) => {
        const r = k.draft({ kind, parent, title, account, clauses, terms: { ...T, ...o } }, "johnny");
        assert.ok(r.ok, r.why);
        return Number(r.id);
    };
    const signOne = (n, who) => { const c = k.contract(n), h = k.current(c).hash; assert.ok(k.signer.see(c.sign, who, h).ok); assert.ok(k.signer.sign(c.sign, who, h).ok); };
    const force = (n) => { assert.ok(k.send(n, ["buyer@fabrikam.example"], "simple", "johnny").ok); signOne(n, "buyer@fabrikam.example"); assert.equal(k.settle(n), "active"); return n; };
    return { clock, k, draft, signOne, force };
}
test("FIL-02: five signers in order, each on the exact version; the same person cannot be named twice", () => {
    const { clock, k, draft, signOne } = make("2027-03-01"), n = draft(), five = ["Ana@x.example", "ben@x.example", "chi@y.example", "dee@y.example", "eli@z.example"];
    assert.equal(k.send(n, [...five, "ANA@x.example"], "simple", "johnny").why, "sg_why_signers", "one person in capitals and in small letters is one signer");
    assert.ok(k.send(n, five, "simple", "johnny").ok);
    const id = k.contract(n).sign, h = k.current(k.contract(n)).hash;
    for (const [i, who] of five.entries()) {
        for (const later of five.slice(i + 1))
            assert.equal(k.signer.see(id, later, h).why, "sg_why_not_yours");
        clock.day = `2027-03-0${i + 2}`;
        signOne(n, who); // one a day: 2, 3, 4, 5 and 6 March
        assert.equal(k.signer.state(k.signer.req(id)), i < 4 ? "partly_signed" : "completed");
    }
    assert.equal(k.signer.req(id).history.filter((x) => x.what === "seen").length, 5);
    assert.equal(k.signer.req(id).history.length, 11); // sent once, seen 5, signed 5
    clock.day = "2027-03-20"; // Johnny looks two weeks later: the contract began on the day the last person signed
    assert.equal(k.settle(n), "active");
    assert.equal(k.contract(n).active_from, "2027-03-06");
    // 51 signers are too many, 50 are not.
    const many = Array.from({ length: 51 }, (_, i) => `s${i}@x.example`), m = draft();
    assert.equal(k.send(m, many, "simple", "johnny").why, "sg_why_signers");
    assert.ok(k.send(m, many.slice(1), "simple", "johnny").ok);
});
test("FIL-03: everyone at once; one refusal stops the round, stays a refusal, and a second round completes", () => {
    const { k, draft, signOne } = make("2027-03-01"), n = draft(), three = ["ana@x.example", "ben@x.example", "chi@y.example"];
    assert.ok(k.send(n, three, "simple", "johnny", "together").ok);
    const first = k.contract(n).sign;
    signOne(n, "chi@y.example");
    assert.deepEqual(k.signer.next(k.signer.req(first)), ["ana@x.example", "ben@x.example"]);
    assert.ok(k.signer.decline(first, "ben@x.example").ok);
    assert.equal(k.signer.cancel(first, "johnny").ok, false, "cancelling afterwards would hide that Ben refused");
    assert.equal(k.signer.state(k.signer.req(first)), "declined");
    assert.equal(k.signer.see(first, "ana@x.example", k.current(k.contract(n)).hash).ok, false);
    assert.equal(k.settle(n), "draft");
    assert.ok(k.revise(n, { terms: { value: 110_000_000 } }, "johnny").ok); // $1,200,000 becomes $1,100,000
    assert.ok(k.send(n, three, "simple", "johnny", "together").ok);
    for (const s of [...three].reverse())
        signOne(n, s);
    assert.equal(k.settle(n), "active");
    assert.equal(k.inForce(n).value, 110_000_000);
    assert.equal(k.contract(n).signedVersion, 2);
    // On the page: three people typed one per line, everyone at once, one of them refuses.
    const v = new ContractView({ t: (key) => key, icon: () => "", today: "2027-03-01", chip: () => "", currency: () => "USD" });
    v.loadSample();
    const p = Number(v.k.draft({ kind: "master", title: "Two sides", account: "Fabrikam (sample)", clauses: ["c1"], terms: T }, "u-owner").id);
    v.act(`of:ct:open:${p}`);
    v.input("of:ct:f:signer", three.join("\n"));
    v.input("of:ct:f:order", "together");
    v.act("of:ct:send");
    const html = v.draw("fl_contracts");
    for (let i = 0; i < 3; i++)
        assert.ok(html.includes(`of:ct:sign:${i}`) && html.includes(`of:ct:refuse:${i}`));
    v.act("of:ct:see:2");
    v.act("of:ct:sign:2");
    assert.deepEqual(v.k.signer.req(v.k.contract(p).sign).signed, ["chi@y.example"]);
    v.act("of:ct:refuse:0");
    assert.equal(v.k.contract(p).state, "draft");
    assert.ok(v.draw("fl_contracts").includes("ct_h_declined"));
});
test("FIL-04: the link ends after 30 days; an identity answer that comes too late signs nothing", () => {
    const { clock, k, draft } = make("2027-01-31"), n = draft(), who = "buyer@fabrikam.example";
    assert.ok(k.send(n, [who], "identity_checked", "johnny").ok);
    const id = k.contract(n).sign, h = k.current(k.contract(n)).hash;
    assert.equal(k.signer.req(id).until, "2027-03-02"); // 31 Jan + 28 days = 28 Feb (2027 is not a leap year), + 2 = 2 March
    clock.day = "2027-03-02";
    assert.ok(k.signer.see(id, who, h).ok);
    assert.ok(k.signer.sign(id, who, h).ok, "the last day still counts");
    clock.day = "2027-03-03";
    assert.equal(k.signer.state(k.signer.req(id)), "expired");
    assert.equal(k.signer.partnerAnswer(id, who, true).why, "sg_why_not_waiting");
    assert.deepEqual(k.signer.req(id).signed, []);
    assert.equal(k.settle(n), "draft");
    // Second try: signed on 4 March, confirmed on 6 March, looked at on 9 March: in force from 6 March.
    clock.day = "2027-03-04";
    assert.ok(k.send(n, [who], "identity_checked", "johnny").ok);
    const two = k.contract(n).sign;
    k.signer.see(two, who, h);
    k.signer.sign(two, who, h);
    clock.day = "2027-03-05";
    assert.ok(k.signer.partnerAnswer(two, who, false).ok);
    assert.equal(k.signer.state(k.signer.req(two)), "sent"); // not confirmed: sign again
    assert.ok(k.signer.sign(two, who, h).ok);
    clock.day = "2027-03-06";
    assert.ok(k.signer.partnerAnswer(two, who, true).ok);
    clock.day = "2027-03-09";
    assert.equal(k.settle(n), "active");
    assert.equal(k.contract(n).active_from, "2027-03-06");
});
test("FIL-05: changing the value never changes a word; the newest wording is taken only on purpose", () => {
    const { k, draft } = make("2027-02-01"), n = draft(), text = (v) => k.contract(n).versions[v - 1].clauses[1].text;
    k.saveClause("pay", "Payment", "Invoices are paid within 14 days.");
    k.saveClause("pay", "Payment", "Invoices are paid within 10 days.");
    assert.deepEqual(k.oldClauses(n), ["pay"]);
    assert.ok(k.revise(n, { terms: { value: 125_000_000 } }, "johnny").ok);
    assert.equal(text(2), "Invoices are paid within 30 days.");
    assert.deepEqual(k.oldClauses(n), ["pay"]);
    assert.ok(k.revise(n, { clauses: ["scope", "pay", "law"] }, "johnny").ok);
    assert.equal(text(3), "Invoices are paid within 10 days.");
    assert.deepEqual(k.oldClauses(n), []);
    assert.deepEqual(k.contract(n).versions.map((v) => [v.clauses[1].v, v.terms.value]), [[1, 120_000_000], [1, 125_000_000], [3, 125_000_000]]);
    assert.equal(new Set(k.contract(n).versions.map((v) => v.hash)).size, 3);
    for (const d of ["2027-02-31", "2027-13-01", "2027-00-10", "tomorrow"])
        assert.equal(k.revise(n, { terms: { end: d } }, "johnny").why, "ct_why_dates", d); // no such day: refused, never a crash
    // On the page the newer wording is named, with one button to take it.
    const v = new ContractView({ t: (key, o) => (o?.["list"] ? `${key} ${o["list"]}` : key), icon: () => "", today: "2027-02-01", chip: () => "", currency: () => "USD" });
    v.loadSample();
    const p = Number(v.k.draft({ kind: "master", title: "X", account: "Y (sample)", clauses: ["c1", "c2"], terms: T }, "u-owner").id);
    v.act(`of:ct:open:${p}`);
    assert.ok(!v.draw("fl_contracts").includes("of:ct:newest"));
    v.k.saveClause("c2", "Late fees", "New wording.");
    assert.ok(v.draw("fl_contracts").includes("ct_old_wording Late fees"));
    v.act("of:ct:newest");
    assert.equal(v.k.current(v.k.contract(p)).clauses[1].text, "New wording.");
    assert.ok(!v.draw("fl_contracts").includes("of:ct:newest"));
});
test("FIL-06: three amendments and two renewals over four years: the terms in force are right on every day", () => {
    const { clock, k, draft, force } = make("2026-12-20"), n = force(draft());
    const amend = (o) => force(draft({ ...k.inForce(n), ...o }, "amendment", n, "Amendment", "Fabrikam (sample)", ["pay"]));
    clock.day = "2027-06-01";
    amend({ value: 150_000_000 }); // 1: $1,500,000
    clock.day = "2028-01-01";
    assert.deepEqual(k.tick().renewed, [n]);
    assert.equal(k.inForce(n).end, "2028-12-31"); // 31 Dec 2027 + 12 months
    assert.equal(k.inForce(n).value, 150_000_000);
    clock.day = "2028-05-10";
    amend({ end: "2029-06-30", notice_days: 90 }); // 2: runs to 30 June 2029, 90 days' notice
    assert.equal(k.inForce(n).end, "2029-06-30", "an amendment signed after a renewal says its own end");
    assert.equal(k.noticeBy(n), "2029-04-01"); // 30 Jun less 90 days: 30 to 31 May, 31 to 30 Apr, 29 more = 1 Apr
    clock.day = "2029-06-30";
    assert.deepEqual(k.tick().renewed, []); // the last day is still inside the term
    clock.day = "2029-07-01";
    assert.deepEqual(k.tick().renewed, [n]);
    assert.equal(k.inForce(n).end, "2030-06-30");
    clock.day = "2029-09-01";
    amend({ value: 99_000_000, renewal: "manual" }); // 3: $990,000 and it no longer renews by itself
    assert.deepEqual([k.inForce(n).value, k.inForce(n).end, k.inForce(n).renewal, k.inForce(n).notice_days], [99_000_000, "2030-06-30", "manual", 90]);
    clock.day = "2030-07-01";
    assert.deepEqual(k.tick(), { renewed: [], expired: [n], held: [] });
    assert.equal(k.contract(n).history.filter((h) => h.what === "renewed").length, 2);
    assert.equal(k.draft({ kind: "amendment", parent: n, title: "Too late", account: "Fabrikam (sample)", clauses: ["pay"], terms: T }, "johnny").why, "ct_why_master_active");
});
test("FIL-07: obligations over a leap year; none falls due after the contract is ended early", () => {
    const { clock, k, draft, force } = make("2027-10-01"), n = force(draft({ start: "2027-10-01", end: "2028-09-30" }));
    assert.ok(k.addObligation(n, { party: "them", text: "Monthly usage report", first: "2027-10-31", every_months: 1, owner: "johnny" }, "johnny").ok);
    assert.ok(k.addObligation(n, { party: "us", text: "Yearly security report", first: "2028-02-29", every_months: 12, owner: "ana" }, "ana").ok);
    assert.ok(k.addObligation(n, { party: "us", text: "Handover meeting", first: "2027-10-15", every_months: 0, owner: "ana" }, "ana").ok);
    const c = k.contract(n), dates = (i) => k.dates(c, c.obligations[i], "2030-12-31");
    // The last day of each month, February 2028 has 29: twelve reports in a twelve-month term.
    assert.deepEqual(dates(0), ["2027-10-31", "2027-11-30", "2027-12-31", "2028-01-31", "2028-02-29", "2028-03-31", "2028-04-30", "2028-05-31", "2028-06-30", "2028-07-31", "2028-08-31", "2028-09-30"]);
    assert.deepEqual(dates(1), ["2028-02-29"]); // the next one, 28 February 2029, is after the end
    assert.deepEqual(dates(2), ["2027-10-15"]);
    clock.day = "2028-03-10";
    for (const d of ["2027-10-31", "2027-11-30", "2027-12-31", "2028-01-31"])
        assert.ok(k.markDone(n, 1, d, "johnny").ok);
    assert.deepEqual(k.overdue(n), [{ obligation: 1, due: "2028-02-29" }, { obligation: 2, due: "2028-02-29" }, { obligation: 3, due: "2027-10-15" }]);
    assert.ok(k.terminate(n, "omar", "Both sides agreed").ok); // ended on 10 March 2028
    clock.day = "2028-09-30";
    assert.equal(k.overdue(n).length, 3, "April to September ask for nothing: the contract is over");
    assert.equal(dates(0).length, 5); // October to February
    assert.equal(k.markDone(n, 1, "2028-03-31", "johnny").why, "ct_why_dates");
    assert.equal(k.giveNotice(n, "omar").why, "ct_why_state", "notice is given on a contract in force only");
});
test("FIL-08: a year of renewals across twelve contracts: who is warned, when, and who renews", () => {
    const { clock, k, draft, force } = make("2027-01-01"), last = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    // Contract m ends on the last day of month m of 2028 with 30 days' notice; the odd ones renew by themselves for 6 months.
    const ns = last.map((_, i) => { const m = i + 1, end = `2028-${String(m).padStart(2, "0")}-${m === 2 ? 29 : last[i]}`; return force(draft({ end, notice_days: 30, term_months: 6, renewal: m % 2 ? "auto" : "manual" }, "master", null, `Contract ${m}`)); });
    // Notice by, 30 days before the end: Jan 31 -> Jan 1, Feb 29 -> Jan 30, Mar 31 -> Mar 1, Apr 30 -> Mar 31, May 31 -> May 1, Jun 30 -> May 31.
    assert.deepEqual(ns.slice(0, 6).map((n) => k.noticeBy(n)), ["2028-01-01", "2028-01-30", "2028-03-01", "2028-03-31", "2028-05-01", "2028-05-31"]);
    clock.day = "2027-12-01"; // days left: Jan 1 = 31, Jan 30 = 60, Mar 1 = 91 (31 + 31 + 29), Mar 31 = 121
    assert.deepEqual(ns.slice(0, 4).map((n) => k.alert(n)), [60, 60, null, null]);
    clock.day = "2027-12-02";
    assert.deepEqual(ns.slice(0, 4).map((n) => k.alert(n)), [30, 60, 90, null]);
    assert.ok(k.giveNotice(ns[2], "omar").ok);
    assert.equal(k.alert(ns[2]), null);
    clock.day = "2027-12-20";
    assert.ok(k.giveNotice(ns[2], "omar").ok);
    assert.equal(k.contract(ns[2]).notice_given, "2027-12-02", "the first notice is the one that counts");
    // 1 January 2029: every contract has ended. Odd ones without notice ran on by six months until past today; March had notice.
    clock.day = "2029-01-01";
    const r = k.tick();
    assert.deepEqual([...new Set(r.expired)], [2, 3, 4, 6, 8, 10, 12]);
    // Jan: 31 Jul 2028, 31 Jan 2029 (2 renewals). May: 30 Nov 2028, 31 May 2029 (2). Jul: 31 Jan 2029 (1). Sep: 31 Mar 2029 (1). Nov: 31 May 2029 (1). 2 + 2 + 1 + 1 + 1 = 7.
    assert.equal(r.renewed.length, 7);
    assert.deepEqual([1, 5, 7, 9, 11].map((n) => k.inForce(n).end), ["2029-01-31", "2029-05-31", "2029-01-31", "2029-03-31", "2029-05-31"], "a term that ends with the month always does");
});
test("FIL-09: a number is never used twice, sent and signed contracts are never deleted, LynkCRM sees only copies", () => {
    const { k, draft, force } = make("2027-01-01"), a = draft(), b = draft({}, "master", null, "B"), c = draft({}, "master", null, "C");
    assert.deepEqual([a, b, c], [1, 2, 3]);
    assert.ok(k.remove(a, "omar").ok);
    assert.equal(draft({}, "master", null, "D"), 4, "number 3 still belongs to C");
    assert.ok(k.remove(4, "omar").ok);
    assert.equal(draft({}, "master", null, "E"), 5, "a deleted number does not come back either");
    force(b);
    assert.equal(k.remove(b, "omar").why, "ct_why_keep");
    assert.ok(k.send(c, ["x@y.example"], "simple", "johnny").ok);
    assert.equal(k.remove(c, "omar").why, "ct_why_keep");
    const o = draft({ value: 5_000_000 }, "order_form", b, "Order 1");
    assert.ok(k.setHold(b, "ana", "Audit").ok);
    assert.equal(k.remove(o, "omar").why, "ct_why_held", "a hold on the master covers what hangs on it");
    const copies = k.statusFor("Fabrikam (sample)");
    assert.deepEqual(copies.map((x) => [x.n, x.kind, x.state, x.value, x.held]), [[2, "master", "active", 120_000_000, true], [3, "master", "out_for_signature", 120_000_000, false], [5, "master", "draft", 120_000_000, false], [6, "order_form", "draft", 5_000_000, true]]);
    assert.throws(() => { copies[0].value = 1; });
    assert.deepEqual(k.statusFor("Contoso (sample)"), []);
});
test("FIL-10: a review reads the terms in force, not the ones an amendment or a renewal has replaced", () => {
    const { clock, k, draft, force } = make("2027-01-01"), A = new LiveAgreements(k);
    assert.ok(A.setPlaybook({ required: { master: ["scope", "pay"], amendment: [] }, max_term_months: 24, min_notice_days: 60 }, "ana").ok);
    const n = force(draft({ notice_days: 30, term_months: 36, renewal: "auto" })), keys = (x) => A.review(x).map((f) => f.key);
    assert.deepEqual(keys(n), ["agr_f_short_notice", "agr_f_long_term", "agr_f_auto_renewal", "agr_f_no_obligations"]);
    // The amendment puts right the notice (90 days) and the renewal (12 months, by hand).
    clock.day = "2027-10-15";
    force(draft({ ...k.inForce(n), notice_days: 90, term_months: 12, renewal: "manual", end: "2028-12-31" }, "amendment", n, "Amendment 1", "Fabrikam (sample)", ["pay"]));
    assert.deepEqual(keys(n), ["agr_f_no_obligations"]); // and it no longer ends within 90 days (31 December 2027 would, 31 December 2028 does not)
    clock.day = "2028-10-02";
    assert.deepEqual(A.review(n).map((f) => [f.key, f.vars["day"]]), [["agr_f_ends_soon", "2028-12-31"], ["agr_f_no_obligations", undefined]]); // 29 + 30 + 31 = 90 days left
    clock.day = "2028-10-01";
    assert.deepEqual(keys(n), ["agr_f_no_obligations"]); // 91 days left
    const s = A.summary(n);
    assert.deepEqual([s.end, s.notice_by, s.renewal, s.clauses], ["2028-12-31", "2028-10-02", "manual", 3]); // 31 Dec less 90 = 2 Oct
    const bare = draft({}, "master", null, "No payment clause", "Contoso (sample)", ["law"]);
    assert.deepEqual(A.review(bare).slice(0, 2).map((f) => f.vars["clause"]), ["Scope", "Payment"]);
    assert.equal(A.setPlaybook({ required: {}, max_term_months: 0, min_notice_days: 0 }, "johnny").why, "agr_why_role");
});
test("FIL-11: one search over thirty agreements finds close words, ranks them and says where", () => {
    const { k, draft } = make("2027-01-01"), A = new LiveAgreements(k);
    k.saveClause("conf", "Confidentiality", "Each side keeps the other's information secret.");
    k.saveClause("ins", "Insurance", "The supplier is insured against loss.");
    for (let i = 1; i <= 30; i++)
        draft({}, "master", null, `Agreement ${i}`, i === 7 ? "Woodgrove Bank (sample)" : "Fabrikam (sample)", i % 3 === 0 ? ["pay", "conf"] : i % 5 === 0 ? ["pay", "ins"] : ["pay"]);
    assert.ok(k.addObligation(12, { party: "us", text: "Confidential shredding certificate", first: "2027-03-01", every_months: 0, owner: "ana" }, "ana").ok);
    // "confidential": every third agreement has the clause (2 points, one begins the other); number 12 also has the exact word in an obligation (3 points) and comes first.
    const hits = A.search("confidential");
    assert.equal(hits.length, 10);
    assert.deepEqual([hits[0].n, hits[0].where, hits[0].score], [12, "obligation", 3]);
    assert.deepEqual(hits.slice(1).map((h) => h.n), [3, 6, 9, 15, 18, 21, 24, 27, 30]);
    // Insurance is in every fifth that is not a third: 5, 10, 20, 25.
    assert.deepEqual(A.search("insurance loss").map((h) => [h.n, h.score]), [[5, 6], [10, 6], [20, 6], [25, 6]]);
    assert.deepEqual(A.search("woodgrove").map((h) => [h.n, h.where]), [[7, "party"]]);
    assert.equal(A.search("payment").length, 20, "never more than 20 results");
    assert.deepEqual(A.search("aeroplane"), []);
    assert.deepEqual(A.search("!! ??"), []);
});
test("FIL-12: a letter from the contract's own terms: money as people write it, and no field left in brackets", () => {
    const { k, draft } = make("2027-01-01"), A = new LiveAgreements(k), n = draft();
    for (const [body, bad] of [["Dear {Customer}, thank you.", "{Customer}"], ["Ends on {end day}.", "{end day}"], ["Ends on {end_day.", "{"], ["Paid {}.", "{}"]]) {
        const r = A.saveTemplate("letter", "Letter", body, "johnny");
        assert.deepEqual([r.why, r.missing], ["agr_why_field_name", [bad]]);
    }
    assert.ok(A.saveTemplate("letter", "Letter", "{customer}: {title} is worth {value} and ends on {end_day}. Tell us by {notice_day}.", "johnny").ok);
    const g = A.generate("letter", A.dataFrom(n), "johnny"); // notice: 31 December less 60 days = 1 November
    assert.equal(A.doc(g.id).text, "Fabrikam (sample): Supply agreement is worth 1,200,000.00 USD and ends on 2027-12-31. Tell us by 2027-11-01.");
    assert.deepEqual([agMoney(1_500_000, "RWF"), agMoney(5, "USD"), agMoney(1_234_567, "KWD"), agMoney(-99, "EUR"), agMoney(0, "JPY")], ["1,500,000 RWF", "0.05 USD", "1,234.567 KWD", "-0.99 EUR", "0 JPY"]); // no decimals, two, three
    assert.ok(A.saveTemplate("letter", "Letter", "New wording for {customer}.", "ana").ok);
    assert.equal(A.doc(g.id).v, 1);
    assert.equal(A.template("letter").versions.length, 2);
    assert.equal(A.generate("letter", { customer: "{end_day}" }, "ana").ok, true);
    assert.equal(A.docs.at(-1).text, "New wording for {end_day}.", "a value is put in as typed and never read as a field");
    // On the page the message names what to change.
    const v = new AgreeView({ t: (key, o) => (o?.["list"] ? `${key}:${o["list"]}` : key), icon: () => "", today: "2027-01-01", currency: () => "USD" });
    v.act("wk:ag:sample");
    v.input("wk:ag:f:tt", "Letter");
    v.input("wk:ag:f:tb", "Dear {Customer Name}");
    v.act("wk:ag:template");
    assert.ok(v.draw("fl_templates").includes("agr_why_field_name:{Customer Name}"));
});
test("FIL-13: one policy to 500 people: 477 go out, 23 rows stay with their reason, and the count is always right", () => {
    const { k } = make("2027-01-01"), A = new LiveAgreements(k);
    assert.ok(A.saveTemplate("policy", "Travel policy", "{name} accepts the travel policy of {year}.", "ana").ok);
    const row = (i) => ({ signer: `p${i}@microsoft.example`, data: { name: `Person ${i}`, year: "2027" } }), rows = Array.from({ length: 500 }, (_, i) => row(i + 1));
    for (let i = 0; i < 10; i++)
        rows[i * 50] = { signer: "  ", data: { name: "X", year: "2027" } }; // 10 with no signer: rows 1, 51 ... 451
    for (let i = 0; i < 8; i++)
        rows[i * 50 + 10] = { ...row(i * 50 + 11), data: { name: "", year: "2027" } }; // 8 with no name: rows 11, 61 ... 361
    for (let i = 0; i < 5; i++)
        rows[i * 50 + 20] = { ...row(i * 50 + 20), signer: `P${i * 50 + 20}@Microsoft.example` }; // 5 already in the list, in capitals: rows 21, 71 ... 221
    assert.equal(A.bulk("policy", [...rows, row(501)], "simple", "ana").why, "agr_why_rows");
    assert.equal(A.bulk("policy", rows, "simple", "johnny").why, "agr_why_role");
    assert.equal(k.signer.requests.length, 0);
    const r = A.bulk("policy", rows, "simple", "ana"), b = A.batches[0];
    assert.equal(r.sent, 477); // 500 - 10 - 8 - 5
    const by = (w) => b.problems.filter((p) => p.why === w).map((p) => p.row);
    assert.deepEqual(by("agr_why_signer").slice(0, 3), [1, 51, 101]);
    assert.equal(by("agr_why_missing").length, 8);
    assert.deepEqual(by("agr_why_twice"), [21, 71, 121, 171, 221]);
    assert.deepEqual([A.docs.length, k.signer.requests.length], [477, 477]);
    b.items.slice(0, 400).forEach((it) => assert.ok(A.signAs(it).ok));
    b.items.slice(400, 410).forEach((it) => assert.ok(k.signer.decline(it.sign, it.signer).ok));
    assert.deepEqual(A.tally(b.items), { completed: 400, declined: 10, sent: 67 }); // 400 + 10 + 67 = 477
    assert.equal(A.signAs(b.items[0]).ok, false, "nobody signs twice");
});
test("FIL-14: a visitor form open for 90 days: one document each, nothing after the last day", () => {
    const { clock, k } = make("2027-01-01"), A = new LiveAgreements(k);
    assert.ok(A.saveTemplate("visit", "Visitor terms", "{name} of {company} accepts the visitor terms.", "ana").ok);
    const open = (until, level = "simple") => A.openForm("visit", { title: "Visitors", until, level: level }, "ana");
    assert.equal(open("2027-04-02").why, "agr_why_until");
    assert.equal(open("2027-04-31").why, "agr_why_until");
    assert.equal(open("2027-13-01").why, "agr_why_until");
    assert.equal(open("2027-03-01", "magic").why, "sg_why_level");
    const f = open("2027-04-01").id; // 1 January + 90 days: 30 in January, 28, 31, and 1 April
    for (const [i, who] of ["Dee", "Eli", "Fay"].entries()) {
        clock.day = `2027-0${i + 1}-15`;
        assert.ok(A.submit(f, `${who}@x.example`, { name: who, company: "Contoso" }).ok);
    }
    assert.equal(A.submit(f, "DEE@x.example", { name: "Dee", company: "Contoso" }).why, "agr_why_twice");
    assert.deepEqual(A.submit(f, "gus@x.example", { name: "Gus", company: " " }).missing, ["company"]);
    assert.equal(A.docs.length, 3);
    // The template changes on 20 March: whoever comes later signs the new text, the three before keep theirs.
    clock.day = "2027-03-20";
    assert.ok(A.saveTemplate("visit", "Visitor terms", "{name} of {company} accepts the visitor and photo terms.", "ana").ok);
    clock.day = "2027-04-01";
    assert.ok(A.submit(f, "gus@x.example", { name: "Gus", company: "Contoso" }).ok);
    assert.deepEqual(A.docs.map((d) => d.v), [1, 1, 1, 2]);
    assert.equal(A.docs[3].text, "Gus of Contoso accepts the visitor and photo terms.");
    clock.day = "2027-04-02";
    assert.equal(A.submit(f, "hal@x.example", { name: "Hal", company: "Contoso" }).why, "agr_why_closed");
    const [dee, , , gus] = A.forms[0].items;
    assert.equal(A.signAs(dee).ok, false, "Dee's link ended on 14 February (15 January + 30 days)");
    assert.ok(A.signAs(gus).ok);
});
test("FIL-15: a legal hold set while the contract is out for signature: nothing moves until it is lifted", () => {
    const { clock, k, draft, signOne, force } = make("2027-05-01"), n = draft();
    assert.ok(k.send(n, ["buyer@fabrikam.example"], "simple", "johnny").ok);
    assert.ok(k.setHold(n, "ana", "Court order").ok);
    const before = JSON.stringify(k.contract(n));
    clock.day = "2027-05-04";
    signOne(n, "buyer@fabrikam.example"); // the signer's own act on their own link
    assert.equal(k.settle(n), "out_for_signature");
    assert.equal(JSON.stringify(k.contract(n)), before, "the held contract is exactly as it was");
    assert.equal(k.revise(n, { terms: { value: 1 } }, "ana").why, "ct_why_held");
    clock.day = "2027-08-01";
    assert.ok(k.liftHold(n, "omar", "Case closed").ok);
    assert.equal(k.settle(n), "active");
    assert.equal(k.contract(n).active_from, "2027-05-04", "in force from the day it was signed, not the day the hold ended");
    // A hold on the master stops its amendment too, and an amendment cannot go out once the master is over.
    const m = force(draft()), a = draft({ value: 1 }, "amendment", m, "Amendment");
    assert.ok(k.setHold(m, "ana", "Audit").ok);
    assert.equal(k.send(a, ["x@y.example"], "simple", "ana").why, "ct_why_held");
    assert.ok(k.liftHold(m, "ana", "Done").ok);
    assert.ok(k.terminate(m, "omar", "Sold").ok);
    assert.equal(k.send(a, ["x@y.example"], "simple", "ana").why, "ct_why_master_active");
});
