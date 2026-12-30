/** The money guard. It finds where somebody asks to be paid (a bank account, a mobile money number, a coin address), remembers it for each sender,
 * and notices when a new email from the same person or company asks for another one. That is how most stolen payments begin: a real mailbox is broken into, or
 * copied, and one bill goes out with a changed account. Everything stays in the one mailbox it was found in. */
import { domainOf, plain, type Person } from "./address.js"; import { faceOf } from "./faces.js";
import { one, shape, type Row, type Sql } from "./store.js";

export type PayKind = "iban" | "account" | "phone" | "coin";
export interface PayTo { kind: PayKind; /** Letters and digits only, for comparing. */ id: string; /** What a person may see: the end of it. */ shown: string }
/** first: remembered now; changed: not the one this sender used before; bad: a person here called it a trick; sure: a person checked it. */
export interface Money { state: "first" | "changed" | "bad" | "sure"; now: string[]; was: string[]; /** Who checked it, and when. */ by?: string; at?: number }

const end = (s: string, n = 4): string => s.slice(-n);
/** The check every international account number carries inside itself. */
export function ibanOk(s: string): boolean { if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false; let r = 0; for (const c of s.slice(4) + s.slice(0, 4)) { const v = parseInt(c, 36); r = (v > 9 ? r * 100 + v : r * 10 + v) % 97; } return r === 1; }
/** The email speaks about a bank at all; without that a long number is only a number. */
const BANK = /\b(banks?|iban|swift|bic|sort code|routing|wire|remittance|beneficiary|payable to|bank transfer|banque|virement|bénéficiaire|rib|banco|transferencia|beneficiario|cbu|clabe|transferência|agência|überweisung|kontoinhaber|bankverbindung|bonifico|beneficiario|overschrijving|przelew|havale|hesap|benki|akaunti|chuyển khoản|rekening)\b|банк|перевод|الحساب|بنك|מצרף|בנק|बैंक|ব্যাংক|வங்கி|ธนาคาร|ባንክ|银行|銀行|汇款|은행|振込/iu;
const LABEL = /(?:\b(?:account|acct|a\/c|acc|konto|compte|cuenta|conta|conto|rekening|hesap|akaunti|clabe|cbu|rib|nuban|sort code)\b|сч[её]т|рахунок|حساب|חשבון|खाता|হিসাব|கணக்கு|บัญชี|ሂሳብ|账号|帳號|账户|口座|계좌)[^\d\n]{0,40}?((?:\d[\s\u00a0.\-/]?){5,29}\d)(?!\d)/giu;
const PHONE = /\b(?:mobile money|momo|m-?money|mobile wallet|money mobile)\b[^\d+\n]{0,40}(\+?(?:\d[\s\u00a0.\-]?){7,14}\d)(?!\d)/giu;

