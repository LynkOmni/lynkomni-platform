/** Pay a provider on screen (blueprint 85; build section 9), drawn only here for the person's account, a counter and LynkKiosk from
 *  ts/src/essentiallive.ts: what is bought, from whom, the real price with its fee, the details checked, then the payment and only what
 *  the provider answers. Words: web/essential (prefix es_). Acts and typing carry the host's prefix. */
import { copyFieldHtml } from "./copyfield.js";
import { ESSENTIAL } from "./essential.generated.js";
import { esHide, esPlans, esService } from "./essential.js";
import type { EsEvery, EsHealth, EsOffer, EsPlanKind, EsServiceId, EsSign } from "./essential.js";
import type { EsPurchase, EsQuote, EsRefusal, LiveEssential } from "./essentiallive.js";
import { EssentialLinks } from "./essentialmore.js";
import { EssentialKeep } from "./essentialkeep.js";
import { EssentialKeepView } from "./essentialkeepview.js";
import type { OutDoc, OutputKind } from "./outputs.js";
import type { EsLinkWhy, EsOpened } from "./essentialmore.js";
import { EssentialMoreView } from "./essentialmoreview.js";
import { ckParseAmount } from "./checkout.js";
import { ReadAloud, readAloudNote } from "./readaloud.js";
import { mayShow, slotHtml, whyHtml } from "./ads.js";
import { noticeHtml } from "./errorbox.js";

