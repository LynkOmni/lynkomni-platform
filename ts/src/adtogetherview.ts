/** Sharing the costs with other businesses, and whether adverts really helped (LynkAds; build section 12), on ts/src/adshare.ts and adlift.ts. In
 *  real use services/ad_share.py keeps both; on a page that is not in the cloud yet they are samples. Words adp_sc_ and adp_lf_. */
import { adLifted } from "./adlift.js";
import type { AdLiftRow } from "./adlift.js";
import { AD_FORMATS } from "./adformats.generated.js";
import type { AdplLook } from "./adplanview.js";
import { adOwed, adShareBills, adShareWrong } from "./adshare.js";
import { randomBelow } from "./emulator.js";
import { check, handleFieldHtml, normalize } from "./usernames.js";

export interface AdtHost { today: () => number; spent: (campaign: string) => number; name: (campaign: string) => string; cents: (v: string) => number; ask: (fn: () => void) => void; log: (type: string, payload: Record<string, unknown>) => void }
interface AdtDeal { campaign: string; parts: Record<string, number>; said: string[]; most: Record<string, number>; billed: Record<string, number> }
interface AdtTest { on: string[]; off: string[]; last: number; rows: AdLiftRow[]; before: number; days: number; spent: number }
type AdtWrong = [string, string, Record<string, string | number>?];

export class AdTogether {
  deal: AdtDeal | null = null; tests: AdtTest[] = []; who = ""; part = "20"; most = ""; places = ""; days = "28";
  constructor(private h: AdtHost, private me: string) {}
  private owed(d: AdtDeal): Record<string, number> { const parts = Object.fromEntries(Object.entries(d.parts).filter(([k]) => k === this.me || d.said.includes(k))); return adOwed([[this.h.spent(d.campaign), parts]], this.me, Object.fromEntries(Object.entries(d.most).filter(([k]) => k in parts))); }
  private btn(L: AdplLook, act: string, word: string, main = false): string { return `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${L.esc(act)}">${L.esc(L.t(word))}</button>`; }
  private box(L: AdplLook, id: string, word: string, k: string, v: string, hint: string, mode: string, more = ""): string { return `<label class="sv-field" for="${id}"><span>${L.esc(L.t(word))}${more}</span><input class="text" id="${id}" data-in="adp:o_s_${k}" inputmode="${mode}" placeholder="${hint}" value="${L.esc(v)}" autocomplete="off"></label>`; }

