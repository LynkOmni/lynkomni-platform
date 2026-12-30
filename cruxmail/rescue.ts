/** Safety copies of the group's own mail, and the practice that proves them. Every night each mailbox, the company's book and the sign-ins are copied into a storage of their own, with every email and file beside them. Every three months such a copy is opened in an empty room, compared row by row and read, so that nobody finds out on the bad day that a copy was no good.
 * A copy holds only what is new since the last one: a part that didn't change is kept once. Everything in it lies under our own lock, as in the storage it came from. */
import { one, shape, type Blobs, type Sql } from "../mail/src/store.js"; import { unbase64, utf8, base64 } from "../mail/src/bytes.js"; import type { After, Page, Plan } from "../mail/src/region.js"; import { Mailbox } from "../mail/src/mailbox.js"; import { SignIn } from "../mail/src/signin.js"; import { MailError } from "../mail/src/wrong.js"; import { readMail } from "../mail/src/mime.js"; import { GroupCompany } from "./group.js";

const DAY = 86_400_000, HOUR = 3_600_000, need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
export type Room = "COMPANY" | "MAILBOX" | "SIGNIN" | "SHARES";
/** In UTC: when the quiet hour begins. */ export const QUIET = 1; /** How many nights are kept. */ export const NIGHTS = 14; /** How long a file that was deleted for good may still lie in a copy. */ export const LINGERS = 30; /** After how many days a copy is tried again. */ export const PRACTICE = 91;
const SHUT = 60_000, AT_ONCE = 6;
interface Item { room: Room; name: string; first: string[]; last: string[]; pages: string[]; rows: Record<string, number> }
export interface List { at: number; company: string; items: Item[]; files: number }
export interface Shelves extends Blobs { some(prefix: string, after: string, n: number): Promise<string[]> }
export interface RescueYard {
  now(): number; /** Our own machines, and the empty room the practice happens in. */ ground(room: Room, name: string, what: string, ...a: unknown[]): Promise<unknown>; room(what: string, ...a: unknown[]): Promise<unknown>;
  /** What has to be copied, besides the files. */ machines(company: string): Promise<[Room, string][]>; /** Nothing is copied while the company or the whole system is on its way to somewhere else. */ quiet(company: string): Promise<boolean>;
  /** The storage as it lies there, and the other one for the copies, both without our lock. */ files: Shelves; copies: Shelves; /** The copies seen through our own lock. */ safe: Blobs;
  tell(company: string, x: Told): Promise<void>;
}
export interface Tried { at: number; copy: number; ok: boolean; boxes: number; emails: number; files: number; took: number; wrong: { name: string; why: string }[] }
export interface Told { copied: number; tried: Tried | null; wrong: string }
export interface RescueState extends Told { now: "" | "copy" | "practice"; done: number; all: number; next: number; nights: number }
interface Copying { step: "list" | "take" | "files" | "clean"; at: number; todo: [Room, string][]; items: Item[]; all: number; files: number; a: string; b: string }
interface Trying { list: string; copy: number; i: number; began: number; boxes: number; emails: number; files: number; wrong: { name: string; why: string }[] }
interface Kept { company: string; copied: number; tried: Tried | null; copy: Copying | null; trying: Trying | null; ask: "" | "copy" | "practice"; tries: number; wait: number; wrong: string }
const NONE: Kept = { company: "", copied: 0, tried: null, copy: null, trying: null, ask: "", tries: 0, wait: 0, wrong: "" };
const pack = (x: unknown): Uint8Array => utf8(JSON.stringify(x, (_k, v: unknown) => v instanceof Uint8Array ? { "\u0000b": base64(v) } : v)), unpack = (b: Uint8Array): unknown => JSON.parse(new TextDecoder().decode(b), (_k, v: unknown) => v && typeof v === "object" && typeof (v as Record<string, unknown>)["\u0000b"] === "string" ? unbase64(utf8((v as Record<string, string>)["\u0000b"]!)) : v);

