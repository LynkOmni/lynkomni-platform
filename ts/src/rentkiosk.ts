/** Rent paid at LynkKiosk (build section 13, row 69.14; rules in catalog/property.v1.json kiosk): a code from the tenant's own account, how much
 *  is due, and the payment partner's reader. LynkProperty's records are a door handed in (rkDoorFor); no event carries a name, a code or a place. */
import { PROPERTY } from "./property.generated.js";
import type { LiveProperty } from "./propertylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { noticeHtml } from "./errorbox.js";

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

// ---- the kiosk's screens: words kg_rent_ in web/schoolkiosk, acts rk: ----
export interface RkLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; money: (minor: number, currency: string) => string; time: (ms: number) => string; online: boolean }
export class RentKioskView {
  typed = ""; private why = "";
  constructor(public K: LiveRentKiosk, private now: () => number) {}
  clear(): void { this.typed = this.why = ""; this.K.end(); }
  input(k: string, v: string): boolean { if (k !== "rk:code") return false; this.typed = v.slice(0, 20); return true; }
  act(a: string, online: boolean): boolean {
    if (!a.startsWith("rk:")) return false; const k = a.slice(3); if (k === "go") { if (this.typed.trim()) { const r = this.K.enter(this.typed); this.typed = ""; this.why = r.ok ? "" : r.why ?? "code"; } } else if (k === "pay") { const r = this.K.pay(online); this.why = r.ok ? "" : r.why ?? ""; } return true;
  }
  html(L: RkLook): string {
    const { t, esc } = L, wrap = (s: string): string => `<div class="th kg" data-wait-area data-shape="form">${s}</div>`, off = L.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") });
    if (!this.K.who()) return wrap(noticeHtml(t, { level: "info", text: t("kg_closed"), how: t("kg_window") })); const s = this.K.shows();
    if (!s) { const wait = this.K.waits(), say = wait ? noticeHtml(t, { level: "warning", text: t("kg_pause"), how: t("kg_pause_how", { time: L.time(this.now() + wait * 1000) }) }) : this.why ? noticeHtml(t, { level: "error", field: "rk-code", text: t("kg_bad"), how: t("kg_bad_how") }) : "";
      return wrap(`<label class="fld" for="rk-code"><span>${esc(t("kg_code_today"))}</span><input id="rk-code" type="text" inputmode="numeric" autocomplete="off" dir="ltr" data-sensitive data-in="rk:code" aria-label="${esc(t("kg_code_today"))}" placeholder="0000 0000" value="${esc(this.typed)}"></label>${say}<button type="button" class="primary" data-act="rk:go">${esc(t("kg_go"))}</button><p class="note">${esc(t("kg_rent_where"))}</p>`); }
    const say = (icon: string, title: string, more: string): string => `<div class="kg-say" role="status">${L.icon(icon)}<h3>${title}</h3>${more}</div>`;
    if (s.state === "sent") return wrap(say("ui-pay-card", esc(t("kg_rent_tap")), `<p>${esc(t("kg_rent_wait"))}</p>`)); if (s.state === "confirmed" && s.paid) return wrap(say("ui-check", esc(t("kg_rent_paid", { amount: L.money(s.paid, s.currency) })), ""));
    if (s.due <= 0) return wrap(say("ui-check", esc(t("kg_rent_none")), ""));
    return wrap(`<h3 dir="auto">${esc(s.place)}</h3><p>${esc(t("kg_rent_due"))}</p><p class="kg-sum"><bdi>${esc(L.money(s.due, s.currency))}</bdi></p>${s.state === "failed" ? noticeHtml(t, { level: "warning", text: t("kg_rent_failed"), how: t("fd_check_retry") }) : ""}${off}<button type="button" class="primary" data-act="rk:pay"${L.online ? "" : " disabled"}>${esc(t("kg_rent_pay"))}</button>`);
  }
  /** The paper: the sum and the day, never whose rent it was. */
  slip(L: RkLook, day: string): string[] | null { const s = this.K.shows(); return s?.state === "confirmed" && s.paid ? [L.t("kg_rent_paid", { amount: L.money(s.paid, s.currency) }), s.place, day] : null; }
}
/** The sample kiosk of the demo: one tenant's rent, without LynkProperty's own records on the page. */
export function rkSample(now: () => number, pick: (below: number) => number, place: string, currency: string, unit: number): { K: LiveRentKiosk; pass: () => string; answer: (paid: boolean) => void } {
  const pays: { id: string; amount: number; state: RkPay }[] = []; const paid = (): number => pays.filter((p) => p.state === "confirmed").reduce((n, p) => n + p.amount, 0);
  const door: RkDoor = { today: () => new Date(now()).toISOString().slice(0, 10), mayOpen: (by) => by === "mia", holds: () => true, due: () => 450 * unit - paid(), currency: () => currency, place: () => place, pay: (_p, _l, amount) => { pays.push({ id: `y${pays.length + 1}`, amount, state: "sent" }); return { ok: true, id: `y${pays.length}` }; }, state: (id) => pays.find((p) => p.id === id)?.state ?? null, waiting: () => pays.find((p) => p.state === "sent")?.id ?? null };
  const K = new LiveRentKiosk(door, now, pick, String(pick(2 ** 31))); K.open("mia"); return { K, pass: () => K.pass("leo", "l1").code!, answer: (ok) => { const p = pays.find((x) => x.state === "sent"); if (p) p.state = ok ? "confirmed" : "failed"; } };
}