export interface EsLook {
  t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; prefix: string; online: () => boolean; country: () => string; now: () => number;
  money: (minor: number, currency: string) => string; decimals: (currency: string) => number;
  /** The shared phone field for a number to top up, and the whole number once it is complete. */ phone: (id: string, label: string, country: string) => string; number: (id: string) => string | null;
  chip: (s: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string;
  /** The licensed partner's payment: the page only asks for it and hears the answer. */ pay: (b: EsPurchase, answer: (ok: boolean) => void) => void;
  /** At a counter or a kiosk: which services this place sells, whether cash is taken by the person serving, and the partner's commission for one purchase. */ till?: { only: () => readonly EsServiceId[]; cash: boolean; /** The device's own bar has Back. */ ownBack?: boolean; commission?: (b: EsPurchase) => number | null };
  /** A page whose style names differ: this part's class names and the page's own. */ classes?: Record<string, string>;
  /** Saves or prints the receipt of a delivered purchase. */ receipt?: (b: EsPurchase, rows: readonly (readonly [string, string])[]) => void;
  /** Another country can be chosen: the countries by name, and the person's own currency. */ abroad?: { countries: () => readonly (readonly [string, string])[]; mine: () => string };
  /** The one offer card on LynkEssential Free (ADS 79.10): whether ads are on in this country, and whether this person's plan has none. Only on the first page. */ ads?: () => { country_on: boolean; ad_free: boolean; lite: boolean };
  /** What the page puts after everything on the first page (suggested connections), given how many of the person's own purchases arrived. */ after?: (arrived: number) => string;
  /** A person's own page: links to somebody else, one contact, and sharing through their own apps. Missing at a counter or a kiosk. */ own?: { code: () => string; share: ((text: string) => void) | null; contact: () => (() => void) | null; /** Keeps a list of purchases as a file or prints it. */ keep: ((d: OutDoc, kind: OutputKind) => void) | null; rtl: () => boolean; /** Opens the one Scan. */ scan: (() => void) | null };
  /** The step-up card (password, passkey or 2FA) before money leaves for another person. */ stepUp: (then: () => void) => void; draw: () => void;
}
/** A new step starts at its top, inside whatever scrolls it (a page, a phone or a device's screen). */
function esTop(): void {
  const el = document.querySelector(".es[data-step]"); let box = el?.parentElement; while (box && !(box.scrollTop > 0)) box = box.parentElement;
  if (!el || !box) return; const from = box === document.documentElement ? 0 : box.getBoundingClientRect().top, above = el.getBoundingClientRect().top - from - 72; if (above < 0) box.scrollTop += above;
}
type EsStep = "home" | "offers" | "details" | "review" | "one" | "mine" | "add" | "ask" | "links" | "open" | "many";
const esEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ES_SERVICE: Record<EsServiceId, string> = { airtime: "es_s_airtime", data: "es_s_data", esim: "es_s_esim", power_token: "es_s_power_token", power_bill: "es_s_power_bill", water: "es_s_water", gas: "es_s_gas", internet: "es_s_internet", tv: "es_s_tv", rent_dues: "es_s_rent_dues", voucher: "es_s_voucher", school_fees: "es_s_school_fees", tickets: "es_s_tickets", transport_card: "es_s_transport_card", toll: "es_s_toll", parking: "es_s_parking", government: "es_s_government", transfer: "es_s_transfer", loan_bill: "es_s_loan_bill", loan: "es_s_loan", insurance: "es_s_insurance", savings: "es_s_savings" };
const ES_GROUP: Record<string, string> = { phone: "es_g_phone", home: "es_g_home", learning: "es_g_learning", travel: "es_g_travel", public: "es_g_public", money: "es_g_money" };
const ES_GROUP_ICON: Record<string, string> = { phone: "ui-phone", home: "ui-home", learning: "ui-doc", travel: "ui-globe", public: "ui-receipt", money: "ui-pay-wallet" };
const ES_SAY: Record<string, [("success" | "info" | "warning" | "error"), string]> = { approval: ["info", "es_t_approval"], waiting_payment: ["info", "es_t_waiting"], paid: ["info", "es_t_paid"], asking: ["info", "es_t_asking"], delivered: ["success", "es_t_delivered"], refund_due: ["warning", "es_t_refund"], refund_asked: ["warning", "es_t_refund"], refunded: ["info", "es_t_refunded"], payment_failed: ["warning", "es_t_failed"], stopped: ["info", "es_t_stopped"] };
const ES_ICON: Record<EsServiceId, string> = { airtime: "ui-phone", data: "lit-airtime-data", esim: "ui-globe", power_token: "ui-bolt", power_bill: "lit-bills", water: "ui-receipt", gas: "ui-bolt", internet: "ui-layers", tv: "ui-layers", rent_dues: "ui-home", voucher: "ui-commission", school_fees: "ui-doc", tickets: "lit-tickets", transport_card: "ui-pay-card", toll: "ui-route", parking: "ui-locate", government: "lit-government", transfer: "ui-transfer", loan_bill: "lit-bills", loan: "lit-partner-finance", insurance: "ui-lock", savings: "ui-pay-wallet" };
const ES_DETAIL: Record<string, string> = { phone: "es_d_phone", meter: "es_d_meter", account: "es_d_account", smart_card: "es_d_smart_card", reference: "es_d_reference", plate: "es_d_plate", passengers: "es_d_passengers", receiver: "es_d_receiver", device: "es_d_device" };
const ES_SIGN: Record<EsSign, string> = { same_again: "es_c_same_again", new_detail: "es_c_new_detail", many_today: "es_c_many_today", larger_than_usual: "es_c_larger_than_usual", name_unknown: "es_c_name_unknown", nobody_asks: "es_c_nobody_asks", moved_network: "es_c_moved_network" };
const ES_NO: Record<EsRefusal, string> = { coming_soon: "coming_soon", partner_decides: "es_n_partner", provider_down: "es_n_down", offer_gone: "es_n_offer_gone", offer: "es_n_offer", amount: "es_n_amount", missing: "es_n_missing", only_digits: "es_n_digits", length: "es_n_length", check_digit: "es_n_check", not_known: "es_n_not_known", rate_ended: "es_n_rate", ask_again: "es_n_rate", confirm: "es_n_confirm", step_up: "es_n_confirm" };
const ES_HEALTH: Partial<Record<EsHealth, string>> = { slow: "es_h_slow", down: "es_h_down" };
const ES_REASON: Record<string, string> = { not_received: "es_r_not_received", wrong_amount: "es_r_wrong_amount", wrong_detail: "es_r_wrong_detail", does_not_work: "es_r_does_not_work", charged_twice: "es_r_charged_twice" };
const ES_EVERY: Record<EsEvery, string> = { week: "es_e_week", two_weeks: "es_e_two_weeks", four_weeks: "es_e_four_weeks", month: "es_e_month" };
const ES_DAY_S = 86400;

export class EssentialView {
  step: EsStep = "home"; service: EsServiceId = "airtime"; provider = ""; offer = ""; amount = ""; detail = ""; whom = ""; find = ""; one = ""; tried = false; problem: EsRefusal | null = null; quote: EsQuote | null = null; agreed = new Set<EsSign>(); need = "";
  private open: "" | "save" | "regular" | "report" | "split" | "low" | "home" = ""; private low = ""; private lowBuys = false; private lowMost = ""; private who2 = ""; private field = ""; private remind = true; private every: EsEvery = "month"; private people = "2"; private told: { level: "success" | "warning" | "info"; text: string } | null = null; private key = 0;
  /** Links to somebody else, a bill added before paying, the network behind a number (ts/src/essentialmore.ts). */
  readonly links: EssentialLinks; private readonly M: EssentialMoreView; readonly keep: EssentialKeep; private readonly B: EssentialKeepView; private via = ""; private seen: EsOpened | null = null; private nets: string[] | null = null; private kindOf: EsPlanKind | "" = ""; private lasts = ""; private naming = "";
  constructor(readonly k: LiveEssential, private readonly c: EsLook) {
    this.links = new EssentialLinks(k, c.now, c.own?.code ?? ((): string => "")); this.M = new EssentialMoreView({ t: (w, v) => this.t(w, v), lang: () => c.lang(), prefix: c.prefix, icon: c.icon, online: c.online, today: () => Math.floor(c.now() / ES_DAY_S), country: () => this.land(), L: this.links, service: (id) => this.t(ES_SERVICE[id]), label: (id) => ES_DETAIL[esService(id).detail]!,
      why: (w) => this.refusal(w), phone: (word) => c.phone("esPhone", this.t(word), this.land()), number: () => c.number("esPhone"), day: (d) => this.day(d), money: (n, cur) => c.money(n, cur), size: (o) => this.size(o), share: c.own?.share ?? null, contact: () => c.own?.contact() ?? null });
    this.keep = new EssentialKeep(k, c.now); this.B = new EssentialKeepView({ t: (w, v) => this.t(w, v), lang: () => c.lang(), prefix: c.prefix, icon: c.icon, online: c.online, today: () => Math.floor(c.now() / ES_DAY_S), K: this.keep, service: (id) => this.t(ES_SERVICE[id]), every: (e) => this.t(ES_EVERY[e]), provider: (id) => this.who(id), sign: (s) => this.t(ES_SIGN[s]), day: (d) => this.day(d), money: (n, cur) => c.money(n, cur), parse: (x, cur) => (x.trim() ? ckParseAmount(x, c.decimals(cur)) : null), decimals: (cur) => c.decimals(cur), row: (b) => this.row(b), state: (b) => this.t(`st_${ESSENTIAL.shown[b.state]}`), mine: () => c.abroad?.mine(), pay: (ids) => { for (const id of ids) { const b = k.buys.get(id)!; if (b.state === "waiting_payment") c.pay(b, (ok) => { k.paid(id, ok); c.draw(); }); } }, keep: c.own?.keep ?? null, rtl: () => c.own?.rtl() ?? false, scan: c.own?.scan ?? null });
  }
  /** The code on a paper bill: what it is for, with the number filled in; the person checks and pays as always. False when no provider knows it. */
  readBill(text: string): boolean { const r = this.keep.read(text, this.land()); if (!r) return false; this.fill(r.service, r.provider, r.detail); this.via = ""; this.go("details"); return true; }
  /** Why something was refused, and how to put it right. */
  private refusal(w: EsLinkWhy): readonly [string, string] {
    if (w === "name") return [this.t("es_name_first"), this.t("es_f_name")]; if (w === "long") return [this.t("es_e_long"), this.t("es_f_long")]; if (w === "day") return [this.t("es_e_day"), this.t("es_f_day", { n: ESSENTIAL.links.gift.ahead_days })]; if (w === "full") return [this.t("es_e_full"), this.t("es_f_full")]; if (w === "link" || w === "service") return [this.t("es_l_ended"), this.t("es_f_link")];
    return [this.t(ES_NO[w]), this.t(w === "amount" ? "es_f_amount" : w === "provider_down" ? "es_f_later" : w === "offer_gone" || w === "offer" ? "es_f_offer" : "es_f_detail")];
  }
  /** Somebody opened a link: what it asks or gives. */
  openLink(code: string): void { this.via = code; this.seen = this.links.open(code); this.go("open"); if (this.seen.state === "open" && this.seen.kind === "ask") { this.service = this.seen.service; this.away = this.seen.country === this.c.country() ? "" : this.seen.country; this.offer = ""; this.amount = ""; this.provider = this.seen.providers[0]!; this.whom = this.seen.name; } }
  private t = (w: string, v?: Record<string, string | number>): string => this.c.t(w, v);
  private act = (a: string, word: string, o: { cls?: string; icon?: string; why?: string; v?: Record<string, string | number>; attrs?: string } = {}): string => `<button type="button" class="${o.cls ?? "secondary"}" ${/^(check$|do)/.test(a) && o.cls === "primary" ? "data-send " : ""}data-act="${esEsc(this.c.prefix + a)}"${o.attrs ?? ""}${o.why ? ` disabled data-why="${esEsc(o.why)}"` : ""}>${o.icon ? this.c.icon(o.icon) : ""}<span>${esEsc(this.t(word, o.v))}</span></button>`;
  private day = (d: number): string => new Intl.DateTimeFormat(this.c.lang(), { day: "numeric", month: "long", timeZone: "UTC" }).format(d * ES_DAY_S * 1000);
  private when = (s: number): string => new Intl.DateTimeFormat(this.c.lang(), { dateStyle: "medium", timeStyle: "short" }).format(s * 1000);
  private size(o: EsOffer): string {
    const nf = (n: number, unit: string): string => { try { return new Intl.NumberFormat(this.c.lang(), { style: "unit", unit, unitDisplay: unit === "day" ? "long" : "short", maximumFractionDigits: 1 }).format(n); } catch { return `${n} ${unit}`; } };
    return [o.name ?? "", o.size ? (o.size >= 1000 ? nf(o.size / 1000, "gigabyte") : nf(o.size, "megabyte")) : "", o.days ? nf(o.days, "day") : ""].filter(Boolean).join(" · ");
  }
  private who = (id: string): string => this.k.providers.find((p) => p.id === id)?.name ?? "";
  private get kind(): string { return esService(this.service).detail; }
  /** Buying again: the number is the one of before, shown whole, until Change. At a counter or a kiosk it is always typed. */
  private get known(): boolean { return this.kind === "phone" && !this.c.till && !!this.detail; }
  private get typed(): string { return this.kind === "phone" ? (this.known ? this.detail : this.c.number("esPhone") ?? "") : this.detail.trim(); }
  private box = (id: string, word: string, value: string, name: string, hint: string, o = ""): string => `<label class="field" for="${id}"><span>${esEsc(this.t(word))}</span><input id="${id}"${name === "whom" ? "" : " data-must"} type="text" autocomplete="off" data-in="${esEsc(this.c.prefix + name)}" value="${esEsc(value)}" placeholder="${esEsc(hint)}"${o}></label>`;
  private card = (title: string, body: string, attrs = ""): string => `<section class="card rw-card"${attrs}><h2>${esEsc(title)}</h2>${body}</section>`;
  private list = (rows: string, why: string): string => `<ul class="rw-list es-list" role="list" ${why === "alpha" ? 'data-order="alpha"' : `data-order="fixed" data-why="${why}"`}>${rows}</ul>`;

