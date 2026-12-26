/** What a country's day is like, on the map (MAP; catalog/map-countries.v1.json through tools/map_country.py): plugs and power, the
 *  weekend, the next public holiday by the clock of the place, another calendar, and what shared transport is called. A country without a
 *  sourced fact gives none: never a guess. */
import { MAP_COUNTRIES } from "./mapcountries.generated.js";

export interface McPower { plugs: string[]; volts: number; hertz: number[] }
export interface McFacts { power: McPower | null; first_day: number; weekend: number[]; calendar: string | null; shared: readonly string[] }
const MC_DAY = 86_400_000, MC_START = Date.UTC(2026, 0, 1);

export function mcFacts(cc: string): McFacts | null {
  const r = MAP_COUNTRIES[cc]; if (!r) return null; const [p, v, h] = r[0].split(","), [first, from, to] = [...r[1]].map(Number) as [number, number, number], weekend: number[] = [];
  for (let d = from, i = 0; i < 7; d = (d % 7) + 1, i++) { weekend.push(d); if (d === to) break; }
  return { power: p ? { plugs: [...p], volts: Number(v), hertz: h!.split("/").map(Number) } : null, first_day: first, weekend, calendar: r[2] || null, shared: r[3] };
}
/** The next public holiday, today's included, by the date at the place. null when the known years are over. */
export function mcHoliday(cc: string, now: number, zone: string): { day: Date; days: number; estimated: boolean } | null {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now * 1000)).split("-").map(Number) as [number, number, number], today = Math.round((Date.UTC(y, m - 1, d) - MC_START) / MC_DAY);
  for (const x of MAP_COUNTRIES[cc]?.[4].split(",") ?? []) { const n = x ? parseInt(x, 36) : -1; if (n >= today) return { day: new Date(MC_START + n * MC_DAY), days: n - today, estimated: x.endsWith("~") }; }
  return null;
}
/** Every public holiday known for a country: [day since 1970, whether only estimated]. */
export function mcHolidays(cc: string): [number, boolean][] { return (MAP_COUNTRIES[cc]?.[4].split(",") ?? []).filter(Boolean).map((x) => [MC_START / MC_DAY + parseInt(x, 36), x.endsWith("~")]); }
/** The plugs of the second country, only when none of the first country's fits or the voltage is another one; null when nothing changes or is known. */
export function mcPlugs(from: string | null, to: string | null): McPower | null {
  const a = from && from !== to ? mcFacts(from)?.power : null, b = to ? mcFacts(to)?.power : null;
  return a && b && (!a.plugs.some((p) => b.plugs.includes(p)) || (a.volts < 160) !== (b.volts < 160)) ? b : null;
}
