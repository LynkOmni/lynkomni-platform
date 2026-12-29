/** "Your adverts" (app.lynkomni.com/business/adverts; build section 12, blueprint 67.14, 79.10 and 93.6): where a business writes an
 *  advert, sets its budget, sends it to a person, follows it and sees its invoices. Drawn only here, in the browser and in the Business
 *  app, on the real rules of ts/src/adsales.ts. Words adp_ (web/advert). Acts and boxes are adp:<what>:<value>. */
import { AdBillPage } from "./adownview.js";
import { AdSalesDesk, adFloor, adProblems, adSpent, sponsorCents } from "./adsales.js";
import type { AdCountry, AdHow, AdPlan, SoldAd } from "./adsales.js";
import { AD_SALES } from "./adsales.generated.js";
import { AdOut } from "./adoutview.js";
import type { AdPlaceName } from "./adwhere.js";
import type { LocPlace } from "./location.js";
import { AD_PAY_LEAST, AdPurse, adGross } from "./adprepaid.js";
import { adMediaHtml } from "./admediaview.js";
import type { AdLeadPhone } from "./adleadview.js";
import type { AdGood } from "./admediaview.js";
import { adReadsRight } from "./adlayoutview.js";
import { AdStudio } from "./adstudio.js";
import type { AdMedia, AdShape } from "./admedia.js";
import { noticeHtml, summaryHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

/** What services/ad_sales.py report() gives the advertiser: totals only; null stands for a number too small to show. days: what counted. */
export interface AdpCount { seen: number | null; clicks: number | null; sales: number | null; days: Record<string, readonly [number, number]> }
export interface AdpLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; lang: string; locale: string; btn: { primary: string; secondary: string };
  money: (cents: number) => string; day: (day: number) => string; country: (code: string) => string; language: string }
export interface AdpHost { /** the shared phone field of the page */ phone?: AdLeadPhone; /** the languages an ad may be written in; a device with its own keyboard */ languages?: () => readonly string[]; keyboard?: () => boolean; /** the shop's own name, colour and logo (Brand look) */ brand?: () => { name: string; colour: string; logo: string }; /** the shop's own products, with their names, prices and what is left; without them an advert has no products */ products?: () => readonly AdGood[]; me: string; org: string; at: () => number; online: () => boolean; countries: () => Record<string, AdCountry>; home: () => string; sample: boolean; later: (fn: () => void) => void; log: (type: string, payload: Record<string, unknown>) => void }
interface AdpForm { id: string; name: string; stream: string; how: AdHow; countries: string[]; about: string; words: string; price: string; day: string; total: string; start: string; end: string }

const ADP_STREAM: Readonly<Record<string, string>> = { places: "adp_st_places", receipts: "adp_st_receipts", till: "adp_st_till", dashboard: "adp_st_dashboard", screens: "adp_st_screens", listings: "adp_st_listings", suppliers: "adp_st_suppliers", offers: "adp_st_offers", sponsor: "adp_st_sponsor", bookings: "adp_st_bookings" };
const ADP_HOW: Readonly<Record<AdHow, string>> = { cpm: "adp_h_cpm", cpc: "adp_h_cpc", share: "adp_h_share", month: "adp_h_month" };
const ADP_ABOUT: Readonly<Record<string, string>> = { food: "adp_c_food", goods: "adp_c_goods", services: "adp_c_services", travel: "adp_c_travel", other: "adp_c_other", special: "adp_c_special" };
const ADP_STATE: Readonly<Record<string, string>> = { draft: "adp_s_draft", checking: "adp_s_checking", approved: "adp_s_approved", change: "adp_s_change", refused: "adp_s_refused", paused: "adp_s_paused", ended: "adp_s_ended" };
const ADP_RULE: Readonly<Record<string, string>> = { scam: "adp_r_scam", harm: "adp_r_harm", untrue: "adp_r_untrue", unsuitable: "adp_r_unsuitable" };
const ADP_STREAMS = AD_SALES.streams as unknown as Readonly<Record<string, { how: AdHow[]; places: string[] }>>;
const adpDay = (iso: string): number => { const m = Date.parse(`${iso}T00:00:00Z`); return Number.isFinite(m) ? Math.floor(m / 86_400_000) : -1; };
const adpIso = (day: number): string => new Date(day * 86_400_000).toISOString().slice(0, 10);
/** An amount as a person types it, in any script's digits, as whole cents; -1 when it is not an amount. */
export function adpCents(text: string): number {
  const plain = [...text.trim()].map((c) => { if (!/\p{Nd}/u.test(c)) return c === "٫" ? "." : c; let n = 0, cp = c.codePointAt(0)!; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(cp - 1))) { cp--; n++; } return String(n); }).join("").replace(/[$\s]/g, "");
  const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(plain); return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : -1;
}
const MEDIA_CODE: ReadonlySet<string> = new Set(["format", "file", "cards", "type", "picture", "small", "description", "codec", "heavy", "video_size", "length", "cover", "captions", "captions_long", "card_words", "products"]);
const adpText = (cents: number): string => (cents / 100).toFixed(2);

