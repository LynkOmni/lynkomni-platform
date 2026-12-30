/** Free parking a shop gives its customers (GATE UPDATE, master blueprint section 90; catalog/gate.v1.json shops): a shop buys hours
 *  ahead, gives them by ticket or number plate, and gets back what a car did not use. The car park's own price rules stay in
 *  ts/src/gatelive.ts give and owed; the money goes through the gate's payments, and counts only on the provider's answer. */
import { GATE_RULES } from "./gate.generated.js";
import type { GtRes, GtStay, GtWay, LiveGate } from "./gatelive.js";

/** Hours on sale for shops. A changed price is a new pack, so what a shop paid never changes. */
export interface GhopPack { id: string; site: string; hours: number; price: number; on: boolean }
export interface GhopShop { id: string; site: string; name: string; people: string[]; left: number; closed: boolean }
export interface GhopBuy { id: string; shop: string; hours: number; amount: number; pay: string; state: "waiting" | "paid" | "failed"; t: number; by: string }
export interface GhopGiven { id: string; shop: string; stay: string; s: number; back: number; t: number; by: string; state: "given" | "used" | "taken_back" }

const hopNo = (why: string): GtRes => ({ ok: false, why }), hopOk = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;

export class LiveGateShops {
  packs: GhopPack[] = [];
  shops: GhopShop[] = [];
  buys: GhopBuy[] = [];
  given: GhopGiven[] = [];
  private n = 0;
  constructor(public g: LiveGate) {}
  private may(who: string): boolean { const r = this.g.people.find((p) => p.id === who)?.role; return !!r && (GATE_RULES.roles.manage as readonly string[]).includes(r); }
  shop(id: string): GhopShop | undefined { return this.shops.find((s) => s.id === id && !s.closed); }
  /** The shop a person works for at a site. */
  ofPerson(who: string, site?: string): GhopShop | undefined { return this.shops.find((s) => !s.closed && s.people.includes(who) && (!site || s.site === site)); }

  // ---- the car park
  addShop(x: { site: string; name: string; people: readonly string[] }, by: string): GtRes {
    if (!this.may(by)) return hopNo("not_allowed"); if (this.g.plan === "Free") return hopNo("higher_plan"); if (this.g.site(x.site)?.kind !== "parking") return hopNo("no_site"); if (!x.name.trim() || !x.people.some((p) => p.trim())) return hopNo("name_missing");
    if (this.shops.some((s) => !s.closed && s.site === x.site && (s.name === x.name.trim() || s.people.some((p) => x.people.includes(p))))) return hopNo("already_there");
    const id = `gshop${++this.n}`; this.shops.push({ id, site: x.site, name: x.name.trim(), people: x.people.map((p) => p.trim()).filter(Boolean), left: 0, closed: false }); return { ok: true, id };
  }
  /** Closed only when nothing it paid for is left, so no shop loses hours it bought. */
  closeShop(id: string, by: string): GtRes { const s = this.shop(id); if (!s) return hopNo("not_there"); if (!this.may(by)) return hopNo("not_allowed"); this.tick(); if (s.left || this.buys.some((b) => b.shop === id && b.state === "waiting") || this.given.some((q) => q.shop === id && q.state === "given")) return hopNo("hours_left"); s.closed = true; return { ok: true, id }; }
  addPack(x: { site: string; hours: number; price: number }, by: string): GtRes { if (!this.may(by)) return hopNo("not_allowed"); if (this.g.site(x.site)?.kind !== "parking") return hopNo("no_site"); if (!hopOk(x.hours) || !hopOk(x.price)) return hopNo("not_whole"); const id = `gpack${++this.n}`; this.packs.push({ ...x, id, on: true }); return { ok: true, id }; }
  offer(pack: string, on: boolean, by: string): GtRes { const p = this.packs.find((x) => x.id === pack); if (!p) return hopNo("no_item"); if (!this.may(by)) return hopNo("not_allowed"); p.on = on; return { ok: true, id: pack }; }
  /** Counts for each shop, and nothing about any car. */
  use(site: string, from: number, until: number): { shop: string; cars: number; hours: number; left: number }[] { this.tick(); return this.shops.filter((s) => s.site === site && !s.closed).map((s) => { const G = this.given.filter((q) => q.shop === s.id && q.state !== "taken_back" && q.t >= from && q.t < until); return { shop: s.id, cars: G.length, hours: Math.round(G.reduce((n, q) => n + q.s - q.back, 0) / 3_600), left: s.left }; }); }
  /** What shops paid for hours in a time, for the month's income. */
  income(site: string, from: number, until: number): number { return this.buys.filter((b) => b.state === "paid" && this.shops.find((s) => s.id === b.shop)?.site === site).filter((b) => { const t = this.g.paidAt(b.pay) ?? b.t; return t >= from && t < until; }).reduce((n, b) => n + b.amount, 0); }

