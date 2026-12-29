/** LynkAcc's bank side for enterprise step 2c (catalog/gl.v1.json bank_accounts, bank_formats, matching, statement_imports,
 *  reconciliation): the company's bank accounts with their bank and currency, the matching rules people save, every statement
 *  file as a batch with its fingerprint (never imported twice, undone as one), and the reopenings of approved reconciliations.
 *  LiveBooks (ts/src/acclive.ts) holds one GlBank as books.banks; the statement lines, matches and postings stay in the books. */
import { GL } from "./gl.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
export const GL_BANK_PARENT = GL.bank_accounts.parent;
export const GL_BANK_FORMATS = GL.bank_formats.formats;
export const GL_MATCH_KINDS = GL.matching.kinds;
export const GL_TOLERANCE_MAX = GL.matching.tolerance_max_minor;
export const GL_DIFFERENCE_ACCOUNT = GL.matching.difference_account;
export const GL_REOPEN_ROLES = GL.reconciliation.reopen_roles;
const BK_MAX_ACCOUNTS = GL.bank_accounts.max;
const BK_UNDO_DAYS = GL.statement_imports.undo_days;
const bkNo = (why) => ({ ok: false, why, id: null });
const bkYes = (id) => ({ ok: true, why: null, id });
/** The fingerprint of a statement file's bytes (the same file is never imported twice). */
export const fileHash = (bytes) => shaHex(sha256(bytes));
/** The fingerprint of rows typed or pasted (the same rows are never imported twice). */
export const rowsHash = (rows) => shaHex(sha256(shaUtf8(JSON.stringify(rows))));
const bkDayNo = (d) => Math.floor(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86400000);
export class GlBank {
    accounts = [];
    rules = [];
    batches = [];
    reopens = [];
    seq = 0;
    now = () => new Date().toISOString().slice(0, 19) + "Z";
    next = (p) => `${p}${++this.seq}`;
    /** The company's main bank account (chart 1020) is always there; others are sub-accounts of it, each with its own currency. */
    account(code, base) {
        return this.accounts.find((a) => a.code === code) ?? { code, name: "", bank: "", currency: base, by: "", at: "" };
    }
    codes() { return [GL_BANK_PARENT, ...this.accounts.filter((a) => a.code !== GL_BANK_PARENT).map((a) => a.code)]; }
    /** Records a bank account's details once its ledger account exists (the books make the sub-account). */
    describe(o) {
        const name = o.name.trim(), bank = o.bank.trim();
        if (!name || !bank)
            return bkNo("gl_why_bank_account");
        if (!o.currencies.includes(o.currency))
            return bkNo("gl_why_currency");
        if (this.accounts.length >= BK_MAX_ACCOUNTS)
            return bkNo("gl_why_too_many");
        const old = this.accounts.find((a) => a.code === o.code);
        if (old) {
            if (old.currency !== o.currency)
                return bkNo("gl_why_bank_currency");
            old.name = name;
            old.bank = bank;
            return bkYes(o.code);
        }
        this.accounts.push({ code: o.code, name, bank, currency: o.currency, by: o.by, at: this.now() });
        return bkYes(o.code);
    }
    // ---- rules (BNK-003) ----------------------------------------------------------------------------------------------------------
    addRule(o) {
        const text = o.text.trim();
        if (!text && o.min === null && o.max === null)
            return bkNo("gl_why_rule_empty");
        for (const n of [o.min, o.max])
            if (n !== null && !Number.isSafeInteger(n))
                return bkNo("acl_why_amount");
        if (o.min !== null && o.max !== null && o.min > o.max)
            return bkNo("gl_why_range");
        if (!o.account)
            return bkNo("acl_why_account");
        const id = this.next("mr");
        this.rules.push({ id, acct: o.acct, text, min: o.min, max: o.max, account: o.account, by: o.by });
        return bkYes(id);
    }
    removeRule(id) { const n = this.rules.length; this.rules = this.rules.filter((r) => r.id !== id); return n === this.rules.length ? bkNo("acl_why_state") : bkYes(id); }
    /** The first saved rule that fits a line, or null: the text appears in its reference or description (any case) and the amount is
     *  inside the range. A rule only suggests where to record the line; a person confirms. */
    ruleFor(acct, line) {
        const hay = `${line.ref} ${line.desc}`.toUpperCase();
        return this.rules.find((r) => r.acct === acct && (!r.text || hay.includes(r.text.toUpperCase())) && (r.min === null || line.amount >= r.min) && (r.max === null || line.amount <= r.max)) ?? null;
    }
    // ---- statement files (BNK-001, BNK-004, MDM-004) ---------------------------------------------------------------------------
    /** Whether this file (by its fingerprint) is already in for this account and not undone. */
    seen(acct, hash) { return this.batches.find((b) => b.acct === acct && b.hash === hash && !b.undone) ?? null; }
    record(o) {
        if (this.seen(o.acct, o.hash))
            return bkNo("gl_why_same_file");
        const id = this.next("sb");
        this.batches.push({ id, acct: o.acct, name: o.name.trim() || "statement", format: o.format, hash: o.hash, lines: [...o.lines], by: o.by, at: this.now(), undone: null });
        return bkYes(id);
    }
    /** Whether a batch can still be undone: inside the undo days, not undone already, and (the books say) none of its lines used. */
    mayUndo(id, today, used) {
        const b = this.batches.find((x) => x.id === id);
        if (!b || b.undone)
            return "acl_why_state";
        if (bkDayNo(today) - bkDayNo(b.at) > BK_UNDO_DAYS)
            return "gl_why_undo_late";
        if (b.lines.some(used))
            return "gl_why_undo_used";
        return null;
    }
    markUndone(id, by) { const b = this.batches.find((x) => x.id === id); if (b)
        b.undone = { by, at: this.now() }; }
    toJSON() { return { accounts: this.accounts, rules: this.rules, batches: this.batches, reopens: this.reopens, seq: this.seq }; }
    load(d) {
        const self = this;
        for (const k of ["accounts", "rules", "batches", "reopens"])
            if (Array.isArray(d[k]))
                self[k] = d[k];
        if (Number.isSafeInteger(d["seq"]))
            this.seq = d["seq"];
    }
}
