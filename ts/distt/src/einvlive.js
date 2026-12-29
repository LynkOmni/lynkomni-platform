/** LynkInv's government e-invoices (enterprise step 11; catalog/invoices.v1.json e_invoice.sending; Johnny's INV-01B, TAX-004).
 *  An issued invoice or credit note is handed to the country's network once, as a document whose totals add up, only where the country
 *  pack's office rules are confirmed, say e-invoices are required and name the format, and only once the network is signed there.
 *  Until then it waits as queued, with the reason, and is never shown as compliant. Only the network's answer, written by the cloud,
 *  moves it on; the state only moves forward and a repeated answer changes nothing. services/einvoice.py is the Python reference. */
import { INVOICES } from "./invoices.generated.js";
import { fileHash } from "./glbank.js";
const EI = INVOICES.e_invoice;
export const EI_RULES = EI.sending;
/** The pack is validated only when its office rules are confirmed by the local lawyer and accountant and it names the format. */
export function eiPackFrom(country, pack) {
    const o = pack?.office ?? null, e = (o?.e_invoice ?? {});
    const required = e.required ?? null, format = e.format ?? null;
    return { country, required, format, validated: o?.["confirmed"] === true && required === true && !!format };
}
/** SANDBOX: takes a complete document and gives it a reference; refuses one with no lines, no seller tax number, or totals that do
 *  not add up. It never answers accepted or confirmed by itself: a test or the labelled sample gives the network's answer. */
