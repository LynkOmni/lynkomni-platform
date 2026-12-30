/** What a guest of a hotel or a home asks for beside one booking (LynkBooking section 8; blueprint 64.12.12), on ts/src/stayshop.ts and catalog/stays.v1.json:
 *  something is wrong in the room, ten rooms or more, a room for the day only, a question before booking, and a price that is followed. The house answers; nothing here is
 *  promised in its name. An amount counts only when the provider confirmed it, and money is whole minor units. */
import { bkAt, bkDate, bkDay } from "./booklive.js";
import { STAYS } from "./stays.generated.js";
import type { LiveStays, StAsk, StKind, StRes } from "./stayshop.js";

export type SmWrong = (typeof STAYS.wrong.kinds)[number];
export type SmGroupKind = (typeof STAYS.groups.kinds)[number];
export interface SmIssue { order: string; kind: SmWrong; t: number; /** What the house said. */ word: string; state: "sent" | "coming" | "fixed" | "still"; /** On a real page: whether leaving keeps nothing now, as the cloud said it. */ go?: boolean }
export interface SmGroup {
  id: string; house: string; date: string; nights: number; rooms: number; people: number; kind: SmGroupKind; meals: boolean; hall: boolean; state: "asked" | "offered" | "first" | "paid" | "no" | "ended" | "cancelled"; each: number; total: number; /** The price stands until then. */ until: number;
  first: number; due: string; paid: number; owed: number; back: number; names: string[]; code: string; /** On a real page: what cancelling costs now, as the cloud said it. */ cost?: { fee: number; back: number } | null;
}
export interface SmQuestion { id: string; house: string; q: string; a: string; t: number }
export interface SmFollow { id: string; where: string; ask: StAsk; kinds: readonly StKind[]; under: number; told: number | null }
export interface SmDay { house: string; room: string; service: string; from: number; to: number; price: number }
const smNo = (why: string): StRes => ({ ok: false, why }), smWhole = (n: number): boolean => Number.isSafeInteger(n) && n > 0;

/** One name a line, or what is wrong with it. */
export function smNames(text: string, most: number): { names: string[] } | { ok: false; why: string; line?: number } { const l = text.split("\n").map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean), bad = l.findIndex((x) => x.length < 2 || x.length > 80 || /[\d@/]/.test(x)); return bad >= 0 ? { ok: false, why: "name", line: bad + 1 } : l.length > most ? { ok: false, why: "people" } : { names: l }; }

export class LiveStayMore {
  issues: SmIssue[] = []; groups: SmGroup[] = []; questions: SmQuestion[] = []; follows: SmFollow[] = []; days: SmDay[] = []; private n = 0; private seen = new Set<string>();
  constructor(public E: LiveStays) {}
  private now(): number { return this.E.B.now(); }

  // ---- something is wrong in the room
  issue(order: string): SmIssue | undefined { return this.issues.filter((i) => i.order === order).at(-1); }
  /** Told to the house at once. Feeling unsafe is never left to the house alone: the page opens LynkSafety with it. */
  wrong(order: string, kind: SmWrong): StRes { const o = this.E.get(order); if (!o || !this.E.bookings(o).some((b) => b.state === "checked_in")) return smNo("not_now"); const x = this.issue(order); if (x && x.state !== "fixed") return smNo("same"); this.issues.push({ order, kind, t: this.now(), word: "", state: "sent" }); return { ok: true, id: order }; }
  answer(order: string, word: string): StRes { const x = this.issue(order); if (!x || x.state !== "sent" || !word.trim()) return smNo("not_now"); x.word = word.trim(); x.state = "coming"; return { ok: true, id: order }; }
  /** Only the guest says that it is right again. */
  fixed(order: string, yes: boolean): StRes { const x = this.issue(order); if (!x || ["fixed", "still"].includes(x.state)) return smNo("not_now"); if (!yes && x.state === "sent" && this.now() < x.t + STAYS.wrong.answer_s) return smNo("wait"); x.state = yes ? "fixed" : "still"; return { ok: true, id: order }; }
  /** The house had its time and it is still wrong: leaving now keeps nothing of the nights not slept. */
  mayGo(order: string): boolean { const x = this.issue(order); if (x?.go !== undefined) return x.go; return !!x && x.state !== "fixed" && (x.state === "still" || x.kind === "unsafe" || this.now() >= x.t + STAYS.wrong.answer_s); }

