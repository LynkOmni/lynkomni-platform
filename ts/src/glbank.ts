/** LynkAcc's bank side for enterprise step 2c (catalog/gl.v1.json bank_accounts, bank_formats, matching, statement_imports,
 *  reconciliation): the company's bank accounts with their bank and currency, the matching rules people save, every statement
 *  file as a batch with its fingerprint (never imported twice, undone as one), and the reopenings of approved reconciliations.
 *  LiveBooks (ts/src/acclive.ts) holds one GlBank as books.banks; the statement lines, matches and postings stay in the books. */
import { GL } from "./gl.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export const GL_BANK_PARENT: string = GL.bank_accounts.parent;
export const GL_BANK_FORMATS: readonly string[] = GL.bank_formats.formats;
export const GL_MATCH_KINDS: readonly string[] = GL.matching.kinds;
export const GL_TOLERANCE_MAX: number = GL.matching.tolerance_max_minor;
export const GL_DIFFERENCE_ACCOUNT: string = GL.matching.difference_account;
export const GL_REOPEN_ROLES: readonly string[] = GL.reconciliation.reopen_roles;
const BK_MAX_ACCOUNTS = GL.bank_accounts.max;
const BK_UNDO_DAYS = GL.statement_imports.undo_days;

export interface BankResult { ok: boolean; why: string | null; id: string | null }
const bkNo = (why: string): BankResult => ({ ok: false, why, id: null });
const bkYes = (id: string): BankResult => ({ ok: true, why: null, id });

/** A bank account of the company: the ledger account it posts to, the bank's name and the account's currency. */
export interface BankAccount { code: string; name: string; bank: string; currency: string; by: string; at: string;
  /** A credit card of the business: what is owed to the card company. plus: its statement writes spending with a plus. */ card?: { limit: number | null; plus: boolean } }
/** A rule a person saved: text found in a line's reference or description, an amount range (whole minor units, money in positive),
 *  and the account a matching line is recorded to. A rule only ever suggests. */
export interface MatchRule { id: string; acct: string; text: string; min: number | null; max: number | null; account: string; by: string }
/** One statement file: the fingerprint of its bytes, the lines it brought in and whether it was undone. */
export interface StatementBatch { id: string; acct: string; name: string; format: string; hash: string; lines: string[]; by: string; at: string; undone: { by: string; at: string } | null }
/** A reopening of an approved reconciliation: who, when and why. */
export interface RecReopen { rec: string; by: string; at: string; reason: string }

/** The fingerprint of a statement file's bytes (the same file is never imported twice). */
export const fileHash = (bytes: Uint8Array): string => shaHex(sha256(bytes));
/** The fingerprint of rows typed or pasted (the same rows are never imported twice). */
export const rowsHash = (rows: readonly (readonly string[])[]): string => shaHex(sha256(shaUtf8(JSON.stringify(rows))));
const bkDayNo = (d: string): number => Math.floor(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / 86400000);

export class GlBank {
  accounts: BankAccount[] = []; rules: MatchRule[] = []; batches: StatementBatch[] = []; reopens: RecReopen[] = [];
  private seq = 0;
  now: () => string = () => new Date().toISOString().slice(0, 19) + "Z";
  private next = (p: string): string => `${p}${++this.seq}`;

  /** The company's main bank account (chart 1020) is always there; others are sub-accounts of it, each with its own currency. */
  account(code: string, base: string): BankAccount {
    return this.accounts.find((a) => a.code === code) ?? { code, name: "", bank: "", currency: base, by: "", at: "" };
  }
  codes(): string[] { return [GL_BANK_PARENT, ...this.accounts.filter((a) => a.code !== GL_BANK_PARENT && !a.card).map((a) => a.code)]; }
  /** The credit cards of the business: accounts of their own under what is owed, with statements like a bank account. */
  cards(): BankAccount[] { return this.accounts.filter((a) => a.card); }
  /** Everything a statement comes for: the bank accounts, then the cards. */
  all(): string[] { return [...this.codes(), ...this.cards().map((a) => a.code)]; }
  /** Records a bank account's details once its ledger account exists (the books make the sub-account). */
  describe(o: { code: string; name: string; bank: string; currency: string; by: string; currencies: readonly string[] }): BankResult {
    const name = o.name.trim(), bank = o.bank.trim();
    if (!name || !bank) return bkNo("gl_why_bank_account");
    if (!o.currencies.includes(o.currency)) return bkNo("gl_why_currency");
    if (this.accounts.length >= BK_MAX_ACCOUNTS) return bkNo("gl_why_too_many");
    const old = this.accounts.find((a) => a.code === o.code);
    if (old) { if (old.currency !== o.currency) return bkNo("gl_why_bank_currency"); old.name = name; old.bank = bank; return bkYes(o.code); }
    this.accounts.push({ code: o.code, name, bank, currency: o.currency, by: o.by, at: this.now() });
    return bkYes(o.code);
  }

