/** Automatic emails in the business's own name. The other services of a business (its shop, its bills, its bookings) hand a finished email over a sealed line, and it goes out
 * from an address of the business itself: with its own name, its own proof, and answers that arrive in its own mailbox. Whatever can't go out this way is refused with its reason
 * at once, so that service sends it in its own name instead and no customer waits for a receipt. */
import { plain, type Person } from "./address.js";
import { unbase64, utf8 } from "./bytes.js";
import { one, type Sql } from "./store.js";

/** What a service sends by itself to the customers of a business. */
export const AUTOS = ["receipts", "orders", "invoices", "bookings", "notices"] as const;
export type Auto = (typeof AUTOS)[number];
/** Why an email didn't go out in the business's own name. */
export type AutoNo = "off" | "domain" | "full" | "address" | "wrong";
interface AutoFile { name: string; type: string; bytes: Uint8Array }
export interface AutoMail { /** The same email always has the same key. */ key: string; kind: Auto; to: Person; subject: string; text: string; html: string; files: AutoFile[]; /** What it is about, for whoever reads the answer: "Order 1024", and where that opens. */ about: string; link: string }
export interface AutoSet { kind: Auto; mailbox: string; name: string }
export interface AutoSaid { sent: boolean; no: AutoNo | "" }
export const NAMED_STEP = ["CREATE TABLE named (kind TEXT PRIMARY KEY, mailbox TEXT NOT NULL, name TEXT NOT NULL) WITHOUT ROWID", "CREATE TABLE named_sent (key TEXT PRIMARY KEY, kind TEXT NOT NULL, mid TEXT NOT NULL, about TEXT NOT NULL, link TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID", "CREATE INDEX named_mid ON named_sent (mid)", "CREATE INDEX named_at ON named_sent (at)"];
const BODY = 600_000, FILES = 10 * 1024 * 1024, DAY = 86_400_000;
/** How long an answer still finds what it is about. */
const KEEPS = 400 * DAY;

/** Reads what a service handed over. Anything of the wrong kind or size is no email. */
export function readAuto(q: unknown): AutoMail | null {
  if (!q || typeof q !== "object" || Array.isArray(q)) return null; const m = q as Record<string, unknown>, s = (k: string, most: number): string | null => m[k] === undefined || m[k] === null ? "" : typeof m[k] === "string" && (m[k] as string).length <= most ? m[k] as string : null, line = (x: string | null): string | null => x === null ? null : x.replace(/[\x00-\x1f\x7f\u2028\u2029]+/g, " ").trim();
  const key = s("key", 200), kind = AUTOS.find((k) => k === m["kind"]), to = m["to"] as { name?: unknown; address?: unknown } | undefined, address = plain(typeof to?.address === "string" ? to.address : ""), subject = line(s("subject", 500)), text = s("text", BODY), html = s("html", BODY), about = line(s("about", 120)); let link = s("link", 1000);
  if (!key || !/^[\x21-\x7e]+$/.test(key) || !kind || !address || !subject || text === null || html === null || !text.trim() && !html.trim() || about === null || link === null) return null;
  if (link) try { const u = new URL(link); if (u.protocol !== "https:" || u.username) return null; link = u.href; } catch { return null; }
  const files: AutoFile[] = []; let size = 0; if (m["files"] !== undefined) { if (!Array.isArray(m["files"]) || m["files"].length > 10) return null; for (const f of m["files"] as Record<string, unknown>[]) { if (typeof f?.["name"] !== "string" || typeof f["type"] !== "string" || !/^[\w.+-]+\/[\w.+-]+$/.test(f["type"]) || typeof f["data"] !== "string") return null; if ((f["data"] as string).length > FILES * 1.4) return null; const bytes = unbase64(utf8(f["data"])); size += bytes.length; if (!bytes.length || size > FILES) return null; files.push({ name: line(f["name"].slice(0, 200)) || "file", type: f["type"], bytes }); } }
  return { key, kind, to: { name: line(typeof to?.name === "string" ? to.name.slice(0, 200) : "") ?? "", address }, subject, text, html, files, about, link };
}

export class Named {
  constructor(private s: Sql) {}
  all(): AutoSet[] { return this.s.all<AutoSet>("SELECT kind, mailbox, name FROM named").map((r) => ({ ...r })); }
  of(kind: Auto): AutoSet | null { const r = one<AutoSet>(this.s, "SELECT kind, mailbox, name FROM named WHERE kind = ?", kind); return r ? { ...r } : null; }
  set(x: AutoSet): void { this.s.run("INSERT INTO named (kind, mailbox, name) VALUES (?, ?, ?) ON CONFLICT (kind) DO UPDATE SET mailbox = excluded.mailbox, name = excluded.name", x.kind, x.mailbox, x.name); }
  drop(kind: Auto): void { this.s.run("DELETE FROM named WHERE kind = ?", kind); }
  /** How many went out since then, of each kind. */
  counts(since: number): Partial<Record<Auto, number>> { return Object.fromEntries(this.s.all<{ kind: string; c: number }>("SELECT kind, count(*) c FROM named_sent WHERE at >= ? GROUP BY kind", since).map((r) => [r.kind, r.c])); }
  /** Takes one email, once. "had": it went out already. */
  take(m: { key: string; kind: Auto; mid: string; about: string; link: string }, now: number, most: { day: number | null; month: number | null }): "new" | "had" | "full" {
    if (one(this.s, "SELECT 1 FROM named_sent WHERE key = ?", m.key)) return "had"; const n = (span: number): number => one<{ c: number }>(this.s, "SELECT count(*) c FROM named_sent WHERE at > ?", now - span)!.c;
    if (most.day !== null && n(DAY) >= most.day || most.month !== null && n(30 * DAY) >= most.month) return "full"; this.s.run("DELETE FROM named_sent WHERE at < ?", now - KEEPS); this.s.run("INSERT INTO named_sent (key, kind, mid, about, link, at) VALUES (?, ?, ?, ?, ?, ?)", m.key, m.kind, m.mid, m.about, m.link, now); return "new";
  }
  /** It didn't leave after all, so it may be handed over again. */
  back(key: string): void { this.s.run("DELETE FROM named_sent WHERE key = ?", key); }
  /** What an answer is about: the newest automatic email it answers. */
  about(mids: string[]): { about: string; link: string } | null { const l = mids.slice(-20); if (!l.length) return null; const r = one<{ about: string; link: string }>(this.s, `SELECT about, link FROM named_sent WHERE about != '' AND mid IN (${l.map(() => "?").join(", ")}) ORDER BY at DESC LIMIT 1`, ...l); return r ? { ...r } : null; }
}
