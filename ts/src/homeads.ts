/** What a home to let looks like and has, and hearing when one is free (build section 9B; catalog/property.v1.json links.look), beside
 *  LynkProperty's ads. A picture is put here only after every picture check; what is not said is shown as not said. */
import { PROPERTY } from "./property.generated.js";
import type { LiveHomes, PhHome } from "./propertyhomes.js";
import { letAdd, letDayOk } from "./propertylive.js";
import type { LetRes, LiveProperty } from "./propertylive.js";

const HA_RULES = PROPERTY.links.look, hlNo = (why: string): LetRes => ({ ok: false, why });
export type HaHas = (typeof HA_RULES.has)[number];
export interface HaFacts { rooms: number | null; floor: number | null; has: HaHas[] }
export interface HaPicture { src: string; words: string }
export interface HaLook { kind?: string; most?: { amount: number; currency: string } | null; rooms?: number; has?: readonly HaHas[] }
export interface HaWish extends HaLook { id: string; person: string; until: string; told: string[] }

export class LiveHomeAds {
  facts: Record<string, HaFacts> = {}; pictures: Record<string, HaPicture[]> = {}; wishes: HaWish[] = []; private n = 0;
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
  private extras: Record<string, { from: string; note: string }> = {};
  addTo(person: string, apply: string, d: { from?: string; note?: string }): LetRes { const a = this.h.applied.find((x) => x.id === apply && x.person === person); if (!a) return hlNo("not_allowed"); if (a.state !== "open") return hlNo("closed"); const from = (d.from ?? "").trim(), note = (d.note ?? "").trim(); if ((from && (!letDayOk(from) || from < this.h.today())) || note.length > HA_RULES.note_most) return hlNo("days"); this.extras[apply] = { from, note }; return { ok: true }; }
  added(by: string, apply: string): { from: string; note: string } | null { const a = this.h.applied.find((x) => x.id === apply); if (!a || a.state === "refused" || a.state === "withdrawn") { delete this.extras[apply]; return null; } return this.h.can(by, HA_RULES.set) || a.person === by ? this.extras[apply] ?? null : null; }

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
