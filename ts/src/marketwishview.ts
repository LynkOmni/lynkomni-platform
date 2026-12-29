/** What a buyer adds before paying and changes after (rules: ts/src/markettimes.ts): a day and time the shop offers, a gift with their own
 *  words and no price, a note for the shop, the days a shop is away, and changing an order until the shop accepts it. The cloud
 *  (services/market_wishes.py) decides. Words: web/market (prefix mko_w_). */
import { copyFieldHtml } from "./copyfield.js";
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import { miBackOn, miSlots, miWeekday } from "./markettimes.js";
import { adOpenAt, type AdOpen } from "./openhours.js";
import type { MiAway, MiSlot, MiTimes } from "./markettimes.js";

export interface MwLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number, digits?: number) => string; money: (minor: number, currency: string) => string; lang: string; btn: { primary: string; secondary: string } }
/** What a shop said of its times, with how many orders each time has already, and the shop's own clock now. */
export interface MwShop { times?: MiTimes | null; away?: MiAway | null; wrap?: number | null; taken?: Record<string, number>; day: number; minute: number; /** When somebody is at the address it goes to; null: at any time. */ there?: AdOpen | null }
export interface MwState { slot: string; gift: boolean; words: string; wrap: boolean; note: string }
/** What an order keeps of it. */
export interface MwKept { slot?: MiSlot | null; gift?: { words: string; wrap: boolean } | null; note?: string; wrap?: number; link?: string; /** Paid with cards of the shop. */ cards?: number; reward?: string; /** Who the bill is for, and its number once it exists. */ firm?: { name: string; number: string; bill?: string; /** The buyer's own business it went to as an expense, and what came back after it was approved there. */ sent?: string; over?: number; currency?: string } | null }
export const mwStart = (): MwState => ({ slot: "", gift: false, words: "", wrap: false, note: "" });

export const mwDay = (day: number, lang: string, long = false): string => new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", ...(long ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(day * 86_400_000));
const mwTime = (min: number, lang: string): string => new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(min * 60_000));
export const mwSlot = (s: MiSlot, lang: string): string => `${mwDay(s[0], lang)}, ${mwTime(s[1], lang)} – ${mwTime(s[2], lang)}`;
export const mwSlots = (x: MwShop | undefined): MiSlot[] => (x ? miSlots(x.times, x.away, x.day, x.minute, x.taken).filter((s) => adOpenAt(x.there, miWeekday(s[0]), s[1], s[2])) : []);
export const mwChosen = (x: MwShop | undefined, s: MwState): MiSlot | null => mwSlots(x).find((y) => `${y[0]}:${y[1]}` === s.slot) ?? null;
/** The day the shop is back, when it takes no order for now. */
export const mwAway = (x: MwShop | undefined): number | null => (x ? miBackOn(x.away, x.day) : null);
export const mwWrap = (x: MwShop | undefined, s: MwState): number => (s.gift && s.wrap ? x?.wrap ?? 0 : 0);
export const mwAwayHtml = (x: MwShop | undefined, o: MwLook): string => { const d = mwAway(x); return d === null ? "" : noticeHtml(o.t, { level: "info", text: o.t("mko_w_away", { date: mwDay(d, o.lang, true) }) }); };

