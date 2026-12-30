/** How people find you (SEO UPDATE, blueprint 97; build table 97.6), inside LynkGrow and drawn only here from ts/src/found.ts: how many
 *  times the shop's pages were opened, how people came, what they opened and did, from where and in which language, and what to do next.
 *  Totals only: nobody is followed, and a group too small to show is said to be so. Words live in web/office (prefix hf_). The host binds
 *  data-act and data-in (of:hf:...). */
import { noticeHtml } from "./errorbox.js";
import { foReport } from "./found.js";
import type { FoGroups, FoPeriod, FoReport, FoRow, FoTier, FoTip } from "./found.js";
import { FOUND } from "./found.generated.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import type { DocSection, OutDoc, OutputKind } from "./outputs.js";
import { planPreviewHtml } from "./placeholder.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface HfCtx { t: Tf; icon: (id: string) => string; today: string; lang: () => string; tier?: () => string }
export const HF_PAGES = ["gr_found"] as const;
const hfEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const HF_TIERS = ["free", "plus", "pro", "max"] as const;
const HF_PERIOD: Record<FoPeriod, string> = { month: "hf_month", week: "hf_week", day: "hf_day" };
const HF_WAY: Record<string, string> = { search: "hf_w_search", link: "hf_w_link", code: "hf_w_code", message: "hf_w_message", typed: "hf_w_typed" };
/** Names, never translated. */
const HF_NAMES: Record<string, string> = { market: "LynkMarket", map: "LynkMap" };
const HF_ACT: Record<string, string> = { order: "hf_a_order", chat: "hf_a_chat", directions: "hf_a_directions", call: "hf_a_call" };
const HF_TIP: Record<string, string> = { language: "hf_t_language", search: "hf_t_search", pictures: "hf_t_pictures", code: "hf_t_code", map: "hf_t_map" };
/** The sample shop's items (sample names, never translated). */
const HF_ITEMS: Record<string, string> = { i1: "Café crème 250 g", i2: "Kivu honey", i3: "Rice 5 kg" };
const HF_FACTS = { languages: ["en"], search_on: true, no_picture: 4 };

/** The sample's totals: sixty-one days before today, the same every time, with more people at the end of each week. */
export function hfSample(today: number): FoRow[] {
  const rows: FoRow[] = [], add = (day: number, what: string, way: string, page: string, country: string, lang: string, n: number): void => { if (n > 0) rows.push({ day, what, way, page, country, lang, n }); };
  for (let back = 1; back <= 60; back++) {
    const d = today - back, more = d % 7 < 2 ? 3 : 0, up = back <= 30 ? 2 : 0;
    add(d, "open", "search", back % 3 ? "" : "i1", "RW", "en", 4 + up + (d % 4)); add(d, "open", "market", back % 2 ? "i1" : "i2", "RW", "rw", 3 + more + (d % 3)); add(d, "open", "code", "", "RW", "rw", 2 + more);
    add(d, "open", "link", "", back % 5 ? "KE" : "FR", back % 5 ? "sw" : "fr", d % 3); add(d, "open", "message", "i3", "RW", "en", back % 6 ? 0 : 2);
    add(d, "order", "", "i1", "", "", 1 + (d % 2)); add(d, "chat", "", "", "", "", d % 3 ? 0 : 2); add(d, "directions", "", "", "", "", back % 9 ? 0 : 1); add(d, "call", "", "", "", "", back === 4 || back === 20 ? 1 : 0);
  }
  return rows;
}