  shareHtml(L: AdplLook, campaigns: readonly { id: string; name: string }[]): string {
    const { t, esc } = L, d = this.deal, pct = (n: number): string => new Intl.NumberFormat(L.locale, { style: "percent" }).format(n / 100), owes = d ? this.owed(d) : {}, bills = d ? adShareBills(owes, d.billed, this.me, false) : {};
    const row = (k: string, n: number): string => { const mine = k === this.me, yes = mine || d!.said.includes(k), sent = d!.billed[k] ?? 0;
      return `<li><span class="sv-main"><span class="sv-nm">${mine ? esc(t("adp_sc_mine")) : `<bdi data-names="off">@${esc(k)}</bdi>`}</span><span class="sv-sub">${esc(pct(n))}${mine ? "" : ` · ${esc(t(yes ? "adp_sc_yes" : "adp_c_waits"))}`}${d!.most[k] ? ` · ${esc(t("adp_sc_most"))}: ${esc(L.money(d!.most[k]!))}` : ""}</span>${yes && !mine ? `<span class="sv-sub">${esc(t("adp_sc_owes", { n: L.money(Math.max(0, (owes[k] ?? 0) - sent)) }))}${sent ? ` · ${esc(t("adp_sc_sent", { n: L.money(sent) }))}` : ""}</span>` : ""}</span>${mine ? `<span class="ad-num"><strong>${esc(L.money(owes[k] ?? 0))}</strong></span>` : ""}</li>`; };
    return `<h2>${esc(t("adp_sc_title"))}</h2><p class="sv-note">${esc(t("adp_sc_note"))}</p>${d ? `<p><strong dir="auto" data-names="off">${esc(this.h.name(d.campaign))}</strong> · ${esc(t("adp_spent"))}: ${esc(L.money(this.h.spent(d.campaign)))}</p><ul class="sv-rows">${Object.entries(d.parts).map(([k, n]) => row(k, n)).join("")}</ul>${Object.keys(bills).length ? `<p class="sv-btns">${this.btn(L, "o_s_bill", "adp_sc_bill", true)}</p>` : ""}` : ""}
      ${campaigns.length ? `${d ? "" : `<label class="sv-field" for="adtCamp"><span>${esc(t("adp_title"))}</span><select id="adtCamp" data-in="adp:o_s_camp">${campaigns.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select></label>`}
      ${handleFieldHtml({ id: "adtWho", kind: "business", value: this.who, label: t("adp_sc_who"), attrs: 'data-in="adp:o_s_who"' })}${this.box(L, "adtPart", "adp_sc_part", "part", this.part, "20", "numeric")}${this.box(L, "adtMost", "adp_sc_most", "most", this.most, "100.00", "decimal", " ($)")}<p class="sv-btns">${this.btn(L, "o_s_ask", "adp_sc_ask", !d)}</p>` : `<p class="sv-note">${esc(t("adp_none"))}</p>`}`;
  }
  liftHtml(L: AdplLook): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), today = this.h.today();
    const list = (word: string, x: readonly string[]): string => `<li><span class="sv-main"><span class="sv-nm">${esc(t(word))} (${num(x.length)})</span><span class="sv-sub" dir="auto" data-names="off">${esc(x.join(", "))}</span></span></li>`;
    return `<h2>${esc(t("adp_lf_title"))}</h2><p class="sv-note">${esc(t("adp_lf_note"))}</p>${this.tests.map((x) => {
      const r = today <= x.last ? null : adLifted(x.rows, x.before, x.days, x.spent), e = r?.extra;
      const say = !r ? t("adp_lf_wait", { n: L.day(x.last) }) : r.verdict === "helped" && e ? t("adp_lf_helped", { n: num(e[1]), a: num(e[0] ?? 0), b: num(e[2] ?? e[1]) }) : t(r.verdict === "hurt" ? "adp_lf_hurt" : r.verdict === "unsure" ? "adp_lf_unsure" : "adp_lf_few");
      return `<section class="ad-test"><p><strong>${esc(say)}</strong></p>${r?.each ? `<p>${esc(t("adp_lf_each", { n: L.money(r.each) }))}</p>` : ""}<ul class="sv-rows">${list("adp_lf_on", x.on)}${list("adp_lf_off", x.off)}</ul></section>`; }).join("")}
      <label class="sv-field" for="adtPlaces"><span>${esc(t("adp_lf_places"))}</span><textarea id="adtPlaces" rows="4" data-in="adp:o_s_places" data-draft="adp:o_s_places" placeholder="${esc(t("adp_x_town"))}">${esc(this.places)}</textarea></label>${this.box(L, "adtDays", "adp_days_n", "days", this.days, "28", "numeric")}<p class="sv-btns">${this.btn(L, "o_s_lift", "adp_lf_start", true)}</p>`;
  }

  input(k: string, v: string): void { if (k === "o_s_who") this.who = normalize(v); else if (k === "o_s_part") this.part = v; else if (k === "o_s_most") this.most = v; else if (k === "o_s_places") this.places = v; else if (k === "o_s_days") this.days = v; else if (k === "o_s_camp") this.camp = v; }
  private camp = "";
  /** What is wrong as [field, word, values], or the word to say when it is done; null when the act is not one of these. */
  act(w: string, campaigns: readonly { id: string }[], money: (n: number) => string): AdtWrong[] | string | null {
    const whole = (s: string): number => (/^\d+$/.test(s.trim()) ? Number(s) : 0);
    if (w === "o_s_ask") {
      const part = whole(this.part), most = this.most.trim() ? this.h.cents(this.most) : null, d = this.deal, now = d?.parts ?? { [this.me]: 100 }, left = now[this.me]! - part, wrong: AdtWrong[] = [];
      if (check(this.who).reason || this.who in now) wrong.push(["adtWho", "adp_e_handle"]); if (part < 1 || left < 1) wrong.push(["adtPart", "adp_e_part", { n: Math.max(1, now[this.me]! - 1) }]); if (most !== null && most < 1) wrong.push(["adtMost", "adp_e_least", { n: money(1) }]);
      const parts = { ...now, [this.me]: left, [this.who]: part }, caps = { ...(d?.most ?? {}), ...(most ? { [this.who]: most } : {}) }; if (wrong.length) return wrong; if (adShareWrong(this.me, parts, caps).length) return [["adtPart", "adp_e_part", { n: Math.max(1, now[this.me]! - 1) }]];
      const campaign = d?.campaign ?? (campaigns.some((c) => c.id === this.camp) ? this.camp : campaigns[0]!.id), name = this.who, next: AdtDeal = { campaign, parts, said: [...(d?.said ?? [])], most: caps, billed: { ...(d?.billed ?? {}) } };
      this.deal = next; this.who = this.most = ""; this.h.log("adshare.proposed", { parts: Object.keys(parts).length }); this.h.ask(() => { if (!next.said.includes(name)) next.said.push(name); this.deal?.said.includes(name) || this.deal?.said.push(name); }); return "adp_o_sent";
    }
    if (w === "o_s_bill" && this.deal) { const d = this.deal; for (const [k, n] of Object.entries(adShareBills(this.owed(d), d.billed, this.me, false))) d.billed[k] = (d.billed[k] ?? 0) + n; this.h.log("adshare.billed", {}); return "adp_o_sent"; }
    if (w === "o_s_lift") {
      const x = [...new Set(this.places.split("\n").map((p) => p.trim()).filter(Boolean))], R = AD_FORMATS.lift, days = whole(this.days), wrong: AdtWrong[] = []; if (x.length < 2 * R.pairs[0]) wrong.push(["adtPlaces", "adp_lf_need", { n: 2 * R.pairs[0] }]); if (days < R.days[0] || days > R.days[1]) wrong.push(["adtDays", "adp_e_days", { a: R.days[0], b: R.days[1] }]); if (wrong.length) return wrong;
      const on: string[] = [], off: string[] = []; for (let i = 0; i + 1 < x.length; i += 2) { const n = randomBelow(2); on.push(x[i + n]!); off.push(x[i + 1 - n]!); }
      this.tests.unshift({ on, off, last: this.h.today() + days - 1, rows: [], before: days, days, spent: 0 }); this.places = ""; this.h.log("adlift.planned", { pairs: on.length, days }); return "adp_ok_kept";
    }
    return null;
  }
}
