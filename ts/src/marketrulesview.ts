/** What LynkMarket says about alcohol, pharmacy items, allergens, hot food and things sold by weight (blueprint 104.6 section 9), for the buyer
 *  and the shop, drawn only here from ts/src/marketrules.ts. The cloud (services/market_rules.py) decides; nothing here gives advice about a
 *  medicine, keeps anything of an ID or says who is allergic. Words: web/market (mk_, mkd_). */
import { noticeHtml } from "./errorbox.js";
import { MKR, mrKind, mrMostEach } from "./marketrules.js";
import type { MrFacts, MrNo } from "./marketrules.js";

type T = (k: string, v?: Record<string, string | number>) => string;
export interface MrLook { t: T; esc: (s: string) => string; lang: string; num: (n: number, digits?: number) => string }
/** What the cloud says of a listing with its own rules: whether it may be sold now, delivered, and the age it needs. */
export interface MrSays { no?: MrNo | null; delivery?: boolean; age?: number }
export interface MrItem { id: string; name: string; category: string; facts?: MrFacts; rule?: MrSays }
const MR_AL: Record<string, string> = { gluten: "mk_al_gluten", crustaceans: "mk_al_crustaceans", egg: "mk_al_egg", fish: "mk_al_fish", peanut: "mk_al_peanut", soy: "mk_al_soy", milk: "mk_al_milk", nuts: "mk_al_nuts", celery: "mk_al_celery", mustard: "mk_al_mustard", sesame: "mk_al_sesame", sulphites: "mk_al_sulphites", lupin: "mk_al_lupin", molluscs: "mk_al_molluscs" };
export const mrWeight = (milli: number, lang: string): string => { const small = milli < 1000; return new Intl.NumberFormat(/^[a-z]{2,3}(-|$)/.test(lang) && !/^xx/.test(lang) ? lang : "en", { style: "unit", unit: small ? "gram" : "kilogram", maximumFractionDigits: 3 }).format(small ? milli : milli / 1000); };
const mrList = (ids: readonly string[], o: Pick<MrLook, "t" | "lang">): string => { const w = ids.map((x) => o.t(MR_AL[x]!)); try { return new Intl.ListFormat(o.lang, { type: "unit", style: "long" }).format(w); } catch { return w.join(", "); } };

/** On an item's page: what a dish holds, how a weight is paid, and what an adult or a pharmacy item needs. */
export function mrItemHtml(x: MrItem, o: MrLook): string {
  const { t, esc } = o, f = x.facts ?? {}, k = mrKind(x.category), out: string[] = [];
  if (f.allergens) out.push(f.allergens === "ask" ? t("mk_al_ask") : f.allergens.length ? t("mk_al_holds", { list: mrList(f.allergens, o) }) : t("mk_al_none"));
  if (f.by_weight) out.push(t("mk_by_weight")); if (k === "age_checked") out.push(t("mk_adults")); if (k === "pharmacy") out.push(t("mk_pharm"), t("mk_pharm_most", { n: o.num(mrMostEach(f) / 1000), name: x.name }));
  return out.map((l) => `<p class="mk-sub">${esc(l)}</p>`).join("");
}
export type MrStop = { why: "age"; age: number } | { why: "hour" } | { why: "pickup" } | { why: "many"; name: string; most: number };
/** What still stands between this basket and paying, or null. `adult`: the age of the person's passed check, or null. */
export function mrStop(lines: readonly { x: MrItem; qty: number }[], way: string, adult: number | null): MrStop | null {
  for (const { x, qty } of lines) {
    if (x.rule?.no === "not_now") return { why: "hour" }; if (way === "delivery" && x.rule?.delivery === false) return { why: "pickup" };
    if (mrKind(x.category) === "pharmacy" && qty * 1000 > mrMostEach(x.facts ?? {})) return { why: "many", name: x.name, most: mrMostEach(x.facts ?? {}) / 1000 };
  }
  const age = Math.max(0, ...lines.map((l) => l.x.rule?.age ?? 0)); return age && (adult ?? 0) < age ? { why: "age", age } : null;
}
export function mrStopHtml(s: MrStop, o: MrLook, btn: string): string {
  const { t, esc } = o;
  if (s.why === "age") return `${noticeHtml(t, { level: "warning", text: t("mk_age_need", { age: o.num(s.age) }), how: t("mk_adults") })}<div class="mk-acts"><button type="button" class="${btn}" data-act="mk:age">${esc(t("mk_age_go"))}</button></div>`;
  return noticeHtml(t, s.why === "hour" ? { level: "warning", text: t("mk_no_hour"), how: t("mk_no_hour_how") } : s.why === "pickup" ? { level: "warning", text: t("mk_no_delivery"), how: t("mk_no_delivery_how") } : { level: "warning", text: t("mk_pharm_most", { n: o.num(s.most), name: s.name }), how: t("mk_less_out") });
}

