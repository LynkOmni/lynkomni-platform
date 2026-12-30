/** The calendar of a mailbox: its events, the ones that come back, the people invited and what they answered, and when to be reminded.
 * A clock time stays what it was on the wall when the clocks change, and one time of a series can differ from the others without losing them. */
import type { Lent } from "./doors.js"; import { one, ordered, shape, type Row, type Sql } from "./store.js";
import { domainOf, isAddress, plain, type Person } from "./address.js";
import { MailError } from "./company.js";
import { randomName } from "./bytes.js";
import { MOST_EVENTS, MOST_GUESTS, MOST_REMIND, httpsIn, type Guest, type Happening, type IcsFile, type Method, type Says } from "./ics.js";
import { hoursOf, type RoomName, type RoomUse } from "./meet.js"; import { HOURS, joined, type Hours, type Taken } from "./suits.js";
import { between, DAY, lastOf, MINUTE, momentOf, readRepeat, times, wallOf, writeRepeat, zoneOk } from "./when.js";

export interface Cal { id: string; name: string; colour: string; main: boolean }
/** What a person fills in. start and end are wall times in `zone`. */
export interface Plan { title: string; place: string; notes: string; link: string; day: boolean; start: number; end: number; zone: string; repeat: string; free: boolean; secret: boolean; remind: number[]; guests: { address: string; name: string; may?: boolean }[]; /** The rooms of the company it takes. */ rooms?: RoomName[] }
/** One time of an event, ready to be shown. For whole days start and end are the days themselves; else they are moments. */
export interface Show { id: string; cal: string; uid: string; /** Which time of a series this is, or null. */ at: number | null; title: string; place: string; link: string; day: boolean; start: number; end: number; wall: number; zone: string; repeats: boolean; odd: boolean; by: Person | null; guests: number; mine: Says | ""; state: Happening["state"]; free: boolean; secret: boolean; remind: number[]; family: string; rooms?: RoomName[] }
export interface Whole extends Show { notes: string; repeat: string; people: Guest[]; /** We are the ones who invited, or it is ours alone. */ ours: boolean; wallEnd: number; /** Somebody took this time on a booking page, and what they answered. */ booked?: { name: string; address: string; phone: string; asks: string[]; said: string[] } }
export type Scope = "one" | "on" | "all";
/** A letter that has to go: to whom, what it says to their calendar. */
export interface Word { method: Method; to: Person[]; events: Happening[] }
export interface Changed { id: string; undo: string; words: Word[] }
/** What stands in an email with an invitation, held against this calendar. */
export interface Invited { method: Method | ""; event: Happening; more: number; /** new: not here yet; here: in the calendar as it stands; old: a later version is here; off: it was called off; doubt: whoever sent this is not the one who invited. */ how: "new" | "here" | "old" | "off" | "doubt"; id: string; mine: Says | ""; /** This mailbox was invited itself. */ asked: string; /** What we already have at that time. */ clash: { title: string; start: number; end: number }[]; start: number; end: number; who: string }
export interface Ring { id: string; at: number | null; start: number; minutes: number; title: string }

const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
const SHAPE = [[
  "CREATE TABLE cals (id TEXT PRIMARY KEY, name TEXT NOT NULL, colour TEXT NOT NULL DEFAULT '', main INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL)",
  "CREATE TABLE happens (id TEXT PRIMARY KEY, cal TEXT NOT NULL, uid TEXT NOT NULL, of INTEGER, first INTEGER NOT NULL, last INTEGER, data TEXT NOT NULL, mine TEXT NOT NULL DEFAULT '', family TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', changed INTEGER NOT NULL)",
  "CREATE UNIQUE INDEX happens_uid ON happens (uid, coalesce(of, -1))", "CREATE INDEX happens_time ON happens (first, last)", "CREATE INDEX happens_cal ON happens (cal)",
  "CREATE TABLE rings (id TEXT PRIMARY KEY, due INTEGER NOT NULL, at INTEGER, start INTEGER NOT NULL, minutes INTEGER NOT NULL)", "CREATE INDEX rings_due ON rings (due)",
  "CREATE TABLE cal_undo (token TEXT NOT NULL, at INTEGER NOT NULL, uid TEXT NOT NULL, rows TEXT NOT NULL)", "CREATE TABLE cal_about (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
]];
export const MOST_CALS = 100, COLOURS = ["blue", "green", "red", "amber", "violet", "teal", "pink", "grey"] as const;
const text = (s: unknown, most: number, lines = false): string => typeof s === "string" ? s.replace(/\r\n?/g, "\n").replace(lines ? /[\x00-\x09\x0b-\x1f\x7f]+/g : /[\x00-\x1f\x7f]+/g, " ").trim().slice(0, most) : "";
interface Kept { id: string; cal: string; uid: string; of: number | null; first: number; last: number | null; data: Happening; mine: Says | ""; family: string }

