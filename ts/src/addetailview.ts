/** What a platform says about one ad, on the page (ADS piece 7; improvements 179 to 182): by age, gender, device and hour, how far a video was watched, how
 *  it judges the ad, and for how many days a sale counts there. Rules: ts/src/addetail.ts; cloud: services/ad_detail.py. Words adp_dt_ of web/advert. */
import { AD_REPORT, adCounted, adDaysOk, adJudged, adParts, adReportOf, adVideo } from "./addetail.js";
import type { AdCounted, AdKind } from "./addetail.js";
import { noticeHtml } from "./errorbox.js";

/** The platform's own answer for one campaign. */
export interface AdSaid { age?: Record<string, [number, number | null]>; gender?: Record<string, [number, number | null]>; device?: Record<string, [number, number | null]>; hour?: Record<string, [number, number | null]>; country?: Record<string, [number, number | null]>; town?: Record<string, [number, number | null]>; shown?: Record<string, [number, number | null]>; search?: Record<string, [number, number | null]>; video?: number[]; judged?: Record<string, number>; seen?: number | null }
export interface AdDetailRun { id: string; keys: readonly string[]; said: Readonly<Record<string, AdSaid>>; spent: (k: string) => number; results: (k: string) => number; counts: Record<string, AdCounted[]>; live: boolean }
export interface AdDetailLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string }; money: (cents: number) => string; country?: (code: string) => string }
export interface AdDetailHost { of: (key: string) => string; name: (platform: string) => string; may: () => boolean; online: () => boolean; today: () => number; /** the name of a place of a platform */ place?: (id: string) => string; /** whether words may be left out of the searches there, for the ad on the page */ leave?: (k: string, word: string) => boolean; log: (type: string, payload: Record<string, unknown>) => void }
const ADV_PART: Readonly<Record<string, string>> = { age: "adp_se_age", gender: "adp_dt_gender", device: "adp_se_devices", hour: "adp_dt_hour", country: "adp_country", town: "adp_ch_town", shown: "adp_ch_shown", search: "adp_ch_search", video: "adp_video" };
const ADV_KEY: Readonly<Record<string, string>> = { women: "adp_se_women", men: "adp_se_men", unknown: "adp_dt_unknown", phone: "adp_su_phone", tablet: "adp_su_tablet", computer: "adp_su_computer", tv: "adp_su_tv" };
const ADV_SPOT: Readonly<Record<string, string>> = { feed: "adp_ch_feed", stories: "adp_ch_stories", short: "adp_fam_short", search: "adp_fam_search", video: "adp_video", market: "adp_ch_market" };
const ADV_VIDEO = ["adp_dt_v0", "adp_dt_v1", "adp_dt_v2", "adp_dt_v3", "adp_dt_v4"], ADV_LEVEL = ["", "adp_dt_l1", "adp_dt_l2", "adp_dt_l3"];
const ADV_JUDGE: Readonly<Record<string, readonly [string, string]>> = { fit: ["adp_dt_fit", "adp_dt_fit_x"], pull: ["adp_dt_pull", "adp_dt_pull_x"], page: ["adp_dt_page", "adp_dt_page_x"] };