/** Two choices: the day, then a time of that day. As soon as possible stays first while the shop is there. */
export function mwWhenHtml(x: MwShop | undefined, s: MwState, o: MwLook): string {
  const all = mwSlots(x), { t, esc } = o; if (!all.length && !(x?.there && mwSlots({ ...x, there: null }).length)) return ""; const away = mwAway(x) !== null, on = mwChosen(x, s), days = [...new Set(all.map((y) => y[0]))], day = on?.[0] ?? null;
  return `<div class="mk-grid mk-when" role="group" aria-label="${esc(t("mko_w_when"))}"><label><span>${esc(t("mko_w_when"))}</span><select data-in="mk:w_day" data-order="fixed" data-why="time_size"${away ? " data-must" : ""}><option value=""${on ? "" : " selected"}>${esc(away ? "–" : t("mko_w_soon"))}</option>${days.map((d) => `<option value="${d}"${d === day ? " selected" : ""}>${esc(mwDay(d, o.lang))}</option>`).join("")}</select></label>
    ${day === null ? "" : `<label><span>${esc(t("mko_w_time"))}</span><select data-in="mk:w_slot" data-order="fixed" data-why="time_size">${all.filter((y) => y[0] === day).map((y) => `<option value="${y[0]}:${y[1]}"${y === on ? " selected" : ""}>${esc(`${mwTime(y[1], o.lang)} – ${mwTime(y[2], o.lang)}`)}</option>`).join("")}</select></label>`}</div>${x?.there ? `<p class="mk-note">${esc(t("mko_w_there"))}</p>` : ""}`;
}
const mwBox = (id: string, label: string, eg: string, value: string, field: string, most: number, o: MwLook): string => `<div class="mk-find"><label for="${id}">${o.esc(o.t(label))}</label><textarea id="${id}" rows="2" maxlength="${most}" dir="auto" placeholder="${o.esc(o.t(eg))}" data-in="mk:${field}">${o.esc(value)}</textarea></div>`;
export function mwGiftHtml(x: MwShop | undefined, s: MwState, cur: string, o: MwLook): string {
  const { t, esc } = o;
  return `<div class="mk-wish"><label class="mk-tick"><input type="checkbox" data-act="toggle:mk:w_gift"${s.gift ? " checked" : ""}><span>${esc(t("mko_w_gift"))}</span></label>${s.gift ? `${mwBox("mkGift", "mko_w_words", "mko_w_words_eg", s.words, "w_words", MARKET.wishes.gift_longest, o)}${x?.wrap === undefined || x.wrap === null ? "" : `<label class="mk-tick"><input type="checkbox" data-act="toggle:mk:w_wrap"${s.wrap ? " checked" : ""}><span>${esc(`${t("mko_w_wrap")}: ${x.wrap ? o.money(x.wrap, cur) : t("mk_free")}`)}</span></label>`}<p class="mk-note">${esc(t("mko_w_gift_how"))}</p>` : ""}
    ${mwBox("mkNote", "mko_w_note", "mko_w_note_eg", s.note, "w_note", MARKET.wishes.note_longest, o)}<p class="mk-note">${esc(t("mko_w_note_how"))}</p></div>`;
}
/** What an order keeps of its wishes, for the buyer. */
export function mwKeptHtml(k: MwKept | undefined, o: MwLook): string {
  if (!k) return ""; const { t, esc } = o, row = (a: string, b: string): string => (b ? `<div><dt>${esc(a)}</dt><dd dir="auto">${esc(b)}</dd></div>` : "");
  const rows = `${k.slot ? row(t("mko_w_chosen"), mwSlot(k.slot, o.lang)) : ""}${k.gift ? row(t("mko_w_gift"), k.gift.words || t("mko_w_gift_how")) : ""}${row(t("mko_w_note"), k.note ?? "")}${row(t("mko_p_reward"), k.reward ?? "")}${k.firm ? row(t("mko_p_for"), [k.firm.name, k.firm.number].filter(Boolean).join(" · ")) + (k.firm.bill ? row(t("mko_p_bill"), k.firm.bill) : "") + row(t("mko_p_exp_in"), k.firm.sent ?? "") : ""}`; return rows ? `<dl class="mk-sums mk-kept">${rows}</dl>${k.firm?.over && k.firm.currency ? noticeHtml(t, { level: "info", text: t("mko_p_over", { amount: o.money(k.firm.over, k.firm.currency) }) }) : ""}` : "";
}
/** A link of the receiver's own: when it comes, never what it is or what it cost. */
export const mwOtherHtml = (k: MwKept | undefined, off: string, o: MwLook): string => `<details class="mk-tools"${k?.link ? " open" : ""}><summary>${o.esc(o.t("mko_w_other"))}</summary><p>${o.esc(o.t("mko_w_other_how"))}</p>${k?.link ? copyFieldHtml(o.t, { name: o.t("mko_w_link"), value: k.link, ltr: true }) : `<button type="button" class="${o.btn.secondary}" data-act="mk:w_link"${off}>${o.esc(o.t("mko_w_link"))}</button>`}</details>`;
/** What a tap does (without its "mk:"); false when it is not one of these. */
export function mwTap(s: MwState, what: string): boolean { if (what === "w_gift") s.gift = !s.gift; else if (what === "w_wrap") s.wrap = !s.wrap; else return false; return true; }
/** Typing keeps the words; choosing a day takes its first time. Null: not one of these. */
export function mwInput(s: MwState, field: string, v: string, x: MwShop | undefined): boolean | null {
  if (field === "w_words") { s.words = v; return false; } if (field === "w_note") { s.note = v; return false; } if (field === "w_slot") { s.slot = v; return true; }
  if (field === "w_day") { const f = mwSlots(x).find((y) => String(y[0]) === v); s.slot = f ? `${f[0]}:${f[1]}` : ""; return true; } return null;
}
