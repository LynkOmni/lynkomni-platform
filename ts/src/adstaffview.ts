/** What a person at LynkOmni decides about ads on every platform (build section 12, ADS piece 13; improvements 64, 184 and 228), beside "Ads" in the Control Center:
 *  words a shop says are about something else (services/ad_fair.py), what changed in a platform's own list (services/ad_watch.py), and stopping a whole country, which takes
 *  two different people (services/ad_stop.py). Drawn only here. Words adt_ (the page's own pack). Acts are adt:<what>:<n>. */
import { AF_KIND, adChoiceWord } from "./adchoicewords.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";

export interface AdtWords { n: number; maker: string; shop: string; seems: string; words: readonly string[] }
export interface AdtFind { n: number; platform: string; kind: "choice" | "format"; id: string; /** a kind of ad, by its word */ word?: string; what: "gone" | "new"; ads: number }
export interface AdtStop { n: number; land: string; on: boolean; by: string; why: string }
export interface AdtLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; name: (org: string) => string; country: (code: string) => string; person: (id: string) => string; today: () => number }
/** The same rules as the cloud, on the staff screen: never the maker, never one person for a country, always a reason. */
export class AdtDesk {
  stopped = new Set<string>(); private n = 100;
  constructor(public words: AdtWords[] = [], public finds: AdtFind[] = [], public stops: AdtStop[] = [], public lands: readonly string[] = []) {}
  word(me: string, n: number, why: string): "" | "second" | "why" { const a = this.words.find((x) => x.n === n); if (!a) return ""; if (a.maker === me) return "second"; if (!why.trim()) return "why"; this.words = this.words.filter((x) => x !== a); return ""; }
  find(n: number, yes: boolean, day: number, today: number): "" | "day" { const f = this.finds.find((x) => x.n === n); if (!f) return ""; if (yes && f.what === "gone" && !(Number.isInteger(day) && day >= today)) return "day"; this.finds = this.finds.filter((x) => x !== f); return ""; }
  ask(me: string, land: string, why: string): "" | "land" | "why" { if (!land) return "land"; if (!why.trim()) return "why"; const on = !this.stopped.has(land); if (!this.stops.some((x) => x.land === land && x.on === on)) this.stops = [...this.stops, { n: ++this.n, land, on, by: me, why: why.trim() }]; return ""; }
  answer(me: string, n: number, yes: boolean): "" | "second" { const a = this.stops.find((x) => x.n === n); if (!a) return ""; if (yes && a.by === me) return "second"; this.stops = this.stops.filter((x) => x !== a); if (yes) { if (a.on) this.stopped.add(a.land); else this.stopped.delete(a.land); } return ""; }
}
export interface AdtView { word: string; day: string; land: string; why: string; msg: Notice | null }
export const newAdtView = (): AdtView => ({ word: "", day: "", land: "", why: "", msg: null });
const adtBtn = (L: AdtLook, act: string, text: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="adt:${L.esc(act)}">${L.esc(text)}</button>`;
const adtBox = (L: AdtLook, id: string, word: string, key: string, now: string, hint: string, type = "text"): string => `<label class="field" for="${id}"><span>${L.esc(L.t(word))}</span><input type="${type}" id="${id}" data-in="adt:${key}" value="${L.esc(now)}" placeholder="${L.esc(hint)}" autocomplete="off"></label>`;

export function adStaffHtml(D: AdtDesk, L: AdtLook, v: AdtView, me: string): string {
  const { t, esc } = L, w = D.words[0], f = D.finds[0], num = (n: number): string => new Intl.NumberFormat(L.lang).format(n), msg = v.msg ? `<div class="cc-msg">${noticeHtml(t, v.msg)}</div>` : "";
  const words = w ? `<section class="cc-block"><h2>${esc(t("adt_words"))}</h2><p>${esc(t("adt_words_rule", { n: t(AF_KIND[w.seems]!) }))}</p><p><strong>${esc(L.name(w.shop))}</strong></p>${w.words.map((x) => `<p dir="auto" data-names="off">${esc(x)}</p>`).join("")}
    ${w.maker === me ? `<p>${esc(t("aw_second"))}</p>` : `<div class="cc-form">${adtBox(L, "adt_word", "aw_why", "word", v.word, t("adt_words_hint"))}</div><div class="cc-acts">${adtBtn(L, `other:${w.n}`, t("adt_other"), "btn")}${adtBtn(L, `same:${w.n}`, t("adt_same", { n: t(AF_KIND[w.seems]!) }))}</div>`}</section>` : "";
  const what = f ? t(f.word ?? adChoiceWord(f.id)) : "", finds = f ? `<section class="cc-block"><h2>${esc(t("adt_finds"))}</h2><p><strong>${esc(t(f.what === "gone" ? "adt_gone" : "adt_new", { name: f.platform, n: what }))}</strong></p>${f.what === "gone" ? `<p>${esc(t("adt_ads", { n: num(f.ads) }))}</p>` : `<p>${esc(t("adt_new_rule"))}</p>`}
    ${f.what === "gone" ? `<div class="cc-form">${adtBox(L, "adt_day", "adt_day", "day", v.day, "", "date")}</div>` : ""}<div class="cc-acts">${adtBtn(L, `yes:${f.n}`, t("adt_yes"), "btn")}${adtBtn(L, `no:${f.n}`, t("adt_no"))}</div></section>` : "";
  const stops = D.stops.map((x) => `<section class="cc-block"><h2>${esc(t(x.on ? "adt_asks_stop" : "adt_asks_open", { n: L.country(x.land) }))}</h2><p>${esc(t("adt_asked_by", { name: L.person(x.by) }))}</p><p dir="auto" data-names="off">${esc(x.why)}</p>${x.by === me ? `<p>${esc(t("adt_second"))}</p>` : ""}<div class="cc-acts">${x.by === me ? "" : adtBtn(L, `agree:${x.n}`, t("adt_agree"), "btn")}${adtBtn(L, `refuse:${x.n}`, t(x.by === me ? "adt_take_back" : "adt_refuse"))}</div></section>`).join("");
  const open = v.land && D.stopped.has(v.land), form = `<section class="cc-block"><h2>${esc(t("adt_stop"))}</h2><p>${esc(t("adt_stop_rule"))}</p>${D.stopped.size ? `<p><strong>${esc(t("adt_now", { n: [...D.stopped].map(L.country).join(", ") }))}</strong></p>` : ""}<div class="cc-form"><label class="field" for="adt_land"><span>${esc(t("cc_s_country"))}</span><select id="adt_land" data-in="adt:land"><option value="">${esc(t("crv_choose"))}</option>${D.lands.map((c): [string, string] => [c, L.country(c)]).sort((a, b) => a[1].localeCompare(b[1], L.lang)).map(([c, n]) => `<option value="${c}"${c === v.land ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
    ${adtBox(L, "adt_why", "aw_why", "why", v.why, t("adt_stop_hint"))}</div><div class="cc-acts">${adtBtn(L, "ask:0", t(open ? "adt_ask_open" : "adt_ask_stop"), "btn")}</div></section>`;
  return `${msg}${stops}${words}${finds}${form}`;
}
export function adStaffInput(v: AdtView, k: string, value: string): "chosen" | "typed" | "" { const [a, w] = k.split(":"); if (a !== "adt") return ""; if (w === "word") v.word = value; else if (w === "day") v.day = value; else if (w === "why") v.why = value; else if (w === "land") { v.land = value; return "chosen"; } else return ""; return "typed"; }
/** One press; true when it was this part's. The log gets codes only. */
export function adStaffAct(D: AdtDesk, v: AdtView, L: AdtLook, me: string, online: boolean, act: string, log: (type: string, payload: Record<string, unknown>) => void): boolean {
  const [a, w = "", id = ""] = act.split(":"), n = Number(id), { t } = L; if (a !== "adt") return false; v.msg = null; if (!online) { v.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const why = (field: string): void => { v.msg = { level: "error", text: t("aw_need"), fix: { label: t("aw_why"), focus: field } }; }, ok = (word = "cc_ok"): void => { v.msg = { level: "success", text: t(word) }; };
  if (w === "other" || w === "same") { const r = D.word(me, n, v.word); if (r === "why") why("adt_word"); else if (r) v.msg = { level: "info", text: t("aw_second") }; else { v.word = ""; ok(); log("adfair.decided", { n, other: w === "other" }); } }
  else if (w === "yes" || w === "no") { const m = Date.parse(`${v.day}T00:00:00Z`), r = D.find(n, w === "yes", Number.isFinite(m) ? Math.floor(m / 86_400_000) : -1, L.today()); if (r) v.msg = { level: "error", text: t("adt_day_need"), fix: { label: t("adt_day"), focus: "adt_day" } }; else { v.day = ""; ok(); log("adwatch.decided", { n, yes: w === "yes" }); } }
  else if (w === "ask") { const on = !D.stopped.has(v.land), r = D.ask(me, v.land, v.why); if (r === "why") why("adt_why"); else if (r) v.msg = { level: "error", text: t("crv_choose"), fix: { label: t("cc_s_country"), focus: "adt_land" } }; else { log("adstop.asked", { country: v.land, on }); v.land = v.why = ""; ok("adt_second"); } }
  else if (w === "agree" || w === "refuse") { const x = D.stops.find((y) => y.n === n), r = D.answer(me, n, w === "agree"); if (r) v.msg = { level: "info", text: t("aw_second") }; else { ok(); if (x) log(w === "refuse" ? "adstop.refused" : x.on ? "adstop.on" : "adstop.off", { country: x.land }); } }
  else return false; return true;
}
