/** LynkExchange on a person's own phone (EXCHANGE UPDATE, master blueprint section 65; the rules are ts/src/xclive.ts and
 *  xcratelive.ts): send or change, rates, my payments and my protection. The first price shown is the full price; nothing is sent
 *  offline, and only the partner's answer moves a payment on. Words live in web/exchange (xc_). Acts: xc:<what>. */
import { noticeHtml } from "./errorbox.js";
import { EXCHANGE_RULES } from "./exchange.generated.js";
import { xcUnit } from "./exchange.js";
import { outLinkHtml } from "./outlink.js";
import { xbBoardView } from "./xcboard.js";
import { xpHtml } from "./xcpartner.js";
import type { LiveExchange, XcOrder, XcQuote, XcRes, XcWay } from "./xclive.js";

export const XV_TABS = ["send", "rates", "orders", "safe"] as const;
export type XvTab = (typeof XV_TABS)[number];
export interface XvState { tab: XvTab; side: "have" | "want"; amount: string; to: string; way: XcWay | ""; quote: string; why: boolean; about: boolean; shop: string; coin: string; risk: boolean; payee: string; adding: boolean; name: string; account: string; msg: string; how: string; good: string; target: string; word: string; each: string; day: string; open: string; practice: boolean; ways: XcQuote[] }
export const xvFresh = (to: string): XvState => ({ tab: "send", side: "have", amount: "", to, way: "", quote: "", why: false, about: false, shop: "", coin: "", risk: false, payee: "", adding: false, name: "", account: "", msg: "", how: "", good: "", target: "", word: "", each: "", day: "", open: "", practice: false, ways: [] });
export interface XvLook {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; money: (n: number, cur: string) => string; clock: (s: number) => string; date: (s: number) => string;
  num: (n: string) => string; days: (n: number) => string; online: boolean; me: string; from: string; tos: readonly { cur: string; country: string }[]; decimals: (cur: string) => number; parse: (text: string, cur: string) => number | null; curName: (cur: string) => string; source: (name: string) => string; adult: boolean; land: string;
}
const XV_ICON: Record<XvTab, string> = { send: "ui-transfer", rates: "ui-chart", orders: "ui-receipt", safe: "ui-lock" };
const XV_WAY: Record<XcWay, string> = { bank: "method_bank_transfer", mobile_money: "method_mobile_money", counter: "xc_counter" };
const xvWhen = (L: XvLook, s: number): string => (s < 5_400 ? L.t("xc_in_min", { n: L.num(String(Math.max(1, Math.round(s / 60)))) }) : L.t("xc_in_h", { n: L.num(String(Math.round(s / 3_600))) }));
const xvBtn = (L: XvLook, act: string, word: string, main = false, off = false, vars?: Record<string, string | number>): string => `<button type="button" class="${main ? "primary" : "ghost"}" data-act="xc:${act}"${off ? ` disabled data-why="${L.esc(L.t("fd_go_online"))}"` : ""}>${L.esc(L.t(word, vars))}</button>`;
const xvDaysBtn = (L: XvLook, n: number): string => `<button type="button" class="ghost" data-act="xc:pause:${n}"${L.online ? "" : ` disabled data-why="${L.esc(L.t("fd_go_online"))}"`}>${L.esc(L.days(n))}</button>`;
const xvField = (L: XvLook, id: string, key: keyof XvState, label: string, value: string, hint: string, extra = ""): string => `<label class="xv-f" for="${id}"><span>${L.esc(label)}</span><input id="${id}" data-in="xc:${key}" value="${L.esc(value)}" placeholder="${L.esc(hint)}" autocomplete="off" ${extra}></label>`;
const xvTold = (S: XvState, L: XvLook, field = ""): string => (S.msg ? noticeHtml(L.t, { level: "error", text: S.msg, how: S.how || L.t("fd_check_retry"), ...(field ? { field } : {}) }) : S.good ? noticeHtml(L.t, { level: "success", text: S.good }) : "");
/** "1 USD = 605.123 XAF" from a fraction of minor units: worked in whole numbers, cut to four digits after the point. */
export const xvUnit = (rate: readonly [number, number], from: string, to: string, L: Pick<XvLook, "decimals" | "num">): string => L.num(xcUnit(rate, L.decimals(from), L.decimals(to)));
const xvLine = (L: XvLook, rate: readonly [number, number], a: string, b: string): string => `<bdi dir="ltr">1 ${L.esc(a)} = ${xvUnit(rate, a, b, L)} ${L.esc(b)}</bdi>`;

