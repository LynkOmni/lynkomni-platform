/** What a home to let looks like and has, and hearing when one is free (build section 9B; catalog/property.v1.json links.look), beside
 *  LynkProperty's ads. A picture is put here only after every picture check; what is not said is shown as not said. */
import { PROPERTY } from "./property.generated.js";
import type { LiveHomes, PhHome } from "./propertyhomes.js";
import { letAdd, letDayOk } from "./propertylive.js";
import type { LetRes, LiveProperty } from "./propertylive.js";

const HA_RULES = PROPERTY.links.look, hlNo = (why: string): LetRes => ({ ok: false, why });
export type HaHas = (typeof HA_RULES.has)[number];
export interface HaFacts { rooms: number | null; floor: number | null; has: HaHas[] }
export interface HaRoom { name: string; w: number; l: number }
export interface HaAsk { id: string; ad: string; person: string; text: string; day: string; answer: string; by: string | null }
export type HaTopic = (typeof HA_RULES.topics)[number];
export interface HaPicture { src: string; words: string }
export interface HaLook { kind?: string; most?: { amount: number; currency: string } | null; rooms?: number; has?: readonly HaHas[] }
export interface HaWish extends HaLook { id: string; person: string; until: string; told: string[] }

export class LiveHomeAds {
  facts: Record<string, HaFacts> = {}; pictures: Record<string, HaPicture[]> = {}; plans: Record<string, HaRoom[]> = {}; asks: HaAsk[] = []; wishes: HaWish[] = []; private n = 0;
  constructor(readonly h: LiveProperty) {}
  setFacts(by: string, unit: string, d: HaFacts): LetRes {
    if (!this.h.can(by, HA_RULES.set)) return hlNo("not_allowed"); if (!this.h.unit(unit)) return hlNo("unit"); const whole = (n: number | null, lo: number, hi: number): boolean => n === null || (Number.isInteger(n) && n >= lo && n <= hi);
    if (!whole(d.rooms, 0, HA_RULES.rooms_most) || !whole(d.floor, HA_RULES.floor[0]!, HA_RULES.floor[1]!) || d.has.some((x) => !(HA_RULES.has as readonly string[]).includes(x))) return hlNo("amount"); this.facts[unit] = { rooms: d.rooms, floor: d.floor, has: HA_RULES.has.filter((x) => d.has.includes(x)) }; return { ok: true };
  }
  /** A picture that passed every check, with the words for whoever cannot see it. */
  addPicture(by: string, unit: string, src: string, words: string): LetRes { const w = words.trim(), list = (this.pictures[unit] ??= []); if (!this.h.can(by, HA_RULES.set)) return hlNo("not_allowed"); if (!this.h.unit(unit)) return hlNo("unit"); if (!src.startsWith("data:image/") || !w || w.length > HA_RULES.words_most) return hlNo("what"); if (list.length >= HA_RULES.pictures_most) return hlNo("limit"); list.push({ src, words: w }); return { ok: true }; }
  /** The first picture is the one in the list. */
  firstPicture(by: string, unit: string, at: number): LetRes { const l = this.pictures[unit]; if (!this.h.can(by, HA_RULES.set)) return hlNo("not_allowed"); if (!l?.[at]) return hlNo("nothing_waiting"); l.unshift(...l.splice(at, 1)); return { ok: true }; }
  dropPicture(by: string, unit: string, at: number): LetRes { const l = this.pictures[unit]; if (!this.h.can(by, HA_RULES.set)) return hlNo("not_allowed"); if (!l?.[at]) return hlNo("nothing_waiting"); l.splice(at, 1); return { ok: true }; }

  /** What a person adds to their application by choice: the day they would like, and their own words. Gone when the application is over. */
  private extras: Record<string, { from: string; note: string; pets: string; cars: number }> = {};
  addTo(person: string, apply: string, d: { from?: string; note?: string; pets?: string; cars?: number }): LetRes { const a = this.h.applied.find((x) => x.id === apply && x.person === person); if (!a) return hlNo("not_allowed"); if (a.state !== "open") return hlNo("closed"); const from = (d.from ?? "").trim(), note = (d.note ?? "").trim(); if ((from && (!letDayOk(from) || from < this.h.today())) || note.length > HA_RULES.note_most) return hlNo("days"); const cars = d.cars ?? 0, pets = (d.pets ?? "").trim(); if (!Number.isInteger(cars) || cars < 0 || cars > HA_RULES.cars_most || pets.length > HA_RULES.words_most) return hlNo("amount"); this.extras[apply] = { from, note, pets, cars }; return { ok: true }; }
  added(by: string, apply: string): { from: string; note: string; pets: string; cars: number } | null { const a = this.h.applied.find((x) => x.id === apply); if (!a || a.state === "refused" || a.state === "withdrawn") { delete this.extras[apply]; return null; } return this.h.can(by, HA_RULES.set) || a.person === by ? this.extras[apply] ?? null : null; }