export class Rescue {
  constructor(private s: Sql, private y: RescueYard) { shape(s, "rescue", [["CREATE TABLE rescue (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL)", "CREATE TABLE lingers (file TEXT PRIMARY KEY, since INTEGER NOT NULL)"]]); }
  private get(): Kept { const r = one<{ data: string }>(this.s, "SELECT data FROM rescue"); return r ? JSON.parse(r.data) as Kept : { ...NONE }; }
  private set(k: Kept): void { this.s.run("INSERT INTO rescue (one, data) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET data = excluded.data", JSON.stringify(k)); }
  private due(k: Kept): number { const now = this.y.now(), today = Math.floor(now / DAY) * DAY + QUIET * HOUR, copy = k.copied >= today ? today + DAY : now >= today || !k.copied ? now : today; return k.copied && (k.tried ? now - k.tried.at >= PRACTICE * DAY : true) ? now : copy; }
  state(): RescueState { const k = this.get(); return { now: k.copy ? "copy" : k.trying ? "practice" : "", done: k.copy?.items.length ?? k.trying?.i ?? 0, all: k.copy?.all ?? 0, copied: k.copied, tried: k.tried, wrong: k.tries > 2 ? k.wrong : "", next: k.tried ? k.tried.at + PRACTICE * DAY : 0, nights: NIGHTS }; }
  /** The clock goes from here on. Asked again it changes nothing. */ start(company: string): void { const k = this.get(); if (k.company !== company) this.set({ ...NONE, company }); }
  /** One of the two, now and not when it is its turn. */ ask(what: "copy" | "practice"): void { const k = this.get(); need(k.company, "rescue_off"); need(!k.copy && !k.trying, "rescue_busy"); need(what === "copy" || k.copied, "rescue_none"); this.set({ ...k, ask: what, wait: 0 }); }
  nextWake(): number | null { const k = this.get(); return !k.company ? null : Math.max(k.wait, k.copy || k.trying || k.ask ? this.y.now() : this.due(k)); }
  /** Works for a while and stops at a point it can go on from. */
  async work(until: number): Promise<void> {
    let first = true; for (let k = this.get(); k.company && k.wait <= this.y.now() && (first || this.y.now() < until); k = this.get()) {
      first = false; if (!k.copy && !k.trying) { const now = this.y.now(), what = k.ask || (this.due(k) > now ? "" : !k.copied || k.copied < Math.floor(now / DAY) * DAY + QUIET * HOUR && now >= Math.floor(now / DAY) * DAY + QUIET * HOUR ? "copy" : "practice"); if (!what) return; if (what === "copy") k.copy = { step: "list", at: now, todo: [], items: [], all: 0, files: 0, a: "", b: "" }; else k.trying = { list: await this.last(k.company), copy: k.copied, i: 0, began: now, boxes: 0, emails: 0, files: 0, wrong: [] }; k.ask = ""; }
      try { if (k.copy) await this.copying(k, k.copy); else await this.trying(k, k.trying!); k.tries = 0; k.wrong = ""; k.wait = 0; } catch (e) { k.tries++; k.wrong = e instanceof Error ? e.message.slice(0, 200) : String(e); k.wait = this.y.now() + Math.min(HOUR, 5000 * 2 ** Math.min(k.tries, 10)); if (k.tries === 6) await this.y.tell(k.company, { copied: k.copied, tried: k.tried, wrong: k.wrong }).catch(() => undefined); } this.set(k);
    }
  }
  private at(company: string, what: string): string { return `safe/${company}/${what}`; }
  private async lists(company: string): Promise<string[]> { return (await this.y.safe.list(this.at(company, "lists/"))).sort(); }
  private async last(company: string): Promise<string> { return (await this.lists(company)).at(-1) ?? ""; }

  private async copying(k: Kept, c: Copying): Promise<void> {
    const y = this.y; switch (c.step) {
      case "list": need(await y.quiet(k.company), "place_moving"); c.todo = await y.machines(k.company); c.all = c.todo.length; c.step = "take"; return;
      case "take": { const m = c.todo[0]; if (!m) { c.step = "files"; return; } need(await y.quiet(k.company), "place_moving"); const got = await this.take(k.company, m[0], m[1]); if (got) c.items.push(got); else c.all--; c.todo.shift(); return; }
      case "files": if (!await this.carry(k.company, c)) c.step = "clean"; return;
      // the list is written last: a copy without its list is none
      case "clean": { await y.safe.put(this.at(k.company, `lists/${new Date(c.at).toISOString().replace(/[:.]/g, "-")}.json`), pack({ at: c.at, company: k.company, items: c.items, files: c.files } satisfies List)); await this.clean(k.company); k.copied = c.at; k.copy = null; await y.tell(k.company, { copied: k.copied, tried: k.tried, wrong: "" }); return; }
    }
  }
  /** One machine, as it is at one moment. It stays closed only while it is read; whoever comes meanwhile waits a moment. */
  private async take(company: string, room: Room, name: string): Promise<Item | null> {
    const y = this.y, p = await y.ground(room, name, "shut", SHUT) as Plan, puts = new Set<Promise<void>>(); let bad: unknown = null; try {
      if (p.moved || p.empty) return null; const it: Item = { room, name, first: p.first, last: p.last, pages: [], rows: {} }; let after: After | null = null; for (;;) {
        const g = await y.ground(room, name, "page", after, false, SHUT) as Page; it.pages.push(g.hash); for (const { t, r } of g.rows) it.rows[t] = (it.rows[t] ?? 0) + r.length; const w: Promise<void> = y.safe.putNew(this.at(company, `pages/${g.hash}`), pack(g.rows)).catch((e: unknown) => { bad ??= e; }).finally(() => { puts.delete(w); }); puts.add(w); if (puts.size >= AT_ONCE) await Promise.race(puts); if (bad) throw bad; if (!g.next) break; after = g.next;
      } return it;
    } finally { await y.ground(room, name, "reopen"); await Promise.all(puts); if (bad) throw bad; }
  }
  /** Both storages side by side, in the order of their names. What is new goes over, what was deleted leaves the copies after a while. */
  private async carry(company: string, c: Copying): Promise<boolean> {
    const y = this.y, at = `co/${company}/`, [here, there] = await Promise.all([y.files.some(at, c.a, 500), y.copies.some(at, c.b, 500)]); if (!here.length && !there.length) return false; const lim = !here.length ? there.at(-1)! : !there.length ? here.at(-1)! : here.at(-1)! < there.at(-1)! ? here.at(-1)! : there.at(-1)!, h = here.filter((x) => x <= lim), t = there.filter((x) => x <= lim), H = new Set(h), T = new Set(t), now = y.now(), over = h.filter((x) => !T.has(x) || x.endsWith("/vault-key"));
    for (let i = 0; i < over.length; i += AT_ONCE) await Promise.all(over.slice(i, i + AT_ONCE).map(async (x) => { const b = await y.files.get(x); if (b) await y.copies.put(x, b); }));
    for (const x of t) { if (H.has(x)) { if (this.s.all("SELECT 1 FROM lingers WHERE file = ?", x).length) this.s.run("DELETE FROM lingers WHERE file = ?", x); continue; } const s = one<{ since: number }>(this.s, "SELECT since FROM lingers WHERE file = ?", x); if (!s) this.s.run("INSERT INTO lingers (file, since) VALUES (?, ?)", x, now); else if (now - s.since >= LINGERS * DAY) { await y.copies.del(x); this.s.run("DELETE FROM lingers WHERE file = ?", x); } }
    c.files += h.length; c.a = c.b = lim; return true;
  }
  private async clean(company: string): Promise<void> { const y = this.y, l = await this.lists(company), keep = l.slice(-NIGHTS); const used = new Set<string>(); for (const x of keep) { const b = await y.safe.get(x); if (b) for (const i of (unpack(b) as List).items) for (const p of i.pages) used.add(p); } for (const x of l.slice(0, -NIGHTS)) await y.safe.del(x); const at = this.at(company, "pages/"); for (const x of await y.safe.list(at)) if (!used.has(x.slice(at.length))) await y.safe.del(x); }

