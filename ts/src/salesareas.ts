/** Sales by area (MAP; catalog/connections.v1.json stat-map): what was sold near each larger town, from invoices and from rows a business
 *  put in. A customer counts once in an area; an area with fewer customers than catalog/stats.v1.json public.min_group is only counted in
 *  "Other areas", which itself never stands for fewer than that, so nobody is found by taking one number from another. Everything adds up
 *  exactly to the total. Used by LynkStat (ts/src/salesareaview.ts). Money is whole minor units of the books' own currency. */
import type { LocPlace } from "./location.js";

/** One customer's sales: net of tax, credit notes taken off. place: a town or the customer's own name in the place book. */
export interface SlSale { customer: string; place: string; net: number }
export interface SlArea { name: string; at: LocPlace; customers: number; net: number; /** Basis points of everything sold; null when nothing was. */ share: number | null }
export interface SlReport { total: number; customers: number; areas: SlArea[]; other: { customers: number; net: number; share: number | null } | null; /** Customers nobody placed, by the name asked for. */ unplaced: string[]; /** Too few customers in all: nothing is shown. */ few: boolean; heat: { at: LocPlace; w: number }[] }

/** town: the larger town nearest to a place, or null when none is near. */
export function slReport(sales: readonly SlSale[], place: (name: string) => LocPlace | null, town: (at: LocPlace) => { name: string; at: LocPlace } | null, least: number): SlReport {
  const by = new Map<string, { place: string; net: number }>(), key = (s: string): string => s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  for (const s of sales) { const k = `${key(s.customer)}|${key(s.place)}`, x = by.get(k); if (x) x.net += s.net; else by.set(k, { place: s.place, net: s.net }); }
  const who = (rows: Iterable<string>): number => new Set([...rows].map((k) => k.split("|")[0])).size, all = [...by.entries()], total = all.reduce((n, [, x]) => n + x.net, 0), share = (n: number): number | null => (total > 0 ? Math.round((n * 10_000) / total) : null);
  const g = new Map<string, { name: string; at: LocPlace; keys: string[]; net: number }>(), rest = { keys: [] as string[], net: 0 }, unplaced = new Map<string, string>(), heat: SlReport["heat"] = [];
  for (const [k, x] of all) {
    const at = place(x.place); if (!at) { unplaced.set(key(x.place), x.place); rest.keys.push(k); rest.net += x.net; continue; }
    heat.push({ at, w: Math.max(0, x.net) }); const t = town(at); if (!t) { rest.keys.push(k); rest.net += x.net; continue; }
    const id = `${t.name}|${t.at.join()}`, a = g.get(id); if (a) { a.keys.push(k); a.net += x.net; } else g.set(id, { name: t.name, at: t.at, keys: [k], net: x.net });
  }
  let areas = [...g.values()].sort((a, b) => who(b.keys) - who(a.keys) || b.net - a.net || (a.name < b.name ? -1 : 1));
  const small = areas.filter((a) => who(a.keys) < least); areas = areas.filter((a) => who(a.keys) >= least);
  for (const a of small) { rest.keys.push(...a.keys); rest.net += a.net; }
  while (rest.keys.length && who(rest.keys) < least && areas.length) { const a = areas.pop()!; rest.keys.push(...a.keys); rest.net += a.net; }   // the next smallest joins, so the few are not found by taking away
  const customers = who(by.keys()), few = customers < least;
  return { total: few ? 0 : total, customers, few, unplaced: [...unplaced.values()].sort((a, b) => (a < b ? -1 : 1)), heat: few ? [] : heat,
    areas: few ? [] : areas.map((a) => ({ name: a.name, at: a.at, customers: who(a.keys), net: a.net, share: share(a.net) })).sort((a, b) => b.net - a.net || (a.name < b.name ? -1 : 1)),
    other: few || !rest.keys.length ? null : { customers: who(rest.keys), net: rest.net, share: share(rest.net) } };
}
