/** A person's own side of LynkGate (GATE UPDATE, master blueprint section 90; account.lynkomni.com/passes): the accounts, passes,
 *  parked car, valet ticket, permits, trips and charges that are theirs, read from the site's own engine (ts/src/gatelive.ts and
 *  ts/src/gateplacelive.ts) and never copied. A person sees only what is theirs; anything else answers not_yours. */
import type { GtPass, GtPassed, GtRes, GtStay, GtWay, LiveGate } from "./gatelive.js";
import type { GhPermit, LiveGatePlace } from "./gateplacelive.js";

const gyNo = (why: string): GtRes => ({ ok: false, why });
export class LiveMyGates {
  /** Where the car was left, as the person wrote it: kept with the parked car and gone when it leaves. */
  private spots = new Map<string, string>();
  /** mine: the ids of this person's accounts; stays: their parking tickets; valet: the code on their valet ticket. */
  constructor(public g: LiveGate, public h: LiveGatePlace, public me: string, public mine: string[] = [], public stays: string[] = [], public valet: string | null = null) {}
  accounts() { return this.g.accounts.filter((a) => this.mine.includes(a.id) && !a.closed); }
  /** Visitors this person invited, the ones still good first. */
  invited(): GtPass[] { const t = this.g.now(), good = (p: GtPass): number => (!p.cancelled && t < p.until && (p.entries === null || p.used.length < p.entries) ? 0 : 1); return this.g.passes.filter((p) => p.host === this.me).sort((a, b) => good(a) - good(b) || a.from - b.from || (a.id < b.id ? -1 : 1)); }
  invite(site: string, name: string, from: number, until: number): GtRes & { qr?: string } { return this.h.tenants.some((x) => x.people.includes(this.me)) ? this.h.tenantVisitor(name, from, until, this.me) : this.g.invite({ kind: "visitor", site, name, from, until }, this.me); }
  cancel(pass: string): GtRes { return this.g.passes.some((p) => p.id === pass && p.host === this.me) ? this.g.cancelPass(pass, this.me) : gyNo("not_yours"); }
  open(account: string, lane: string): GtRes { return this.mine.includes(account) ? this.g.openOwn(account, lane) : gyNo("not_yours"); }
  topUp(account: string, way: GtWay, amount: number): GtRes { return this.mine.includes(account) ? way === "cash" ? gyNo("way") : this.g.topUp(account, way, amount, this.me) : gyNo("not_yours"); }

  // ---- my car
  parked(): GtStay | null { return this.g.stays.find((s) => s.left === null && (this.stays.includes(s.id) || (s.account !== null && this.mine.includes(s.account)))) ?? null; }
  pay(way: GtWay): GtRes { const s = this.parked(); return !s ? gyNo("ticket_unknown") : way === "cash" ? gyNo("way") : this.g.payStay(s.id, way, this.me); }
  leftAt(text: string): GtRes { const s = this.parked(); if (!s) return gyNo("ticket_unknown"); if (text.trim()) this.spots.set(s.id, text.trim().slice(0, 80)); else this.spots.delete(s.id); return { ok: true }; }
  spot(): string { const s = this.parked(); for (const id of this.spots.keys()) if (id !== s?.id) this.spots.delete(id); return s ? this.spots.get(s.id) ?? "" : ""; }
  bring(): GtRes & { ahead?: number } { return this.valet === null ? gyNo("ticket_unknown") : this.h.bring(this.valet); }
  car(): { state: "parked" | "asked" | "brought"; ahead: number } | null {
    if (this.valet === null) return null; const c = this.g.codeOf(`VALET${this.valet}`), v = this.h.valet.find((x) => x.code === c && x.state !== "given"); if (!v) return null;
    return { state: v.state as "parked" | "asked" | "brought", ahead: this.h.valet.filter((x) => x.site === v.site && x.state === "asked" && v.asked !== null && x.asked! < v.asked).length };
  }

  // ---- permits
  permit(area: string): (GhPermit & { place: number }) | null { this.h.tick(); const p = this.h.permits.filter((x) => x.area === area && x.who === this.me && ["waiting", "offered", "held"].includes(x.state)).at(-1); return p ? { ...p, place: p.state === "waiting" ? this.h.place(p.id) : 0 } : null; }

  // ---- trips and charges
  private isMine = (p: GtPassed): boolean => !!p.who && (this.mine.includes(p.who) || this.stays.includes(p.who));
  /** Newest first. */
  trips(): GtPassed[] { return this.g.passed.filter(this.isMine).sort((a, b) => b.t - a.t || (a.id < b.id ? 1 : -1)); }
  /** What this month cost, less what was given back. */
  month(): number { const m = (t: number): string => new Date((t + this.g.offset) * 1000).toISOString().slice(0, 7), now = m(this.g.now()); return this.trips().filter((p) => m(p.t) === now).reduce((n, p) => n + p.price - (this.dispute(p.id)?.back ?? 0), 0); }
  dispute(passed: string) { return this.g.disputes.find((d) => d.passed === passed && this.g.passed.some((p) => p.id === passed && this.isMine(p))) ?? null; }
  wrong(passed: string, text: string): GtRes { return this.trips().some((p) => p.id === passed) ? this.g.dispute(passed, this.me, text) : gyNo("not_yours"); }
}