  // ---- the rooms, drawn to one scale ----
  /** Every room with its two sides in centimetres; an empty list takes the drawing away. */
  setPlan(by: string, unit: string, rooms: HaRoom[]): LetRes { const [lo, hi] = HA_RULES.side_cm; if (!this.h.can(by, HA_RULES.set)) return hlNo("not_allowed"); if (!this.h.unit(unit)) return hlNo("unit"); if (rooms.length > HA_RULES.plan_rooms || rooms.some((r) => !r.name.trim() || r.name.length > 40 || ![r.w, r.l].every((x) => Number.isInteger(x) && x >= lo! && x <= hi!))) return hlNo("amount"); this.plans[unit] = rooms.map((r) => ({ name: r.name.trim(), w: r.w, l: r.l })); return { ok: true }; }

  // ---- questions about a home ----
  /** From the ad and from nothing else: null when the ad does not say. */
  reply(p: LiveHomes, ad: string, topic: HaTopic): { yes?: boolean; n?: number; day?: string } | null {
    const h = p.home(ad), f = this.look(p, ad).facts; if (!h) return null; if (topic === "cost") return { n: h.monthly }; if (topic === "free") return { day: h.from }; if (topic === "visit") return { n: p.times(ad).length }; return f?.has.includes(topic) ? { yes: true } : null;
  }
  private contact(x: string): boolean { return /\S@\S|(?:\d[\s().-]?){7,}/u.test(x.normalize("NFKC")); }
  ask(person: string | null, p: { home(ad: string): unknown }, ad: string, text: string): LetRes { const x = text.trim(); if (!person) return hlNo("sign_in"); if (!p.home(ad)) return hlNo("gone"); if (!x || x.length > HA_RULES.ask_most) return hlNo("what"); if (this.contact(x)) return hlNo("contact"); if (this.asks.filter((a) => a.person === person && !a.by).length >= HA_RULES.asks_open) return hlNo("limit"); const id = `q${++this.n}`; this.asks.push({ id, ad, person, text: x, day: this.h.today(), answer: "", by: null }); return { ok: true, id }; }
  answerAsk(by: string, id: string, text: string): LetRes { const a = this.asks.find((x) => x.id === id), t = text.trim(); if (!this.h.can(by, HA_RULES.set)) return hlNo("not_allowed"); if (!a || a.by) return hlNo("nothing_waiting"); if (!t || t.length > HA_RULES.ask_most) return hlNo("what"); if (this.contact(t)) return hlNo("contact"); a.answer = t; a.by = by; return { ok: true }; }
  /** Answered ones for everybody, without who asked; and a person's own that wait. */
  asked(ad: string, person: string): { text: string; answer: string; mine: boolean }[] { return this.asks.filter((a) => a.ad === ad && (a.by || a.person === person)).map((a) => ({ text: a.text, answer: a.answer, mine: a.person === person })); }
  /** For the office: what waits for an answer, the oldest first, without who asked. */
  toAnswer(by: string, unit: string, p: { adverts: { id: string; unit: string; state: string }[] }): { id: string; text: string; day: string }[] { return this.h.can(by, HA_RULES.set) ? this.asks.filter((a) => !a.by && p.adverts.some((x) => x.id === a.ad && x.unit === unit && x.state === "up")).map(({ id, text, day }) => ({ id, text, day })) : []; }