  // ---- rules (BNK-003) ----------------------------------------------------------------------------------------------------------
  addRule(o: { acct: string; text: string; min: number | null; max: number | null; account: string; by: string }): BankResult {
    const text = o.text.trim();
    if (!text && o.min === null && o.max === null) return bkNo("gl_why_rule_empty");
    for (const n of [o.min, o.max]) if (n !== null && !Number.isSafeInteger(n)) return bkNo("acl_why_amount");
    if (o.min !== null && o.max !== null && o.min > o.max) return bkNo("gl_why_range");
    if (!o.account) return bkNo("acl_why_account");
    const id = this.next("mr");
    this.rules.push({ id, acct: o.acct, text, min: o.min, max: o.max, account: o.account, by: o.by });
    return bkYes(id);
  }
  removeRule(id: string): BankResult { const n = this.rules.length; this.rules = this.rules.filter((r) => r.id !== id); return n === this.rules.length ? bkNo("acl_why_state") : bkYes(id); }
  /** The first saved rule that fits a line, or null: the text appears in its reference or description (any case) and the amount is
   *  inside the range. A rule only suggests where to record the line; a person confirms. */
  ruleFor(acct: string, line: { amount: number; ref: string; desc: string }): MatchRule | null {
    const hay = `${line.ref} ${line.desc}`.toUpperCase();
    return this.rules.find((r) => r.acct === acct && (!r.text || hay.includes(r.text.toUpperCase())) && (r.min === null || line.amount >= r.min) && (r.max === null || line.amount <= r.max)) ?? null;
  }

  // ---- statement files (BNK-001, BNK-004, MDM-004) ---------------------------------------------------------------------------
  /** Whether this file (by its fingerprint) is already in for this account and not undone. */
  seen(acct: string, hash: string): StatementBatch | null { return this.batches.find((b) => b.acct === acct && b.hash === hash && !b.undone) ?? null; }
  record(o: { acct: string; name: string; format: string; hash: string; lines: string[]; by: string }): BankResult {
    if (this.seen(o.acct, o.hash)) return bkNo("gl_why_same_file");
    const id = this.next("sb");
    this.batches.push({ id, acct: o.acct, name: o.name.trim() || "statement", format: o.format, hash: o.hash, lines: [...o.lines], by: o.by, at: this.now(), undone: null });
    return bkYes(id);
  }
  /** Whether a batch can still be undone: inside the undo days, not undone already, and (the books say) none of its lines used. */
  mayUndo(id: string, today: string, used: (line: string) => boolean): string | null {
    const b = this.batches.find((x) => x.id === id);
    if (!b || b.undone) return "acl_why_state";
    if (bkDayNo(today) - bkDayNo(b.at) > BK_UNDO_DAYS) return "gl_why_undo_late";
    if (b.lines.some(used)) return "gl_why_undo_used";
    return null;
  }
  markUndone(id: string, by: string): void { const b = this.batches.find((x) => x.id === id); if (b) b.undone = { by, at: this.now() }; }

  toJSON(): unknown { return { accounts: this.accounts, rules: this.rules, batches: this.batches, reopens: this.reopens, seq: this.seq }; }
  load(d: Record<string, unknown>): void {
    const self = this as unknown as Record<string, unknown>;
    for (const k of ["accounts", "rules", "batches", "reopens"]) if (Array.isArray(d[k])) self[k] = d[k];
    if (Number.isSafeInteger(d["seq"])) this.seq = d["seq"] as number;
  }
}