const xvNeed = (P: LiveExchange["partners"][number], q: XcQuote): { least: number; most: number; cur: string } | null => { const n = P.needs(q.country, q.purpose); return n && { least: n.least, most: n.most, cur: q.from }; };
export const xvQuote = (X: LiveExchange, S: XvState): XcQuote | undefined => X.quotes.find((q) => q.id === S.quote);
function sendTab(X: LiveExchange, S: XvState, L: XvLook): string {
  const t = L.t, q = xvQuote(X, S), live = !!q && X.now() < q.until, own = X.payees.filter((p) => !p.stopped && p.currency === S.to), pick = own.find((p) => p.id === S.payee), cur = S.side === "have" ? L.from : S.to, out: string[] = [], closed = !S.practice && !X.partners.some((p) => X.open(p));
  if (X.now() < X.paused) out.push(noticeHtml(t, { level: "warning", text: t("xc_paused", { time: `${L.date(X.paused)}, ${L.clock(X.paused)}` }) }));
  out.push(`<section class="xv-card"><div class="xv-two" role="group">${(["have", "want"] as const).map((k) => `<button type="button" class="ghost" aria-pressed="${S.side === k}" data-act="xc:side:${k}">${L.esc(t(`xc_${k}`))}</button>`).join("")}</div>
    ${xvField(L, "xvAmount", "amount", `${t("xc_amount")} (${cur})`, S.amount, L.num("250"), `inputmode="decimal" dir="ltr"`)}
    <label class="xv-f" for="xvTo"><span>${L.esc(t("xc_in"))}</span><select id="xvTo" data-in="xc:to" data-own-from="none">${L.tos.map((c) => `<option value="${L.esc(c.cur)}"${c.cur === S.to ? " selected" : ""}>${L.esc(L.curName(c.cur))}</option>`).join("")}</select></label>
    ${closed ? noticeHtml(t, { level: "info", text: t("coming_soon") }) + xvBtn(L, "practice", "xc_try") : xvBtn(L, "price", q ? "xc_new" : "xc_see", !live, !L.online)}</section>`);
  if (q) {
    const P = X.partners.find((p) => p.id === q.partner)!, ways = S.ways, w = X.whyThis(q);
    out.push(`<section class="xv-card" id="xvPrice"><p class="xv-big">${L.esc(t("xc_arrives", { amount: L.money(q.to_amount, q.to) }))}</p><p>${L.esc(t("xc_have"))}: <strong>${L.esc(L.money(q.amount, q.from))}</strong></p>
      <p class="sub" role="timer" id="xvLeft">${L.esc(live ? t("xc_holds", { n: L.num(String(q.until - X.now())) }) : t("xc_over"))}</p>
      ${ways.length > 1 ? `<div class="xv-ways" role="group" data-order="fixed" data-why="time_size">${ways.map((k) => `<button type="button" class="ghost" aria-pressed="${k.way === q.way}" data-act="xc:way:${k.way}"><strong>${L.esc(t(XV_WAY[k.way]))}</strong><span>${L.esc(L.money(k.to_amount, k.to))}</span><span class="sub">${L.esc(xvWhen(L, k.arrives_s))}</span></button>`).join("")}</div>` : ""}
      <button type="button" class="xv-link" aria-expanded="${S.why}" data-act="xc:why">${L.esc(t("xc_why"))}</button>
      ${S.why ? `<dl class="xv-why"><div><dt>${L.esc(t("xc_w_mid"))}</dt><dd>${L.esc(L.money(w.at_mid, q.to))}</dd></div><div><dt>${L.esc(t("xc_w_part"))}</dt><dd>${L.esc(L.money(-w.part, q.to))}</dd></div>${w.way ? `<div><dt>${L.esc(t("xc_w_way"))}</dt><dd>${L.esc(L.money(-w.way, q.to))}</dd></div>` : ""}<div><dt>${L.esc(t("xc_w_partner"))}</dt><dd>${L.esc(L.money(-w.partner, q.to))}</dd></div><div class="xv-sum"><dt>${L.esc(t("xc_sum"))}</dt><dd>${L.esc(L.money(w.arrives, q.to))}</dd></div></dl>` : ""}
      <p class="sub">${L.esc(t("xc_w_full"))}</p></section>
      <section class="xv-card"><h3>${L.esc(t("xc_who"))}</h3>${own.length ? `<div class="xv-list" role="radiogroup" aria-label="${L.esc(t("xc_who"))}" data-order="fixed" data-why="most_used">${own.map((p) => { const waits = X.now() < p.ready; return `<div class="xv-row"><button type="button" role="radio" class="ghost xv-pick" aria-checked="${S.payee === p.id}" data-act="xc:pick:${p.id}"${waits ? " disabled" : ""}><strong>${L.esc(p.own ? t("xc_own") : p.name)}</strong>${waits ? `<span class="sub">${L.esc(t("xc_wait", { name: p.name, time: `${L.date(p.ready)}, ${L.clock(p.ready)}` }))}</span>` : ""}</button>${waits ? xvBtn(L, `notme:${p.id}`, "xc_not_me") : ""}</div>`; }).join("")}</div>` : ""}
      ${S.adding ? `${xvField(L, "xvName", "name", t("ppl_at_name"), S.name, "Esi Owusu", "")}${xvField(L, "xvAcc", "account", t("xc_account"), S.account, "0123 4567 8901", `dir="ltr"`)}<div class="xv-two">${xvBtn(L, "save", "save", true, !L.online)}${xvBtn(L, "noadd", "cancel")}</div>` : xvBtn(L, "add", "xc_add")}</section>
      <section class="xv-card"><p>${L.esc(t("xc_partner", { name: P.page.name }))}</p>${S.about ? "" : `<p class="sub">${L.esc(t("xc_licence", { n: P.page.licence }))}${P.page.regulator ? ` · ${L.esc(P.page.regulator)}` : ""}</p><p class="sub">${L.esc(t("xc_kept"))}</p>`}<button type="button" class="xv-link" aria-expanded="${S.about}" data-act="xc:about">${L.esc(t("xp_about"))}</button>${S.about ? xpHtml(P.page, xvNeed(P, q), L) : ""}
      ${pick ? xvTwice(X, q, pick.id, pick.name, L) : ""}<button type="button" class="primary" data-act="xc:go"${pick && live && L.online ? "" : ` disabled data-why="${L.esc(!L.online ? t("fd_go_online") : !live ? t("xc_over") : t("xc_who"))}"`}>${L.esc(t("xc_send_now", { amount: L.money(q.amount, q.from) }))}</button></section>`);
  }
  return xvTold(S, L, S.adding ? "xvName" : "xvAmount") + out.join("");
}
/** The same amount to the same person lately: shown before paying, never a refusal. */
function xvTwice(X: LiveExchange, q: XcQuote, payee: string, name: string, L: XvLook): string { const o = X.orders.filter((k) => !k.practice && k.payee === payee && k.amount === q.amount && k.from === q.from && X.now() - k.t < 30 * 86_400 && !["cancelled", "failed", "refunded"].includes(k.state)).at(-1); return o ? noticeHtml(L.t, { level: "warning", text: L.t("xc_twice", { name, date: L.date(o.t) }) }) : ""; }

