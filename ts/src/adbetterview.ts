/** What LynkAds does beyond any single platform, on the page (ADS piece 12; ts/src/adbetter.ts): a ready start for a kind of business, choices by words, the places the
 *  shop's own orders come from, what worked before, each platform's advice for a video, one plain sentence before sending; own ads after the same people, how often one
 *  person may have seen an ad, groups that have seen it enough, choices a platform takes away, and booked places with their last days. Words adp_bt_ and beside it. */
import { adBestAreas, adFeels, adStarts } from "./adbetter.js";
import type { AdStart } from "./adbetter.js";
import { AD_PEOPLE } from "./adchoices.js";
import { adSubject } from "./adwhoview.js";
import { adDigits, adFold } from "./adwhere.js";
import { noticeHtml } from "./errorbox.js";

export interface AdBtLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string }; day: (d: number) => string; money: (cents: number) => string }
/** What a sentence says, in LynkAds' own choices. left: what was not understood. */
export interface AdSaid { text: string; places: string[]; area: "" | "in" | "out"; gender: string; age: [number, number | null] | null; interests: string[]; left: string[] }
export interface AdSaidWords { and: string; not: string; area: string; women: string; men: string; subjects: Readonly<Record<string, string>> }
const abvAny = (s: string): string[] => s.split(/[,\u060c\u3001\uff0c]/).map((x) => adFold(x)).filter(Boolean);
/** "Women's shoes, Douala and Yaounde, 20 km, not where we deliver free" as choices; nothing is sent or guessed: the person sees every one of them. place: the line of
 *  the place box for a name it knows, or null. Only what the words themselves say; nothing is kept. */
export function adFromWords(said: string, w: AdSaidWords, place: (name: string) => string | null): AdSaid {
  const out: AdSaid = { text: "", places: [], area: "", gender: "", age: null, interests: [], left: [] }, no = abvAny(w.not), join = abvAny(w.and), area = abvAny(w.area), open = /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/, has = (s: string, all: readonly string[]): boolean => all.some((x) => (open.test(x) ? s.includes(x) : ` ${s} `.includes(` ${x}`)));
  const parts = said.split(/[,;\n\u060c\u061b\u3001\uff0c\uff1b]|\.(?=\s|$)/).map((x) => x.trim()).filter(Boolean); let near: number[] = [];
  for (const raw of parts) {
    let s = raw; const f = adFold(s), km = /(\d{1,4})\s*(km|mi)\b/i.exec(adDigits(s)); if (km) { const n = km[2]!.toLowerCase() === "mi" ? Math.floor((Number(km[1]) * 1609 + 500) / 1000) : Number(km[1]); for (const i of near) out.places[i] = `${out.places[i]!.replace(/, \d+ km$/, "")}, ${n} km`; s = adDigits(s).replace(km[0], "").trim(); if (!s || adFold(s).split(" ").length === 1 && !place(s)) continue; const p = place(s); if (p) { near = [out.places.push(`${p}, ${n} km`) - 1]; continue; } }
    const out_ = has(f, no), first = no.find((x) => f.startsWith(x)), rest = first ? s.slice(Math.max(0, s.toLowerCase().normalize("NFC").indexOf(first) + first.length)).trim() : s;
    if (out_ && has(f, area)) { out.area = "out"; continue; } if (!out_ && has(f, area)) { out.area = "in"; continue; }
    const age = /(?:^|\D)(\d{2})\s*(?:-|\u2013|\u2212|\D{1,12})\s*(\d{2})(?:\D|$)/.exec(adDigits(s)); if (age && Number(age[1]) >= AD_PEOPLE.age[0] && Number(age[2]) > Number(age[1]) && Number(age[2]) <= AD_PEOPLE.age[1]) { out.age = [Number(age[1]), Number(age[2]) >= AD_PEOPLE.age[1] ? null : Number(age[2])]; continue; }
    if (f === adFold(w.women)) { out.gender = "women"; continue; } if (f === adFold(w.men)) { out.gender = "men"; continue; }
    const sub = Object.entries(w.subjects).filter(([, x]) => adFold(x) === f).map(([k]) => k); if (sub.length) { out.interests.push(...sub); continue; }
    const names = place(rest) ? [rest] : rest.split(new RegExp(`\\s(?:${join.map((x) => x.replace(/[^\p{L}\p{N} ]/gu, "")).filter(Boolean).join("|") || "&"})\\s|&|\u3068|\u548c`, "iu")).map((x) => x.trim()).filter(Boolean), found = names.map(place);
    if (found.some(Boolean)) { near = []; names.forEach((x, i) => { const p = found[i]; if (p) near.push(out.places.push(`${out_ ? "-" : ""}${p}`) - 1); else out.left.push(x); }); continue; }
    if (!out_ && !out.text) out.text = raw; else out.left.push(raw);
  }
  return out;
}

