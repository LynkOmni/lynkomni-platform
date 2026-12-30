/** "After they tap" (LynkAds, EVERY OPTION piece 1): the page an ad opens with the business's own marks, the word on the button, the number people call,
 *  the form they fill in, the first words of a conversation, and who the ad is for and who pays. Rules: ts/src/adlead.ts; cloud: services/ad_lead.py.
 *  Words adp_ld_ of web/advert. A phone number is typed only in the shared phone field, which the page hands over. */
import { ADLEAD_R, adLeadMisses, adLeadNeeds, adLeadWrong } from "./adlead.js";
import type { AdLeadAsk } from "./adlead.js";

export interface AdLeadLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string } }
/** The shared phone field of the page that shows this (ts/src/fields.ts). */
export interface AdLeadPhone { html: (id: string, label: string, country: string, digits: string, submitted: boolean) => string; value: (country: string, digits: string) => { international: string; valid: boolean } }
export interface AdLeadHost { opens: () => readonly string[]; platforms: () => readonly string[]; lands: () => readonly string[]; goal: () => string; name: (platform: string) => string; /** the shop's own page */ page: () => string; brand: () => string; home: () => string; phone: () => AdLeadPhone | null }
export interface AdLeadSet { page: string; tags: string; button: string; country: string; digits: string; greet: string; asks: string[]; own: string; privacy: string; end: string; hello: string; ready: string; closed: string[]; live: boolean; good: string | null; pays: string | null; /** what counts as a result on the own website; "" is an order */ counts?: string; mine?: boolean }
export const adLeadNone = (): AdLeadSet => ({ page: "", tags: "", button: "", country: "", digits: "", greet: "", asks: ["name", "phone"], own: "", privacy: "", end: "", hello: "", ready: "", closed: [], live: false, good: null, pays: null });
const ALV_BUTTON: Readonly<Record<string, string>> = { apply: "adp_ld_b_apply", book: "adp_ld_b_book", call: "adp_ld_b_call", contact: "adp_ld_b_contact", directions: "adp_ld_b_directions", download: "adp_ld_b_download", learn: "adp_ld_b_learn", menu: "adp_ld_b_menu", message: "adp_ld_b_message", offer: "adp_ld_b_offer", order: "adp_ld_b_order", shop: "adp_ld_b_shop", sign_up: "adp_ld_b_sign_up", tickets: "adp_ld_b_tickets", watch: "adp_ld_b_watch" };
/** What may count as a result on the business's own website. */
export const ALV_COUNT: Readonly<Record<string, string>> = { order: "adp_ct_order", sign_up: "adp_ct_sign_up", basket: "adp_ct_basket", form: "adp_ct_form", call: "adp_ct_call" };
const ALV_ASK: Readonly<Record<string, string>> = { name: "adp_name", phone: "adp_ld_a_phone", email: "adp_ld_a_email", town: "adp_ld_a_town", company: "adp_ld_a_company", job: "adp_ld_a_job" };
const ALV_CLOSED: Readonly<Record<string, string>> = { comments: "adp_ld_no_comments", save: "adp_ld_no_save", share: "adp_ld_no_share" };
const alvLines = (s: string): string[] => s.split(/\r\n|\r|\n/).map((x) => x.trim()).filter(Boolean);
/** "Which bread? White, Brown": the question ends with its mark, the answers follow with a comma between them. */
export function adLeadQuestion(line: string): [string, string[]] {
  const m = /^(.*?[?？؟፧;՞])\s*(.*)$/u.exec(line.trim()); return m && m[2] ? [m[1]!.trim(), m[2].split(/[,，،、፣]/u).map((x) => x.trim()).filter(Boolean)] : [line.trim(), []];
}
const alvTag = (line: string): [string, string] => { const i = line.indexOf("="); return i < 0 ? [line, ""] : [line.slice(0, i).trim(), line.slice(i + 1).trim()]; };