  // ---- the shop
  /** Hours are the shop's only when the provider says the money came. */
  buy(pack: string, way: GtWay, by: string): GtRes {
    const p = this.packs.find((x) => x.id === pack && x.on), s = p && this.ofPerson(by, p.site); if (!p) return hopNo("no_item"); if (!s) return hopNo("not_allowed"); if (way === "cash") return hopNo("way"); if (this.buys.some((b) => b.shop === s.id && b.state === "waiting")) return hopNo("already");
    const id = `gkshop${++this.n}`, r = this.g.payFor(id, way, p.price, by); if (!r.ok) return r; this.buys.push({ id, shop: s.id, hours: p.hours, amount: p.price, pay: r.id!, state: "waiting", t: this.g.now(), by }); return { ok: true, id: r.id! };
  }
  /** The provider's answer, once. */
  answered(pay: string, ok: boolean): GtRes { const b = this.buys.find((x) => x.pay === pay); if (!b) return hopNo("no_payment"); this.g.answered(pay, ok); if (b.state !== "waiting") return { ok: true, id: b.id }; b.state = ok ? "paid" : "failed"; if (ok) this.shops.find((s) => s.id === b.shop)!.left += b.hours * 3_600; return { ok: true, id: b.id }; }
  /** A car that is parked now, by its ticket or its plate. Nothing else is told about it. */
  private car(site: string, code: string): GtStay | undefined { const n = /^\s*(\d{1,9})\s*$/.exec(code)?.[1], here = this.g.stays.filter((q) => q.site === site && q.left === null); return (n ? here.find((q) => q.id === `gt${Number(n)}`) : undefined) ?? (() => { const c = this.g.codeOf(code); return c ? here.find((q) => q.plate === c) : undefined; })(); }
  give(code: string, hours: number, by: string, shop = this.ofPerson(by)?.id ?? ""): GtRes {
    const s = this.shop(shop); if (!s || !s.people.includes(by)) return hopNo("not_allowed"); if (!this.g.online) return hopNo("needs_internet"); if (!(GATE_RULES.shops.give_hours as readonly number[]).includes(hours)) return hopNo("not_whole"); if (!code.trim()) return hopNo("ticket_unknown"); this.tick();
    const q = this.car(s.site, code), n = hours * 3_600; if (!q) return hopNo("ticket_unknown"); if (s.left < n) return hopNo("no_hours"); const r = this.g.give(q.id, s.id, n); if (!r.ok) return r;
    s.left -= n; const id = `ggiven${++this.n}`; this.given.push({ id, shop: s.id, stay: q.id, s: n, back: 0, t: this.g.now(), by, state: "given" }); return { ok: true, id };
  }
  takeBack(id: string, by: string): GtRes { const x = this.given.find((q) => q.id === id), s = x && this.shop(x.shop); if (!x || !s) return hopNo("not_there"); if (!s.people.includes(by)) return hopNo("not_allowed"); this.tick(); if (x.state !== "given") return hopNo("ticket_used"); const r = this.g.ungive(x.stay, s.id, x.s); if (!r.ok) return r; x.state = "taken_back"; x.back = x.s; s.left += x.s; return { ok: true, id }; }
  /** What this shop gave, newest first; only its own. */
  mine(by: string, from = 0): GhopGiven[] { const s = this.ofPerson(by); return s ? this.given.filter((q) => q.shop === s.id && q.t >= from).sort((a, b) => b.t - a.t || (a.id < b.id ? 1 : -1)).map((q) => ({ ...q })) : []; }
  /** A car that left: hours it did not use go back, to the shop that gave last first. Old rows forget which ticket it was. */
  tick(): void {
    const t = this.g.now(); for (const stay of new Set(this.given.filter((q) => q.state === "given").map((q) => q.stay))) {
      const q = this.g.stays.find((x) => x.id === stay); if (!q || q.left === null) continue; const G = this.given.filter((x) => x.stay === stay && x.state === "given").reverse(); let over = Math.max(0, G.reduce((n, x) => n + x.s, 0) - (q.left - q.came > this.g.parkingAt(q.site, q.came).free_s ? q.left - q.came : 0));
      for (const x of G) { x.back = Math.min(x.s, over); over -= x.back; x.state = "used"; this.shops.find((s) => s.id === x.shop)!.left += x.back; }
    }
    for (const x of this.given) if (x.stay && x.state !== "given" && t - x.t > GATE_RULES.shops.keep_days * 86_400) x.stay = "";
  }
}
