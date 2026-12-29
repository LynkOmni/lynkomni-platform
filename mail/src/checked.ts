/** The mark of a checked business. The mark is never read from an email: it is drawn here when two things are true at once. The email is proven to come from the domain, and that domain
 *  stands on the list that LynkCheck signs. So a copied picture, a sign in a name or a line in an email never makes one. The list comes in 256 parts, each with its own signature; a server asks for a
 *  whole part, so nobody hears whose email was opened. A part stays good for a few days, so the marks go on when LynkCheck can't be reached, and it ends by itself. */
import { FREE_MAIL } from "./spam.js"; import { one, shape, type Row, type Sql } from "./store.js";
export interface CheckKey { id: string; /** The open half of the key, as LynkCheck shows it to everybody. */ jwk: JsonWebKey }
export interface CheckedBusiness { domain: string; name: string; until: number }
export interface CheckPart { part: string; at: number; ends: number; rows: CheckedBusiness[] }
export interface CheckSource { keys: readonly CheckKey[]; /** One part of the list as it was signed, or null when it can't be had now. */ part(part: string): Promise<string | null> }
/** Where the parts are kept between two questions, one place for everybody on this server. */
export interface CheckKeep { checkedAt(part: string): { text: string; got: number } | null | Promise<{ text: string; got: number } | null>; checkedPut(part: string, text: string, at: number, got: number): boolean | Promise<boolean> }
const DAY = 86_400_000, HEAD = "mail-checked.v1.", LONGEST = 8 * DAY, EARLY = 300_000; /** How old a part may be before it is asked for again. */ export const CHECK_AGAIN = 6 * 3_600_000;
const bytesOf = (s: string): Uint8Array<ArrayBuffer> | null => { if (!/^[A-Za-z0-9_-]+$/.test(s)) return null; try { return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)); } catch { return null; } };
export async function partOf(domain: string): Promise<string> { const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(domain))); return h[0]!.toString(16).padStart(2, "0"); }
const NAME = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
/** Reads one part, or nothing at all: a wrong signature, an unknown key, another part, a time that can't be, or a single wrong line, and the whole part doesn't count. */
export async function readPart(text: string, part: string, keys: readonly CheckKey[], now: number): Promise<CheckPart | null> {
  const [body, id, sig, more] = text.trim().split("."), key = keys.find((k) => k.id === id), s = bytesOf(sig ?? ""), raw = bytesOf(body ?? ""); if (more !== undefined || !key || s?.length !== 64 || !raw) return null;
  try {
    const k = await crypto.subtle.importKey("jwk", key.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]); if (!await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, s, new TextEncoder().encode(HEAD + body))) return null;
    const p = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)) as CheckPart; if (p.part !== part || !Number.isSafeInteger(p.at) || !Number.isSafeInteger(p.ends) || p.at > now + EARLY || p.ends <= now || p.ends - p.at > LONGEST || !Array.isArray(p.rows) || p.rows.length > 100_000) return null;
    for (const r of p.rows) if (typeof r?.domain !== "string" || !NAME.test(r.domain) || typeof r.name !== "string" || !r.name.trim() || r.name.length > 200 || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(r.name) || !Number.isSafeInteger(r.until) || await partOf(r.domain) !== part) return null;
    return { part, at: p.at, ends: p.ends, rows: p.rows.filter((r) => !FREE_MAIL.has(r.domain)).map((r) => ({ domain: r.domain, name: r.name.trim(), until: r.until })) };
  } catch { return null; }
}
/** The table of the parts. An older part never replaces a newer one, so a mark that was taken away can't be brought back with an old copy. */
export class CheckBook implements CheckKeep {
  constructor(private s: Sql) { shape(s, "checked", [["CREATE TABLE checked_parts (part TEXT PRIMARY KEY, text TEXT NOT NULL, at INTEGER NOT NULL, got INTEGER NOT NULL)"]]); }
  checkedAt(part: string): { text: string; got: number } | null { const r = one<Row & { text: string; got: number }>(this.s, "SELECT text, got FROM checked_parts WHERE part = ?", part); return r ? { text: r.text, got: r.got } : null; }
  checkedPut(part: string, text: string, at: number, got: number): boolean { const old = one<{ at: number }>(this.s, "SELECT at FROM checked_parts WHERE part = ?", part); if (old && old.at > at) return false; this.s.run("INSERT INTO checked_parts (part, text, at, got) VALUES (?, ?, ?, ?) ON CONFLICT (part) DO UPDATE SET text = excluded.text, at = excluded.at, got = excluded.got", part, text, at, got); return true; }
}
/** Who has the mark. Each part is read once and then remembered; a question that takes too long is no mark now, and the answer is there the next time. */
export class Checked {
  private held = new Map<string, { p: CheckPart | null; got: number }>(); private asked = new Map<string, Promise<void>>();
  constructor(private o: { from: CheckSource; keep: () => CheckKeep; now: () => number; patience?: number }) {}
  private async part(id: string): Promise<CheckPart | null> {
    const now = this.o.now(), fresh = (h: { p: CheckPart | null; got: number } | undefined): boolean => !!h && now - h.got < CHECK_AGAIN && now >= h.got; let h = this.held.get(id);
    if (!fresh(h)) { const k = await this.o.keep().checkedAt(id), p = k && await readPart(k.text, id, this.o.from.keys, now); if (k && p && (!h?.p || p.at >= h.p.at)) { h = { p, got: k.got }; this.held.set(id, h); } }
    if (!fresh(h)) { const ask = this.asked.get(id) ?? this.fetch(id).finally(() => this.asked.delete(id)); this.asked.set(id, ask); let bell: unknown; await Promise.race([ask, new Promise<void>((r) => { bell = setTimeout(r, this.o.patience ?? 700); })]); clearTimeout(bell as number); h = this.held.get(id) ?? h; }
    return h?.p && h.p.ends > now ? h.p : null;
  }
  private async fetch(id: string): Promise<void> {
    const now = this.o.now(), old = this.held.get(id), text = await this.o.from.part(id).catch(() => null), p = text === null ? null : await readPart(text, id, this.o.from.keys, now);
    if (p && (!old?.p || p.at >= old.p.at)) { if (await this.o.keep().checkedPut(id, text!, p.at, now)) { this.held.set(id, { p, got: now }); return; } }
    this.held.set(id, { p: old?.p ?? null, got: now - CHECK_AGAIN + 300_000 });          // nothing usable came: the old one goes on until it ends, and in five minutes it is asked again
  }
  /** The business behind a domain, or the domain it lies under. Only for an email that is proven to come from it. */
  async of(domain: string): Promise<CheckedBusiness | null> {
    const now = this.o.now(), l = domain.toLowerCase().split("."); if (!NAME.test(domain.toLowerCase())) return null;
    for (let n = 0; n < 3 && l.length - n >= 2; n++) { const d = l.slice(n).join("."); if (FREE_MAIL.has(d)) return null; const r = (await this.part(await partOf(d)))?.rows.find((x) => x.domain === d); if (r) return r.until > now ? r : null; } return null;
  }
}
/** What LynkCheck says about a business that asks for the mark on one of its domains. `first`: the business itself isn't checked yet. `taken`: another business has it there. */
export const MARK_STATES = ["none", "first", "good", "over", "taken"] as const; export type MarkState = typeof MARK_STATES[number];
export interface MarkAnswer { state: MarkState; name: string; until: number }
export interface MarkHouse { /** Where a business is checked, on LynkCheck's own page. */ about(company: string, domains: string[]): Promise<{ rows: Record<string, MarkAnswer>; link: string }>; put(company: string, domain: string, on: boolean): Promise<MarkAnswer> }