export class SandboxEInvoiceNet {
    n = 0;
    taken = [];
    submit(doc) {
        if (!doc.lines.length)
            return { state: "failed", reason: "no_lines" };
        if (!doc.seller_tax_number)
            return { state: "failed", reason: "seller_tax_number_missing" };
        if (doc.lines.reduce((s, l) => s + l.total, 0) !== doc.total_minor || doc.net_minor + doc.tax_minor !== doc.total_minor)
            return { state: "failed", reason: "totals_do_not_add_up" };
        this.taken.push(doc);
        return { state: "sent", ref: `sandbox-${++this.n}` };
    }
}
const EI_ORDER = { queued: 0, sent: 1, accepted: 2, confirmed: 3 };
export class LiveEInvoices {
    inv;
    net;
    today;
    pack;
    signed;
    subs = [];
    log = [];
    sellerTax = "";
    buyerTax = new Map();
    n = 0;
    constructor(inv, net, today, pack, /** The network is signed in this country. */ signed = () => false) {
        this.inv = inv;
        this.net = net;
        this.today = today;
        this.pack = pack;
        this.signed = signed;
    }
    role(by) { return this.inv.people.find((p) => p.id === by)?.role ?? ""; }
    can(by) { return EI.sending.send_roles.includes(this.role(by)); }
    note(kind, no, by, note = "") { this.log.push({ day: this.today(), kind, no, by, note }); }
    /** The seller's own tax number, kept by an owner, a manager or an accountant. */
    setSeller(taxNumber, by) { if (!this.can(by))
        return { ok: false, why: "fa_why_role" }; if (!taxNumber.trim())
        return { ok: false, why: "ei_why_tax" }; this.sellerTax = taxNumber.trim(); return { ok: true }; }
    setBuyerTax(customer, taxNumber, by) { if (!this.can(by))
        return { ok: false, why: "fa_why_role" }; if (!this.inv.customer(customer))
        return { ok: false, why: "iv_why_customer" }; this.buyerTax.set(customer, taxNumber.trim()); return { ok: true }; }
    /** Why an e-invoice would wait here, or null when it can go now. */
    waitReason() { return !this.pack().validated ? "pack" : !this.signed() ? "network" : null; }
    /** The document of an issued invoice or credit note, built from its own figures. */
    doc(i) {
        const net = i.lines.map((l) => Math.round((l.qty * l.unit) / 1000)), sum = net.reduce((s, x) => s + x, 0);
        // Each line carries its own tax at its own rate; a rounding difference to the invoice's own tax goes on the last line.
        const lines = i.lines.map((l, k) => { const tax = Math.round((net[k] * l.tax_bp) / 10000); return { text: l.text, qty: l.qty, net: net[k], tax, total: net[k] + tax }; });
        const diff = i.tax - lines.reduce((s, l) => s + l.tax, 0), last = lines[lines.length - 1];
        if (diff && last) {
            last.tax += diff;
            last.total += diff;
        }
        if (!lines.length || sum !== i.net) {
            lines.length = 0;
            lines.push({ text: i.reason || i.ref || i.no, qty: 1000, net: i.net, tax: i.tax, total: i.total });
        }
        return { no: i.no, kind: i.kind, of: i.of, day: i.issued, currency: i.currency, format: this.pack().format ?? "", seller_tax_number: this.sellerTax, buyer: this.inv.customer(i.customer)?.name ?? "", buyer_tax_number: this.buyerTax.get(i.customer) ?? "",
            lines, net_minor: i.net, tax_minor: i.tax, total_minor: i.total };
    }
    /** The latest submission of a document. */
    latest(no) { const a = this.subs.filter((s) => s.no === no); return a[a.length - 1] ?? null; }
    hand(s, i) {
        const d = this.doc(i);
        s.hash = fileHash(new TextEncoder().encode(JSON.stringify(d)));
        const a = this.net.submit(d);
        if (a.state === "sent" && a.ref) {
            s.state = "sent";
            s.ref = a.ref;
            s.wait = null;
            this.note("sent", s.no, s.by, a.ref);
        }
        else {
            s.state = "failed";
            s.wait = null;
            s.reason = a.reason ?? "refused";
            s.answered = this.today();
            this.note("failed", s.no, s.by, s.reason);
        }
    }
    /** Sends an issued invoice or credit note, once. Where the pack is not validated or the network not signed, it waits as queued. */
    send(no, by) {
        const i = this.inv.inv(no), last = i?.no ? this.latest(i.no) : null;
        if (!this.can(by)) {
            this.note("refused", no, by, "role");
            return { ok: false, why: "fa_why_role" };
        }
        if (!i || !i.no || !i.issued || !EI.sending.kinds.includes(i.kind)) {
            this.note("refused", no, by, "not_issued");
            return { ok: false, why: "ei_why_issued" };
        }
        if (this.pack().required === false) {
            this.note("refused", i.no, by, "not_required");
            return { ok: false, why: "ei_why_not_needed" };
        }
        if (last && !EI.sending.resend_after.includes(last.state)) {
            this.note("refused", i.no, by, "twice");
            return { ok: false, why: "ei_why_twice" };
        }
        const s = { id: `EI-${++this.n}`, no: i.no, attempt: (last?.attempt ?? 0) + 1, state: "queued", wait: this.waitReason(), ref: null, reason: "", hash: "", by, day: this.today(), answered: null };
        this.subs.push(s);
        if (s.wait)
            this.note("queued", i.no, by, s.wait);
        else
            this.hand(s, i);
        return { ok: true, id: s.id };
    }
    /** Hands over everything that waited, oldest first, once the pack is validated and the network signed. */
    release(by) {
        if (this.waitReason())
            return 0;
        let n = 0;
        for (const s of this.subs)
            if (s.state === "queued") {
                const i = this.inv.inv(s.no);
                if (!i)
                    continue;
                this.note("released", s.no, by);
                this.hand(s, i);
                n++;
            }
        return n;
    }
    /** The network's answer, written by the cloud alone. The state only moves forward; a repeat changes nothing. */
    answer(ref, a) {
        const s = this.subs.find((x) => x.ref === ref);
        if (!s || !EI.states.includes(a.state) || a.state === "queued" || a.state === "sent")
            return { ok: false, why: "fa_why_state" };
        if (s.state === "confirmed" || s.state === "failed" || (a.state !== "failed" && EI_ORDER[a.state] <= EI_ORDER[s.state])) {
            this.note("repeat", s.no, "network", a.state);
            return { ok: true, id: s.id, changed: false };
        }
        s.state = a.state;
        s.answered = this.today();
        if (a.state === "failed")
            s.reason = a.reason ?? "refused";
        this.note(a.state, s.no, "network", a.reason ?? "");
        return { ok: true, id: s.id, changed: true };
    }
    /** What a screen may say: the state, and compliant only where the pack is validated and the network itself has accepted it. */
    shown(no) {
        const s = this.latest(no);
        return { state: s?.state ?? "none", compliant: !!s && this.pack().validated && EI.sending.compliant_states.includes(s.state), wait: s?.state === "queued" ? s.wait ?? this.waitReason() : null, reason: s?.reason ?? "", attempt: s?.attempt ?? 0 };
    }
    /** Issued documents with no e-invoice yet, oldest first. */
    unsent() { return this.inv.invoices.filter((i) => i.no && i.issued && EI.sending.kinds.includes(i.kind) && !this.latest(i.no)); }
}