export class AdPages {
  open = ""; edit: "" | "budget" | "words" = ""; form: AdpForm | null = null; msg: Notice | null = null; wrong: [string, string][] = []; tab: "in" | "out" = "in"; studio = new AdStudio("listings", () => this.h.products?.() ?? []); outside: AdOut | null = null;
  purse = new AdPurse(); pay = "20.00"; private paying = 0;
  budget = { day: "", total: "" }; words = ""; private n = 100;
  private kitted(L: AdpLook): string {
    this.studio.again = () => { this.h.later(() => undefined); }; this.studio.kit = { brand: () => this.h.brand?.() ?? { name: "", colour: "", logo: "" }, goods: () => this.h.products?.() ?? [], offers: () => ({}), day: L.day, say: () => ({ head: "", text: this.form?.words ?? "" }), link: () => "", lang: () => L.lang, rtl: adReadsRight }; return this.studio.html(L);
  }
  readonly billP: AdBillPage = new AdBillPage({ countries: () => Object.keys(this.h.countries()), home: () => this.h.home(), name: () => this.h.brand?.().name ?? "", may: () => true, log: (a, b) => { this.h.log(a, b); } });
  constructor(public D: AdSalesDesk, public counts: Record<string, AdpCount>, private h: AdpHost) {}

  private get today(): number { return Math.floor(this.h.at() / 1440); }
  private milli(a: SoldAd): number { return adSpent(a, this.counts[a.id]?.days ?? {}); }
  private cents(a: SoldAd): number { return a.how === "month" ? (["approved", "paused", "ended"].includes(a.state) ? a.total : 0) : Math.floor(this.milli(a) / 1000); }
  mine(): SoldAd[] { return [...this.D.ads.values()].filter((a) => a.advertiser === this.h.org).reverse(); }

  private fresh(a: SoldAd | null, lang: string): AdpForm {
    const d = this.today;
    return a ? { id: a.id, name: a.name, stream: a.stream, how: a.how, countries: [...a.countries], about: a.category, words: a.words[lang] ?? Object.values(a.words)[0] ?? "", price: adpText(a.price), day: adpText(a.day), total: adpText(a.total), start: adpIso(Math.max(a.start, d)), end: adpIso(Math.max(a.end, d)) }
      : { id: "", name: "", stream: "listings", how: "cpc", countries: this.h.countries()[this.h.home()]?.on ? [this.h.home()] : [], about: "", words: "", price: adpText(adFloor("listings", "cpc", [])), day: "5.00", total: "50.00", start: adpIso(d), end: adpIso(d + 13) };
  }
  low(f: AdpForm): number { const c = this.h.countries(); return adFloor(f.stream, f.how, f.countries.flatMap((x) => (c[x] ? [c[x]!.index] : []))); }
  private plan(f: AdpForm, lang: string): AdPlan {
    const p: AdPlan = { name: f.name, stream: f.stream, how: f.how, places: [...ADP_STREAMS[f.stream]!.places], countries: f.countries, category: f.about, licensed: [], price: f.how === "share" ? this.low(f) : adpCents(f.price), day: f.how === "month" ? 0 : adpCents(f.day), total: adpCents(f.total), start: adpDay(f.start), end: adpDay(f.end), words: f.words.trim() ? { [lang]: f.words.trim() } : {}, managed: false, media: this.studio.media() };
    if (f.how === "month") p.total = sponsorCents(p);
    return p;
  }
  private why(t: AdpLook["t"], L: { money: AdpLook["money"] }, code: string, low = 0): string {
    const W: Readonly<Record<string, () => string>> = { name: () => t("adp_e_name"), countries: () => t("adp_e_countries"), category: () => t("adp_e_category"), words: () => t("adp_e_words"), long: () => t("adp_e_long", { n: AD_SALES.words.max }), price: () => t("adp_e_price", { n: L.money(low) }),
      past: () => t("adp_e_past"), order: () => t("adp_e_order"), longest: () => t("adp_e_longest", { n: AD_SALES.days.longest }), day: () => t("adp_e_day", { n: L.money(AD_SALES.prices.day_min) }), total: () => t("adp_e_total"), spent: () => t("adp_e_spent") };
    return (W[code] ?? W["category"]!)();
  }

