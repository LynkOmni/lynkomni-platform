/** What fits and what is offered, for the pages that need no money rules of a layout (LL pieces 5 and 9; section 8; blueprint 64.12.12): parts of core/layout_order.py and
 *  core/layout_sell.py, held against their vectors like the rest. */
export interface LoHall { most: number; w: number; h: number }
/** How much of the hall stays unused, in basis points, or null when the layout does not fit. A hall may be turned. */
export function loFits(hall: LoHall, need: { people: number; w: number; h: number }): number | null { if (need.people > hall.most || !((need.w <= hall.w && need.h <= hall.h) || (need.w <= hall.h && need.h <= hall.w))) return null; return 10000 - Math.floor((need.people * 20000 + Math.max(1, hall.most)) / (2 * Math.max(1, hall.most))); }
/** Which places are offered to people who look for something that day: never those kept back, and never a wheelchair place, which stays for who needs it. */
export function lsOffered(places: readonly (readonly [string, boolean])[], keep: number, taken: readonly string[] = []): string[] { if (!Number.isSafeInteger(keep) || keep < 0) throw new RangeError("number"); const free = places.filter(([n, access]) => !access && !taken.includes(n)).map(([n]) => n); return free.slice(0, Math.max(0, free.length - keep)); }
