/** When a shop hands over its online orders, the days it is away and what wrapping a gift costs (rules: ts/src/markettimes.ts). The cloud
 *  (services/market_wishes.py) keeps them. Words: web/market (prefix mkd_w_). */
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import { miAwayProblem, miTimesProblem } from "./markettimes.js";
import type { MiAway, MiTimes } from "./markettimes.js";
import { mwDay } from "./marketwishview.js";
import type { CwDeskLook } from "./marketchoicedesk.js";

export interface TdDesk { times: MiTimes | null; away: MiAway | null; wrap: number | null; currency: string }
export type TdAsk = { what: "times"; times: MiTimes | null } | { what: "away"; away: MiAway | null } | { what: "wrap"; wrap: number | null };
export type TdLook = CwDeskLook & { today: number };
const TD_WHY: Record<string, string> = { hours: "mkd_w_e_hours", most: "mkd_f_e_whole" }, TD_LEAD = [30, 60, 120, 240, 1440, 2880];
const tdText = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const tdMin = (v: string): number => { const m = /^(\d{1,2}):(\d{2})$/.exec(v); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; };
const tdDate = (day: number): string => new Date(day * 86_400_000).toISOString().slice(0, 10), tdDay = (v: string): number => { const n = Date.parse(`${v}T00:00:00Z`); return Number.isNaN(n) ? -1 : n / 86_400_000; };