  // ---- drawing
  private btn(L: AdpLook, act: string, word: string, main = false): string { return `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${L.esc(act)}">${L.esc(L.t(word))}</button>`; }
  private price(L: AdpLook, how: AdHow, p: number): string { return L.t(ADP_HOW[how], { k: new Intl.NumberFormat(L.locale).format(1000), n: how === "share" ? new Intl.NumberFormat(L.locale, { style: "percent", maximumFractionDigits: 2 }).format(p / 10_000) : L.money(p) }); }
  private num(L: AdpLook, n: number | null): string { return n === null ? "–" : new Intl.NumberFormat(L.locale).format(n); }
  private row(L: AdpLook, word: string, value: string): string { return `<li><span class="sv-main"><span class="sv-nm">${L.esc(L.t(word))}</span></span><span>${L.esc(value)}</span></li>`; }
  private card(L: AdpLook, words: string, m: AdMedia | null = null, shape: AdShape = "square"): string { return `<aside class="ad-slot"><span class="ad-label">${L.esc(L.t("adp_sponsored"))}${m?.files.some((f) => f.ai) ? ` · ${L.esc(L.t("adp_ai"))}` : ""}</span>${adMediaHtml(L, m, shape, this.h.products?.() ?? [])}<p class="ad-text" dir="auto" data-names="off">${L.esc(words)}</p></aside>`; }
  private note(L: AdpLook): string {
    if (!this.wrong.length) return this.msg ? noticeHtml(L.t, this.msg) : "";
    const box: Readonly<Record<string, string>> = { name: "adpName", countries: "adpCountry", category: "adpAbout", words: "adpWords", price: "adpPrice", start: "adpStart", end: "adpEnd", day: "adpDay", total: "adpTotal" }, low = this.form ? this.low(this.form) : 0;
    return summaryHtml(L.t, this.wrong.map(([f, c]) => ({ field: box[f] ?? "adpName", ...(MEDIA_CODE.has(c) && f !== "words" && f !== "category" ? { field: this.studio.box(f, c), text: this.studio.why(L.t, f, c) } : { text: this.why(L.t, L, c, low) }) })));
  }

