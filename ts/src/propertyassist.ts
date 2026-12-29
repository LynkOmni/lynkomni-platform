/** LynkAssist in LynkProperty (section 9B; rules in catalog/property.v1.json asking; the actions are in catalog/assist.v1.json). A plain
 *  question is answered with figures counted from the business's own records now, each with the records it came from; the screen puts
 *  them into words. A row is a unit, a day or a place, never a tenant's name. Nothing here changes a record, and nothing here screens
 *  anybody, says why somebody pays late, sends a notice, ends an agreement or raises a rent. */
import { PROPERTY } from "./property.generated.js";
import type { LiveUpkeep } from "./propertycare.js";
import { letAdd, letDays } from "./propertylive.js";
import type { LiveProperty } from "./propertylive.js";

const PA = PROPERTY.asking;
export type PaAsk = keyof typeof PA.asks;
export interface PaRow { place: string; unit: string | null; /** A day, or what a paper or a repair is about, in the business's own words or the register's. */ more: string; n: number; /** Set when `n` is money. */ currency: string | null }
export interface PaAnswer { q: PaAsk; unit: "money" | "days" | "bp" | "count"; rows: PaRow[]; /** Money in all, one line for each currency. */ totals: { currency: string; n: number; of: number | null }[]; day: string; source: "rent" | "agreements" | "deposits" | "repairs" | "papers" | "places" }
export type PaWait = "agreements" | "costs" | "payouts" | "deductions" | "prices";

export const paMay = (H: LiveProperty, who: string): PaAsk[] => (Object.keys(PA.asks) as PaAsk[]).filter((q) => H.can(who, PA.asks[q].roles));
/** What waits for somebody's yes, for those who may answer it: how many, never whose. */
export function paToday(H: LiveProperty, K: LiveUpkeep, who: string): { what: PaWait; n: number }[] {
  const all: [PaWait, readonly string[], number][] = [["agreements", PROPERTY.lease.approve, H.leases.filter((l) => !l.ok).length], ["costs", PROPERTY.owners.approve, H.costs.filter((x) => !x.ok).length], ["payouts", PROPERTY.owners.approve, H.payouts.filter((x) => x.state === "prepared").length], ["deductions", PROPERTY.deposit.approve, H.deposits.flatMap((x) => x.less).filter((x) => !x.ok && !x.settled).length], ["prices", PROPERTY.upkeep.approve, K.jobs.filter((j) => j.quote && !j.quote.ok).length]];
  return all.filter(([, roles, n]) => n > 0 && H.can(who, roles)).map(([what, , n]) => ({ what, n }));
}
const paTotals = (rows: PaRow[], of?: PaRow[]): PaAnswer["totals"] => {
  const sum = (l: PaRow[], c: string): number => l.filter((r) => r.currency === c).reduce((n, r) => n + r.n, 0);
  return [...new Set([...rows, ...(of ?? [])].map((r) => r.currency!))].sort().map((currency) => ({ currency, n: sum(rows, currency), of: of ? sum(of, currency) : null }));
};
/** Null when this person may not ask it. */
export function paAnswer(H: LiveProperty, K: LiveUpkeep, who: string, q: PaAsk): PaAnswer | null {
  if (!paMay(H, who).includes(q)) return null;
  const day = H.today(), out = (unit: PaAnswer["unit"], source: PaAnswer["source"], rows: PaRow[], totals: PaAnswer["totals"] = []): PaAnswer => ({ q, unit, rows, totals, day, source });
  const of = (lease: string) => { const u = H.unit(H.lease(lease)!.unit)!, p = H.place(u.place)!; return { place: p.id, unit: u.id, currency: p.currency }; };
  if (q === "rent_late" || q === "rent_soon") {
    const late = q === "rent_late", to = letAdd(day, PA.soon_days), by = new Map<string, PaRow>();
    for (const b of H.bills) {
      const n = H.open(b); if (n <= 0 || (late ? b.due >= day : b.due < day || b.due > to)) continue;
      const o = of(b.lease), k = late ? o.unit : `${o.place}|${b.due}`, r = by.get(k); if (r) { r.n += n; if (late && b.due < r.more) r.more = b.due; } else by.set(k, { place: o.place, unit: late ? o.unit : null, more: b.due, n, currency: o.currency });
    }
    const rows = [...by.values()].sort((a, b) => (a.more < b.more ? -1 : a.more > b.more ? 1 : b.n - a.n)); return out("money", "rent", rows, paTotals(rows));
  }
  if (q === "rent_in") {                                    // of what fell due since the first of the month, how much has really come
    const from = `${day.slice(0, 7)}-01`, due: PaRow[] = [], came: PaRow[] = [];
    for (const p of H.places) { const bills = H.bills.filter((b) => b.due >= from && b.due <= day && of(b.lease).place === p.id), all = bills.reduce((n, b) => n + b.amount - b.off, 0), got = bills.reduce((n, b) => n + b.amount - b.off - H.open(b), 0); if (all > 0) { due.push({ place: p.id, unit: null, more: "", n: all, currency: p.currency }); came.push({ place: p.id, unit: null, more: "", n: got, currency: p.currency }); } }
    return out("bp", "rent", came.map((r, i) => ({ ...r, n: Math.floor((r.n * 10_000) / due[i]!.n), currency: null })), paTotals(came, due));
  }
  if (q === "homes_empty") return out("days", "places", H.places.flatMap((p) => H.roll(p.id, day).filter((r) => r.status === "empty").map((r) => {
    const last = H.leases.filter((l) => l.unit === r.unit && H.signedAll(l)).map((l) => H.ends(l)).filter((e): e is string => e !== null && e < day).sort().at(-1) ?? null; return { place: p.id, unit: r.unit, more: last ? letAdd(last, 1) : "", n: last ? letDays(last, day) : -1, currency: null };
  })).sort((a, b) => b.n - a.n));
  if (q === "ending_soon") return out("days", "agreements", H.leases.flatMap((l) => { const e = H.signedAll(l) && H.state(l, day) === "running" ? H.ends(l) : null, left = e ? letDays(day, e) : -1; return e && left <= PA.ends_days ? [{ ...of(l.id), more: e, n: left, currency: null }] : []; }).sort((a, b) => a.n - b.n));
  if (q === "deposits_back") { const rows = H.deposits.flatMap((d) => { const n = H.toGiveBack(d.lease); return n > 0 ? [{ ...of(d.lease), more: H.ends(H.lease(d.lease)!) ?? "", n }] : []; }).sort((a, b) => (a.more < b.more ? -1 : 1)); return out("money", "deposits", rows, paTotals(rows)); }
  if (q === "repairs_open") { const now = K.now(); return out("days", "repairs", K.jobs.filter((j) => j.state === "new" || j.state === "given").map((j) => ({ place: j.place, unit: j.unit, more: j.kind, n: Math.max(0, Math.floor((now - (j.again.at(-1)?.t ?? j.t)) / 86_400)), currency: null })).sort((a, b) => b.n - a.n)); }
  return out("days", "papers", K.papersDue(PA.papers_days).map((x) => { const p = K.papers.find((y) => y.id === x.id)!; return { place: p.place, unit: p.unit, more: p.what, n: x.left, currency: null }; }));
}
