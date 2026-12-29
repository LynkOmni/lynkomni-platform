/** The shop's own gift cards and store credit, a reward and a company's bill, before a LynkMarket order is paid (rules: ts/src/marketpay.ts
 *  and ts/src/cart.ts caSplit). A card is used only when the order was received; the cloud (services/market_pay.py) decides.
 *  Words: web/market (prefix mko_p_). */
import { caSplit } from "./cart.js";
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import { mpCompanyProblem } from "./marketpay.js";
import type { MwLook } from "./marketwishview.js";

export interface MpCard { id: string; held: number; /** The last four of its printed code. */ ends: string }
/** What this person has at a shop. `look` asks the cloud about a typed code: the card, or null when nothing is known or left. */
export interface MpShop { cards: readonly MpCard[]; rewards: readonly { id: string; what: string }[]; look: (code: string) => MpCard | null }
export interface MpState { on: string[]; typed: string; found: MpCard[]; bad: boolean; reward: string; company: boolean; name: string; number: string; tried: boolean }
export const mpStart = (): MpState => ({ on: [], typed: "", found: [], bad: false, reward: "", company: false, name: "", number: "", tried: false });

const mpAll = (x: MpShop | undefined, s: MpState): MpCard[] => [...(x?.cards ?? []), ...s.found.filter((c) => !x?.cards.some((y) => y.id === c.id))];
/** What the chosen cards pay, in the order they were chosen, and what is left. */
export function mpSplit(x: MpShop | undefined, s: MpState, total: number): { parts: { id: string; amount: number }[]; rest: number } {
  const all = mpAll(x, s); return caSplit(total, s.on.flatMap((i) => all.filter((c) => c.id === i))) ?? { parts: [], rest: total };
}
export const mpBad = (s: MpState): "name" | "number" | null => (s.company ? mpCompanyProblem(s.name, s.number) : null);
const tick = (act: string, on: boolean, word: string, o: MwLook): string => `<label class="mk-tick"><input type="checkbox" data-act="toggle:mk:${act}"${on ? " checked" : ""}><span>${o.esc(word)}</span></label>`;

export function mpHtml(x: MpShop | undefined, s: MpState, cur: string, o: MwLook, online: boolean): string {
  const { t, esc } = o, all = mpAll(x, s), bad = s.tried ? mpBad(s) : null, off = online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
  const cards = `<details class="mk-tools"${all.length || s.typed || s.bad ? " open" : ""}><summary>${esc(t("mko_p_cards"))}</summary><div class="mk-wish">${all.map((c) => tick(`p_card:${esc(c.id)}`, s.on.includes(c.id), t("mko_p_card", { ends: c.ends, amount: o.money(c.held, cur) }), o)).join("")}
    <div class="mk-find mk-codebox"><label for="mkCard">${esc(t("mko_p_code"))}</label><div class="mk-findrow"><input id="mkCard" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" maxlength="20" placeholder="7F3A-90BC-12DE" value="${esc(s.typed)}" data-in="mk:p_code"><button type="button" class="${o.btn.secondary}" data-act="mk:p_use"${off}>${esc(t("mko_p_use"))}</button></div></div>
    ${s.bad ? noticeHtml(t, { level: "error", text: t("mko_p_unknown"), field: "mkCard", how: t("fd_type_again") }) : ""}<p class="mk-note">${esc(t("mko_p_held"))}</p></div></details>`;
  const rewards = x?.rewards.length ? `<label class="mk-find" for="mkReward"><span>${esc(t("mko_p_reward"))}</span><select id="mkReward" data-in="mk:p_reward" data-order="fixed" data-why="most_used"><option value="">–</option>${x.rewards.map((r) => `<option value="${esc(r.id)}"${r.id === s.reward ? " selected" : ""}>${esc(r.what)}</option>`).join("")}</select></label>` : "";
  const company = `${tick("p_company", s.company, t("mko_p_company"), o)}${s.company ? `<div class="mk-find"><label for="mkFirm">${esc(t("mko_p_name"))}</label><input id="mkFirm" type="text" autocomplete="organization" dir="auto" data-must maxlength="${MARKET.paying.company.longest_name}" placeholder="${esc(t("hint_shop"))}" value="${esc(s.name)}" data-in="mk:p_name"></div>${bad === "name" ? noticeHtml(t, { level: "error", text: t("mk_need"), field: "mkFirm", how: t("mko_p_e_name") }) : ""}
    <div class="mk-find"><label for="mkFirmNo">${esc(t("mko_p_number"))}</label><input id="mkFirmNo" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" maxlength="${MARKET.paying.company.longest_number}" placeholder="P051234567X" value="${esc(s.number)}" data-in="mk:p_number"></div>${bad === "number" ? noticeHtml(t, { level: "error", text: t("mko_p_e_number"), field: "mkFirmNo", how: t("fd_type_again") }) : ""}<p class="mk-note">${esc(t("mko_p_later"))}</p>` : ""}`;
  return `${cards}<div class="mk-wish">${rewards}${company}</div>`;
}
/** Under the full amount: what the cards pay and what is left. */
export function mpSumsHtml(total: number, rest: number, cur: string, o: MwLook): string {
  const { t, esc } = o; return rest === total ? "" : `<dl class="mk-sums"><div class="mk-save"><dt>${esc(t("mko_p_paid"))}</dt><dd>${esc(o.money(rest - total, cur))}</dd></div><div class="mk-total"><dt>${esc(t("mko_p_left"))}</dt><dd>${esc(o.money(rest, cur))}</dd></div></dl>`;
}
/** What a tap does (without its "mk:"); false when it is not one of these. */
export function mpTap(s: MpState, what: string, v: string, x: MpShop | undefined, online: boolean): boolean {
  if (what === "p_card") s.on = s.on.includes(v) ? s.on.filter((i) => i !== v) : [...s.on, v];
  else if (what === "p_company") { s.company = !s.company; s.tried = false; }
  else if (what === "p_use") { if (!online || !s.typed.trim()) return true; const c = x?.look(s.typed.toUpperCase().replace(/[^A-Z0-9]/g, "")) ?? null; s.bad = !c; if (c) { if (!mpAll(x, s).some((y) => y.id === c.id)) s.found = [...s.found, c]; if (!s.on.includes(c.id)) s.on = [...s.on, c.id]; s.typed = ""; } }
  else return false; return true;
}
/** Typing keeps the words; null: not one of these. */
export function mpInput(s: MpState, field: string, v: string): boolean | null {
  if (field === "p_code") s.typed = v; else if (field === "p_name") s.name = v; else if (field === "p_number") s.number = v; else if (field === "p_reward") { s.reward = v; return true; } else return null; return false;
}