export interface AdPairNow { a: string; b: string; an: string; bn: string; platforms: string[]; waits: string }
export interface AdGoneNow { campaign: string; name: string; platform: string; of: string; choice: string; day: number; fix: readonly string[] }
export interface AdBookedNow { key: string; campaign: string; name: string; platform: string; days: [number, number]; cents: number; book_by: number | null; cancel_by: number; off: [number, number] | null; state: string }
export interface AdBetterHost {
  orders: () => Readonly<Record<string, number>>; chosen: () => string[]; addPlace: (name: string) => void; start: (s: AdStart) => void; said: (x: AdSaid) => void; place: (name: string) => string | null; worked: () => { text: string; each: number; use: number }[]; use: (n: number) => void;
  family: (id: string) => string; choice: (id: string) => string; platforms: () => string[]; name: (platform: string) => string; video: () => { shapes: string[]; ms: number; sound: boolean; captions: boolean } | null; pairs: () => AdPairNow[]; gone: () => AdGoneNow[]; booked: () => AdBookedNow[]; today: () => number; sample: () => boolean;
  join: (a: string, b: string) => void; apart: (a: string, b: string) => string; leave: (a: string, b: string) => void; fixGone: (x: AdGoneNow, how: string) => void; answer: (key: string, how: string) => string;
}
const ABV_FEEL: Readonly<Record<string, string>> = { shape: "adp_fe_shape", short: "adp_fe_short", long: "adp_fe_long", sound: "adp_fe_sound", captions: "adp_fe_captions", first: "adp_fe_first" };

