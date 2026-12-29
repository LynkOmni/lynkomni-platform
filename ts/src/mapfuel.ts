/** What a litre costs at a filling station, told by people who were there (MAP; the leader's options, 29 December 2026). The middle price of
 *  at least three different people of the last seven days, with how many and how old; until then nothing is shown. It is never a promise and
 *  nobody sees who told it. Rules: catalog/map.v1.json fuel_price; the reference is core/map_rules.py fuel_price. Words: web/map (mp_fp_). */
import { MAP_REG } from "./map.generated.js";
import type { LocPlace } from "./location.js";

export interface MfTold { fuel: string; minor: number; currency: string; t: number; by: string }
export interface MfPrice { minor: number; people: number; t: number }
export function mfPrice(told: readonly MfTold[], fuel: string, currency: string, now: number): MfPrice | null {
  const F = MAP_REG.fuel_price, last = new Map<string, MfTold>(), mid = (k: readonly MfTold[]): number => k.map((x) => x.minor).sort((a, b) => a - b)[(k.length - 1) >> 1]!;
  for (const x of [...told].sort((a, b) => a.t - b.t || a.minor - b.minor)) if (x.fuel === fuel && x.currency === currency && x.t > now - F.keep_s && x.t <= now && Number.isSafeInteger(x.minor) && x.minor > 0 && x.minor <= F.most_minor) last.set(x.by, x);
  const all = [...last.values()]; if (all.length < F.people) return null;
  const m = mid(all), near = all.filter((x) => Math.abs(x.minor - m) * 10_000 <= m * F.far_bp);
  return near.length < F.people ? null : { minor: mid(near), people: near.length, t: Math.max(...near.map((x) => x.t)) };
}
export interface MfHost { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; long: (s: number) => string; now: () => number; amount: (minor: number, currency: string) => string; btn: (act: string, text: string, o?: { main?: boolean; on?: boolean }) => string; field: (id: string, label: string, hint: string) => string;
  /** The money of the country the station is in, empty when not known. */ money: (at: LocPlace) => string; /** Petrol or diesel, as the person's vehicle burns. */ fuel: () => string;
  /** The typed price in whole minor units, null when it is none. */ typed: (currency: string) => number | null; clear: () => void; /** What the cloud knows of these stations. */ ask: (at: readonly LocPlace[], fuel: string, currency: string) => Promise<readonly (MfPrice | null)[]>; tell: (at: LocPlace, fuel: string, minor: number, currency: string) => Promise<boolean>; use: (minor: number, currency: string) => void; again: () => void }
export class MapFuel {
  private known = new Map<string, MfPrice | null>(); private open = ""; private said = "";
  constructor(private h: MfHost) {}
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private key(at: LocPlace): string { return `${at.join()}|${this.h.fuel()}`; }
  /** Asks once for stations not asked about yet; without internet nothing is shown beside them. */
  look(at: readonly LocPlace[]): void {
    const by = new Map<string, LocPlace[]>(); for (const p of at) { const c = this.h.money(p); if (c && !this.known.has(this.key(p))) by.set(c, [...(by.get(c) ?? []), p]); }
    for (const [c, l] of by) { const k = l.slice(0, MAP_REG.fuel_price.places_most).map((p) => this.key(p)); void this.h.ask(l.slice(0, MAP_REG.fuel_price.places_most), this.h.fuel(), c).then((r) => { k.forEach((x, i) => this.known.set(x, r[i] ?? null)); this.h.again(); }).catch(() => undefined); }
  }
  price(at: LocPlace): MfPrice | null { return this.known.get(this.key(at)) ?? null; }
  /** The cheapest of a list first, the ones without a price after them in the order they had. */
  sorted<T extends { at: LocPlace }>(list: readonly T[]): T[] { return list.map((x, i) => ({ x, i, p: this.price(x.at)?.minor ?? Infinity })).sort((a, b) => (a.p === b.p ? a.i - b.i : a.p - b.p)).map((x) => x.x); }
  html(at: LocPlace, i: string): string {
    const c = this.h.money(at); if (!c) return ""; const p = this.price(at), mine = this.open === i;
    return `<div class="mp-fuel"><p class="mp-sub">${p ? `<b>${this.X("mp_fp_is", { price: this.h.amount(p.minor, c), fuel: this.h.t(`mp_co_${this.h.fuel()}`) })}</b> ${this.X("mp_fp_who", { n: this.h.num(p.people), time: this.h.long(Math.max(60, this.h.now() - p.t)) })}` : this.X("mp_fp_none", { n: this.h.num(MAP_REG.fuel_price.people) })}</p>${mine ? `${this.h.field("fuel-told", this.h.t("mp_v_price", { currency: c }), this.h.num(150))}${this.said ? `<p role="status" class="mp-said">${this.h.esc(this.said)}</p>` : ""}` : ""}<div class="mp-row">${mine ? this.h.btn(`fp-send:${at.join("/")}`, this.h.t("mp_fp_send"), { main: true }) : this.h.btn(`fp-open:${i}`, this.h.t("mp_fp_tell"))}${p ? this.h.btn(`fp-use:${at.join("/")}`, this.h.t("mp_fp_use")) : ""}</div></div>`;
  }
  act(k: string, v: string): void {
    const at = v.split("/").map(Number) as unknown as LocPlace;
    if (k === "open") { this.open = v; this.said = ""; this.h.clear(); }
    else if (k === "use") { const p = this.price(at); if (p) this.h.use(p.minor, this.h.money(at)); }
    else if (k === "send") { const c = this.h.money(at), n = this.h.typed(c); if (n === null || n > MAP_REG.fuel_price.most_minor) { this.said = this.h.t("mp_fp_bad"); return; }
      void this.h.tell(at, this.h.fuel(), n, c).then((ok) => { this.said = this.h.t(ok ? "mp_fp_thanks" : "mp_op_no"); if (ok) { this.known.delete(this.key(at)); this.h.clear(); this.look([at]); } this.h.again(); }).catch(() => { this.said = this.h.t("mp_op_offline"); this.h.again(); }); }
  }
}