export class HfView {
  period: FoPeriod = "month"; sampleOn = false; private look = ""; private own: FoRow[] = [];
  constructor(private readonly c: HfCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  reset(): void { /* nothing half done stays open here */ }
  private get tier(): FoTier { const x = this.look || (this.c.tier?.() ?? "max"); return (HF_TIERS as readonly string[]).includes(x) ? x as FoTier : "max"; }
  private get day(): number { return Math.floor(Date.parse(`${this.c.today}T00:00:00Z`) / 86_400_000); }
  private get lang(): string { try { return Intl.getCanonicalLocales(this.c.lang().startsWith("xx") ? "en" : this.c.lang())[0] ?? "en"; } catch { return "en"; } }
  private n = (x: number): string => new Intl.NumberFormat(this.lang).format(x);
  private date = (d: number, short = false): string => new Intl.DateTimeFormat(this.lang, { ...(short ? { day: "numeric", month: "short" } : { dateStyle: "medium" }), timeZone: "UTC" }).format(d * 86_400_000);
  private named(kind: "region" | "language", code: string): string { try { return new Intl.DisplayNames([this.lang], { type: kind }).of(code) ?? code; } catch { return code; } }
  private report(): FoReport { const p = (FOUND.tiers[this.tier].periods as readonly string[]).includes(this.period) ? this.period : "month"; return foReport(this.own, this.tier, p, this.day, this.sampleOn ? HF_FACTS : {}); }
  private name(part: string, key: string): string {
    return part === "ways" ? HF_NAMES[key] ?? this.t(HF_WAY[key] ?? "hf_w_link") : part === "acts" ? this.t(HF_ACT[key] ?? "hf_a_order") : part === "countries" ? this.named("region", key) : part === "languages" ? this.named("language", key) : key ? HF_ITEMS[key] ?? key : this.t("hf_shop");
  }
  private static readonly PARTS = [["ways", "hf_ways"], ["pages", "hf_pages"], ["acts", "hf_acts"], ["countries", "pl_f_countries"], ["languages", "fb_col_languages"]] as const;
  private groups(part: string, title: string, g: FoGroups | undefined): string {
    if (!g) return "";
    const top = g.shown[0]?.[1] ?? 1, rows = g.shown.map(([k, n]) => `<li><span class="hf-k"><bdi>${hfEsc(this.name(part, k))}</bdi></span><strong class="of-num">${hfEsc(this.n(n))}</strong><span class="of-bar" aria-hidden="true"><i style="inline-size:${Math.round(n * 100 / top)}%"></i></span></li>`).join("");
    const rest = g.rest ? this.t("hf_rest", { n: this.n(g.rest) }) : g.hidden ? this.t("hf_hidden") : "";
    return `<section class="of-form" data-item="found_${part}"><h2>${hfEsc(this.t(title))}</h2>${rows ? `<ul class="hf-list" data-order="fixed" data-why="time_size">${rows}</ul>` : g.hidden ? "" : `<p class="note">${hfEsc(this.t("sd_none"))}</p>`}${rest ? `<p class="note">${hfEsc(rest)}</p>` : ""}</section>`;
  }
  private days(r: FoReport): string {
    if (!r.days) return "";
    const top = Math.max(1, ...r.days.map(([, n]) => n ?? 0)), seen = r.days.filter(([, n]) => n !== null) as [number, number][], best = seen.reduce((a, b) => (b[1] > a[1] ? b : a), seen[0] ?? [r.from, 0]);
    return `<section class="of-form acl-wide" data-item="found_days"><h2>${hfEsc(this.t("hf_days"))}</h2><div class="hf-days" role="img" aria-label="${hfEsc(this.t("hf_best", { day: this.date(best[0]), n: this.n(best[1]) }))}">${r.days.map(([d, n]) => `<span class="hf-day" title="${hfEsc(`${this.date(d)}: ${n === null ? this.t("hf_few", { n: FOUND.hide_below }) : this.n(n)}`)}"><i${n === null ? ' data-few=""' : ""} style="block-size:${n === null ? 8 : Math.max(2, Math.round(n * 100 / top))}%"></i></span>`).join("")}</div><p class="hf-ends"><span>${hfEsc(this.date(r.from, true))}</span><span>${hfEsc(this.date(r.to, true))}</span></p><p class="note">${hfEsc(this.t("hf_best", { day: this.date(best[0]), n: this.n(best[1]) }))}</p></section>`;
  }
  private tips(l: FoTip[] | undefined): string {
    if (!l?.length) return "";
    return `<section class="of-form" data-item="found_tips"><h2>${hfEsc(this.t("hf_tips"))}</h2><ul class="hf-tips" data-order="fixed" data-why="steps">${l.map((x) => `<li>${this.c.icon("ui-check")}<span>${hfEsc(this.t(HF_TIP[x.tip] ?? "hf_t_code", { n: this.n(x.n ?? 0), lang: x.lang ? this.named("language", x.lang) : "" }))}</span></li>`).join("")}</ul></section>`;
  }
  private change(r: FoReport): string {
    if (!r.change_bp) return "";
    const p = new Intl.NumberFormat(this.lang, { style: "percent", maximumFractionDigits: 1 }).format(Math.abs(r.change_bp) / 10_000); return `<p>${hfEsc(this.t(r.change_bp > 0 ? "hf_more" : "hf_less", { n: p }))}</p>`;
  }
  draw(_page: string): string {
    const T = FOUND.tiers[this.tier], r = this.report(), parts = T.parts as readonly string[], higher = HF_TIERS[HF_TIERS.indexOf(this.tier) + 1];
    const chips = `<div class="pk-chips" role="group" aria-label="${hfEsc(this.t("of_col_date"))}">${T.periods.map((p) => `<button type="button" class="pk-chip" data-act="of:hf:period:${p}" aria-pressed="${p === (T.periods as readonly string[]).find((x) => x === this.period) || (p === "month" && !(T.periods as readonly string[]).includes(this.period))}">${hfEsc(this.t(HF_PERIOD[p]))}</button>`).join("")}</div>`;
    const total = r.total === null ? noticeHtml(this.t, { level: "info", text: this.t("hf_few", { n: FOUND.hide_below }) }) : `<p class="hf-total"><strong>${hfEsc(this.n(r.total))}</strong> <span>${hfEsc(this.t("hf_total"))}</span></p>${this.change(r)}`;
    const empty = !this.own.length ? `<div class="of-empty"><p>${hfEsc(this.t("hf_none"))}</p><div class="acl-acts"><button type="button" class="primary" data-act="of:hf:sample">${hfEsc(this.t("so_load_sample"))}</button></div></div>` : "";
    const body = empty || `<section class="of-form acl-wide" data-item="found_total">${total}<p class="note">${hfEsc(`${this.date(r.from)} – ${this.date(r.to)}`)}</p></section><div class="hf-cols">${HfView.PARTS.map(([p, w]) => this.groups(p, w, r[p])).join("")}${this.tips(r.tips)}</div>${this.days(r)}${higher ? planPreviewHtml(this.t, "hf_higher", higher === "plus" ? "hf_what_plus" : higher === "pro" ? "hf_what_pro" : "hf_what_max") : ""}`;
    return `<h1>${hfEsc(this.t("of_page_gr_found"))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${hfEsc(this.t("gr_sample_on"))}</span></p>` : ""}<p class="note">${hfEsc(this.t("hf_rule", { n: FOUND.hide_below }))}</p>${chips}${body}${parts.includes("download") && this.own.length && r.total ? outputsHtml(this.t, hfEsc, "of:hf:out", "secondary") : ""}`;
  }
  /** The same figures as the page, as a file. */
  doc(): OutDoc {
    const r = this.report(), col = (p: string): readonly string[] => [this.t(p), this.t("hf_total")], sections: DocSection[] = [{ heading: this.t("hf_total"), lines: [r.total === null ? this.t("hf_few", { n: FOUND.hide_below }) : this.n(r.total)] }];
    for (const [p, w] of HfView.PARTS) { const g = r[p]; if (g) sections.push({ heading: this.t(w), table: { head: [this.t(w), this.t("hf_total")], rows: g.shown.map(([k, n]) => [this.name(p, k), String(n)]), num: [1] }, ...(g.hidden ? { lines: [g.rest ? this.t("hf_rest", { n: g.rest }) : this.t("hf_hidden")] } : {}) }); }
    if (r.days) sections.push({ heading: this.t("hf_days"), table: { head: col("of_col_date"), rows: r.days.map(([d, n]) => [this.date(d), n === null ? this.t("hf_few", { n: FOUND.hide_below }) : String(n)]), num: [1] } });
    return { title: this.t("of_page_gr_found"), about: [`${this.date(r.from)} – ${this.date(r.to)}`], sections, lang: this.lang, dir: typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "rtl" : "ltr", file: "how-people-find-you" };
  }
  act(a: string): boolean {
    if (!a.startsWith("of:hf:")) return false;
    const [, , k = "", v = ""] = a.split(":");
    if (k === "period" && v in FOUND.periods) this.period = v as FoPeriod;
    else if (k === "sample") { this.sampleOn = true; this.own = hfSample(this.day); }
    else if (k === "plan") this.look = v;                                                    // the review panel only
    else if (k === "out") deliverOutput(this.doc(), v as OutputKind);
    return true;
  }
}
