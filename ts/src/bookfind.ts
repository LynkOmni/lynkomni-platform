// LynkBooking as a customer sees it (build section 8; BOOKING UPDATE 64; rules in catalog/bookings.v1.json find): one search over every
// kind of booking with only what is really free, the full price for these guests first, and an order nobody can pay for; prices a person
// follows; and the plain note on a message that asks for money outside the pay step. Each business's own LiveBooking stays the only place
// where a booking is made. It brings in no other service.
import { BOOKINGS } from "./bookings.generated.js";
import type { BkKind, BkQuote } from "./booklive.js";
import type { BhOffer, BookHouse } from "./bookhouse.js";

const BF = BOOKINGS.find;
export type BfSort = (typeof BF.sorts)[number];
export type BfAccess = (typeof BF.access)[number];
export interface BfHost { id: string; name: string; handle: string; /** LynkOmni checked who the business is. */ checked: boolean; metres: number | null; stars_sum: number; reviews: number; access: readonly BfAccess[]; house: BookHouse }
export interface BfAsk { kind: BkKind | ""; text: string; day: string; nights: number; guests: number; most: number | null; access: readonly BfAccess[]; sort: BfSort }
export interface BfHit { host: BfHost; service: string; word: string; kind: BkKind; times: (BhOffer & { total: number })[]; low: number; currency: string }
export interface BfFollow { id: string; host: string; service: string; guests: number; day: string; nights: number; below: number; currency: string; told: { t: number; price: number } | null }