function ratesTab(X: LiveExchange, S: XvState, L: XvLook): string {
  const t = L.t, R = X.rates, r = R.rate(L.from, S.to), mine = R.alerts.filter((a) => a.who === L.me && !a.ended), sellers = r ? R.compare(L.from, S.to, 100 * 10 ** L.decimals(L.from), L.tos.find((c) => c.cur === S.to)!.country) : [];
  return `${xvTold(S, L, "xvTarget")}${mine.filter((a) => a.told.length).map((a) => { const [x, y] = a.pair.split("-") as [string, string]; return noticeHtml(t, { level: "info", text: t("xc_alert_hit", { a: x, b: y, n: xvUnit(a.target, x, y, L) }) }); }).join("")}${r?.old ? noticeHtml(t, { level: "warning", text: t("xc_old") }) : ""}<section class="xv-card">${L.tos.map((c) => { const k = R.rate(L.from, c.cur); return k ? `<div class="xv-row"><div><strong>${xvLine(L, k.rate, L.from, c.cur)}</strong><span class="sub">${L.esc(t("xc_source", { source: L.source(k.source), time: `${L.date(k.t)}, ${L.clock(k.t)}` }))}</span></div></div>` : ""; }).join("")}</section>
    <section class="xv-card"><label class="xv-f" for="xvTo"><span>${L.esc(t("xc_in"))}</span><select id="xvTo" data-in="xc:to" data-own-from="none">${L.tos.map((c) => `<option value="${L.esc(c.cur)}"${c.cur === S.to ? " selected" : ""}>${L.esc(L.curName(c.cur))}</option>`).join("")}</select></label>${xvField(L, "xvTarget", "target", t("xc_alert", { a: L.from, b: S.to }), S.target, r ? xvUnit([r.rate[0] * 11, r.rate[1] * 10], L.from, S.to, L) : "", `inputmode="decimal" dir="ltr"`)}${xvBtn(L, "alert", "xc_alert_do", true, !L.online)}
    ${mine.map((a) => { const [x, y] = a.pair.split("-") as [string, string], n = xvUnit(a.target, x, y, L); return `<div class="xv-row"><div><span${a.told.length ? ` role="status"` : ""}>${L.esc(t(a.told.length ? "xc_alert_hit" : "xc_alert_on", { a: x, b: y, n }))}</span></div>${xvBtn(L, `noalert:${a.id}`, "xc_remove")}</div>`; }).join("")}</section>
    ${sellers.length ? `<section class="xv-card"><h3>${L.esc(t("xc_sellers"))}</h3><p class="sub">${L.esc(t("xc_have"))}: ${L.esc(L.money(100 * 10 ** L.decimals(L.from), L.from))}</p>${sellers.map((s) => `<div class="xv-row"><div><button type="button" class="xv-link" aria-expanded="${S.shop === s.seller}" data-act="xc:shop:${s.seller}">${L.esc(R.sellers.find((k) => k.id === s.seller)!.name)}</button>${s.counter ? `<span class="sub">${L.esc(t("xc_counter"))}</span>` : ""}</div><div class="xv-end"><strong>${L.esc(L.money(s.arrives, S.to))}</strong>${s.behind ? `<span class="sub">${L.esc(t("xc_behind", { amount: L.money(s.behind, S.to) }))}</span>` : ""}</div></div>${S.shop === s.seller ? xbBoardView(R, s.seller, R.sellers.find((k) => k.id === s.seller)!.home, { ...L, name: () => "" }, 0, 99) : ""}`).join("")}</section>` : ""}
    ${coinsHtml(X, S, L)}`;
}
/** Crypto: licensed exchanges with the fees they publish, only where a lawyer said yes and only for adults. The risk comes first, then the
 *  link leaves through the shared notice. LynkOmni sells none, holds none and says what it earns. */
