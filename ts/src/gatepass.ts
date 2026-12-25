/** The screens of LynkGate Pass, a person's own side of the gates they use (GATE UPDATE, master blueprint section 90; ts/src/gatemine.ts
 *  LiveMyGates holds the rules): passes and accounts, my car, my trips. Words live in web/gate (ga_p_). Acts: gp:<what>. */
import { noticeHtml } from "./errorbox.js";
import { eyeMoneyHtml, eyeOnlyHtml } from "./eye.js";
import { GATE_RULES } from "./gate.generated.js";
import type { LiveMyGates } from "./gatemine.js";
import { qrSvg } from "./qr.js";

export const GP_TABS = ["passes", "car", "trips"] as const;
export type GpTab = (typeof GP_TABS)[number];
export interface GpState { tab: GpTab; open: string; pay: string; way: string; msg: string; how: string; good: string; name: string; day: "today" | "tomorrow"; spot: string; text: string; adding: boolean }
export const gpFresh = (): GpState => ({ tab: "passes", open: "", pay: "", way: "", msg: "", how: "", good: "", name: "", day: "today", spot: "", text: "", adding: false });
export interface GpLook {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; money: (n: number) => string; clock: (s: number) => string; date: (s: number) => string;
  online: boolean; ways: readonly { way: string; label: string; icon: string }[]; home: { account: string; lane: string; site: string } | null; area: string | null; siteName: (id: string) => string;
}
const TAB_WORD: Record<GpTab, string> = { passes: "ga_p_passes", car: "ga_p_car", trips: "ga_p_trips" };
const TAB_ICON: Record<GpTab, string> = { passes: "ui-qr", car: "ui-locate", trips: "ui-receipt" };
const AMOUNTS = [500, 1000, 2000, 5000];

const btn = (L: GpLook, act: string, word: string, main = false, off = false): string => `<button type="button" class="${main ? "primary" : "ghost"}" data-act="gp:${act}"${off ? ` disabled data-why="${L.esc(L.t("fd_go_online"))}"` : ""}>${L.esc(L.t(word))}</button>`;
const told = (S: GpState, L: GpLook, field = ""): string => (S.msg ? noticeHtml(L.t, { level: "error", text: L.t(S.msg), how: L.t(S.how || "ga_k_failed_how"), ...(field ? { field } : {}) }) : S.good ? noticeHtml(L.t, { level: "success", text: L.t(S.good) }) : "");
/** The pay step: only the amount and the ways; it is paid when the provider says so. */
const payStep = (S: GpState, L: GpLook, due: number): string => `<p class="gp-due">${L.esc(L.t("ga_to_pay", { amount: L.money(due) }))}</p>${S.way ? `<p role="status">${L.icon("status-sent")} ${L.esc(L.t("waiting_partner"))}</p>` : `<p>${L.esc(L.t("ga_k_how"))}</p><div class="gp-acts gp-ways">${L.ways.map((w) => `<button type="button" class="ghost" data-act="gp:way:${w.way}"${L.online ? "" : ` disabled data-why="${L.esc(L.t("fd_go_online"))}"`}>${L.icon(w.icon)}<span>${L.esc(L.t(w.label))}</span></button>`).join("")}</div>${btn(L, "stop", "cancel")}`}`;

