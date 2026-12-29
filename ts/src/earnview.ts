/** Earned through LynkLayout, in LynkOmni's Control Center (LL piece 8; owner locked 26 December 2026; section 8): by day, week, month and year, by earning, channel and country,
 *  each currency apart, with expected, earned, received and given back side by side. It is a source and already counted in the lines of the books, so it is never added again.
 *  Totals only: no seller, order or person. On ts/src/layoutmoney.ts; the cloud's side is services/layout_money.py rows() and services/layout_books.py match(). Words ev_. */
import { noticeHtml } from "./errorbox.js";
import { lmPeriod, lmView } from "./layoutmoney.js";
import type { LmDay, LmSeen } from "./layoutmoney.js";
import { menuOrder } from "./navigation.js";

export interface EvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; country: (code: string) => string }
export interface EvData { rows: readonly LmDay[]; today: number; /** What the daily match found: nothing means that all agree. */ wrong: readonly { what: "payout" | "books"; ref: string; by: number; cur: string }[] }
type EvKind = "day" | "week" | "month" | "year"; type EvBy = "earning" | "channel" | "land";
export interface EvView { kind: EvKind; day: number; by: EvBy }
export const newEvView = (today: number): EvView => ({ kind: "month", day: today, by: "earning" });
const EV_KINDS: readonly EvKind[] = ["day", "week", "month", "year"], EV_KIND: Record<EvKind, string> = { day: "ev_day", week: "ev_week", month: "ev_month", year: "ev_year" }, EV_BY: Record<EvBy, string> = { earning: "ev_by_earning", channel: "ev_by_channel", land: "ev_by_land" };
const EV_EARN: Record<string, string> = { E1h: "ev_e1h", E1g: "ev_e1g", E2: "ev_e2", E3s: "ev_e3s", E3r: "ev_e3r", E3p: "ev_e3p", E4: "ev_e4", E5e: "ev_e5e", E5t: "ev_e5t", E6: "ev_e6", E7: "ev_e7", E8: "ev_e8", E9: "ev_e9", E10: "ev_e10", E11: "ev_e11", E14: "ev_e14", E15: "ev_e15", E16: "ev_e16", E17: "ev_e17" }, EV_CHANNEL = ["", "ev_c1", "ev_c2", "ev_c3", "ev_c4", "ev_c5"];
const evMoney = (L: EvLook, n: number, cur: string): string => { const f = new Intl.NumberFormat(L.lang, { style: "currency", currency: cur }); return f.format(n / 10 ** (f.resolvedOptions().maximumFractionDigits ?? 2)); };
const evDate = (L: EvLook, d: number, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(L.lang, { ...o, timeZone: "UTC" }).format(d * 86_400_000);
export function earnHtml(L: EvLook, d: EvData, v: EvView): string {
  const { t, esc } = L, [a, z] = lmPeriod(v.kind, v.day), all = lmView(d.rows, a, z), parts = lmView(d.rows, a, z, v.by), btn = (act: string, word: string, more = ""): string => `<button type="button" class="btn ghost" data-act="ev:${act}"${more}>${esc(t(word))}</button>`;
  const title = v.kind === "day" ? evDate(L, a, { dateStyle: "full" }) : v.kind === "week" ? `${evDate(L, a, { day: "numeric", month: "short" })} \u2013 ${evDate(L, z - 1, { day: "numeric", month: "short", year: "numeric" })}` : evDate(L, a, v.kind === "month" ? { month: "long", year: "numeric" } : { year: "numeric" });
  const name = (x: LmSeen): string => (v.by === "land" ? L.country(x.key) : t(v.by === "channel" ? EV_CHANNEL[Number(x.key)]! : EV_EARN[x.key]!)), cell = (x: LmSeen, k: "expected" | "earned" | "received" | "back"): string => `<div><dt>${esc(t(`ev_${k}`))}</dt><dd>${esc(evMoney(L, x[k], x.cur))}</dd></div>`;
  const four = (x: LmSeen): string => cell(x, "expected") + cell(x, "earned") + cell(x, "received") + cell(x, "back");
  const one = (x: LmSeen): string => `<section class="cc-block ev-cur"><h2 data-names="off">${esc(x.cur)}</h2><dl class="ev-four ev-big">${four(x)}</dl><ul class="ev-rows">${menuOrder(parts.filter((p) => p.cur === x.cur).map((p) => ({ id: p.key, label: name(p), p })), L.lang).map((r) => `<li><strong>${esc(r.label)}</strong><dl class="ev-four">${four(r.p)}</dl></li>`).join("")}</ul></section>`;
  const wrong = d.wrong.length ? d.wrong.map((w) => noticeHtml(t, { level: "warning", text: t(w.what === "payout" ? "ev_w_payout" : "ev_w_books", { ref: w.ref, amount: evMoney(L, w.by, w.cur) }), how: t("ev_w_how") })).join("") : noticeHtml(t, { level: "success", text: t("ev_agree") });
  return `<section class="cc-block"><h2>${esc(t("cp_layouts"))}</h2><p>${esc(t("ev_already"))}</p><div class="ev-tabs" role="group" aria-label="${esc(t("ev_period"))}">${EV_KINDS.map((k) => btn(`kind:${k}`, EV_KIND[k], ` aria-pressed="${k === v.kind}"`)).join("")}</div><div class="ev-move">${btn("go:-1", "ev_before")}<strong>${esc(title)}</strong>${btn("go:1", "ev_next", z > d.today ? ` disabled data-why="${esc(t("ev_no_next"))}"` : "")}</div>
    <div class="ev-tabs" role="group" aria-label="${esc(t("ev_by"))}">${(["earning", "channel", "land"] as const).map((k) => btn(`by:${k}`, EV_BY[k], ` aria-pressed="${k === v.by}"`)).join("")}</div></section>${all.map(one).join("") || `<section class="cc-block"><p class="cc-empty">${esc(t("ev_none"))}</p></section>`}<section class="cc-block"><h2>${esc(t("ev_match"))}</h2>${wrong}</section>`;
}
export function earnAct(v: EvView, today: number, act: string): boolean {
  const [k, w, x = ""] = act.split(":"); if (k !== "ev") return false; if (w === "kind") v.kind = x as EvKind; if (w === "by") v.by = x as EvBy;
  if (w === "go") { const [a, z] = lmPeriod(v.kind, v.day), to = x === "1" ? z : a - 1; if (to <= today) v.day = to; } return true;
}