export class AdDetailPage {
  key = ""; part = "age"; click = ""; view = ""; bad = false; kept = false;
  constructor(private h: AdDetailHost) {}
  /** The days a sale counts for at a platform now. */
  days(r: AdDetailRun, k: string): [number, number] | null { const e = adReportOf(this.h.of(k)), p = r.counts[k]; return p?.length ? [p[p.length - 1]![1], p[p.length - 1]![2]] : e ? [e.start[0], e.start[1]] : null; }
  private at(r: AdDetailRun): string { const all = this.keys(r); return all.includes(this.key) ? this.key : all[0] ?? ""; }
  private keys(r: AdDetailRun): string[] { return r.keys.filter((k) => adReportOf(this.h.of(k))); }
  private put(r: AdDetailRun, k: string, click: number, view: number): void {
    const was = this.days(r, k); if (!was || (was[0] === click && was[1] === view)) return; const p = (r.counts[k] ??= [[this.h.today(), ...was]]); p.push([this.h.today(), click, view]); this.h.log("addetail.counts", { campaign: r.id, platform: k, click, view });
  }
  act(r: AdDetailRun, a: string, v: string): boolean {
    if (a === "o_dt_at") { this.key = v; this.click = this.view = ""; this.bad = this.kept = false; return true; } if (a === "o_dt_part") { this.part = v; this.kept = false; return true; }
    if (!this.h.may() || !this.h.online() || !r.live) return a === "o_dt_save" || a === "o_dt_alike"; this.kept = false;
    if (a === "o_dt_save") { const k = this.at(r), [c, w] = this.typed(r, k); this.bad = !adDaysOk(this.h.of(k), c, w); if (!this.bad) { this.put(r, k, c, w); this.click = this.view = ""; this.kept = true; } return true; }
    if (a === "o_dt_alike") { for (const k of this.keys(r)) if (adDaysOk(this.h.of(k), ...AD_REPORT.alike)) this.put(r, k, ...AD_REPORT.alike); this.click = this.view = ""; this.bad = false; this.kept = true; return true; }
    return false;
  }
  input(w: string, v: string): boolean { if (w === "o_dt_click") this.click = v; else if (w === "o_dt_view") this.view = v; else return false; return true; }
  private typed(r: AdDetailRun, k: string): [number, number] { const d = this.days(r, k)!, n = (x: string, y: number): number => (x === "" ? y : /^\d{1,3}$/.test(x.trim()) ? Number(x) : NaN); return [n(this.click, d[0]), n(this.view, d[1])]; }
  /** For the result page: how long each platform still counted a sale in this time. */
  countedHtml(L: AdDetailLook, runs: readonly AdDetailRun[], a: number, b: number): string {
    const out = new Map<string, [number, number][]>(); for (const r of runs) for (const k of this.keys(r)) { const p = this.h.of(k), l = out.get(p) ?? []; for (const w of adCounted(r.counts[k] ?? [[a, ...this.days(r, k)!]], a, b)) if (!l.some((x) => x[0] === w[0] && x[1] === w[1])) l.push(w); out.set(p, l); }
    return out.size ? `<h3>${L.esc(L.t("adp_dt_counts"))}</h3><ul class="sv-rows">${[...out].map(([p, l]) => `<li><span class="sv-main"><span class="sv-nm" data-names="off">${L.esc(this.h.name(p))}</span>${l.map((w) => `<span class="sv-sub">${L.esc(this.line(L, w))}</span>`).join("")}</span></li>`).join("")}</ul>` : "";
  }
  private line(L: AdDetailLook, [c, v]: readonly [number, number]): string { const n = (x: number): string => new Intl.NumberFormat(L.locale).format(x); return `${L.t("adp_dt_click")}: ${n(c)} · ${L.t("adp_dt_view")}: ${n(v)}`; }
  private partHtml(L: AdDetailLook, kind: AdKind, r: AdDetailRun, k: string, a: AdSaid): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), p = adParts(kind, a[kind]!, r.spent(k), r.results(k)), head = [t(ADV_PART[kind]!), t("adp_spent"), t("adp_o_results"), t("adp_r_each")];
    const spot = (x: string): string => { const [a = "", s = ""] = x.split("/"); return `${this.h.place?.(a) ?? a}${s ? ` · ${t(ADV_SPOT[s]!)}` : ""}`; }, free = kind === "town" || kind === "search", order = Object.keys(a[kind]!);
    const name = (x: string): string => (kind === "country" ? L.country?.(x) ?? x : kind === "shown" ? spot(x) : free ? x : kind === "hour" ? new Intl.DateTimeFormat(L.locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(Number(x) * 3_600_000)) : ADV_KEY[x] ? t(ADV_KEY[x]!) : x);
    const row = (n: string, spent: number, got: number | "few" | null, each: number | null, dear: boolean, x = ""): string => `<tr><th scope="row"${free && x ? ' dir="auto" data-names="off"' : ""}>${esc(n)}${kind === "search" && x && r.live && this.h.may() && this.h.leave?.(k, x) ? ` <button type="button" class="${L.btn.secondary}" data-act="adp:o_ch_no:${esc(`${k}~${order.indexOf(x)}`)}" aria-label="${esc(`${t("adp_ch_no_word")}: ${n}`)}">${esc(t("adp_ch_no_word"))}</button>` : ""}${dear ? ` <span class="sv-sub">${esc(t("adp_dt_dear"))}</span>` : ""}</th>${[L.money(spent), got === "few" ? `${num(1)}–${num(4)}` : got === null ? "–" : num(got), each === null ? "–" : L.money(each)].map((c, i) => `<td class="of-num" data-h="${esc(head[i + 1]!)}">${esc(c)}</td>`).join("")}</tr>`;
    return `<div class="ad-table ad-cards" tabindex="0" role="region" aria-label="${esc(head[0]!)}"><table class="of-table"><thead><tr>${head.map((x, i) => `<th scope="col"${i ? ' class="of-num"' : ""}>${esc(x)}</th>`).join("")}</tr></thead><tbody>${p.rows.map((x) => row(name(x[0]), x[1], x[2], x[3], x[4], x[0])).join("")}${p.rest[0] || p.rest[1] ? row(t("adp_dt_rest"), p.rest[0], p.rest[1], null, false) : ""}</tbody></table></div>`;
  }
  html(L: AdDetailLook, r: AdDetailRun): string {
    const all = this.keys(r), k = this.at(r); if (!k) return ""; const { t, esc } = L, e = adReportOf(this.h.of(k))!, a = r.said[k] ?? {}, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), pct = (x: number): string => new Intl.NumberFormat(L.locale, { style: "percent", maximumFractionDigits: 0 }).format(x / 10_000);
    const video = e.video ? adVideo(a.video) : null, parts = [...e.kinds.filter((x) => a[x] && Object.keys(a[x]!).length), ...(video ? ["video"] : [])], at = parts.includes(this.part) ? this.part : parts[0], judged = adJudged(this.h.of(k), a.judged, a.seen ?? null), may = this.h.may() && r.live, d = this.days(r, k)!;
    const chip = (act: string, on: boolean, word: string, off = false): string => `<button type="button" class="${L.btn.secondary}" aria-pressed="${on}" data-act="adp:${act}"${off ? ' data-names="off"' : ""}>${esc(word)}</button>`;
    const pick = (id: string, word: string, act: string, list: readonly number[], v: string, now: number): string => (e.any ? `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><input class="text" id="${id}" data-in="adp:${act}" inputmode="numeric" placeholder="${num(now)}" value="${esc(v === "" ? String(now) : v)}" autocomplete="off"></label>` : `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><select id="${id}" data-in="adp:${act}">${list.map((n) => `<option value="${n}"${n === Number(v === "" ? now : v) ? " selected" : ""}>${num(n)}</option>`).join("")}</select></label>`);
    return `<h3 id="adDt">${esc(t("adp_dt_title"))}</h3>${all.length > 1 ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_where"))}">${all.map((x) => chip(`o_dt_at:${x}`, x === k, this.h.name(this.h.of(x)), true)).join("")}</div>` : ""}
      ${parts.length ? `<div class="sv-chips" role="group" aria-label="${esc(t("adp_dt_title"))}">${parts.map((x) => chip(`o_dt_part:${x}`, x === at, t(ADV_PART[x]!))).join("")}</div>${at === "video" ? `<ul class="sv-rows">${video!.of.map((x, i) => `<li><span class="sv-main"><span class="sv-nm">${esc(t(ADV_VIDEO[i]!))}</span>${video!.left === i ? `<span class="sv-sub">${esc(t("adp_dt_left"))}</span>` : ""}</span><strong>${esc(pct(x))}</strong></li>`).join("")}</ul>` : this.partHtml(L, at as AdKind, r, k, a)}` : `<p class="sv-note">${esc(t("adp_dt_none"))}</p>`}
      ${judged ? `<h3>${esc(t("adp_dt_judged"))}</h3>${judged === "few" ? `<p class="sv-note">${esc(t("adp_dt_few", { n: num(e.judge!.least!) }))}</p>` : `<ul class="sv-rows">${judged.map(([x, n]) => `<li><span class="sv-main"><span class="sv-nm">${esc(t(ADV_JUDGE[x]![0]))}</span>${n === 1 ? `<span class="sv-sub">${esc(t(ADV_JUDGE[x]![1]))}</span>` : ""}</span><span>${esc(t(ADV_LEVEL[n]!))}</span></li>`).join("")}</ul>`}` : ""}
      <h3>${esc(t("adp_dt_counts"))}</h3><p class="sv-note">${esc(this.line(L, d))}</p>${this.kept ? noticeHtml(t, { level: "success", text: t("adp_ok_kept") }) : ""}${may ? `${this.bad ? noticeHtml(t, { level: "error", field: "adDtClick", text: t("adp_dt_e", { a: `${num(e.click[0]!)}–${num(e.click[1]!)}`, b: `${num(e.view[0]!)}–${num(e.view[1]!)}` }), how: t("adp_edit") }) : ""}<div class="ad-two">${pick("adDtClick", "adp_dt_click", "o_dt_click", e.click, this.click, d[0])}${pick("adDtView", "adp_dt_view", "o_dt_view", e.view, this.view, d[1])}</div>
      <p class="sv-note">${esc(t("adp_dt_counts_h"))}</p>${this.h.online() ? `<p class="sv-btns">${`<button type="button" class="${L.btn.secondary}" data-act="adp:o_dt_save">${esc(t("adp_save"))}</button>`}${all.length > 1 ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_dt_alike">${esc(t("adp_dt_alike"))}</button>` : ""}</p>` : `<p class="sv-note">${esc(t("adp_dt_online"))}</p>`}` : ""}`;
  }
}