/** Every place in a text that asks to be paid. */
export function paysIn(text: string): PayTo[] {
  const out = new Map<string, PayTo>(), t = text.slice(0, 200_000), add = (kind: PayKind, id: string, shown: string): void => { if (!out.has(id) && out.size < 20) out.set(id, { kind, id, shown }); };
  for (const m of t.matchAll(/(?<![A-Z0-9])[A-Z]{2}\d{2}(?:[ \u00a0.-]?[A-Z0-9]{1,30}){1,9}/g)) {
    let s = "", best = ""; for (const p of m[0].split(/[ \u00a0.-]+/)) { s += p; if (s.length > 34) break; if (ibanOk(s)) best = s; if (s.length > 4 && p.length !== 4 && p.length < 11) break; }
    if (best) add("iban", best, `${best.slice(0, 2)} •••• ${end(best)}`);
  }
  for (const m of t.matchAll(/\bbc1[a-z0-9]{25,60}\b|\b0x[0-9a-fA-F]{40}\b/g)) add("coin", m[0].toLowerCase(), `${m[0].slice(0, 4)}••••${end(m[0])}`);
  for (const m of t.matchAll(PHONE)) { const id = m[1]!.replace(/\D/g, ""); add("phone", id, `•••• ${end(id)}`); }
  if (BANK.test(t)) for (const m of t.matchAll(LABEL)) { const id = m[1]!.replace(/\D/g, ""); if (id.length >= 6 && id.length <= 24 && !/^(\d)\1+$/.test(id) && ![...out.keys()].some((x) => x.includes(id))) add("account", id, `•••• ${end(id)}`); }
  return [...out.values()];
}
/** Hides these accounts in a page or a text: only the end stays. Styling between the digits doesn't help a thief. */
export function hidePays(text: string, l: PayTo[]): string {
  for (const p of l) text = text.replace(new RegExp([...p.id].map((c) => c.replace(/[^a-z0-9]/gi, "")).filter(Boolean).join("(?:<[^>]{0,300}>|&nbsp;|&#160;|[\\s\\u00a0.\\-/])*"), "gi"), p.shown); return text;
}
/** Domains where anybody can open a mailbox: there two people share nothing but the domain. Known by how many different people write from it. */
const CROWD = 6;
const SHAPE = [["CREATE TABLE pays (who TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, shown TEXT NOT NULL, domain TEXT NOT NULL, name TEXT NOT NULL, state TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, by TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (who, id)) WITHOUT ROWID", "CREATE INDEX pays_id ON pays (id)", "CREATE INDEX pays_domain ON pays (domain)", "CREATE INDEX pays_name ON pays (name)", "CREATE TABLE pay_mail (family TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (family, id)) WITHOUT ROWID"]];
type Line = { who: string; id: string; kind: PayKind; shown: string; state: "known" | "asked" | "bad"; at: number };
export class Pays {
  constructor(private s: Sql) { shape(s, "pays", SHAPE); }
  /** Our own accounts, from what was sent from here: a customer who quotes them back is nobody's trick. */
  own(text: string, now: number): void { for (const p of paysIn(text)) if (!one(this.s, "SELECT 1 FROM pays WHERE id = ?", p.id)) this.put("", { name: "", address: "" }, p, "known", now); }
  private put(who: string, from: Person, p: PayTo, state: Line["state"], now: number): void { this.s.run("INSERT INTO pays (who, id, kind, shown, domain, name, state, first, last) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (who, id) DO UPDATE SET last = excluded.last", who, p.id, p.kind, p.shown, who ? domainOf(who) : "", faceOf(from.name), state, now, now); }
  isBad(l: PayTo[]): boolean { return l.some((p) => one(this.s, "SELECT 1 FROM pays WHERE id = ? AND state = 'bad'", p.id)); }
  /** What this mailbox knew of the same sender, the same company, or somebody of the same name. */
  private kin(who: string, name: string, like: string): Line[] {
    const d = domainOf(who), crowd = one<{ n: number }>(this.s, "SELECT count(*) n FROM (SELECT 1 FROM known WHERE address LIKE ? LIMIT ?)", `%@${d}`, CROWD)!.n >= CROWD && one<{ n: number }>(this.s, "SELECT count(DISTINCT id) n FROM pays WHERE domain = ? AND state = 'known'", d)!.n > 3;
    return this.s.all<Row>(`SELECT who, id, kind, shown, state, at FROM pays WHERE who = ? ${crowd ? "" : "OR domain = ?"} ${name ? "OR name = ?" : ""} ${like ? "OR domain = ?" : ""}`, who, ...(crowd ? [] : [d]), ...(name ? [name] : []), ...(like ? [domainOf(like)] : [])) as unknown as Line[];
  }
  /** An email from outside asks to be paid. `had` is what was said about it before, when its files are read a moment later; `like` is the address the sender could be mistaken for. */
  came(family: string, from: Person, l: PayTo[], now: number, had?: Money, like = ""): Money | undefined {
    const who = plain(from.address); if (!who) return had; const mine = new Set(this.s.all<{ id: string }>("SELECT id FROM pays WHERE who = ''").map((r) => r.id)), asked = l.filter((p) => !mine.has(p.id)); if (!asked.length) return had;
    const kin = this.kin(who, faceOf(from.name), like), known = kin.filter((x) => x.state === "known"), knew = new Set(known.map((x) => x.id)), fresh = asked.filter((p) => !knew.has(p.id)), bad = this.isBad(asked);
    for (const p of asked) this.s.run("INSERT OR IGNORE INTO pay_mail (family, id) VALUES (?, ?)", family, p.id);
    if (bad) return { state: "bad", now: asked.map((p) => p.shown), was: known.map((x) => x.shown) };
    const first = !known.length || had?.state === "first"; for (const p of asked) this.put(who, from, p, first || knew.has(p.id) ? "known" : "asked", now);
    if (first) return { state: "first", now: [...new Set([...(had?.now ?? []), ...asked.map((p) => p.shown)])], was: [] };
    if (!fresh.length) return had; return { state: "changed", now: [...new Set([...(had?.state === "changed" ? had.now : []), ...fresh.map((p) => p.shown)])], was: [...new Set(known.map((x) => x.shown))].slice(0, 5) };
  }
  /** The accounts of one email that nobody has confirmed. */
  open(family: string): PayTo[] { return this.s.all<Row>("SELECT DISTINCT p.kind, p.id, p.shown FROM pay_mail m JOIN pays p ON p.id = m.id AND p.state != 'known' WHERE m.family = ? AND NOT EXISTS (SELECT 1 FROM pays k WHERE k.id = p.id AND k.state = 'known')", family) as unknown as PayTo[]; }
  /** A person asked the sender another way, or found that it is a trick. */
  say(family: string, ok: boolean, by: string, now: number): void { this.s.run("UPDATE pays SET state = ?, by = ?, at = ? WHERE id IN (SELECT id FROM pay_mail WHERE family = ?) AND who != '' AND state != ?", ok ? "known" : "bad", by, now, family, ok ? "known" : "bad"); }
  gone(family: string): void { this.s.run("DELETE FROM pay_mail WHERE family = ?", family); }
}