  html(): string {
    const told = this.told ? noticeHtml(this.t, this.told) : "", off = this.c.online() ? "" : noticeHtml(this.t, { level: "info", text: this.t("es_offline") });
    const back = this.step === "home" || this.c.till?.ownBack ? "" : `<div class="es-back">${this.act("back", "ln_back", { icon: "ui-arrow-left" })}</div>`;
    const body = this.step === "home" ? this.homeHtml() : this.step === "offers" ? this.offersHtml() : this.step === "details" ? this.detailsHtml() : this.step === "review" ? this.reviewHtml() : this.step === "one" ? this.oneHtml() : this.step === "mine" ? this.mineHtml() : this.step === "open" ? this.openHtml() : this.step === "many" ? this.B.many() : this.M.page(this.step);
    const out = `<div class="rw es" data-step="${this.step}">${back}${off}${told}${body}</div>`, own = this.c.classes; return own ? out.replace(/class="([^"]*)"/g, (_m, names: string) => `class="${names.split(" ").map((n) => own[n] ?? n).join(" ")}"`) : out;
  }
  /** A counter shows what this place sells and nothing of anybody's own. */
  private tillHtml(): string {
    const only = this.c.till!.only(), open = this.k.services(this.land());
    return `<div class="es-tiles" role="group" aria-label="${esEsc(this.t("es_first"))}" data-order="alpha">${only.map((id) => `<button type="button" class="es-tile" data-label="${esEsc(this.t(ES_SERVICE[id]))}" data-act="${esEsc(this.c.prefix)}service:${id}">${this.c.icon(ES_ICON[id])}<span>${esEsc(this.t(ES_SERVICE[id]))}</span>${open.find((s) => s.id === id)?.open ? "" : `<small class="note">${esEsc(this.t("coming_soon"))}</small>`}</button>`).join("")}</div>`;
  }
  /** Starts at the first page for these services; one service alone opens at once. */
  start(): void { this.go("home"); this.need = ""; this.told = null; const only = this.c.till?.only() ?? []; if (only.length === 1) this.doAct(`${this.c.prefix}service:${only[0]}`); }
  private away = "";
  /** The country bought in: the person's own unless they chose another. */
  private land(): string { return this.away || this.c.country(); }
  private landHtml(): string {
    const a = this.c.abroad; if (!a) return "";
    return `<label class="field es-find" for="esLand"><span>${esEsc(this.t("fd_country"))}</span><select id="esLand" data-in="${esEsc(this.c.prefix)}land" data-own-from="country" data-own-word="mo_your_country">${a.countries().map(([c, n]) => `<option value="${esEsc(c)}"${c === this.land() ? " selected" : ""}>${esEsc(n)}</option>`).join("")}</select></label>`;
  }
  private homeHtml(): string {
    if (this.c.till) return this.tillHtml();
    const country = this.land(), f = this.find.trim().toLocaleLowerCase(this.c.lang()), fits = (s: string): boolean => !f || s.toLocaleLowerCase(this.c.lang()).includes(f);
    const waits = this.k.waits().map((b) => this.row(b)).join(""), due = this.B.bills((id) => this.act(`saved:${id}`, "es_pay_it", { cls: "primary" }));
    const saved = this.k.saved.map((s) => `<li data-label="${esEsc(s.name)}"><strong data-names="off">${esEsc(s.name)}</strong><span class="note">${esEsc(this.t(ES_SERVICE[s.service]))} · <bdi>${esEsc(this.who(s.provider))}</bdi></span><span class="es-two">${this.act(`saved:${s.id}`, "es_again")}${this.B.costBtn(s.id)}${this.act(`name:${s.id}`, "es_rename")}${esService(s.service).result === "receipt" ? "" : this.act(`low:${s.id}`, this.k.watches.some((w) => w.saved.id === s.id) ? "es_low_change" : "es_low")}${this.act(`forget:${s.id}`, "es_remove", {})}</span>${this.open === "low" && this.low === s.id ? this.lowHtml(s) : ""}${this.B.cost(s.id)}${this.naming === s.id ? `<div class="es-more kd-full" data-form>${this.box("esRename", "es_name", this.field, "field", this.t("es_name_hint"))}${this.act(`doname:${s.id}`, "es_save", { cls: "primary" })}</div>` : ""}</li>`).join("");
    const reg = this.k.regular.filter((r) => r.on).map((r) => this.B.regular(r)).join("");
    const habit = this.k.habits().map((h) => `<li><strong>${esEsc(this.t(ES_SERVICE[h.purchase.quote.ask.service]))}</strong><span class="note"><bdi>${esEsc(this.who(h.purchase.quote.ask.provider))}</bdi> · ${esEsc(this.t(ES_EVERY[h.every]))}</span>${this.act(`habit:${h.purchase.id}:${h.every}`, "es_make_regular")}</li>`).join("");
    const asks = this.k.mine().filter((b) => b.state === "approval" && b.asks === this.k.who).map((b) => `<li><strong data-names="off">${esEsc(b.who)}</strong><span class="note">${esEsc(this.t(ES_SERVICE[b.quote.ask.service]))} · ${esEsc(this.c.money(b.quote.total, b.quote.currency))}</span><span class="es-two">${this.act(`homeyes:${b.id}`, "es_home_yes", { cls: "primary" })}${this.act(`homeno:${b.id}`, "es_home_no")}</span></li>`).join("");
    const groups = ESSENTIAL.groups.map((g) => {
      const rows = this.k.services(country).filter((s) => s.group === g && (fits(this.t(ES_SERVICE[s.id])) || this.k.find(s.id, country).some((p) => fits(p.name))));
      return rows.length ? `<section class="card rw-card es-group"><h2>${this.c.icon(ES_GROUP_ICON[g]!)}<span>${esEsc(this.t(ES_GROUP[g]!))}</span></h2><div class="es-tiles" role="group" aria-label="${esEsc(this.t(ES_GROUP[g]!))}" data-order="alpha">${rows.map((s) => `<button type="button" class="es-tile" data-label="${esEsc(this.t(ES_SERVICE[s.id]))}" data-act="${esEsc(this.c.prefix)}service:${s.id}">${this.c.icon(ES_ICON[s.id])}<span>${esEsc(this.t(ES_SERVICE[s.id]))}</span>${s.open ? "" : `<small class="note">${esEsc(this.t("coming_soon"))}</small>`}</button>`).join("")}</div></section>` : "";
    }).join("");
    return `<div class="es-top">${this.landHtml()}<label class="field es-find" for="esFind"><span>${esEsc(this.t("es_find"))}</span><input id="esFind" type="search" autocomplete="off" data-in="${esEsc(this.c.prefix)}find" data-recents value="${esEsc(this.find)}" placeholder="${esEsc(this.t("es_find_hint"))}"></label></div>
      <div class="rw-cards">${f ? "" : `${asks ? this.card(this.t("es_home_asks"), this.list(asks, "time_size")) : ""}${waits ? this.card(this.t("es_waits"), this.list(waits, "time_size")) : ""}${this.B.home()}${due}${saved ? this.card(this.t("es_saved"), this.list(saved, "alpha")) : ""}${reg ? this.card(this.t("es_regular"), this.list(reg, "time_size")) : ""}${habit ? this.card(this.t("es_suggest"), this.list(habit, "time_size")) : ""}`}${groups || `<section class="card rw-card"><p>${esEsc(this.t("es_none"))}</p>${this.act("clearfind", "es_show_all")}</section>`}${f ? "" : (this.c.own ? this.B.reminders() : "") + this.homeCard()}</div>
      <div class="actions">${this.act("mine", "es_mine", { icon: "ui-receipt" })}${this.c.own ? this.act("x:add", "es_add", { icon: "ui-plus" }) + this.act("x:ask", "es_ask", { icon: "ui-link" }) + (this.c.own.scan ? this.act("k:scan", "es_scan", { icon: "ui-qr" }) : "") : ""}</div>${f ? "" : this.adHtml() + (this.c.after?.(this.k.mine().filter((b) => b.state === "delivered").length) ?? "")}`;
  }
  private adWhy = false; private adSaid = false;
  /** A labelled card under everything the person came for; never while searching, buying or paying, and nothing in its place when there is none. */
  private adHtml(): string {
    const a = this.c.ads?.(); if (!a || !mayShow("essential_offer", { screen: "essential_home", audience: "customer", ...a })) return ""; const L = { t: (k: string): string => this.t(k), esc: esEsc, icon: this.c.icon };
    return slotHtml("essential_offer", { id: "sample-ad", text: this.t("ad_sample_text"), sample: true }, L) + (this.adWhy ? whyHtml(L) : "") + (this.adSaid ? `<p class="ad-why" role="status">${esEsc(this.t("ad_reported"))}</p>` : "");
  }
  /** The card's two buttons ("ad:why:…", "ad:report:…"); the report goes to services/ads.py report_ad. */
  adAct(a: string): boolean { if (a.startsWith("ad:why:")) this.adWhy = !this.adWhy; else if (a.startsWith("ad:report:")) this.adSaid = true; else return false; return true; }
  private lowHtml(s: { id: string; provider: string }): string {
    const cur = this.k.providers.find((p) => p.id === s.provider)!.currency, eg = (n: number): string => new Intl.NumberFormat(this.c.lang(), { minimumFractionDigits: this.c.decimals(cur) }).format(n), num = ' inputmode="decimal" dir="ltr"', on = this.k.watches.find((w) => w.saved.id === s.id);
    return `<div class="es-more kd-full" data-form>${this.box("esLow", "es_low_line", this.field, "field", eg(5), num)}<label class="es-agree"><input type="checkbox" data-act="${esEsc(this.c.prefix)}lowbuys"${this.lowBuys ? " checked" : ""}><span>${esEsc(this.t("es_low_buys"))}</span></label>${this.lowBuys ? this.box("esLowAmount", "es_low_amount", this.amount, "amount", eg(20), num) + this.box("esLowMost", "es_low_most", this.lowMost, "lowmost", eg(80), num) : ""}<p class="note">${esEsc(this.t("es_low_rule"))}</p><span class="es-two">${this.act("dolow", "es_save", { cls: "primary" })}${on ? this.act(`unlow:${on.id}`, "es_stop") : ""}</span></div>`;
  }
  /** A household: the one who pays gives each person a monthly amount; over it they are asked, and nothing is cut off. */
  private homeCard(): string {
    const cur = this.k.providers[0]!.currency, m = this.k.home?.members ?? {}, rows = Object.entries(m).map(([who, most]) => { const spent = this.k.month(who); return `<li data-label="${esEsc(who)}"><strong data-names="off">${esEsc(who)}</strong><span class="note">${esEsc(this.t("es_home_spent", { spent: this.c.money(spent, cur), most: this.c.money(most, cur) }))}</span><progress max="100" value="${most ? Math.min(100, Math.floor((spent * 100) / most)) : 100}" aria-label="${esEsc(who)}"></progress>${this.act(`homeoff:${who}`, "es_remove")}</li>`; }).join("");
    const form = this.open === "home" ? `<div class="es-more" data-form>${this.box("esWho", "es_home_who", this.who2, "who", this.t("es_whom_hint"))}${this.box("esHomeMost", "es_home_most", this.field, "field", new Intl.NumberFormat(this.c.lang()).format(100), ' inputmode="decimal" dir="ltr"')}${this.act("dohome", "es_home_add", { cls: "primary" })}</div>` : this.act("open:home", "es_home_add");
    return this.card(this.t("es_home"), `<p class="note">${esEsc(this.t("es_home_rule"))}</p>${rows ? this.list(rows, "alpha") : ""}${form}`);
  }
  private money(text: string, provider: string): number | null { return text.trim() ? ckParseAmount(text, this.c.decimals(this.k.providers.find((p) => p.id === provider)!.currency)) : null; }
  private row(b: EsPurchase): string {
    return `<li><strong>${esEsc(this.t(ES_SERVICE[b.quote.ask.service]))}</strong><span class="note"><bdi>${esEsc(this.who(b.quote.ask.provider))}</bdi> · ${esEsc(this.c.money(b.quote.total, b.quote.currency))} · ${esEsc(this.when(b.at))}</span>${this.c.chip(ESSENTIAL.shown[b.state])}${this.act(`one:${b.id}`, "es_see", { attrs: ` aria-label="${esEsc(`${this.t("es_see")}: ${this.t(ES_SERVICE[b.quote.ask.service])}, ${this.when(b.at)}`)}"` })}</li>`;
  }
  private mineHtml(): string { const own = this.c.own ? this.B.mine() : ""; if (own) return own; const rows = this.k.mine().map((b) => this.row(b)).join(""); return this.card(this.t("es_mine"), rows ? this.list(rows, "time_size") : `<p>${esEsc(this.t("es_mine_none"))}</p>${this.act("home", "es_first")}`); }

