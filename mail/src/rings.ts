/** One person with hundreds of free mailboxes, for the app that is sold. Each account alone sends only a little, so what they share gives them away: the same wording, the same link, the place they were opened from. When enough new accounts share two of these and write to many people, they are linked, and their emails to outside wait until a person at LynkOmni has looked. Nothing is lost, nobody is accused, and one yes sets them all free.
 *  Kept for 30 days, and only as one-way codes made with a secret of this server: no wording, no link and no network can be read from them. Only free and trial accounts in their first 60 days are looked at. */
import { one, shape, type Sql } from "./store.js"; import { randomName, sha256Hex, utf8 } from "./bytes.js"; import { houseOf } from "./links.js";
const DAY = 86_400_000, KEEP = 30 * DAY; export const RING_YOUNG = 60 * DAY;
export type SignKind = "words" | "link" | "place"; export interface Sign { kind: SignKind; code: string }
/** How many accounts, and how many people they wrote to together. People from one school or one network share a place and a link too, so that pair needs more. */
const PAIRS: { a: SignKind; b: SignKind; accounts: number; people: number }[] = [{ a: "words", b: "link", accounts: 10, people: 50 }, { a: "words", b: "place", accounts: 10, people: 50 }, { a: "link", b: "place", accounts: 25, people: 100 }];
/** Houses that everybody links to, and the very short names that only pass on: there the whole address of the page counts, not the house. */
const EVERYBODY = new Set("google.com goo.gl youtube.com youtu.be facebook.com fb.com instagram.com t.me telegram.org linkedin.com x.com twitter.com tiktok.com pinterest.com reddit.com zoom.us microsoft.com office.com live.com sharepoint.com apple.com icloud.com amazon.com dropbox.com wetransfer.com paypal.com wikipedia.org github.com github.io bit.ly tinyurl.com lynkomni.com eventbrite.com canva.com spotify.com netlify.app vercel.app pages.dev web.app blogspot.com wordpress.com wixsite.com medium.com notion.so".split(" "));
const mix = (s: string, seed: number): number => { let h = (2166136261 ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; return (h ^ (h >>> 13)) >>> 0; };
/** Two texts that share most of their words share at least one of these five, whatever a person changes in between. Too short a text says nothing. */
export function wordSigns(words: string[]): string[] { if (words.length < 12) return []; const low = Array.from({ length: 20 }, (_, i) => words.reduce((m, w) => Math.min(m, mix(w, i)), 0xffffffff)); return Array.from({ length: 5 }, (_, b) => `${b}:${low.slice(b * 4, b * 4 + 4).join(".")}`); }
export function linkSigns(links: string[], own: string[]): string[] {
  const out = new Set<string>(); for (const l of links) { let u: URL; try { u = new URL(l); } catch { continue; } if (!/^https?:$/.test(u.protocol)) continue; const h = houseOf(u.hostname.toLowerCase()); if (own.includes(h)) continue; if (!EVERYBODY.has(h) && h.length > 5) out.add(h); else if (u.pathname.length > 1) out.add(`${u.hostname.toLowerCase()}${u.pathname}${h === "youtube.com" ? u.search : ""}`); if (out.size === 12) break; } return [...out];
}
export async function signsOf(salt: string, l: { kind: SignKind; say: string }[]): Promise<Sign[]> { return Promise.all(l.map(async (x) => ({ kind: x.kind, code: (await sha256Hex(utf8(`${salt} ${x.kind} ${x.say}`))).slice(0, 24) }))); }
export interface Ring { id: string; at: number; accounts: number; people: number; shares: SignKind[]; state: "held" | "free" | "shut"; by: string; decided: number }
export class RingBook {
  constructor(private s: Sql) { shape(s, "rings", [["CREATE TABLE ring_salt (one INTEGER PRIMARY KEY CHECK (one = 1), salt TEXT NOT NULL)", "CREATE TABLE ring_signs (kind TEXT NOT NULL, code TEXT NOT NULL, company TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, code, company)) WITHOUT ROWID", "CREATE INDEX ring_signs_company ON ring_signs (company)", "CREATE INDEX ring_signs_at ON ring_signs (at)", "CREATE TABLE ring_wrote (company TEXT PRIMARY KEY, people INTEGER NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID", "CREATE TABLE rings (id TEXT PRIMARY KEY, at INTEGER NOT NULL, shares TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'held', by TEXT NOT NULL DEFAULT '', decided INTEGER NOT NULL DEFAULT 0)", "CREATE TABLE ring_of (company TEXT PRIMARY KEY, ring TEXT NOT NULL) WITHOUT ROWID", "CREATE INDEX ring_of_ring ON ring_of (ring)"]]); }
  salt(): string { const had = one<{ salt: string }>(this.s, "SELECT salt FROM ring_salt WHERE one = 1")?.salt; if (had) return had; const salt = randomName(24); this.s.run("INSERT INTO ring_salt (one, salt) VALUES (1, ?)", salt); return salt; }
  state(company: string): Ring["state"] | "" { return one<{ state: Ring["state"] }>(this.s, "SELECT r.state FROM ring_of o JOIN rings r ON r.id = o.ring WHERE o.company = ?", company)?.state ?? ""; }
  note(company: string, signs: Sign[], now: number): void { for (const x of signs) this.s.run("INSERT INTO ring_signs (kind, code, company, at) VALUES (?, ?, ?, ?) ON CONFLICT (kind, code, company) DO UPDATE SET at = excluded.at", x.kind, x.code, company, now); }
  /** Asked before an email of a new account leaves, for `people` outside. True: it waits. */
  see(company: string, signs: Sign[], people: number, now: number): { held: boolean; fresh: string[] } {
    return this.s.tx(() => {
      const says = this.state(company); if (says) return { held: says !== "free", fresh: [] }; this.tidy(now); this.note(company, signs, now); this.s.run("INSERT INTO ring_wrote (company, people, at) VALUES (?, ?, ?) ON CONFLICT (company) DO UPDATE SET people = people + excluded.people, at = excluded.at", company, people, now);
      const by: Record<SignKind, Set<string>> = { words: new Set(), link: new Set(), place: new Set() }; for (const r of this.s.all<{ kind: SignKind; company: string }>("SELECT DISTINCT b.kind, b.company FROM ring_signs a JOIN ring_signs b ON b.kind = a.kind AND b.code = a.code WHERE a.company = ? LIMIT 5000", company)) by[r.kind].add(r.company);
      for (const p of PAIRS) {
        const both = [...by[p.a]].filter((c) => by[p.b].has(c) && this.state(c) !== "free"); if (both.length < 2) continue;
        const had = both.map((c) => one<{ ring: string }>(this.s, "SELECT ring FROM ring_of WHERE company = ?", c)?.ring).find(Boolean), wrote = both.reduce((n, c) => n + (one<{ people: number }>(this.s, "SELECT people FROM ring_wrote WHERE company = ?", c)?.people ?? 0), 0);
        if (!had && (both.length < p.accounts || wrote < p.people)) continue; const id = had ?? randomName(8); if (!had) this.s.run("INSERT INTO rings (id, at, shares) VALUES (?, ?, ?)", id, now, `${p.a} ${p.b}`);
        const fresh = both.filter((c) => this.s.run("INSERT INTO ring_of (company, ring) VALUES (?, ?) ON CONFLICT (company) DO NOTHING", c, id) > 0); return { held: true, fresh };
      }
      return { held: false, fresh: [] };
    });
  }
  /** For the people at LynkOmni who look: how many and what they share, never a name, an address or a word of an email. */
  list(): Ring[] { return this.s.all<{ id: string; at: number; shares: string; state: Ring["state"]; by: string; decided: number }>("SELECT * FROM rings ORDER BY state = 'held' DESC, at DESC LIMIT 200").map((r) => ({ ...r, shares: r.shares.split(" ") as SignKind[], ...one<{ accounts: number; people: number }>(this.s, "SELECT count(*) accounts, coalesce(sum(w.people), 0) people FROM ring_of o LEFT JOIN ring_wrote w ON w.company = o.company WHERE o.ring = ?", r.id)! })); }
  /** A person has looked. `free`: every one of them sends again and is never linked again. `shut`: they stay closed for sending. Gives the companies, so that each hears of it. */
  decide(id: string, state: "free" | "shut", by: string, now: number): string[] { return this.s.tx(() => { if (!this.s.run("UPDATE rings SET state = ?, by = ?, decided = ? WHERE id = ?", state, by, now, id)) return []; return this.s.all<{ company: string }>("SELECT company FROM ring_of WHERE ring = ?", id).map((r) => r.company); }); }
  /** A closed account leaves no sign behind, unless a ring was found it belongs to: closing one of three hundred must not help the others. */
  leave(company: string): void { if (this.state(company)) return; this.s.run("DELETE FROM ring_signs WHERE company = ?", company); this.s.run("DELETE FROM ring_wrote WHERE company = ?", company); }
  private tidy(now: number): void { this.s.run("DELETE FROM ring_signs WHERE at < ?", now - KEEP); this.s.run("DELETE FROM ring_wrote WHERE at < ? AND company NOT IN (SELECT company FROM ring_of)", now - KEEP); }
}
