/** The shop's own gift cards and store credit, a reward and a company's bill, before a LynkMarket order is paid (rules: ts/src/marketpay.ts
 *  and ts/src/cart.ts caSplit). A card is used only when the order was received; the cloud (services/market_pay.py) decides.
 *  Words: web/market (prefix mko_p_). */
import { caSplit } from "./cart.js";
import { noticeHtml } from "./errorbox.js";
import { mpCompanyProblem, mpSpread } from "./marketpay.js";
import { rwOff } from "./rewardoff.js";
import type { RwTerms } from "./rewardoff.js";
import type { MwLook } from "./marketwishview.js";

export interface MpCard { id: string; held: number; /** The last four of its printed code. */ ends: string }
/** What this person has at a shop. `look` asks the cloud about a typed code: the card, or null when nothing is known or left. */
export interface MpShop { cards: readonly MpCard[]; /** Rewards of the shop's points programme: a thing it adds, or money off the goods. */ rewards: readonly ({ id: string; what: string } & RwTerms)[]; look: (code: string) => MpCard | null; /** What an order of these goods gives in the shop's points programme (services/market_pay.py would_give); null when it has none now. */ gives?: (goods: number) => { points: number; word?: string; member: boolean } | null; /** The person's own businesses that can take the order as an expense: never the shop, in the shop's currency. */ firms?: readonly { id: string; name: string; number?: string }[] }
export interface MpState { on: string[]; typed: string; found: MpCard[]; bad: boolean; reward: string; /** Their own yes to the shop's points programme; never ticked before. */ join?: boolean; company: boolean; /** The buyer's own business that takes the order as an expense, chosen here; send: they said so. */ books: string; send: boolean; name: string; number: string; tried: boolean }
export const mpStart = (): MpState => ({ on: [], typed: "", found: [], bad: false, reward: "", company: false, books: "", send: false, name: "", number: "", tried: false });

const mpAll = (x: MpShop | undefined, s: MpState): MpCard[] => [...(x?.cards ?? []), ...s.found.filter((c) => !x?.cards.some((y) => y.id === c.id))];
/** What the chosen cards pay, in the order they were chosen, and what is left. */
export function mpSplit(x: MpShop | undefined, s: MpState, total: number): { parts: { id: string; amount: number }[]; rest: number } {
  const all = mpAll(x, s); return caSplit(total, s.on.flatMap((i) => all.filter((c) => c.id === i))) ?? { parts: [], rest: total };
}
/** What the chosen reward takes off each line of these goods; nothing when the basket is smaller than it asks for. */
export function mpRewardOff(x: MpShop | undefined, s: MpState, values: readonly number[]): number[] { const r = x?.rewards.find((y) => y.id === s.reward); return r ? mpSpread(rwOff(r, values.reduce((a, b) => a + b, 0)).off ?? 0, values) : values.map(() => 0); }
export const mpBad = (s: MpState): "name" | "number" | null => (s.company ? mpCompanyProblem(s.name, s.number) : null);
const tick = (act: string, on: boolean, word: string, o: MwLook): string => `<label class="mk-tick"><input type="checkbox" data-act="toggle:mk:${act}"${on ? " checked" : ""}><span>${o.esc(word)}</span></label>`;