  // ---- ten rooms or more
  askGroup(x: Pick<SmGroup, "house" | "date" | "nights" | "rooms" | "people" | "kind" | "meals" | "hall">): StRes {
    const G = STAYS.groups, h = this.E.house(x.house); if (!h) return smNo("no_house"); if (!smWhole(x.rooms) || x.rooms < G.from_rooms || x.rooms > G.rooms_most) return smNo("rooms"); if (!smWhole(x.people) || x.people < x.rooms || x.people > G.people_most) return smNo("people"); if (!smWhole(x.nights) || x.nights > STAYS.nights_max || x.date <= this.today(x.house)) return smNo("nights"); if (this.groups.some((g) => g.house === x.house && g.date === x.date && g.state === "asked")) return smNo("same");
    const id = `sg${++this.n}`; this.groups.push({ ...x, id, state: "asked", each: 0, total: 0, until: 0, first: 0, due: "", paid: 0, owed: 0, back: 0, names: [], code: "" }); return { ok: true, id };
  }
  private today(house: string): string { return bkDate(this.now(), this.E.B.place(this.E.house(house)!.place)!.zone); }
  group(id: string): SmGroup | undefined { return this.groups.find((g) => g.id === id); }
  /** The house names one price for a room and night, or says no. */
  offer(id: string, each: number | null): StRes {
    const g = this.group(id), G = STAYS.groups; if (!g || g.state !== "asked") return smNo("not_now"); if (each === null) { g.state = "no"; return { ok: true, id }; } if (!smWhole(each)) return smNo("not_whole");
    const due = bkDay(g.date, -G.rest_days), near = due <= this.today(g.house), total = each * g.rooms * g.nights; if (!Number.isSafeInteger(total)) return smNo("not_whole"); Object.assign(g, { state: "offered", each, total, until: this.now() + G.offer_s, due: near ? "" : due, first: near ? total : Math.ceil((total * G.first_bp) / 10_000) }); return { ok: true, id };
  }
  /** What is to pay now: the first part with the yes, afterwards the rest. */
  groupAsk(g: SmGroup): number { return g.state === "offered" ? (this.now() < g.until ? g.first : 0) : g.state === "first" ? g.total - g.paid : 0; }
  /** The provider's answer, once. Money for a price that had ended goes back whole. */
  groupPaid(id: string, amount: number, ref: string, code: string): StRes {
    const g = this.group(id); if (!g || !ref || !smWhole(amount)) return smNo("not_whole"); if (this.seen.has(ref)) return { ok: true, id }; this.seen.add(ref); if (amount !== this.groupAsk(g)) { g.owed += amount; if (g.state === "offered" && this.now() >= g.until) g.state = "ended"; return smNo("over"); }
    g.paid += amount; g.state = g.paid >= g.total ? "paid" : "first"; g.code ||= code; return { ok: true, id };
  }
  groupNames(id: string, text: string): StRes & { line?: number } { const g = this.group(id); if (!g || !["first", "paid"].includes(g.state)) return smNo("not_now"); const l = smNames(text, g.people); if ("why" in l) return l; g.names = l.names; return { ok: true, id }; }
  /** Who sleeps in which room of a booking: the first names in the first room, as many as it is for. */
  roomNames(order: string, text: string): StRes & { line?: number } { const o = this.E.get(order); if (!o || o.state !== "booked") return smNo("not_now"); const l = smNames(text, o.rooms.reduce((n, r) => n + r.group.guests + r.group.young.length, 0)); if ("why" in l) return l; let from = 0; for (const r of o.rooms) { const n = r.group.guests + r.group.young.length; r.who = l.names.slice(from, from + n).join(", "); from += n; } return { ok: true, id: order }; }
  /** Free until the rest is due; afterwards the house keeps the first part. */
  groupBack(g: SmGroup): number { if (g.cost !== undefined) return g.cost?.back ?? 0; if (!["first", "paid"].includes(g.state) || this.today(g.house) >= g.date) return 0; return g.due && this.today(g.house) < g.due ? g.paid : Math.max(0, g.paid - Math.ceil((g.total * STAYS.groups.first_bp) / 10_000)); }
  groupCancel(id: string, back: number): StRes { const g = this.group(id); if (!g || !["asked", "offered", "first", "paid"].includes(g.state) || (g.state !== "asked" && this.today(g.house) >= g.date)) return smNo("not_now"); if (this.groupBack(g) !== back) return smNo("changed"); g.state = "cancelled"; g.owed += back; return { ok: true, id }; }
  groupRefunded(id: string, ref: string): StRes { const g = this.group(id); if (!g || !g.owed || !ref || this.seen.has(ref)) return smNo("not_now"); this.seen.add(ref); g.back += g.owed; g.owed = 0; return { ok: true, id }; }

