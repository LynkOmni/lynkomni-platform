/** LynkAssist helps a person shop, on screen (section 7; blueprint 104.6 and 54): Ask LynkAssist, a question about one item, and filling in a
 *  problem form. It reads only the shops' own listings, shows what it understood so the person can change it, and never orders, pays or
 *  sends (ts/src/market.ts mkHelp*, the port of core/market.py). Words: web/market (prefix mk_h_). */
import { MARKET } from "./market.generated.js";
import { mkBuyAgain, mkCompare, mkHelpRead, mkHelpReport, mkHelpSay, mkHelpSuggest, mkHelpValue, mkProblemKinds } from "./market.js";
import type { MkListing, MkRead } from "./market.js";
import { noticeHtml } from "./errorbox.js";
import type { McForm, McOrder } from "./marketcare.js";

/** `asked` is what was typed when the person last asked; `off` what they took out again; `put` the baskets as they were, for Undo. */
export interface MhState { text: string; asked: string; off: string[]; item: string; question: string; answered: string; put: { was: string; order: string } | null; again: boolean; filled: string }
export const mhStart = (): MhState => ({ text: "", asked: "", off: [], item: "", question: "", answered: "", put: null, again: false, filled: "" });
export interface MhLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; money: (minor: number, currency: string) => string; num: (n: number, digits?: number) => string; btn: { primary: string; secondary: string } }
export interface MhWorld { listings: readonly MkListing[]; currency: string; decimals: number; shopName: (id: string) => string }

const mhLabels = (w: MhWorld, o: MhLook): Record<string, string> => Object.fromEntries([...new Set(w.listings.map((x) => x.category))].map((c) => [c, o.t(`mk_c_${c}`)]));
const mhWays = (o: MhLook): Record<string, string> => Object.fromEntries(Object.keys(MARKET.ways).map((w) => [w, o.t(`mk_w_${w}`)]));
/** What was understood, less what the person took out. */
export function mhRead(h: MhState, w: MhWorld, o: MhLook): MkRead {
  const r = mkHelpRead(h.asked, w.listings, mhLabels(w, o), mhWays(o), w.decimals);
  return { terms: r.terms.filter((x) => !h.off.includes(x)), price_to: h.off.includes("price") ? null : r.price_to, way: h.off.includes("way") ? null : r.way };
}
const box = (id: string, label: string, hint: string, value: string, key: string, act: string, button: string, o: MhLook): string =>
  `<div class="mk-find"><label for="${id}">${o.esc(label)}</label><div class="mk-findrow"><textarea id="${id}" rows="2" enterkeyhint="send" autocomplete="off" maxlength="${MARKET.find.longest_query}" placeholder="${o.esc(hint)}" data-in="mk:${key}" data-unsaved="off">${o.esc(value)}</textarea><button type="button" class="${o.btn.primary}" data-act="mk:${act}">${o.icon("product-assist")}<span>${o.esc(button)}</span></button></div></div>`;