export class Diary {
  constructor(private s: Sql) { shape(s, "diary", SHAPE); }
  // ---- calendars and the clock ---------------------------------------------------------------------------------------------------------
  /** The zone this person lives in, as their device last said. */
  get home(): string { return one<{ v: string }>(this.s, "SELECT v FROM cal_about WHERE k = 'zone'")?.v ?? "UTC"; }
  setHome(zone: string, now: number): void { need(zoneOk(zone), "zone_unknown", zone); if (zone === this.home) return; this.s.tx(() => { this.s.run("INSERT INTO cal_about (k, v) VALUES ('zone', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", zone); for (const r of this.s.all<Row>("SELECT * FROM happens WHERE last IS NULL OR last > ?", now - 2 * DAY)) if ((JSON.parse(r["data"] as string) as Happening).day) this.ringFor(this.kept(r), now); }); }
  /** Which invitations go into the calendar by themselves, waiting for an answer: those of people we know, all, or none. */
  get takes(): "known" | "all" | "none" { return (one<{ v: string }>(this.s, "SELECT v FROM cal_about WHERE k = 'takes'")?.v ?? "known") as "known"; }
  setTakes(v: "known" | "all" | "none"): void { this.s.run("INSERT INTO cal_about (k, v) VALUES ('takes', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", v); }
  cals(now = 0): Cal[] { if (!one(this.s, "SELECT 1 FROM cals")) this.s.run("INSERT INTO cals (id, name, colour, main, made) VALUES ('main', '', 'blue', 1, ?)", now); return this.s.all<Row>("SELECT * FROM cals ORDER BY id").sort((a, b) => Number(b["main"]) - Number(a["main"]) || ordered("name")(a as { name: string }, b as { name: string })).map((r) => ({ id: r["id"] as string, name: r["name"] as string, colour: r["colour"] as string, main: r["main"] === 1 })); }
  saveCal(x: { name?: string; colour?: string }, now: number, id = ""): string {
    const all = this.cals(now), name = x.name === undefined ? undefined : text(x.name, 100); if (x.colour !== undefined) need((COLOURS as readonly string[]).includes(x.colour), "colour_wrong"); if (id) { const c = all.find((y) => y.id === id); need(c, "calendar_unknown", id); need(c!.main || name === undefined || name, "name_missing"); this.s.run("UPDATE cals SET name = ?, colour = ? WHERE id = ?", name ?? c!.name, x.colour ?? c!.colour, id); return id; }
    need(name, "name_missing"); need(all.length < MOST_CALS, "too_many"); need(!all.some((y) => y.name.toLowerCase() === name!.toLowerCase()), "name_taken"); const made = randomName(6); this.s.run("INSERT INTO cals (id, name, colour, made) VALUES (?, ?, ?, ?)", made, name!, x.colour ?? COLOURS[all.length % COLOURS.length]!, now); return made;
  }
  /** A calendar with everything in it. The main one stays. */
  dropCal(id: string, now: number): string { const c = this.cals(now).find((x) => x.id === id); need(c, "calendar_unknown", id); need(!c!.main, "calendar_main"); return this.s.tx(() => { const token = randomName(8); for (const { uid } of this.s.all<{ uid: string }>("SELECT DISTINCT uid FROM happens WHERE cal = ?", id)) { this.remember(token, uid, now); this.wipe(uid); } this.s.run("INSERT INTO cal_undo (token, at, uid, rows) VALUES (?, ?, '', ?)", token, now, JSON.stringify(c)); this.s.run("DELETE FROM cals WHERE id = ?", id); return token; }); }

  // ---- keeping -------------------------------------------------------------------------------------------------------------------------
  private kept = (r: Row): Kept => ({ id: r["id"] as string, cal: r["cal"] as string, uid: r["uid"] as string, of: r["of"] as number | null, first: r["first"] as number, last: r["last"] as number | null, data: JSON.parse(r["data"] as string) as Happening, mine: r["mine"] as Says | "", family: r["family"] as string });
  private row(id: string): Kept { const r = one<Row>(this.s, "SELECT * FROM happens WHERE id = ?", id); need(r, "event_unknown", id); return this.kept(r!); }
  private of(uid: string): Kept[] { return this.s.all<Row>("SELECT * FROM happens WHERE uid = ? ORDER BY of IS NOT NULL, of", uid).map(this.kept); }
  private wipe(uid: string): void { this.s.run("DELETE FROM rings WHERE id IN (SELECT id FROM happens WHERE uid = ?)", uid); this.s.run("DELETE FROM happens WHERE uid = ?", uid); }
  private zone = (e: Happening): string => e.day ? this.home : e.zone;
  private put(k: Omit<Kept, "first" | "last">, who: string, now: number): void {
    const e = k.data, z = this.zone(e), r = e.repeat ? readRepeat(e.repeat, e.day ? "UTC" : e.zone) : null, long = e.end - e.start, last = lastOf(e.start, r), end = last === null ? null : momentOf(Math.max(last, ...e.also) + long, z), first = momentOf(Math.min(e.start, ...e.also), z);
    this.s.run("INSERT INTO happens (id, cal, uid, of, first, last, data, mine, family, who, changed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET cal = excluded.cal, uid = excluded.uid, of = excluded.of, first = excluded.first, last = excluded.last, data = excluded.data, mine = excluded.mine, family = excluded.family, who = excluded.who, changed = excluded.changed", k.id, k.cal, k.uid, e.of, first, end, JSON.stringify(e), k.mine, k.family, who, now); this.ringFor({ ...k, of: e.of, first, last: end }, now);
  }
  /** Writes down how an event stood, so a change can be taken back whole. */
  private remember(token: string, uid: string, now: number): void { if (!one(this.s, "SELECT 1 FROM cal_undo WHERE token = ? AND uid = ?", token, uid)) this.s.run("INSERT INTO cal_undo (token, at, uid, rows) VALUES (?, ?, ?, ?)", token, now, uid, JSON.stringify(this.of(uid))); }
  undo(token: string, now: number): number {
    return this.s.tx(() => { const l = this.s.all<{ uid: string; rows: string }>("SELECT uid, rows FROM cal_undo WHERE token = ? AND at >= ?", token, now - 30 * MINUTE); need(l.length, "undo_over"); for (const x of l) if (!x.uid) { const c = JSON.parse(x.rows) as Cal; this.s.run("INSERT OR IGNORE INTO cals (id, name, colour, main, made) VALUES (?, ?, ?, 0, ?)", c.id, c.name, c.colour, now); } for (const x of l) if (x.uid && x.uid !== "*") { this.wipe(x.uid); for (const k of JSON.parse(x.rows) as Kept[]) this.put(k, "", now); } this.s.run("DELETE FROM cal_undo WHERE token = ?", token); return l.length; });
  }