/** The shop's side of one order: a pharmacist's yes, the scale, the time hot food has left, and the ID at the door. */
export interface MrOrder { step: string; pharmacy?: boolean; pharmacist?: boolean; idCheck?: boolean; hotBy?: number | null; weigh?: { id: string; name: string; asked: number; real?: number }[] }
export class MrDesk {
  private typed: Record<string, string> = {}; sawId = false; bad = ""; tried = false;
  clear(): void { this.typed = {}; this.sawId = false; this.bad = ""; this.tried = false; }
  /** What the shop must do first, or null when the order may take its next step. */
  first(x: MrOrder, next: string, now: number): "pharmacist" | "weigh" | "again" | "id" | null {
    if (next === "accepted" && x.pharmacy && !x.pharmacist) return "pharmacist"; if (next === "ready" && x.weigh?.some((w) => w.real === undefined)) return "weigh";
    if (next === "on_the_way" && x.hotBy && now >= x.hotBy) return "again"; return next === "hand_over" && x.idCheck && !this.sawId ? "id" : null;
  }
  html(x: MrOrder, next: string, now: number, clock: (s: number) => string, o: MrLook): string {
    const { t, esc } = o, f = this.first(x, next, now);
    if (f === "pharmacist") return noticeHtml(t, { level: "info", text: t("mkd_pharmacist"), how: t("mkd_pharmacist_how") });
    if (next === "ready" && x.weigh?.length) return `<div class="card">${x.weigh.map((w) => w.real !== undefined ? `<p class="kv"><span>${esc(w.name)}</span><strong>${esc(mrWeight(w.real, o.lang))}</strong></p>` : `<label class="ms-field" for="msW${esc(w.id)}"><span>${esc(`${t("mkd_weigh")}: ${w.name}`)}</span><input class="text" id="msW${esc(w.id)}" type="text" inputmode="numeric" autocomplete="off" dir="ltr" data-in="ms:w-${esc(w.id)}" placeholder="${esc(o.num(w.asked))}" value="${esc(this.typed[w.id] ?? "")}"></label><p class="sub">${esc(t("mkd_weigh_how", { weight: mrWeight(w.asked, o.lang) }))}</p>${this.bad === w.id ? noticeHtml(t, { level: "error", text: t(this.tried ? "mkd_too_light" : "mkd_weigh_bad"), field: `msW${w.id}`, how: t("fd_type_again") }) : ""}<div class="ms-acts"><button type="button" class="primary inline" data-act="ms:weigh:${esc(w.id)}"><span>${esc(t("mkd_weigh_save"))}</span></button></div>`).join("")}</div>`;
    if (next === "on_the_way" && x.hotBy) return f === "again" ? `${noticeHtml(t, { level: "warning", text: t("mkd_hot_again"), how: t("mkd_made") })}<div class="ms-acts"><button type="button" class="primary inline" data-act="ms:made"><span>${esc(t("mkd_made"))}</span></button></div>` : `<p class="ms-due">${esc(t("mkd_hot_by", { time: clock(x.hotBy) }))}</p>`;
    if (next === "hand_over" && x.idCheck) return `<div class="card"><label class="mr-tick"><input type="checkbox" data-act="toggle:ms:id"${this.sawId ? " checked" : ""}><span>${esc(t("mkd_id_tick"))}</span></label>${this.tried && !this.sawId ? noticeHtml(t, { level: "error", text: t("mkd_id_need"), how: t("mkd_id_tick") }) : ""}</div>`;
    return "";
  }
  /** The weight typed, in whole grams, or null when it is not one. */
  weight(id: string): number | null { this.bad = ""; this.tried = false; const n = Number((this.typed[id] ?? "").replace(/[\s.,’']/gu, "").replace(/\p{Nd}/gu, (c) => { let z = c.codePointAt(0)!, k = 0; while (k < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) { z -= 1; k += 1; } return /\d/.test(c) ? c : String(k); })); if (Number.isInteger(n) && n > 0 && n < 1_000_000) return n; this.bad = id; return null; }
  tooLight(id: string): void { this.bad = id; this.tried = true; }
  input(id: string, v: string): void { this.typed[id] = v.slice(0, 12); }
}

/** The seller's form: what the dish holds, sold by weight, and how long it stays hot. */
export class MrForm {
  holds = new Set<string>(); none = false; weight = false; hot = "";
  /** What the listing will say: a dish that says nothing shows Ask the shop. */
  facts(food: boolean): MrFacts { const n = Number(this.hot); return { ...(food ? { allergens: this.none ? [] : this.holds.size ? MKR.food.allergens.filter((x) => this.holds.has(x)) : "ask" as const } : {}), ...(this.weight ? { by_weight: true } : {}), ...(food && Number.isInteger(n) && n >= MKR.hot.least && n <= MKR.hot.most ? { hot_minutes: n } : {}) }; }
  html(food: boolean, prefix: string, o: MrLook): string {
    const { t, esc } = o, tick = (act: string, on: boolean, w: string): string => `<label class="mr-tick"><input type="checkbox" data-act="${prefix}${act}"${on ? " checked" : ""}><span>${esc(t(w))}</span></label>`;
    return `<div class="card" data-item="facts">${food ? `<fieldset class="mr-ticks" data-order="fixed" data-why="law"><legend>${esc(t("mkd_f_holds"))}</legend>${MKR.food.allergens.map((x) => tick(`al:${x}`, this.holds.has(x), MR_AL[x]!)).join("")}${tick("al:none", this.none, "mkd_f_none")}</fieldset>${this.none || this.holds.size ? "" : `<p class="sub">${esc(t("mkd_f_unsure"))}</p>`}<label class="ms-field" for="mrHot"><span>${esc(t("mkd_f_hot"))}</span><input class="text" id="mrHot" type="text" inputmode="numeric" autocomplete="off" data-in="${prefix}hot" placeholder="${esc(o.num(45))}" value="${esc(this.hot)}"></label>` : ""}${tick("weight", this.weight, "mkd_f_weight")}</div>`;
  }
  act(a: string): void { const [k, v = ""] = a.split(":"); if (k === "weight") this.weight = !this.weight; if (k !== "al") return; if (v === "none") { this.none = !this.none; if (this.none) this.holds.clear(); } else { this.none = false; if (!this.holds.delete(v)) this.holds.add(v); } }
  input(k: string, v: string): void { if (k === "hot") this.hot = v.trim().slice(0, 4); }
}
