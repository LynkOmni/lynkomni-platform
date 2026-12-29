/** Finding fuel and charging nearby (LynkStation, STATION UPDATE, master blueprint 88.17; LynkMap, catalog/map-places.v1.json station-map):
 *  what each station shows of itself, which are open now, and the cheapest first. A price carries the time it was told, so an old one is
 *  seen as old. Where the person is stays with the map part, on the phone (ts/src/maptools.ts). */
import { fmGroups } from "./fleetmap.js";
import type { FmShow } from "./fleetmap.js";
import type { LocPlace } from "./location.js";
import { STATION_RULES } from "./station.generated.js";
import type { FuGrade } from "./station.js";

export type FsWant = FuGrade | "charge";
/** hours: [weekday 0 Monday to 6, opens, closes] in minutes of the day; closes at or before opens is the next morning; empty: day and night.
 *  price: thousandths of a minor unit for a litre or a kWh. told: when the station last said so. */
export interface FsStation { id: string; name: string; at: LocPlace; offset: number; hours: readonly (readonly [number, number, number])[]; price: Partial<Record<FsWant, number>>; told: number; /** Its own money; a price in another one is shown as it is, after those in the driver's, and never compared. */ currency: string }
export interface FsNow { open: boolean; always: boolean; /** Closes when open, opens when closed; null when it never opens. */ next: number | null }
const FS_DAY = 1440, FS_WEEK = 7 * FS_DAY;

export function fsNow(s: Pick<FsStation, "hours" | "offset">, t: number): FsNow {
  if (!s.hours.length) return { open: true, always: true, next: null };
  const m = Math.floor((t + s.offset) / 60), at = (((m + 3 * FS_DAY) % FS_WEEK) + FS_WEEK) % FS_WEEK, start = t - ((t + s.offset) % 60);               // 1 January 1970 was a Thursday
  const spans = s.hours.map(([d, a, b]) => ({ from: d * FS_DAY + a, long: b > a ? b - a : b - a + FS_DAY })), left = (at_: number): number => Math.max(0, ...spans.map((x) => { const gone = (((at_ - x.from) % FS_WEEK) + FS_WEEK) % FS_WEEK; return gone < x.long ? x.long - gone : 0; }));
  let on = left(at); if (on) { for (let more = left((at + on) % FS_WEEK); more && on < FS_WEEK; more = left((at + on) % FS_WEEK)) on += more; return on >= FS_WEEK ? { open: true, always: true, next: null } : { open: true, always: false, next: start + on * 60 }; }
  return { open: false, always: false, next: start + Math.min(...spans.map((x) => (((x.from - at) % FS_WEEK) + FS_WEEK) % FS_WEEK)) * 60 };
}
/** A price nobody told again for a day: shown with its time, and never ranked as the cheapest. */
export const fsOld = (s: Pick<FsStation, "told">, t: number): boolean => t - s.told > STATION_RULES.find.price_fresh_h * 3600;
/** The stations that sell it, the cheapest fresh price first and then by name; those that are closed only when asked for, after the open ones. */
export function fsFind(all: readonly FsStation[], want: FsWant, t: number, home: string, closed = false): { s: FsStation; now: FsNow }[] {
  return all.filter((s) => s.price[want] !== undefined).map((s) => ({ s, now: fsNow(s, t) })).filter((x) => closed || x.now.open).sort((a, b) => Number(b.now.open) - Number(a.now.open) || Number(a.s.currency !== home) - Number(b.s.currency !== home) || Number(fsOld(a.s, t)) - Number(fsOld(b.s, t)) || (a.s.currency < b.s.currency ? -1 : a.s.currency > b.s.currency ? 1 : 0) || a.s.price[want]! - b.s.price[want]! || (a.s.name < b.s.name ? -1 : 1));
}
/** The same stations as marks: the price is on the mark. Those that would cover each other are one mark with the first of them, the best one,
 *  and how many more there are. short: the number alone for the small mark; its spoken name has the money. */
export function fsShow(list: readonly { s: FsStation }[], want: FsWant, on: string, act: string, label: string, price: (n: number, s: FsStation) => string, way: readonly LocPlace[] = [], straight = false, spots: readonly ({ x: number; y: number } | null)[] = [], short: (n: number, s: FsStation) => string = price): FmShow | null {
  if (!list.length) return null; const at = list.map((x) => x.s.at), one = (s: FsStation): string => price(s.price[want]!, s), brief = (s: FsStation): string => short(s.price[want]!, s);
  const groups = spots.length === list.length ? fmGroups(spots, 38, list.map((x) => brief(x.s).length * 8 + 24)) : at.map((_, i) => [i]), marks = groups.map((g) => { const all = g.map((i) => list[i]!.s), s = all[0]!; return { id: `s${s.id}`, at: s.at, text: `${brief(s)}${all.length > 1 ? ` +${all.length - 1}` : ""}`, look: "word" as const, press: { act: `${act}:${s.id}`, name: all.map((x) => `${x.name}, ${one(x)}`).join("; "), on: all.some((x) => x.id === on) } }; });
  return { key: `${list.map((x) => x.s.id).sort().join()}${way.length > 1 ? `>${on}` : ""}`, label: `${label}. ${list.map((x) => x.s.name).join(", ")}`, marks, fit: way.length > 1 ? [...way] : at, ...(way.length > 1 ? { paths: [{ pts: [...way], ...(straight ? { gap: true } : {}) }] } : {}), offer: { near: list.map(({ s }) => ({ at: s.at, name: `${s.name}, ${one(s)}`, act: `${act}:${s.id}` })) } };
}