/** The points of this order, said before paying, and joining with one tick of their own. */
function mpPoints(x: MpShop | undefined, s: MpState, o: MwLook, goods: number): string {
  const { t, esc } = o, g = goods > 0 ? x?.gives?.(goods) : null; if (!g || !g.points) return ""; const what = g.word ? `${g.word}: ${g.points}` : t("mko_p_pts", { n: g.points });
  return `<p class="mk-note"><strong>${esc(t("mko_p_gives", { what }))}</strong></p>${g.member ? "" : `${tick("p_join", !!s.join, t("mko_p_join"), o)}<p class="mk-note">${esc(t("mko_p_join_how"))}</p>`}`;
}
export function mpHtml(x: MpShop | undefined, s: MpState, cur: string, o: MwLook, online: boolean, goods = 0, /** the goods before the reward */ before = goods): string {
  const { t, esc } = o, all = mpAll(x, s), bad = s.tried ? mpBad(s) : null, off = online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
  const cards = `<details class="mk-tools"${all.length || s.typed || s.bad ? " open" : ""}><summary>${esc(t("mko_p_cards"))}</summary><div class="mk-wish">${all.map((c) => tick(`p_card:${esc(c.id)}`, s.on.includes(c.id), t("mko_p_card", { ends: c.ends, amount: o.money(c.held, cur) }), o)).join("")}
    <div class="mk-find mk-codebox"><label for="mkCard">${esc(t("mko_p_code"))}</label><div class="mk-findrow"><input id="mkCard" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" placeholder="7F3A-90BC-12DE" value="${esc(s.typed)}" data-in="mk:p_code"><button type="button" class="${o.btn.secondary}" data-act="mk:p_use"${off}>${esc(t("mko_p_use"))}</button></div></div>
    ${s.bad ? noticeHtml(t, { level: "error", text: t("mko_p_unknown"), field: "mkCard", how: t("fd_type_again") }) : ""}<p class="mk-note">${esc(t("mko_p_held"))}</p></div></details>`;
  const now = x?.rewards.find((r) => r.id === s.reward), small = now?.basket && before < now.basket ? now.basket : 0;
  const rewards = x?.rewards.length ? `<label class="mk-find" for="mkReward"><span>${esc(t("mko_p_reward"))}</span><select id="mkReward" data-in="mk:p_reward" data-order="fixed" data-why="most_used"><option value="">–</option>${x.rewards.map((r) => `<option value="${esc(r.id)}"${r.id === s.reward ? " selected" : ""}>${esc([r.what, ...(r.kind === "amount" ? [t("mko_p_off", { money: o.money(r.off!, cur) })] : r.kind === "percent" ? [t("mko_p_pct", { n: new Intl.NumberFormat(o.lang, { style: "percent", maximumFractionDigits: 2 }).format(r.bp! / 10_000), money: o.money(r.most!, cur) })] : [])].join(" · "))}</option>`).join("")}</select></label>${small ? noticeHtml(t, { level: "warning", text: t("mko_p_small", { money: o.money(small, cur) }), how: t("mko_p_small_how") }) : ""}` : "";
  const firms = x?.firms ?? [], firm = firms.find((f) => f.id === s.books);
  const company = `${tick("p_company", s.company, t("mko_p_company"), o)}${s.company ? `${firms.length ? `<label class="mk-find" for="mkOwn"><span>${esc(t("mko_p_own"))}</span><select id="mkOwn" data-in="mk:p_own" data-order="alpha"><option value="" data-place="first">–</option>${firms.map((f) => `<option value="${esc(f.id)}"${f === firm ? " selected" : ""}>${esc(f.name)}</option>`).join("")}</select></label>` : ""}<div class="mk-find"><label for="mkFirm">${esc(t("mko_p_name"))}</label><input id="mkFirm" type="text" autocomplete="organization" dir="auto" data-must placeholder="${esc(t("hint_shop"))}" value="${esc(s.name)}" data-in="mk:p_name"></div>${bad === "name" ? noticeHtml(t, { level: "error", text: t("mk_need"), field: "mkFirm", how: t("mko_p_e_name") }) : ""}
    <div class="mk-find"><label for="mkFirmNo">${esc(t("mko_p_number"))}</label><input id="mkFirmNo" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" placeholder="P051234567X" value="${esc(s.number)}" data-in="mk:p_number"></div>${bad === "number" ? noticeHtml(t, { level: "error", text: t("mko_p_e_number"), field: "mkFirmNo", how: t("fd_type_again") }) : ""}<p class="mk-note">${esc(t("mko_p_later"))}</p>${firm ? `${tick("p_send", s.send, t("mko_p_exp", { name: firm.name }), o)}<p class="mk-note">${esc(t("mko_p_exp_how"))}</p>` : ""}` : ""}`;
  return `${cards}<div class="mk-wish">${rewards}${mpPoints(x, s, o, goods)}${company}</div>`;
}
/** Under the full amount: what the cards pay and what is left. */
export function mpSumsHtml(total: number, rest: number, cur: string, o: MwLook): string {
  const { t, esc } = o; return rest === total ? "" : `<dl class="mk-sums"><div class="mk-save"><dt>${esc(t("mko_p_paid"))}</dt><dd>${esc(o.money(rest - total, cur))}</dd></div><div class="mk-total"><dt>${esc(t("mko_p_left"))}</dt><dd>${esc(o.money(rest, cur))}</dd></div></dl>`;
}
/** What a tap does (without its "mk:"); false when it is not one of these. */
export function mpTap(s: MpState, what: string, v: string, x: MpShop | undefined, online: boolean): boolean {
  if (what === "p_card") s.on = s.on.includes(v) ? s.on.filter((i) => i !== v) : [...s.on, v];
  else if (what === "p_company") { s.company = !s.company; s.tried = false; }
  else if (what === "p_join") s.join = !s.join;
  else if (what === "p_send") s.send = !s.send;
  else if (what === "p_use") { if (!online || !s.typed.trim()) return true; const c = x?.look(s.typed.toUpperCase().replace(/[^A-Z0-9]/g, "")) ?? null; s.bad = !c; if (c) { if (!mpAll(x, s).some((y) => y.id === c.id)) s.found = [...s.found, c]; if (!s.on.includes(c.id)) s.on = [...s.on, c.id]; s.typed = ""; } }
  else return false; return true;
}
/** Typing keeps the words; null: not one of these. */
export function mpInput(s: MpState, field: string, v: string, x?: MpShop): boolean | null {
  if (field === "p_code") s.typed = v.slice(0, 40); else if (field === "p_name") s.name = v; else if (field === "p_number") s.number = v; else if (field === "p_own") { s.books = v; s.send = false; const f = x?.firms?.find((y) => y.id === v); if (f) { s.name = f.name; s.number = f.number ?? ""; } return true; } else if (field === "p_reward") { s.reward = v; return true; } else return null; return false;
}