function passesTab(M: LiveMyGates, S: GpState, L: GpLook): string {
  const t = L.t, now = M.g.now(), out: string[] = [];
  if (L.home) {
    const acc = M.accounts().find((a) => a.id === L.home!.account);
    if (acc) out.push(`<section class="gp-card"><h3>${L.esc(L.siteName(L.home.site))}</h3>${acc.until ? `<p class="sub">${L.esc(t("ga_p_until", { date: L.date(acc.until) }))}</p>` : ""}${btn(L, "gate", "ga_p_open", true, !L.online)}</section>`);
  }
  const list = M.invited().slice(0, 6);
  if (!S.pay || list.length) out.push(`<section class="gp-card"><h3>${L.esc(t("ga_p_invite"))}</h3>${S.pay ? "" : `<label class="gp-f" for="gpName"><span>${L.esc(t("ga_p_name"))}</span><input id="gpName" data-in="gp:name" value="${L.esc(S.name)}" placeholder="Esi Owusu" autocomplete="off" maxlength="60"></label><div class="gp-acts" role="group">${(["today", "tomorrow"] as const).map((d) => `<button type="button" class="ghost" aria-pressed="${S.day === d}" data-act="gp:day:${d}">${L.esc(t(d === "today" ? "ga_p_today" : "ga_p_tomorrow"))}</button>`).join("")}</div>${btn(L, "invite", "ga_p_make", true, !L.online)}`}
    ${list.map((p) => { const used = p.used.at(-1), state = p.cancelled ? t("ga_p_cancelled") : used ? t("ga_p_used", { time: L.clock(used) }) : now >= p.until ? t("ga_w_ended") : t("ga_window", { a: L.clock(p.from), b: L.clock(p.until) }), good = !p.cancelled && !used && now < p.until, code = M.g.shortCode(p.id)!; return `<div class="gp-row"><div><strong>${L.esc(p.name)}</strong><span class="sub">${L.esc(L.date(p.from))} · ${L.esc(state)}</span></div>${good ? eyeOnlyHtml({ id: `gp-${p.id}`, act: `gp:show:${p.id}`, on: S.open === p.id, words: { show: t("ga_p_show"), hide: t("ga_p_hide") }, expands: true }) : ""}</div>${good && S.open === p.id ? `<div class="gp-qr">${qrSvg(M.g.passQr(p.id)!, t("ga_p_show"), L.esc)}<p>${L.esc(t("ga_p_code"))}</p><p class="gp-due" dir="ltr">${code.slice(0, 4)} ${code.slice(4)}</p><p class="sub">${L.esc(t("ga_p_offline"))}</p>${btn(L, `cancel:${p.id}`, "ga_p_cancel", false, !L.online)}</div>` : ""}`; }).join("")}</section>`);
  for (const a of M.accounts().filter((x) => x.kind === "prepaid")) {
    const top = S.pay === a.id;
    out.push(`<section class="gp-card"><h3>${L.esc(L.siteName(a.site ?? ""))}</h3><div class="gp-due"><span class="sub">${L.esc(t("ga_b_balance"))}</span>${eyeMoneyHtml(t, { id: "gate_balance", value: L.money(a.balance), name: t("ga_b_balance") })}</div>${a.balance < a.low ? noticeHtml(t, { level: "warning", text: t("ga_p_low") }) : ""}${top && S.adding ? payStep(S, L, Number(S.text)) : top ? `<p>${L.esc(t("ga_k_amount"))}</p><div class="gp-acts">${AMOUNTS.map((n) => `<button type="button" class="ghost" data-act="gp:add:${n}">${L.esc(L.money(n))}</button>`).join("")}</div>${btn(L, "stop", "cancel")}` : btn(L, `top:${a.id}`, "ga_k_top", false, !L.online)}</section>`);
  }
  if (L.area) {
    const p = M.permit(L.area), a = M.h.areas.find((x) => x.id === L.area)!;
    out.push(`<section class="gp-card"><h3>${L.esc(t("ga_p_permit"))}</h3><p class="sub">${L.esc(L.siteName(a.site))} · ${L.esc(a.name)}</p>${!p ? btn(L, "ask", "ga_p_ask", false, !L.online) : p.state === "waiting" ? `<p>${L.esc(t("ga_p_line", { n: p.place }))}</p>` : p.state === "offered" ? (S.pay === "permit" ? payStep(S, L, a.price) : `<p>${L.esc(t("ga_p_offered", { date: L.date(p.offered! + GATE_RULES.permits.offer_s) }))}</p><p class="gp-due">${L.esc(L.money(a.price))}</p>${btn(L, "permit", "ga_p_take", true, !L.online)}`) : `<p>${L.esc(t("ga_p_until", { date: L.date(p.until!) }))}</p>`}</section>`);
  }
  return told(S, L, S.msg === "ga_p_need_name" ? "gpName" : "") + out.join("");
}
function carTab(M: LiveMyGates, S: GpState, L: GpLook): string {
  const t = L.t, p = M.parked(), v = M.car(), out: string[] = [];
  if (p) {
    const o = M.g.owed(p.id), out_s = M.g.site(p.site)?.exit_s ?? 0, spot = M.spot();
    out.push(`<section class="gp-card"><h3>${L.esc(L.siteName(p.site))}</h3><p class="sub">${L.esc(t("ga_ticket_is", { n: p.id.slice(2) }))} · ${L.esc(t("ga_came", { time: L.clock(p.came) }))}</p>${S.pay === "stay" ? payStep(S, L, o.due) : o.due ? `<p class="gp-due">${L.esc(t("ga_to_pay", { amount: L.money(o.due) }))}</p>${btn(L, "pay", "ga_k_pay", true, !L.online)}` : p.paid_t ? noticeHtml(t, { level: "success", text: `${t("ga_k_paid", { amount: L.money(p.paid) })}. ${t("ga_k_exit", { time: L.clock(p.paid_t + out_s) })}` }) : `<p>${L.esc(t("ga_k_nothing"))}</p>`}</section>
      <section class="gp-card">${spot ? `<h3>${L.esc(t("ga_p_where"))}</h3><p class="gp-due">${L.esc(spot)}</p>${btn(L, "respot", "ga_p_move")}` : `<label class="gp-f" for="gpSpot"><span>${L.esc(t("ga_p_where"))}</span><input id="gpSpot" data-in="gp:spot" value="${L.esc(S.spot)}" placeholder="${L.esc(t("ga_p_spot_hint"))}" autocomplete="off" maxlength="80"></label>${btn(L, "spot", "save")}`}<p class="sub">${L.esc(t("ga_p_spot_gone"))}</p></section>`);
  }
  if (v) out.push(`<section class="gp-card"><h3>${L.esc(t("ga_p_valet", { n: M.valet ?? "" }))}</h3>${v.state === "parked" ? btn(L, "bring", "ga_p_bring", true, !L.online) : v.state === "asked" ? `<p role="status">${L.esc(t("ga_p_coming", { n: v.ahead }))}</p>` : noticeHtml(t, { level: "success", text: t("ga_p_ready") })}</section>`);
  return told(S, L) + (out.join("") || `<section class="gp-card"><p>${L.esc(t("ga_p_no_car"))}</p></section>`);
}
function tripsTab(M: LiveMyGates, S: GpState, L: GpLook): string {
  const t = L.t, rows = M.trips().slice(0, 12);
  return `${told(S, L, S.msg ? "gpText" : "")}<section class="gp-card"><p class="gp-due">${L.esc(t("ga_p_month", { amount: L.money(M.month()) }))}</p>${rows.map((p) => {
    const d = M.dispute(p.id), state = !d ? "" : d.state === "open" ? t("ga_p_looks") : d.state === "upheld" ? t("ga_p_back", { amount: L.money(d.back) }) : t("ga_p_stays", { reason: d.reason });
    return `<div class="gp-row"><div><strong>${L.esc(L.siteName(p.site))}</strong><span class="sub">${L.esc(L.date(p.t))} · ${L.esc(t(p.dir === "in" ? "ga_l_in" : "ga_l_out", { time: L.clock(p.t) }))}</span>${state ? `<span class="sub" role="status">${L.esc(state)}</span>` : ""}</div><div class="gp-end">${p.price ? `<strong>${L.esc(L.money(p.price))}</strong>` : ""}${p.price && !d ? btn(L, `wrong:${p.id}`, "ga_p_wrong") : ""}</div></div>
      ${S.open === p.id && !d ? `<label class="gp-f" for="gpText"><span>${L.esc(t("ga_p_wrong_why"))}</span><input id="gpText" data-in="gp:text" value="${L.esc(S.text)}" placeholder="${L.esc(t("ga_p_wrong_hint"))}" autocomplete="off" maxlength="200"></label><div class="gp-acts">${btn(L, "send", "send", true, !L.online)}${btn(L, "stop", "cancel")}</div>` : ""}`; }).join("") || `<p>${L.esc(t("ga_none"))}</p>`}</section>`;
}
export function gpHtml(M: LiveMyGates, S: GpState, L: GpLook): string {
  return `<div class="gp-tabs" role="tablist" data-order="fixed" data-why="most_used">${GP_TABS.map((k) => `<button type="button" role="tab" aria-selected="${S.tab === k}" data-act="gp:tab:${k}">${L.icon(TAB_ICON[k])}<span>${L.esc(L.t(TAB_WORD[k]))}</span></button>`).join("")}</div><div class="gp-body gp-${S.tab}" role="tabpanel" data-wait-area data-shape="list">${S.tab === "passes" ? passesTab(M, S, L) : S.tab === "car" ? carTab(M, S, L) : tripsTab(M, S, L)}</div>`;
}
const WHY: Record<string, readonly [string, string]> = { name_missing: ["ga_p_need_name", "ga_need_how"], needs_internet: ["ga_p_not_done", "fd_go_online"], someone_there: ["ga_p_not_done", "ga_b_not_open"], lane_closed: ["ga_p_not_done", "ga_b_not_open"], reason_missing: ["ga_need_reason", "ga_need_how"] };
/** One press. Returns the payment that now waits for its provider, if any; the host shows it and gives the provider's answer. */
export function gpAct(a: string, M: LiveMyGates, S: GpState, L: GpLook, plate: string): string | null {
  const [k = "", v = ""] = a.replace(/^gp:/, "").split(":"), say = (r: { ok: boolean; why?: string }, good: string): boolean => { if (r.ok) S.good = good; else [S.msg, S.how] = WHY[r.why ?? ""] ?? ["ga_p_not_done", "ga_k_not_found_how"]; return r.ok; };
  S.msg = ""; S.how = ""; S.good = "";
  if (S.way) return null;                                                                      // a payment is on its way: nothing else until the answer
  if (k === "tab") { const tab = GP_TABS.find((x) => x === v); if (tab) Object.assign(S, { tab, open: "", pay: "", text: "", adding: false }); return null; }
  if (k === "stop") { Object.assign(S, { pay: "", open: "", text: "", adding: false }); return null; }
  if (k === "gate" && L.home) say(M.open(L.home.account, L.home.lane), "ga_opened");
  if (k === "top") Object.assign(S, { pay: v, adding: false, text: "" });
  if (k === "add") Object.assign(S, { adding: true, text: v });
  if (k === "permit" || k === "pay") Object.assign(S, { pay: k === "pay" ? "stay" : "permit" });
  if (k === "ask" && L.area) say(M.h.ask(L.area, M.me, plate), "");
  if (k === "day") S.day = v === "tomorrow" ? "tomorrow" : "today";
  if (k === "invite" && L.home) {
    const now = M.g.now(), off = M.g.offset, end = (Math.floor((now + off) / 86_400) + 1) * 86_400 - off, r = M.invite(L.home.site, S.name, S.day === "today" ? now : end, S.day === "today" ? end : end + 86_400);
    if (say(r, "ga_p_made")) { S.name = ""; S.open = r.id!; }
  }
  if (k === "show") S.open = S.open === v ? "" : v;
  if (k === "cancel") { if (say(M.cancel(v), "ga_p_cancelled")) S.open = ""; }
  if (k === "spot") { M.leftAt(S.spot); S.spot = ""; }
  if (k === "respot") { S.spot = M.spot(); M.leftAt(""); }
  if (k === "bring") say(M.bring(), "");
  if (k === "wrong") Object.assign(S, { open: S.open === v ? "" : v, text: "" });
  if (k === "send" && say(M.wrong(S.open, S.text), "ga_p_looks")) Object.assign(S, { open: "", text: "" });
  if (k === "way" && L.online) {
    const w = GATE_RULES.pay.ways.find((x) => x === v && x !== "cash"); if (!w) return null;
    if (S.pay === "permit") { S.way = w; return "permit"; }
    const r = S.pay === "stay" ? M.pay(w) : M.topUp(S.pay, w, Number(S.text)); if (!r.ok) { say(r, ""); return null; } S.way = w; return r.id!;
  }
  return null;
}
