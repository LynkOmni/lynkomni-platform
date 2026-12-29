/** Booking pages: a person outside chooses a free time from a link, and it stands in both calendars. The page tells a stranger which times are free and never why the others aren't.
 * What a stranger types never goes out in an email of ours: their answers stay here, and a name that holds a link is refused, so nobody can send words of their own under our name. */
import { mustBe as need } from "./deeds.js"; import { one, shape, type Row, type Sql } from "./store.js"; import { randomName } from "./bytes.js"; import { isAddress, plain } from "./address.js"; import { httpsIn } from "./ics.js";
import { DAY, MINUTE, wallOf, zoneOk } from "./when.js"; import type { Open } from "./suits.js";

export const MOST_BOOK_ASKS = 10, MOST_BOOK_WITH = 10, /** Of one address, still to come. */ MOST_EACH = 3, /** In one mailbox in a day; of one network in a day. */ MOST_BOOKED = 200, MOST_NET = 20;
export type BookWhere = "link" | "place" | "phone";
/** What an email about a booking says. The app sends the words of the owner's language along; these are the ones without. {x} the page, {d} the time, {p} the person who booked, {y} the owner. */
export interface BookSay { fixed: string; moved: string; off: string; soon: string; with: string; change: string; gone: string; again: string; got: string; got_moved: string; got_off: string; phone: string; call: string }
export const BOOK_SAY: BookSay = { fixed: "Booked: {x}, {d}", moved: "New time: {x}, {d}", off: "Called off: {x}, {d}", soon: "Soon: {x}, {d}", with: "With {y}", change: "Move it or call it off:", gone: "This is called off. There is nothing more to do.", again: "Choose another time:", got: "{p} booked: {x}, {d}", got_moved: "{p} chose another time: {x}, {d}", got_off: "{p} called off: {x}, {d}", phone: "Phone", call: "{y} calls you at {n}." };
export interface BookAsk { text: string; must: boolean }
/** What the owner sets. */
export interface BookPage extends Open { name: string; words: string; where: BookWhere; /** The address of the place, or of the video call. */ place: string; asks: BookAsk[]; cal: string; /** Hours before it that the person who booked is reminded; 0 is never. */ remind: number; /** Colleagues who have to be free as well: their mailboxes. */ along: string[]; /** An email to the owner for each booking. */ tell: boolean; on: boolean; say?: Partial<BookSay>; tongue?: string }
export interface BookRow extends BookPage { id: string; link: string; made: number; /** Bookings still to come. */ coming: number }
/** What a stranger sees before they choose. */
export interface BookSeen { name: string; words: string; minutes: number; where: BookWhere; place: string; asks: BookAsk[]; zone: string; ahead: number; from: string }
export interface Booked { link: string; page: string; event: string; uid: string; start: number; end: number; name: string; address: string; phone: string; said: string[]; asks: string[]; at: number; zone: string; /** Off: called off by either side. */ off: boolean }
/** Where an event stands in the calendar now, or null when it is gone. */
export type WhenOf = (event: string) => { start: number; end: number } | null;

