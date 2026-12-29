/** LynkPOS sale rules (TypeScript port of the reference in dv/box.py). No browser or Node APIs, so the same file runs in the
 *  terminal emulator, the real web app and the tests.
 *  Money is an integer number of minor units plus a currency code. Quantities are integer thousandths (1000 = one piece).
 *  Tax: the fiscal workflow is not confirmed in any country yet, so sales use tax_mode "none" and receipts are provisional. */
import { paperLines } from "./names.js";
export const USER_STATES = ["queued", "sent", "accepted", "confirmed", "failed"];
export class PosError extends Error {
    reason;
    constructor(reason) {
        super(reason);
        this.reason = reason;
    }
}
const isMoney = (n) => Number.isSafeInteger(n) && n >= 0;
/** Same rule as the reference: round half up to a whole minor unit, then take off the discount. BigInt so large values stay exact. */
export function lineTotal(qtyMilli, unitPrice, discount) {
    if (!Number.isSafeInteger(qtyMilli) || qtyMilli < 1 || !isMoney(unitPrice) || !isMoney(discount))
        throw new PosError("invalid_amount");
    const t = Number((BigInt(qtyMilli) * BigInt(unitPrice) + 500n) / 1000n) - discount;
    if (t < 0)
        throw new PosError("invalid_amount");
    return t;
}
export class Cart {
    items = [];
    add(product, qtyMilli = 1000) {
        const hit = this.items.find((l) => l.product.id === product.id);
        if (hit)
            hit.qtyMilli += qtyMilli;
        else
            this.items.push({ product, qtyMilli, discount: 0 });
    }
    setQty(productId, qtyMilli) {
        if (qtyMilli <= 0) {
            this.remove(productId);
            return;
        }
        const hit = this.items.find((l) => l.product.id === productId);
        if (hit)
            hit.qtyMilli = qtyMilli;
    }
    remove(productId) { this.items = this.items.filter((l) => l.product.id !== productId); }
    clear() { this.items = []; }
    lines() { return this.items; }
    count() { return this.items.reduce((n, l) => n + Math.ceil(l.qtyMilli / 1000), 0); }
    total() { return this.items.reduce((s, l) => s + lineTotal(l.qtyMilli, l.product.price, l.discount), 0); }
}
/** The SaleRecorded payload, exactly as the contract wants it. */
export function salePayload(cart, saleId, receiptNo, currency) {
    if (cart.lines().length === 0)
        throw new PosError("empty_cart");
    if (!/^[A-Z0-9]{2,8}-[0-9]{1,10}$/.test(receiptNo))
        throw new PosError("bad_receipt_number");
    const lines = cart.lines().map((l, i) => ({ line_no: i + 1, product_id: l.product.id, product_name: l.product.name, quantity_milli: l.qtyMilli,
        unit_price: l.product.price, discount: l.discount, line_total: lineTotal(l.qtyMilli, l.product.price, l.discount) }));
    const sub = lines.reduce((s, l) => s + l.line_total, 0);
    return { sale_id: saleId, receipt_number_local: receiptNo, lines, subtotal: sub, discount_total: lines.reduce((s, l) => s + l.discount, 0),
        tax_total: 0, tax_mode: "none", total: sub, currency };
}
/** A device never marks non-cash money as settled: only the provider can confirm it. */
export function deviceStatus(method) {
    return method === "cash" ? "cash_received" : method === "credit" ? "credit_open" : "pending_confirmation";
}
export function paymentPayload(paymentId, saleId, method, amount, providerReference) {
    if (!isMoney(amount) || amount === 0)
        throw new PosError("invalid_amount");
    const p = { payment_id: paymentId, sale_id: saleId, method, amount, status: deviceStatus(method) };
    if (providerReference)
        p.provider_reference = providerReference;
    return p;
}
/** Cash change. Refuses less than the total instead of showing a negative number. */
export function change(total, tendered) {
    if (!isMoney(total) || !isMoney(tendered))
        throw new PosError("invalid_amount");
    if (tendered < total)
        throw new PosError("not_enough_cash");
    return tendered - total;
}
/** Quick cash buttons: the exact amount, then the next round notes above it. */
export function quickCash(total, notes) {
    const out = [total];
    for (const n of notes) {
        const up = Math.ceil(total / n) * n;
        if (up > total && !out.includes(up))
            out.push(up);
    }
    return out.slice(0, 4);
}
/** What the person sees for a payment. Words come from the five-state vocabulary; cash is not a provider state. */
export function paymentState(status, online) {
    if (status === "cash_received")
        return "cash";
    if (status === "credit_open")
        return "credit";
    if (status === "confirmed")
        return "confirmed";
    if (status === "failed")
        return "failed";
    return online ? "sent" : "queued";
}
/** Integer minor units to a display string. Locale changes presentation only. */
export function formatMoney(minor, currency, locale) {
    const nf = new Intl.NumberFormat(locale, { style: "currency", currency });
    const d = nf.resolvedOptions().maximumFractionDigits ?? 0;
    const s = String(Math.abs(minor)).padStart(d + 1, "0"), sign = minor < 0 ? "-" : ""; // the sign apart, so -5 cents is "-0.05"
    const out = d === 0 ? nf.format(BigInt(minor)) : nf.format(`${sign}${s.slice(0, -d)}.${s.slice(-d)}`); // a decimal string keeps it exact
    // Arabic negatives come as RLM, LRM, "-125,000.00 US$": the last "$" belongs to no run, so a right-to-left line pulls it to
    // the far side ("$-125,000.00 US"). A closing left-to-right mark keeps the sign with its letters; nothing else changes.
    return out.startsWith("\u200f\u200e") ? `${out}\u200e` : out;
}
export const qtyText = (qtyMilli) => (qtyMilli % 1000 === 0 ? String(qtyMilli / 1000) : (qtyMilli / 1000).toFixed(3));
/** Text for the built-in thermal printer (58 mm paper is 32 characters wide). */
export function receiptLines(o) {
    const w = o.width ?? 32, rule = "-".repeat(w);
    const two = (a, b) => { const room = w - b.length - 1; return (a.length > room ? a.slice(0, Math.max(room - 1, 1)) + "." : a).padEnd(room) + " " + b; };
    const centre = (t) => " ".repeat(Math.max(Math.floor((w - t.length) / 2), 0)) + t;
    const out = [centre(o.shop), centre(o.words["provisional"] ?? "Provisional receipt"), rule, two(o.words["receipt"] ?? "Receipt", o.sale.receipt_number_local), o.when, rule];
    for (const l of o.sale.lines) {
        out.push(l.product_name.slice(0, w));
        out.push(two(`  ${qtyText(l.quantity_milli)} x ${o.money(l.unit_price)}`, o.money(l.line_total)));
    }
    out.push(rule, two(o.words["total"] ?? "Total", o.money(o.sale.total)));
    for (const p of o.payments) {
        const label = o.words[`method_${p.method}`] ?? p.method;
        out.push(two(label, o.money(p.amount)));
        if (p.status !== "cash_received")
            out.push(`  ${o.words[`state_${p.status}`] ?? p.status}`.slice(0, w));
    }
    if (o.tendered !== undefined) {
        out.push(two(o.words["tendered"] ?? "Cash given", o.money(o.tendered)), two(o.words["change"] ?? "Change", o.money(change(o.sale.total, o.tendered))));
    }
    out.push(rule, centre(o.words["thanks"] ?? "Thank you"), centre(o.words["not_tax"] ?? "Not a tax receipt"));
    // A Lynk name on the paper is explained in one line at the end (catalog/names.v1.json outside: customers)
    const named = paperLines(out, (k) => o.words[k] ?? k, w);
    const done = named.length ? [...out, rule, ...named] : out;
    // ADS UPDATE 79: one labelled ad line at the very end of a receipt the shop chose to host, never on a fiscal document (core/locale.py)
    if (!o.ad)
        return done;
    const wrapped = [];
    let line = "";
    for (const word of `${o.ad.label}: ${o.ad.text}`.split(/\s+/)) {
        if (line && (line + " " + word).length > w) {
            wrapped.push(line);
            line = word;
        }
        else
            line = line ? `${line} ${word}` : word;
    }
    if (line)
        wrapped.push(line);
    return [...done, rule, ...wrapped.map((x) => centre(x.slice(0, w)))];
}
/** A UUIDv7 (the contract's id format) from a clock and a random source, so it works in any runtime. */
export function uuid7(nowMs, randomBytes) {
    const r = randomBytes(10);
    const hex = (b) => b.toString(16).padStart(2, "0");
    const ms = BigInt(nowMs) & ((1n << 48n) - 1n);
    const t = ms.toString(16).padStart(12, "0");
    const a = ((r[0] ?? 0) & 0x0f).toString(16) + hex(r[1] ?? 0);
    const b = hex(((r[2] ?? 0) & 0x3f) | 0x80) + hex(r[3] ?? 0);
    const c = Array.from(r.slice(4, 10), hex).join("");
    return `${t.slice(0, 8)}-${t.slice(8, 12)}-7${a}-${b}-${c}`;
}