/** Ask LynkAssist: what the person needs, what was understood, and at most three items with why. */
export function mhAskHtml(h: MhState, w: MhWorld, past: readonly McOrder[], card: (x: MkListing, more: string) => string, o: MhLook): string {
  const { t, esc } = o, read = mhRead(h, w, o), r = mkHelpSuggest(w.listings, read, w.currency, mhLabels(w, o)), items = r.ids.map((id) => w.listings.find((x) => x.id === id)!);
  const chip = (id: string, label: string): string => `<li><button type="button" class="mk-chip" data-act="mk:h_off:${esc(id)}" aria-label="${esc(t("mk_h_drop", { what: label }))}"><span>${esc(label)}</span>${o.icon("ui-close")}</button></li>`;
  const chips = [...read.terms.map((x) => chip(x, x.normalize("NFC"))), ...(read.price_to ? [chip("price", t("mk_up_to", { amount: o.money(read.price_to, w.currency) }))] : []), ...(read.way ? [chip("way", t(`mk_w_${read.way}`))] : [])];
  const row = mkCompare(items), why = (i: number): string => { const x = row?.[i]; if (!x || r.mode !== "all") return ""; const say = [x.best_price ? "mk_s_price_low" : "", x.best_unit ? "mk_best_value" : "", x.best_stars ? "mk_s_rating" : ""].filter(Boolean); return say.length ? `<p class="mk-why">${say.map((k) => `<span class="mk-best">${o.icon("ui-check")}${esc(t(k))}</span>`).join("")}</p>` : ""; };
  const add = (x: MkListing): string => `<button type="button" class="${o.btn.secondary}" data-act="mk:add:${esc(x.id)}" aria-label="${esc(`${t("mk_add")}: ${x.name}`)}">${esc(t("mk_add"))}</button>`;
  const said = !h.asked.trim() ? "" : !read.terms.length ? noticeHtml(t, { level: "info", text: t("mk_h_lost"), how: t("mk_h_lost_how") })
    : `<section class="mk-help-out" role="status"><h2>${esc(t("mk_h_looked"))}</h2><ul class="mk-cats" data-order="fixed" data-why="most_used">${chips.join("")}</ul>${items.length ? `<p class="mk-note">${esc(t("suggested_by_assist"))}</p>` : ""}${r.mode === "over" ? noticeHtml(t, { level: "info", text: t("mk_h_over") }) : r.mode === "each" ? `<p>${esc(t("mk_h_each"))}</p>` : ""}${items.length ? `<ul class="mk-list" data-order="fixed" data-why="most_used">${items.map((x, i) => card(x, why(i) + add(x))).join("")}</ul>` : noticeHtml(t, { level: "info", text: t("mk_none"), how: t("mk_h_lost_how") })}</section>`;
  return `<h1>${esc(t("ask_assist_short"))}</h1>${box("mkH", t("mk_h_what"), t("mk_h_hint"), h.text, "h_text", "h_ask", t("mk_search"), o)}${said}${mhAgainHtml(h, w, past, o)}<p class="mk-note">${esc(t("mk_h_source"))}</p>`;
}
const CAN = ["same", "lower", "higher"], THEN: Record<string, string> = { same: "mk_t_same", lower: "mk_t_lower", higher: "mk_t_higher", out_of_stock: "mk_out" };
/** What of an earlier order can be bought today. */
export const mhLines = (p: McOrder, w: MhWorld) => p.lines.map((l) => { const x = w.listings.find((y) => y.id === l.id) ?? null; return { l, x, r: mkBuyAgain(l, x) }; });
/** The newest order that names what was asked, else the newest: shown first, then put in the basket on the person's yes, with Undo. */
export function mhPast(h: MhState, w: MhWorld, past: readonly McOrder[], o: MhLook): McOrder | null {
  const terms = h.asked.trim() ? mhRead(h, w, o).terms : []; return past.find((p) => terms.length && mkHelpReport(terms.join(" "), p.lines.map((l) => ({ listing: l.id, name: l.name })), [], {}).items.length) ?? past[0] ?? null;
}
function mhAgainHtml(h: MhState, w: MhWorld, past: readonly McOrder[], o: MhLook): string {
  const { t, esc } = o, p = mhPast(h, w, past, o); if (!p) return "";
  if (h.put) return noticeHtml(t, { level: "success", text: t("mk_added"), fix: { label: t("undo"), act: "mk:h_undo" } });
  if (!h.again) return `<button type="button" class="${o.btn.secondary}" data-act="mk:h_again">${o.icon("ui-sync")}<span>${esc(t("mk_again"))}</span></button>`;
  const rows = mhLines(p, w), can = rows.filter(({ r }) => CAN.includes(r.state));
  return `<section class="mk-box"><h2>${esc(t("mk_h_put"))}</h2><p class="mk-sub">${esc(t("mk_from_shop", { shop: w.shopName(p.shop) }))} · ${esc(p.when)}</p><ul class="mk-lines" data-order="fixed" data-why="time_size">${rows.map(({ l, r }) => `<li><span class="mk-lname">${esc(`${l.name} × ${o.num(l.qty)}`)}</span><span class="mk-sub">${esc(t(THEN[r.state] ?? "mk_t_gone"))}${CAN.includes(r.state) ? `<br>${esc(o.money(r.price!, l.currency))}` : ""}</span></li>`).join("")}</ul>
    ${can.length ? `<div class="mk-acts"><button type="button" class="${o.btn.primary}" data-act="mk:h_yes:${esc(p.order)}">${esc(t("mk_again_add"))}</button><button type="button" class="${o.btn.secondary}" data-act="mk:h_no">${esc(t("ppl_qa_not_now"))}</button></div>` : noticeHtml(t, { level: "info", text: t("mk_again_none") })}</section>`;
}
/** A question about one item: only the shop's own sentences, or that it does not say; and whether its size price is good. */
export function mhItemHtml(h: MhState, x: MkListing, w: MhWorld, o: MhLook): string {
  const { t, esc } = o, here = h.item === x.id, asked = here ? h.answered : "", v = mkHelpValue(x, w.listings), say = asked ? mkHelpSay(asked, x.text ?? "") : [];
  const out = !asked ? "" : say.length ? `<div role="status"><p class="mk-lname">${esc(t("mk_h_says"))}</p>${say.map((p) => `<blockquote class="mk-said" dir="auto">${esc(p)}</blockquote>`).join("")}</div>` : noticeHtml(t, { level: "info", text: t("mk_h_silent"), how: t("mk_h_silent_how") });
  return `<details class="mk-tools"${here ? " open" : ""}><summary>${esc(t("mk_h_item"))}</summary>${box("mkHq", t("mk_h_q"), t("mk_h_q_hint"), here ? h.question : "", `h_q:${esc(x.id)}`, `h_item:${esc(x.id)}`, t("mk_h_answer"), o)}${out}
    ${v ? `<p>${esc(t("mk_h_cheaper", { n: o.num(v.cheaper), m: o.num(v.of) }))}</p>` : ""}<p class="mk-note">${esc(t("mk_h_source"))}</p></details>`;
}
/** Reads the person's own words into the form: the problem when one fits best, and the items they name. Never sent here. */
export function mhFill(f: McForm, p: McOrder, now: number, o: MhLook): void {
  const kinds = mkProblemKinds(p.step, p.since, now), r = mkHelpReport(f.text, p.lines.map((l) => ({ listing: l.id, name: l.name })), kinds, Object.fromEntries(kinds.map((k) => [k, o.t(`mk_k_${k}`)])));
  if (r.kind) f.kind = r.kind; const only = p.lines.length === 1 ? [p.lines[0]!.id] : []; f.picked = r.items.length ? r.items : f.picked.length ? f.picked : only;
}
/** The button under the words of a report, and what it did. */
export const mhFillHtml = (h: MhState, f: McForm, o: MhLook): string => `<button type="button" class="${o.btn.secondary}" data-act="mk:h_fill">${o.icon("product-assist")}<span>${o.esc(o.t("mk_h_fill"))}</span></button>${!h.filled ? "" : f.kind || f.picked.length ? noticeHtml(o.t, { level: "info", text: o.t("mk_h_filled") }) : noticeHtml(o.t, { level: "info", text: o.t("mk_h_lost"), how: o.t("mk_what") })}`;
/** What a tap or typing in the helper does (without its "mk:"); false when it is not one of these. `baskets` is changed only on the person's yes. */
export function mhTap(h: MhState, act: string, baskets: Record<string, Record<string, number>>, w: MhWorld, past: readonly McOrder[]): boolean {
  const i = act.indexOf(":"), what = i < 0 ? act : act.slice(0, i), v = i < 0 ? "" : act.slice(i + 1);
  switch (what) {
    case "h_ask": h.asked = h.text; h.off = []; h.again = false; h.put = null; return true;
    case "h_off": h.off = [...h.off, v]; return true;
    case "h_item": h.answered = h.item === v ? h.question.trim() : ""; h.item = v; return true;
    case "h_again": h.again = true; return true;
    case "h_no": h.again = false; return true;
    case "h_yes": {
      const p = past.find((x) => x.order === v); if (!p) return true; h.put = { was: JSON.stringify(baskets), order: v }; h.again = false;
      for (const { l, x, r } of mhLines(p, w)) if (x && CAN.includes(r.state)) { const b = (baskets[x.shop] ??= {}); b[x.id] = Math.min(999, (b[x.id] ?? 0) + l.qty); }
      return true;
    }
    case "h_undo": { if (!h.put) return true; for (const k of Object.keys(baskets)) delete baskets[k]; Object.assign(baskets, JSON.parse(h.put.was)); h.put = null; return true; }
    default: return false;
  }
}
export function mhTyped(h: MhState, field: string, value: string): boolean {
  if (field === "h_text") { h.text = value; return true; }
  if (field.startsWith("h_q:")) { const id = field.slice(4); if (h.item !== id) { h.item = id; h.answered = ""; } h.question = value; return true; }
  return false;
}
