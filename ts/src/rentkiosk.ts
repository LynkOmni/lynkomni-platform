/** Rent paid at LynkKiosk (build section 13, row 69.14; rules in catalog/property.v1.json kiosk): a code from the tenant's own account, how much
 *  is due, and the payment partner's reader. LynkProperty's records are a door handed in (rkDoorFor); no event carries a name, a code or a place. */
import { PROPERTY } from "./property.generated.js";
import type { LiveProperty } from "./propertylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const RKR = PROPERTY.kiosk;
export type RkPay = "sent" | "confirmed" | "failed";
export interface RkRes { ok: boolean; why?: string; id?: string; code?: string }
export interface RkDoor {
  today: () => string; mayOpen: (by: string) => boolean; /** the agreement is this person's and still counts */ holds: (person: string, lease: string) => boolean;
  due: (lease: string) => number; currency: (lease: string) => string; place: (lease: string) => string; pay: (person: string, lease: string, amount: number) => RkRes; state: (pay: string) => RkPay | null; waiting: (lease: string) => string | null;
}
export function rkDoorFor(H: LiveProperty): RkDoor {
  return { today: () => H.today(), mayOpen: (by) => H.can(by, RKR.open), holds: (person, lease) => { const l = H.lease(lease); return !!l && l.tenants.includes(person) && H.signedAll(l); },
    due: (lease) => H.owed(lease), currency: (lease) => H.placeOf(H.lease(lease)!).currency, place: (lease) => { const l = H.lease(lease)!; return `${H.placeOf(l).name} · ${H.unit(l.unit)!.name}`; },
    pay: (person, lease, amount) => H.pay(person, lease, amount, "link"), state: (id) => H.pays.find((p) => p.id === id)?.state ?? null, waiting: (lease) => H.pays.find((p) => p.lease === lease && p.state === "sent")?.id ?? null };
}
const rkNo = (why: string): RkRes => ({ ok: false, why });
interface RkPass { digest: string; person: string; lease: string; day: string }
export class LiveRentKiosk {
  private passes: RkPass[] = []; private wrong = { n: 0, until: 0 }; private opened: { by: string; day: string } | null = null; private visit: { person: string; lease: string; pay: string; amount: number } | null = null;
  constructor(private door: RkDoor, private now: () => number, private pick: (below: number) => number, private salt: string) {}
  private print(code: string): string { return shaHex(sha256(shaUtf8(`${this.salt}|${code}`))); }
  open(by: string): RkRes { if (!this.door.mayOpen(by)) return rkNo("not_allowed"); this.opened = { by, day: this.door.today() }; return { ok: true }; }
  close(by: string): RkRes { if (!this.door.mayOpen(by)) return rkNo("not_allowed"); this.opened = null; return { ok: true }; }
  who(): string | null { const o = this.opened; return o && o.day === this.door.today() && this.door.mayOpen(o.by) ? o.by : null; }
  waits(): number { return this.wrong.until > this.now() ? Math.ceil((this.wrong.until - this.now()) / 1000) : 0; }
  /** In the tenant's own account: a code for today, shown once. A new one ends the one before. */
  pass(person: string, lease: string): RkRes {
    if (!this.door.holds(person, lease)) return rkNo("not_allowed"); const day = this.door.today(), top = 10 ** RKR.pass_digits; let code = ""; this.passes = this.passes.filter((p) => p.day === day && !(p.person === person && p.lease === lease));
    do code = String(this.pick(top)).padStart(RKR.pass_digits, "0"); while (/^(\d)\1+$/.test(code) || this.passes.some((p) => p.digest === this.print(code))); this.passes.push({ digest: this.print(code), person, lease, day }); return { ok: true, code };
  }
  enter(code: string): RkRes {
    if (!this.who()) return rkNo("closed"); if (this.waits()) return rkNo("wait"); const i = this.passes.findIndex((p) => p.digest === this.print(code.replace(/\D/g, "")) && p.day === this.door.today() && this.door.holds(p.person, p.lease));
    if (i < 0) { const n = this.wrong.until ? 1 : this.wrong.n + 1; this.wrong = { n, until: n >= RKR.tries ? this.now() + RKR.wait_seconds * 1000 : 0 }; return rkNo(n >= RKR.tries ? "wait" : "code"); }
    const p = this.passes.splice(i, 1)[0]!; this.wrong = { n: 0, until: 0 }; this.visit = { person: p.person, lease: p.lease, pay: this.door.waiting(p.lease) ?? "", amount: 0 }; return { ok: true };
  }
  get inside(): boolean { return this.visit !== null; }
  /** What the screen may show: the place, the currency and what is due today. */
  shows(): { place: string; currency: string; due: number; state: RkPay | null; paid: number } | null { const v = this.visit; return v ? { place: this.door.place(v.lease), currency: this.door.currency(v.lease), due: this.door.due(v.lease), state: v.pay ? this.door.state(v.pay) : null, paid: v.amount } : null; }
  pay(online: boolean): RkRes {
    const v = this.visit; if (!v) return rkNo("code"); if (!online) return rkNo("offline"); if (this.door.waiting(v.lease)) return rkNo("already"); const due = this.door.due(v.lease); if (due <= 0) return rkNo("nothing");
    const r = this.door.pay(v.person, v.lease, due); if (!r.ok) return r; v.pay = r.id!; v.amount = due; return { ok: true, id: r.id! };
  }
  /** The payment the partner still has to answer: a visit never ends by itself meanwhile. */
  busy(): boolean { return this.shows()?.state === "sent"; }
  end(): void { this.visit = null; }
}
