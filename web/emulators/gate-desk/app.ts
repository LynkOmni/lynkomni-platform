/** LynkGate operator desk (build section 9; GATE UPDATE, master blueprint section 90, emulator gate.operator_desk). The Storefront side
 *  of LynkGate: a car park, an estate or a toll road sells passes, season permits and valet parking to the public, gives money back,
 *  settles charges a driver says are wrong and shares each month's income. Every person signs in with their own PIN; a cashier sells,
 *  a manager who did not sell gives money back and decides, and nobody approves a month they prepared. The real engines are
 *  ts/src/gatedesklive.ts LiveGateDesk on LiveGate and LiveGatePlace. Cash works with no connection. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { eyeOnlyHtml } from "../../../ts/src/eye.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { GATE_RULES } from "../../../ts/src/gate.generated.js";
import { LiveGate } from "../../../ts/src/gatelive.js";
import type { GtRes, GtWay } from "../../../ts/src/gatelive.js";
import { LiveGateDesk } from "../../../ts/src/gatedesklive.js";
import { LiveRoadCharge } from "../../../ts/src/gateroadlive.js";
import type { GkSale } from "../../../ts/src/gatedesklive.js";
import { LiveGatePlace } from "../../../ts/src/gateplacelive.js";
import { qrSvg } from "../../../ts/src/qr.js";
import { readUnits } from "../../../ts/src/freetools.js";
import { gvNotes, gvTyped } from "../../../ts/src/gateview.js";

declare const DATA: Build & { brand: { body: string } };
const DESK_TABS = ["sell", "permits", "valet", "wrong", "shares"] as const;
type View = (typeof DESK_TABS)[number] | "drawer";
const S: PanelState & { view: View; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "sell", ticks: 0 };
/** What the person at the desk typed. "pick" is what is being paid for (item:id or permit:id), "back" the sale or charge being decided. */
const F = { pick: "", name: "", plate: "", ticket: "", given: "", reason: "", count: "", hand: "", land: "", oper: "", back: "", show: "", msg: "", how: "", at: "", done: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person at the desk signs in with their own PIN, so every sale is theirs. 8642 is
 *  the sample duress PIN: the desk looks the same but shows no sales, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "m1", name: "Eric", role: "manager", pin: "2580", duress: "8642" },
  { person: "c1", name: "Nadia", role: "cashier", pin: "1357" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "gate-desk", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample car park
const NAME: Record<string, string> = { c1: "Nadia", m1: "Eric", o1: "Grace" };
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.role })), H = 3600, DAY_LONG = 24 * H;
let SHIFT = 0;                                                     // the sample's sales and stays began earlier
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
const me = (): string => GATE.me()?.person ?? "";
let P = new LiveGate(PEOPLE, "sample", now), PL = new LiveGatePlace(P), DESK = new LiveGateDesk(P, PL), SITE = "", AREA = "", CARDS: { pay: string; at: number }[] = [], BACKS: { sale: string; at: number }[] = [];
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const money = (n: number): string => C.money(n), clock = (s: number): string => C.clock(s * 1000), date = (s: number): string => C.date(s * 1000);
const drawer = (): string => P.drawers.find((d) => d.who === me() && d.closed === null)?.id ?? "";
const PATH = "/external/gate/desk";
/** The operator's toll roads paid by drivers' phones: here only a stretch its driver asked about is ever seen. */
const ROADS = [{ id: "r2", name: "River Bridge", metres: 2_400 }];
let RC: LiveRoadCharge;
function clear(): void { for (const k of ["pick", "name", "plate", "ticket", "given", "reason", "count", "hand", "back", "msg", "how", "at"] as const) F[k] = ""; }
/** The month that is over: from its first day to the first day of this one. */
function lastMonth(): [number, number] { const d = new Date(Date.now()), a = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1) / 1000, b = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; return [a, b]; }
const goTo = (when: number): void => { SHIFT = when - Math.floor(Date.now() / 1000); };
function seed(): void {
  P = new LiveGate(PEOPLE, "sample", now); PL = new LiveGatePlace(P); DESK = new LiveGateDesk(P, PL); CARDS = []; BACKS = []; clear(); F.done = ""; F.show = ""; const [from] = lastMonth(); goTo(from + DAY_LONG);
  SITE = P.addSite({ name: "City Car Park", kind: "parking", currency: C.pack().currency, exit_s: 900, parking: { free_s: 900, steps: [{ up_to_s: H, price: 200 }, { up_to_s: 3 * H, price: 500 }], block_s: H, block: 100, day_max: 1500 } }, "m1").id!;
  const IN = P.addLane({ site: SITE, name: "1", dir: "in", types: ["plate", "manual"] }, "m1").id!, OUT = P.addLane({ site: SITE, name: "2", dir: "out", types: ["plate", "manual"] }, "m1").id!;
  DESK.addItem({ site: SITE, kind: "pass", name: "ga_d_day", days: 1, entries: null, price: 1500 }, "m1"); const month = DESK.addItem({ site: SITE, kind: "pass", name: "ga_d_month", days: 30, entries: null, price: 12_000 }, "m1").id!; DESK.addItem({ site: SITE, kind: "valet", name: "ga_d_vp", days: 0, entries: null, price: 800 }, "m1");
  const drive = (plate: string, came: number, hours: number): string => { goTo(came); P.arrive(IN, { plate }); P.through(P.open(IN, "c1").id!, 1); goTo(came + hours * H); const a = P.arrive(OUT, { plate }); if ("due" in a) P.payHere(OUT, "cash", "c1", a.due); const r = P.open(OUT, "c1"); P.through(r.id!, 1); return r.id!; };
  P.openDrawer(SITE, "c1", 5000); drive("LK 317 B", from + 2 * DAY_LONG, 2); drive("LK 588 C", from + 3 * DAY_LONG, 5); DESK.sell(month, { name: "Esi Owusu", plate: "LK 204 A" }, "cash", "c1", 12_000);
  const nowS = Math.floor(Date.now() / 1000), wrong = drive("LK 317 B", nowS - 30 * H, 5); P.dispute(wrong, "driver", t("ga_p_wrong_hint")); P.closeDrawer(P.drawers[0]!.id, P.expected(P.drawers[0]!.id), "c1"); SHIFT = 0;
  RC = new LiveRoadCharge(ROADS, { classes: { car: 0 }, per_km: { car: 12 } }, PEOPLE, now); goTo(nowS - 50 * H); RC.join({ vehicle: "LK 204 A", driver: "driver", cls: "car", reader: "phone", device: "phone", yes: true }); SHIFT = 0;
  const road = RC.driven({ device: "phone", seq: 1, stretch: "r2", t: nowS - 26 * H, sure: true }); RC.wrong(road.id!, t("ga_p_wrong_hint"), "driver");
  AREA = PL.addArea({ site: SITE, name: "A", permits: 2, days: 30, price: 9000 }, "m1").id!; const held = PL.ask(AREA, "Kofi Mensah", "LK 741 D").id!; PL.take(held, 9000, "m1"); PL.ask(AREA, "Aline Uwase", "LK 852 E"); PL.ask(AREA, "Omar Diallo", "LK 963 F");
  for (const [code, spot, state] of [["41", "B4", 1], ["42", "B5", 2], ["43", "C1", 0]] as const) { const v = PL.park({ site: SITE, code, spot, before: ["1", "2", "3", "4"] }, "m1").id!; if (state) PL.bring(code); if (state === 2) PL.brought(v, ["1", "2", "3", "4"], "m1"); }
  DESK.setShares(SITE, [{ who: "land", bp: 7000 }, { who: "oper", bp: 3000 }], "m1"); shareBoxes();
}
const shareBoxes = (): void => { const s = DESK.shares[SITE] ?? []; F.land = gvTyped(s[0]?.bp ?? 0, 2); F.oper = gvTyped(s[1]?.bp ?? 0, 2); };
const label = (s: string): string => (s.startsWith("ga_d_") ? t(s as string) : s);
const boss = (): boolean => GATE.role() === "manager" || GATE.role() === "owner";

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [...DESK_TABS.map((v): Entry => ({ id: v, kind: "action", title: t(TAB_WORD[v]), act: `view:${v}` })), ...(GATE.limited ? [] : [{ id: "drawer", kind: "action", title: t("cash_in_drawer"), act: "view:drawer" } as Entry])],
  account: () => sampleAccount(t, GATE.role() || "cashier", ["cashier", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const TAB_WORD = { sell: "ga_d_sell", permits: "ga_d_permits", valet: "ga_d_valet", wrong: "ga_d_wrong", shares: "ga_d_shares" } as const;
const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const field = (id: string, key: string, word: string, hint: string, value: string, mode = ""): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><input id="${id}" data-field="${key}" value="${esc(value)}" placeholder="${esc(hint)}" autocomplete="off"${mode ? ` inputmode="${mode}"` : ""}></label>`;
const error = (where: string, id: string): string => (F.msg && F.at === where ? noticeHtml(t, { level: "error", text: F.msg, field: id, how: F.how }) : "");
const tabsHtml = (): string => `<div class="tabs" role="tablist" data-order="fixed" data-why="most_used">${DESK_TABS.map((v) => `<button type="button" role="tab" aria-selected="${S.view === v}" data-act="view:${v}">${esc(t(TAB_WORD[v]))}</button>`).join("")}</div>`;
const cards = (): { way: GtWay; word: string }[] => ([["contactless", "method_card", "card"], ["mobile_money", "method_mobile_money", "mobile_money"]] as const).filter(([, , m]) => S.online && C.methodOk(m, S.realUser)).map(([way, word]) => ({ way, word }));
/** Taking the money for what was picked: cash from the person's own drawer, or a card or phone that waits for its provider. */
function payHtml(due: number): string {
  if (CARDS.length) return `<p>${chip("sent")} ${esc(t("waiting_partner"))}</p>`;
  const others = cards().map((c) => `<button class="secondary" data-act="pay:${c.way}">${esc(t(c.word))}</button>`).join("");
  if (!drawer()) return `${noticeHtml(t, { level: "info", text: t("ga_need_drawer") })}<div class="acts"><button class="primary" data-act="view:drawer">${esc(t("ga_start"))}</button>${others}</div>`;
  const g = readUnits(F.given, decimals()), back = g !== null && g >= due ? g - due : null;
  return `${error("given", "gGiven")}<div class="acts" role="group" aria-label="${esc(t("tendered"))}">${gvNotes(due).map((n) => `<button class="secondary" data-act="given:${n}" aria-pressed="${g === n}">${esc(money(n))}</button>`).join("")}</div>
    ${field("gGiven", "given", "tendered", gvTyped(due, decimals()), F.given, "decimal")}<p class="back" id="gBack">${esc(back ? t("ga_give_back", { amount: money(back) }) : "")}</p><div class="acts"><button class="primary" data-act="pay:cash">${esc(t("ga_take_cash"))}</button>${others}<button class="secondary" data-act="drop">${esc(t("cancel"))}</button></div>`;
}
const due = (): number => { const [k, id] = F.pick.split(":"); return k === "item" ? DESK.items.find((i) => i.id === id)?.price ?? 0 : PL.areas.find((a) => a.id === PL.permits.find((p) => p.id === id)?.area)?.price ?? 0; };
function sellView(): string {
  const one = DESK.items.find((i) => F.pick === `item:${i.id}`), rows = [...DESK.sales].reverse().slice(0, 6);
  return `<div class="cols">${DESK.items.filter((i) => i.on).map((i) => `<section class="col" aria-labelledby="i_${i.id}"><h3 id="i_${i.id}">${esc(label(i.name))}</h3><p>${esc(money(i.price))}</p>${i.kind === "pass" ? `<p class="sub">${esc(t("ga_d_days", { n: i.days }))}</p>` : ""}<button class="${one?.id === i.id ? "secondary" : "primary"}" data-act="pick:item:${i.id}" aria-pressed="${one?.id === i.id}"${CARDS.length ? " disabled" : ""}>${esc(t("ga_d_sell"))}</button></section>`).join("")}</div>
    ${one ? `<section class="card" aria-labelledby="c_p"><h3 id="c_p">${esc(label(one.name))} · ${esc(money(one.price))}</h3>${one.kind === "pass" ? `${error("name", "gName")}<div class="two">${field("gName", "name", "ga_d_name", "Esi Owusu", F.name)}${field("gPlate", "plate", "ga_plate", "LK 204 A", F.plate)}</div>` : `${error("ticket", "gTicket")}${field("gTicket", "ticket", "ga_d_ticket", "43", F.ticket, "numeric")}`}${payHtml(one.price)}</section>` : ""}
    <section class="card" aria-labelledby="c_s"><h3 id="c_s">${esc(t("ga_d_sales"))}</h3>${rows.length ? rows.map(saleHtml).join("") : `<p class="sub">${esc(t("ga_none"))}</p>`}</section><div class="acts"><button class="secondary" data-act="view:drawer">${esc(drawer() ? t("ga_end") : t("ga_start"))}</button></div>`;
}
/** Several short facts on one line, each kept in its own reading direction. */
const facts = (...l: string[]): string => l.filter(Boolean).map((x) => `<bdi>${esc(x)}</bdi>`).join(" · ");
const SALE = { waiting: "sent", sold: "confirmed", failed: "failed", refund_due: "failed", going_back: "sent", given_back: "confirmed" } as const;
function saleHtml(s: GkSale): string {
  const what = s.kind === "permit" ? t("ga_p_permit") : s.kind === "valet" ? t("ga_d_vp") : label(DESK.items.find((i) => i.id === s.ref)?.name ?? ""), who = s.kind === "valet" ? "" : s.name, code = s.pass ? P.shortCode(s.pass) : null;
  const can = s.state === "refund_due" || (s.state === "sold" && s.kind !== "permit" && !P.passes.find((p) => p.id === s.pass)?.used.length && PL.valet.find((v) => v.id === s.ref)?.state !== "given");
  return `<div class="row"><div><strong>${esc([what, who].filter(Boolean).join(" · "))}</strong><span class="sub">${facts(`${date(s.t)} ${clock(s.t)}`, money(s.amount), NAME[s.by] ?? "")}</span>${s.back ? `<span>${esc(s.state === "given_back" ? t("ga_p_back", { amount: money(s.amount) }) : t("ga_d_back_way"))}</span>` : s.state === "refund_due" ? `<span>${esc(t("ga_d_due"))}</span>` : ""}</div>${chip(SALE[s.state])}${code && s.state === "sold" ? `${eyeOnlyHtml({ id: `gd-${s.id}`, act: `show:${s.id}`, on: F.show === s.id, words: { show: t("ga_p_show"), hide: t("ga_p_hide") }, expands: true })}` : ""}${can && F.back !== s.id ? `<button class="secondary" data-act="ask:${s.id}">${esc(t("ga_d_back"))}</button>` : ""}</div>${code && F.show === s.id && s.state === "sold" ? `<div class="qr">${qrSvg(P.passQr(s.pass!)!, t("ga_p_show"), esc)}<p>${esc(t("ga_p_code"))}</p><p class="code" dir="ltr">${code.slice(0, 4)} ${code.slice(4)}</p></div>` : ""}${F.back === s.id ? whyHtml(`<button class="primary" data-act="giveback">${esc(t("ga_d_back"))}</button>`, t("ga_d_hint")) : ""}`;
}
const whyHtml = (acts: string, hint: string): string => `<div class="card">${error("reason", "gReason")}${field("gReason", "reason", "ga_reason", hint, F.reason)}<div class="acts">${acts}<button class="secondary" data-act="ask:">${esc(t("cancel"))}</button></div></div>`;
function permitsView(): string {
  PL.tick(); const a = PL.areas.find((x) => x.id === AREA)!, L = PL.permits.filter((p) => p.area === AREA && ["held", "offered", "waiting"].includes(p.state)), free = a.permits - L.filter((p) => p.state !== "waiting").length;
  return `<section class="card" aria-labelledby="c_a"><h3 id="c_a">${esc(t("ga_p_permit"))} · ${esc(a.name)}</h3><p>${facts(money(a.price), t("ga_d_days", { n: a.days }))}</p><p class="sub">${esc(t("ga_d_free", { n: Math.max(0, free) }))} · ${esc(t("ga_d_line", { n: L.filter((p) => p.state === "waiting").length }))}</p>
    ${L.map((p) => { const state = p.state === "held" ? t("ga_p_until", { date: date(p.until!) }) : p.state === "offered" ? t("ga_d_offered", { date: date(p.offered! + GATE_RULES.permits.offer_s) }) : t("ga_p_line", { n: PL.place(p.id) }), on = F.pick === `permit:${p.id}`;
      return `<div class="row"><div><strong>${esc(p.who)}</strong><span class="sub">${esc(state)}</span></div>${p.state === "offered" && !on && !CARDS.length ? `<button class="primary" data-act="pick:permit:${p.id}">${esc(t("ga_d_pay"))}</button>` : ""}${p.state === "held" && boss() ? `<button class="secondary" data-act="end:${p.id}">${esc(t("ga_d_end"))}</button>` : ""}</div>${on ? payHtml(a.price) : ""}`; }).join("")}</section>`;
}
function valetView(): string {
  const L = PL.valet.filter((v) => v.site === SITE && v.state !== "given").sort((x, y) => (x.asked ?? Infinity) - (y.asked ?? Infinity));
  return `<section class="card" aria-labelledby="c_h"><h3 id="c_h">${esc(t("ga_d_hand"))}</h3>${error("hand", "gHand")}${field("gHand", "hand", "ga_d_ticket", "42", F.hand, "numeric")}<div class="acts"><button class="primary" data-act="hand">${esc(t("ga_d_hand"))}</button></div></section>
    <section class="card" aria-labelledby="c_v"><h3 id="c_v">${esc(t("ga_d_valet"))}</h3>${L.length ? L.map((v) => `<div class="row"><div><strong>${esc(t("ga_d_spot", { spot: v.spot }))}</strong>${v.state === "parked" ? "" : `<span class="sub">${esc(t(v.state === "brought" ? "ga_d_door" : "ga_d_bring"))}</span>`}</div>${DESK.paid(v.id)?.state === "sold" ? `<span class="tag">${esc(t("ga_k_paid", { amount: money(DESK.paid(v.id)!.amount) }))}</span>` : ""}</div>`).join("") : `<p class="sub">${esc(t("ga_none"))}</p>`}</section>`;
}
function wrongView(): string {
  const L = [...P.disputes.map((d) => { const p = P.passed.find((x) => x.id === d.passed)!; return { ...d, at: p.t, price: p.price, who: p.by ? t("ga_by", { name: NAME[p.by] ?? "" }) : "" }; }),
    ...RC.asked(me()).map((l) => ({ id: l.id, text: l.asked!.text, state: l.asked!.state, back: l.asked!.back, reason: l.asked!.reason, at: l.t, price: l.price, who: ROADS.find((x) => x.id === l.stretch)?.name ?? "" }))].sort((a, b) => b.at - a.at);
  return `<section class="card" aria-labelledby="c_w"><h3 id="c_w">${esc(t("ga_d_wrong"))}</h3>${L.length ? L.map((d) => { const state = d.state === "open" ? "" : d.state === "upheld" ? t("ga_p_back", { amount: money(d.back) }) : t("ga_p_stays", { reason: d.reason });
    return `<div class="row"><div><strong>${esc(d.text)}</strong><span class="sub">${facts(`${date(d.at)} ${clock(d.at)}`, money(d.price), d.who)}</span>${state ? `<span>${esc(state)}</span>` : ""}</div>${d.state === "open" && F.back !== d.id ? (boss() ? `<button class="primary" data-act="ask:${d.id}">${esc(t("ga_check"))}</button>` : `<span class="sub">${esc(t("fd_ask_manager"))}</span>`) : ""}</div>${F.back === d.id ? whyHtml(`<button class="primary" data-act="settle:yes">${esc(t("ga_p_pl_back"))}</button><button class="secondary" data-act="settle:no">${esc(t("ga_p_pl_keep"))}</button>`, t("ga_reason_hint")) : ""}`; }).join("") : `<p class="sub">${esc(t("ga_none"))}</p>`}</section>`;
}
function sharesView(): string {
  if (!boss()) return noticeHtml(t, { level: "info", text: t("ga_d_money") });
  const [from] = lastMonth(), m = DESK.months.find((x) => x.from === from), who = (k: string): string => t(k === "land" ? "ga_d_land" : "ga_d_oper"), line = (w: string, n: number, all = false): string => `<dt${all ? ' class="all"' : ""}>${esc(w)}</dt><dd${all ? ' class="all"' : ""}>${esc(money(n))}</dd>`;
  return `<section class="card" aria-labelledby="c_m"><h3 id="c_m">${esc(new Intl.DateTimeFormat(C.locale(), { month: "long", year: "numeric", timeZone: "UTC" }).format(from * 1000))}</h3>${m ? `<dl class="sum">${line(t("ga_d_gates"), m.gates)}${line(t("ga_d_desk"), m.sales)}${line(t("ga_d_out"), m.back)}${line(t("ga_d_total"), m.total, true)}${m.parts.map((p) => line(`${who(p.who)} · ${gvTyped(p.bp, 2)}%`, p.amount)).join("")}</dl>${m.approved ? `<p>${esc(t("ga_d_done", { name: NAME[m.approved] ?? "" }))}</p><p class="sub">${esc(t("ga_d_later"))}</p>` : `<p class="sub">${esc(t("ga_d_wait"))}</p>${m.by === me() ? "" : `<div class="acts"><button class="primary" data-act="approve:${m.id}">${esc(t("ga_d_ok"))}</button></div>`}`}` : `<div class="acts"><button class="primary" data-act="prepare">${esc(t("ga_d_prep"))}</button></div>`}</section>
    <section class="card" aria-labelledby="c_q"><h3 id="c_q">${esc(t("ga_d_who"))}</h3>${error("land", "gLand")}<div class="two">${field("gLand", "land", "ga_d_land", "70.00", F.land, "decimal")}${field("gOper", "oper", "ga_d_oper", "30.00", F.oper, "decimal")}</div><div class="acts"><button class="secondary" data-act="keep" data-saves>${esc(t("ga_d_keep"))}</button></div></section>`;
}
/** Each person counts their own drawer at the start and at the end; the difference is shown, never hidden. */
function drawerView(): string {
  const d = drawer();
  return `${backLink()}<h2>${esc(t(d ? "ga_end" : "ga_start"))}</h2><section class="card">${error("count", "gCount")}${field("gCount", "count", "ga_start_cash", gvTyped(5000, decimals()), F.count, "decimal")}<div class="acts"><button class="primary" data-act="count" data-saves>${esc(t(d ? "ga_end" : "ga_start"))}</button></div></section>`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "gate.operator_desk", "Operator desk", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The operator desk is a computer or a tablet with a touch screen, or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): each tab and the drawer; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "sell" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { if (TRAIL?.canBack()) { clear(); TRAIL.back(); } else { clear(); S.view = "sell"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-gate")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  const done = F.done ? noticeHtml(t, { level: "success", text: F.done }) : "";
  if (GATE.limited) return `${tabsHtml()}<p class="sub">${esc(t("ga_none"))}</p>`;            // the quiet view under duress: nothing to sell, nothing to see
  if (S.view === "drawer") return drawerView();
  return `${tabsHtml()}${done}${S.view === "sell" ? sellView() : S.view === "permits" ? permitsView() : S.view === "valet" ? valetView() : S.view === "wrong" ? wrongView() : sharesView()}`;
}
const tell = (at: string, word: string, how: string): void => { F.at = at; F.msg = t(word); F.how = t(how); };
/** Why something was not done, said beside the box it is about. */
function no(r: GtRes): void {
  const w: Record<string, readonly [string, string, string]> = { name_missing: ["name", "ga_d_need_name", "ga_need_how"], plate: ["name", "ga_k_not_found", "fd_type_again"], ticket_unknown: [S.view === "valet" ? "hand" : "ticket", "ga_d_no_ticket", "fd_type_again"], already: ["ticket", "ga_w_used", "fd_type_again"], not_enough: ["given", "ga_short", "fd_type_again"], not_brought: ["hand", "ga_d_not_yet", "fd_type_again"],
    reason_missing: ["reason", "ga_need_reason", "ga_need_how"], needs_manager: ["reason", "ga_p_not_done", "fd_ask_manager"], needs_second: ["reason", S.view === "wrong" ? "ga_d_yours" : "ga_d_other", "fd_ask_manager"], no_drawer: [F.back ? "reason" : "given", "ga_need_drawer", "ga_start"], shares: ["land", "ga_d_hundred", "fd_type_again"] };
  const [at, word, how] = w[r.why ?? ""] ?? ["given", "ga_p_not_done", "fd_type_again"]; tell(at, word, how);
}
function act(a: string): void {
  if (GATE.act(a)) { if (!GATE.open) { clear(); F.done = ""; F.show = ""; S.view = "sell"; } return; }
  const [k = "", v = "", x = ""] = a.split(":");
  if (k === "back") { back(); return; }
  if (GATE.limited) { if (k === "view" && (DESK_TABS as readonly string[]).includes(v)) S.view = v as View; draw(); return; }
  F.done = ""; F.msg = ""; F.how = ""; F.at = "";
  if (k === "view") { if (v !== "drawer") { if (!CARDS.length) clear(); } if (v === "shares") shareBoxes(); F.count = ""; S.view = v as View; }
  else if (k === "pick") { const p = `${v}:${x}`; clear(); F.pick = p; }
  else if (k === "drop") clear();
  else if (k === "given") F.given = gvTyped(Number(v), decimals());
  else if (k === "pay") pay(v as GtWay);
  else if (k === "show") F.show = F.show === v ? "" : v;
  else if (k === "ask") { clear(); F.back = v; }
  else if (k === "giveback") { const id = F.back, r = DESK.giveBack(id, F.reason, me()); if (!r.ok) { if (r.why === "not_enough") tell("reason", "ga_d_drawer_low", "fd_ask_manager"); else no(r); } else { const s = DESK.sales.find((q) => q.id === id)!; if (s.state === "going_back") BACKS.push({ sale: id, at: Date.now() }); clear(); F.done = s.state === "going_back" ? t("ga_d_back_way") : t("ga_p_back", { amount: money(s.amount) }); } }
  else if (k === "settle") { const r = (P.disputes.some((d) => d.id === F.back) ? P : RC).settle(F.back, v === "yes", F.reason, me()); if (r.ok) clear(); else no(r); }
  else if (k === "end") PL.stop(v, me());
  else if (k === "hand") { const r = PL.handBack(F.hand, me()); if (r.ok) clear(); else no(r); }
  else if (k === "prepare") { const [from, until] = lastMonth(); DESK.prepare(SITE, from, until, me()); }
  else if (k === "approve") DESK.approve(v, me());
  else if (k === "keep") { const l = readUnits(F.land, 2), o = readUnits(F.oper, 2), r = l === null || o === null ? { ok: false, why: "shares" } : DESK.setShares(SITE, [{ who: "land", bp: l }, { who: "oper", bp: o }], me()); if (r.ok) F.done = t("ga_d_kept"); else no(r); }
  else if (k === "count") countDrawer();
  draw();
}
function pay(way: GtWay): void {
  const [k, id = ""] = F.pick.split(":"), g = way === "cash" ? readUnits(F.given || gvTyped(due(), decimals()), decimals()) : 0; if (g === null) { tell("given", "ga_bad_amount", "fd_type_again"); return; }
  const r = k === "permit" ? DESK.permit(id, way, me(), g) : DESK.sell(id, { name: F.name, plate: F.plate, ticket: F.ticket }, way, me(), g); if (!r.ok) { no(r); return; }
  const s = DESK.sales.at(-1)!; if (s.state === "waiting") { CARDS.push({ pay: s.pay, at: Date.now() }); return; }
  sold(s, r.change ?? 0);
}
function sold(s: GkSale, change: number): void { clear(); F.show = s.pass ? s.id : ""; F.done = [s.state === "refund_due" ? t("ga_d_due") : s.pass ? t("ga_p_made") : t("ga_k_paid", { amount: money(s.amount) }), change ? t("ga_give_back", { amount: money(change) }) : ""].filter(Boolean).join(" "); if (s.pass) S.view = "sell"; }
function countDrawer(): void {
  const n = readUnits(F.count, decimals()); if (n === null) { tell("count", "ga_bad_amount", "fd_type_again"); return; }
  const d = drawer(); F.count = "";
  if (d) { const r = P.closeDrawer(d, n, me()); clear(); F.done = r.off ? t("ga_difference", { amount: money(r.off) }) : t("no_difference"); S.view = "sell"; }
  else { P.openDrawer(SITE, me(), n); S.view = F.pick.startsWith("permit") ? "permits" : "sell"; }
}
/** The partner answers a moment later (a sample answer here); only that answer makes the pass or sends the money back. */
function answers(): boolean {
  const ready = <T extends { at: number }>(l: T[]): T[] => l.filter((c) => S.online && Date.now() - c.at > 1500), a = ready(CARDS), b = ready(BACKS); if (!a.length && !b.length) return false;
  CARDS = CARDS.filter((c) => !a.includes(c)); BACKS = BACKS.filter((c) => !b.includes(c));
  for (const c of a) { DESK.answered(c.pay, true); sold(DESK.sales.find((s) => s.pay === c.pay)!, 0); } for (const c of b) DESK.sentBack(c.sale); return true;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", ...DESK_TABS, "sell_pass", "card_waiting", "sold", "no_name", "money_back", "permit_pay", "no_car", "decide", "month_ready", "not_hundred", "drawer_start"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); clear(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); S.view = "sell"; const item = DESK.items[0]!.id;
      if ((DESK_TABS as readonly string[]).includes(k)) act(`view:${k}`);
      if (["sell_pass", "sold", "no_name", "permit_pay", "money_back"].includes(k)) P.openDrawer(SITE, me(), 20_000);
      if (["sell_pass", "sold", "no_name", "card_waiting"].includes(k)) act(`pick:item:${item}`);
      if (k === "sold" || k === "card_waiting") { F.name = "Esi Owusu"; act(k === "sold" ? "given:2000" : "pay:contactless"); if (k === "sold") act("pay:cash"); } if (k === "no_name") act("pay:cash");
      if (k === "money_back") { act(`ask:${DESK.sales[0]!.id}`); act("giveback"); }
      if (k === "permit_pay") { act("view:permits"); act(`pick:permit:${PL.permits.find((p) => p.state === "offered")!.id}`); }
      if (k === "no_car") { act("view:valet"); F.hand = "99"; act("hand"); }
      if (k === "decide") { act("view:wrong"); act(`ask:${P.disputes[0]!.id}`); act("settle:yes"); }
      if (k === "month_ready") { const [from, until] = lastMonth(); DESK.prepare(SITE, from, until, "o1"); act("view:shares"); }
      if (k === "not_hundred") { act("view:shares"); F.land = "60.00"; act("keep"); }
      if (k === "drawer_start") act("view:drawer");
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? "", v = plain(el.value).slice(0, 120);
    if (f && f in F) (F as Record<string, string>)[f] = v;
    if (f === "given" && F.pick) { const g = readUnits(v, decimals()), b = document.getElementById("gBack"); if (b) b.textContent = g !== null && g > due() ? t("ga_give_back", { amount: money(g - due()) }) : ""; } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); P.online = S.online; if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (answers() || GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