  private async trying(k: Kept, t: Trying): Promise<void> {
    const y = this.y, raw = t.list ? await y.safe.get(t.list) : null; need(raw, "rescue_none"); const l = unpack(raw!) as List, it = l.items[t.i]; if (!it) { const wrong = t.wrong, tried: Tried = { at: y.now(), copy: l.at, ok: !wrong.length, boxes: t.boxes, emails: t.emails, files: t.files, took: y.now() - t.began, wrong }; if (!l.items.some((i) => i.room === "COMPANY")) { tried.ok = false; wrong.push({ name: l.company, why: "rescue_no_company" }); } k.tried = tried; k.trying = null; await y.room("wipe"); await y.tell(k.company, { copied: k.copied, tried, wrong: "" }); return; }
    try {
      await y.room("begin", it.first); for (const p of it.pages) { const b = await y.safe.get(this.at(l.company, `pages/${p}`)); need(b, "rescue_missing", p); const rows = unpack(b!) as Page["rows"]; await y.room("load", rows); }
      // what was put back is read again from the start: the same marks, in the same order
      let after: After | null = null, n = 0; for (;;) { const g = await y.room("page", after, true, 0) as Page; need(g.hash === it.pages[n++], "rescue_differs", String(n)); if (!g.next) break; after = g.next; } need(n === it.pages.length, "rescue_short", String(n)); await y.room("finish", it.last);
      const s = await y.room("look", it.room, it.name) as Look; if (it.room === "MAILBOX") { t.boxes++; t.emails += s.emails; need(s.emails === (it.rows["messages"] ?? 0), "rescue_count", String(s.emails)); } for (const f of s.keys) { const b = await y.safe.get(f); need(b, "rescue_file", f); if (s.mail) need(readMail(b!).from.length, "rescue_unread", f); t.files++; }
    } catch (e) { t.wrong.push({ name: it.name, why: e instanceof Error ? e.message.slice(0, 200) : String(e) }); } await y.room("wipe"); t.i++;
  }
}
/** What stands in a database that was put back, seen with the same program that works with it every day. */
export interface Look { emails: number; keys: string[]; mail: boolean }
export function look(room: Room, name: string, s: Sql): Look {
  if (room === "MAILBOX") { const m = new Mailbox(s, name.split("/")[1]!); m.list("inbox", { limit: 50 }); m.counts(); const l = s.all<{ raw: string }>("SELECT raw FROM messages WHERE raw <> '' ORDER BY rowid").map((r) => r.raw), step = Math.max(1, Math.floor(l.length / 20)); return { emails: one<{ n: number }>(s, "SELECT count(*) n FROM messages")!.n, keys: [...new Set([...l.filter((_x, i) => i % step === 0).slice(0, 20), ...l.slice(-20)])], mail: true }; }
  if (room === "COMPANY") { const c = new GroupCompany(s, name); need(c.mailboxes().length && c.admins().length && c.domains().length, "rescue_empty", name); c.products(); }
  if (room === "SIGNIN") { new SignIn(s, { site: "https://none.invalid", app: "Mail" } as ConstructorParameters<typeof SignIn>[1]); need(one<{ n: number }>(s, "SELECT count(*) n FROM logins")!.n, "rescue_empty", name); } return { emails: 0, keys: [], mail: false };
}