/** The desk's page of times: a row for each day with up to two parts, then the choices, then days away. */
export class TimesDesk {
  told: { text: string } | null = null; tried = ""; private rows: Record<string, [string, string][]>; private slot: number; private ahead: number; private lead: number; private most: string; private from = ""; private to = ""; private wrap: string | null = null;
  constructor(readonly d: TdDesk) { const x = d.times; this.rows = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [String(n), (x?.hours[String(n)] ?? []).map((s) => [tdText(s[0]!), tdText(s[1]!)])])); this.slot = x?.slot ?? 60; this.ahead = x?.ahead ?? 7; this.lead = x?.lead ?? 60; this.most = x?.most ? String(x.most) : ""; }
  private times(): MiTimes | null { const hours = Object.fromEntries(Object.entries(this.rows).filter(([, s]) => s.length).map(([d, s]) => [d, s.map(([a, b]) => [tdMin(a), tdMin(b)])])); return Object.keys(hours).length ? { hours, slot: this.slot, ahead: this.ahead, lead: this.lead, ...(this.most.trim() ? { most: /^\d{1,4}$/.test(this.most.trim()) ? Number(this.most) : -1 } : {}) } : null; }
  private away(): MiAway { return { from: tdDay(this.from), to: tdDay(this.to || this.from) }; }
  html(o: TdLook): string {
    const { t, esc } = o, off = o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`, day = (n: number): string => new Intl.DateTimeFormat(o.lang, { weekday: "long", timeZone: "UTC" }).format(new Date((3 + n) * 86_400_000)), unit = (n: number, u: "minute" | "hour" | "day"): string => new Intl.NumberFormat(o.lang, { style: "unit", unit: u, unitDisplay: "long" }).format(n), span = (n: number): string => (n % 1440 === 0 ? unit(n / 1440, "day") : n % 60 === 0 ? unit(n / 60, "hour") : unit(n, "minute"));
    const box = (d: string, i: number, k: 0 | 1, v: string): string => `<input class="text" type="time" placeholder="09:00" aria-label="${esc(`${day(Number(d))}: ${t(k ? "mkd_w_to" : "mkd_w_from")}`)}" value="${esc(v)}" data-in="ms:t:h-${d}-${i}-${k}">`;
    const rows = Object.entries(this.rows).map(([d, s]) => `<li><label class="ms-tick"><input type="checkbox" data-act="toggle:ms:t:day:${d}"${s.length ? " checked" : ""}><span>${esc(day(Number(d)))}</span></label>${s.length ? s.map(([a, b], i) => `<div class="ms-hours">${box(d, i, 0, a)}<span aria-hidden="true">–</span>${box(d, i, 1, b)}${i ? `<button type="button" class="ghost inline" data-act="ms:t:less:${d}"><span>${esc(t("mk_remove"))}</span></button>` : ""}</div>`).join("") + (s.length < 2 ? `<button type="button" class="ghost inline" data-act="ms:t:more:${d}"><span>${esc(t("mkd_w_more"))}</span></button>` : "") : `<p class="sub">${esc(t("mkd_w_closed"))}</p>`}</li>`).join("");
    const pick = (id: string, label: string, list: readonly number[], on: number, say: (n: number) => string): string => `<label class="ms-field" for="${id}"><span>${esc(t(label))}</span><select class="text" id="${id}" data-in="ms:t:${id}" data-order="fixed" data-why="time_size">${list.map((n) => `<option value="${n}"${n === on ? " selected" : ""}>${esc(say(n))}</option>`).join("")}</select></label>`;
    const x = this.times(), no = this.tried === "times" && x ? miTimesProblem(x) : null, bad = this.tried === "away" ? miAwayProblem(this.away(), o.today) : null, cur = this.d.away && this.d.away.to >= o.today ? this.d.away : null;
    return `${this.told ? noticeHtml(t, { level: "success", text: this.told.text }) : ""}<section class="card" data-form><h2>${esc(t("mkd_w_hours"))}</h2><ul class="ms-week" data-order="fixed" data-why="time_size">${rows}</ul>${pick("slot", "mkd_w_slot", MARKET.wishes.slot_minutes, this.slot, span)}${pick("ahead", "mkd_w_ahead", MARKET.wishes.days_ahead, this.ahead, (n) => unit(n, "day"))}${pick("lead", "mkd_w_lead", TD_LEAD, this.lead, span)}<label class="ms-field" for="tdMost"><span>${esc(t("mkd_w_most"))}</span><input class="text" id="tdMost" type="text" inputmode="numeric" autocomplete="off" dir="ltr" data-in="ms:t:most" placeholder="${esc(o.num(10))}" value="${esc(this.most)}"></label>${no ? noticeHtml(t, { level: "error", text: t(TD_WHY[no] ?? "mkd_choose"), ...(no === "most" ? { field: "tdMost" } : {}), how: t("fd_type_again") }) : ""}<div class="ms-acts"><button type="button" class="primary inline" data-send data-act="ms:t:times"${off}><span>${esc(t("mkd_o_save"))}</span></button></div></section>
      <section class="card" data-form><h2>${esc(t("mkd_w_away"))}</h2><p>${esc(t("mkd_w_away_how"))}</p>${cur ? `<p><strong>${esc(`${mwDay(cur.from, o.lang, true)} – ${mwDay(cur.to, o.lang, true)}`)}</strong></p><div class="ms-acts"><button type="button" class="ghost inline" data-act="ms:t:back"${off}><span>${esc(t("mk_remove"))}</span></button></div>` : `<div class="ms-hours"><label class="ms-field" for="tdFrom"><span>${esc(t("mkd_w_from"))}</span><input class="text" id="tdFrom" type="date" min="${tdDate(o.today)}" data-in="ms:t:from" placeholder="2027-01-31" value="${esc(this.from)}"></label><label class="ms-field" for="tdTo"><span>${esc(t("mkd_w_to"))}</span><input class="text" id="tdTo" type="date" min="${tdDate(o.today)}" data-in="ms:t:to" placeholder="2027-01-31" value="${esc(this.to)}"></label></div>${bad ? noticeHtml(t, { level: "error", text: t("mkd_w_e_away", { n: o.num(MARKET.wishes.away_longest_days) }), field: "tdTo", how: t("fd_type_again") }) : ""}<div class="ms-acts"><button type="button" class="primary inline" data-send data-act="ms:t:away"${off}><span>${esc(t("mkd_o_save"))}</span></button></div>`}</section>
      <section class="card" data-form><h2>${esc(t("mko_w_wrap"))}</h2><label class="ms-field" for="tdWrap"><span>${esc(t("mkd_w_wrap"))}</span><input class="text" id="tdWrap" type="text" inputmode="decimal" autocomplete="off" dir="ltr" data-in="ms:t:wrap" placeholder="${esc(o.num(2))}" value="${esc(this.wrap ?? (this.d.wrap === null ? "" : (this.d.wrap / 10 ** o.decimals).toFixed(o.decimals)))}"></label>${this.tried === "wrap" && this.wrap?.trim() && o.parse(this.wrap) === null ? noticeHtml(t, { level: "error", text: t("mkd_w_e_wrap"), field: "tdWrap", how: t("fd_type_again") }) : ""}<div class="ms-acts"><button type="button" class="primary inline" data-send data-act="ms:t:wrap"${off}><span>${esc(t("mkd_o_save"))}</span></button></div></section>`;
  }
  input(k: string, v: string): boolean {
    this.told = null; const m = /^h-(\d)-(\d)-(\d)$/.exec(k); if (m) { this.rows[m[1]!]![Number(m[2])]![Number(m[3])] = v; return false; }
    if (k === "slot") this.slot = Number(v); else if (k === "ahead") this.ahead = Number(v); else if (k === "lead") this.lead = Number(v); else if (k === "most") this.most = v; else if (k === "from") this.from = v; else if (k === "to") this.to = v; else if (k === "wrap") this.wrap = v; return false;
  }
  act(rest: string, o: TdLook): TdAsk | null {
    const [what = "", d = ""] = rest.split(":"), r = this.rows[d]; this.told = null;
    if (what === "day" && r) { this.rows[d] = r.length ? [] : [["09:00", "17:00"]]; return null; } if (what === "more" && r) { r.push(["", ""]); return null; } if (what === "less" && r) { r.pop(); return null; } if (!o.online) return null; this.tried = what;
    if (what === "times") { const x = this.times(); return x && miTimesProblem(x) ? null : { what, times: x }; }
    if (what === "away") return miAwayProblem(this.away(), o.today) ? null : { what, away: this.away() };
    if (what === "back") return { what: "away", away: null };
    if (what === "wrap") { const v = (this.wrap ?? "").trim(), n = v ? o.parse(v) : null; return this.wrap === null || (v && n === null) ? null : { what, wrap: n }; } return null;
  }
  kept(o: TdLook): void { this.tried = ""; this.told = { text: o.t("mkd_o_saved") }; }
}