  // ---- finding a time ------------------------------------------------------------------------------------------------------------------
  private about<T>(k: string, or: T): T { const r = one<{ v: string }>(this.s, "SELECT v FROM cal_about WHERE k = ?", k); return r ? JSON.parse(r.v) as T : or; }
  /** The hours this person works, and whether colleagues may see when they are busy. Never what for. */
  get hours(): { hours: Hours; seen: boolean } { return this.about("hours", { hours: HOURS, seen: true }); }
  setHours(hours: unknown, seen: boolean): void { this.s.run("INSERT INTO cal_about (k, v) VALUES ('hours', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", JSON.stringify({ hours: hoursOf(hours), seen })); }
  /** When this mailbox is taken: what still counts as busy, said yes to or not answered yet. `but`: an event that is being moved. */
  /** The meetings with somebody outside, for the deal room of the person whose calendar this is: never a secret one, a word of its notes or a colleague. */
  lent(from: number, to: number, ours: string[], most: number): Lent[] {
    const z = this.home, out: Lent[] = []; for (const e of this.range(from, to)) { if (e.secret || out.length >= most) continue; const k = this.row(e.id), people = [...new Set(k.data.guests.map((g) => plain(g.address)).filter((a) => !ours.includes(domainOf(a))))].slice(0, 50); if (!people.length) continue;
      const at = e.day ? momentOf(e.start, z) : e.start, end = e.day ? momentOf(e.end, z) : e.end; out.push({ uid: e.repeats && e.at !== null ? `${e.uid}/${e.at}` : e.uid, seq: k.data.seq, subject: e.title, at, minutes: Math.min(1440, Math.round((end - at) / 60_000)), people, cancelled: e.state === "off" }); } return out;
  }
  taken(from: number, to: number, but = ""): Taken[] { const z = this.home; return joined(this.range(from, to).filter((e) => !e.free && e.state !== "off" && e.mine !== "no" && e.uid !== but && e.end > e.start).map((e): Taken => { const a = e.day ? momentOf(e.start, z) : e.start, b = e.day ? momentOf(e.end, z) : e.end; return e.state === "maybe" || e.mine === "maybe" || e.mine === "none" ? [a, b, 1] : [a, b]; })); }
  /** The events a change touched. */
  touched(token: string): string[] { return this.s.all<{ uid: string }>("SELECT uid FROM cal_undo WHERE token = ? AND uid != '' AND uid != '*'", token).map((r) => r.uid); }
  /** What this event takes of the company's rooms, as it stands now. */
  roomsOf(uid: string): RoomUse[] { const l = this.of(uid), own = l.filter((k) => k.of !== null).map((k) => k.of!); return l.filter((k) => k.data.rooms?.length && !k.mine && k.data.state !== "off").map((k) => { const e = k.data; return { rooms: e.rooms!.map((r) => r.id), start: e.start, end: e.end, zone: this.zone(e), day: e.day, repeat: e.repeat, but: k.of === null ? [...e.but, ...own] : [], also: e.also }; }); }
  /** The event no longer has this room, or none at all: it was given to somebody else, or taken away. */
  noRoom(uid: string, now: number, room = ""): string { const l = this.of(uid).filter((k) => k.data.rooms?.length); for (const k of l) this.put({ ...k, data: { ...k.data, rooms: room ? k.data.rooms!.filter((r) => r.id !== room) : [] } }, "", now); return l[0]?.data.title ?? ""; }

  /** The letters that went with a change, so taking it back calls them back too. */
  went(token: string, letters: string[], now: number): void { if (letters.length) this.s.run("INSERT INTO cal_undo (token, at, uid, rows) VALUES (?, ?, '*', ?)", token, now, JSON.stringify(letters)); }
  wentWith(token: string): string[] { const r = one<{ rows: string }>(this.s, "SELECT rows FROM cal_undo WHERE token = ? AND uid = '*'", token); return r ? JSON.parse(r.rows) as string[] : []; }

