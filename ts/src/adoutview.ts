/** LynkAds on every platform (build section 12): one advert, one budget, stopped everywhere with one press, and one honest count of orders,
 *  on ts/src/adformats.ts and ts/src/adreach.ts. Drawn only here, inside Your adverts, in the browser and in the Business app. Words adp_. The
 *  platforms answer in the cloud (services/ad_outside.py); on a page that is not in the cloud yet they are practice platforms. */
import { adFormatMisses, adFormatRow, adFormatRows, adFormatStatus, adMayJoin, adPlanLimit, adPlatforms } from "./adformats.js";
import type { AdBrief } from "./adformats.js";
import { AdReach, adSplit, adTruth } from "./adreach.js";
import type { AdTruth } from "./adreach.js";
import { AdStudio, adMediaHtml } from "./adstudio.js";
import type { StudioLook } from "./adstudio.js";
import { noticeHtml, summaryHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export interface AdoLook extends StudioLook { money: (cents: number) => string; language: string }
export interface AdoHost { online: () => boolean; plan: string; practice: boolean; later: (fn: () => void) => void; log: (type: string, payload: Record<string, unknown>) => void }
interface AdoCamp { id: string; name: string; text: string; reach: AdReach; by: Record<string, string[]>; results: Record<string, number>; truth: AdTruth | null }
const ADO_FAM: Readonly<Record<string, string>> = { search: "adp_fam_search", answers: "adp_fam_answers", photo: "adp_photo", short: "adp_fam_short", video: "adp_video", cards: "adp_cards", shopping: "adp_fam_shopping", creators: "adp_fam_creators", messages: "adp_fam_messages", leads: "adp_fam_leads", interactive: "adp_fam_interactive", apps: "adp_fam_apps", banners: "adp_fam_banners", sound: "adp_fam_sound", world: "adp_fam_world" };
const ADO_STATE: Readonly<Record<string, string>> = { queued: "adp_o_waits", sent: "adp_o_waits", confirmed: "adp_s_approved", failed: "adp_s_refused", stopped: "adp_o_stopped" };

export class AdOut {
  accounts: string[] = []; camps: AdoCamp[] = []; open = ""; form = false; msg: Notice | null = null; wrong: { field: string; text: string }[] = [];
  name = ""; text = ""; head = ""; total = "50.00"; chosen: string[] = []; studio = new AdStudio("places"); private n = 0;
  constructor(private h: AdoHost, private cents: (v: string) => number) {}

  brief(): AdBrief { const m = this.studio.media(), one = (v: string): string[] => (v.trim() ? [v.trim()] : []); return { files: (m?.files ?? []).map((f) => ({ w: f.w, h: f.h, ...(f.ms ? { ms: f.ms } : {}) })), words: { text: one(this.text), headline: one(this.head || this.text), description: one(this.text), long_headline: one(this.text), name: one(this.name), subject: one(this.head) }, products: [] }; }
  /** For one platform: the formats that are ready, and what would open more of them. */
  fit(k: string): { ready: string[]; more: string[] } {
    const b = this.brief(), ready: string[] = [], good = new Set<string>(), more = new Map<string, Set<string>>();
    for (const x of adFormatRows()) {
      if (x.platform !== k || adFormatStatus(x.id, this.h.plan, [k], [k]) !== "open") continue;
      const miss = adFormatMisses(x.id, b); if (!miss.length) { ready.push(x.id); good.add(x.family); continue; }
      const has = (f: (m: [string, string, number]) => boolean): boolean => miss.some(f);
      const need = has(([p]) => p === "products") ? "adp_products" : has(([, c]) => c === "video" || c === "short") ? "adp_video" : has(([p, c]) => p === "files" && c === "few") ? "adp_cards" : has(([p, c]) => p.startsWith("file") && (c === "none" || c === "small")) ? "adp_photo" : has(([p]) => p === "headline") ? "adp_o_head" : "adp_words";
      if (!more.has(x.family)) more.set(x.family, new Set()); more.get(x.family)!.add(need);
    }
    return { ready, more: ["adp_words", "adp_o_head", "adp_photo", "adp_video", "adp_cards", "adp_products"].filter((n) => [...more].some(([f, v]) => !good.has(f) && v.has(n))) };
  }
  private join(k: string): void { if (k && !this.accounts.includes(k) && adMayJoin(this.h.plan, this.accounts)) { this.accounts.push(k); this.chosen.push(k); this.h.log("adplatform.connected", { platform: k }); } }

  // ---- drawing
  private name_(k: string): string { return adPlatforms().find((x) => x.id === k)?.name ?? k; }
  private btn(L: AdoLook, act: string, word: string, main = false): string { return `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${L.esc(act)}">${L.esc(L.t(word))}</button>`; }
  html(L: AdoLook): string {
    const c = this.camps.find((x) => x.id === this.open);
    return `${this.wrong.length ? summaryHtml(L.t, this.wrong) : this.msg ? noticeHtml(L.t, this.msg) : ""}${this.form ? this.formHtml(L) : c ? this.one(L, c) : this.list(L)}`;
  }
  private accountsHtml(L: AdoLook): string {
    const { t, esc } = L, max = adPlanLimit(this.h.plan, "platforms"), more = adPlatforms().filter((x) => x.id !== "lynkomni" && !this.accounts.includes(x.id) && adFormatRows().some((f) => f.platform === x.id && f.buy === "self"));
    return `<h2>${esc(t("adp_o_accounts"))}</h2>${max > 0 ? `<p class="sv-note">${esc(t("adp_o_count", { n: this.accounts.length, m: max }))}</p>` : ""}<ul class="sv-rows">${this.accounts.map((k) => `<li><span class="sv-main"><span class="sv-nm" data-names="off">${esc(this.name_(k))}</span></span><button type="button" class="${L.btn.secondary}" data-act="adp:o_leave:${k}" aria-label="${esc(`${t("adp_o_leave")}: ${this.name_(k)}`)}">${esc(t("adp_o_leave"))}</button></li>`).join("")}</ul>
      ${adMayJoin(this.h.plan, this.accounts) ? `<label class="sv-field" for="adpJoin"><span>${esc(t("adp_o_add"))}</span><select id="adpJoin" data-in="adp:o_join"><option value="">${esc(t("adp_o_add"))}</option>${more.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select></label>` : ""}`;
  }
  private list(L: AdoLook): string {
    const { t, esc } = L;
    return `${this.h.practice ? `<p class="sv-note sv-sample">${esc(t("adp_o_practice"))}</p>` : ""}<p class="sv-note">${esc(t("adp_o_intro"))}</p><p class="sv-btns">${this.btn(L, "o_new", "adp_new", true)}</p>
      ${this.camps.length ? `<ul class="sv-rows">${this.camps.map((c) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(c.name)}</span><span class="sv-sub">${esc(L.money(this.spent(c)))} / ${esc(L.money(c.reach.total))} · <span data-names="off">${esc(Object.keys(c.by).map((k) => this.name_(k).split(",")[0]!).join(", "))}</span></span></span><button type="button" class="${L.btn.secondary}" data-act="adp:o_open:${c.id}" aria-label="${esc(`${t("adp_open")}: ${c.name}`)}">${esc(t("adp_open"))}</button></li>`).join("")}</ul>` : `<p class="sv-note">${esc(t("adp_none"))}</p>`}${this.accountsHtml(L)}`;
  }
  private spent(c: AdoCamp): number { return Object.values(c.reach.p).reduce((s, x) => s + x.spent, 0); }
  private one(L: AdoLook, c: AdoCamp): string {
    const { t, esc } = L, rows = Object.entries(c.reach.p), num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), late = c.reach.stopping ? rows.filter(([, x]) => x.state !== "stopped" && x.state !== "failed").map(([k]) => this.name_(k)) : [], over = c.reach.stopping && !late.length, tr = c.truth;
    return `<p class="sv-btns">${this.btn(L, "o_back", "adp_back")}</p><h2 dir="auto" data-names="off">${esc(c.name)}</h2><p class="ad-text" dir="auto" data-names="off">${esc(c.text)}</p><p><strong>${esc(t("adp_spent"))}: ${esc(L.money(this.spent(c)))} / ${esc(L.money(c.reach.total))}</strong></p><p class="sv-note">${esc(t("adp_o_most", { n: L.money(c.reach.total) }))}</p>
      ${late.length ? noticeHtml(t, { level: "warning", text: t("adp_o_wait", { name: late.join(", ") }) }) : ""}
      <ul class="sv-rows">${rows.map(([k, x]) => `<li><span class="sv-main"><span class="sv-nm" data-names="off">${esc(this.name_(k))}</span><span class="sv-sub">${esc(t(ADO_STATE[x.state]!))} · ${esc(L.money(x.spent))}${x.state === "stopped" ? "" : ` / ${esc(L.money(Math.max(x.has, x.asked ?? 0)))}`}</span><span class="sv-sub">${esc([...new Set((c.by[k] ?? []).map((f) => t(ADO_FAM[adFormatRow(f).family]!)))].join(", "))}</span></span><span class="ad-num"><strong>${num(c.results[k] ?? 0)}</strong> ${esc(t("adp_o_results"))}</span></li>`).join("")}</ul>
      ${tr ? `<p><strong>${esc(t("adp_o_truth", { n: num(tr.orders), m: num(tr.claimed) }))}</strong></p>` : ""}${over ? "" : `<p class="sv-btns">${c.reach.stopping ? "" : `<button type="button" class="${L.btn.secondary}" data-act="adp:o_stop">${esc(t("adp_o_stop"))}</button>`}</p>`}`;
  }
  private formHtml(L: AdoLook): string {
    const { t, esc } = L, input = (id: string, word: string, k: string, v: string, hint: string, money = false): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}${money ? " ($)" : ""}</span><input class="text" id="${id}" data-in="adp:o_${k}"${money ? ' inputmode="decimal"' : ""} placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"></label>`;
    return `<p class="sv-btns">${this.btn(L, "o_back", "adp_back")}</p><h2>${esc(t("adp_new"))}</h2>${input("adoName", "adp_name", "name", this.name, t("adp_x_bread"))}
      <label class="sv-field" for="adoText"><span>${esc(t("adp_words"))} (${esc(L.language)})</span><textarea id="adoText" rows="2" data-in="adp:o_text" data-draft="adp:o_text" placeholder="${esc(t("adp_x_bread"))}">${esc(this.text)}</textarea></label>${input("adoHead", "adp_o_head", "head", this.head, t("adp_x_bread"))}
      ${this.studio.html(L)}${this.studio.media()?.files.length || this.text.trim() ? `<h3>${esc(t("adp_looks"))}</h3><aside class="ad-slot"><span class="ad-label">${esc(t("adp_sponsored"))}</span>${adMediaHtml(L, this.studio.media(), "square")}<p class="ad-text" dir="auto" data-names="off">${esc(this.text)}</p></aside>` : ""}
      <h3>${esc(t("adp_where"))}</h3><ul class="sv-rows ad-where">${this.accounts.map((k) => { const f = this.fit(k), on = this.chosen.includes(k), fam = [...new Set(f.ready.map((x) => t(ADO_FAM[adFormatRow(x).family]!)))], id = `ado_${k}`;
        return `<li><label class="ad-tick" for="${id}"><input type="checkbox" id="${id}" data-act="adp:o_pick:${k}"${on ? " checked" : ""}><span class="sv-main"><span class="sv-nm" data-names="off">${esc(this.name_(k))}</span>${fam.length ? `<span class="sv-sub">${esc(t("adp_o_ready"))}: ${esc(fam.join(", "))}</span>` : ""}${f.more.length ? `<span class="sv-sub">${esc(t("adp_o_needs", { name: f.more.map((n) => t(n)).join(", ") }))}</span>` : ""}</span></label></li>`; }).join("")}</ul>${this.accounts.length ? "" : this.accountsHtml(L)}
      ${input("adoTotal", "adp_all", "total", this.total, "50.00", true)}<p class="sv-note">${esc(t("adp_o_move"))}</p><p class="sv-btns">${this.btn(L, "o_send", "adp_send", true)}${this.btn(L, "o_keep", "adp_keep")}</p>`;
  }

  // ---- pressing and typing
  input(w: string, v: string): "redraw" | "typed" {
    if (w === "o_join") { this.join(v); return "redraw"; }
    if (w === "o_name") this.name = v; else if (w === "o_text") this.text = v; else if (w === "o_head") this.head = v; else if (w === "o_total") this.total = v;
    return "typed";
  }
  act(w: string, v: string, t: AdoLook["t"], money: (n: number) => string): boolean {
    const c = this.camps.find((x) => x.id === this.open); this.msg = null; this.wrong = [];
    if (w.startsWith("stu")) return this.studio.act(w, v);
    if (w === "o_new") { this.form = true; this.chosen = [...this.accounts]; return true; }
    if (w === "o_back") { if (this.form) this.form = false; else this.open = ""; return true; }
    if (w === "o_open") { this.open = v; return true; }
    if (w === "o_pick") { this.chosen = this.chosen.includes(v) ? this.chosen.filter((x) => x !== v) : [...this.chosen, v]; return true; }
    if (w === "o_keep") { this.form = false; this.msg = { level: "success", text: t("adp_o_kept") }; return true; }
    if (!this.h.online()) { this.msg = { level: "error", text: t("offline"), how: t("adp_o_kept") }; return true; }
    if (w === "o_leave") { if (this.camps.some((x) => x.reach.p[v] && !["stopped", "failed"].includes(x.reach.p[v]!.state))) { this.msg = { level: "error", text: t("adp_o_running", { name: this.name_(v) }), how: t("adp_o_stop") }; return true; } this.accounts = this.accounts.filter((x) => x !== v); this.chosen = this.chosen.filter((x) => x !== v); this.h.log("adplatform.left", { platform: v }); return true; }
    if (w === "o_send") {
      const total = this.cents(this.total), by: Record<string, string[]> = {}; for (const k of this.chosen) { const r = this.fit(k).ready; if (r.length) by[k] = r; }
      if (!this.name.trim()) this.wrong.push({ field: "adoName", text: t("adp_e_name") }); if (!this.text.trim()) this.wrong.push({ field: "adoText", text: t("adp_e_words") });
      for (const [f, code] of this.studio.kind === "words" ? [] : this.studio.problems()) this.wrong.push({ field: this.studio.box(f, code), text: this.studio.why(t, f, code) });
      if (!Object.keys(by).length) this.wrong.push({ field: this.accounts[0] ? `ado_${this.accounts[0]}` : "adpJoin", text: t("adp_e_platform") }); if (total < 100) this.wrong.push({ field: "adoTotal", text: t("adp_e_day", { n: money(100) }) });
      if (this.wrong.length) return true;
      const id = `out${++this.n}`, x: AdoCamp = { id, name: this.name.trim(), text: this.text.trim(), by, reach: new AdReach(total, adSplit(total, Object.fromEntries(Object.keys(by).map((k) => [k, 1])))), results: {}, truth: null };
      this.camps.unshift(x); this.form = false; this.open = id; this.name = this.text = this.head = ""; this.studio = new AdStudio("places"); this.msg = { level: "success", text: t("adp_o_sent") }; this.h.log("adreach.started", { campaign: id, platforms: Object.keys(by), total }); this.turn(x); return true;
    }
    if (w === "o_stop" && c) { c.reach.stop(); this.h.log("adreach.stopping", { campaign: c.id }); this.turn(c); return true; }
    return false;
  }
  /** Ask, and take in the practice platforms' answers a moment later: nothing shows as running or stopped before its answer. */
  private turn(c: AdoCamp): void { c.reach.ask(); const w = c.reach.waiting(); if (w.length && this.h.practice) this.h.later(() => { for (const k of w) c.reach.answer(k, true); if (c.reach.ask().length) this.turn(c); }); }

  /** A sample campaign that has run for a while. */
  static sample(h: AdoHost, cents: (v: string) => number, words: string): AdOut {
    const o = new AdOut(h, cents); o.accounts = ["meta", "google", "tiktok"];
    const by = { meta: ["meta_feed", "meta_cards"], google: ["google_search", "google_demand"], tiktok: ["tiktok_feed"] }, r = new AdReach(30_000, { meta: 13_000, google: 10_000, tiktok: 7_000 }); r.ask(); for (const k of Object.keys(by)) r.answer(k, true);
    r.spent("meta", 8_450); r.spent("google", 5_120); r.spent("tiktok", 4_980);
    const orders = Array.from({ length: 58 }, (_, i) => ({ id: `o${i}`, by: i < 21 ? "meta" : i < 37 ? "google" : i < 42 ? "tiktok" : "", state: i % 29 === 3 ? "returned" : "confirmed" })), claims = { meta: 47, google: 33, tiktok: 24 };
    o.camps = [{ id: "out0", name: words, text: words, reach: r, by, results: claims, truth: adTruth(orders, claims) }]; return o;
  }
}
