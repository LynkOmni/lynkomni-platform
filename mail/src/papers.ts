/** Newsletters and everybody else who writes often: who they are, how each lets a person stop it, and clearing out what one sender left behind.
 * Stopping is only ever asked of a sender whose email is proven to be theirs: anybody else would learn that somebody reads here, so they are shut out instead. */
import { one, shape, type Row, type Sql } from "./store.js";
import { isAddress, plain } from "./address.js";
import type { Parcel } from "./parcel.js";

export interface Paper { address: string; name: string; came: number; last: number; /** How many of theirs still lie here. */ here: number; /** How it is stopped: we ask by ourselves, on their own page, or only by shutting them out. */ way: "ask" | "page" | "block"; stopped: number | null; /** They still wrote days after they were asked to stop. */ still: boolean }
export interface Sender { address: string; name: string; here: number; last: number; bytes: number }
const DAY = 86_400_000, GRACE = 3 * DAY;
const PAPER = "json_extract(info, '$.machine') IN ('list', 'bulk')";
const SHAPE = [[
  "CREATE TABLE papers (address TEXT PRIMARY KEY, name TEXT NOT NULL, came INTEGER NOT NULL, last INTEGER NOT NULL, how TEXT NOT NULL, quiet INTEGER NOT NULL, proven INTEGER NOT NULL, stopped INTEGER) WITHOUT ROWID",
  `INSERT INTO papers SELECT from_address, from_name, count(*), max(at), coalesce(json_extract(info, '$.unsubscribe'), ''), coalesce(json_extract(info, '$.quiet'), 0), json_extract(info, '$.proof.dkim') = 'pass', NULL FROM messages WHERE mine = 0 AND from_address != '' AND place NOT IN ('spam', 'held') AND ${PAPER} GROUP BY from_address`,
]];
/** The ways a sender names for stopping: their page, and their mailbox. */
export function waysOut(header: string): { page: string; mail: { to: string; subject: string; body: string } | null } {
  let page = "", mail: { to: string; subject: string; body: string } | null = null;
  for (const m of header.matchAll(/<\s*([^<>]{4,1500})\s*>/g)) {
    const s = m[1]!.replace(/\s+/g, ""); if (/^https:\/\//i.test(s)) page ||= s;
    else if (/^mailto:/i.test(s) && !mail) { try { const u = new URL(s), to = plain(decodeURIComponent(u.pathname)); if (isAddress(to)) mail = { to, subject: (u.searchParams.get("subject") ?? "").replace(/[\r\n]+/g, " ").slice(0, 200) || "unsubscribe", body: (u.searchParams.get("body") ?? "").slice(0, 2000) || "unsubscribe" }; } catch { /* not an address anybody could write to */ } }
  }
  return { page, mail };
}
export class Papers {
  constructor(private s: Sql) { shape(s, "papers", SHAPE); }
  /** Kept up while emails come in, so the list opens at once however full the mailbox is. */
  came(p: Pick<Parcel, "from" | "machine" | "unsubscribe" | "quiet" | "proof">, now: number): void {
    const a = plain(p.from.address); if (!a || (p.machine !== "list" && p.machine !== "bulk")) return;
    this.s.run("INSERT INTO papers (address, name, came, last, how, quiet, proven, stopped) VALUES (?, ?, 1, ?, ?, ?, ?, NULL) ON CONFLICT (address) DO UPDATE SET came = came + 1, last = excluded.last, name = CASE WHEN excluded.name != '' THEN excluded.name ELSE name END, how = CASE WHEN excluded.how != '' THEN excluded.how ELSE how END, quiet = CASE WHEN excluded.how != '' THEN excluded.quiet ELSE quiet END, proven = excluded.proven", a, p.from.name, now, p.unsubscribe, p.quiet ? 1 : 0, p.proof.dkim === "pass" ? 1 : 0);
  }
  private way(r: Row): Paper["way"] { const w = waysOut(r["how"] as string); return !r["proven"] ? "block" : w.mail || (r["quiet"] && w.page) ? "ask" : w.page ? "page" : "block"; }
  private paper = (r: Row): Paper => ({ address: r["address"] as string, name: r["name"] as string, came: r["came"] as number, last: r["last"] as number, here: r["here"] as number, way: this.way(r), stopped: r["stopped"] as number | null, still: r["stopped"] !== null && (r["last"] as number) > (r["stopped"] as number) + GRACE });
  list(): Paper[] { return this.s.all(`SELECT p.*, (SELECT count(*) FROM messages m WHERE m.from_address = p.address AND m.mine = 0 AND m.place IN ('inbox', 'archive', 'snoozed')) here FROM papers p LEFT JOIN known k ON k.address = p.address WHERE coalesce(k.state, '') != 'blocked' ORDER BY p.last DESC LIMIT 500`).map(this.paper); }
  one(address: string): (Paper & { page: string; mail: ReturnType<typeof waysOut>["mail"]; quiet: boolean }) | null { const r = one(this.s, "SELECT *, 0 here FROM papers WHERE address = ?", plain(address)); if (!r) return null; const w = waysOut(r["how"] as string); return { ...this.paper(r), page: w.page, mail: w.mail, quiet: r["quiet"] === 1 }; }
  stopped(address: string, now: number | null): void { this.s.run("UPDATE papers SET stopped = ? WHERE address = ?", now, plain(address)); }
  /** Who left the most here. */
  senders(q = ""): Sender[] { const w = q.trim().toLowerCase().slice(0, 100); return this.s.all<{ address: string; name: string; here: number; last: number; bytes: number }>(`SELECT from_address address, max(from_name) name, count(*) here, max(at) last, sum(size) bytes FROM messages WHERE mine = 0 AND from_address != '' AND place IN ('inbox', 'archive', 'snoozed') ${w ? `AND (instr(from_address, ?) > 0 OR ${this.s.hushed ? "n IN (SELECT rowid FROM words WHERE words MATCH ?)" : "instr(lower(from_name), ?) > 0"})` : ""} GROUP BY from_address ORDER BY here DESC, last DESC LIMIT 100`, ...(w ? [w, this.s.hushed ? `{sender} : "${w.replace(/"/g, " ").trim() || "-"}"*` : w] : [])).map((r) => ({ ...r })); }
  /** The emails of one sender that may go: never one with a star or a pin, and when asked, not the newest. */
  left(address: string, newest: boolean): string[] { const l = this.s.all<{ id: string; star: number; pin: number }>("SELECT id, star, pin FROM messages WHERE from_address = ? AND mine = 0 AND place IN ('inbox', 'archive', 'snoozed') ORDER BY n DESC LIMIT 20000", plain(address)); return (newest ? l.slice(1) : l).filter((m) => !m.star && !m.pin).map((m) => m.id); }
}