export class AdLeadPage {
  f: AdLeadSet = adLeadNone(); seen = false; private late = false;
  /** at: a mark of its own for the fields when a running ad shows them. */
  constructor(private h: AdLeadHost, private at = "") {}
  needs(): string[] { return adLeadNeeds(this.h.opens(), this.h.platforms(), this.h.lands()); }
  private chat(): boolean { return this.h.opens().includes("chat") && this.h.platforms().some((p) => ADLEAD_R.chat.on.includes(p)); }
  /** Only an ad that opens a page and asks people to do something there. */
  private counting(): boolean { const o = this.h.opens(); return ADLEAD_R.counts.goals.includes(this.h.goal()) && (o.length === 0 || o.some((x) => !["call", "form", "chat"].includes(x))); }
  private called(): string { const x = this.h.phone()?.value(this.f.country || this.h.home(), this.f.digits); return x?.valid ? x.international : ""; }
  /** All that was chosen and has a place in this ad. */
  ask(): AdLeadAsk {
    const f = this.f, need = this.needs(), ps = this.h.platforms(), ready = alvLines(f.ready), closed = ps.some((p) => ADLEAD_R.closed.on.includes(p)) ? f.closed : [];
    return { ...(f.page.trim() ? { page: f.page.trim() } : {}), ...(f.tags.trim() ? { tags: alvLines(f.tags).map(alvTag) } : {}), ...(f.button ? { button: f.button } : {}), ...(f.counts && this.counting() ? { counts: f.counts } : {}),
      ...(need.includes("call") ? { call: this.called() } : {}),
      ...(need.includes("form") ? { form: { ...(f.greet.trim() ? { greet: f.greet.trim() } : {}), asks: ADLEAD_R.form.asks.filter((k) => f.asks.includes(k)), own: alvLines(f.own).map(adLeadQuestion), privacy: f.privacy.trim(), ...(f.end.trim() ? { end: f.end.trim() } : {}) } } : {}),
      ...(this.chat() && (f.hello.trim() || ready.length) ? { chat: { ...(f.hello.trim() ? { hello: f.hello.trim() } : {}), ...(ready.length ? { ready } : {}) } } : {}),
      ...(closed.length ? { closed } : {}), ...(f.mine && ps.some((p) => ADLEAD_R.mine.on.includes(p)) ? { mine: true } : {}), ...(f.live && ps.some((p) => ADLEAD_R.place.on.includes(p)) ? { live: true } : {}), ...(need.includes("by") ? { by: { good: (f.good ?? this.h.brand()).trim(), pays: (f.pays ?? this.h.brand()).trim() } } : {}) };
  }
  /** A running ad's own choices come back into the fields. */
  take(v: AdLeadAsk | null | undefined): void {
    const f = v?.form, x = adLeadNone(); this.f = { ...x, page: v?.page ?? "", tags: (v?.tags ?? []).map(([a, b]) => `${a}=${b}`).join("\n"), button: v?.button ?? "", counts: v?.counts ?? "", greet: f?.greet ?? "", asks: f ? [...(f.asks ?? [])] : x.asks, own: (f?.own ?? []).map(([q, a]) => (a.length ? `${q} ${a.join(", ")}` : q)).join("\n"), privacy: f?.privacy ?? "", end: f?.end ?? "", hello: v?.chat?.hello ?? "", ready: (v?.chat?.ready ?? []).join("\n"), closed: [...(v?.closed ?? [])], live: Boolean(v?.live), mine: Boolean(v?.mine), good: v?.by?.good ?? null, pays: v?.by?.pays ?? null };
  }
  wrong(L: AdLeadLook): { field: string; text: string }[] {
    this.late = true; const { t } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), F = ADLEAD_R.form, long = (n: number): string => t("adp_e_long", { n: num(n) }), id = (x: string): string => `adLd${x}${this.at}`;
    const of: Readonly<Record<string, () => [string, string]>> = { page: () => [id("Page"), t("adp_ld_e_page")], tags: () => [id("Tags"), t("adp_ld_e_tags", { n: num(ADLEAD_R.tags.most) })], button: () => [id("Button"), t("adp_se_one")], counts: () => [id("Counts"), t("adp_se_one")], call: () => [id("Call"), t("adp_ld_e_call")], greet: () => [id("Greet"), long(F.greet)], asks: () => [id("Ask_name"), t("adp_ld_e_asks")], own: () => [id("Own"), t("adp_ld_e_own", { n: num(F.own), a: num(F.answers[0]), b: num(F.answers[1]) })],
      privacy: () => [id("Privacy"), t("adp_ld_e_privacy")], end: () => [id("End"), long(F.end)], hello: () => [id("Hello"), long(ADLEAD_R.chat.hello)], ready: () => [id("Ready"), t("adp_ld_e_ready", { n: num(ADLEAD_R.chat.ready) })], closed: () => [id("No_comments"), t("adp_se_one")], by: () => [id("Good"), t("adp_ld_e_by")] };
    const all = adLeadWrong(this.ask(), this.needs()).map(([k, why]): [string, string] => { const [a, b] = of[k]!(); return [k === "by" && why === "pays" ? id("Pays") : a, why === "private" ? t("adp_ld_e_private") : b]; });
    if (this.ask().mine && [...this.h.brand().trim()].length > ADLEAD_R.mine.name) return [{ field: id("Mine"), text: long(ADLEAD_R.mine.name) }, ...all.map(([field, text]) => ({ field, text }))];
    return [...new Map(all.map((x) => [x.join("|"), { field: x[0], text: x[1] }])).values()];
  }
  phone(country: string, digits: string): void { this.f.country = country; this.f.digits = digits; }
  input(w: string, v: string): "typed" | "redraw" {
    const k = w.replace(/^o_l[de]_/, ""), f = this.f; if (k === "button" || k === "counts") { f[k] = v; return "redraw"; }
    if (k === "page" || k === "tags" || k === "greet" || k === "own" || k === "privacy" || k === "end" || k === "hello" || k === "ready" || k === "good" || k === "pays") f[k] = v; this.follow(); return "typed";
  }
  act(w: string, v: string): boolean {
    const k = w.replace(/^o_l[de]_/, ""), flip = (l: string[]): string[] => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
    if (k === "ask") this.f.asks = flip(this.f.asks); else if (k === "no") this.f.closed = flip(this.f.closed); else if (k === "live") this.f.live = !this.f.live; else if (k === "mine") this.f.mine = !this.f.mine; else if (k === "see") this.seen = !this.seen; else return false; return true;
  }
  private look: AdLeadLook | null = null;
  /** The form as people see it follows the typing; no box is drawn again. */
  private follow(): void { const x = typeof document === "undefined" || !this.look ? null : document.getElementById(`adLdSee${this.at}`); if (x && this.look) x.innerHTML = this.seeHtml(this.look); }
  buttonWord(t: AdLeadLook["t"]): string { return this.f.button ? t(ALV_BUTTON[this.f.button]!) : ""; }
  private seeHtml(L: AdLeadLook): string {
    const { t, esc } = L, f = this.f, line = (s: string): string => `<li><bdi data-names="off">${esc(s)}</bdi></li>`, own = alvLines(f.own).map(adLeadQuestion);
    return `<div class="ad-form">${f.greet.trim() ? `<strong dir="auto" data-names="off">${esc(f.greet.trim())}</strong>` : ""}<ul>${ADLEAD_R.form.asks.filter((k) => f.asks.includes(k)).map((k) => line(t(ALV_ASK[k]!))).join("")}${own.map(([q, a]) => line(a.length ? `${q} ${a.map((x) => `○ ${x}`).join("  ")}` : q)).join("")}</ul>${f.end.trim() ? `<p dir="auto" data-names="off">${esc(f.end.trim())}</p>` : ""}</div>`;
  }
  html(L: AdLeadLook): string {
    this.look = L; const { t, esc } = L, f = this.f, need = this.needs(), ps = [...new Set(this.h.platforms())], p = this.at ? "o_le_" : "o_ld_", at = this.at, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), list = (l: readonly string[]): string => new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(l.map(this.h.name));
    const box = (id: string, k: string, label: string, v: string, hint: string, url = false, most = 0): string => `<label class="sv-field" for="adLd${id}${at}"><span>${esc(label)}</span><input class="text" id="adLd${id}${at}" type="${url ? "url" : "text"}" data-in="adp:${p}${k}" placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"${url ? ' inputmode="url" dir="ltr"' : ""}${most ? ` maxlength="${most}"` : ""}></label>`;
    const area = (id: string, k: string, label: string, v: string, hint: string, ltr = false): string => `<label class="sv-field" for="adLd${id}${at}"><span>${esc(label)}</span><textarea id="adLd${id}${at}" rows="2" data-in="adp:${p}${k}" data-draft="adp:${p}${k}" placeholder="${esc(hint)}"${ltr ? ' dir="ltr"' : ""}>${esc(v)}</textarea></label>`;
    const tick = (id: string, act: string, on: boolean, word: string): string => `<label class="ad-tick" for="adLd${id}${at}"><input type="checkbox" id="adLd${id}${at}" data-act="adp:${p}${act}"${on ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${esc(word)}</span></span></label>`, note = (s: string): string => `<p class="sv-note">${esc(s)}</p>`;
    const opens = this.h.opens(), page = opens.length === 0 || opens.some((x) => !["call", "form", "chat"].includes(x)), first = ADLEAD_R.buttons.first[this.h.goal()], words = ADLEAD_R.buttons.words.map((k): [string, string] => [k, t(ALV_BUTTON[k]!)]).sort((a, b) => (a[0] === first ? -1 : b[0] === first ? 1 : a[1].localeCompare(b[1], L.locale))), no = adLeadMisses(this.ask(), ps);
    return `<h3>${esc(t("adp_ld_title"))}</h3>${page ? `${box("Page", "page", t("adp_ex_page"), f.page, this.h.page() || "https://bakery.example/bread", true)}${note(t("adp_ld_page_h"))}${area("Tags", "tags", t("adp_ld_tags"), f.tags, "utm_source=market", true)}${note(t("adp_ld_tags_h"))}<label class="sv-field" for="adLdButton${at}"><span>${esc(t("adp_ld_button"))}</span><select id="adLdButton${at}" data-in="adp:${p}button" data-order="fixed" data-why="most_used"><option value="">${esc(t("adp_ld_button_own"))}</option>${words.map(([k, w]) => `<option value="${k}"${k === f.button ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>${no["button"] ? note(t("adp_ld_keeps", { name: list(no["button"]) })) : ""}` : ""}
      ${this.counting() ? `<label class="sv-field" for="adLdCounts${at}"><span>${esc(t("adp_ct_title"))}</span><select id="adLdCounts${at}" data-in="adp:${p}counts" data-order="fixed" data-why="most_used">${ADLEAD_R.counts.what.map((k) => `<option value="${k}"${k === (f.counts || "order") ? " selected" : ""}>${esc(t(ALV_COUNT[k]!))}</option>`).join("")}</select></label>${note(t("adp_ct_h"))}${ps.some((x) => ADLEAD_R.counts.on.includes(x)) ? note(t("adp_ct_aims", { name: list(ps.filter((x) => ADLEAD_R.counts.on.includes(x))) })) : ""}` : ""}
      ${need.includes("call") ? (this.h.phone() ? this.h.phone()!.html(`adLdCall${at}`, t("adp_ld_call"), f.country || this.h.home(), f.digits, this.late) : note(t("adp_ld_e_call"))) : ""}
      ${need.includes("form") ? `<div class="ad-who" role="group" aria-label="${esc(t("adp_ld_form"))}"><div class="ad-who-top"><strong>${esc(t("adp_ld_form"))}</strong></div>${note(t("adp_ld_form_h"))}${box("Greet", "greet", t("adp_ld_greet"), f.greet, t("adp_ld_greet_x"))}<fieldset class="ad-pickgoods"><legend>${esc(t("adp_ld_asks"))}</legend>${ADLEAD_R.form.asks.map((k) => tick(`Ask_${k}`, `ask:${k}`, f.asks.includes(k), t(ALV_ASK[k]!))).join("")}</fieldset>${area("Own", "own", t("adp_ld_own", { n: num(ADLEAD_R.form.own) }), f.own, t("adp_ld_own_x"))}${note(t("adp_ld_own_h"))}${box("Privacy", "privacy", t("adp_ld_privacy"), f.privacy, "https://bakery.example/privacy", true)}${box("End", "end", t("adp_ld_end"), f.end, t("adp_ld_end_x"))}<p class="sv-btns"><button type="button" class="${L.btn.secondary}" aria-expanded="${this.seen}" data-act="adp:${p}see">${esc(t("adp_ld_see"))}</button></p>${this.seen ? `<div id="adLdSee${at}">${this.seeHtml(L)}</div>` : ""}</div>` : ""}
      ${this.chat() ? `${area("Hello", "hello", t("adp_ld_chat"), f.hello, t("adp_ld_hello_x"))}${area("Ready", "ready", t("adp_ld_ready", { n: num(ADLEAD_R.chat.ready) }), f.ready, t("adp_ex_ask_x"))}` : ""}
      ${ps.some((x) => ADLEAD_R.closed.on.includes(x)) ? `${note(list(ps.filter((x) => ADLEAD_R.closed.on.includes(x))))}${ADLEAD_R.closed.what.map((k) => tick(`No_${k}`, `no:${k}`, f.closed.includes(k), t(ALV_CLOSED[k]!))).join("")}` : ""}${ps.some((x) => ADLEAD_R.place.on.includes(x)) ? `${tick("Live", "live", f.live, t("adp_ld_live"))}${note(list(ps.filter((x) => ADLEAD_R.place.on.includes(x))))}` : ""}
      ${ps.some((x) => ADLEAD_R.mine.on.includes(x)) ? `${tick("Mine", "mine", Boolean(f.mine), t("adp_ld_mine"))}${note(list(ps.filter((x) => ADLEAD_R.mine.on.includes(x))))}` : ""}
      ${need.includes("by") ? `${note(t("adp_ld_by_h"))}<div class="ad-two">${box("Good", "good", t("adp_ld_by"), f.good ?? this.h.brand(), t("adp_x_bread"), false, ADLEAD_R.by.name)}${box("Pays", "pays", t("adp_ld_pays"), f.pays ?? this.h.brand(), t("adp_x_bread"), false, ADLEAD_R.by.name)}</div>` : ""}`;
  }
  /** What a running ad was sent with, in rows. */
  static facts(L: AdLeadLook, v: AdLeadAsk | null | undefined): [string, string][] {
    if (!v) return []; const { t } = L, list = (l: readonly string[]): string => l.join(", ");
    return [["adp_ex_page", v.page ?? ""], ["adp_ld_tags", list((v.tags ?? []).map(([a, b]) => `${a}=${b}`))], ["adp_ld_button", v.button ? t(ALV_BUTTON[v.button]!) : ""], ["adp_ct_title", v.counts ? t(ALV_COUNT[v.counts]!) : ""], ["adp_ld_call", v.call ?? ""], ["adp_ld_form", v.form ? list([...(v.form.asks ?? []).map((k) => t(ALV_ASK[k]!)), ...(v.form.own ?? []).map(([q]) => q)]) : ""], ["adp_ld_chat", v.chat?.hello ?? ""], ["adp_ld_closed_s", list((v.closed ?? []).map((k) => t(ALV_CLOSED[k]!)))], ["adp_ld_by", v.by?.good ?? ""], ["adp_ld_pays", v.by?.pays ?? ""]].filter(([, x]) => x) as [string, string][];
  }
}
