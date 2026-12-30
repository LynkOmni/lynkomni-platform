/** Files of emails that lie in the company's own storage, in another service of the business. One press puts one there, and the email shows that it lies there. */
import { one, type Sql } from "./store.js";
export interface Filed { path: string; number: string; link: string; at: number; who: string }
export const FILED_STEP = ["CREATE TABLE filed (family TEXT NOT NULL, path TEXT NOT NULL, number TEXT NOT NULL, link TEXT NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL, PRIMARY KEY (family, path)) WITHOUT ROWID"];
export const FILED_KINDS = ["bill", "receipt", "statement", "contract", "minutes", "certificate", "other"] as const; export type FiledKind = (typeof FILED_KINDS)[number];
/** Why the storage takes a file or not. Each has words of its own. */
export const REFUSED = ["kind", "large", "full"] as const;
/** What a file most likely is, from its name and the subject. Only a first guess: it can be changed where the file lies. */
export function kindOfFile(name: string, subject: string): FiledKind {
  const WORDS: [FiledKind, RegExp][] = [["receipt", /\b(receipt|re[cç]us?|quittung|recibo|ricevuta|kwitansi|paragon|makbuz)\b/i], ["bill", /\b(invoice|bill|facture|rechnung|factura|fattura|fatura|faktura|factuur)\b|\binv ?\d/i], ["statement", /\b(statement|relev[ée]|kontoauszug|extracto|extrato|estratto)\b/i], ["contract", /\b(contract|agreement|contrat|vertrag|contrato|contratto|lease|nda)\b/i], ["certificate", /\b(certificate|certificat|zertifikat|certificado|certificato)\b/i], ["minutes", /\b(minutes|proc[eè]s[- ]verbal|protokoll|acta|verbale)\b/i]];
  for (const s of [name.replace(/[_.-]+/g, " "), subject]) for (const [k, r] of WORDS) if (r.test(s)) return k; return "other";
}
/** Kept by the company, so two people who got the same email see the same. */
export class Files {
  constructor(private s: Sql) {}
  of(family: string): Filed[] { return this.s.all<Filed>("SELECT path, number, link, at, who FROM filed WHERE family = ?", family).map((r) => ({ ...r })); }
  keep(family: string, f: Filed): Filed { this.s.run("INSERT OR IGNORE INTO filed (family, path, number, link, at, who) VALUES (?, ?, ?, ?, ?, ?)", family, f.path, f.number, f.link, f.at, f.who); return { ...one<Filed>(this.s, "SELECT path, number, link, at, who FROM filed WHERE family = ? AND path = ?", family, f.path)! }; }
}
