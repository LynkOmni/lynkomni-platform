/** Johnny's tasks INV-02 to INV-14 (catalog/requirements.v1.json), LynkInv's catch-up with its leader: at Microsoft with invented
 *  sample customers and figures. LynkInv's customer portal (ts/src/portallive.ts on ts/src/invlive.ts) is proven on its own first:
 *  joining by a work email domain or the company's own sign-in, paying automatically under the customer's own capped standing
 *  instruction, pay links, remittance advice files with deductions, certificates, delivery into the customer's own accounts portal,
 *  card surcharges and card line data; then joined with LynkAcc (INV-13). Every expected figure is worked out beside it (TST-001).
 *  Money is whole cents; quantities are thousandths. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInvoices } from "../src/invlive.js";
import { LivePortal, ptDigest, ptMinor } from "../src/portallive.js";
import { LiveBooks } from "../src/acclive.js";
import { themed, palette, paletteVars } from "../src/branding.js";
import { ptBuyerHtml, ptLinkHtml } from "../src/portalbuyer.js";
const PEOPLE = [{ id: "maria", role: "accountant" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];
const enc = (s) => new TextEncoder().encode(s);
const PDF = enc("%PDF-1.4 sample certificate");
const KEY = "a".repeat(64);
function setup(books = null) {
    const clock = { day: "2026-12-01" };
    const L = new LiveInvoices(PEOPLE, () => clock.day);
    if (books)
        L.link(books);
    const fab = L.addCustomer({ name: "Fabrikam (sample)", currency: "USD", terms: "net_30" }).id;
    const con = L.addCustomer({ name: "Contoso (sample)", currency: "USD", terms: "net_30" }).id;
    const bill = (c, text, unit) => { const d = L.draft({ customer: c, lines: [{ text, qty: 1000, unit, tax_bp: 0 }] }, "maria").id; return L.issue(d, "maria").id; };
    // Issued 1 December on net 30, so all are due 31 December.
    assert.equal(bill(fab, "Consulting (sample)", 100_000), "INV-1001"); // 1,000.00
    assert.equal(bill(fab, "Licences (sample)", 250_000), "INV-1002"); // 2,500.00
    assert.equal(bill(fab, "Training (sample)", 480_000), "INV-1003"); // 4,800.00
    assert.equal(bill(con, "Support (sample)", 50_000), "INV-1004"); //   500.00
    const P = new LivePortal(L);
    const nadia = P.invite("maria", "acct-nadia", [fab], "buyer_admin").id;
    P.join(nadia, "acct-nadia");
    const ben = P.invite("maria", "acct-ben", [fab], "buyer").id;
    P.join(ben, "acct-ben");
    const vic = P.invite("maria", "acct-vic", [fab], "viewer").id;
    P.join(vic, "acct-vic");
    return { clock, L, P, fab, con, nadia, ben, vic };
}
const open = (L, no) => L.open(L.inv(no));
test("INV-02 joining by a work email domain: a viewer, only after someone else says yes", () => {
    const { clock, P, fab, nadia } = setup();
    // Only staff set the domains; at most 5, each a real domain.
    assert.equal(P.setDomains("ana", fab, ["fabrikam.example"]).why, "pt_why_role");
    assert.equal(P.setDomains("maria", fab, ["a.example", "b.example", "c.example", "d.example", "e.example", "f.example"]).why, "pt_why_domain");
    assert.equal(P.setDomains("maria", fab, ["not a domain"]).why, "pt_why_domain");
    assert.ok(P.setDomains("maria", fab, ["Fabrikam.example "]).ok);
    assert.deepEqual(P.domains.get(fab), ["fabrikam.example"], "kept in small letters, spaces dropped");
    // A domain that is not listed cannot ask; only the domain is kept, never the address.
    assert.equal(P.askToJoin("acct-omar", fab, "omar@gmail.example").why, "pt_why_domain_not");
    const j = P.askToJoin("acct-omar", fab, "Omar@Fabrikam.example").id;
    assert.equal(P.joins[0].domain, "fabrikam.example");
    assert.equal(JSON.stringify(P.joins).includes("omar@"), false);
    assert.equal(P.askToJoin("acct-omar", fab, "omar@fabrikam.example").why, "pt_why_twice");
    // A viewer of that company cannot decide; its buyer admin can.
    const vic = P.people.find((p) => p.account === "acct-vic").id;
    assert.equal(P.decideJoin(vic, j, true).why, "pt_why_role");
    const omar = P.decideJoin(nadia, j, true).id;
    const o = P.person(omar);
    assert.deepEqual([o.role, o.state, o.customers], ["viewer", "active", [fab]]);
    // As a viewer Omar sees and downloads but never pays.
    assert.ok("invoices" in P.view(omar, fab));
    assert.equal(P.pay(omar, fab, [{ no: "INV-1001", amount: 100_000 }], "card").why, "pt_why_role");
    // A request waits ask_days (14): asked 1 December, decided 16 December (15 days) is too late.
    const k = P.askToJoin("acct-lin", fab, "lin@fabrikam.example").id;
    clock.day = "2026-12-16";
    assert.equal(P.decideJoin("maria", k, true).why, "pt_why_expired");
    assert.equal(P.joins.find((x) => x.id === k).state, "ended");
});
test("INV-03 the company's own sign-in: only people its directory confirms, as viewers", () => {
    const { P, fab, con } = setup();
    const dir = { confirms: (issuer, account) => issuer === "fabrikam-directory" && account.endsWith("@fab") };
    assert.equal(P.signInWithCompany("lee@fab", fab).why, "pt_why_no_sign_in");
    assert.equal(P.setSignIn("ana", fab, "fabrikam-directory").why, "pt_why_role");
    assert.ok(P.setSignIn("maria", fab, "fabrikam-directory").ok);
    assert.equal(P.signInWithCompany("lee@fab", fab).why, "pt_why_no_sign_in", "no directory connector, no sign-in");
    P.directory = dir;
    assert.equal(P.signInWithCompany("eve@other", fab).why, "pt_why_not_confirmed");
    const lee = P.signInWithCompany("lee@fab", fab).id;
    assert.deepEqual([P.person(lee).role, P.person(lee).customers], ["viewer", [fab]]);
    // The second time is the same person; another company is not theirs.
    assert.equal(P.signInWithCompany("lee@fab", fab).id, lee);
    assert.ok(P.setSignIn("maria", con, "fabrikam-directory").ok);
    assert.equal(P.signInWithCompany("lee@fab", con).why, "pt_why_not_yours");
    assert.equal(P.people.filter((p) => p.account === "lee@fab").length, 1);
});
test("INV-04 paying automatically: told before, collected on the due day under the cap, counted only when confirmed", () => {
    const { clock, L, P, fab, nadia } = setup();
    // Cap 3,000.00 by card, held by the provider as PRV-SI-77.
    const a = P.setAutopay(nadia, fab, "card", 300_000, "PRV-SI-77").id;
    assert.equal(P.autopays[0].id, a);
    // 28 December is notice_days (3) before 31 December: INV-1001 (1,000.00) and INV-1002 (2,500.00) are told "soon";
    // INV-1003 (4,800.00) is above the 3,000.00 cap, so the company is told it will not be collected.
    clock.day = "2026-12-28";
    assert.deepEqual(P.runAutopay(), { told: 3, sent: [], over: 0 });
    assert.deepEqual(P.notices.map((n) => [n.kind, n.ref, n.amount]), [["autopay_soon", "INV-1001", 100_000], ["autopay_soon", "INV-1002", 250_000], ["autopay_over_cap", "INV-1003", 480_000]]);
    // INV-1002 is disputed on 29 December, so it is left alone.
    clock.day = "2026-12-29";
    assert.ok(P.dispute(nadia, "INV-1002", "price", "").ok);
    // 31 December: only INV-1001 is sent (1,000.00); INV-1003 stays over the cap, told once only.
    clock.day = "2026-12-31";
    const run = P.runAutopay();
    assert.equal(run.sent.length, 1);
    assert.equal(run.over, 1);
    assert.equal(P.notices.filter((n) => n.kind === "autopay_over_cap").length, 1);
    // Waiting on the provider: nothing is sent twice.
    assert.deepEqual(P.runAutopay().sent, []);
    assert.equal(open(L, "INV-1001"), 100_000, "not paid until the provider confirms");
    assert.ok(P.confirm(run.sent[0], true, "cloud").ok);
    assert.equal(open(L, "INV-1001"), 0);
    // Told before (2) and after (1), plus the over-cap notice: 4 in all.
    assert.deepEqual(P.notices.map((n) => n.kind).sort(), ["autopay_over_cap", "autopay_sent", "autopay_soon", "autopay_soon"]);
});
test("INV-05 who may pay automatically, and stopping it", () => {
    const { clock, L, P, fab, nadia, ben, vic } = setup();
    assert.equal(P.setAutopay(vic, fab, "card", 100_000, "PRV-1").why, "pt_why_role");
    assert.equal(P.setAutopay(ben, fab, "cash", 100_000, "PRV-1").why, "pt_why_way");
    assert.equal(P.setAutopay(ben, fab, "card", 0, "PRV-1").why, "pt_why_amount");
    assert.equal(P.setAutopay(ben, fab, "card", 100_000, " ").why, "pt_why_held");
    const first = P.setAutopay(ben, fab, "card", 100_000, "PRV-1").id;
    const second = P.setAutopay(nadia, fab, "bank", 500_000, "PRV-2").id;
    assert.deepEqual(P.autopays.map((x) => [x.id, x.state]), [[first, "stopped"], [second, "on"]], "a new instruction replaces the old");
    assert.equal(P.stopAutopay(vic, second).why, "pt_why_role");
    assert.ok(P.stopAutopay(ben, second).ok);
    clock.day = "2026-12-31";
    assert.deepEqual(P.runAutopay(), { told: 0, sent: [], over: 0 });
    assert.equal(L.receipts.length, 0);
});
test("INV-06 pay links: one invoice, a digest only, part payments without paying twice, and an end", () => {
    const { clock, L, P } = setup();
    assert.equal(P.makeLink("ana", "INV-1001").why, "pt_why_role");
    assert.equal(P.makeLink("maria", "INV-1001", 61).why, "pt_why_link_days");
    const made = P.makeLink("maria", "INV-1001", 14, KEY);
    assert.equal(made.key, KEY);
    assert.deepEqual(Object.keys(P.links[0]).sort(), ["by", "digest", "made", "no", "stopped", "until"], "the key itself is never kept");
    assert.equal(P.links[0].digest, ptDigest(KEY));
    assert.equal(P.links[0].until, "2026-12-15"); // 1 December + 14 days
    const v = P.linkView(KEY);
    assert.deepEqual([v.no, v.total, v.open], ["INV-1001", 100_000, 100_000]);
    assert.equal(JSON.stringify(v).includes("Fabrikam"), false, "a link shows nothing else of the customer");
    assert.equal(P.linkView("b".repeat(64)).why, "pt_why_link");
    // 400.00 now; 700.00 more is refused while 400.00 waits (1,000.00 - 400.00 = 600.00 left); 600.00 is fine.
    const p1 = P.payByLink(KEY, 40_000, "card").id;
    assert.equal(P.payByLink(KEY, 70_000, "card").why, "pt_why_amount");
    const p2 = P.payByLink(KEY, 60_000, "mobile").id;
    assert.ok(P.confirm(p1, true, "cloud").ok && P.confirm(p2, true, "cloud").ok);
    assert.equal(open(L, "INV-1001"), 0);
    // A second link ends on its last day; a stopped link opens nothing.
    P.makeLink("maria", "INV-1002", 14, "c".repeat(64));
    clock.day = "2026-12-15";
    assert.ok("no" in P.linkView("c".repeat(64)));
    clock.day = "2026-12-16";
    assert.equal(P.linkView("c".repeat(64)).why, "pt_why_link");
    P.makeLink("maria", "INV-1003", 14, "d".repeat(64));
    assert.ok(P.stopLink("maria", "INV-1003").ok);
    assert.equal(P.payByLink("d".repeat(64), 1_000, "card").why, "pt_why_link");
});
test("INV-07 card surcharge: only where the country's rule allows, never above the cost, shown first and rounded once", () => {
    const { L, P } = setup();
    assert.equal(P.setSurcharge("maria", "US", 250, 250).why, "pt_why_surcharge_country", "no rule confirmed: no surcharge");
    P.surchargeRule = (c) => (c === "US" ? { max_bp: 300 } : null);
    assert.equal(P.setSurcharge("ana", "US", 250, 250).why, "pt_why_role");
    assert.equal(P.setSurcharge("maria", "US", 300, 250).why, "pt_why_surcharge_high", "3% is above the business's own 2.5% card cost");
    assert.equal(P.setSurcharge("maria", "US", 350, 400).why, "pt_why_surcharge_high", "3.5% is above the country's 3%");
    assert.ok(P.setSurcharge("maria", "US", 250, 250).ok);
    // 1,234.57 × 2.5% = 30.864 25, half up once: 30.86. Never on a bank transfer.
    assert.equal(P.surchargeOn(123_457, "card"), 3_086);
    assert.equal(P.surchargeOn(123_457, "bank"), 0);
    // Contoso pays INV-1004 (500.00) by card through a link: shown first as 12.50 (500.00 × 2.5% = 12.50).
    P.makeLink("maria", "INV-1004", 14, KEY);
    assert.equal(P.linkView(KEY).surcharge_bp, 250);
    const r = P.payByLink(KEY, 50_000, "card").id;
    assert.deepEqual(P.surcharges.map((s) => [s.receipt, s.amount, s.state]), [[r, 1_250, "sent"]]);
    assert.ok(P.confirm(r, true, "cloud").ok);
    assert.deepEqual([P.surcharges[0].state, P.surcharges[0].posted, open(L, "INV-1004")], ["confirmed", null, 0], "on its own LynkInv posts nothing");
    // Off again: nothing is added.
    assert.ok(P.setSurcharge("maria", "US", 0, 0).ok);
    assert.equal(P.surchargeOn(123_457, "card"), 0);
});
test("INV-08 a remittance advice: rows checked, a deduction becomes a dispute, the payment follows the advice", () => {
    const { L, P, fab, ben, vic } = setup();
    const csv = 'invoice,paid,deducted,reason\nINV-1001,1000.00,,\nINV-1002,"2,300.00",200.00,price\nINV-1003,1500,,\n';
    assert.equal(P.uploadRemittance(vic, fab, enc(csv), "BANK-REF-9").why, "pt_why_role");
    assert.equal(P.uploadRemittance(ben, fab, PDF, "BANK-REF-9").why, "pt_why_file");
    assert.equal(P.uploadRemittance(ben, fab, enc("invoice,amount\nINV-1001,10\n"), "X").why, "pt_why_columns");
    const bad = P.uploadRemittance(ben, fab, enc("invoice,paid\nINV-1004,10.00\nINV-1001,1000.01\nINV-1001,abc\n"), "X");
    assert.deepEqual(bad.problems, [{ row: 2, why: "pt_why_not_yours" }, { row: 3, why: "pt_why_more_than_open" }, { row: 4, why: "pt_why_amount" }]);
    assert.equal(P.remittances.length, 0, "nothing is kept while a row has a problem");
    const id = P.uploadRemittance(ben, fab, enc(csv), "BANK-REF-9").id;
    const ra = P.remittances[0];
    // 1,000.00; 2,300.00 paid with 200.00 deducted (2,500.00 in all); 1,500.00 of 4,800.00.
    assert.deepEqual(ra.rows.map((x) => [x.no, x.paid, x.deducted]), [["INV-1001", 100_000, 0], ["INV-1002", 230_000, 20_000], ["INV-1003", 150_000, 0]]);
    assert.equal(ra.disputes.length, 1);
    assert.equal(L.inv("INV-1002").disputed, true);
    assert.equal(L.receipts.length, 0, "an advice never moves money by itself");
    // The business records the bank payment the advice describes: one receipt per row with the bank reference.
    assert.equal(P.receiveAdvice("ana", id).why, "pt_why_role");
    const got = P.receiveAdvice("maria", id);
    assert.ok(got.ok);
    assert.deepEqual(L.receipts.map((r) => [r.amount, r.named, r.ref]), [[100_000, ["INV-1001"], "BANK-REF-9"], [230_000, ["INV-1002"], "BANK-REF-9"], [150_000, ["INV-1003"], "BANK-REF-9"]]);
    for (const r of [...L.receipts])
        assert.ok(L.confirmReceipt(r.id, true, "cloud").ok);
    // Open after: 0; 2,500.00 - 2,300.00 = 200.00 (the disputed deduction); 4,800.00 - 1,500.00 = 3,300.00.
    assert.deepEqual(["INV-1001", "INV-1002", "INV-1003"].map((n) => open(L, n)), [0, 20_000, 330_000]);
    assert.equal(P.receiveAdvice("maria", id).why, "pt_why_state", "an advice is used once");
    assert.equal(ptMinor("1,234.5", "USD"), 123_450);
    assert.equal(ptMinor("1.234", "USD"), null, "never more decimals than the currency has");
});
test("INV-09 certificates: checked by their bytes, accepted by the business, warned before they end", () => {
    const { clock, P, fab, nadia, ben, vic } = setup();
    assert.equal(P.sendCertificate(vic, fab, "tax_exemption", "EX-77", "2027-01-20", PDF).why, "pt_why_role");
    assert.equal(P.sendCertificate(ben, fab, "tax_exemption", "EX-77", "2027-01-20", enc("MZ program")).why, "pt_why_file");
    assert.equal(P.sendCertificate(ben, fab, "other", "EX-77", "2027-01-20", PDF).why, "pt_why_fill");
    assert.equal(P.sendCertificate(ben, fab, "tax_exemption", "EX-77", "2026-11-30", PDF).why, "pt_why_date");
    const c = P.sendCertificate(ben, fab, "tax_exemption", "EX-77", "2027-01-20", PDF).id;
    assert.equal(P.certificates[0].file.length, 64, "only the file's fingerprint is kept here; the file goes to LynkFiles");
    assert.equal(P.decideCertificate(nadia, c, true).why, "pt_why_role", "the buyer's own admin cannot accept it");
    assert.ok(P.decideCertificate("maria", c, true).ok);
    const d = P.sendCertificate(ben, fab, "resale", "RS-1", "2027-06-30", PDF).id;
    assert.equal(P.decideCertificate("maria", d, false).why, "pt_why_note");
    assert.ok(P.decideCertificate("maria", d, false, "The number does not match the registry (sample)").ok);
    // 21 December to 20 January is 30 days: within warn_days (30), told once.
    clock.day = "2026-12-20";
    assert.equal(P.certificatesOn(fab).ending.length, 0);
    clock.day = "2026-12-21";
    assert.equal(P.certificatesOn(fab).ending.length, 1);
    P.certificatesOn(fab);
    assert.equal(P.notices.filter((n) => n.kind === "certificate_ends").length, 1);
    clock.day = "2027-01-21";
    assert.equal(P.certificatesOn(fab).valid.length, 0);
});
test("INV-10 delivery into the customer's own accounts portal: only the network answers, a failure goes by email", () => {
    const { L, P, fab, con } = setup();
    assert.equal(P.setDelivery("maria", fab, "ap_portal", "").why, "pt_why_address");
    assert.ok(P.setDelivery("maria", fab, "ap_portal", "fabrikam-accounts-portal").ok);
    const d1 = P.deliver("INV-1001").id;
    assert.equal(P.deliveries[0].state, "sent");
    assert.equal(P.deliver("INV-1001").why, "pt_why_twice");
    assert.ok(P.deliveryAnswer(d1, "accepted").ok);
    assert.equal(P.deliveryAnswer(d1, "accepted").why, "pt_why_state", "never backwards or twice");
    assert.ok(P.deliveryAnswer(d1, "confirmed").ok);
    assert.equal(P.deliveryAnswer(d1, "failed").why, "pt_why_state");
    const d2 = P.deliver("INV-1002").id;
    assert.ok(P.deliveryAnswer(d2, "failed", "Purchase order number missing (sample)").ok);
    const fb = P.deliveries.find((x) => x.id === P.deliveries.find((y) => y.id === d2).fallback);
    assert.deepEqual([fb.channel, fb.state, fb.no], ["email", "confirmed", "INV-1002"]);
    assert.equal(P.notices.filter((n) => n.kind === "delivery_failed").length, 1);
    // Contoso has no setting: its own portal page, nothing for a network to answer.
    const d3 = P.deliver("INV-1004").id;
    assert.deepEqual([P.deliveries.find((x) => x.id === d3).channel, P.deliveries.find((x) => x.id === d3).state], ["portal", "confirmed"]);
    assert.equal(P.deliveryAnswer(d3, "accepted").why, "pt_why_state");
    assert.equal(L.inv("INV-1004").customer, con);
});
test("INV-11 card line data: each line worked the way the invoice was, adding up to what was charged", () => {
    const { L, P, con } = setup();
    // 3 × 19.99 at 18%: 59.97 + 10.79 (10.7946, half up) = 70.76; 1 × 250.00 at 0%: 250.00; 2.5 × 12.00 at 18%: 30.00 + 5.40 = 35.40.
    const d = L.draft({ customer: con, lines: [{ text: "Cables (sample)", qty: 3_000, unit: 1_999, tax_bp: 1_800 }, { text: "Setup (sample)", qty: 1_000, unit: 25_000, tax_bp: 0 }, { text: "Hours (sample)", qty: 2_500, unit: 1_200, tax_bp: 1_800 }] }, "maria").id;
    const no = L.issue(d, "maria").id;
    const lines = P.cardDetail(no);
    assert.deepEqual(lines.map((l) => [l.line, l.qty, l.unit_price, l.tax, l.total]), [[1, 3_000, 1_999, 1_079, 7_076], [2, 1_000, 25_000, 0, 25_000], [3, 2_500, 1_200, 540, 3_540]]);
    // 70.76 + 250.00 + 35.40 = 356.16
    assert.equal(lines.reduce((s, l) => s + l.total, 0), 35_616);
    assert.equal(L.inv(no).total, 35_616);
    assert.deepEqual(P.cardDetail("INV-9999"), []);
});
test("INV-12 the business's look on its portal and pay link pages, never on the pay step", () => {
    const { P, fab, nadia } = setup();
    assert.equal(themed("customer_portal"), true);
    assert.equal(themed("pay_link_page"), true);
    assert.equal(themed("payment"), false);
    const pal = palette("#0B6E4F");
    P.look = { name: "Microsoft Store (sample)", colour: "#0B6E4F" };
    const v = P.view(nadia, fab);
    const L = { t: (k, x) => `${k}${x ? JSON.stringify(x) : ""}`, money: (n) => String(n), icon: () => "", prefix: "x:", role: "buyer_admin", look: P.look, mode: "light" };
    // in the dark theme the page carries the dark palette instead
    assert.ok(ptBuyerHtml([P.view(nadia, fab)], fab, { ...L, mode: "dark" }).includes(paletteVars(pal, "dark")));
    const html = ptBuyerHtml([v], fab, L);
    const vars = paletteVars(pal, "light");
    assert.ok(html.includes(vars), "the portal page carries the business's palette");
    const pay = html.indexOf('class="pt-pay');
    assert.ok(pay > 0 && html.indexOf(vars, pay) < 0, "the pay step after it carries none");
    assert.ok(html.indexOf("pt-look") < pay);
    P.makeLink("maria", "INV-1001", 14, KEY);
    const lh = ptLinkHtml(P.linkView(KEY), L);
    assert.ok(lh.includes(vars) && lh.includes("Microsoft Store (sample)"));
    assert.ok(lh.indexOf(vars, lh.indexOf('class="pt-pay')) < 0);
});
test("INV-13 joined with LynkAcc: a surcharge posts once to clearing and other income, after a second person", () => {
    const books = new LiveBooks([{ id: "maria", role: "accountant" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }]);
    const { L, P } = setup(books);
    P.surchargeRule = () => ({ max_bp: 300 });
    assert.ok(P.setSurcharge("maria", "US", 200, 250).ok);
    P.makeLink("maria", "INV-1004", 14, KEY);
    // 500.00 by card at 2%: 10.00 surcharge.
    const r = P.payByLink(KEY, 50_000, "card").id;
    assert.equal(P.surcharges[0].amount, 1_000);
    assert.equal(books.balance("4200"), 0);
    assert.ok(P.confirm(r, true, "maria").ok);
    const waiting = P.surcharges[0].posted;
    assert.ok(waiting, "sent for a second person");
    assert.equal(books.approvePending(waiting, "maria").ok, false, "never the person who sent it");
    assert.ok(books.approvePending(waiting, "owner").ok);
    assert.equal(books.balance("4200"), 1_000);
    // The invoice is settled in LynkAcc too: 500.00 out of receivables.
    assert.equal(books.findItem("1100", L.customer(L.inv("INV-1004").customer).name, "INV-1004")?.open ?? 0, 0);
    // Confirming again changes nothing.
    assert.equal(P.confirm(r, true, "maria").ok, false);
    assert.equal(books.balance("4200"), 1_000);
});
test("INV-14 every look and action is logged, refusals included", () => {
    const { P, fab, vic } = setup();
    P.setDomains("maria", fab, ["fabrikam.example"]);
    P.askToJoin("acct-x", fab, "x@other.example");
    P.signInWithCompany("y@fab", fab);
    P.uploadRemittance(vic, fab, enc("invoice,paid\nINV-1001,1\n"), "R");
    P.setAutopay(vic, fab, "card", 1, "H");
    const refused = P.log.filter((l) => !l.ok).map((l) => l.what);
    assert.deepEqual(refused, ["ask_join", "company_sign_in", "remittance", "autopay"]);
    assert.ok(P.log.some((l) => l.ok && l.what === "domains"));
});