  // ---- for whoever looks ----
  look(p: LiveHomes, ad: string): { facts: HaFacts | null; pictures: readonly HaPicture[] } { const u = p.links.adverts.find((a) => a.id === ad && a.state === "up")?.unit; return u ? { facts: this.facts[u] ?? null, pictures: this.pictures[u] ?? [] } : { facts: null, pictures: [] }; }
  /** A home fits only when the business said that it has what is wanted: what is not said never counts as yes. */
  list(p: LiveHomes, want: HaLook = {}): PhHome[] { return p.list({ ...(want.kind ? { kind: want.kind } : {}), most: want.most ?? null }).filter((h) => { const f = this.look(p, h.id).facts; return (!want.rooms || (f?.rooms ?? -1) >= want.rooms) && (want.has ?? []).every((x) => f?.has.includes(x)); }); }
  wish(person: string | null, want: HaLook): LetRes {
    if (!person) return hlNo("sign_in"); const mine = this.mine(person); if (mine.length >= HA_RULES.wishes_most) return hlNo("limit"); const key = (w: HaLook): string => JSON.stringify([w.kind ?? "", w.most?.amount ?? 0, w.most?.currency ?? "", w.rooms ?? 0, [...(w.has ?? [])].sort()]); if (mine.some((w) => key(w) === key(want))) return hlNo("already");
    const id = `w${++this.n}`; this.wishes.push({ kind: want.kind ?? "", most: want.most ?? null, rooms: want.rooms ?? 0, has: [...(want.has ?? [])], id, person, until: letAdd(this.h.today(), HA_RULES.wish_days), told: [] }); return { ok: true, id };
  }
  /** Seen only by the person; one that ended is gone, not kept. */
  mine(person: string): HaWish[] { const d = this.h.today(); this.wishes = this.wishes.filter((w) => w.until >= d); return this.wishes.filter((w) => w.person === person); }
  endWish(person: string, id: string): LetRes { const w = this.wishes.find((x) => x.id === id && x.person === person); if (!w) return hlNo("nothing_waiting"); this.wishes = this.wishes.filter((x) => x !== w); return { ok: true }; }
  /** Homes that came up since: each person hears once of each home, however many of their wishes it fits. */
  tell(p: LiveHomes): { person: string; ad: string }[] { const out: { person: string; ad: string }[] = [], d = this.h.today(); this.wishes = this.wishes.filter((w) => w.until >= d); for (const w of this.wishes) for (const h of this.list(p, w)) { const heard = this.wishes.some((x) => x.person === w.person && x.told.includes(h.id)); if (!w.told.includes(h.id)) w.told.push(h.id); if (!heard) out.push({ person: w.person, ad: h.id }); } return out; }
}

/** The drawing itself: each room with its number, which the list beside it names. */
export function haPlanHtml(rooms: readonly HaRoom[], label: string, list: (r: HaRoom, n: number) => string, esc: (s: string) => string): string {
  if (!rooms.length) return ""; const p = haLayout(rooms), n = (r: HaRoom): number => rooms.indexOf(r) + 1;
  return `<svg class="ha-plan" viewBox="-4 -4 ${p.w + 8} ${p.h + 8}" role="img" aria-label="${esc(label)}">${p.at.map((a) => `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="8"/><text x="${a.x + a.w / 2}" y="${a.y + a.h / 2}" text-anchor="middle" dominant-baseline="central">${n(a.room)}</text>`).join("")}</svg><ol class="ha-rooms" data-order="fixed" data-why="numbered">${rooms.map((r, i) => `<li>${list(r, i + 1)}</li>`).join("")}</ol>`;
}
/** Rooms laid beside each other in rows, all to one scale, for a drawing 1000 wide: where each stands and how large. */
export function haLayout(rooms: readonly HaRoom[]): { w: number; h: number; at: { x: number; y: number; w: number; h: number; room: HaRoom }[] } {
  const wide = Math.max(...rooms.map((r) => Math.max(r.w, r.l)), Math.ceil(Math.sqrt(rooms.reduce((n, r) => n + r.w * r.l, 0)) * 1.25), 1), gap = Math.ceil(wide / 60), at: { x: number; y: number; w: number; h: number; room: HaRoom }[] = []; let x = 0, y = 0, high = 0;
  for (const room of [...rooms].sort((a, b) => Math.min(b.w, b.l) - Math.min(a.w, a.l) || b.w * b.l - a.w * a.l)) { const w = Math.max(room.w, room.l), h = Math.min(room.w, room.l); if (x && x + w > wide) { x = 0; y += high + gap; high = 0; } at.push({ x, y, w, h, room }); x += w + gap; high = Math.max(high, h); }
  const k = 1000 / wide, n = (v: number): number => Math.round(v * k); return { w: 1000, h: n(y + high), at: at.map((a) => ({ x: n(a.x), y: n(a.y), w: n(a.w), h: n(a.h), room: a.room })) };
}