const text = (s: unknown, most: number, lines = false): string => typeof s === "string" ? s.replace(/\r\n?/g, "\n").replace(lines ? /[\x00-\x09\x0b-\x1f\x7f]+/g : /[\x00-\x1f\x7f]+/g, " ").trim().slice(0, most) : "", whole = (n: unknown, a: number, b: number): boolean => Number.isInteger(n) && (n as number) >= a && (n as number) <= b;
/** A name of a person: no link and no address in it, whatever it is written with. */
const linkish = (s: string): boolean => /:\/\/|www\.|@|\/|[\p{L}\p{N}]\.\p{L}{2,}/iu.test(s.normalize("NFKC"));
export function bookPage(v: unknown): BookPage {
  const x = (v ?? {}) as Partial<BookPage>, name = text(x.name, 100), where = x.where as BookWhere, place = text(x.place, 1000), week = x.week; need(name, "name_missing"); need(["link", "place", "phone"].includes(where), "asked_wrong", "where"); need(where === "phone" || place, where === "link" ? "book_link_missing" : "book_place_missing"); need(where !== "link" || httpsIn(place), "book_link_missing");
  need(Array.isArray(week) && week.length === 7 && week.every((d) => Array.isArray(d) && d.length <= 6 && d.every((s) => Array.isArray(s) && whole(s[0], 0, 1435) && whole(s[1], s[0] + 5, 1440))), "hours_wrong"); const days = week!.map((d) => d.map(([a, b]): [number, number] => [a, b]).sort((a, b) => a[0] - b[0])); need(days.every((d) => d.every((s, n) => !n || s[0] >= d[n - 1]![1])), "book_hours_twice"); need(days.some((d) => d.some((s) => s[1] - s[0] >= Number(x.minutes))), "book_never_open");
  need(whole(x.minutes, 5, 720), "book_minutes_wrong"); need(whole(x.gap, 0, 240) && whole(x.notice, 0, 60 * 24 * 60) && whole(x.ahead, 1, 365) && whole(x.most, 0, 100) && whole(x.remind, 0, 24 * 14), "asked_wrong", "page"); need(x.notice! < x.ahead! * 1440, "book_never_open"); need(typeof x.zone === "string" && zoneOk(x.zone), "zone_unknown", String(x.zone).slice(0, 60));
  const asks = (Array.isArray(x.asks) ? x.asks : []).map((a) => ({ text: text(a?.text, 200), must: a?.must === true })).filter((a) => a.text), along = [...new Set((Array.isArray(x.along) ? x.along : []).map(String))]; need(asks.length <= MOST_BOOK_ASKS, "too_many"); need(along.length <= MOST_BOOK_WITH, "too_many_people"); const say: Partial<BookSay> = {}; for (const k of Object.keys(BOOK_SAY) as (keyof BookSay)[]) { const w = (x.say as Record<string, unknown> | undefined)?.[k]; if (typeof w === "string" && w.length <= 300) say[k] = text(w, 300); } const tongue = text(x.tongue, 20);
  return { name, words: text(x.words, 1000, true), where, place: where === "link" ? httpsIn(place) : where === "place" ? place : "", week: days, zone: x.zone!, minutes: x.minutes!, gap: x.gap!, notice: x.notice!, ahead: x.ahead!, most: x.most!, asks, cal: text(x.cal, 60) || "main", remind: x.remind!, along, tell: x.tell !== false, on: x.on !== false, say, ...(/^[a-z]{2,3}(-[a-z0-9]+)*$/i.test(tongue) ? { tongue } : {}) };
}
/** What the stranger filled in, held against the questions of the page. */
export function bookWho(p: BookPage, v: unknown): { name: string; address: string; phone: string; said: string[] } {
  const x = (v ?? {}) as Record<string, unknown>, name = text(x["name"], 60), address = plain(text(x["address"], 320)), phone = text(x["phone"], 40), said = p.asks.map((_a, n) => text((x["said"] as unknown[] | undefined)?.[n], 2000, true)); need(name, "book_name_missing"); need(!linkish(name), "book_name_link"); need(isAddress(address), "address_wrong", address.slice(0, 100)); need(p.where !== "phone" || phone.replace(/\D/g, "").length >= 5 && /^[\p{N} +().\-/]+$/u.test(phone), "book_phone_missing"); const lacks = p.asks.findIndex((a, n) => a.must && !said[n]); need(lacks < 0, "book_ask_missing", p.asks[lacks]?.text ?? ""); return { name, address, phone: p.where === "phone" ? phone : "", said };
}
const fill = (s: string, x: Record<string, string>): string => s.replace(/\{(\w)\}/g, (a, k: string) => x[k] ?? a);
export const bookDay = (at: number, zone: string, tongue = "en"): string => `${new Date(at).toLocaleString(tongue, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: zone })}`;
export type BookNews = "fixed" | "moved" | "off" | "soon";
/** An email to the person who booked. `home` makes the address of a link. */
export function bookLetter(what: BookNews, p: BookPage, b: Booked, owner: string, link: (kind: "booked" | "book") => string): { subject: string; text: string } {
  const s = { ...BOOK_SAY, ...p.say }, d = bookDay(b.start, b.zone, p.tongue), x = { x: p.name, d, p: b.name, y: owner, n: b.phone }, zone = ` (${b.zone.replace(/_/g, " ")})`; return { subject: fill(s[what], x), text: what === "off" ? [`${p.name}\n${d}${zone}`, s.gone, `${s.again}\n${link("book")}`].join("\n\n") : [`${p.name}\n${d}${zone}\n${fill(s.with, x)}`, p.where === "phone" ? fill(s.call, x) : p.place, `${s.change}\n${link("booked")}`].filter(Boolean).join("\n\n") };
}
/** An email to the owner, with what the person answered. */
export function bookedLetter(what: "fixed" | "moved" | "off", p: BookPage, b: Booked): { subject: string; text: string } {
  const s = { ...BOOK_SAY, ...p.say }, d = bookDay(b.start, p.zone, p.tongue), x = { x: p.name, d, p: b.name }; return { subject: fill(what === "fixed" ? s.got : what === "moved" ? s.got_moved : s.got_off, x), text: [`${p.name}\n${d}`, `${b.name}\n${b.address}${b.phone ? `\n${s.phone}: ${b.phone}` : ""}`, ...b.asks.map((q, n) => b.said[n] ? `${q}\n${b.said[n]}` : "").filter(Boolean)].join("\n\n") };
}

