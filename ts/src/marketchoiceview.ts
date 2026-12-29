/** Sizes, colours and other choices on screen (ts/src/marketchoice.ts): what a buyer chooses on an item's page, the size guide in the
 *  reader's unit, how it fits, several pictures, and exchanging one choice for another. The cloud
 *  (services/market.py put_choices, choices, ask_return) alone keeps them. Words: web/market (prefix mko_). */
import { MARKET } from "./market.generated.js";
import type { MkListing } from "./market.js";
import { chExchange, chInOrder, chMeasured, chRows } from "./marketchoice.js";
import type { ChChart, ChFit, ChUnit } from "./marketchoice.js";
import { pictureHtml } from "./placeholder.js";

export interface CwLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; num: (n: number, digits?: number) => string; money: (minor: number, currency: string) => string; lang: string; btn: { primary: string; secondary: string } }
export const CWH_KIND: Record<string, string> = { size: "mko_size", colour: "mko_colour", flavour: "mko_flavour", material: "mko_material", scent: "mko_scent", capacity: "mko_capacity", style: "mko_style" };
export const CWH_MEASURE: Record<string, string> = { chest: "mko_m_chest", waist: "mko_m_waist", hips: "mko_m_hips", length: "mko_m_length", sleeve: "mko_m_sleeve", inside_leg: "mko_m_inside_leg", foot: "mko_m_foot" };
const CWH_FIT: Record<ChFit, string> = { small: "mko_fit_small", right: "mko_fit_right", large: "mko_fit_large" };
const CWH_SAY: Record<ChFit, string> = { small: "mko_f_small", right: "mko_f_right", large: "mko_f_large" };
/** Centimetres or inches in the reader's own language. */
export const cwhUnit = (u: ChUnit, lang: string): string => new Intl.NumberFormat(lang, { style: "unit", unit: u === "cm" ? "centimeter" : "inch", unitDisplay: "long" }).formatToParts(2).find((p) => p.type === "unit")?.value ?? u;
export const cwhTitle = (x: MkListing): string => x.title ?? x.name;