  private offersHtml(): string {
    const s = esService(this.service), country = this.land(), ps = this.k.find(this.service, country).filter((p) => !this.nets?.length || this.nets.includes(p.id)), name = this.t(ES_SERVICE[this.service]);
    if (s.partner_decides || !ps.length) return this.card(name, `<p>${esEsc(this.t(s.partner_decides ? "es_n_partner" : "coming_soon"))}</p>${this.act(`notify:${this.service}`, "notify_me", { icon: "ui-bell" })}`);
    const need = Number(this.need) || null, plan = (l: readonly EsOffer[]): EsOffer[] => esPlans(l, this.kindOf || null, this.lasts ? Number(this.lasts) : null), only = new Set(ps.flatMap((p) => plan(p.offers(this.service)).map((o) => `${p.id}/${o.id}`))), best = s.size ? this.k.compare(this.service, country, need).filter((o) => only.has(o.id)) : [], pick = (p: string, o: EsOffer, first: boolean): string => `<li><strong><bdi>${esEsc(this.size(o) || this.c.money(o.amount, o.currency))}</bdi></strong><span class="note">${s.size ? `<bdi>${esEsc(this.who(p))}</bdi> · ` : ""}${this.size(o) ? esEsc(this.c.money(o.amount, o.currency)) : ""}${first ? ` · <b class="es-best">${esEsc(this.t("es_best"))}</b>` : ""}</span>${this.M.offerLines(o)}${this.act(`offer:${p}:${o.id}`, "es_choose", { cls: first ? "primary" : "secondary" })}</li>`;
    if (s.size) {
      const kept = this.c.online() ? null : ps.map((p) => this.k.offers(p.id, this.service, false)), rows = kept ? ps.flatMap((p, i) => plan(kept[i]!.offers).map((o) => pick(p.id, o, false))).join("") : best.map((o, i) => pick(o.provider, { ...o, id: o.offer }, i === 0)).join("");
      const sizes = ["", "1000", "3000", "5000", "10000"].map((x) => `<button type="button" class="secondary${this.need === x ? " on" : ""}" data-act="${esEsc(this.c.prefix)}need:${x}" aria-pressed="${this.need === x}"><span>${esEsc(x ? this.size({ id: "", amount: 0, currency: "", size: Number(x) }) : this.t("es_any"))}</span></button>`).join("");
      return this.netHtml() + this.card(name, `<p class="note">${esEsc(this.t("es_need"))}</p><div class="kd-pick" role="group" aria-label="${esEsc(this.t("es_need"))}" data-order="fixed" data-why="time_size">${sizes}</div>${this.planPicks(ps.flatMap((p) => p.offers(this.service)))}${kept ? `<p class="note">${esEsc(this.t("es_kept"))}</p>` : `<p class="note">${esEsc(this.t("es_best_how"))}</p>`}${rows ? this.list(rows, "time_size") : `<p>${esEsc(this.t("es_no_offer"))}</p>`}`);
    }
    return this.netHtml() + ps.map((p) => {
      const os = s.amount === "offer" || s.amount === "open_or_offer" ? this.k.offers(p.id, this.service, this.c.online()).offers : [], h = ES_HEALTH[p.health];
      return `<section class="card rw-card"><h2><bdi data-names="off">${esEsc(p.name)}</bdi></h2>${h ? noticeHtml(this.t, { level: p.health === "down" ? "warning" : "info", text: this.t(h) }) : ""}${os.length ? this.list(os.map((o) => pick(p.id, o, false)).join(""), "time_size") : ""}${s.amount === "offer" ? "" : this.act(`provider:${p.id}`, os.length ? "es_other_amount" : "es_go_on", { cls: os.length ? "secondary" : "primary", ...(p.health === "down" ? { why: this.t("es_h_down") } : {}) })}</section>`;
    }).join("");
  }
  /** What a plan holds and how long it lasts, shown only where the providers say it. */
  private planPicks(all: readonly EsOffer[]): string {
    const row = (word: string, now: string, act: string, l: readonly (readonly [string, string])[]): string => `<p class="note">${esEsc(this.t(word))}</p><div class="es-pick" role="group" aria-label="${esEsc(this.t(word))}" data-order="fixed" data-why="time_size">${l.map(([v, w]) => `<button type="button" class="secondary${now === v ? " on" : ""}" aria-pressed="${now === v}" data-act="${esEsc(this.c.prefix)}${act}:${v}"><span>${esEsc(w)}</span></button>`).join("")}</div>`;
    const kinds = ESSENTIAL.plans.kinds.filter((k) => all.some((o) => o.kind === k)), days = (n: number): string => this.size({ id: "", amount: 0, currency: "", days: n });
    return `${kinds.length > 1 ? row("es_k", this.kindOf, "kind", [["", this.t("es_k_any")], ...kinds.map((k) => [k, this.t(`es_k_${k}`)] as const)]) : ""}${all.some((o) => o.days) ? row("es_len", this.lasts, "lasts", [["", this.t("es_len_any")], ...ESSENTIAL.plans.lengths.map((n) => [String(n), days(n)] as const)]) : ""}`;
  }
  /** The number first: the providers are asked whose it is; nothing is guessed from its first digits. */
  private netHtml(): string {
    if (this.kind !== "phone" || this.c.till || !this.k.providers.some((p) => p.owns && p.countries.includes(this.land()))) return "";
    const one = this.nets?.length ? this.who(this.nets[0]!) : ""; if (this.known) return `<section class="card rw-card"><p>${esEsc(this.t("es_d_phone"))} <bdi dir="ltr"><strong>${esEsc(this.detail)}</strong></bdi></p>${this.nets ? `<p class="al-state">${esEsc(one ? this.t("es_net_is", { name: one }) : this.t("es_net_none"))}</p>` : ""}<div class="actions">${this.act("renumber", "change")}</div></section>`;
    return `<section class="card rw-card" data-form>${this.c.phone("esPhone", this.t("es_d_phone"), this.land())}<div class="actions">${this.act("net", "es_net_find", { attrs: ` data-wait${this.c.online() ? "" : " disabled"}`, ...(this.c.online() ? {} : { why: this.t("es_offline") }) })}${this.M.contactBtn()}</div><p class="note">${esEsc(this.t("es_net_first"))}</p></section>`;
  }
  /** Somebody opened a link: a request to pay, or a present. */
  private openHtml(): string {
    const x = this.seen!; if (x.state === "ended" || x.state === "used") return this.card(this.t("es_link"), `<p>${esEsc(this.t(`es_l_${x.state}`))}</p>${this.act("home", "es_first")}`);
    if (x.state === "waits") return this.card(this.t("es_gift_from", { name: x.name }), `<p>${esEsc(this.t("es_opens_on", { day: this.day(x.day) }))}</p>`);
    if (x.purchase) return this.M.present(x.name, x.note, x.purchase, this.k.providers.find((p) => p.id === x.purchase!.quote.ask.provider)!.offers("voucher").find((o) => o.id === x.purchase!.quote.ask.offer)?.name ?? this.t(ES_SERVICE.voucher));
    const s = esService(x.service), ps = this.k.find(x.service, x.country).filter((p) => x.providers.includes(p.id)), rows = s.amount === "due" ? "" : ps.flatMap((p) => p.offers(x.service).map((o) => `<li><strong><bdi>${esEsc(this.size(o) || this.c.money(o.amount, o.currency))}</bdi></strong><span class="note"><bdi>${esEsc(p.name)}</bdi>${this.size(o) ? ` · ${esEsc(this.c.money(o.amount, o.currency))}` : ""}</span>${this.M.offerLines(o)}${this.act(`viaoffer:${p.id}:${o.id}`, "es_choose")}</li>`)).join("");
    const p = ps.find((y) => y.id === this.provider) ?? ps[0], rule = p?.rule(x.service), eg = new Intl.NumberFormat(this.c.lang(), { minimumFractionDigits: p ? this.c.decimals(p.currency) : 2 }).format(10);
    return this.card(this.t("es_for", { name: x.name }), `${x.note ? `<p data-names="off">${esEsc(x.note)}</p>` : ""}<p><strong>${esEsc(this.t(ES_SERVICE[x.service]))}</strong> <bdi dir="ltr">${esEsc(x.end)}</bdi></p><p class="note">${esEsc(this.t("es_for_rule"))}</p>${rows ? this.list(rows, "time_size") : ""}${s.amount === "offer" || !p ? "" : `${s.amount === "due" ? "" : this.box("esAmount", s.amount === "due_or_open" ? "es_amount_due" : "es_amount", this.amount, "amount", eg, ' inputmode="decimal" dir="ltr"')}${rule?.least && rule.most ? `<p class="note">${esEsc(this.t("es_limits", { least: this.c.money(rule.least, p.currency), most: this.c.money(rule.most, p.currency) }))}</p>` : ""}${this.act("viago", "es_go_on", { cls: "primary", ...(this.c.online() ? {} : { why: this.t("es_offline") }) })}`}${this.problem ? noticeHtml(this.t, { level: "error", text: this.t(ES_NO[this.problem]), how: this.t(this.problem === "amount" ? "es_f_amount" : "es_f_later") }) : ""}`, " data-form");
  }
  private askVia(): void {
    const n = this.amount.trim() ? ckParseAmount(this.amount, this.c.decimals(this.k.providers.find((p) => p.id === this.provider)!.currency)) : null, r = this.links.quote(this.via, this.provider, this.offer || null, n, this.c.abroad?.mine()); if ("refused" in r) { if (r.refused === "link") { this.openLink(this.via); return; } this.problem = r.refused as EsRefusal; return; }
    this.quote = r; this.agreed.clear(); this.go("review");
  }
  private detailsHtml(): string {
    const s = esService(this.service), p = this.k.providers.find((x) => x.id === this.provider)!, o = this.offer ? p.offers(this.service).find((x) => x.id === this.offer) : undefined, asks = !o && s.amount !== "due", rule = p.rule(this.service);
    const field = s.detail === "none" ? "" : this.known ? `<p><strong>${esEsc(this.t("es_d_phone"))}</strong> <bdi dir="ltr">${esEsc(this.detail)}</bdi></p>${this.act("renumber", "change")}` : s.detail === "phone" ? this.c.phone("esPhone", this.t("es_d_phone"), this.land()) + this.M.contactBtn() : this.box("esDetail", ES_DETAIL[s.detail]!, this.detail, "detail", rule.lengths?.[0] ? "0".repeat(rule.lengths[0]).replace(/(\d{4})(?=\d)/g, "$1 ") : s.detail === "passengers" ? "1" : "S-1042", ` ${rule.digits ? 'inputmode="numeric" ' : ""}autocapitalize="off" spellcheck="false" dir="ltr"`);
    const limits = rule.least && rule.most ? `<p class="note">${esEsc(this.t("es_limits", { least: this.c.money(rule.least, p.currency), most: this.c.money(rule.most, p.currency) }))}</p>` : "";
    const amount = asks ? this.box("esAmount", s.amount === "due_or_open" ? "es_amount_due" : "es_amount", this.amount, "amount", new Intl.NumberFormat(this.c.lang(), { minimumFractionDigits: this.c.decimals(p.currency) }).format(10), ' inputmode="decimal" dir="ltr"') + limits : "";
    const wrong = this.tried && this.problem ? noticeHtml(this.t, { level: "error", text: this.t(ES_NO[this.problem]), how: this.t(this.problem === "amount" ? "es_f_amount" : this.problem === "provider_down" ? "es_f_later" : this.problem === "offer_gone" || this.problem === "offer" ? "es_f_offer" : "es_f_detail") }) : "";
    return this.card(this.t(ES_SERVICE[this.service]), `<p class="note"><bdi data-names="off">${esEsc(p.name)}</bdi>${o ? `${this.size(o) ? ` · <bdi>${esEsc(this.size(o))}</bdi>` : ""} · ${esEsc(this.c.money(o.amount, o.currency))}` : ""}</p>${field}${amount}${this.box("esWhom", "es_whom", this.whom, "whom", this.t("es_whom_hint"))}${wrong}${this.act("check", "es_check", { cls: "primary", attrs: " data-wait", ...(this.c.online() ? {} : { why: this.t("es_offline") }) })}`, " data-form");
  }
  /** What the person reads before and after paying, as words and values: the page, the voice and the receipt say the same. */
  private rows(q: EsQuote): (readonly [string, string, "" | "name" | "code" | "total"])[] {
    const m = (n: number, cur = q.currency): string => this.c.money(n, cur), one = this.step === "one" ? this.k.buys.get(this.one)?.for ?? "" : this.whom;
    return [["es_provider", this.who(q.ask.provider), "name"], ...(q.ask.detail ? [[ES_DETAIL[esService(q.ask.service).detail]!, this.veiled ? esHide(q.ask.detail) : q.ask.detail, "code"] as const] : []), ...(q.holder ? [["es_holder", q.holder, "name"] as const] : []), ...(one ? [["es_whom_is", one, "name"] as const] : []),
      ...(q.amount_currency !== q.currency ? [["es_their_price", m(q.amount, q.amount_currency), ""] as const] : []), ["es_price", m(q.pay), ""], ["es_fee", m(q.fee), ""], ["es_total", m(q.total), "total"]];
  }
  /** Paying for somebody through their link: their number is never shown whole. */
  private get veiled(): boolean { const b = this.step === "one" ? this.k.buys.get(this.one) : undefined; return b ? this.links.hidden(b) : !!this.via; }
  private sums(q: EsQuote): string {
    return `<dl class="es-sums">${this.rows(q).map(([w, v, how]) => `<div${how === "total" ? ' class="es-total"' : ""}><dt>${esEsc(this.t(w))}</dt><dd>${how === "name" ? `<bdi data-names="off">${esEsc(v)}</bdi>` : how === "code" ? `<bdi dir="ltr">${esEsc(v)}</bdi>` : esEsc(v)}</dd></div>`).join("")}</dl>`;
  }
  /** The lines a counter or a kiosk prints once the provider has delivered: what was bought, the figures and the code. Null before that. */
  slip(id = this.one): string[] | null {
    const b = this.k.buys.get(id); if (!b || b.state !== "delivered") return null;
    return [this.t(ES_SERVICE[b.quote.ask.service]), ...this.rows(b.quote).map(([w, v]) => `${this.t(w)}: ${v}`), ...(b.result ? [`${this.t("es_code")}: ${b.result.text}`] : []), this.when(b.delivered_at!)];
  }
  /** The words read aloud on this step: what is bought, for how much, and what to look at twice; after paying, what happened and the code digit by digit. */
  aloudText(): string {
    const b = this.step === "one" ? this.k.buys.get(this.one) : undefined, q = b?.quote ?? this.quote; if (!q) return "";
    const said = b ? [this.t(ES_SAY[b.state]![1]), ...(b.result ? [`${this.t("es_code")}: ${[...b.result.text.replace(/\s/g, "")].join(" ")}`] : [])] : q.signs.map((s) => this.t(ES_SIGN[s]));
    return [this.t(ES_SERVICE[q.ask.service]), ...this.rows(q).map(([w, v, how]) => `${this.t(w)}: ${how === "code" ? [...v].join(" ") : v}`), ...said].join(". ");
  }
  /** Read this aloud, for anyone who would rather listen; it starts only when pressed and stops at the next step. */
  private readonly voice = new ReadAloud(() => this.c.draw());
  quiet(): void { this.voice.stop(); }
  private aloud(): string { return `<div class="actions">${this.act("read", this.voice.reading ? "ra_stop" : "ra_read")}</div>${readAloudNote(this.t, this.voice, "es")}`; }
  private reviewHtml(): string {
    const q = this.quote!, must = q.must, tell = q.signs.filter((s) => !must.includes(s)), left = must.filter((s) => !this.agreed.has(s));
    const warns = must.map((s) => `<label class="es-agree"><input type="checkbox" data-act="${esEsc(this.c.prefix)}agree:${s}"${this.agreed.has(s) ? " checked" : ""}><span>${esEsc(this.t(ES_SIGN[s]))}</span></label>`).join("");
    return this.card(this.t("es_review"), `${this.sums(q)}${this.aloud()}${q.until ? `<p class="note">${esEsc(this.t("es_until", { time: new Intl.DateTimeFormat(this.c.lang(), { timeStyle: "short" }).format(q.until * 1000) }))}</p>` : ""}${tell.length ? noticeHtml(this.t, { level: "info", text: tell.map((s) => this.t(ES_SIGN[s])).join(" ") }) : ""}${must.length ? `<fieldset class="es-must"><legend>${esEsc(this.t("es_look_again"))}</legend>${warns}</fieldset>` : ""}${this.problem ? noticeHtml(this.t, { level: "error", text: this.t(ES_NO[this.problem]), fix: { label: this.t("es_new_price"), act: `${this.c.prefix}check` } }) : ""}
      ${this.c.till?.cash ? `<p class="note">${esEsc(this.t("es_cash_rule"))}</p>` : ""}${this.act("pay", this.c.till?.cash ? "es_cash" : "es_pay", { cls: "primary", v: { amount: this.c.money(q.total, q.currency) }, attrs: " data-wait", ...(left.length ? { why: this.t("es_n_confirm") } : this.c.online() ? {} : { why: this.t("es_offline") }) })}<p class="note">${this.c.icon("ui-lock")}<span>${esEsc(this.t("es_safe"))}</span></p>`);
  }
  private oneHtml(): string {
    const b = this.k.buys.get(this.one)!, s = b.state, r = this.k.reports.get(b.id);
    const [level, word] = ES_SAY[s]!, note = level === "error" ? "" : noticeHtml(this.t, { level, text: this.t(word) }), token = b.result ? `<div class="es-token"><span>${esEsc(this.t("es_code"))}</span>${this.c.till ? `<output dir="ltr">${esEsc(b.result.text)}</output>` : copyFieldHtml(this.t, { name: this.t("es_code"), value: b.result.text })}</div>` : "";
    const done = s === "delivered", more = this.open === "save" ? `${this.box("esName", "es_name", this.field, "field", this.t("es_name_hint"))}<label class="es-agree"><input type="checkbox" data-act="${esEsc(this.c.prefix)}remind"${this.remind ? " checked" : ""}><span>${esEsc(this.t("es_remind"))}</span></label>${this.act("dosave", "es_save", { cls: "primary" })}`
      : this.open === "regular" ? `<div class="kd-pick" role="group" aria-label="${esEsc(this.t("es_how_often"))}" data-order="fixed" data-why="time_size">${ESSENTIAL.regular.every.map((e) => `<button type="button" class="secondary${this.every === e ? " on" : ""}" aria-pressed="${this.every === e}" data-act="${esEsc(this.c.prefix)}every:${e}"><span>${esEsc(this.t(ES_EVERY[e]))}</span></button>`).join("")}</div>${this.box("esMost", "es_most", this.field, "field", new Intl.NumberFormat(this.c.lang()).format(b.quote.total / 10 ** this.c.decimals(b.quote.currency)), ' inputmode="decimal" dir="ltr"')}<p class="note">${esEsc(this.t("es_regular_rule"))}</p>${this.act("doregular", "es_start", { cls: "primary" })}`
      : this.open === "report" ? `<div class="es-reasons" role="group" aria-label="${esEsc(this.t("es_problem"))}" data-order="fixed" data-why="most_used">${ESSENTIAL.problems.reasons.map((x) => this.act(`doreport:${x}`, ES_REASON[x]!)).join("")}</div>`
      : this.open === "split" ? `<label class="field" for="esPeople"><span>${esEsc(this.t("es_people"))}</span><input id="esPeople" type="text" inputmode="numeric" dir="ltr" data-in="${esEsc(this.c.prefix)}people" value="${esEsc(this.people)}" placeholder="2"></label>${this.act("dosplit", "es_split_go", { cls: "primary" })}` : "";
    const com = this.c.till?.commission?.(b), earned = done && com ? `<p class="note">${esEsc(this.t("es_commission", { amount: this.c.money(com, b.quote.currency) }))}</p>` : ""; const share = this.k.shares.get(b.id), shared = share ? `<p class="note">${esEsc(this.t("es_shared", { n: Object.keys(share).length - 1, amount: this.c.money(Object.values(share).at(-1)!, b.quote.currency) }))}</p>` : "";
    const report = r ? noticeHtml(this.t, { level: "info", text: this.t(r.answer === "given_back" ? "es_p_back" : r.answer ? "es_p_stands" : "es_p_asked", { day: this.when(r.answer_by) }) }) : "";
    const acts = `<div class="actions">${done && !this.veiled ? this.act(`again:${b.id}`, "es_again", { icon: "ui-undo", cls: "primary" }) + (this.c.till ? (r ? "" : this.act("open:report", "es_problem")) : this.act("open:save", "es_save_it") + this.act("open:regular", "es_make_regular") + (share ? "" : this.act("open:split", "es_split")) + (this.c.receipt ? this.act("receipt", "es_receipt", { icon: "ui-receipt" }) : "") + (r ? "" : this.act("open:report", "es_problem"))) : ""}${s === "waiting_payment" || s === "approval" ? this.act("stop", "es_stop") : ""}${["payment_failed", "stopped", "refunded"].includes(s) && !this.veiled ? this.act(`again:${b.id}`, "es_try", { cls: "primary" }) : ""}</div>`;
    return this.card(this.t(ES_SERVICE[b.quote.ask.service]), `${this.c.chip(ESSENTIAL.shown[s])}${note}${token}${this.c.own ? this.M.how(b) : ""}${report}${this.sums(b.quote)}${this.aloud()}${shared}${earned}${acts}${this.c.own && !this.veiled ? this.M.after(b) : ""}${more ? `<div class="es-more">${["save", "regular", "split"].includes(this.open) ? `<div data-form>${more}</div>` : more}</div>` : ""}`);
  }