function coinsHtml(X: LiveExchange, S: XvState, L: XvLook): string {
  const t = L.t, R = X.rates, list = L.adult ? R.exchanges(L.land) : []; if (!list.length) return `<section class="xv-card"><p class="sub">${L.esc(t("xc_crypto"))}</p></section>`;
  return `<section class="xv-card"><h3>${L.esc(t("xk_title"))}</h3><p class="sub">${L.esc(t("xk_risk"))}</p>${list.map((c) => `<div class="xv-row"><div><strong>${L.esc(c.name)}</strong><span class="sub">${L.esc(t("xc_licence", { n: c.licence }))}</span><span class="sub">${L.esc(t("xk_fee", { fee: c.fee_text }))}</span><span class="sub">${L.esc(t("xk_checked", { date: L.date(c.checked) }))}</span></div>${S.coin === c.id ? "" : xvBtn(L, `coin:${c.id}`, "xd_choose")}</div>${S.coin === c.id ? `<label class="xv-check"><input type="checkbox" data-in="xc:risk"${S.risk ? " checked" : ""}><span>${L.esc(t("xk_ok"))}</span></label><p class="sub">${L.esc(t("xk_we", { amount: L.money(EXCHANGE_RULES.crypto.referral_cents, "USD") }))}</p>${S.risk ? outLinkHtml({ href: c.site, label: t("xk_go", { name: c.name }), newTab: t("ol_new_tab"), cls: "xv-out" }) : ""}` : ""}`).join("")}</section>`;
}
const XV_STATE = (o: XcOrder, L: XvLook): string => L.t(o.state === "settled" ? "xc_arrived" : o.state === "checking" ? "xc_checking" : o.state === "refund_due" ? "xc_refund" : o.state === "refunded" ? "xc_refunded" : o.state === "failed" || o.state === "cancelled" ? "xc_stopped" : "xc_on_way");
function ordersTab(X: LiveExchange, S: XvState, L: XvLook): string {
  const t = L.t, late = X.late(), list = [...X.orders].reverse().slice(0, 12);
  return xvTold(S, L) + (list.length ? list.map((o) => { const p = X.payee(o.payee)!, go = o.state === "placed" || o.state === "paid"; return `<section class="xv-card"><div class="xv-row xv-top"><div><strong>${L.esc(p.own ? t("xc_own") : p.name)}</strong><span class="sub">${L.esc(L.date(o.t))}, ${L.esc(L.clock(o.t))}</span></div><div class="xv-end"><strong>${L.esc(L.money(o.arrived ?? o.to_amount, o.to))}</strong><span class="sub">${L.esc(L.money(o.amount, o.from))}</span></div></div>
    <p role="status"><strong>${L.esc(XV_STATE(o, L))}</strong>${go && o.expects ? ` · ${L.esc(t("xc_by", { time: `${L.date(o.expects)}, ${L.clock(o.expects)}` }))}` : ""}</p>${o.practice ? `<p class="sub">${L.esc(t("xc_practice"))}</p>` : ""}${late.includes(o.id) ? noticeHtml(t, { level: "warning", text: t("xc_late") }) : ""}${o.fee_back ? noticeHtml(t, { level: "info", text: t("xc_fee_back", { amount: L.money(o.fee, o.from) }) }) : ""}
    ${S.open === o.id ? `<p>${L.esc(t("xc_link"))}:</p><p class="xv-code" dir="ltr">lynkomni.com/track#${L.esc(X.followCode(o.id))}</p>` : S.open === `p${o.id}` ? `<p>${L.esc(t("xc_proof_how"))}</p><p class="xv-code" dir="ltr">${L.esc(X.proof(o.id, L.me).code ?? "")}</p>` : ""}
    <div class="xv-two">${o.state === "placed" ? xvBtn(L, `stop:${o.id}`, "cancel", false, !L.online) : ""}${o.practice || !["placed", "paid", "checking", "settled"].includes(o.state) ? "" : xvBtn(L, `link:${o.id}`, "xc_link")}${o.state === "settled" && !o.practice ? xvBtn(L, `proof:${o.id}`, "xc_proof") : ""}</div></section>`; }).join("") : `<section class="xv-card"><p>${L.esc(t("xc_empty"))}</p>${xvBtn(L, "tab:send", "xc_t_send", true)}</section>`);
}
function safeTab(X: LiveExchange, S: XvState, L: XvLook): string {
  const t = L.t, R = X.rules, P = X.payees.filter((p) => !p.stopped);
  return `${xvTold(S, L, S.msg === t("xc_word_bad") ? "xvWord" : "")}<section class="xv-card"><h3>${L.esc(t("xc_pause"))}</h3>${X.now() < X.paused ? noticeHtml(t, { level: "warning", text: t("xc_paused", { time: `${L.date(X.paused)}, ${L.clock(X.paused)}` }) }) : ""}<p class="sub">${L.esc(t("xc_pause_how"))}</p><div class="xv-two xv-three">${[2, 5, 7].map((n) => xvDaysBtn(L, n)).join("")}</div></section>
    <section class="xv-card">${xvField(L, "xvWord", "word", t("xc_word"), S.word, "Blue heron", "")}<p class="sub">${L.esc(t("xc_word_how"))}</p>${X.words[L.me] ? `<p class="xv-big"><bdi>${L.esc(X.words[L.me]!)}</bdi></p>` : ""}${xvBtn(L, "word", "save", false, !L.online)}</section>
    <section class="xv-card">${xvField(L, "xvEach", "each", `${t("xc_each")} (${L.from})`, S.each, L.num("500"), `inputmode="decimal" dir="ltr"`)}${xvField(L, "xvDay", "day", `${t("xc_day")} (${L.from})`, S.day, L.num("1000"), `inputmode="decimal" dir="ltr"`)}${R.each !== null || R.day !== null ? `<p class="sub">${[R.each !== null ? `${L.esc(t("xc_each"))}: ${L.esc(L.money(R.each, L.from))}` : "", R.day !== null ? `${L.esc(t("xc_day"))}: ${L.esc(L.money(R.day, L.from))}` : ""].filter(Boolean).join(" · ")}</p>` : ""}${xvBtn(L, "limits", "save", false, !L.online)}</section>
    <section class="xv-card"><label class="xv-check"><input type="checkbox" data-in="xc:trusted"${R.trusted_only ? " checked" : ""}${L.online ? "" : ` disabled data-why="${L.esc(L.t("fd_go_online"))}"`}><span>${L.esc(t("xc_trusted"))}</span></label>${P.map((p) => `<div class="xv-row xv-tight"><div><strong>${L.esc(p.own ? t("xc_own") : p.name)}</strong><span class="sub">${L.esc(p.currency)}</span></div><button type="button" class="ghost" aria-pressed="${p.trusted}" data-act="xc:trust:${p.id}"${X.now() < p.ready || !L.online ? ` disabled data-why="${L.esc(L.online ? t("xc_wait", { name: p.name, time: L.date(p.ready) }) : t("fd_go_online"))}"` : ""}>${L.esc(t("xc_trust"))}</button></div>`).join("")}</section>`;
}
export function xvHtml(X: LiveExchange, S: XvState, L: XvLook): string {
  return `<div class="xv-tabs" role="tablist" data-order="fixed" data-why="most_used">${XV_TABS.map((k) => `<button type="button" role="tab" aria-selected="${S.tab === k}" data-act="xc:tab:${k}">${L.icon(XV_ICON[k])}<span>${L.esc(L.t(`xc_t_${k}`))}</span></button>`).join("")}</div>${S.practice ? noticeHtml(L.t, { level: "info", text: L.t("xc_practice") }) : ""}<div class="xv-body" role="tabpanel" data-wait-area data-shape="list">${S.tab === "send" ? sendTab(X, S, L) : S.tab === "rates" ? ratesTab(X, S, L) : S.tab === "orders" ? ordersTab(X, S, L) : safeTab(X, S, L)}</div>`;
}
const XV_WHY: Record<string, readonly [string, string]> = { amount: ["xc_bad_amount", "fd_check_retry"], too_little: ["xc_little", "fd_check_retry"], too_much: ["xc_much", "fd_smaller_amount"], no_price: ["xc_none", "xc_none_how"], no_way: ["xc_none", "xc_none_how"], over_your_limit: ["xc_over_limit", "xc_over_how"], over_your_day: ["xc_over_limit", "xc_over_how"], limit_unknown: ["xc_old", "fd_wait_retry"], price_over: ["xc_over", "xc_new"], details: ["ppl_at_name_needed", "fd_check_retry"], already: ["ppl_at_added", "fd_choose_other"], no_connection: ["xc_none", "fd_go_online"], higher_plan: ["xc_full", "xc_full_how"] };
/** One press. "go" means the person must now prove it is them; the host asks and then calls xvPlace. */
export function xvAct(a: string, X: LiveExchange, S: XvState, L: XvLook): "go" | null {
  const [k = "", v = ""] = a.replace(/^xc:/, "").split(":"), t = L.t, say = (r: XcRes, good = ""): boolean => { if (r.ok) S.good = good; else xvSay(r.why ?? "", X, S, L); return r.ok; }, country = L.tos.find((c) => c.cur === S.to)!.country;
  S.msg = ""; S.how = ""; S.good = "";
  const price = (way: XcWay | ""): void => { const n = L.parse(S.amount, S.side === "have" ? L.from : S.to); if (n === null) { xvSay("amount", X, S, L); S.quote = ""; return; } const r = X.price({ from: L.from, to: S.to, country, practice: S.practice, ...(S.side === "have" ? { amount: n } : { want: n }), ...(way ? { way } : {}) }, L.me); if (say(r)) { S.quote = r.id!; S.way = r.quote!.way; S.ways = X.ways({ from: L.from, to: S.to, amount: r.quote!.amount, country, practice: S.practice }, L.me); } else S.quote = ""; };
  if (k === "tab") { const tab = XV_TABS.find((x) => x === v); if (tab) Object.assign(S, { tab, open: "", adding: false }); }
  if (k === "side") Object.assign(S, { side: v === "want" ? "want" : "have", quote: "" });
  if (k === "practice") S.practice = true;
  if (k === "price") price(""); if (k === "way") price(v as XcWay);
  if (k === "why") S.why = !S.why; if (k === "about") S.about = !S.about;
  if (k === "shop") S.shop = S.shop === v ? "" : v; if (k === "coin") Object.assign(S, { coin: v, risk: false });
  if (k === "pick") S.payee = v;
  if (k === "add") S.adding = true; if (k === "noadd") Object.assign(S, { adding: false, name: "", account: "" });
  if (k === "save") { const r = X.addPayee({ name: S.name, country, currency: S.to, details: S.account }, L.me); if (say(r, r.ok ? t("xc_wait", { name: S.name.trim(), time: `${L.date(X.payee(r.id!)!.ready)}, ${L.clock(X.payee(r.id!)!.ready)}` }) : "")) Object.assign(S, { adding: false, name: "", account: "" }); }
  if (k === "notme") say(X.stopPayee(v, L.me));
  if (k === "go") return "go";
  if (k === "stop") say(X.cancel(v, L.me));
  if (k === "link") S.open = S.open === v ? "" : v; if (k === "proof") S.open = S.open === `p${v}` ? "" : `p${v}`;
  if (k === "alert") { const n = L.parse(S.target, "4"), unit = 10_000n * 10n ** BigInt(L.decimals(L.from)), top = n === null ? 0n : BigInt(n) * 10n ** BigInt(L.decimals(S.to)); if (n === null) xvSay("amount", X, S, L); else if (say(X.rates.alert(L.me, `${L.from}-${S.to}`, [Number(top), Number(unit)]))) S.target = ""; }
  if (k === "noalert") X.rates.stopAlert(v, L.me);
  if (k === "pause") say(X.pause(Number(v), L.me));
  if (k === "word") { const r = X.setWord(L.me, S.word); if (r.ok) S.word = ""; else { S.msg = t("xc_word_bad"); S.how = t("fd_check_retry"); } }
  if (k === "limits") { const read = (x: string): number | null | undefined => (x.trim() ? L.parse(x, L.from) ?? undefined : null), each = read(S.each), day = read(S.day); if (each === undefined || day === undefined) xvSay("amount", X, S, L); else { say(X.setRules({ each, day }, L.me), t("saved")); Object.assign(S, { each: "", day: "" }); } }
  if (k === "trust") { const p = X.payee(v); if (p) say(X.trust(v, !p.trusted, L.me)); }
  return null;
}
/** The person ticked that they understand the risk: only then the link is drawn. */
export function xvRisk(X: LiveExchange, S: XvState, L: XvLook, on: boolean): void { S.risk = on && X.rates.refer(L.me, L.adult, S.coin, L.land, true).ok; }
export function xvSay(why: string, X: LiveExchange, S: XvState, L: XvLook): void { const w = XV_WHY[why]; if (why === "paused") { S.msg = L.t("xc_paused", { time: `${L.date(X.paused)}, ${L.clock(X.paused)}` }); S.how = L.t("xc_pause_how"); } else if (why === "not_trusted") { S.msg = L.t("xc_trusted"); S.how = L.t("xc_over_how"); } else { S.msg = L.t(w?.[0] ?? "xc_none"); S.how = L.t(w?.[1] ?? "xc_none_how"); } }
/** After the person proved it is them: the order goes to the partner. Returns its id. */
export function xvPlace(X: LiveExchange, S: XvState, L: XvLook): string | null { const q = xvQuote(X, S); if (!q) { xvSay("price_over", X, S, L); return null; } const r = X.place(q.id, { payee: S.payee, checked: X.now() }, L.me); if (!r.ok) { xvSay(r.why!, X, S, L); return null; } Object.assign(S, { quote: "", amount: "", way: "", tab: "orders", why: false }); return r.id!; }