  html(L: AdpLook): string {
    const a = this.D.ads.get(this.open);
    const o = this.out, tabs = o && !this.form && !a && !o.form && !o.open ? `<div class="sv-chips" role="group" aria-label="${L.esc(L.t("adp_where"))}">${(["in", "out"] as const).map((k) => `<button type="button" class="${L.btn.secondary}" data-act="adp:tab:${k}" aria-pressed="${this.tab === k}">${L.esc(L.t(k === "in" ? "adp_tab_in" : "adp_tab_out"))}</button>`).join("")}</div>` : "";
    if (o && this.tab === "out") return `<div class="sv adp">${tabs}${o.html(L)}</div>`;
    return `<div class="sv adp">${tabs}${this.note(L)}${this.form ? this.formHtml(L, this.form) : a ? this.one(L, a) : this.list(L)}</div>`;
  }
  used(): Record<string, number> { return Object.fromEntries(this.mine().filter((a) => this.counts[a.id]).map((a) => [a.id, adGross(this.cents(a), a.managed)])); }
  /** What was paid ahead and is left. Adverts in LynkOmni show only while it lasts; what nobody uses goes back when the person asks. */
  private money(L: AdpLook): string {
    const { t, esc } = L, left = Math.max(0, this.purse.left(this.used())), wait = Object.values(this.purse.asked).filter((x) => x[1] === "asked").reduce((s, x) => s + x[0], 0), live = this.mine().some((a) => a.state === "approved"), idle = left > 0 && !this.mine().some((a) => ["approved", "paused", "checking"].includes(a.state));
    return `<h2 data-item="budget">${esc(t("adp_m_left", { n: L.money(left) }))}</h2><p class="sv-note">${esc(t("adp_m_rule"))}</p>${wait ? `<p class="sv-note">${esc(t("adp_m_wait", { n: L.money(wait) }))}</p>` : ""}${!left && live ? noticeHtml(t, { level: "warning", text: t("adp_m_empty"), fix: { label: t("adp_m_add"), focus: "adpPay" } }) : ""}
      <label class="sv-field" for="adpPay"><span>${esc(t("adp_m_amount"))} ($)</span><input class="text" id="adpPay" data-in="adp:pay" inputmode="decimal" placeholder="20.00" value="${esc(this.pay)}" autocomplete="off"></label><p class="sv-btns">${this.btn(L, "money_add", "adp_m_add")}${idle ? `<button type="button" class="${L.btn.secondary}" data-act="adp:money_back">${esc(t("adp_m_back", { n: L.money(left) }))}</button>` : ""}</p>`;
  }
  private list(L: AdpLook): string {
    const { t, esc } = L, rows = this.mine(), docs = this.D.docs.filter((d) => d.org === this.h.org), held = this.D.held(this.h.org, this.h.at());
    return `${held ? noticeHtml(t, { level: "warning", text: t("adp_held") }) : ""}${this.h.sample ? `<p class="sv-note sv-sample">${esc(t("adp_sample"))}</p>` : ""}<p class="sv-note">${esc(t("adp_intro"))}</p><p class="sv-btns" data-item="write">${this.btn(L, "new", "adp_new", true)}</p>
      ${rows.length ? `<ul class="sv-rows" data-item="results">${rows.map((a) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(a.name)}</span><span class="sv-sub">${esc(t(ADP_STATE[a.state]!))} · ${esc(L.money(this.cents(a)))} / ${esc(L.money(a.total))}</span></span><button type="button" class="${L.btn.secondary}" data-act="adp:open:${esc(a.id)}" aria-label="${esc(`${t("adp_open")}: ${a.name}`)}">${esc(t("adp_open"))}</button></li>`).join("")}</ul>` : `<p class="sv-note">${esc(t("adp_none"))}</p>`}${this.money(L)}
      ${docs.length ? `<h2 data-item="invoices">${esc(t("adp_bills"))}</h2><p class="sv-note">${esc(t("adp_bill_rule"))}</p><ul class="sv-rows">${[...docs].reverse().map((d) => `<li><span class="sv-main"><span class="sv-nm">${esc(L.money(d.total))}</span><span class="sv-sub">${esc(d.kind === "credit" ? t("adp_b_credit") : d.paid !== null ? t("adp_b_paid") : this.h.at() >= d.due! ? t("adp_b_late") : t("adp_b_due", { when: L.day(Math.floor(d.due! / 1440)) }))}</span></span></li>`).join("")}</ul>` : ""}${this.billP.html(L)}`;
  }
  private one(L: AdpLook, a: SoldAd): string {
    const { t, esc } = L, c = this.counts[a.id], live = a.state === "approved" || a.state === "paused", words = Object.values(a.words)[0] ?? "";
    const field = (id: string, box: string, word: string, v: string): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))} ($)</span><input class="text" id="${id}" data-in="adp:${box}" inputmode="decimal" placeholder="5.00" value="${esc(v)}" autocomplete="off"></label>`;
    const more = this.edit === "budget" ? `${field("adpBDay", "b_day", "adp_day", this.budget.day)}${field("adpBTotal", "b_total", "adp_all", this.budget.total)}<p class="sv-btns">${this.btn(L, "budget_save", "adp_save", true)}</p>`
      : this.edit === "words" ? `<p class="sv-note">${esc(t("adp_words_rule"))}</p>${this.wordsBox(L, "adpNew", "new_words", this.words)}<p class="sv-btns">${this.btn(L, "words_save", "adp_send", true)}</p>` : "";
    const acts = [...(live ? [this.btn(L, a.state === "approved" ? "pause" : "resume", a.state === "approved" ? "adp_pause" : "adp_resume")] : []), ...(live && a.how !== "month" ? [this.btn(L, "budget", "adp_budget")] : []), ...(live && !a.new ? [this.btn(L, "words", "adp_words_btn")] : []), ...(a.state === "draft" || a.state === "change" ? [this.btn(L, "edit", "adp_edit", true)] : []), ...(a.state !== "ended" && a.state !== "refused" ? [this.btn(L, "end", "adp_end_btn")] : [])];
    return `<p class="sv-btns">${this.btn(L, "back", "adp_back")}</p><h2 dir="auto" data-names="off">${esc(a.name)}</h2><p><strong>${esc(t(ADP_STATE[a.state]!))}</strong>${a.new ? ` · ${esc(t("adp_words_rule"))}` : ""}</p>
      ${a.rule ? noticeHtml(t, { level: a.state === "refused" ? "warning" : "info", text: `${t(ADP_RULE[a.rule]!)}. ${a.why}` }) : ""}${this.card(L, words, a.new_media ? a.new_media.now : a.media ?? null, this.shapeOf(a.stream))}
      <ul class="sv-rows">${c ? `${this.row(L, "adp_seen", this.num(L, c.seen))}${a.how === "cpc" || c.clicks !== null ? this.row(L, "adp_clicks", this.num(L, c.clicks)) : ""}${a.how === "share" ? this.row(L, "adp_sales", this.num(L, c.sales)) : ""}${this.row(L, "adp_spent", `${L.money(this.cents(a))} / ${L.money(a.total)}`)}` : ""}${a.how === "month" ? "" : this.row(L, "adp_day", L.money(a.day))}${c ? "" : this.row(L, "adp_all", L.money(a.total))}${this.row(L, "adp_pay", this.price(L, a.how, a.price))}${this.row(L, "adp_where", t(ADP_STREAM[a.stream]!))}${this.row(L, "adp_country", a.countries.map(L.country).join(", "))}${this.row(L, "adp_dates", `${L.day(a.start)} – ${L.day(a.end)}`)}</ul>
      ${c && (c.seen === null || c.clicks === null) ? `<p class="sv-note">${esc(t("adp_few", { n: 5 }))}</p>` : ""}${more}${acts.length ? `<p class="sv-btns">${acts.join("")}</p>` : ""}`;
  }
  private wordsBox(L: AdpLook, id: string, box: string, v: string): string {
    return `<label class="sv-field" for="${id}"><span>${L.esc(L.t("adp_words"))} (${L.esc(L.language)})</span><textarea id="${id}" data-in="adp:${box}" data-draft="adp:${box}" rows="2" placeholder="${L.esc(L.t("adp_x_bread"))}">${L.esc(v)}</textarea><span class="sv-sub" id="${id}Left">${L.esc(L.t("adp_left", { n: AD_SALES.words.max - [...v].length }))}</span></label>`;
  }
  private formHtml(L: AdpLook, f: AdpForm): string {
    const { t, esc } = L, all = this.h.countries(), pick = (id: string, word: string, box: string, now: string, opts: [string, string][], first = ""): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><select id="${id}" data-in="adp:${box}">${first ? `<option value="">${esc(first)}</option>` : ""}${opts.map(([k, w]) => `<option value="${esc(k)}"${k === now ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`;
    const input = (id: string, word: string, box: string, v: string, hint: string, money = false): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}${money ? " ($)" : ""}</span><input class="text" id="${id}" data-in="adp:${box}"${money ? ' inputmode="decimal"' : ""} placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"></label>`;
    const date = (id: string, word: string, box: string, v: string): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}</span><input class="text" type="date" id="${id}" data-in="adp:${box}" placeholder="2027-01-31" value="${esc(v)}"></label>`;
    const low = this.low(f), free = Object.keys(all).filter((c) => all[c]!.on && !f.countries.includes(c)).map((c): [string, string] => [c, L.country(c)]).sort((x, y) => x[1].localeCompare(y[1], L.locale));
    return `<p class="sv-btns">${this.btn(L, "back", "adp_back")}</p><h2>${esc(t(f.id ? "adp_edit" : "adp_new"))}</h2>${input("adpName", "adp_name", "name", f.name, t("adp_x_bread"))}
      ${pick("adpAbout", "adp_about", "about", f.about, Object.keys(ADP_ABOUT).map((k) => [k, t(ADP_ABOUT[k]!)]), t("adp_e_category"))}${f.about === "special" ? noticeHtml(t, { level: "info", text: t("adp_special"), fix: { label: t("adp_support"), act: "adp:support" } }) : ""}
      ${this.wordsBox(L, "adpWords", "words", f.words)}${pick("adpWhere", "adp_where", "stream", f.stream, Object.keys(ADP_STREAMS).map((k) => [k, t(ADP_STREAM[k]!)]))}${ADP_STREAMS[f.stream]!.how.length > 1 ? pick("adpHow", "adp_pay", "how", f.how, ADP_STREAMS[f.stream]!.how.map((h) => [h, this.price(L, h, adFloor(f.stream, h, []))])) : ""}
      ${this.kitted(L)}
      ${f.countries.length ? `<div class="sv-chips">${f.countries.map((c) => `<button type="button" class="${L.btn.secondary}" data-act="adp:drop:${esc(c)}">${esc(t("adp_take", { name: L.country(c) }))}</button>`).join("")}</div>` : ""}${free.length ? pick("adpCountry", "adp_country", "country", "", free, t("adp_add")) : ""}
      ${f.how === "share" ? `<p class="sv-note">${esc(this.price(L, f.how, low))}</p>` : `${input("adpPrice", "adp_price", "price", f.price, adpText(low), true)}<p class="sv-note">${esc(t("adp_low", { n: this.price(L, f.how, low) }))}</p>`}
      ${f.how === "month" ? "" : `${input("adpDay", "adp_day", "day", f.day, "5.00", true)}${input("adpTotal", "adp_all", "total", f.total, "50.00", true)}`}${date("adpStart", "adp_first", "start", f.start)}${date("adpEnd", "adp_last", "end", f.end)}
      ${f.how === "month" ? `<ul class="sv-rows">${this.row(L, "adp_all", L.money(Math.max(0, this.plan(f, L.lang).total)))}</ul>` : ""}
      ${f.words.trim() || this.studio.media()?.files.length ? `<h2>${esc(t("adp_looks"))}</h2>${this.card(L, f.words.trim(), this.studio.media(), this.studio.shape)}` : ""}<p class="sv-note">${esc(t("adp_promise", { n: AD_SALES.look.hours }))} ${esc(t("adp_bill_rule"))}</p>
      <p class="sv-btns">${this.btn(L, "send", "adp_send", true)}${this.btn(L, "keep", "adp_keep")}</p>`;
  }

  // ---- typing and pressing
  /** "redraw" when the page changes with the choice, "typed" when only the value was kept, "" when it is not ours. */
  input(k: string, v: string): "redraw" | "typed" | "" {
    const [a, w = ""] = k.split(":"); if (a !== "adp") return "";
    if (w.startsWith("stu_")) return (this.tab === "out" && this.out ? this.out.now().desk : this.studio).input(w, v);
    if (w.startsWith("o_") && this.out) return this.out.input(w, v);
    if (this.billP.input(w, v)) return "typed"; if (w === "pay") this.pay = v; else if (w === "b_day") this.budget.day = v; else if (w === "b_total") this.budget.total = v; else if (w === "new_words") this.words = v;
    else { const f = this.form; if (!f) return "typed";
      if (w === "stream" && ADP_STREAMS[v]) { f.stream = v; f.how = ADP_STREAMS[v]!.how[0]!; f.price = adpText(this.low(f)); this.studio.place(v); return "redraw"; }
      if (w === "how" && ADP_STREAMS[f.stream]!.how.includes(v as AdHow)) { f.how = v as AdHow; f.price = adpText(this.low(f)); return "redraw"; }
      if (w === "country") { if (v && !f.countries.includes(v)) f.countries.push(v); return "redraw"; }
      if (w === "about") { f.about = v; return "redraw"; }
      if (w === "start" || w === "end") { f[w] = v; return f.how === "month" ? "redraw" : "typed"; }
      if (w === "name" || w === "words" || w === "price" || w === "day" || w === "total") f[w] = v; }
    return "typed";
  }
  /** The studio the person is working in now (its file fields and sliders). */
  /** The adverts on the screen: the business's own, or those of the client an agency works for now. */
  get out(): AdOut | null { return this.outside?.now() ?? null; }
  /** What was typed in the shared phone field (its id begins with adLdCall). */
  phoneTyped(id: string, country: string, digits: string): void { this.out?.phoneTyped(id, country, digits); }
  get desk(): AdStudio { return this.tab === "out" && this.out ? this.out.now().desk : this.studio; }
  private shapeOf(stream: string): AdShape { return ((AD_SALES.media.streams as unknown as Record<string, { shapes: AdShape[] }>)[stream]?.shapes ?? [])[0] ?? "square"; }
  /** After typing the words: how many letters are left, without drawing the page again. */
  left(root: ParentNode, L: Pick<AdpLook, "t">): void {
    for (const id of ["adpWords", "adpNew"]) { const b = root.querySelector<HTMLTextAreaElement>(`#${id}`), o = root.querySelector(`#${id}Left`); if (b && o) o.textContent = L.t("adp_left", { n: AD_SALES.words.max - [...b.value].length }); }
  }
  act(act: string, t: AdpLook["t"], money: AdpLook["money"], lang: string): boolean {
    const [k, w = "", ...rest] = act.split(":"), v = rest.join(":"); if (k !== "adp" || w === "support") return false;
    if (w === "tab") { this.tab = v === "out" ? "out" : "in"; return true; }
    if (this.out && this.tab === "out") return this.out.act(w, v, t, money);
    const a = this.D.ads.get(this.open), me = this.h.me, at = this.h.at(); this.msg = null; this.wrong = [];
    if (w.startsWith("stu")) return this.studio.act(w, v); const bill = this.billP.act(w); if (bill) { if (bill === "kept") this.msg = { level: "success", text: t("adp_ok_kept") }; return true; }
    const ok = (word: string, type: string, id: string): true => { this.msg = { level: "success", text: t(word) }; this.edit = ""; this.h.log(type, { ad: id }); return true; };
    const no = (text: string, focus: string, label: string): true => { this.msg = { level: "error", text, fix: { label: t(label), focus } }; return true; };
    if (w === "new") { this.form = this.fresh(null, lang); this.studio = new AdStudio(this.form.stream, () => this.h.products?.() ?? []); return true; }
    if (w === "open") { this.open = v; this.edit = ""; return true; }
    if (w === "back") { if (this.form) this.form = null; else this.open = ""; this.edit = ""; return true; }
    if (w === "edit" && a) { this.form = this.fresh(a, lang); this.studio = new AdStudio(a.stream, () => this.h.products?.() ?? []); this.studio.take(a.media ?? null); return true; }
    if (w === "drop" && this.form) { this.form.countries = this.form.countries.filter((c) => c !== v); return true; }
    if (w === "budget" && a) { this.edit = this.edit === "budget" ? "" : "budget"; this.budget = { day: adpText(a.day), total: adpText(a.total) }; return true; }
    if (w === "words" && a) { this.edit = this.edit === "words" ? "" : "words"; this.words = Object.values(a.words)[0] ?? ""; return true; }
    if (!this.h.online() && w !== "keep") { this.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
    if (w === "money_add") {
      const c = adpCents(this.pay); if (c < AD_PAY_LEAST) return no(t("adp_e_least", { n: money(AD_PAY_LEAST) }), "adpPay", "adp_m_amount");
      const key = `p${++this.paying}`; this.purse.ask(key, c); this.h.log("adsale.money_asked", { cents: c });
      this.h.later(() => { this.purse.answer(key, true); this.msg = { level: "success", text: t("adp_m_ok") }; }); return true;            // a practice partner answers; in the cloud only the real one does
    }
    if (w === "money_back") { const key = `b${++this.paying}`, c = this.purse.free() - Object.values(this.used()).reduce((s, n) => s + n, 0); if (this.purse.back(key, c) === "") { this.msg = { level: "success", text: t("adp_m_asked") }; this.h.log("adsale.back_asked", { cents: c }); } return true; }
    if ((w === "send" || w === "keep") && this.form) {
      const f = this.form, p = this.plan(f, lang), id = f.id || `ad${++this.n}`;
      if (w === "keep") { if (!p.name.trim()) { this.wrong = [["name", "name"]]; return true; } }
      else { this.wrong = adProblems(p, this.h.countries(), this.today); if (p.media && !p.media.files.length) this.wrong = [...this.wrong.filter(([x]) => x !== "files"), ["files", "file"]]; if (this.wrong.length) return true; }
      if (this.D.draft(me, id, p)) return true;
      f.id = id;
      if (w === "send" && this.D.send(me, id, this.h.countries(), at)) return true;
      this.form = null; this.open = id; if (w === "keep" && !this.h.online()) { this.msg = { level: "success", text: t("adp_o_kept") }; return true; } return ok(w === "send" ? "adp_ok_sent" : "adp_ok_kept", w === "send" ? "adsale.sent" : "adsale.kept_draft", id);
    }
    if (!a) return false;
    if (w === "pause" || w === "resume") return this.D.pause(me, a.id, w === "pause") === "" ? ok("adp_ok_kept", w === "pause" ? "adsale.paused" : "adsale.resumed", a.id) : true;
    if (w === "end") return this.D.end(me, a.id) === "" ? ok("adp_s_ended", "adsale.ended", a.id) : true;
    if (w === "words_save") { const n = [...this.words.trim()].length; return this.D.words(me, a.id, { [Object.keys(a.words)[0] ?? lang]: this.words.trim() }, at) === "" ? ok("adp_ok_sent", "adsale.words_sent", a.id) : no(this.why(t, { money }, n ? "long" : "words"), "adpNew", "adp_words"); }
    if (w === "budget_save") { const r = this.D.budget(me, a.id, adpCents(this.budget.day), adpCents(this.budget.total), this.milli(a)), total = adpCents(this.budget.total);
      return r === "" ? ok("adp_ok_kept", "adsale.budget", a.id) : r === "day" ? no(this.why(t, { money }, "day"), "adpBDay", "adp_day") : no(this.why(t, { money }, total * 1000 < this.milli(a) ? "spent" : "total"), "adpBTotal", "adp_all"); }
    return false;
  }
}

/** Sample adverts for a page that is not in the cloud yet: a running one, one asked to change, one just sent, and two invoices. */
export function sampleAdverts(h: AdpHost, lang: string, words: { bread: string; beds: string; why: string }): AdPages {
  const adSpot = (name: string, more: string[], n: number, e: number): AdPlaceName => ({ id: `sample:${name}`, kind: "pin", cc: h.home(), names: [name, ...more], at: [2_030_000 + n, 21_010_000 + e] });      // two villages that do not exist, for practice
  const D = new AdSalesDesk({ [h.me]: h.org, staff1: "staff" }), at = h.at(), day = Math.floor(at / 1440), open = { [h.home()]: { index: 100, blocked: [], allowed: [], on: true } };
  const put = (id: string, name: string, text: string, ago: number, more: Partial<AdPlan> = {}): void => { D.draft(h.me, id, { name, stream: "listings", how: "cpc", places: [...ADP_STREAMS["listings"]!.places], countries: [h.home()], category: "food", licensed: [], price: 12, day: 500, total: 5_000, start: day - Math.ceil(ago / 1440), end: day + 13, words: { [lang]: text }, managed: false, ...more }); D.send(h.me, id, open, at - ago); };
  put("ad1", words.bread, words.bread, 9 * 1440); D.look("staff1", "ad1", "approved", "", "", at - 8 * 1440);
  put("ad2", words.beds, words.beds, 2 * 1440, { category: "goods" }); D.look("staff1", "ad2", "change", "untrue", words.why, at - 1440);
  const days: Record<string, readonly [number, number]> = {}; for (let n = 1; n <= 8; n++) days[String(day - n)] = [18 + ((n * 7) % 11), 0];
  const counts: Record<string, AdpCount> = { ad1: { seen: 4_210, clicks: Object.values(days).reduce((n, d) => n + d[0], 0), sales: null, days } };
  D.close_month(h.org, "sample", { ad1: Math.floor(adSpent(D.ads.get("ad1")!, days) / 2000) }, at - 3 * 1440);
  const p = new AdPages(D, counts, h); p.purse.ask("p0", 5_000); p.purse.answer("p0", true); for (const d of D.docs) D.paid(d.n, at - 2 * 1440);
  p.outside = AdOut.sample({ ...(h.phone ? { phone: h.phone } : {}), ...(h.languages ? { languages: h.languages } : {}), ...(h.keyboard ? { keyboard: h.keyboard } : {}), ...(h.brand ? { brand: h.brand } : {}), online: h.online, plan: "max", practice: true, later: h.later, log: h.log, today: () => Math.floor(h.at() / 1440), home: h.home, ...(h.sample ? { page: () => "https://shop.lynkomni.com/sample" } : {}), paid: () => Math.max(0, p.purse.left(p.used())), index: (c) => h.countries()[c]?.index ?? 100, ...(h.products ? { products: h.products } : {}), ...(h.sample && h.products?.()[0] ? { offers: () => { const g = h.products!()[0]!, d = Math.floor(h.at() / 1440); return { o1: { name: `${g.name} −10%`, off: [10, "percent"] as const, first: d - 2, last: d + 9, goods: [g.id] } }; } } : {}), ...(h.sample ? { names: () => [adSpot("Kofare", ["Koffaré", "Gofare", "كوفاري"], 0, 0), adSpot("Nyota", ["Nyotta", "ኒዮታ"], 60_000, 40_000)], shops: () => [adSpot("Kofare", ["Koffaré", "Gofare", "كوفاري"], 0, 0), adSpot("Nyota", ["Nyotta", "ኒዮታ"], 60_000, 40_000)], area: () => ({ name: "Kofare", cc: h.home(), points: [[2_120_000, 20_880_000], [2_140_000, 21_130_000], [1_960_000, 21_160_000], [1_900_000, 20_960_000]] as LocPlace[] }) } : {}), countries: () => Object.keys(h.countries()).filter((c) => h.countries()[c]!.on) }, adpCents, words.bread, words.beds, words.why); return p;
}
