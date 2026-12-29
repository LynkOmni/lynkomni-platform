/** LynkAcc's supplier master (enterprise step 4a; catalog/requirements.v1.json AP-001 and MDM-002; rules in catalog/p2p.v1.json
 *  suppliers). A supplier is added with its legal name, tax number, country, currency, terms and bank details, checked, and approved
 *  by someone other than the person who added it before anything is ordered from it or paid to it. A change to a sensitive field
 *  (legal name, tax number, bank details, terms) waits for a second person; the old details stay in force until then and nothing is
 *  paid while a bank change waits. Risk flags say what to look at. LynkStock and LynkAcc ask mayOrder and mayPay; they never read
 *  this engine's records any other way. */
import { P2P } from "./p2p.generated.js";
/** An IBAN's form and check digits (ISO 13616: move the first four to the end, letters as 10 to 35, the whole mod 97 is 1). */
export function ibanOk(raw) {
    const s = raw.replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(s))
        return false;
    const moved = s.slice(4) + s.slice(0, 4);
    let rem = 0;
    for (const ch of moved) {
        const v = ch >= "A" ? String(ch.charCodeAt(0) - 55) : ch;
        for (const d of v)
            rem = (rem * 10 + Number(d)) % 97;
    }
    return rem === 1;
}
/** The account a bank detail points to, compared across suppliers (spaces and case left out). */
export const bankKey = (b) => (b ? (b.iban ?? `${b.bankCode ?? ""}/${b.account ?? ""}`).replace(/\s+/g, "").toUpperCase() : "");
const supDayOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const supDays = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
export function bankProblem(b) {
    if (!b)
        return null;
    if (!b.holder.trim())
        return "sp_why_holder";
    if (b.iban !== undefined)
        return ibanOk(b.iban) ? null : "sp_why_iban";
    return /^[A-Za-z0-9]{4,34}$/.test((b.account ?? "").replace(/\s+/g, "")) && /^[A-Za-z0-9]{2,15}$/.test((b.bankCode ?? "").replace(/\s+/g, "")) ? null : "sp_why_account";
}
export const taxIdProblem = (t) => (/^[A-Za-z0-9]{4,30}$/.test(t.replace(/[\s.-]/g, "")) ? null : "sp_why_tax_id");
export class LiveSuppliers {
    people;
    books;
    today;
    suppliers = [];
    changes = [];
    constructor(people, books, today) {
        this.people = people;
        this.books = books;
        this.today = today;
    }
    /** The same company's books opened again (after another company was open). */
    use(b) { this.books = b; }
    role = (who) => this.people.find((p) => p.id === who)?.role ?? "";
    manages = (who) => ["owner", "manager"].includes(this.role(who));
    find = (key) => this.suppliers.find((s) => s.id === key || s.name.toLowerCase() === key.trim().toLowerCase());
    /** Adds a supplier, checked; it waits for someone else's approval. */
    add(o, by) {
        const name = o.name.trim();
        if (!name || !o.legal_name.trim())
            return { ok: false, why: "sp_why_name" };
        if (this.find(name))
            return { ok: false, why: "sp_why_twice" };
        const bad = taxIdProblem(o.tax_id) ?? bankProblem(o.bank) ?? (/^[A-Z]{2}$/.test(o.country) ? null : "sp_why_country") ?? (/^[A-Z]{3}$/.test(o.currency) ? null : "sp_why_currency")
            ?? (Number.isInteger(o.terms) && o.terms >= 0 && o.terms <= 365 ? null : "sp_why_terms");
        if (bad)
            return { ok: false, why: bad };
        const id = `SUP-${1000 + this.suppliers.length + 1}`;
        this.suppliers.push({ id, name, legal_name: o.legal_name.trim(), tax_id: o.tax_id.trim(), country: o.country, currency: o.currency, terms: o.terms, bank: o.bank ? { ...o.bank, holder: o.bank.holder.trim() } : null,
            state: "pending", addedBy: by, approvedBy: null, added: this.today(), bankChanged: null, blockWhy: "" });
        return { ok: true, id };
    }
    /** Approves a new supplier: an owner or manager who did not add it. Only then may it be ordered from and paid. */
    approve(id, who) {
        const s = this.find(id);
        if (!s || s.state !== "pending")
            return { ok: false, why: "acl_why_state" };
        if (who === s.addedBy)
            return { ok: false, why: "so_why_own" };
        if (!this.manages(who))
            return { ok: false, why: "so_why_role" };
        s.state = "approved";
        s.approvedBy = who;
        this.books?.addSupplier(s.name, s.terms);
        return { ok: true, id: s.id };
    }
    block(id, on, reason, who) {
        const s = this.find(id);
        if (!s || (on ? s.state === "blocked" : s.state !== "blocked"))
            return { ok: false, why: "acl_why_state" };
        if (!this.manages(who))
            return { ok: false, why: "so_why_role" };
        if (on && !reason.trim())
            return { ok: false, why: "so_why_reason" };
        s.state = on ? "blocked" : (s.approvedBy ? "approved" : "pending");
        s.blockWhy = on ? reason.trim() : "";
        return { ok: true, id: s.id };
    }
    shown(f, v) {
        if (f === "bank") {
            const b = v;
            const k = bankKey(b);
            return k ? `${b.holder} · …${k.slice(-4)}` : "";
        } // never the whole account on screen
        return String(v ?? "");
    }
    /** Asks to change a field. A sensitive field of an approved supplier waits for a second person; anything else changes at once. */
    change(id, field, value, by) {
        const s = this.find(id);
        if (!s || s.state === "blocked")
            return { ok: false, why: "acl_why_state" };
        const bad = field === "bank" ? bankProblem(value) : field === "tax_id" ? taxIdProblem(String(value)) : field === "terms" ? (Number.isInteger(value) && value >= 0 && value <= 365 ? null : "sp_why_terms")
            : field === "legal_name" ? (String(value).trim() ? null : "sp_why_name") : field === "country" ? (/^[A-Z]{2}$/.test(String(value)) ? null : "sp_why_country") : /^[A-Z]{3}$/.test(String(value)) ? null : "sp_why_currency";
        if (bad)
            return { ok: false, why: bad };
        if (this.changes.some((c) => c.supplier === s.id && c.field === field && c.state === "waiting"))
            return { ok: false, why: "sp_why_waiting" };
        const sensitive = P2P.suppliers.sensitive.includes(field);
        if (!sensitive || s.state === "pending") {
            this.apply(s, field, value);
            return { ok: true, id: s.id };
        }
        const c = { id: `CH-${this.changes.length + 1}`, supplier: s.id, field, from: this.shown(field, s[field]), to: this.shown(field, value), value, by, at: this.today(), state: "waiting", decidedBy: null, reason: "" };
        this.changes.push(c);
        return { ok: true, id: c.id };
    }
    apply(s, field, value) {
        if (field === "bank") {
            s.bank = value;
            if (s.approvedBy)
                s.bankChanged = this.today();
        }
        else if (field === "terms") {
            s.terms = value;
            if (s.state === "approved")
                this.books?.addSupplier(s.name, s.terms);
        }
        else
            s[field] = typeof value === "string" ? value.trim() : value;
    }
    /** The second person's answer on a waiting change: an owner or manager, never the one who asked. */
    decide(changeId, yes, who, reason = "") {
        const c = this.changes.find((x) => x.id === changeId && x.state === "waiting");
        if (!c)
            return { ok: false, why: "acl_why_state" };
        if (who === c.by)
            return { ok: false, why: "so_why_own" };
        if (!this.manages(who))
            return { ok: false, why: "so_why_role" };
        if (!yes && !reason.trim())
            return { ok: false, why: "so_why_reason" };
        c.state = yes ? "approved" : "rejected";
        c.decidedBy = who;
        c.reason = reason.trim();
        if (yes)
            this.apply(this.find(c.supplier), c.field, c.value);
        return { ok: true, id: c.id };
    }
    waiting = (supplier) => this.changes.filter((c) => c.state === "waiting" && (!supplier || c.supplier === this.find(supplier)?.id));
    /** What to look at before ordering or paying (catalog/p2p.v1.json suppliers.risk_flags). */
    flags(key, day = this.today()) {
        const s = this.find(key);
        if (!s)
            return [];
        const out = [], recent = P2P.suppliers.recent_days;
        if (s.bankChanged && supDayOk(day) && supDays(s.bankChanged, day) <= recent)
            out.push("bank_changed_recently");
        if (supDayOk(day) && supDays(s.added, day) <= recent)
            out.push("new_supplier");
        const k = bankKey(s.bank);
        if (k && this.suppliers.some((x) => x !== s && bankKey(x.bank) === k))
            out.push("duplicate_bank");
        return out;
    }
    /** Why nothing may be ordered from this supplier now, or null. */
    mayOrder(key) { const s = this.find(key); return !s ? "sp_why_unknown" : s.state === "blocked" ? "sp_why_blocked" : s.state !== "approved" ? "sp_why_not_approved" : null; }
    /** Why nothing may be paid to this supplier now, or null: approved, not blocked, with bank details and no bank change waiting. */
    mayPay(key) {
        const s = this.find(key), o = this.mayOrder(key);
        if (o)
            return o;
        if (!s.bank)
            return "sp_why_no_bank";
        return this.waiting(s.id).some((c) => c.field === "bank") ? "sp_why_bank_waiting" : null;
    }
}