  // ---- looking -------------------------------------------------------------------------------------------------------------------------
  private show(k: Kept, wall: number, series: boolean): Show {
    const e = k.data, long = e.end - e.start, z = e.zone; return { id: k.id, cal: k.cal, uid: k.uid, at: series ? wall : e.of, title: e.title, place: e.place, link: e.link, day: e.day, start: e.day ? wall : momentOf(wall, z), end: e.day ? wall + long : momentOf(wall + long, z), wall, zone: z, repeats: series || e.of !== null, odd: e.odd, by: e.by, guests: e.guests.length, mine: k.mine, state: e.state, free: e.free, secret: e.secret, remind: e.remind, family: k.family, ...(e.rooms?.length ? { rooms: e.rooms } : {}) };
  }
  /** The times of one series between two moments, without the ones that were taken out or stand on their own. */
  private walls(k: Kept, from: number, to: number, own: Set<number>, most = 1000): number[] {
    const e = k.data, z = this.zone(e), r = e.repeat ? readRepeat(e.repeat, e.day ? "UTC" : e.zone) : null, a = wallOf(from, z) - (e.end - e.start), b = wallOf(to, z), but = new Set(e.but), l = [...between(e.start, r, a, b, most), ...e.also.filter((t) => t >= a && t < b)]; return [...new Set(l)].filter((t) => !but.has(t) && !own.has(t) && (e.day ? t + (e.end - e.start) > wallOf(from, z) && t < b : momentOf(t + (e.end - e.start), z) > from || (e.end === e.start && momentOf(t, z) >= from))).sort((x, y) => x - y);
  }
  /** Everything between two moments, sorted by time. */
  range(from: number, to: number, o: { cals?: string[]; most?: number } = {}): Show[] {
    need(to > from && to - from <= 800 * DAY, "asked_wrong", "to"); const rows = this.s.all<Row>("SELECT * FROM happens WHERE first < ? AND (last IS NULL OR last >= ?)", to + DAY, from - DAY).map(this.kept).filter((k) => !o.cals || o.cals.includes(k.cal)), out: Show[] = [], own = new Map<string, Set<number>>(); for (const { uid } of rows.filter((k) => k.data.repeat || k.data.also.length)) if (!own.has(uid)) own.set(uid, new Set(this.s.all<{ of: number }>("SELECT of FROM happens WHERE uid = ? AND of IS NOT NULL", uid).map((r) => r.of)));
    for (const k of rows) { const series = !!(k.data.repeat || k.data.also.length); for (const w of this.walls(k, from, to, k.of === null ? own.get(k.uid) ?? new Set() : new Set())) out.push(this.show(k, w, series)); } return out.sort((a, b) => a.start - b.start || Number(b.day) - Number(a.day) || a.title.localeCompare(b.title)).slice(0, o.most ?? 5000);
  }
  get(id: string, at: number | null = null): Whole { const k = this.row(id), e = k.data, wall = at ?? e.start; return { ...this.show(k, wall, !!(e.repeat || e.also.length)), notes: e.notes, repeat: e.repeat, people: e.guests, ours: !k.mine, wallEnd: wall + e.end - e.start }; }
  find(q: string, from: number, most = 50): Show[] { const w = q.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().trim(); if (!w) return []; const has = (s: string): boolean => s.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().includes(w), out: Show[] = []; for (const r of this.s.all<Row>("SELECT * FROM happens ORDER BY first DESC LIMIT 20000")) { const k = this.kept(r), e = k.data; if (!has(e.title) && !has(e.place) && !has(e.notes) && !e.guests.some((g) => has(g.name) || has(g.address))) continue; const series = !!(e.repeat || e.also.length), next = series ? this.walls(k, from, from + 400 * DAY, new Set(), 1)[0] : undefined; out.push(this.show(k, next ?? e.start, series)); if (out.length >= most) break; } return out; }

