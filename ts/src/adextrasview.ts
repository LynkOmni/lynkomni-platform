/** "Add to this ad" (ADS piece 8; improvements 177 and 178): tags on products, a reminder, more links and the tag of an offer, each only for the platforms whose
 *  chosen kinds of ad carry it. Rules: ts/src/adextras.ts; cloud: services/ad_extras.py. Words adp_ex_ of web/advert. */
import type { AdGood } from "./admediaview.js";
import { AD_EVENT_NAME, adExtra, adExtraWrong, adExtrasOffered, adExtrasStand } from "./adextras.js";
import type { AdEvent, AdExtraAt, AdExtraValue, AdOffer } from "./adextras.js";

export interface AdExtrasLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string }; day: (day: number) => string }
export interface AdExtrasHost { formats: () => string[]; goal: () => string; name: (platform: string) => string; goods: () => readonly AdGood[]; offers: () => Readonly<Record<string, AdOffer>>; first: () => number; last: () => number }
interface AxvForm { on: string[]; goods: Record<string, string[]>; event: { name: string; day: string; time: string; remind: string }; links: [string, string][]; offer: string }
export const adExtrasNone = (): AxvForm => ({ on: [], goods: {}, event: { name: "", day: "", time: "09:00", remind: "15min" }, links: [["", ""], ["", ""]], offer: "" });
export type AdExtrasForm = AxvForm;
const AXV_WORD: Readonly<Record<string, readonly [string, string]>> = { ig_tags: ["adp_ex_tags", "adp_ex_tags_h"], ig_reminder: ["adp_ex_rem", "adp_ex_rem_h"], yt_products: ["adp_ex_prod", "adp_ex_prod_h"], yt_links: ["adp_ex_links", "adp_ex_links_h"], yt_offer: ["adp_ex_offer", "adp_ex_offer_h"] };
const AXV_BAD: Readonly<Record<string, string>> = { few: "adp_ex_e_count", many: "adp_ex_e_count", gone: "adp_ex_e_gone", name: "adp_ex_e_name", when: "adp_ex_e_when", after: "adp_ex_e_after", remind: "adp_ex_e_when", words: "adp_ex_e_words", site: "adp_ex_e_site", with: "adp_ex_e_with", offer: "adp_ex_none" };