/** The pictures of an item: the chosen one large, the others beside each other under it. */
export function cwhPicturesHtml(x: MkListing, at: number, o: CwLook): string {
  const all = [x.pic, ...(x.pics ?? [])].filter((p): p is string => !!p), i = Math.min(Math.max(0, at), all.length - 1), { t, esc } = o; if (!all.length) return "";
  const say = (n: number): string => t("mk_v_pic", { n: o.num(n + 1) });
  return `<div class="mk-large">${pictureHtml(all[i]!, `${x.name}, ${say(i)}`, "1 / 1")}</div>${all.length > 1 ? `<div class="mk-shots" role="group" aria-label="${esc(cwhTitle(x))}" data-order="fixed" data-why="most_used">${all.map((p, n) => `<button type="button" class="mk-shot" data-act="mk:shot:${n}" aria-pressed="${n === i}" aria-label="${esc(say(n))}">${pictureHtml(p, say(n), "1 / 1")}</button>`).join("")}</div>` : ""}`;
}
/** What can be chosen: each value is a button that opens that choice, with its own price and stock. */
export function cwhChooseHtml(x: MkListing, group: readonly MkListing[], o: CwLook): string {
  const { t, esc } = o;
  return chRows(group, x).map((r) => { const word = t(CWH_KIND[r.kind] ?? "mko_style"), id = `mko-${r.kind}`;
    return `<div class="mk-chs"><p id="${id}"><strong>${esc(word)}:</strong> <bdi data-names="off">${esc(x.pick?.[r.kind] ?? "")}</bdi></p><div role="group" aria-labelledby="${id}" data-order="fixed" data-why="time_size">${r.values.map((v) => {
      const note = v.state === "out" ? t("mk_out") : v.state === "other" ? t("mko_other") : "";
      return `<button type="button" class="mk-ch" data-state="${v.state}" aria-pressed="${v.state === "here"}" data-act="mk:item:${esc(v.listing)}"><bdi data-names="off">${esc(v.value)}</bdi>${note ? `<span>${esc(note)}</span>` : ""}</button>`; }).join("")}</div></div>`; }).join("");
}
export function cwhGuideHtml(chart: ChChart | null | undefined, unit: ChUnit, here: string | undefined, o: CwLook): string {
  if (!chart || !here) return ""; const { t, esc } = o, sizes = chInOrder(Object.keys(chart.rows)), low = here.trim().toLowerCase();
  return `<details class="mk-tools mk-guide"><summary>${esc(t("mko_guide"))}</summary><div class="mk-units" role="group" aria-label="${esc(t("mko_guide"))}">${(["cm", "in"] as const).map((u) => `<button type="button" class="mk-chip" data-act="mk:unit:${u}" aria-pressed="${u === unit}">${esc(cwhUnit(u, o.lang))}</button>`).join("")}</div>
    <div class="mk-scroll" tabindex="0" role="region" aria-label="${esc(t("mko_guide"))}"><table class="mk-table"><thead><tr><th scope="col">${esc(t("mko_size"))}</th>${chart.measures.map((m) => `<th scope="col">${esc(t(CWH_MEASURE[m] ?? "mko_m_length"))}</th>`).join("")}</tr></thead><tbody>${sizes.map((s) => `<tr${s.trim().toLowerCase() === low ? ' class="on"' : ""}><th scope="row"><bdi data-names="off">${esc(s)}</bdi></th>${chart.rows[s]!.map((mm) => { const n = chMeasured(mm, unit); return `<td>${esc(o.num(n / 10, n % 10 ? 1 : 0))}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div></details>`;
}
export const cwhFitHtml = (fit: ChFit | null | undefined, o: CwLook): string => (fit ? `<p class="mk-sub">${o.esc(o.t(CWH_FIT[fit]))}</p>` : "");
/** What a review may add about a size: a choice, never needed. */
export function cwhFitAskHtml(on: string, o: CwLook): string {
  return `<fieldset class="mk-choose" id="mcFitSet" data-order="fixed" data-why="time_size"><legend>${o.esc(o.t("mko_fit_ask"))}</legend>${MARKET.choices.fits.map((f) => `<label><input type="radio" name="mcFit" data-act="toggle:mk:fit:${f}"${on === f ? " checked" : ""}><span>${o.esc(o.t(CWH_SAY[f]))}</span></label>`).join("")}</fieldset>`;
}
/** What this one can be exchanged for now, the same price or less, the closest price first. */
export const cwhSwaps = (id: string, paid: number, qty: number, all: readonly MkListing[]): MkListing[] => { const old = all.find((x) => x.id === id); return old ? all.filter((x) => chExchange(old, paid, x, qty * 1000, null) === null).sort((a, b) => b.price - a.price || (a.id < b.id ? -1 : 1)) : []; };
export function cwhSwapHtml(old: MkListing | undefined, paid: number, qty: number, swaps: readonly MkListing[], on: string, o: CwLook): string {
  if (!old?.group) return ""; const { t, esc } = o, pick = swaps.find((x) => x.id === on), less = pick ? (paid - pick.price) * qty : 0;
  const row = (id: string, label: string, note = ""): string => `<label><input type="radio" name="mcSwap" data-act="toggle:mk:swap:${esc(id)}"${on === id ? " checked" : ""}><span class="mk-by"><span data-names="off">${esc(label)}</span>${note ? `<span class="mk-fee">${esc(note)}</span>` : ""}</span></label>`;
  return `<fieldset class="mk-choose" id="mcSwapSet" data-order="fixed" data-why="most_used"><legend>${esc(t("mk_want"))}</legend>${row("", t("mk_want_money"))}${swaps.map((x) => row(x.id, Object.values(x.pick ?? {}).join(", "), o.money(x.price, x.currency))).join("")}</fieldset>${swaps.length ? "" : `<p class="mk-note">${esc(t("mko_none"))}</p>`}${pick ? `${less > 0 ? `<p><strong>${esc(t("mko_less", { amount: o.money(less, old.currency) }))}</strong></p>` : ""}` : ""}`;
}
