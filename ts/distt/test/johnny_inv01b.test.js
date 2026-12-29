/** Johnny's task INV-01B (catalog/requirements.v1.json): "E-invoices in the sandbox". The invoices of INV-01's invented sample customer
 *  Contoso SA sent to a government e-invoice network in the sandbox: a country pack that is validated and one that is not, the
 *  network's accepted, confirmed and failed answers, and a corrected invoice sent again. Passes when only the network writes accepted,
 *  confirmed or failed, nothing is shown as compliant before the pack is validated, and a repeated answer changes nothing.
 *  Proves TAX-004. The two country packs here are invented samples ("XA", "XB"): no real country's rule is claimed.
 *
 *  TST-001: every expected figure is a constant worked out by hand (the working is beside it). Money is whole minor units. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInvoices } from "../src/invlive.js";
import { LiveEInvoices, SandboxEInvoiceNet, eiPackFrom } from "../src/einvlive.js";
const PEOPLE = [{ id: "johnny", role: "accountant" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "lee", role: "staff" }];
const office = (o) => ({ office: o });
function setUp(country, pack, signed) {
    const clock = { day: "2027-01-04" }, L = new LiveInvoices(PEOPLE, () => clock.day);
    L.base = "EUR";
    const net = new SandboxEInvoiceNet(), E = new LiveEInvoices(L, net, () => clock.day, () => eiPackFrom(country, pack.p), () => signed.on);
    const contoso = L.addCustomer({ name: "Contoso SA (sample)", currency: "EUR", terms: "net_30" }).id;
    const issue = (lines) => { const d = L.draft({ customer: contoso, lines: lines.map(([text, qty, unit]) => ({ text, qty, unit, tax_bp: 2000 })) }, "johnny"); assert.ok(d.ok, d.why); const r = L.issue(d.id, "johnny"); assert.ok(r.ok, r.why); return r.id; };
    return { clock, L, net, E, contoso, issue };
}
test("INV-01B: only the network writes accepted, confirmed or failed, and a repeated answer changes nothing", () => {
    // Country XA (sample): the office rules are confirmed, e-invoices are required and the format is named. The network is not signed yet.
    const pack = { p: office({ confirmed: true, e_invoice: { required: true, format: "SAMPLE-UBL" } }) }, signed = { on: false };
    const { L, net, E, contoso, issue } = setUp("XA", pack, signed);
    assert.equal(E.pack().validated, true);
    // 1. INV-1001: 3 licences at 1,000.00 and 1 support pack at 499.99, both at 20%.
    //    Line 1: 3 x 1,000.00 = 3,000.00, tax 600.00, total 3,600.00.
    //    Line 2: 499.99 x 20% = 99.998, rounded to 100.00, total 599.99.
    //    Invoice: net 3,499.99, tax 700.00, total 4,199.99.
    const draft = L.draft({ customer: contoso, lines: [{ text: "Licence", qty: 3000, unit: 100_000, tax_bp: 2000 }, { text: "Support pack", qty: 1000, unit: 49_999, tax_bp: 2000 }] }, "johnny").id;
    assert.equal(E.send(draft, "johnny").why, "ei_why_issued", "a draft is never sent");
    const no1 = L.issue(draft, "johnny").id;
    assert.equal(no1, "INV-1001");
    const i1 = L.inv(no1);
    assert.deepEqual([i1.net, i1.tax, i1.total], [349_999, 70_000, 419_999]);
    assert.equal(E.send(no1, "lee").why, "fa_why_role", "staff do not send e-invoices");
    // 2. The network is not signed: the invoice is issued all the same and its e-invoice waits, said plainly.
    assert.ok(E.send(no1, "johnny").ok);
    assert.deepEqual(E.shown(no1), { state: "queued", compliant: false, wait: "network", reason: "", attempt: 1 });
    assert.equal(net.taken.length, 0);
    assert.equal(E.release("johnny"), 0);
    // 3. The network is signed. The seller's tax number was never typed, so the network refuses the document. Failed is final.
    signed.on = true;
    assert.equal(E.release("johnny"), 1);
    assert.deepEqual(E.shown(no1), { state: "failed", compliant: false, wait: null, reason: "seller_tax_number_missing", attempt: 1 });
    //    The fault was on our side, not in the invoice: the seller's number is added and the same invoice goes again as a new submission.
    assert.equal(E.setSeller("XA-SAMPLE-0001", "lee").why, "fa_why_role");
    assert.ok(E.setSeller("XA-SAMPLE-0001", "johnny").ok);
    assert.ok(E.send(no1, "johnny").ok);
    assert.deepEqual(E.shown(no1), { state: "sent", compliant: false, wait: null, reason: "", attempt: 2 });
    assert.equal(E.send(no1, "johnny").why, "ei_why_twice", "one live e-invoice per document");
    //    The document's figures are the invoice's own.
    const d1 = net.taken[0];
    assert.deepEqual(d1.lines.map((l) => [l.net, l.tax, l.total]), [[300_000, 60_000, 360_000], [49_999, 10_000, 59_999]]);
    assert.deepEqual([d1.net_minor, d1.tax_minor, d1.total_minor, d1.currency, d1.format, d1.no], [349_999, 70_000, 419_999, "EUR", "SAMPLE-UBL", "INV-1001"]);
    assert.notEqual(E.subs[0].hash, E.subs[1].hash, "the second submission is a different document: it carries the seller's number");
    // 4. The answers. Sent is not compliant; only the network's accepted makes it so. The state only moves forward.
    const ref1 = E.latest(no1).ref;
    assert.equal(E.answer("someone-else", { state: "accepted" }).ok, false);
    assert.equal(E.answer(ref1, { state: "sent" }).ok, false, "sent is written by the device, never by an answer");
    assert.deepEqual(E.answer(ref1, { state: "accepted" }), { ok: true, id: "EI-2", changed: true });
    assert.deepEqual(E.shown(no1), { state: "accepted", compliant: true, wait: null, reason: "", attempt: 2 });
    assert.equal(E.answer(ref1, { state: "accepted" }).changed, false, "a repeated answer changes nothing");
    assert.equal(E.answer(ref1, { state: "confirmed" }).changed, true);
    assert.equal(E.answer(ref1, { state: "accepted" }).changed, false, "never backwards");
    assert.equal(E.answer(ref1, { state: "failed", reason: "late" }).changed, false, "a confirmed e-invoice is not failed afterwards");
    assert.equal(E.answer(ref1, { state: "confirmed" }).changed, false);
    assert.deepEqual(E.shown(no1), { state: "confirmed", compliant: true, wait: null, reason: "", attempt: 2 });
    // 5. INV-1002: 2 training days at 250.00, 20%: net 500.00, tax 100.00, total 600.00. The network fails it: the buyer's tax number.
    const no2 = issue([["Training day", 2000, 25_000]]);
    assert.equal(no2, "INV-1002");
    assert.ok(E.send(no2, "ana").ok);
    const ref2 = E.latest(no2).ref;
    assert.equal(E.answer(ref2, { state: "failed", reason: "buyer_tax_number_invalid" }).changed, true);
    assert.equal(E.answer(ref2, { state: "accepted" }).changed, false, "failed is final");
    assert.deepEqual(E.shown(no2), { state: "failed", compliant: false, wait: null, reason: "buyer_tax_number_invalid", attempt: 1 });
    //    The fault is in the invoice. An issued invoice never changes: a credit note for the whole 600.00 corrects it and a new
    //    invoice is issued. Each is its own e-invoice. Credit note: net -500.00, tax -100.00, total -600.00.
    const cn = L.creditNote(no2, 60_000, "Buyer tax number corrected", "johnny").id;
    assert.equal(cn, "CN-1001");
    assert.ok(E.setBuyerTax(contoso, "XA-BUYER-0042", "johnny").ok);
    const no3 = issue([["Training day", 2000, 25_000]]);
    assert.equal(no3, "INV-1003");
    assert.ok(E.send(cn, "johnny").ok);
    assert.ok(E.send(no3, "johnny").ok);
    const dc = net.taken.find((d) => d.no === cn), d3 = net.taken.find((d) => d.no === no3);
    assert.deepEqual([dc.kind, dc.of, dc.net_minor, dc.tax_minor, dc.total_minor], ["credit_note", "INV-1002", -50_000, -10_000, -60_000]);
    assert.deepEqual([d3.net_minor, d3.tax_minor, d3.total_minor, d3.buyer_tax_number], [50_000, 10_000, 60_000, "XA-BUYER-0042"]);
    for (const n of [cn, no3]) {
        const ref = E.latest(n).ref;
        assert.ok(E.answer(ref, { state: "accepted" }).changed);
        assert.ok(E.answer(ref, { state: "confirmed" }).changed);
        assert.equal(E.shown(n).compliant, true);
    }
    assert.equal(E.shown(no2).compliant, false, "the failed e-invoice stays failed");
    // 6. The record. Five submissions: INV-1001 twice, INV-1002, CN-1001, INV-1003. The network took four documents (it refused the
    //    first one before taking it). Three sends were refused here: the draft, staff, and the second send of a live e-invoice.
    //    Four answers changed nothing: accepted again, accepted after confirmed, failed after confirmed... that is five with confirmed
    //    again and accepted after failed: 1 + 1 + 1 + 1 + 1 = 5.
    assert.equal(E.subs.length, 5);
    assert.equal(net.taken.length, 4);
    assert.equal(E.log.filter((l) => l.kind === "refused").length, 3);
    assert.equal(E.log.filter((l) => l.kind === "repeat").length, 5);
    assert.ok(E.log.filter((l) => ["accepted", "confirmed"].includes(l.kind)).every((l) => l.by === "network"), "only the network writes accepted and confirmed");
    assert.deepEqual(E.unsent().map((i) => i.no), []);
});
test("INV-01B: nothing is sent or shown as compliant before the country pack is validated", () => {
    // Country XB (sample): the pack says e-invoices are required and names a format, but the lawyer and accountant have not confirmed it.
    const pack = { p: office({ confirmed: false, e_invoice: { required: true, format: "SAMPLE-XML" } }) }, signed = { on: true };
    const { net, E, issue } = setUp("XB", pack, signed);
    assert.equal(E.pack().validated, false);
    assert.ok(E.setSeller("XB-SAMPLE-0001", "omar").ok);
    // The invoice is never blocked: 1 audit at 1,200.00, 20%: total 1,440.00.
    const no = issue([["Audit", 1000, 120_000]]);
    assert.ok(E.send(no, "johnny").ok);
    assert.deepEqual(E.shown(no), { state: "queued", compliant: false, wait: "pack", reason: "", attempt: 1 });
    assert.equal(net.taken.length, 0, "nothing reaches the network, signed or not");
    assert.equal(E.release("johnny"), 0);
    assert.equal(E.send(no, "johnny").why, "ei_why_twice", "it already waits");
    // A pack where nothing is known yet waits the same way.
    pack.p = office({ confirmed: false, e_invoice: { required: null, format: null } });
    assert.equal(E.shown(no).wait, "pack");
    assert.equal(E.release("johnny"), 0);
    // Confirmed, but no format named: still not validated.
    pack.p = office({ confirmed: true, e_invoice: { required: true, format: null } });
    assert.equal(E.pack().validated, false);
    assert.equal(E.release("johnny"), 0);
    // The review is done: the waiting e-invoice goes by itself on release, once.
    pack.p = office({ confirmed: true, e_invoice: { required: true, format: "SAMPLE-XML" } });
    assert.equal(E.release("johnny"), 1);
    assert.equal(E.release("johnny"), 0);
    assert.equal(net.taken.length, 1);
    assert.deepEqual([net.taken[0].total_minor, net.taken[0].format], [144_000, "SAMPLE-XML"]);
    assert.equal(E.shown(no).compliant, false, "sent is not yet compliant");
    assert.ok(E.answer(E.latest(no).ref, { state: "accepted" }).changed);
    assert.equal(E.shown(no).compliant, true);
    // A country whose confirmed pack says e-invoices are not required: nothing is sent and nothing waits.
    const none = setUp("XC", { p: office({ confirmed: true, e_invoice: { required: false, format: null } }) }, { on: true });
    const n2 = none.issue([["Audit", 1000, 120_000]]);
    assert.equal(none.E.send(n2, "johnny").why, "ei_why_not_needed");
    assert.equal(none.E.subs.length, 0);
    assert.equal(none.E.shown(n2).state, "none");
});