  // ---- writing -------------------------------------------------------------------------------------------------------------------------
  private plan(p: Plan): Pick<Happening, "title" | "place" | "notes" | "link" | "day" | "start" | "end" | "zone" | "repeat" | "free" | "secret" | "remind" | "rooms"> & { asked: Plan["guests"] } {
    need(Number.isSafeInteger(p.start) && Number.isSafeInteger(p.end) && p.end >= p.start && p.end - p.start <= 400 * DAY && Math.abs(p.start) < 8e12, "time_wrong"); const day = p.day === true; need(day ? p.start % DAY === 0 && p.end % DAY === 0 && p.end > p.start : zoneOk(p.zone), day ? "time_wrong" : "zone_unknown", p.zone); const r = p.repeat ? readRepeat(p.repeat, day ? "UTC" : p.zone) : null; need(!p.repeat || r, "repeat_wrong"); need(!r || r.until === null || r.until >= p.start, "repeat_ends_early");
    need(Array.isArray(p.remind) && p.remind.length <= MOST_REMIND && p.remind.every((m) => Number.isInteger(m) && m >= -1440 && m <= 60 * 24 * 60), "reminder_wrong"); need(Array.isArray(p.guests) && p.guests.length <= MOST_GUESTS, "too_many_people"); const rooms = (p.rooms ?? []).slice(0, 10); const asked: Plan["guests"] = []; for (const g of p.guests) { const a = plain(String(g.address)); need(isAddress(a), "address_wrong", String(g.address).slice(0, 100)); if (!asked.some((x) => x.address === a)) asked.push({ address: a, name: text(g.name, 200), ...(g.may ? { may: true } : {}) }); }
    return { title: text(p.title, 500), place: text(p.place, 1000), notes: text(p.notes, 20_000, true), link: httpsIn(text(p.link, 1500)), day, start: p.start, end: p.end, zone: day ? "" : p.zone, repeat: r ? writeRepeat(r, day ? "UTC" : p.zone, day) : "", free: p.free === true, secret: p.secret === true, remind: [...new Set(p.remind)].sort((a, b) => a - b), rooms, asked };
  }
  /** What the invited have to hear when an event went from one state to another. */
  private tell(before: Happening | null, after: Happening): Word[] {
    if (!after.by) return []; const others = (e: Happening): Guest[] => e.guests.filter((g) => g.address !== after.by!.address), was = before ? others(before) : [], is = others(after), gone = was.filter((g) => !is.some((x) => x.address === g.address)), out: Word[] = [];
    if (gone.length) out.push({ method: "CANCEL", to: gone, events: [{ ...after, guests: gone, state: "off" }] }); const same = (e: Happening): string => JSON.stringify([e.title, e.place, e.notes, e.link, e.start, e.end, e.zone, e.day, e.repeat, e.but, e.also, e.state, (e.rooms ?? []).map((r) => r.id)]), fresh = is.filter((g) => !was.some((x) => x.address === g.address)); const to = before && same(before) === same(after) ? fresh : is; if (to.length) out.push({ method: "REQUEST", to, events: [after] }); return out;
  }
  add(p: Plan, x: { cal?: string; me: Person; who: string; now: number; host: string; family?: string }): Changed {
    const { asked, ...e } = this.plan(p), cal = x.cal || "main"; need(this.cals(x.now).some((c) => c.id === cal), "calendar_unknown", cal); need(one<{ n: number }>(this.s, "SELECT count(*) n FROM happens")!.n < MOST_EVENTS * 5, "too_many");
    const id = randomName(10), me = { address: plain(x.me.address), name: x.me.name }, guests: Guest[] = asked.filter((g) => g.address !== me.address).map((g) => ({ ...g, says: "none" })), data: Happening = { ...e, uid: `${randomName(16)}@${x.host}`, of: null, seq: 0, odd: false, but: [], also: [], by: guests.length ? me : null, guests: guests.length ? [{ ...me, says: "yes" }, ...guests] : [], state: "fixed" };
    return this.s.tx(() => { const undo = randomName(8); this.remember(undo, data.uid, x.now); this.put({ id, cal, uid: data.uid, of: null, data, mine: "", family: x.family ?? "" }, x.who, x.now); return { id, undo, words: this.tell(null, data) }; });
  }
  /** Changes an event. For one that comes back: only the time `at`, that one and all after it, or all of them. */
  change(id: string, p: Plan, x: { scope?: Scope; at?: number | null; cal?: string; me: Person; who: string; now: number; host: string }): Changed {
    const k = this.row(id), was = k.data, { asked, ...e } = this.plan(p), cal = x.cal || k.cal; need(this.cals(x.now).some((c) => c.id === cal), "calendar_unknown", cal);
    if (k.mine) { this.s.tx(() => { const l = this.of(k.uid); for (const y of l) this.put({ ...y, cal, data: y.id === id ? { ...y.data, remind: e.remind, free: e.free } : y.data }, x.who, x.now); }); return { id, undo: "", words: [] }; }     // somebody else's meeting: only what is ours in it
    const series = !!(was.repeat || was.also.length), scope: Scope = series ? x.scope ?? "all" : "all", at = x.at ?? was.start, me = { address: plain(x.me.address), name: x.me.name }; if (series && scope !== "all") need(this.isTime(k, at), "time_unknown");
    const people = (old: Guest[], moved: boolean, by: Person | null): { by: Person | null; guests: Guest[] } => { const l = asked.filter((g) => g.address !== (by ?? me).address); return l.length ? { by: by ?? me, guests: [{ ...(by ?? me), says: "yes" }, ...l.map((g): Guest => { const o = old.find((y) => y.address === g.address); return { ...g, says: o && !moved ? o.says : "none", ...(o?.room ? { room: true } : {}) }; })] } : { by: null, guests: [] }; };
    return this.s.tx(() => {
      const undo = randomName(8); this.remember(undo, k.uid, x.now); const words: Word[] = [], moved = (a: Happening, s: number, l: number): boolean => a.start !== s || a.end - a.start !== l || a.zone !== e.zone || a.day !== e.day;
      if (series && scope === "one") {
        const old = this.of(k.uid).find((y) => y.of === at), base: Happening = old?.data ?? { ...was, of: at, start: at, end: at + was.end - was.start, repeat: "", but: [], also: [] }, data: Happening = { ...base, ...e, repeat: "", of: at, seq: was.seq + 1, ...people(base.guests, moved(base, e.start, e.end - e.start), was.by) }, oid = old?.id ?? randomName(10); this.put({ id: oid, cal, uid: k.uid, of: at, data, mine: "", family: k.family }, x.who, x.now); this.ringFor(k, x.now); words.push(...this.tell(base, data)); return { id: oid, undo, words };
      }
      if (series && scope === "on" && at > this.firstOf(k)) {
        const cut = this.cut(k, at), shift = e.start - at, later = this.of(k.uid).filter((y) => y.of !== null && y.of >= at), uid = `${randomName(16)}@${x.host}`, nid = randomName(10), r = e.repeat ? readRepeat(e.repeat, e.day ? "UTC" : e.zone) : null, left = r?.count && e.repeat === was.repeat ? Math.max(1, r.count - this.countBefore(was, at)) : null, data: Happening = { ...was, ...e, uid, of: null, seq: 0, repeat: r && left ? writeRepeat({ ...r, count: left }, e.day ? "UTC" : e.zone, e.day) : e.repeat, but: was.but.filter((t) => t >= at).map((t) => t + shift), also: was.also.filter((t) => t >= at).map((t) => t + shift), ...people(was.guests, moved({ ...was, start: at, end: at + was.end - was.start }, e.start, e.end - e.start), was.by) };
        this.put({ ...k, cal, data: cut }, x.who, x.now); this.remember(undo, uid, x.now); this.put({ id: nid, cal, uid, of: null, data, mine: "", family: k.family }, x.who, x.now); for (const y of later) { if (e.repeat === was.repeat && !e.day === !was.day) this.put({ ...y, cal, uid, of: y.of! + shift, data: { ...y.data, uid, of: y.of! + shift } }, x.who, x.now); else { this.s.run("DELETE FROM rings WHERE id = ?", y.id); this.s.run("DELETE FROM happens WHERE id = ?", y.id); } }
        words.push(...this.tell(was, cut), ...this.tell(null, data)); return { id: nid, undo, words };
      }
      const shift = series ? e.start - at : 0, start = series ? was.start + shift : e.start, r = e.repeat && e.repeat === was.repeat && shift ? readRepeat(e.repeat, e.day ? "UTC" : e.zone)! : null; let repeat = e.repeat;                     // moved to another weekday: the rule goes along
      if (r && r.days.length === 1 && !r.days[0]!.nth && r.often === "week" && r.days[0]!.day === new Date(was.start).getUTCDay()) repeat = writeRepeat({ ...r, days: [{ day: new Date(start).getUTCDay(), nth: 0 }] }, e.day ? "UTC" : e.zone, e.day); const keeps = series && e.repeat === was.repeat && e.day === was.day;
      const data: Happening = { ...was, ...e, start, end: start + e.end - e.start, repeat, seq: was.seq + 1, but: keeps ? was.but.map((t) => t + shift) : [], also: keeps ? was.also.map((t) => t + shift) : [], state: "fixed", ...people(was.guests, moved(was, start, e.end - e.start), was.by) };
      for (const y of this.of(k.uid)) if (y.of !== null) { if (keeps) this.put({ ...y, cal, data: { ...y.data, of: y.of + shift, title: y.data.title === was.title ? e.title : y.data.title, seq: data.seq } }, x.who, x.now); else { this.s.run("DELETE FROM rings WHERE id = ?", y.id); this.s.run("DELETE FROM happens WHERE id = ?", y.id); } }
      this.put({ ...k, cal, data }, x.who, x.now); return { id, undo, words: this.tell(was, data) };
    });
  }
  private isTime(k: Kept, at: number): boolean { const e = k.data, r = e.repeat ? readRepeat(e.repeat, e.day ? "UTC" : e.zone) : null; return (e.also.includes(at) || between(e.start, r, at, at + 1).length > 0) && !e.but.includes(at); }
  private firstOf(k: Kept): number { const e = k.data, r = e.repeat ? readRepeat(e.repeat, e.day ? "UTC" : e.zone) : null; if (!r) return e.start; for (const t of times(e.start, r)) if (!e.but.includes(t)) return Math.min(t, e.but.includes(e.start) ? t : e.start); return e.start; }
  private countBefore(e: Happening, at: number): number { let n = 0; for (const t of times(e.start, readRepeat(e.repeat, e.day ? "UTC" : e.zone)!)) { if (t >= at) break; n++; } return n; }
  /** The same series, ending just before this time. */
  private cut(k: Kept, at: number): Happening { const e = k.data, z = e.day ? "UTC" : e.zone, r = e.repeat ? readRepeat(e.repeat, z) : null; return { ...e, seq: e.seq + 1, repeat: r ? writeRepeat({ ...r, count: null, until: e.day ? at - DAY : at - 1000 }, z, e.day) : "", but: e.but.filter((t) => t < at), also: e.also.filter((t) => t < at) }; }
  /** Takes an event away. The invited hear that it is off; when somebody else invited us, only our copy goes. */
  drop(id: string, x: { scope?: Scope; at?: number | null; who: string; now: number }): Changed {
    const k = this.row(id), was = k.data, series = !!(was.repeat || was.also.length), scope: Scope = series ? x.scope ?? "all" : "all", at = x.at ?? was.start, off = (e: Happening): Word[] => { const to = k.mine || !e.by ? [] : e.guests.filter((g) => g.address !== e.by!.address); return to.length ? [{ method: "CANCEL", to, events: [{ ...e, seq: e.seq + 1, state: "off" }] }] : []; };
    return this.s.tx(() => {
      const undo = randomName(8); this.remember(undo, k.uid, x.now); if (series && scope === "one") { need(this.isTime(k, at), "time_unknown"); this.put({ ...k, data: { ...was, seq: was.seq + 1, but: [...was.but, at] } }, x.who, x.now); return { id, undo, words: off({ ...was, of: at, start: at, end: at + was.end - was.start, repeat: "", but: [], also: [] }) }; }
      if (series && scope === "on" && at > this.firstOf(k)) { const c = this.cut(k, at); for (const y of this.of(k.uid)) if (y.of !== null && y.of >= at) { this.s.run("DELETE FROM rings WHERE id = ?", y.id); this.s.run("DELETE FROM happens WHERE id = ?", y.id); } this.put({ ...k, data: c }, x.who, x.now); return { id, undo, words: k.mine ? [] : this.tell(was, c) }; }
      if (k.of !== null) { const m = this.of(k.uid).find((y) => y.of === null); this.s.run("DELETE FROM rings WHERE id = ?", id); this.s.run("DELETE FROM happens WHERE id = ?", id); if (m) this.put({ ...m, data: { ...m.data, but: [...m.data.but, k.of] } }, x.who, x.now); return { id, undo, words: off(was) }; }
      this.wipe(k.uid); return { id, undo, words: off(was) };
    });
  }

