/** The monthly reports of a health place on the staff's screen (MED, section 121; figures from ts/src/medreport.ts), to print or to save. */
import { medDayOf, medMinuteOf } from "./medday.js";
import type { LiveMed } from "./medcare.js";
import { medReport } from "./medreport.js";
import type { MedCount } from "./medreport.js";
import { outputsHtml, OUTPUT_KINDS } from "./outputs.js";
import type { DocSection, OutDoc, OutputKind } from "./outputs.js";

export interface MedReportHost { t: (k: string, v?: Record<string, string | number>) => string; esc: (x: string) => string; num: (n: number) => string; money: (c: number) => string; locale: () => string; lang: () => string; dir: () => "ltr" | "rtl"; tz: () => string; M: () => LiveMed; me: () => string; hidden: () => boolean; draw: () => void; who: (id: string) => string; test: (x: string) => string; place: () => string; out: (d: OutDoc, k: OutputKind) => void }
const RV_WORD: Readonly<Record<string, string>> = { visits: "md_visits", new: "md_new_people", missed: "md_missed", red: "hc_c_red", tests: "hc_tests", medicines: "hc_medicines", vaccines: "md_vaccines", referrals: "md_referrals", billed: "md_billed", insurer: "hc_cover", cash: "mb_cash", electronic: "mb_el", unpaid: "mb_unpaid" };

export class MedReportView {
  private back = 0;
  constructor(private readonly h: MedReportHost) {}
  clear(): void { this.back = 0; }
  /** The first day of the month `n` months ago, on the place's own clock. */
  private month(n: number): string { const [y, m] = medDayOf(this.h.M().clock(), this.h.tz()).split("-").map(Number) as [number, number], d = new Date(Date.UTC(y, m - 1 - n, 1)); return d.toISOString().slice(0, 10); }
  private name(n: number): string { return new Intl.DateTimeFormat(this.h.locale(), { timeZone: "UTC", month: "long", year: "numeric" }).format(Date.parse(`${this.month(n)}T12:00:00Z`)); }
  private at(n: number): number { const d = this.month(n), z = this.h.tz(); return medMinuteOf(d, "00:00", z) ?? medMinuteOf(d, "01:00", z)!; }
  private parts(): { title: string; rows: [string, string][] }[] {
    const { t, num, money } = this.h, r = medReport(this.h.M(), this.at(this.back), this.at(this.back - 1)), n = (x: MedCount): string => (x.n === null ? t("md_few") : num(x.n)), group = (title: string, l: MedCount[], w: (x: string) => string) => ({ title, rows: l.map((x): [string, string] => [w(x.what), n(x)]) });
    return [group(t("md_visits"), r.counts, (x) => t(RV_WORD[x]!)), { title: t("mb_money"), rows: r.money.map((x): [string, string] => [t(RV_WORD[x.what]!), money(x.cents)]) }, group(t("md_staff"), r.staff, this.h.who), group(t("hc_tests"), r.tests, this.h.test), group(t("hc_medicines"), r.medicines, (x) => x)].filter((x) => x.rows.length);
  }
  html(): string {
    const { t, esc } = this.h; if (this.h.hidden() || !this.h.M().can(this.h.me(), "reports")) return `<h2>${esc(t("md_reports"))}</h2>`;
    return `<h2>${esc(t("md_reports"))}</h2><label class="field" for="f_rp_month"><span>${esc(t("md_month"))}</span><select id="f_rp_month" data-field="rp_month" data-order="fixed" data-why="time_size">${Array.from({ length: 12 }, (_, i) => `<option value="${i}"${i === this.back ? " selected" : ""}>${esc(this.name(i))}</option>`).join("")}</select></label>
      <div class="lines">${this.parts().map((x) => `<section class="card" aria-label="${esc(x.title)}"><h3>${esc(x.title)}</h3><dl class="mb-sum rp-sum">${x.rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl></section>`).join("")}</div>${outputsHtml(t, esc, "rp:out")}`;
  }
  typed(id: string, value: string): boolean { if (id !== "rp_month") return false; const n = Number(value); this.back = Number.isInteger(n) && n >= 0 && n < 12 ? n : 0; this.h.draw(); return true; }
  doc(): OutDoc { const { t } = this.h, m = this.name(this.back), title = t("md_reports"); return { title, about: [this.h.place(), m], sections: this.parts().map((x): DocSection => ({ heading: x.title, table: { head: [x.title, ""], rows: x.rows, num: [1] } })), lang: this.h.lang(), dir: this.h.dir(), file: `${title}-${this.month(this.back).slice(0, 7)}` }; }
  act(a: string): boolean { if (!a.startsWith("rp:out:")) return false; const k = OUTPUT_KINDS.find((x) => x === a.slice(7)); if (k && !this.h.hidden() && this.h.M().can(this.h.me(), "reports")) this.h.out(this.doc(), k); return true; }
}
