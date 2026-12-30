/** The screens of LynkGate Pass, a person's own side of the gates they use (GATE UPDATE, master blueprint section 90; ts/src/gatemine.ts
 *  LiveMyGates holds the rules): passes and accounts, my car, my trips, and toll roads paid by the person's own phone (ts/src/gateroadlive.ts
 *  LiveRoadCharge): only after a yes, only the road and the time are sent, and only the driver sees the single drives. Words live in web/gate (ga_p_, ga_o_). Acts: gp:<what>. */
import { noticeHtml } from "./errorbox.js";
import { eyeMoneyHtml, eyeOnlyHtml } from "./eye.js";
import { GATE_RULES } from "./gate.generated.js";
import type { GtPass } from "./gatelive.js";
import type { LiveMyGates } from "./gatemine.js";
import type { LiveRoadCharge } from "./gateroadlive.js";
import { qrSvg } from "./qr.js";

export const GP_TABS = ["passes", "gate", "car", "road", "trips"] as const;
export type GpTab = (typeof GP_TABS)[number];
export interface GpState { tab: GpTab; open: string; pay: string; way: string; msg: string; how: string; good: string; spot: string; text: string; adding: boolean }
export const gpFresh = (): GpState => ({ tab: "passes", open: "", pay: "", way: "", msg: "", how: "", good: "", spot: "", text: "", adding: false });
export interface GpLook {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; money: (n: number) => string; clock: (s: number) => string; date: (s: number) => string;
  online: boolean; ways: readonly { way: string; label: string; icon: string }[]; home: { account: string; lane: string; site: string } | null; area: string | null; siteName: (id: string) => string;
  /** Toll roads by phone: the vehicle, its names of roads, a length in words, the drives that still wait on the phone, and the phone's own start. */
  road: { r: LiveRoadCharge; vehicle: string; name: (stretch: string) => string; km: (metres: number) => string; waiting: number; start: () => { ok: boolean; why?: string } } | null;
  /** The page shows the toll roads and the person's gates on LynkMap in the place left for it (ts/src/gatemap.ts). */
  map?: boolean;
  /** What a person looks after by themselves (ts/src/gatehome.ts): inviting, my gate, a space kept ahead, trips as a file. */
  more?: { invite: () => string; share: (p: GtPass) => string; when: (p: GtPass) => string; gate: () => string; park: () => string; trips: () => string; alone: () => number; /** The shop where this person works, and their road bills (ts/src/gateshop.ts). */ shop: () => string; bills: () => string };
}
const TAB_WORD: Record<GpTab, string> = { passes: "ga_p_passes", gate: "ga_h_t", car: "ga_p_car", road: "ga_o_road", trips: "ga_p_trips" };
const TAB_ICON: Record<GpTab, string> = { passes: "ui-qr", gate: "ui-home", car: "ui-locate", road: "ui-route", trips: "ui-receipt" };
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
  if (!S.pay || list.length) out.push(`<section class="gp-card"><h3>${L.esc(t("ga_p_invite"))}</h3>${S.pay ? "" : L.more?.invite() ?? ""}
    ${list.map((p) => { const multi = p.entries === null, used = p.used.at(-1), state = p.cancelled ? t("ga_p_cancelled") : used && !multi ? t("ga_p_used", { time: L.clock(used) }) : now >= p.until ? t("ga_w_ended") : L.more?.when(p) || t("ga_window", { a: L.clock(p.from), b: L.clock(p.until) }), good = !p.cancelled && (!used || multi) && now < p.until, code = M.g.shortCode(p.id)!; return `<div class="gp-row"><div><strong>${L.esc(p.name)}</strong><span class="sub">${multi && good ? "" : `${L.esc(L.date(p.from))} · `}${L.esc(state)}</span></div>${good ? eyeOnlyHtml({ id: `gp-${p.id}`, act: `gp:show:${p.id}`, on: S.open === p.id, words: { show: t("ga_p_show"), hide: t("ga_p_hide") }, expands: true }) : ""}</div>${good && S.open === p.id ? `<div class="gp-qr">${qrSvg(M.g.passQr(p.id)!, t("ga_p_show"), L.esc)}<p>${L.esc(t("ga_p_code"))}</p><p class="gp-due" dir="ltr">${code.slice(0, 4)} ${code.slice(4)}</p><p class="sub">${L.esc(t("ga_p_offline"))}</p>${L.more?.share(p) ?? ""}${btn(L, `cancel:${p.id}`, "ga_p_cancel", false, !L.online)}</div>` : ""}`; }).join("")}</section>`);
  for (const a of M.accounts().filter((x) => x.kind === "prepaid")) {
    const top = S.pay === a.id;
    out.push(`<section class="gp-card"><h3>${L.esc(L.siteName(a.site ?? ""))}</h3><div class="gp-due"><span class="sub">${L.esc(t("ga_b_balance"))}</span>${eyeMoneyHtml(t, { id: "gate_balance", value: L.money(a.balance), name: t("ga_b_balance") })}</div>${a.balance < a.low ? noticeHtml(t, { level: "warning", text: t("ga_p_low") }) : ""}${top && S.adding ? payStep(S, L, Number(S.text)) : top ? `<p>${L.esc(t("ga_k_amount"))}</p><div class="gp-acts">${AMOUNTS.map((n) => `<button type="button" class="ghost" data-act="gp:add:${n}">${L.esc(L.money(n))}</button>`).join("")}</div>${btn(L, "stop", "cancel")}` : btn(L, `top:${a.id}`, "ga_k_top", false, !L.online)}</section>`);
  }
  if (L.area) {
    const p = M.permit(L.area), a = M.h.areas.find((x) => x.id === L.area)!;
    out.push(`<section class="gp-card"><h3>${L.esc(t("ga_p_permit"))}</h3><p class="sub">${L.esc(L.siteName(a.site))} · ${L.esc(a.name)}</p>${!p ? btn(L, "ask", "ga_p_ask", false, !L.online) : p.state === "waiting" ? `<p>${L.esc(t("ga_p_line", { n: p.place }))}</p>` : p.state === "offered" ? (S.pay === "permit" ? payStep(S, L, a.price) : `<p>${L.esc(t("ga_p_offered", { date: L.date(p.offered! + GATE_RULES.permits.offer_s) }))}</p><p class="gp-due">${L.esc(L.money(a.price))}</p>${btn(L, "permit", "ga_p_take", true, !L.online)}`) : S.pay === "renew" ? payStep(S, L, a.price) : `<p>${L.esc(t("ga_p_until", { date: L.date(p.until!) }))}</p>${now >= M.h.renewFrom(p) ? `<p class="gp-due">${L.esc(L.money(a.price))}</p>${btn(L, "renew", "ga_p_take", true, !L.online)}` : ""}${S.open === "permit" ? `<p>${L.esc(t("ga_h_stop_how"))}</p><div class="gp-acts">${btn(L, "permitend", "ga_st_leave_yes", true, !L.online)}${btn(L, "stop", "cancel")}</div>` : btn(L, "permitstop", "ga_h_stop", false, !L.online)}`}</section>`);
  }
  return told(S, L, "") + out.join("");
}
function carTab(M: LiveMyGates, S: GpState, L: GpLook): string {
  const t = L.t, p = M.parked(), v = M.car(), out: string[] = [];
  if (p) {
    const o = M.g.owed(p.id), out_s = M.g.site(p.site)?.exit_s ?? 0, spot = M.spot();
    out.push(`<section class="gp-card"><h3>${L.esc(L.siteName(p.site))}</h3><p class="sub">${L.esc(t("ga_ticket_is", { n: p.id.slice(2) }))} · ${L.esc(t("ga_came", { time: L.clock(p.came) }))}</p>${S.pay === "stay" ? payStep(S, L, o.due) : o.due ? `<p class="gp-due">${L.esc(t("ga_to_pay", { amount: L.money(o.due) }))}</p>${btn(L, "pay", "ga_k_pay", true, !L.online)}` : p.paid_t ? noticeHtml(t, { level: "success", text: `${t("ga_k_paid", { amount: L.money(p.paid) })}. ${t("ga_k_exit", { time: L.clock(p.paid_t + out_s) })}` }) : `<p>${L.esc(t("ga_k_nothing"))}</p>`}</section>
      <section class="gp-card">${spot ? `<h3>${L.esc(t("ga_p_where"))}</h3><p class="gp-due">${L.esc(spot)}</p>${btn(L, "respot", "ga_p_move")}` : `<label class="gp-f" for="gpSpot"><span>${L.esc(t("ga_p_where"))}</span><input id="gpSpot" data-in="gp:spot" value="${L.esc(S.spot)}" placeholder="${L.esc(t("ga_p_spot_hint"))}" autocomplete="off" maxlength="80"></label>${btn(L, "spot", "save")}`}<p class="sub">${L.esc(t("ga_p_spot_gone"))}</p></section>`);
  }
  if (v) out.push(`<section class="gp-card"><h3>${L.esc(t("ga_p_valet", { n: M.valet ?? "" }))}</h3>${v.state === "parked" ? btn(L, "bring", "ga_p_bring", true, !L.online) : v.state === "asked" ? `<p role="status">${L.esc(t("ga_p_coming", { n: v.ahead }))}</p>` : noticeHtml(t, { level: "success", text: t("ga_p_ready") })}</section>`);
  return told(S, L) + (L.more?.park() ?? "") + (out.join("") || `<section class="gp-card"><p>${L.esc(t("ga_p_no_car"))}</p></section>`);
}
function tripsTab(M: LiveMyGates, S: GpState, L: GpLook): string {
  const t = L.t, rows = M.trips().slice(0, 12);
  return `${told(S, L, S.msg ? "gpText" : "")}<section class="gp-card"><p class="gp-due">${L.esc(t("ga_p_month", { amount: L.money(M.month()) }))}</p>${rows.map((p) => {
    const d = M.dispute(p.id), state = !d ? "" : d.state === "open" ? t("ga_p_looks") : d.state === "upheld" ? t("ga_p_back", { amount: L.money(d.back) }) : t("ga_p_stays", { reason: d.reason });
    return `<div class="gp-row"><div><strong>${L.esc(L.siteName(p.site))}</strong><span class="sub">${L.esc(L.date(p.t))} · ${L.esc(t(p.dir === "in" ? "ga_l_in" : "ga_l_out", { time: L.clock(p.t) }))}</span>${state ? `<span class="sub" role="status">${L.esc(state)}</span>` : ""}</div><div class="gp-end">${p.price ? `<strong>${L.esc(L.money(p.price))}</strong>` : ""}${p.price && !d ? btn(L, `wrong:${p.id}`, "ga_p_wrong") : ""}</div></div>
      ${S.open === p.id && !d ? `<label class="gp-f" for="gpText"><span>${L.esc(t("ga_p_wrong_why"))}</span><input id="gpText" data-in="gp:text" value="${L.esc(S.text)}" placeholder="${L.esc(t("ga_p_wrong_hint"))}" autocomplete="off" maxlength="200"></label><div class="gp-acts">${btn(L, "send", "send", true, !L.online)}${btn(L, "stop", "cancel")}</div>` : ""}`; }).join("") || `<p>${L.esc(t("ga_none"))}</p>`}</section>${L.more?.trips() ?? ""}`;
}
/** Toll roads paid by the person's own phone. Yes and No are the same size, and Stop is always there, with or without the internet. */
function roadTab(M: LiveMyGates, S: GpState, L: GpLook): string {
  const t = L.t, R = L.road!, on = R.r.vehicles.find((v) => v.id === R.vehicle && v.stopped === null), all = R.r.mine(R.vehicle, M.me).sort((a, b) => b.t - a.t || (a.id < b.id ? 1 : -1)), when = (s: number): string => `${L.date(s)} · ${L.clock(s)}`;
  const m = (s: number): string => new Date((s + M.g.offset) * 1000).toISOString().slice(0, 7), month = all.filter((l) => l.state === "counted" && m(l.t) === m(M.g.now())).reduce((n, l) => n + l.price - (l.asked?.back ?? 0), 0);
  const start = `<section class="gp-card"><h3>${L.esc(t("ga_o_head"))}</h3><p>${L.esc(t("ga_o_how"))}</p><p>${L.esc(t("ga_o_private"))}</p><p>${L.esc(t("ga_o_any"))}</p><div class="gp-acts gp-yn">${btn(L, "roadyes", "ga_o_yes", false, !L.online)}${btn(L, "roadno", "ga_o_no")}</div></section>`;
  const mine = on ? `<section class="gp-card"><p>${L.esc(t("ga_o_on", { date: L.date(on.since) }))}</p>${R.waiting ? `<p role="status">${L.icon("status-queued")} ${L.esc(t("ga_o_wait", { n: R.waiting }))}</p>` : ""}${btn(L, "roadstop", "ga_o_stop")}</section>` : start;
  const ask = all.filter((l) => l.state === "look").map((l) => `<section class="gp-card"><h3>${L.esc(t("ga_o_sure"))}</h3><p><strong>${L.esc(R.name(l.stretch))}</strong> · ${L.esc(when(l.t))}</p><p>${L.esc(t("ga_o_sure_how", { amount: L.money(R.r.cost(l.id)) }))}</p><div class="gp-acts gp-yn">${btn(L, `drove:${l.id}`, "ga_o_drove", false, !L.online)}${btn(L, `notdrove:${l.id}`, "ga_o_not", false, !L.online)}</div></section>`).join("");
  const rows = all.filter((l) => l.state !== "look").slice(0, 12), list = rows.length || on ? `<section class="gp-card"><p class="gp-due">${L.esc(t("ga_p_month", { amount: L.money(month) }))}</p>${rows.map((l) => {
    const a = l.asked, state = a ? a.state === "open" ? t("ga_p_looks") : a.state === "refused" ? t("ga_p_stays", { reason: a.reason }) : a.back && l.state === "counted" ? t("ga_p_back", { amount: L.money(a.back) }) : t("ga_o_free") : l.state === "left_out" ? t("ga_o_free") : l.bill ? t("ga_o_bill") : "";
    return `<div class="gp-row"><div><strong>${L.esc(R.name(l.stretch))}</strong><span class="sub">${L.esc(when(l.t))} · ${L.esc(R.km(R.r.stretches.find((s) => s.id === l.stretch)!.metres))}</span>${state ? `<span class="sub" role="status">${L.esc(state)}</span>` : ""}</div><div class="gp-end">${l.state === "counted" ? `<strong>${L.esc(L.money(l.price))}</strong>${a ? "" : btn(L, `wrong:${l.id}`, "ga_p_wrong")}` : ""}</div></div>
      ${S.open === l.id && !a ? `<label class="gp-f" for="gpText"><span>${L.esc(t("ga_p_wrong_why"))}</span><input id="gpText" data-in="gp:text" value="${L.esc(S.text)}" placeholder="${L.esc(t("ga_p_wrong_hint"))}" autocomplete="off" maxlength="200"></label><div class="gp-acts">${btn(L, "sendroad", "send", true, !L.online)}${btn(L, "stop", "cancel")}</div>` : ""}`; }).join("") || `<p>${L.esc(t("ga_o_none"))}</p>`}<p class="sub">${L.esc(t("ga_o_only", { n: GATE_RULES.road_phone.keep_days }))}</p></section>` : "";
  return told(S, L, S.msg ? "gpText" : "") + (L.more?.bills() ?? "") + ask + mine + (L.map ? `<section class="gp-card"><h3>${L.esc(t("ga_mp_t"))}</h3><div data-gatemap></div></section>` : "") + list;
}
export function gpHtml(M: LiveMyGates, S: GpState, L: GpLook): string {
  return `<div class="gp-tabs" role="tablist" data-order="fixed" data-why="most_used">${GP_TABS.filter((k) => (k !== "road" || L.road) && (k !== "gate" || L.more)).map((k) => `<button type="button" role="tab" aria-selected="${S.tab === k}" data-act="gp:tab:${k}">${L.icon(TAB_ICON[k])}<span>${L.esc(L.t(TAB_WORD[k]))}${k === "gate" && L.more?.alone() ? ` (${L.more.alone()})` : ""}</span></button>`).join("")}</div><div class="gp-body gp-${S.tab}" role="tabpanel" data-wait-area data-shape="list">${S.tab === "passes" ? passesTab(M, S, L) : S.tab === "gate" ? `${L.more?.shop() ?? ""}${L.more?.gate() ?? ""}` : S.tab === "car" ? carTab(M, S, L) : S.tab === "road" && L.road ? roadTab(M, S, L) : tripsTab(M, S, L)}</div>`;
}
const WHY: Record<string, readonly [string, string]> = { needs_internet: ["ga_p_not_done", "fd_go_online"], someone_there: ["ga_p_not_done", "ga_b_not_open"], lane_closed: ["ga_p_not_done", "ga_b_not_open"], reason_missing: ["ga_need_reason", "ga_need_how"] };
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
  if (k === "renew") S.pay = "renew"; if (k === "permitstop") S.open = "permit"; if (k === "permitend" && L.area) { const p = M.permit(L.area); if (p && say(M.h.stop(p.id, M.me), "ga_h_stopped")) S.open = ""; }
  if (k === "show") S.open = S.open === v ? "" : v;
  if (k === "cancel") { if (say(M.cancel(v), "ga_p_cancelled")) S.open = ""; }
  if (k === "spot") { M.leftAt(S.spot); S.spot = ""; }
  if (k === "respot") { S.spot = M.spot(); M.leftAt(""); }
  if (k === "bring") say(M.bring(), "");
  if (k === "wrong") Object.assign(S, { open: S.open === v ? "" : v, text: "" });
  if (k === "send" && say(M.wrong(S.open, S.text), "ga_p_looks")) Object.assign(S, { open: "", text: "" });
  const R = L.road;
  if (R) {
    if (k === "roadyes") say(R.start(), "");
    if (k === "roadno") S.good = "ga_o_before";
    if (k === "roadstop") say(R.r.stop(R.vehicle, M.me), "ga_o_stopped");
    if (k === "drove" || k === "notdrove") say(R.r.answer(v, k === "drove", M.me), "saved");
    if (k === "sendroad" && say(R.r.wrong(S.open, S.text, M.me), "ga_p_looks")) Object.assign(S, { open: "", text: "" });
  }
  if (k === "way" && L.online) {
    const w = GATE_RULES.pay.ways.find((x) => x === v && x !== "cash"); if (!w) return null;
    if (S.pay === "permit" || S.pay === "renew") { S.way = w; return S.pay; }
    const r = S.pay === "stay" ? M.pay(w) : M.topUp(S.pay, w, Number(S.text)); if (!r.ok) { say(r, ""); return null; } S.way = w; return r.id!;
  }
  return null;
}