  // ---- invitations ---------------------------------------------------------------------------------------------------------------------
  /** Whether an email may speak for this event: it was proven to come from the one who invited, or from the calendar service that writes for them. */
  private speaks(from: { address: string; reply: string; proven: boolean }, by: Person | null): boolean { return !!by && from.proven && (from.address === by.address || from.reply === by.address && /@google\.com$/.test(from.address)); }
  /** What the email's calendar file means here. Nothing is changed by looking. */
  look(f: IcsFile, x: { mine: string[]; from: { address: string; reply: string; proven: boolean } }): Invited | null {
    const e = f.events[0]; if (!e) return null; const mine = x.mine.map((a) => plain(a)), rows = this.of(e.uid), here = rows.find((k) => k.of === e.of) ?? (e.of !== null ? rows.find((k) => k.of === null) : undefined), asked = e.guests.find((g) => mine.includes(g.address))?.address ?? "", z = e.day ? this.home : e.zone, start = momentOf(e.start, z), end = momentOf(e.end, z), reply = f.method === "REPLY" || f.method === "COUNTER", guest = reply ? e.guests.find((g) => g.address === x.from.address) : undefined, ok = reply ? !!guest && x.from.proven : this.speaks(x.from, here?.data.by ?? e.by);
    const how: Invited["how"] = f.method === "CANCEL" || e.state === "off" ? here && !ok ? "doubt" : "off" : !here ? "new" : reply ? ok ? "here" : "doubt" : here.data.seq > e.seq ? "old" : !ok && JSON.stringify([here.data.start, here.data.end, here.data.place, here.data.title]) !== JSON.stringify([e.start, e.end, e.place, e.title]) ? "doubt" : "here";
    const clash = end > Date.UTC(2000, 0) && end - start < 3 * DAY && !e.day ? this.range(start, Math.max(end, start + MINUTE)).filter((s) => s.uid !== e.uid && !s.day && !s.free && s.state !== "off" && s.mine !== "no").slice(0, 3).map((s) => ({ title: s.title, start: s.start, end: s.end })) : []; return { method: f.method, event: e, more: f.events.length - 1, how, id: here?.id ?? "", mine: here?.mine ?? "", asked, clash, start, end, who: guest?.address ?? "" };
  }
  /** What an email brought: a new meeting, a change, an answer, the end of one. Only from whoever may say it. Returns what happened, or "" when nothing did. */
  take(family: string, f: IcsFile, x: { mine: string[]; from: { address: string; reply: string; proven: boolean }; known: boolean; now: number; /** The person pressed it. */ asked?: boolean }): string {
    const mine = x.mine.map((a) => plain(a)); let did = "";
    return this.s.tx(() => {
      for (const e of f.events.slice(0, 200)) {
        const rows = this.of(e.uid), master = rows.find((k) => k.of === null), here = rows.find((k) => k.of === e.of);
        if (f.method === "REPLY") {
          const g = e.guests.find((q) => q.address === x.from.address), k = here ?? master; if (!g || !x.from.proven || !k || k.mine || !k.data.guests.some((q) => q.address === g.address)) continue; const set = (l: Guest[]): Guest[] => l.map((q) => q.address === g.address ? { ...q, says: g.says } : q);
          if (e.of !== null && k.of === null) { if (!this.isTime(k, e.of)) continue; const d = k.data; this.put({ id: randomName(10), cal: k.cal, uid: k.uid, of: e.of, data: { ...d, of: e.of, start: e.of, end: e.of + d.end - d.start, repeat: "", but: [], also: [], guests: set(d.guests) }, mine: "", family: k.family }, "", x.now); this.ringFor(k, x.now); } else this.put({ ...k, data: { ...k.data, guests: set(k.data.guests) } }, "", x.now); did = "answered"; continue;
        }
        if (f.method === "COUNTER" || f.method === "REFRESH" || f.method === "DECLINECOUNTER") continue; const k = here ?? master, may = x.asked || this.speaks(x.from, k?.data.by ?? e.by); if (k && !k.mine && k.data.by) continue;                                  // our own meeting is changed only here
        if (f.method === "CANCEL" || e.state === "off") { if (!k || !may || e.seq < k.data.seq) continue; if (e.of !== null && k.of === null) { const d = k.data; if (this.isTime(k, e.of)) this.put({ id: randomName(10), cal: k.cal, uid: k.uid, of: e.of, data: { ...d, of: e.of, start: e.of, end: e.of + d.end - d.start, repeat: "", but: [], also: [], state: "off", seq: e.seq }, mine: k.mine, family }, "", x.now); this.ringFor(k, x.now); } else for (const y of e.of === null ? rows : [k]) this.put({ ...y, data: { ...y.data, state: "off", seq: Math.max(y.data.seq, e.seq) }, family }, "", x.now); did = "off"; continue; }
        const me = e.guests.find((g) => mine.includes(g.address)); if (k && e.seq < k.data.seq && here) continue; if (!k && !x.asked && !(f.method === "REQUEST" && me && (this.takes === "all" || this.takes === "known" && x.known))) continue; if (k && !may) continue;
        const moved = !!here && (here.data.start !== e.start || here.data.end !== e.end || here.data.zone !== e.zone || here.data.repeat !== e.repeat), invited = f.method === "REQUEST" || !!e.by && !!me, answer: Says | "" = invited ? here && !moved ? here.mine || "none" : me && me.says !== "none" && !here ? me.says : !here && master ? master.mine || "none" : "none" : "";
        this.put({ id: here?.id ?? randomName(10), cal: k?.cal ?? this.cals(x.now)[0]!.id, uid: e.uid, of: e.of, data: { ...e, remind: here?.data.remind ?? master?.data.remind ?? (e.day ? [] : e.remind.length ? e.remind : [10]), guests: answer && me ? e.guests.map((g) => g === me ? { ...g, says: answer } : g) : e.guests }, mine: answer, family: family || (here?.family ?? "") }, "", x.now); if (here && moved) for (const y of rows) if (y.of !== null && e.of === null && !f.events.some((q) => q.of === y.of)) { this.s.run("DELETE FROM rings WHERE id = ?", y.id); this.s.run("DELETE FROM happens WHERE id = ?", y.id); } if (master && e.of !== null) this.ringFor(master, x.now); did = did || (here ? "changed" : "new");
      } return did;
    });
  }
  /** Our answer to whoever invited us, for all times or one of them. */
  answer(id: string, says: "yes" | "no" | "maybe", x: { me: Person; at?: number | null; who: string; now: number }): Changed {
    const k = this.row(id); need(k.mine && k.data.by, "not_invited"); const me = plain(x.me.address), d = k.data, set = (l: Guest[]): Guest[] => l.some((g) => g.address === me) ? l.map((g) => g.address === me ? { ...g, says } : g) : [...l, { address: me, name: x.me.name, says }], series = !!(d.repeat || d.also.length), at = series && x.at !== undefined && x.at !== null ? x.at : null; if (at !== null) need(this.isTime(k, at), "time_unknown");
    return this.s.tx(() => { const undo = randomName(8); this.remember(undo, k.uid, x.now); const one = at === null ? k : { ...k, id: this.of(k.uid).find((y) => y.of === at)?.id ?? randomName(10), of: at, data: { ...d, of: at, start: at, end: at + d.end - d.start, repeat: "", but: [], also: [] } }, data = { ...one.data, guests: set(one.data.guests) }; this.put({ ...one, data, mine: says }, x.who, x.now); if (at !== null) this.ringFor(k, x.now); else for (const y of this.of(k.uid)) if (y.of !== null && k.of === null && y.mine === "none") this.put({ ...y, mine: says, data: { ...y.data, guests: set(y.data.guests) } }, x.who, x.now); return { id: one.id, undo, words: [{ method: "REPLY", to: [d.by!], events: [{ ...data, guests: data.guests.filter((g) => g.address === me) }] }] }; });
  }

