/** What was still open on LynkAds' pages (ADS piece 13), drawn only here on ts/src/admore.ts: the best mix for this money, other shops of the same kind, one currency for the head
 *  office, what a new customer stays worth, reports that are kept, a link for an auditor, all campaigns as a file, the state of each connection, a screen for the wall, ready
 *  questions, false clicks to ask back, the energy of an ad and fresh versions of a tired one. Words adp_mo_. */
import { adBesideShops, adEnergy, adKeptBeside, adMixFor, adOddClicks, adStaysWorth } from "./admore.js";
import type { AdWorthOrder } from "./admore.js";
import { noticeHtml } from "./errorbox.js";
import { saveFile } from "./outputs.js";
import { sampleQuote } from "./samplefx.js";
import { SAMPLE_USD_RATES } from "./fxsample.generated.js";

export interface AmvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string }; day: (d: number) => string; money: (cents: number) => string }
export interface AmvCamp { id: string; name: string; text: string; platforms: string[]; total: number; first: number; last: number; spent: number; results: number; live: boolean; needs: boolean; seen: number; bytes: number; claimed: number; orders: number; /** clicks counted by the business's own page, by platform */ clicks: Readonly<Record<string, readonly { id: string; at: number; from: string }[]>> }
export interface AmvHost { known: () => Readonly<Record<string, readonly number[]>>; least: number; accounts: () => string[]; name: (platform: string) => string; today: () => number; camps: () => AmvCamp[]; totals: (days: number) => Readonly<Record<string, readonly [number, number]>>; state: (platform: string) => { state: "ok" | "silent" | "never"; waits: number }; take: (mix: Readonly<Record<string, number>>) => void; online: () => boolean; later: (fn: () => void) => void; log: (type: string, payload: Record<string, unknown>) => void; fresh: (campaign: string, layout: string) => void; practice: () => boolean }
/** What every ad is paid in (catalog/ad-sales.v1.json); another currency is only for reading. */
const AMV_PAY = "USD";
interface AmvKept { n: number; a: number; b: number; rows: Record<string, readonly [number, number]> }