  private go(step: EsStep): void {
    if (step === "one") this.M.reset();
    if (step !== this.step && typeof document !== "undefined") setTimeout(() => { esTop(); });   // a new step starts at its top
    this.quiet(); this.step = step; this.open = ""; this.problem = null; this.tried = false; }
  private fill(service: EsServiceId, provider: string, detail: string): void { this.service = service; this.provider = provider; this.offer = ""; this.detail = detail; this.whom = ""; this.amount = ""; }
  private ask(): void {
    const dec = this.c.decimals(this.k.providers.find((p) => p.id === this.provider)!.currency), n = this.amount.trim() ? ckParseAmount(this.amount, dec) : null; this.tried = true;
    const r = this.k.quote({ provider: this.provider, service: this.service, country: this.land(), detail: this.typed, offer: this.offer || null, amount: n, ...(this.c.abroad ? { mine: this.c.abroad.mine() } : {}) }); if ("refused" in r) { this.problem = r.refused; this.step = "details"; return; }
    this.quote = r; this.agreed.clear(); this.go("review");
  }
  private buy(steppedUp = false): void {
    const q = this.quote!, r = this.via ? this.links.buy(q.id, `s${this.key}`, [...this.agreed]) : this.k.buy(q.id, `s${this.key}`, { confirmed: [...this.agreed], stepped_up: steppedUp, for: this.whom, cash: !!this.c.till?.cash });
    if ("changed" in r) { this.quote = r.changed; this.agreed.clear(); this.told = { level: "warning", text: this.t("es_changed") }; return; }
    if ("refused" in r) { if (r.refused === "link") { this.openLink(this.via); return; } if (r.refused === "step_up") { this.c.stepUp(() => { this.buy(true); this.c.draw(); }); return; } this.problem = r.refused; return; }
    this.key++; this.via = ""; this.one = r.purchase; this.go("one"); const b = this.k.buys.get(r.purchase)!; if (b.state === "waiting_payment") this.c.pay(b, (ok) => { this.k.paid(b.id, ok); this.c.draw(); });
  }
  doAct(a: string): boolean {
    const p = this.c.prefix; if (!a.startsWith(p)) return false; const [w = "", x = "", y = ""] = a.slice(p.length).split(":"), b = this.k.buys.get(this.one); this.told = null;
    if (w === "k") { const s = this.B.act(a.slice(p.length + 2)); if (s && s !== "stay") this.go(s); return true; }
    if (w === "x") { const s = this.M.act(a.slice(p.length + 2)); if (s === "home") { this.go("home"); this.told = { level: "success", text: this.t("es_saved_ok") }; } else if (s && s !== "stay") this.go(s); return true; }
    if (w === "home" || w === "back") { if (w === "back" && this.via && this.step === "review") this.go("open"); else if (w === "back" && this.step === "review") this.go("details"); else if (w === "back" && this.step === "details") this.go("offers"); else { this.go("home"); this.need = ""; this.via = ""; this.nets = null; this.kindOf = ""; this.lasts = ""; } }
    else if (w === "read") this.voice.press("es", this.aloudText(), this.c.lang());
    else if (w === "mine") this.go("mine");
    else if (w === "clearfind") this.find = "";
    else if (w === "service") { this.via = ""; this.nets = null; this.kindOf = ""; this.lasts = ""; this.fill(x as EsServiceId, "", ""); if (this.c.online()) for (const q of this.k.find(this.service, this.land())) this.k.offers(q.id, this.service); this.go("offers"); }
    else if (w === "need") this.need = x; else if (w === "kind") this.kindOf = x as EsPlanKind | ""; else if (w === "lasts") this.lasts = x;
    else if (w === "net") { const n = this.c.number("esPhone"); if (!n) this.told = { level: "warning", text: this.t("es_n_missing") }; else { this.detail = n; this.nets = this.links.network(this.service, this.land(), n); } }
    else if (w === "name") { this.naming = this.naming === x ? "" : x; this.field = this.k.saved.find((q) => q.id === x)?.name ?? ""; }
    else if (w === "doname") { if (this.k.rename(x, this.field)) this.naming = ""; else this.told = { level: "warning", text: this.t("es_name_first") }; }
    else if (w === "viaoffer") { this.provider = x; this.offer = y; this.askVia(); } else if (w === "viago") { this.offer = ""; this.askVia(); }
    else if (w === "offer") { this.provider = x; this.offer = y; this.go("details"); }
    else if (w === "provider") { this.provider = x; this.offer = ""; this.go("details"); }
    else if (w === "renumber") { this.detail = ""; this.nets = null; }
    else if (w === "check") { if (this.via) this.askVia(); else this.ask(); }
    else if (w === "agree") { if (this.agreed.has(x as EsSign)) this.agreed.delete(x as EsSign); else this.agreed.add(x as EsSign); }
    else if (w === "pay") this.buy();
    else if (w === "habit") { this.one = x; this.go("one"); this.open = "regular"; this.every = y as EsEvery; this.field = ""; }
    else if (w === "one") { this.one = x; this.go("one"); }
    else if (w === "saved") { const s = this.k.saved.find((q) => q.id === x); if (s) { this.away = s.country === this.c.country() ? "" : s.country; this.fill(s.service, s.provider, s.detail); this.whom = s.name; if (esService(s.service).amount === "due") this.ask(); else this.go("details"); } }
    else if (w === "again") { const o = this.k.buys.get(x); if (o) { this.away = o.quote.ask.country === this.c.country() ? "" : o.quote.ask.country; this.fill(o.quote.ask.service, o.quote.ask.provider, o.quote.ask.detail); this.offer = o.quote.ask.offer ?? ""; this.whom = o.for; if (!this.offer) this.amount = String(o.quote.amount / 10 ** this.c.decimals(o.quote.amount_currency)); this.go("details"); } }
    else if (w === "homeyes" || w === "homeno") { this.k.homeAnswer(x, w === "homeyes"); const o = this.k.buys.get(x); if (o?.state === "waiting_payment") this.c.pay(o, (ok) => { this.k.paid(o.id, ok); this.c.draw(); }); }
    else if (w === "homeoff") { const m = { ...this.k.home?.members }; delete m[x]; this.k.setHome(m); }
    else if (w === "dohome") { const n = this.money(this.field, this.k.providers[0]!.id), name = this.who2.trim().slice(0, 40).replaceAll(":", " "); if (!name || n === null) this.told = { level: "warning", text: this.t("es_home_how") }; else try { this.k.setHome({ ...this.k.home?.members, [name]: n }); this.open = ""; this.who2 = ""; } catch { this.told = { level: "info", text: this.t("es_plan_home") }; } }
    else if (w === "low") { this.open = this.open === "low" && this.low === x ? "" : "low"; this.low = x; this.field = ""; this.amount = ""; this.lowMost = ""; this.lowBuys = false; }
    else if (w === "lowbuys") this.lowBuys = !this.lowBuys;
    else if (w === "unlow") { this.k.unwatch(x); this.open = ""; }
    else if (w === "dolow") {
      const s = this.k.saved.find((q) => q.id === this.low)!, line = this.money(this.field, s.provider), amount = this.money(this.amount, s.provider), most = this.money(this.lowMost, s.provider);
      if (!line || (this.lowBuys && (!amount || !most || most < amount))) this.told = { level: "warning", text: this.t("es_low_how") }; else try { this.k.watch(s.id, line, this.lowBuys ? { offer: null, amount, most: most! } : null); this.open = ""; this.told = { level: "success", text: this.t("es_low_ok") }; } catch { this.told = { level: "info", text: this.t("es_plan") }; }
    }
    else if (w === "forget") this.k.forget(x);
    else if (w === "stopreg") { const r = this.k.regular.find((q) => q.id === x); if (r) r.on = false; }
    else if (w === "stop") this.k.stop(this.one);
    else if (w === "receipt" && b) this.c.receipt?.(b, this.rows(b.quote).map(([k, v]) => [this.t(k), v] as const));
    else if (w === "open") { this.open = this.open === x ? "" : x as typeof this.open; this.field = x === "save" ? b?.for ?? "" : ""; }
    else if (w === "remind") this.remind = !this.remind;
    else if (w === "every") this.every = x as EsEvery;
    else if (b && w === "dosave") { if (this.field.trim()) { this.k.save(this.field, b.quote.ask, this.remind); this.open = ""; this.told = { level: "success", text: this.t("es_saved_ok") }; } else this.told = { level: "warning", text: this.t("es_name_first") }; }
    else if (b && w === "doregular") this.regular(b);
    else if (b && w === "doreport") { this.k.report(b.id, x); this.open = ""; }
    else if (b && w === "dosplit") { const n = Number(this.people); if (Number.isInteger(n) && n >= 2 && n <= 20) { this.k.split(b.id, Array.from({ length: n - 1 }, (_z, i) => `p${i}`)); this.open = ""; } else this.told = { level: "warning", text: this.t("es_people_how") }; }
    return true;
  }
  private regular(b: EsPurchase): void {
    const most = this.field.trim() ? ckParseAmount(this.field, this.c.decimals(b.quote.currency)) : b.quote.total, today = Math.floor(this.c.now() / ES_DAY_S), q = this.k.quote(b.quote.ask);
    if ("refused" in q || !most || most < q.total) { this.told = { level: "warning", text: this.t("es_most_how", { amount: this.c.money(b.quote.total, b.quote.currency) }) }; return; }
    try { this.k.startRegular(q.id, this.every, today + (this.every === "month" ? ESSENTIAL.habit.month_days : ESSENTIAL.regular.days[this.every]), most); this.open = ""; this.told = { level: "success", text: this.t("es_regular_ok") }; } catch { this.told = { level: "info", text: this.t("es_plan") }; }
  }
  /** Typing. True when the page should be drawn again (only the search does that). */
  input(name: string, value: string): boolean {
    const p = this.c.prefix; if (!name.startsWith(p)) return false; const k = name.slice(p.length);
    if (k.startsWith("x-")) return this.M.input(k.slice(2), value); if (k.startsWith("k-")) return this.B.input(k.slice(2), value); if (k === "land") { this.away = value === this.c.country() ? "" : value; return true; } if (k === "find") { this.find = value; return true; } if (k === "detail") this.detail = value; else if (k === "amount") this.amount = value; else if (k === "whom") this.whom = value; else if (k === "field") this.field = value; else if (k === "people") this.people = value; else if (k === "who") this.who2 = value; else if (k === "lowmost") this.lowMost = value; return false;
  }
}
