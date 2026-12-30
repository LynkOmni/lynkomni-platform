/** What may be written about a place to sleep (LynkBooking section 8; catalog/stays.v1.json): the desk's side of services/booking_houses.py, with the same answers
 *  (contract/vectors/booking-house.v1.json). Prices, units and taxes are the services' own and never written here. */
import type { BdHouse } from "./bookcloud.js";
import type { LiveBooking } from "./booklive.js";
import { STAYS } from "./stays.generated.js";

const hrWhole = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0, hrListed = (l: readonly string[], all: readonly string[]): boolean => new Set(l).size === l.length && l.every((x) => all.includes(x));
export const HR_MOST = { rooms: 60, near: 12, area: 80, city: 80, about: 2000, name: 80 } as const;
/** Why it cannot be written, or null: "page", "rooms", "rates" or "units". */
export function hrWhy(B: LiveBooking, place: string, x: BdHouse): string | null {
  const S = STAYS, r = x.rules; if (!(S.kinds as readonly string[]).includes(x.kind) || !hrWhole(x.stars) || x.stars > 5 || !hrListed(x.has, S.has) || x.area.length > HR_MOST.area || x.city.length > HR_MOST.city || x.about.length > HR_MOST.about) return "page"; if (r.quiet !== null && !(r.quiet.length === 2 && r.quiet.every((q) => hrWhole(q) && q < 1440))) return "page";
  if (x.near.length > HR_MOST.near || x.near.some((n) => !n.name.trim() || n.name.length > HR_MOST.name || !hrWhole(n.m))) return "page"; if (!x.rooms.length || x.rooms.length > HR_MOST.rooms || new Set(x.rooms.map((q) => q.id)).size !== x.rooms.length) return "rooms";
  for (const q of x.rooms) if ([q.bedrooms ?? 0, q.baths ?? 0].some((n) => !hrWhole(n) || n > 30) || !q.name.trim() || q.name.length > HR_MOST.name || !hrWhole(q.m2) || !hrWhole(q.fits) || q.fits < 1 || q.fits > 30 || !hrWhole(q.young) || q.young > 6 || !(q.view === "" || (S.views as readonly string[]).includes(q.view)) || !hrListed(q.has, S.room_has) || !q.beds.length || q.beds.some((b) => !(S.beds as readonly string[]).includes(b.kind) || !hrWhole(b.n) || b.n < 1 || b.n > 20)) return "rooms";
  const seen = new Set<string>(), on = new Map<string, readonly string[]>();
  for (const t of x.rates) {
    const v = B.service(t.service); if (!x.rooms.some((q) => q.id === t.room) || seen.has(t.service) || !(S.boards as readonly string[]).includes(t.board) || !hrWhole(t.meal) || (t.board === "none" && t.meal)) return "rates"; if (!v || v.place !== place || v.way !== "nights" || v.needs.length !== 1) return "rates";
    const had = on.get(t.room), n = v.needs[0]!; if (had && (had.length !== n.length || had.some((u) => !n.includes(u)))) return "units"; on.set(t.room, n); seen.add(t.service);      // one room is one set of units, however it is sold: so it is never sold twice
  }
  if ([x.chain ?? "", x.green ?? ""].some((w) => typeof w !== "string" || w.length > HR_MOST.name) || !hrListed(x.speaks ?? [], S.speaks) || !hrWhole(x.age ?? 0) || (x.age ?? 0) > S.age_most) return "page"; if ((x.later !== undefined && typeof x.later !== "boolean") || (x.regular_bp !== undefined && (!hrWhole(x.regular_bp) || x.regular_bp > 5_000))) return "page"; const days = x.days ?? [];
  if (new Set(days.map((d) => d.room)).size !== days.length || days.some((d) => { const v = B.service(d.service), n = v?.needs[0] ?? [], r = on.get(d.room); return !v || !r || v.place !== place || v.way !== "thing" || v.kind !== "space" || v.needs.length !== 1 || n.length !== r.length || n.some((u) => !r.includes(u)); })) return "page";
  if (on.size !== x.rooms.length) return "rates"; const used = [...on.values()].flat(); return new Set(used).size === used.length ? null : "units";
}
