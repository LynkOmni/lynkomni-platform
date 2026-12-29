/** LynkAssist reads an agreement (section 9B; rules in catalog/property.v1.json reading). The reading partner (provider ledger
 *  document_reading) gives back the text and each term with the words it came from. A term counts only when those words are in the
 *  document and hold that very name, day or number, and the reader was sure enough; the rest stays empty for a person to type. Nothing is
 *  written before a person keeps the draft, and then it is an agreement they prepared: somebody else approves it and tenants sign. */
import { agSigns } from "./agentlive.js";
import { PROPERTY } from "./property.generated.js";
import { letDayOk } from "./propertylive.js";
const LQ = PROPERTY.reading;
/** SANDBOX: gives back only what the labelled sample or a test put in for that exact file. */
export class LqSandboxReader {
    a = new Map();
    put(b, r) { this.a.set(b.join(), structuredClone(r)); }
    readAgreement(b) { const r = this.a.get(b.join()); return r ? structuredClone(r) : null; }
}
const lqNo = (why) => ({ ok: false, why }), lqFlat = (s) => s.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
/** Whole numbers written in a quote, whatever marks part them, in thousandths so that 1,000.00 and 1 000 are the same amount. A day may be written 01.03.2026, so only there each part counts alone. */
function lqNumbers(q, day) {
    const out = [];
    for (const m of q.normalize("NFKD").matchAll(/\d+(?:[ \u00a0\u202f'.,]\d+)*/g)) {
        const parts = m[0].split(/[^\d]/), last = parts.at(-1), whole = parts.length > 1 && last.length < 3;
        const n = Number((whole ? parts.slice(0, -1) : parts).join(""));
        out.push(n * 1000 + (whole ? Number(last.padEnd(3, "0")) : 0));
        if (day && parts.length > 1)
            for (const p of parts)
                out.push(Number(p) * 1000);
    }
    return out;
}
/** Whether the words really say the value. digits: how many of the currency's minor digits an amount has. */
export function lqSays(field, value, quote, digits) {
    const n = lqNumbers(quote, field === "from" || field === "to"), has = (x) => n.includes(x);
    if (field === "tenants")
        return Array.isArray(value) && value.length > 0 && value.every((t) => typeof t === "string" && t.trim().length > 1 && lqFlat(quote).includes(lqFlat(t)));
    if (field === "from" || field === "to")
        return typeof value === "string" && letDayOk(value) && has(Number(value.slice(0, 4)) * 1000) && has(Number(value.slice(8, 10)) * 1000);
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
        return false;
    return has(field === "notice_days" ? value * 1000 : field === "rise_bp" ? value * 10 : (value * 1000) / 10 ** digits);
}
export class LiveLeaseReading {
    h;
    reader;
    on;
    digits;
    drafts = [];
    n = 0;
    /** on: the reader is signed in this country; digits: the minor digits of a currency. */
    constructor(h, reader, on = () => false, digits = () => 2) {
        this.h = h;
        this.reader = reader;
        this.on = on;
        this.digits = digits;
    }
    draft(id) { return this.drafts.find((d) => d.id === id); }
    read(by, place, bytes) {
        const p = this.h.place(place);
        if (!this.h.can(by, LQ.set))
            return lqNo("not_allowed");
        if (!p)
            return lqNo("place");
        if (!this.on())
            return lqNo("soon");
        const r = this.reader.readAgreement(bytes);
        if (!r || !r.text.trim())
            return lqNo("not_read");
        if (r.currency !== p.currency)
            return lqNo("currency");
        const text = lqFlat(r.text), d = { id: `r${++this.n}`, terms: {}, quotes: {}, open: {}, signs: agSigns(r.text), by, state: "open", lease: "" };
        for (const k of LQ.fields) {
            const f = r.fields[k], why = !f ? "not_said" : f.quote.trim() === "" || !text.includes(lqFlat(f.quote)) ? "not_in_text" : !lqSays(k, f.value, f.quote, this.digits(p.currency)) ? "words_differ" : f.sure < LQ.sure_bp ? "unsure" : "";
            if (f && (why === "" || why === "unsure"))
                d.quotes[k] = f.quote.trim();
            if (why)
                d.open[k] = why;
            else
                d.terms[k] = structuredClone(f.value);
        }
        this.drafts.push(d);
        return { ok: true, id: d.id };
    }
    drop(id, by) { const d = this.draft(id); if (!this.h.can(by, LQ.set))
        return lqNo("not_allowed"); if (!d || d.state !== "open")
        return lqNo("nothing_waiting"); d.state = "dropped"; return { ok: true }; }
    /** A person checked every term, typed what was open and keeps it as an agreement they prepared. */
    keep(id, by, unit, typed) {
        const d = this.draft(id);
        if (!this.h.can(by, LQ.set))
            return lqNo("not_allowed");
        if (!d || d.state !== "open")
            return lqNo("nothing_waiting");
        const v = { ...d.terms, ...typed };
        if (LQ.needed.some((k) => v[k] === undefined))
            return lqNo("missing");
        const t = { unit, tenants: v.tenants, kind: "home", from: v.from, to: v.to ?? null, rent: v.rent, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: v.deposit ?? 0, notice_days: v.notice_days ?? 30, rise: v.rise_bp ? { kinds: ["percent"], told_days: 60, months_between: 12, cap_bp: v.rise_bp } : null, late: null, words: "" };
        const r = this.h.write(by, t);
        if (r.ok) {
            d.state = "kept";
            d.lease = r.id;
        }
        return r;
    }
}