  // ---- a whole calendar in and out -----------------------------------------------------------------------------------------------------
  bring(events: Happening[], cal: string, now: number): { undo: string; v: { added: number; same: number } } {
    need(this.cals(now).some((c) => c.id === cal), "calendar_unknown", cal); need(events.length <= MOST_EVENTS, "too_many"); return this.s.tx(() => { const undo = randomName(8), was = new Map<string, Kept[]>(); let added = 0, same = 0; for (const e of events) { if (!was.has(e.uid)) was.set(e.uid, this.of(e.uid)); const here = was.get(e.uid)!.find((k) => k.of === e.of); if (here && here.data.seq >= e.seq) { same++; continue; } this.remember(undo, e.uid, now); this.put({ id: here?.id ?? randomName(10), cal, uid: e.uid, of: e.of, data: e, mine: here?.mine ?? "", family: here?.family ?? "" }, "", now); added++; } return { undo, v: { added, same } }; });
  }
  give(cal = ""): Happening[] { return this.s.all<Row>(`SELECT * FROM happens ${cal ? "WHERE cal = ?" : ""} ORDER BY first LIMIT 100000`, ...(cal ? [cal] : [])).map((r) => this.kept(r).data); }

  // ---- reminders -----------------------------------------------------------------------------------------------------------------------
  private ringFor(k: Kept, now: number): void {
    this.s.run("DELETE FROM rings WHERE id = ?", k.id); const e = k.data; if (!e.remind.length || e.state === "off" || k.mine === "no" || k.last !== null && k.last < now - DAY) return; const z = this.zone(e), long = Math.max(...e.remind) * MINUTE, own = new Set(k.of === null ? this.s.all<{ of: number }>("SELECT of FROM happens WHERE uid = ? AND of IS NOT NULL", k.uid).map((r) => r.of) : []); let best: { due: number; at: number; start: number; minutes: number } | null = null;
    for (let from = now - DAY, n = 0; !best && n < 6; n++) { const to = from + [40, 400, 800, 800, 800, 800][n]! * DAY + (n ? 0 : long); for (const w of this.walls(k, from, Math.min(to, from + 1500 * DAY), own, 400)) { const start = momentOf(w, z); for (const m of e.remind) { const due = start - m * MINUTE; if (due > now && (!best || due < best.due)) best = { due, at: w, start, minutes: m }; } if (best && start - long > best.due) break; } from = to; if (k.last !== null && from > k.last) break; }
    if (best) this.s.run("INSERT INTO rings (id, due, at, start, minutes) VALUES (?, ?, ?, ?, ?)", k.id, best.due, e.repeat || e.also.length ? best.at : null, best.start, best.minutes);
  }
  /** The reminders whose time has come. Each is given once, and the next one is worked out. */
  rings(now: number): Ring[] { return this.s.tx(() => { const l = this.s.all<{ id: string; due: number; at: number | null; start: number; minutes: number }>("SELECT * FROM rings WHERE due <= ? ORDER BY due LIMIT 200", now), out: Ring[] = []; for (const r of l) { const k = this.row(r.id); if (now - r.due < 6 * 3_600_000) out.push({ id: r.id, at: r.at, start: r.start, minutes: r.minutes, title: k.data.title }); this.ringFor(k, now); } this.s.run("DELETE FROM cal_undo WHERE at < ?", now - 60 * MINUTE); return out; }); }
  nextRing(): number | null { return one<{ t: number | null }>(this.s, "SELECT min(due) t FROM rings")!.t; }
}
