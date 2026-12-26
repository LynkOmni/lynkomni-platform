/** The page "Get ready" of Your ads outside LynkOmni (build section 12): the days off that are coming, with an ad planned for each in one press; the
 *  product list with what a platform would refuse and why; and the subjects and sites an ad never stands beside. Words adp_rd_ of web/advert. */
import { AD_AVOID, AD_STOPS, adDoctor, adSeasons, adSite } from "./adready.js";
import type { AdDoctorGood, AdSeason } from "./adready.js";

export interface AdReadyLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; day: (d: number) => string; btn: { primary: string; secondary: string } }
export interface AdReadyHost { today: () => number; days: () => readonly (readonly [number, boolean])[]; goods: () => readonly AdDoctorGood[]; may: () => boolean; plan: (s: AdSeason) => void; changed: (subjects: number, sites: number) => void }
const ARV_BAD: Readonly<Record<string, string>> = { no_name: "adp_rd_no_name", long_name: "adp_rd_long", same_name: "adp_rd_same", capitals: "adp_rd_caps", no_price: "adp_rd_no_price", no_photo: "adp_rd_no_photo", none_left: "adp_sold_out" };
const ARV_SUBJECT: Readonly<Record<string, string>> = { adult: "adp_rd_adult", violence: "adp_rd_violence", hate: "adp_rd_hate", accidents: "adp_rd_accidents", alcohol: "adp_rd_alcohol", games: "adp_rd_games", news: "adp_rd_news", politics: "adp_rd_politics", religion: "adp_rd_religion" };

export class AdReadyPage {
  subjects: string[] = []; sites: string[] = []; site = ""; wrong = false;
  constructor(private h: AdReadyHost) {}
  act(w: string, v: string): boolean {
    if (w === "o_rd_plan") { const s = adSeasons(this.h.days(), this.h.today()).find((x) => x.day === Number(v)); if (s) this.h.plan(s); return true; }
    if (!this.h.may()) return false;
    if (w === "o_rd_subject" && AD_AVOID.choose.includes(v)) { this.subjects = this.subjects.includes(v) ? this.subjects.filter((x) => x !== v) : [...this.subjects, v]; this.told(); return true; }
    if (w === "o_rd_site") { const s = adSite(this.site); this.wrong = !s; if (s) { if (!this.sites.includes(s) && this.sites.length < AD_AVOID.sites) this.sites.push(s); this.site = ""; this.told(); } return true; }
    if (w === "o_rd_off") { this.sites = this.sites.filter((x) => x !== v); this.told(); return true; }
    return false;
  }
  private told(): void { this.h.changed(this.subjects.length, this.sites.length); }
  input(w: string, v: string): "typed" | "" { if (w !== "o_rd_site") return ""; this.site = v; this.wrong = false; return "typed"; }
  html(L: AdReadyLook, problem: (text: string) => string): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), all = this.h.goods(), bad = adDoctor(all), some = all.filter((g) => bad[g.id]), days = adSeasons(this.h.days(), this.h.today());
    const may = this.h.may(), word = (k: string): string => t(ARV_SUBJECT[k]!), own = may ? AD_AVOID.choose : this.subjects, tick = (k: string): string => may ? `<label class="ad-tick" for="adRd_${k}"><input type="checkbox" id="adRd_${k}" data-act="adp:o_rd_subject:${k}"${this.subjects.includes(k) ? " checked" : ""}><span>${esc(word(k))}</span></label>` : `<p>${esc(word(k))}</p>`;
    const line = (g: AdDoctorGood): string => { const b = bad[g.id]!; return `<li><span class="sv-main"><span class="sv-nm" dir="auto">${esc(g.name?.trim() || t("adp_rd_no_name"))}</span>${b.filter((c) => c !== "no_name").map((c) => `<span class="sv-sub">${esc(t(ARV_BAD[c]!))}</span>`).join("")}${b.some((c) => AD_STOPS.includes(c)) ? `<span class="sv-sub"><strong>${esc(t("adp_rd_out"))}</strong></span>` : ""}</span></li>`; };
    return `<h2>${esc(t("adp_rd_title"))}</h2>
      <h3>${esc(t("adp_rd_days"))}</h3>${days.length ? `<ul class="sv-rows ad-offs">${days.map((s) => `<li><span class="sv-main"><span class="sv-nm">${esc(L.day(s.day))}</span>${s.estimated ? `<span class="sv-sub">${esc(t("adp_rd_may_move"))}</span>` : ""}</span><button type="button" class="${L.btn.secondary}" data-act="adp:o_rd_plan:${s.day}" aria-label="${esc(`${t("adp_new")}: ${L.day(s.day)}`)}">${esc(t("adp_new"))}</button></li>`).join("")}</ul>` : `<p class="sv-note">${esc(t("adp_rd_no_days"))}</p>`}
      <h3>${esc(t("adp_products"))}</h3><p class="sv-note">${esc(t("adp_rd_ok", { n: num(all.length - some.length), a: num(all.length) }))}</p>${some.length ? `<ul class="sv-rows">${some.map(line).join("")}</ul>` : ""}
      <h3>${esc(t("adp_rd_never"))}</h3><p class="sv-note">${esc(t("adp_rd_always"))}</p><ul class="ad-why">${AD_AVOID.always.map((k) => `<li>${esc(word(k))}</li>`).join("")}</ul>${own.length ? `<fieldset class="ad-pickgoods"><legend>${esc(t("adp_rd_also"))}</legend>${[...own].sort((a, b) => word(a).localeCompare(word(b), L.locale)).map(tick).join("")}</fieldset>` : ""}
      ${this.sites.length ? `<ul class="sv-rows ad-offs">${this.sites.map((s) => `<li><span class="sv-main"><span class="sv-nm" data-names="off"><bdi dir="ltr">${esc(s)}</bdi></span></span>${may ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_rd_off:${esc(s)}" aria-label="${esc(`${t("adp_c_remove")}: ${s}`)}">${esc(t("adp_c_remove"))}</button>` : ""}</li>`).join("")}</ul>` : ""}
      ${may ? `<label class="sv-field" for="adRdSite"><span>${esc(t("adp_rd_site"))}</span><input class="text" id="adRdSite" dir="ltr" inputmode="url" autocapitalize="none" spellcheck="false" autocomplete="off" data-in="adp:o_rd_site" placeholder="example.com" value="${esc(this.site)}"></label>${this.wrong ? problem(t("adp_rd_bad_site")) : ""}<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_rd_site">${esc(t("adp_rd_add"))}</button></p>` : ""}<p class="sv-note">${esc(t("adp_rd_cannot"))}</p>`;
  }
}
