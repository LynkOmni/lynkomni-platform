/** LynkFiles' agreement help (section 6 leader gaps): review against the playbook, search, templates, bulk send and forms.
 *  Invented sample people and figures; every expected figure is worked out by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveContracts } from "../src/contractlive.js";
import { LiveAgreements, agClose, agFields, agScore, agWords } from "../src/agreelive.js";
const TODAY = "2027-02-01";
function setUp() {
    const K = new LiveContracts([{ id: "u-own", role: "owner" }, { id: "u-man", role: "manager" }, { id: "u-st", role: "staff" }], () => TODAY);
    K.saveClause("pay", "Payment", "Invoices are paid within 30 days.");
    K.saveClause("conf", "Confidentiality", "Each party keeps the other's information secret.");
    K.saveClause("liab", "Liability", "Liability is limited to the fees paid in the last year.");
    return { K, A: new LiveAgreements(K) };
}
const terms = (o = {}) => ({ start: "2027-02-01", end: o.end ?? "2028-01-31", value: 1_200_000, currency: "USD", renewal: o.renewal ?? "manual", notice_days: o.notice_days ?? 30, term_months: o.term_months ?? 12 });
test("review: findings from the playbook and the clause library, most serious first; nothing changes", () => {
    const { K, A } = setUp();
    assert.equal(A.setPlaybook({ required: { master: ["pay", "liab"] }, max_term_months: 24, min_notice_days: 60 }, "u-st").why, "agr_why_role");
    assert.equal(A.setPlaybook({ required: { master: ["pay", "nope"] }, max_term_months: 24, min_notice_days: 60 }, "u-own").why, "agr_why_clause");
    assert.equal(A.setPlaybook({ required: { master: ["pay", "liab"] }, max_term_months: 24, min_notice_days: 60 }, "u-own").ok, true);
    const n = Number(K.draft({ kind: "master", title: "Supply agreement (sample)", account: "Northwind (sample)", clauses: ["pay", "conf"], terms: terms({ term_months: 36, renewal: "auto" }) }, "u-st").id);
    K.saveClause("pay", "Payment", "Invoices are paid within 14 days."); // the library moves on to version 2
    const before = JSON.stringify(K.contract(n));
    const f = A.review(n);
    // high: Liability missing; notice 30 is below 60. medium: Payment is version 1 of 2; 36 months is above 24. info: renews by itself, notice by 2028-01-31 less 30 days = 2028-01-01.
    assert.deepEqual(f.map((x) => [x.key, x.level]), [["agr_f_missing_clause", "high"], ["agr_f_short_notice", "high"], ["agr_f_old_clause", "medium"], ["agr_f_long_term", "medium"], ["agr_f_auto_renewal", "info"]]);
    assert.equal(f[0].vars.clause, "Liability");
    assert.deepEqual(f[2].vars, { clause: "Payment", v: 1, latest: 2 });
    assert.equal(f[4].vars.day, "2028-01-01");
    assert.equal(JSON.stringify(K.contract(n)), before, "a review never changes the agreement");
    const s = A.summary(n);
    assert.deepEqual([s.account, s.end, s.value, s.notice_by, s.clauses, s.obligations], ["Northwind (sample)", "2028-01-31", 1_200_000, "2028-01-01", 2, 0]);
});
test("search: close words count, each result says where, best first", () => {
    assert.deepEqual(agWords("Is it renewed by 2028?"), ["renewed", "2028"]);
    assert.equal(agClose("renew", "renewal"), 2);
    assert.equal(agClose("confidential", "confidentiality"), 2);
    assert.equal(agClose("liable", "liability"), 1); // the same first four letters, neither begins the other
    assert.equal(agClose("pay", "liability"), 0);
    // "secret information": secret is in the text (3), information is in the text (3) = 6
    assert.equal(agScore(["secret", "information"], "Each party keeps the other's information secret."), 6);
    const { K, A } = setUp();
    const a = Number(K.draft({ kind: "master", title: "Supply agreement (sample)", account: "Northwind (sample)", clauses: ["pay", "conf"], terms: terms() }, "u-st").id);
    const b = Number(K.draft({ kind: "master", title: "Cleaning services (sample)", account: "Contoso (sample)", clauses: ["pay", "liab"], terms: terms() }, "u-st").id);
    const hits = A.search("confidential information");
    assert.deepEqual(hits.map((h) => [h.n, h.where, h.label]), [[a, "clause", "Confidentiality"]]); // confidential begins confidentiality (2) + information (3) = 5
    assert.equal(hits[0].score, 5);
    assert.deepEqual(A.search("liability").map((h) => h.n), [b]);
    assert.deepEqual(A.search("contoso").map((h) => [h.n, h.where]), [[b, "party"]]);
    assert.deepEqual(A.search("payment").map((h) => h.n), [a, b], "the same score keeps the order of the agreements");
    assert.deepEqual(A.search("zebra"), []);
    assert.deepEqual(A.search("a of"), [], "words under three letters ask nothing");
});
test("templates: a document only when every field has a value; it keeps its version and fingerprint", () => {
    const { K, A } = setUp();
    assert.deepEqual(agFields("Dear {customer}, from {start_day} to {end_day}. Thank you, {customer}."), ["customer", "start_day", "end_day"]);
    assert.equal(A.saveTemplate("Bad Id", "X", "x", "u-st").why, "agr_why_template");
    assert.equal(A.saveTemplate("nda", "Non-disclosure (sample)", "{customer} agrees to keep information secret from {start_day}.", "u-st").ok, true);
    const miss = A.generate("nda", { customer: "Northwind (sample)" }, "u-st");
    assert.deepEqual([miss.ok, miss.why, miss.missing], [false, "agr_why_missing", ["start_day"]]);
    const g = A.generate("nda", { customer: "Northwind (sample)", start_day: "2027-03-01" }, "u-st");
    const d = A.doc(g.id);
    assert.equal(d.text, "Northwind (sample) agrees to keep information secret from 2027-03-01.");
    assert.match(d.hash, /^[0-9a-f]{64}$/);
    A.saveTemplate("nda", "Non-disclosure (sample)", "{customer} keeps information secret from {start_day}.", "u-st");
    assert.equal(A.template("nda").versions.length, 2);
    assert.equal(A.doc(g.id).v, 1, "a generated document never changes when its template does");
    const n = Number(K.draft({ kind: "master", title: "Supply agreement (sample)", account: "Northwind (sample)", clauses: ["pay"], terms: terms() }, "u-st").id);
    assert.equal(A.generate("nda", A.dataFrom(n), "u-st").ok, true, "an agreement's own terms fill the fields");
});
test("bulk send: one request for each good row, problem rows keep their reason, nobody twice", () => {
    const { K, A } = setUp();
    A.saveTemplate("policy", "Policy to sign (sample)", "{name} has read the policy of {year}.", "u-man");
    const rows = [{ signer: "Ana (sample)", data: { name: "Ana", year: "2027" } }, { signer: "Ben (sample)", data: { name: "Ben", year: "" } },
        { signer: "ana (sample)", data: { name: "Ana", year: "2027" } }, { signer: "", data: { name: "X", year: "2027" } }, { signer: "Chi (sample)", data: { name: "Chi", year: "2027" } }];
    assert.equal(A.bulk("policy", rows, "simple", "u-st").why, "agr_why_role");
    const r = A.bulk("policy", rows, "simple", "u-man");
    assert.equal(r.sent, 2); // Ana and Chi
    const b = A.batches[0];
    assert.deepEqual(b.problems.map((p) => [p.row, p.why, p.missing]), [[2, "agr_why_missing", ["year"]], [3, "agr_why_twice", []], [4, "agr_why_signer", []]]);
    assert.equal(A.docs.length, 2, "no document is kept for a row that was not sent");
    assert.equal(K.signer.requests.length, 2);
    assert.deepEqual(A.tally(b.items), { sent: 2 });
    assert.equal(A.signAs(b.items[0]).ok, true);
    assert.deepEqual(A.tally(b.items), { completed: 1, sent: 1 });
    assert.equal(K.signer.complete(b.items[0].sign, A.doc(b.items[0].doc).hash), true, "signed on exactly the generated text");
});
test("forms: open until a last day, one document and one request for each person, closed means closed", () => {
    const { A } = setUp();
    A.saveTemplate("visit", "Visitor terms (sample)", "{name} of {company} accepts the visitor terms.", "u-man");
    assert.equal(A.openForm("visit", { title: "Visitors", until: "2027-06-01", level: "simple" }, "u-man").why, "agr_why_until"); // more than 90 days after 1 February
    assert.equal(A.openForm("visit", { title: "Visitors", until: "2027-01-31", level: "simple" }, "u-man").why, "agr_why_until");
    const f = A.openForm("visit", { title: "Visitors", until: "2027-03-01", level: "simple" }, "u-man").id;
    assert.deepEqual(A.submit(f, "Dee (sample)", { name: "Dee" }).missing, ["company"]);
    assert.equal(A.submit(f, "Dee (sample)", { name: "Dee", company: "Fabrikam (sample)" }).ok, true);
    assert.equal(A.submit(f, "dee (sample)", { name: "Dee", company: "Fabrikam (sample)" }).why, "agr_why_twice");
    assert.equal(A.closeForm(f, "u-st").why, "agr_why_role");
    assert.equal(A.closeForm(f, "u-own").ok, true);
    assert.equal(A.submit(f, "Eli (sample)", { name: "Eli", company: "Fabrikam (sample)" }).why, "agr_why_closed");
    assert.equal(A.forms[0].items.length, 1);
});