export class AdMorePage {
  shops: { mine: readonly [number, number]; others: readonly (readonly [number, number])[] } | null = null; joined = false; worth: AdWorthOrder[] = []; kept: AmvKept[] = []; audits: number[] = []; currency = ""; asked: Record<string, { n: number; state: "sent" | "paid" | "refused"; cents: number }> = {}; question = "";
  constructor(private h: AmvHost) {}
  private num(L: AmvLook, n: number): string { return new Intl.NumberFormat(L.locale).format(n); }
  private btn(L: AmvLook, act: string, word: string, main = false): string { return `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${L.esc(act)}">${L.esc(L.t(word))}</button>`; }
  private row(L: AmvLook, a: string, b: string, sub = "", names = false): string { return `<li><span class="sv-main"><span class="sv-nm"${names ? ' data-names="off"' : ""}>${L.esc(a)}</span>${sub ? `<span class="sv-sub">${L.esc(sub)}</span>` : ""}</span><strong>${L.esc(b)}</strong></li>`; }
  /** In the form, beside the budget. */
  mixHtml(L: AmvLook, total: number): string {
    const m = adMixFor(this.h.known(), total, this.h.least); if (!m) return ""; return `<div id="adoMix"><p class="sv-note">${L.esc(L.t("adp_mo_mix"))}</p><ul class="sv-rows">${Object.entries(m).sort((a, b) => b[1] - a[1]).map(([p, c]) => this.row(L, this.h.name(p), L.money(c), "", true)).join("")}</ul><p class="sv-btns">${this.btn(L, "o_mo_mix", "adp_mo_mix_use")}</p></div>`;
  }
  /** On the results page. */
  resultsHtml(L: AmvLook): string {
    const { t, esc } = L, s = this.shops && this.joined ? adBesideShops(this.shops.mine, this.shops.others) : null, spent = Object.values(this.h.totals(30)).reduce((a, x) => a + x[0], 0), cur = this.currency, rate = cur ? sampleQuote("USD", cur, 1_000_000) : null;
    const w = adStaysWorth(this.worth, this.h.today()), names = new Map(this.h.camps().map((c) => [c.id, c.name])), dates = new Intl.DisplayNames([L.locale], { type: "currency" }), curs = Object.keys(SAMPLE_USD_RATES).filter((c) => c !== "USD").map((c): [string, string] => [c, dates.of(c) ?? c]).sort((a, b) => a[1].localeCompare(b[1], L.locale));
    return `<h3>${esc(t("adp_mo_ask"))}</h3><div class="sv-chips" role="group" aria-label="${esc(t("adp_mo_ask"))}">${(["best", "needs", "spent", "why"] as const).map((q) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${q === this.question}" data-act="adp:o_mo_q:${q}">${esc(t(`adp_mo_q_${q}`))}</button>`).join("")}</div>${this.question ? `<p role="status">${esc(this.answer(L))}</p>` : ""}
      <h3>${esc(t("adp_mo_shops"))}</h3>${!this.joined ? `<p class="sv-note">${esc(t("adp_mo_shops_h"))}</p><p class="sv-btns">${this.btn(L, "o_mo_join", "adp_mo_join")}</p>` : `<p>${esc(s ? t("adp_mo_shops_s", { n: this.num(L, s.count), a: this.num(L, s.cheaper), b: this.num(L, s.dearer) }) : t("adp_mo_shops_no"))}</p>${s ? `<p class="sv-note">${esc(t("adp_mo_shops_m", { a: L.money(s.low), b: L.money(s.high) }))}</p>` : ""}<p class="sv-btns">${this.btn(L, "o_mo_join", "adp_mo_leave")}</p>`}
      ${Object.keys(w).length ? `<h3>${esc(t("adp_mo_worth"))}</h3><ul class="sv-rows">${Object.entries(w).flatMap(([ad, d]) => Object.entries(d).map(([n, [k, v]]) => this.row(L, names.get(ad) ?? ad, L.money(v), t("adp_mo_worth_d", { n: this.num(L, Number(n)), k: this.num(L, k) }), true))).join("")}</ul>` : ""}
      <label class="sv-field" for="adoCur"><span>${esc(t("adp_mo_cur"))}</span><select id="adoCur" data-in="adp:o_mo_cur"><option value="">${esc(dates.of(AMV_PAY) ?? AMV_PAY)}</option>${curs.map(([c, n]) => `<option value="${c}"${c === cur ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>${cur && rate ? `<p><strong>${esc(new Intl.NumberFormat(L.locale, { style: "currency", currency: cur }).format((spent / 100) * (rate / 1_000_000)))}</strong></p><p class="sv-note">${esc(t("adp_mo_rate", { n: new Intl.NumberFormat(L.locale, { style: "currency", currency: cur, maximumFractionDigits: 4 }).format(rate / 1_000_000), a: L.day(this.h.today()) }))}${this.h.practice() ? ` (${esc(t("adp_sample"))})` : ""}</p>` : ""}
      <h3>${esc(t("adp_mo_kept"))}</h3>${this.kept.length ? `<ul class="sv-rows">${this.kept.map((k) => this.keptHtml(L, k)).join("")}</ul>` : ""}<p class="sv-note">${esc(t("adp_mo_kept_h"))}</p><p class="sv-btns">${this.btn(L, "o_mo_keep", "adp_mo_keep")}${this.btn(L, "o_mo_file", "adp_mo_file")}</p>
      <h3>${esc(t("adp_mo_audit"))}</h3>${this.audits.filter((d) => d >= this.h.today()).map((d) => `<p>${esc(t("adp_rp_on", { n: L.day(d) }))}</p>`).join("")}<p class="sv-note">${esc(t("adp_mo_audit_h"))}</p><p class="sv-btns">${this.btn(L, "o_mo_audit", "adp_rp_make")}</p>`;
  }
  private keptHtml(L: AmvLook, k: AmvKept): string {
    const c = adKeptBeside(k.rows, this.h.totals(k.b - k.a + 1)), all = Object.values(k.rows).reduce((s, x) => [s[0] + x[0], s[1] + x[1]], [0, 0]); return `<li><span class="sv-main"><span class="sv-nm">${L.esc(`${L.day(k.a)} – ${L.day(k.b)}`)}</span><span class="sv-sub">${L.esc(`${L.money(all[0]!)} · ${L.t("adp_o_results")}: ${this.num(L, all[1]!)}`)}</span>${c.map(([p, , , a, b]) => `<span class="sv-sub">${L.esc(L.t("adp_mo_since", { name: this.h.name(p), a: this.num(L, a), b: this.num(L, b) }))}</span>`).join("")}</span></li>`;
  }
  /** Answers come only from the figures on this page. */
  private answer(L: AmvLook): string {
    const { t } = L, live = this.h.camps(), q = this.question, tot = this.h.totals(7), each = Object.entries(tot).filter(([, x]) => x[1] > 0).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]); if (q === "best") return each.length ? t("adp_ls_best", { name: this.h.name(each[0]![0]), n: L.money(Math.round(each[0]![1][0] / each[0]![1][1])) }) : t("adp_h_none");
    if (q === "needs") { const n = live.filter((c) => c.needs); return n.length ? n.map((c) => c.name).join(", ") : t("adp_mo_none"); } if (q === "spent") return `${L.money(Object.values(tot).reduce((s, x) => s + x[0], 0))} · ${t("adp_o_results")}: ${this.num(L, Object.values(tot).reduce((s, x) => s + x[1], 0))}`;
    const before = this.h.totals(14), was = Object.entries(before).map(([p, x]): [string, number] => [p, (tot[p]?.[1] ?? 0) - (x[1] - (tot[p]?.[1] ?? 0))]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]; return was && was[1] ? t(was[1] > 0 ? "adp_mo_more" : "adp_mo_less", { name: this.h.name(was[0]), n: this.num(L, Math.abs(was[1])) }) : t("adp_mo_same");
  }
  /** In one ad: what two platforms both count, clicks that look false, fresh versions, and the energy it took. */
  oneHtml(L: AmvLook, c: AmvCamp, tired: boolean): string {
    const { t, esc } = L, odd = Object.entries(c.clicks).map(([k, x]): [string, number] => [k, adOddClicks(x).length]).filter(([k, n]) => n || this.asked[`${c.id}/${k}`]);
    return `${c.claimed > c.orders && c.orders ? noticeHtml(t, { level: "info", text: t("adp_mo_twice") }) : ""}
      ${odd.map(([k, n]) => { const a = this.asked[`${c.id}/${k}`]; return a ? `<p>${esc(t(a.state === "sent" ? "adp_mo_c_sent" : a.state === "paid" ? "adp_mo_c_paid" : "adp_mo_c_no", { name: this.h.name(k), n: L.money(a.cents) }))}</p>` : `${noticeHtml(t, { level: "warning", text: t("adp_mo_c", { name: this.h.name(k), n: this.num(L, n) }) })}<p class="sv-btns">${this.btn(L, `o_mo_back:${c.id}~${k}`, "adp_mo_c_ask")}</p>`; }).join("")}
      ${tired && c.live ? `<p>${esc(t("adp_mo_fresh"))}</p><p class="sv-btns">${(["new", "sale", "season"] as const).map((x) => `<button type="button" class="${L.btn.secondary}" data-act="adp:o_mo_fresh:${c.id}~${x}">${esc(t(`adp_ly_${x}`))}</button>`).join("")}</p>` : ""}
      ${c.bytes && c.seen ? `<p class="sv-note">${esc(t("adp_mo_energy", { n: new Intl.NumberFormat(L.locale, { maximumFractionDigits: 2 }).format(adEnergy(c.bytes, c.seen) / 1000) }))}</p>` : ""}`;
  }
  /** Every connection: how it is and what waits for its answer. */
  healthHtml(L: AmvLook): string {
    const a = this.h.accounts(); if (!a.length) return ""; return `<h2>${L.esc(L.t("adp_mo_health"))}</h2><ul class="sv-rows">${a.map((p) => { const s = this.h.state(p); return this.row(L, this.h.name(p), L.t(s.state === "ok" ? "adp_mo_ok" : s.state === "silent" ? "adp_mo_silent" : "adp_b_join"), s.waits ? L.t("adp_mo_waits", { n: this.num(L, s.waits) }) : "", true); }).join("")}</ul>`;
  }
  /** Big figures for a screen on the wall. */
  wallHtml(L: AmvLook): string {
    const { t, esc } = L, c = this.h.camps(), one = this.h.totals(1), big = (word: string, v: string): string => `<div class="ad-wall-one"><strong>${esc(v)}</strong><span>${esc(t(word))}</span></div>`;
    return `<p class="sv-btns">${this.btn(L, "o_page:list", "adp_back")}</p><h2>${esc(t("adp_mo_wall"))}</h2><div class="ad-wall">${big("adp_spent", L.money(Object.values(one).reduce((s, x) => s + x[0], 0)))}${big("adp_o_results", this.num(L, Object.values(one).reduce((s, x) => s + x[1], 0)))}${big("adp_s_approved", this.num(L, c.filter((x) => x.live).length))}${big("adp_mo_q_needs", this.num(L, c.filter((x) => x.needs).length))}</div>`;
  }
  input(w: string, v: string): "redraw" { if (w === "o_mo_cur") this.currency = v; return "redraw"; }
  /** The word to say, "" for nothing, or null when it needs the network. */
  act(w: string, v: string, total: number): string | null {
    const [a = "", b = ""] = v.split("~"), today = this.h.today(); if (w === "o_mo_q") { this.question = this.question === v ? "" : v; return ""; }
    if (w === "o_mo_mix") { const m = adMixFor(this.h.known(), total, this.h.least); if (m) this.h.take(m); return ""; } if (w === "o_mo_fresh") { this.h.fresh(a, b); return ""; }
    if (w === "o_mo_file") { this.file(); return "adp_mo_saved"; }
    if (!this.h.online()) return null;
    if (w === "o_mo_join") { this.joined = !this.joined; this.h.log(this.joined ? "adshops.joined" : "adshops.left", {}); return ""; } if (w === "o_mo_keep") { this.kept.unshift({ n: this.kept.length + 1, a: today - 29, b: today, rows: { ...this.h.totals(30) } }); this.h.log("adreport.kept", { days: 30 }); return "adp_ok_kept"; }
    if (w === "o_mo_audit") { this.audits.push(today + 30); this.h.log("adreach.audit_shared", { days: 30 }); return "adp_ok_kept"; }
    if (w === "o_mo_back") { const c = this.h.camps().find((x) => x.id === a), n = c ? adOddClicks(c.clicks[b] ?? []).length : 0; if (!n) return ""; const r = (this.asked[`${a}/${b}`] = { n, state: "sent" as "sent" | "paid", cents: 0 }); this.h.log("adclicks.asked", { campaign: a, platform: b, clicks: n }); if (this.h.practice()) this.h.later(() => { r.state = "paid"; r.cents = Math.round((c!.spent / Math.max(1, c!.results)) * 0.1 * n); this.h.log("adclicks.answered", { campaign: a, platform: b, state: "paid" }); }); return ""; }
    return "";
  }
  /** Every campaign as rows that LynkAds and any spreadsheet read again (services/ad_more.py save). */
  private file(): void {
    const iso = (d: number): string => new Date(d * 86_400_000).toISOString().slice(0, 10), cell = (s: string): string => { const x = s.replace(/\s+/g, " ").trim(), safe = /^[=+@-]/.test(x) ? `'${x}` : x; return /[";]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; };
    saveFile("lynkomni-ads.csv", new Blob([`\ufeff${this.h.camps().map((c) => [cell(c.name), cell(c.text), cell(c.platforms.map((p) => this.h.name(p).split(",")[0]!).join(", ")), (c.total / 100).toFixed(2), iso(c.first), iso(c.last)].join(";")).join("\n")}\n`], { type: "text/csv" }));
  }
}