export const bfStars = (h: BfHost): number | null => (h.reviews ? Math.round((h.stars_sum * 10) / h.reviews) : null);     // tenths of a star
const bfPlain = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
export const bfDays = (from: string, day: string): number => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export class BookFind {
  follows: BfFollow[] = []; private n = 0;
  constructor(public hosts: readonly BfHost[], public currency: string) {}
  host(id: string): BfHost | undefined { return this.hosts.find((h) => h.id === id); }
  /** What is wrong with the question, in one word, or null. */
  wrong(a: BfAsk): string | null {
    const d = bfDays(this.hosts[0]?.house.today() ?? a.day, a.day);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.day) || Number.isNaN(d)) return "day";
    if (d < 0) return "past";
    if (d > BF.days_ahead) return "ahead";
    if (!Number.isInteger(a.guests) || a.guests < 1 || a.guests > BF.guests_max) return "guests";
    return Number.isInteger(a.nights) && a.nights >= 1 && a.nights <= BF.nights_max ? null : "nights";
  }
  /** One service's free times for these guests, each with its full price. */
  times(h: BfHost, service: string, a: Pick<BfAsk, "day" | "nights" | "guests">): BfHit["times"] {
    return h.house.offers(a.guests, a.day, a.nights).filter((o) => o.service === service).flatMap((o) => { const q = h.house.B.quote(o.service, { ...o.ask, guests: a.guests }); return typeof q === "string" ? [] : [{ ...o, total: q.total }]; });
  }
  quote(h: BfHost, service: string, key: string, a: Pick<BfAsk, "day" | "nights" | "guests">): BkQuote | null {
    const o = this.times(h, service, a).find((x) => x.key === key), q = o ? h.house.B.quote(service, { ...o.ask, guests: a.guests }) : "";
    return typeof q === "string" ? null : q;
  }
  /** `word` turns a service's word name into the reader's language, so the search box works in it. */
  search(a: BfAsk, word: (w: string) => string): BfHit[] {
    if (this.wrong(a)) return [];
    const parts = bfPlain(a.text).split(/\s+/).filter(Boolean), out: BfHit[] = [];
    for (const h of this.hosts) {
      if (a.access.some((x) => !h.access.includes(x))) continue;
      for (const s of h.house.B.services) {
        if (s.place !== h.house.place || (a.kind && s.kind !== a.kind)) continue;
        const text = bfPlain(`${word(s.name)} ${h.name} ${h.handle}`);
        if (parts.some((p) => !text.includes(p))) continue;
        const times = this.times(h, s.id, a).filter((o) => a.most === null || (s.currency === this.currency && o.total <= a.most));
        if (times.length) out.push({ host: h, service: s.id, word: s.name, kind: s.kind, times, low: Math.min(...times.map((o) => o.total)), currency: s.currency });
      }
    }
    const own = (x: BfHit): number => (x.currency === this.currency ? 0 : 1), far = (x: BfHit): number => x.host.metres ?? Number.MAX_SAFE_INTEGER, soon = (x: BfHit): number => x.times[0]!.from;
    const by: Record<BfSort, (x: BfHit, y: BfHit) => number> = { soonest: (x, y) => soon(x) - soon(y), price: (x, y) => own(x) - own(y) || x.low - y.low, near: (x, y) => far(x) - far(y), rated: (x, y) => (bfStars(y.host) ?? 0) - (bfStars(x.host) ?? 0) || y.host.reviews - x.host.reviews };
    return out.sort((x, y) => by[a.sort](x, y) || soon(x) - soon(y) || own(x) - own(y) || x.low - y.low || (x.host.id + x.service < y.host.id + y.service ? -1 : 1));
  }
  /** The next days with something free, when the chosen one has nothing. */
  otherDays(a: BfAsk, word: (w: string) => string, most = 3): string[] {
    const out: string[] = []; for (let i = 1; i <= 14 && out.length < most; i++) { const day = new Date(Date.parse(`${a.day}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10); if (this.search({ ...a, day }, word).length) out.push(day); }
    return out;
  }

  // ---- prices a person follows
  follow(x: Omit<BfFollow, "id" | "told">): { ok: boolean; why?: string; id?: string } {
    if (!Number.isSafeInteger(x.below) || x.below < 1) return { ok: false, why: "amount" };
    const same = this.follows.find((f) => f.host === x.host && f.service === x.service && f.day === x.day && f.nights === x.nights && f.guests === x.guests);
    if (same) { same.below = x.below; same.told = null; return { ok: true, id: same.id }; }
    if (this.follows.length >= BF.follow.most) return { ok: false, why: "too_many" };
    const id = `f${++this.n}`; this.follows.push({ ...x, id, told: null }); return { ok: true, id };
  }
  stop(id: string): void { this.follows = this.follows.filter((f) => f.id !== id); }
  /** Which followed prices to tell now. A day that is over ends the follow by itself. */
  due(now: number): { follow: BfFollow; price: number }[] {
    this.follows = this.follows.filter((f) => { const h = this.host(f.host); return h && bfDays(h.house.today(), f.day) >= 0; });
    return this.follows.flatMap((f) => {
      const t = this.times(this.host(f.host)!, f.service, f); if (!t.length) return [];
      const price = Math.min(...t.map((o) => o.total));
      if (price > f.below || (f.told && (price >= f.told.price || now - f.told.t < BF.follow.wait_s))) return [];
      f.told = { t: now, price }; return [{ follow: f, price }];
    });
  }
}

const BF_OURS = /^(?:[a-z0-9-]+\.)*lynkomni\.com$/;
/** Why a message needs the note, or null: a card or bank number, an address outside LynkOmni, or an email or phone number to go on elsewhere. */
export function bfRisk(text: string): "number" | "outside" | "elsewhere" | null {
  const plain = text.normalize("NFKC").replace(/\p{Nd}/gu, (d) => { let z = d.codePointAt(0)!; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && d.codePointAt(0)! - z < 9) z--; return String(d.codePointAt(0)! - z); });
  for (const m of plain.matchAll(/(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?=[/\s:?#]|$|[.,;!)])/gi)) if (plain[m.index - 1] !== "@" && !BF_OURS.test(m[1]!.toLowerCase())) return "outside";
  if (/\+\d(?:[ ().-]?\d){7,14}(?!\d)/.test(plain)) return "elsewhere";
  if (/\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]){11,30}\b/.test(plain) || /(?:\d[ -]?){12,19}/.test(plain)) return "number";
  return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(plain) || /\+?\d(?:[ ().-]?\d){7,}/.test(plain) ? "elsewhere" : null;
}