  // ---- a room for the day only
  /** The house offers one of its rooms between two times of the day. It is the same room, so the engine never gives it twice. */
  addDay(house: string, room: string, price: number, currency: string, by: string): SmDay | null {
    const h = this.E.house(house), r = h?.rooms.find((x) => x.id === room), D = STAYS.day_use; if (!h || !r) return null; const s = this.E.B.addService({ place: h.place, name: h.name, way: "thing", kind: "space", price, currency, minutes: D.to - D.from, step: 60, needs: [r.units], rule: "flexible", late_bp: 5000, no_show_bp: 10_000, by }); if (!s.ok) return null; const x: SmDay = { house, room, service: s.id!, from: D.from, to: D.to, price }; this.days.push(x); return x;
  }
  dayStart(x: SmDay, date: string): number { return bkAt(date, x.from, this.E.B.place(this.E.house(x.house)!.place)!.zone); }
  dayFree(x: SmDay, date: string, guests: number): boolean { const r = this.E.house(x.house)!.rooms.find((q) => q.id === x.room)!; return guests <= r.fits && this.dayStart(x, date) > this.now() && this.E.B.can(x.service, { start: this.dayStart(x, date), guests }) === null; }
  dayRows(date: string, guests: number, kinds: readonly StKind[]): SmDay[] { return this.days.filter((x) => kinds.includes(this.E.house(x.house)!.kind) && this.dayFree(x, date, guests)).sort((a, b) => a.price - b.price); }

  // ---- a question before booking, and a price that is followed
  ask(house: string, text: string): StRes { const q = text.trim().replace(/\s+/g, " "); if (!this.E.house(house)) return smNo("no_house"); if (q.length < 3 || q.length > STAYS.ask.most) return smNo("length"); if (/@|www\.|https?:|(?:\d[\s().-]?){7,}/i.test(q)) return smNo("contact"); const id = `sq${++this.n}`; this.questions.push({ id, house, q, a: "", t: this.now() }); return { ok: true, id }; }
  reply(id: string, a: string): StRes { const x = this.questions.find((q) => q.id === id); if (!x || x.a || !a.trim()) return smNo("not_now"); x.a = a.trim(); return { ok: true, id }; }
  private low(f: Pick<SmFollow, "where" | "ask" | "kinds">): number | null { return this.E.find(f.where, f.ask, { kinds: f.kinds }, "price")[0]?.best.total ?? null; }
  follow(where: string, ask: StAsk, kinds: readonly StKind[], under: number): StRes { if (!smWhole(under)) return smNo("not_whole"); const key = (f: { where: string; ask: StAsk }): string => JSON.stringify([f.where, f.ask]), had = this.follows.find((f) => key(f) === key({ where, ask })); if (had) { had.under = under; had.told = null; return { ok: true, id: had.id }; } if (this.follows.length >= STAYS.follow_most) return smNo("many"); const id = `sf${++this.n}`; this.follows.push({ id, where, ask: { ...ask, young: [...ask.young] }, kinds, under, told: null }); return { ok: true, id }; }
  unfollow(id: string): void { this.follows = this.follows.filter((f) => f.id !== id); }
  /** Told once when the lowest whole price is below the one that was named; what is over is dropped. */
  watch(today: string): SmFollow[] { this.follows = this.follows.filter((f) => f.ask.date > today); return this.follows.filter((f) => { const n = this.low(f); if (n === null || n >= f.under || f.told !== null) return false; f.told = n; return true; }); }
}
