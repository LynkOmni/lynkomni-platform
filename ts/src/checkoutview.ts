/** The pay page, the Fix my payment page and the download page (SERVICES UPDATE, blueprint 67.9 and 67.10; section 7), drawn
 *  from the rules of ts/src/checkout.ts. The payment step itself is the one shared pay focus frame (ts/src/personframe.ts
 *  payHtml): these pages only show what a link is, what is still due and what the provider answered. A business's own look never
 *  reaches them. Words: web/checkout (prefix ck_). */
import { CHECKOUT } from "./checkout.generated.js";
import { ckFixAdvice, ckMayAsk, ckShown, type CkKind, type CkState } from "./checkout.js";
import { CL_BUTTON, clAsksHtml, clGoodsHtml, clOpen, clRangeHtml, clRangeWhy, clRemindHtml, clSum, clTermsHtml } from "./checkoutlinkview.js";
import type { ClView } from "./checkoutlinkview.js";
import { noticeHtml } from "./errorbox.js";

type T = (k: string, v?: Record<string, string | number>) => string;
export interface CkLook { t: T; esc: (s: string) => string; icon: (id: string, cls?: string) => string; chip: (s: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string;
  money: (minor: number) => string; btn: { primary: string; secondary: string }; amountHint: string }
/** The buyer's own currency: the shop's price set by hand, or the dated rate with its source. */
export interface CkOwn { currency: string; amount: string; on: boolean; rate: { source: string; time: string } | null }
export interface CkLinkView {
  own?: CkOwn | null;
  kind: CkKind; state: CkState; shop: string; what: string; total: number | null; paid: number; due: number | null; payReady: boolean; online: boolean;
  items?: readonly { name: string; qty: string; amount: number }[];
  share?: { mine: number; minePaid: boolean; members: number; membersPaid: number };
  suggested?: readonly number[]; goal?: number | null; receipt?: boolean; receiptKind?: "donor_receipt" | "payment_receipt";
  /** what the person typed or picked, and whether they have tried to go on (errors show only then) */
  amount: number | null; typed: string; tried: boolean;
  /** what the seller set on this link (ts/src/checkoutlinkview.ts) */
  link?: ClView;
  /** shown where the service waits for its licensed partner (the host's own Coming soon part) */
  comingSoonHtml: string;
}
const row = (o: CkLook, label: string, value: string, cls = ""): string => `<div${cls ? ` class="${cls}"` : ""}><dt>${o.esc(label)}</dt><dd>${value}</dd></div>`;
/** The amount this page would ask for: the picked or typed amount, else all that is due. */
export const ckAmountOf = (v: CkLinkView): number | null => (v.kind === "sale" ? (v.link ? clSum(v.link)?.total ?? null : null) : v.kind === "collect" ? (v.share?.mine ?? null) : v.amount ?? (v.kind === "donation" ? null : v.due));
/** Why Continue is refused (a word name for the field's message), or null. */
export function ckProblem(v: CkLinkView): string | null {
  const why = ckMayAsk(v.kind, v.state, ckAmountOf(v), v.kind === "collect" ? (v.share && !v.share.minePaid ? v.share.mine : 0) : v.due);
  if (why === "bad_amount" || why === "more_than_due") return v.kind === "sale" ? "details" : why; if (why) return "closed";
  if (!v.link) return null; const range = v.kind === "donation" ? clRangeWhy(v.link.setup, ckAmountOf(v)) : null; return range ?? (clOpen(v.link).length ? "details" : null);
}
/** A link's page: who asks, what for, what is paid and still due, then the amount and Continue to pay. */
export function ckLinkHtml(v: CkLinkView, o: CkLook): string {
  const { t, esc } = o, K = CHECKOUT.kinds[v.kind];
  const head = `<header class="ck-head"><p class="ck-from">${esc(t("ck_from", { shop: v.shop }))}</p><h1>${esc(t(`ck_k_${v.kind}`))}</h1><p class="ck-what" data-names="off">${esc(v.what)}</p>${v.kind === "sale" ? "" : o.chip(ckShown(v.state))}</header>`;
  const sums = [v.total !== null ? row(o, t("ck_total"), esc(o.money(v.total)), "ck-total") : "",
    v.paid > 0 && K.payers !== "many" ? row(o, t("ck_paid"), esc(o.money(v.paid))) : "",
    v.due !== null && v.paid > 0 && v.due > 0 && K.payers !== "many" ? row(o, t("ck_due"), esc(o.money(v.due)), "ck-due") : ""].join("");
  const items = v.items?.length ? `<ul class="ck-items" role="list" data-order="fixed" data-why="numbered">${v.items.map((i) => `<li><span class="ck-qty" dir="ltr">${esc(i.qty)} ×</span><span class="ck-item" data-names="off">${esc(i.name)}</span><span class="ck-line">${esc(o.money(i.amount))}</span></li>`).join("")}</ul>` : "";
  const share = v.share ? `<dl class="ck-sums">${row(o, t("ck_share"), esc(o.money(v.share.mine)), "ck-due")}</dl><p class="ck-note">${esc(t("ck_members_paid", { paid: v.share.membersPaid, all: v.share.members }))}</p>` : "";
  const goal = v.kind === "donation" ? `<p class="ck-note">${esc(t("ck_reached", { amount: o.money(v.paid) }))}${v.goal ? ` · ${esc(t("ck_goal", { goal: o.money(v.goal) }))}` : ""}</p>` : "";
  const over = v.state === "paid" || v.state === "full" || v.state === "ended" || v.state === "stopped";
  const closed = over ? `${noticeHtml(t, { level: v.state === "paid" ? "success" : "info", text: t(`ck_st_${v.state}`) })}${v.link?.closed ? `<p class="ck-what" data-names="off">${esc(v.link.closed)}</p>` : ""}` : "";
  const minePaid = v.share?.minePaid ? noticeHtml(t, { level: "success", text: t("ck_st_paid") }) : "";
  const body = `${head}${items}${sums ? `<dl class="ck-sums">${sums}</dl>` : ""}${share}${goal}`;
  if (closed || minePaid) return `<section class="ck-card">${body}${closed || minePaid}</section>`;
  if (!v.payReady) return `<section class="ck-card">${body}</section>${v.comingSoonHtml}`;
  const problem = v.tried ? ckProblem(v) : null;
  const err = problem === "bad_amount" ? t("ck_e_bad_amount") : problem === "more_than_due" ? t("ck_e_more_than_due") : problem === "too_little" || problem === "too_much" ? t("ck_l_outside") : "";
  const how = problem === "too_little" ? t("ck_l_least", { amount: o.money(v.link?.setup.least ?? 0) }) : problem === "too_much" ? t("ck_e_most", { amount: o.money(v.link?.setup.most ?? 0) }) : problem === "more_than_due" ? t("ck_e_most", { amount: o.money(v.due ?? 0) }) : t("ck_e_bad_how");
  const field = v.kind === "pay_link" || v.kind === "donation"
    ? `<div class="ck-field"><label for="ckAmount">${esc(t("ck_amount"))}</label><input id="ckAmount" data-must data-in="ck:amount" inputmode="decimal" autocomplete="off" value="${esc(v.typed)}" placeholder="${esc(o.amountHint)}"${err ? ' aria-invalid="true" aria-describedby="ckAmount-msg"' : ""}>${v.kind === "pay_link" && K.parts ? `<p class="ck-note">${esc(t("ck_part_note"))}</p>` : ""}${v.kind === "donation" && v.link ? clRangeHtml(v.link.setup, o) : ""}${err ? noticeHtml(t, { level: "error", text: err, how, field: "ckAmount" }) : ""}</div>` : "";
  const picks = v.kind === "donation" && v.suggested?.length ? `<div class="ck-picks" role="group" aria-label="${esc(t("ck_amount"))}" data-order="fixed" data-why="time_size">${v.suggested.map((a) => `<button type="button" data-act="ck:pick:${a}" aria-pressed="${v.amount === a && !v.typed}">${esc(o.money(a))}</button>`).join("")}</div>` : "";
  const receipt = v.kind === "donation" ? `<label class="ck-check"><input type="checkbox" data-act="toggle:ck:receipt"${v.receipt ? " checked" : ""}><span>${esc(t("ck_receipt"))}</span></label>${v.receiptKind === "payment_receipt" ? `<p class="ck-note">${esc(t("ck_receipt_note"))}</p>` : ""}` : "";
  const digital = v.kind === "digital" ? `<p class="ck-note">${o.icon("ui-doc")}<span>${esc(t("ck_files_after"))}</span></p>` : "";
  const offline = v.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") });
  return `<section class="ck-card" data-form>${body}${digital}${v.link ? clGoodsHtml(v.link, o, v.online) : ""}${picks}${field}${receipt}${v.link ? clAsksHtml(v.link, o, v.shop) + clTermsHtml(v.link, o, v.shop) : ""}${v.own ? `<div class="ck-ownrate"><label class="ck-check"><input type="checkbox" data-act="toggle:ck:own"${v.own.on ? " checked" : ""}><span>${esc(t("ck_c_pay_in", { currency: v.own.currency }))}: <strong>${esc(v.own.amount)}</strong></span></label><p class="ck-note">${esc(v.own.rate ? t("ck_c_rate", v.own.rate) : t("ck_l_own_price"))}</p></div>` : ""}${offline}<div class="ck-acts"><button type="button" class="${o.btn.primary}" data-send data-act="ck:continue"${v.online ? "" : " disabled"}>${esc(t(v.link ? CL_BUTTON[v.link.button] : "ck_continue"))}</button></div>${v.link ? clRemindHtml(v.link, o, v.online) : ""}
    <p class="ck-note ck-safe">${o.icon("ui-lock")}<span>${esc(t("ck_safe"))}</span></p></section>`;
}

export interface CkFixView { state: "open" | "ended" | "no_more_tries" | "used"; reason: string; shop: string; amount: number; triesLeft: number; online: boolean; choices?: CkChoices }
/** What the customer may choose instead (LynkRecover, catalog/recovery.v1.json choices): the rules are ts/src/recoverylive.ts choose(). */
export interface CkChoices { open: "" | "parts" | "day" | "pause" | "stop"; parts: readonly number[]; n: number; gaps: readonly number[]; gap: number; plan: readonly { day: string; amount: number }[]; days: readonly { day: number; label: string }[]; day: number; pauses: readonly number[]; pause: number; canPause: boolean; done: { what: "parts" | "day" | "pause" | "stop"; day: string } | null }
/** Fix my payment: the plain reason, what to do, and Try again only where it can help. Never the provider's own code. */
export function ckChoicesHtml(c: CkChoices, online: boolean, o: CkLook): string {
  const { t, esc } = o, off = online ? "" : " disabled";
  const plan = `<dl class="ck-sums">${c.plan.map((p) => row(o, p.day, esc(o.money(p.amount)))).join("")}</dl>`;
  if (c.done) return `<div class="ck-choice">${noticeHtml(t, { level: "success", text: t(`ck_ch_done_${c.done.what}`, { day: c.done.day }) })}${c.done.what === "parts" ? plan + `<div class="ck-acts"><button type="button" class="${o.btn.primary}" data-act="ck:part"${off}>${esc(t("ck_continue"))}</button></div>` : ""}${c.done.what === "parts" || c.done.what === "day" ? `<div class="ck-acts"><button type="button" class="${o.btn.secondary}" data-act="ck:ch:again"${off}>${esc(t("ck_ch_again"))}</button></div>` : ""}</div>`;
  const picks = (id: string, label: string, all: readonly number[], on: number, say: (n: number) => string): string => `<div class="ck-field"><span class="ck-lab" id="ck-${id}">${esc(label)}</span><div class="ck-picks" role="group" aria-labelledby="ck-${id}">${all.map((n) => `<button type="button" aria-pressed="${n === on}" data-act="ck:ch:${id}:${n}">${esc(say(n))}</button>`).join("")}</div></div>`;
  const days = (n: number): string => t("ck_ch_days", { n }), note = (k: string): string => `<p class="ck-note">${esc(t(k))}</p>`;
  const inside = { parts: () => picks("n", t("ck_ch_n"), c.parts, c.n, String) + picks("gap", t("ck_ch_gap"), c.gaps, c.gap, days) + plan, pause: () => picks("pause", t("ck_ch_long"), c.pauses, c.pause, days) + note("ck_ch_pause_note"), stop: () => note("ck_ch_stop_note"),
    day: () => `<div class="ck-field"><label for="ck-day">${esc(t("ck_ch_when"))}</label><select id="ck-day" data-in="ck:day">${c.days.map((d) => `<option value="${d.day}"${d.day === c.day ? " selected" : ""}>${esc(d.label)}</option>`).join("")}</select></div>` };
  const one = (id: "parts" | "day" | "pause" | "stop"): string => { const on = c.open === id; return `<li><button type="button" class="ck-open" aria-expanded="${on}" data-act="ck:ch:open:${id}"${off}><span>${esc(t(`ck_ch_${id}`))}</span>${o.icon("ui-chevron-down")}</button>${on ? `<div class="ck-in">${inside[id]()}<button type="button" class="${o.btn.primary}" data-act="ck:ch:choose"${off}>${esc(t(id === "stop" ? "ck_ch_stop" : "ck_ch_choose"))}</button></div>` : ""}</li>`; };
  return `<div class="ck-choice"><h2>${esc(t("ck_ch_title"))}</h2><p class="ck-note">${esc(t("ck_ch_free"))}</p><ul role="list" data-order="fixed" data-why="most_used"><li><button type="button" class="ck-open" data-act="ck:other"${off}><span>${esc(t("ck_ch_way"))}</span>${o.icon("ui-chevron-right", "ic ck-go")}</button></li>${one("parts")}${c.days.length ? one("day") : ""}${c.canPause ? one("pause") : ""}${one("stop")}</ul></div>`;
}
export function ckFixHtml(v: CkFixView, o: CkLook): string {
  const { t, esc } = o, a = ckFixAdvice(v.reason);
  const head = `<header class="ck-head"><p class="ck-from">${esc(t("ck_from", { shop: v.shop }))}</p><h1>${esc(t("ck_fix_title"))}</h1></header><dl class="ck-sums">${row(o, t("ck_total"), esc(o.money(v.amount)), "ck-total")}</dl>`;
  if (v.state !== "open" && !(v.state === "no_more_tries" && !a.retry))
    return `<section class="ck-card">${head}${noticeHtml(t, { level: "info", text: t(v.state === "ended" ? "ck_fix_ended" : v.state === "used" ? "ck_fix_used" : "ck_fix_no_more") })}</section>`;
  const why = noticeHtml(t, { level: "warning", text: t(`ck_r_${a.reason}`), how: t(`ck_a_${a.advice}`) });
  const again = a.retry ? `<p class="ck-note">${esc(t("ck_tries_left", { n: v.triesLeft }))}</p>${v.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") })}<div class="ck-acts"><button type="button" class="${o.btn.primary}" data-act="ck:retry"${v.online ? "" : " disabled"}>${esc(t("fd_try_again"))}</button></div>` : "";
  const own = v.choices ? ckChoicesHtml(v.choices, v.online, o) : "";
  return `<section class="ck-card">${head}${v.choices?.done ? "" : why + again}${own}<p class="ck-note ck-safe">${o.icon("ui-lock")}<span>${esc(t("ck_safe"))}</span></p></section>`;
}

export interface CkDownloadView { state: "open" | "ended" | "used_up" | "unknown"; shop: string; files: number; left: number; online: boolean }
/** The download page of digital goods: each opening counts, and the link ends by itself. */
export function ckDownloadHtml(v: CkDownloadView, o: CkLook): string {
  const { t, esc } = o;
  const head = `<header class="ck-head"><p class="ck-from">${esc(t("ck_from", { shop: v.shop }))}</p><h1>${esc(t("ck_files"))}</h1></header>`;
  if (v.state !== "open") return `<section class="ck-card">${head}${noticeHtml(t, { level: "info", text: t(v.state === "used_up" ? "ck_dl_used" : "ck_dl_ended") })}</section>`;
  const list = Array.from({ length: v.files }, (_, i) => `<li><span>${o.icon("ui-doc")}<span>${esc(t("ck_file", { n: i + 1 }))}</span></span><button type="button" class="${o.btn.secondary}" data-act="ck:open:${i}"${v.online ? "" : " disabled"}>${esc(t("ck_open"))}</button></li>`).join("");
  return `<section class="ck-card">${head}<ul class="ck-files" role="list" data-order="fixed" data-why="numbered">${list}</ul><p class="ck-note">${esc(t("ck_dl_left", { n: v.left }))}</p>${v.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") })}</section>`;
}