export class AdBetterPage {
  text = ""; left: string[] = []; kind = ""; shown = false; said = "";
  constructor(private h: AdBetterHost) {}
  fresh(): void { this.text = this.kind = this.said = ""; this.left = []; this.shown = false; }
  private words(t: AdBtLook["t"]): AdSaidWords { return { and: t("adp_by_and"), not: t("adp_by_not"), area: t("adp_by_area"), women: t("adp_se_women"), men: t("adp_se_men"), subjects: Object.fromEntries([...AD_PEOPLE.interests].map((k) => [k, t(adSubject(k)!)])) }; }
  private btn(L: AdBtLook, act: string, word: string, main = false): string { return `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${L.esc(act)}">${L.esc(L.t(word))}</button>`; }
  /** At the top of a new ad: a ready start, choices by words, and what worked before. */
  startHtml(L: AdBtLook): string {
    const { t, esc } = L, s = adStarts().find((x) => x.id === this.kind), best = this.h.worked(), list = (x: string[]): string => new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(x);
    return `<label class="sv-field" for="adoKind"><span>${esc(t("adp_bt_start"))}</span><select id="adoKind" data-in="adp:o_bt_kind"><option value="">${esc(t("adp_se_one"))}</option>${adStarts().map((x): [string, string] => [x.id, t(adSubject(x.id)!)]).sort((a, b) => a[1].localeCompare(b[1], L.locale)).map(([k, n]) => `<option value="${k}"${k === this.kind ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>${s ? `<p class="sv-note" role="status">${esc(t("adp_bt_fits", { n: list(s.families.map((f) => t(this.h.family(f)))) }))}</p>` : ""}
      <label class="sv-field" for="adoSaid"><span>${esc(t("adp_bt_words"))}</span><textarea id="adoSaid" rows="2" data-in="adp:o_bt_text" data-draft="adp:o_bt_text" placeholder="${esc(`${t("adp_x_bread")}, ${t("adp_x_town")}, 10 km`)}">${esc(this.text)}</textarea></label><p class="sv-btns">${this.btn(L, "o_bt_fill", "adp_bt_fill")}</p>${this.left.length ? noticeHtml(t, { level: "info", text: t("adp_bt_left", { n: list(this.left) }) }) : ""}
      ${best.length ? `<h3>${esc(t("adp_bt_worked"))}</h3><ul class="sv-rows">${best.map((x) => `<li><span class="sv-main"><span class="sv-nm" dir="auto">${esc(x.text)}</span><span class="sv-sub">${esc(t("adp_r_each"))}: ${esc(L.money(x.each))}</span></span><button type="button" class="${L.btn.secondary}" data-act="adp:o_bt_use:${x.use}" aria-label="${esc(`${t("adp_bt_use")}: ${x.text}`)}">${esc(t("adp_bt_use"))}</button></li>`).join("")}</ul>` : ""}`;
  }
  /** Beside the places: where the shop's own orders come from, as totals of five or more. */
  areasHtml(L: AdBtLook): string {
    const [good] = adBestAreas(this.h.orders(), this.h.chosen()), num = (n: number): string => new Intl.NumberFormat(L.locale).format(n); if (!good.length) return "";
    return `<p class="sv-note">${L.esc(L.t("adp_bt_from"))}${this.h.sample() ? ` (${L.esc(L.t("adp_sample"))})` : ""}</p><div class="sv-chips" role="group" aria-label="${L.esc(L.t("adp_bt_from"))}">${good.map(([p, n]) => `<button type="button" class="${L.btn.secondary}" data-act="adp:o_bt_area:${L.esc(encodeURIComponent(p))}"><bdi data-names="off">${L.esc(p)}</bdi> (${num(n)})</button>`).join("")}</div>`;
  }
  /** What each platform itself advises for this video; advice only. */
  feelsHtml(L: AdBtLook): string {
    const v = this.h.video(); if (!v) return ""; const num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), rows = this.h.platforms().flatMap((p) => adFeels(p, { ...v, first: this.shown }).filter(([c]) => c !== "first").map(([c, n]) => L.t(ABV_FEEL[c]!, { name: this.h.name(p), n: num(n) }))), first = this.h.platforms().flatMap((p) => adFeels(p, { ...v, first: false }).filter(([c]) => c === "first").map(([, n]) => n));
    return rows.length || first.length ? `<h3>${L.esc(L.t("adp_bt_feels"))}</h3>${rows.length ? `<ul class="ad-why">${rows.map((x) => `<li>${L.esc(x)}</li>`).join("")}</ul>` : ""}${first.length ? `<label class="ad-tick" for="adoFirst3"><input type="checkbox" id="adoFirst3" data-act="adp:o_bt_first"${this.shown ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${L.esc(L.t("adp_fe_first", { n: num(Math.min(...first)) }))}</span></span></label>` : ""}` : "";
  }
  /** Own ads that go after the same people, on whichever platforms, and choices a platform takes away: each waits for the person. */
  listHtml(L: AdBtLook): string {
    const { t, esc } = L, list = (x: string[]): string => new Intl.ListFormat(L.locale, { style: "long", type: "conjunction" }).format(x);
    return `${this.h.pairs().slice(0, 1).map((p) => `${noticeHtml(t, { level: "info", text: p.waits ? t("adp_sm_wait", { name: p.waits }) : t("adp_sm", { a: p.an, b: p.bn, name: list(p.platforms) }) })}<p class="sv-btns">${this.btn(L, `o_bt_join:${p.a}~${p.b}`, "adp_sm_join")}${p.waits ? "" : `${this.btn(L, `o_bt_apart:${p.a}~${p.b}`, "adp_sm_apart")}${this.btn(L, `o_bt_leave:${p.a}~${p.b}`, "adp_sm_leave")}`}</p>${p.waits ? "" : `<p class="sv-note">${esc(t("adp_sm_join_h"))}</p>`}`).join("")}
      ${this.h.gone().map((x, i) => `${noticeHtml(t, { level: "warning", text: `${x.name}: ${t("adp_ge", { name: x.of, n: L.day(x.day), a: t(this.h.choice(x.choice)) })}` })}<p class="sv-btns">${x.fix.includes("without") ? this.btn(L, `o_bt_gone:${i}~without`, "adp_ge_without") : ""}${this.btn(L, `o_bt_gone:${i}~stop`, "adp_ge_stop")}</p>${x.fix.includes("without") ? `<p class="sv-note">${esc(t("adp_ge_without_h"))}</p>` : ""}`).join("")}`;
  }
  /** Booked places of all platforms, in the calendar: price, last day to book and last day to cancel. */
  bookedHtml(L: AdBtLook, first: number, last: number): string {
    const { t, esc } = L, rows = this.h.booked().filter((r) => r.days[0] <= last && r.days[1] >= first), now = this.h.today(); if (!rows.length) return "";
    return `<h3>${esc(t("adp_bk_title"))}</h3><ul class="sv-rows">${rows.map((r) => `<li><span class="sv-main"><span class="sv-nm" data-names="off">${esc(r.platform)}${r.name ? ` · <bdi>${esc(r.name)}</bdi>` : ""}</span><span class="sv-sub">${esc(`${L.day(r.days[0])}${r.days[1] > r.days[0] ? ` – ${L.day(r.days[1])}` : ""} · ${L.money(r.cents)}`)}</span>
      <span class="sv-sub">${esc(r.state === "cancelled" ? t("adp_o_stopped") : r.state === "offered" ? (r.book_by === null ? "" : t("adp_bo_book", { n: L.day(r.book_by) })) : now > r.cancel_by ? t("adp_bo_late") : t("adp_bo_cancel", { n: L.day(r.cancel_by) }))}</span>${r.off && r.state === "booked" ? `<span class="sv-sub"><strong>${esc(t("adp_bo_off", { a: L.day(r.off[0]), b: L.day(r.off[1]) }))}</strong></span>` : ""}</span>${r.state === "booked" && now <= r.cancel_by ? `<span class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_bt_booked:${esc(r.key)}~cancel" aria-label="${esc(`${t("adp_bo_cancel_b")}: ${r.platform}`)}">${esc(t("adp_bo_cancel_b"))}</button>${r.off ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_bt_booked:${esc(r.key)}~keep" aria-label="${esc(`${t("adp_bo_keep")}: ${r.platform}`)}">${esc(t("adp_bo_keep"))}</button>` : ""}</span>` : ""}</li>`).join("")}</ul>`;
  }
  input(w: string, v: string): "redraw" | "typed" { if (w === "o_bt_text") { this.text = v; return "typed"; } if (w === "o_bt_kind") { this.kind = v; const s = adStarts().find((x) => x.id === v); if (s) this.h.start(s); } return "redraw"; }
  /** "" when done, else what to say. */
  act(w: string, v: string, t: AdBtLook["t"]): string {
    const [a, b] = v.split("~") as [string, string];
    if (w === "o_bt_fill") { const x = adFromWords(this.text, this.words(t), this.h.place); this.left = x.left; if (this.text.trim()) this.h.said(x); return ""; }
    if (w === "o_bt_area") this.h.addPlace(decodeURIComponent(v)); else if (w === "o_bt_use") this.h.use(Number(v)); else if (w === "o_bt_first") this.shown = !this.shown; else if (w === "o_bt_join") this.h.join(a, b); else if (w === "o_bt_leave") this.h.leave(a, b); else if (w === "o_bt_apart") return this.h.apart(a, b);
    else if (w === "o_bt_gone") { const x = this.h.gone()[Number(a)]; if (x) this.h.fixGone(x, b); } else if (w === "o_bt_booked") return this.h.answer(a, b); return "";
  }
}
