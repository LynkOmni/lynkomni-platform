/** The screens of rent paid at LynkKiosk (build section 13, row 69.14), on ts/src/rentkiosk.ts. Words kg_rent_ in web/schoolkiosk; acts and inputs
 *  start with rk:. Never a tenant's name. */
import { noticeHtml } from "./errorbox.js";
import { LiveRentKiosk } from "./rentkiosk.js";
import type { RkDoor, RkPay } from "./rentkiosk.js";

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