export class Books {
  constructor(private s: Sql) {
    shape(s, "books", [["CREATE TABLE book_pages (id TEXT PRIMARY KEY, link TEXT NOT NULL UNIQUE, data TEXT NOT NULL, made INTEGER NOT NULL, who TEXT NOT NULL, gone INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE booked (link TEXT PRIMARY KEY, page TEXT NOT NULL, key TEXT NOT NULL, event TEXT NOT NULL, uid TEXT NOT NULL, start INTEGER NOT NULL, stop INTEGER NOT NULL, address TEXT NOT NULL, data TEXT NOT NULL, net TEXT NOT NULL, at INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0)", "CREATE UNIQUE INDEX booked_key ON booked (page, key)", "CREATE INDEX booked_page ON booked (page, stop)", "CREATE INDEX booked_at ON booked (at)", "CREATE INDEX booked_event ON booked (event)"]]);
  }
  private rowOf = (r: Row): BookPage & { id: string; link: string; made: number; who: string } => ({ ...JSON.parse(r["data"] as string) as BookPage, id: r["id"] as string, link: r["link"] as string, made: r["made"] as number, who: r["who"] as string });
  private asOf = (r: Row): Booked => ({ link: r["link"] as string, page: r["page"] as string, event: r["event"] as string, uid: r["uid"] as string, start: r["start"] as number, end: r["stop"] as number, address: r["address"] as string, at: r["at"] as number, off: r["off"] === 1, ...JSON.parse(r["data"] as string) as Pick<Booked, "name" | "phone" | "said" | "asks" | "zone"> });
  // ---- the owner's side ----------------------------------------------------------------------------------------------------------------
  pages(when: WhenOf, now: number): BookRow[] { return this.s.all<Row>("SELECT * FROM book_pages WHERE gone = 0 ORDER BY made, id").map((r) => { const { who: _w, ...p } = this.rowOf(r); return { ...p, coming: this.coming(p.id, when, now).length }; }); }
  save(p: BookPage, x: { id: string; who: string; now: number; most: number | null }): { id: string; link: string } {
    if (x.id) { const r = one<Row>(this.s, "SELECT * FROM book_pages WHERE id = ? AND gone = 0", x.id); need(r, "book_unknown", x.id); this.s.run("UPDATE book_pages SET data = ?, who = ? WHERE id = ?", JSON.stringify(p), x.who, x.id); return { id: x.id, link: r!["link"] as string }; }
    const n = one<{ n: number }>(this.s, "SELECT count(*) n FROM book_pages WHERE gone = 0")!.n; need(x.most === null || n < x.most, "book_pages_full", String(x.most)); need(n < 500, "too_many"); const id = randomName(8), link = randomName(); this.s.run("INSERT INTO book_pages (id, link, data, made, who) VALUES (?, ?, ?, ?, ?)", id, link, JSON.stringify(p), x.now, x.who); return { id, link };
  }
  /** The page is gone; what was booked stays in the calendars, and whoever booked can still call it off. */
  drop(id: string): void { need(this.s.run("UPDATE book_pages SET gone = 1 WHERE id = ? AND gone = 0", id), "book_unknown", id); }
  // ---- the page itself -----------------------------------------------------------------------------------------------------------------
  /** The page behind its own link, while it is open. When the plan became smaller, the oldest pages stay. */
  at(link: string, most: number | null): (BookPage & { id: string; link: string; who: string }) | null { const l = this.s.all<Row>("SELECT * FROM book_pages WHERE gone = 0 ORDER BY made, id"), n = l.findIndex((r) => r["link"] === link); if (n < 0 || most !== null && n >= most) return null; const p = this.rowOf(l[n]!); return p.on ? p : null; }
  pageOf(b: Booked): (BookPage & { id: string; link: string; who: string; gone: boolean }) { const r = one<Row>(this.s, "SELECT * FROM book_pages WHERE id = ?", b.page)!; return { ...this.rowOf(r), gone: r["gone"] === 1 }; }
  /** A booking as it stands now: the owner may have moved it or taken it out of the calendar. */
  one(link: string, when: WhenOf): Booked | null { const r = one<Row>(this.s, "SELECT * FROM booked WHERE link = ?", link); return r ? this.fresh(this.asOf(r), when) : null; }
  ofEvent(event: string, when: WhenOf): Booked | null { const r = one<Row>(this.s, "SELECT * FROM booked WHERE event = ? AND off = 0", event); return r ? this.fresh(this.asOf(r), when) : null; }
  private fresh(b: Booked, when: WhenOf): Booked { if (b.off) return b; const w = when(b.event); if (!w) return { ...b, off: true }; if (w.start !== b.start || w.end !== b.end) this.s.run("UPDATE booked SET start = ?, stop = ? WHERE link = ?", w.start, w.end, b.link); return { ...b, start: w.start, end: w.end }; }
  coming(page: string, when: WhenOf, now: number): Booked[] { return this.s.all<Row>("SELECT * FROM booked WHERE page = ? AND off = 0 AND (stop > ? OR at > ?) ORDER BY start LIMIT 5000", page, now - 366 * DAY, now - 366 * DAY).map((r) => this.fresh(this.asOf(r), when)).filter((b) => !b.off && b.end > now).sort((a, b) => a.start - b.start); }
  /** How many are booked on each day, by the owner's wall. */
  days(page: string, zone: string, when: WhenOf, now: number, but = ""): Map<number, number> { const m = new Map<number, number>(); for (const b of this.coming(page, when, now - DAY)) if (b.link !== but) { const d = Math.floor(wallOf(b.start, zone) / DAY) * DAY; m.set(d, (m.get(d) ?? 0) + 1); } return m; }
  /** The same press twice is one booking. */
  same(page: string, key: string, when: WhenOf): Booked | null { const r = one<Row>(this.s, "SELECT * FROM booked WHERE page = ? AND key = ?", page, key); return r ? this.fresh(this.asOf(r), when) : null; }
  mayBook(page: string, address: string, net: string, when: WhenOf, now: number): void {
    need(this.coming(page, when, now).filter((b) => b.address === address).length < MOST_EACH, "book_each", String(MOST_EACH)); const n = (q: string, ...a: (string | number)[]): number => one<{ n: number }>(this.s, `SELECT count(*) n FROM booked WHERE at > ? ${q}`, now - DAY, ...a)!.n; need(n("") < MOST_BOOKED && (!net || n("AND net = ?", net) < MOST_NET), "book_busy");
  }
  put(b: Omit<Booked, "link" | "off">, x: { key: string; net: string }): Booked { const link = randomName(); this.s.run("INSERT INTO booked (link, page, key, event, uid, start, stop, address, data, net, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", link, b.page, x.key, b.event, b.uid, b.start, b.end, b.address, JSON.stringify({ name: b.name, phone: b.phone, said: b.said, asks: b.asks, zone: b.zone }), x.net, b.at); return { ...b, link, off: false }; }
  move(link: string, event: string, start: number, end: number): void { this.s.run("UPDATE booked SET event = ?, start = ?, stop = ? WHERE link = ?", event, start, end, link); }
  uid(link: string, uid: string): void { this.s.run("UPDATE booked SET uid = ? WHERE link = ?", uid, link); }
  off(link: string): void { this.s.run("UPDATE booked SET off = 1 WHERE link = ?", link); }
  /** A year after it, nothing is kept of who booked. */
  tidy(now: number): void { this.s.run("DELETE FROM booked WHERE stop < ? AND at < ?", now - 365 * DAY, now - 365 * DAY); this.s.run("DELETE FROM book_pages WHERE gone = 1 AND NOT EXISTS (SELECT 1 FROM booked WHERE page = book_pages.id)"); }
}
/** When the reminder goes out, or 0 when there is no time left for one. */
export const soonAt = (p: BookPage, start: number, now: number): number => { const at = start - p.remind * 60 * MINUTE; return p.remind && at > now + 60 * MINUTE ? at : 0; };