export class AdExtrasPage {
  f: AxvForm = adExtrasNone();
  constructor(private h: AdExtrasHost) {}
  private offered(): string[] { return adExtrasOffered(this.h.formats(), this.h.goal()); }
  private minutes(): number | null { const e = this.f.event, d = /^\d{4}-\d{2}-\d{2}$/.test(e.day) && /^\d{2}:\d{2}$/.test(e.time) ? Date.parse(`${e.day}T${e.time}:00`) : NaN; return Number.isNaN(d) ? null : d / 60_000; }
  private stock(): Record<string, boolean> { return Object.fromEntries(this.h.goods().map((g) => [g.id, g.left === null || g.left > 0])); }
  private value(id: string): AdExtraValue { const k = adExtra(id).kind; return k === "products" ? this.f.goods[id] ?? [] : k === "event" ? { name: this.f.event.name, at: this.minutes(), remind: this.f.event.remind } satisfies AdEvent : k === "links" ? this.f.links.filter(([a, b]) => a.trim() || b.trim()).map(([a, b]) => [a.trim(), b.trim()] as const) : this.f.offer; }
  /** What goes with the ad: only what is switched on and has a place in it. */
  ask(): Record<string, AdExtraValue> { const all = this.offered(); return Object.fromEntries(this.f.on.filter((id) => all.includes(id)).map((id) => [id, this.value(id)])); }
  private at(): AdExtraAt { return { goods: this.stock(), offers: this.h.offers(), first: this.h.first(), last: this.h.last(), now: Math.floor(Date.now() / 60_000), link: this.f.links.find(([, b]) => b.trim())?.[1] ?? "" }; }
  wrong(L: AdExtrasLook): { field: string; text: string }[] {
    const all = this.ask(), at = this.at(), num = (n: number): string => new Intl.NumberFormat(L.locale).format(n);
    return Object.entries(all).flatMap(([id, v]) => [...new Set(adExtraWrong(id, v, at, Object.keys(all)).map((w) => AXV_BAD[w]!))].map((k) => { const x = adExtra(id); return { field: `adEx_${id}`, text: `${L.t(AXV_WORD[id]![0])}: ${L.t(k, k === "adp_ex_e_count" ? { a: num(x.least!), b: num(x.most!) } : { n: num(k === "adp_ex_e_words" ? x.letters! : AD_EVENT_NAME) })}` }; }));
  }
  act(w: string, v: string): boolean {
    if (w === "o_ex_on") { this.f.on = this.f.on.includes(v) ? this.f.on.filter((x) => x !== v) : [...this.f.on, v]; const x = adExtra(v); if (this.f.on.includes(v) && x.kind === "products" && !this.f.goods[v]?.length) { const s = this.stock(); this.f.goods[v] = this.h.goods().filter((g) => s[g.id]).slice(0, x.least === 1 ? 1 : x.least!).map((g) => g.id); } if (v === "yt_offer" && !this.f.offer) this.f.offer = this.running()[0]?.[0] ?? ""; return true; }
    if (w === "o_ex_good") { const [id, g] = v.split("~") as [string, string], l = this.f.goods[id] ?? []; this.f.goods[id] = l.includes(g) ? l.filter((x) => x !== g) : [...l, g]; return true; }
    if (w === "o_ex_more") { if (this.f.links.length < adExtra("yt_links").most!) this.f.links.push(["", ""]); return true; }
    if (w === "o_ex_less") { this.f.links.splice(Number(v), 1); return true; }
    return false;
  }
  input(w: string, v: string): boolean {
    const e = this.f.event; if (w === "o_ex_name") e.name = v; else if (w === "o_ex_day") e.day = v; else if (w === "o_ex_time") e.time = v; else if (w === "o_ex_remind") e.remind = v; else if (w === "o_ex_offer") this.f.offer = v;
    else { const m = /^o_ex_(w|u)(\d)$/.exec(w); if (!m || !this.f.links[Number(m[2])]) return false; this.f.links[Number(m[2])]![m[1] === "w" ? 0 : 1] = v; } return true;
  }
  private running(): [string, AdOffer][] { return Object.entries(this.h.offers()).filter(([, o]) => o.last >= this.h.first() && o.first <= this.h.last()); }
  private fields(L: AdExtrasLook, id: string): string {
    const { t, esc } = L, x = adExtra(id), num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), box = (i: string, act: string, label: string, v: string, hint: string, type = "text"): string => `<label class="sv-field" for="${i}"><span>${esc(label)}</span><input class="text" id="${i}" type="${type}" data-in="adp:${act}" placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"></label>`;
    if (x.kind === "products") { const s = this.stock(), on = this.f.goods[id] ?? []; return `<fieldset class="ad-pickgoods"><legend>${esc(t("adp_ex_pick", { a: num(x.least!), b: num(x.most!) }))}</legend>${this.h.goods().map((g) => { const i = `adEx_${id}_${g.id}`, off = !s[g.id]; return `<label class="ad-tick" for="${esc(i)}"><input type="checkbox" id="${esc(i)}" data-act="adp:o_ex_good:${esc(`${id}~${g.id}`)}"${on.includes(g.id) ? " checked" : ""}${off && !on.includes(g.id) ? ` disabled data-why="${esc(t("adp_sold_out"))}"` : ""}><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(g.name)}</span><span class="sv-sub">${esc(g.price)}${off ? ` · ${esc(t("adp_sold_out"))}` : ""}</span></span></label>`; }).join("")}</fieldset>`; }
    if (x.kind === "event") { const e = this.f.event; return `${box("adExName", "o_ex_name", t("adp_ex_name"), e.name, t("adp_ex_name_x"))}<div class="ad-two">${box("adExDay", "o_ex_day", t("adp_ex_day"), e.day, "", "date")}${box("adExTime", "o_ex_time", t("adp_ex_time"), e.time, "", "time")}</div><label class="sv-field" for="adExRemind"><span>${esc(t("adp_ex_remind"))}</span><select id="adExRemind" data-in="adp:o_ex_remind">${x.remind!.map((r) => `<option value="${r}"${r === e.remind ? " selected" : ""}>${esc(r === "15min" ? t("adp_ex_before", { n: num(15) }) : t("adp_ex_later", { n: num(parseInt(r, 10)) }))}</option>`).join("")}</select></label>`; }
    if (x.kind === "links") return `${this.f.links.map(([a, b], n) => `<div class="ad-two">${box(`adExW${n}`, `o_ex_w${n}`, t("adp_ex_words"), a, t("adp_ex_words_x"))}${box(`adExU${n}`, `o_ex_u${n}`, t("adp_ex_page"), b, "https://bakery.example/bread", "url")}</div>${this.f.links.length > x.least! ? `<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_ex_less:${n}">${esc(t("adp_c_remove"))}</button></p>` : ""}`).join("")}${this.f.links.length < x.most! ? `<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_ex_more">${esc(t("adp_ex_more"))}</button></p>` : ""}`;
    const run = this.running(); return run.length ? `<label class="sv-field" for="adExOffer"><span>${esc(t("adp_ex_which"))}</span><select id="adExOffer" data-in="adp:o_ex_offer">${run.map(([k, o]) => `<option value="${esc(k)}"${k === this.f.offer ? " selected" : ""}>${esc(`${o.name} · ${L.day(o.last)}`)}</option>`).join("")}</select></label>` : `<p class="sv-note">${esc(t("adp_ex_none"))}</p>`;
  }
  html(L: AdExtrasLook): string {
    const all = this.offered(), { t, esc } = L; if (!all.length) return "";
    return `<h3>${esc(t("adp_ex_title"))}</h3>${all.map((id) => { const x = adExtra(id), on = this.f.on.includes(id); return `<div class="ad-extra"><label class="ad-tick" for="adEx_${id}"><input type="checkbox" id="adEx_${id}" data-act="adp:o_ex_on:${id}"${on ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${esc(t(AXV_WORD[id]![0]))}</span><span class="sv-sub">${esc(this.h.name(x.platform))} · ${esc(t(AXV_WORD[id]![1]))}</span></span></label>${on ? this.fields(L, id) : ""}</div>`; }).join("")}`;
  }
  /** For a running ad: what goes with it now, and what left because it is sold out or over. */
  runHtml(L: AdExtrasLook, all: Readonly<Record<string, AdExtraValue>> | undefined, day: number): string {
    if (!all || !Object.keys(all).length) return ""; const now = adExtrasStand(all, this.stock(), this.h.offers(), day);
    return `<h3>${L.esc(L.t("adp_ex_title"))}</h3><ul class="sv-rows">${Object.keys(all).map((id) => `<li><span class="sv-main"><span class="sv-nm">${L.esc(L.t(AXV_WORD[id]![0]))}</span><span class="sv-sub">${L.esc(this.h.name(adExtra(id).platform))}${Object.hasOwn(now, id) ? "" : ` · ${L.esc(L.t("adp_ex_gone"))}`}</span></span></li>`).join("")}</ul>`;
  }
}
