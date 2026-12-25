/** LynkBooking front desk (build section 8; BOOKING UPDATE, master blueprint 64, emulator booking.front_desk). A tablet or a computer at
 *  the desk: a person signs in with their own PIN and sees who is still to come today and who is here. They check a ticket, check a
 *  guest in, take cash, mark someone who did not come, cancel, and book a guest who walks in, always from what is really free. It works
 *  with no internet: check-ins and cash are kept on the device, and a new booking is confirmed when the internet is back. The rules are
 *  ts/src/booklive.ts. A house with rooms also has every room with its cleaning, and the guest's bill, on ts/src/hotellive.ts. No event carries a name. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { sha256, shaHex, shaUtf8 } from "../../../ts/src/sha256.js";
import { BookHouse } from "../../../ts/src/bookhouse.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, pick, plain, randomBelow, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { BhLook } from "../../../ts/src/bookhouse.js";
import { bkAt, bkDate } from "../../../ts/src/booklive.js";
import type { Bk } from "../../../ts/src/booklive.js";
import { HT_ADD, HT_KIND, LiveHotel, htMinor } from "../../../ts/src/hotellive.js";
import type { HtKind } from "../../../ts/src/hotellive.js";

declare const DATA: Build & { brand: { body: string } };
type View = "today" | "guest" | "new" | "code" | "rooms";
const S: PanelState & { view: View; open: string; typed: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "today", open: "", typed: "", ticks: 0 };
/** The new booking while it is made, and what the last step said. */
const N = { guests: 1, name: "", pick: "", code: "", sure: false, note: "", ok: true, look: null as BhLook | null, kind: "food", item: "", many: "", each: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every check-in is tied to them. 8642 is the
 *  sample duress PIN: the device looks the same but shows no guests, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "g1", name: "Paul", role: "staff", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "booking-front-desk", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const PEOPLE = STAFF.staff.map((p) => ({ id: p.person, role: p.role === "staff" ? "desk" : p.role }));
const me = (): string => GATE.me()?.person ?? "";

// ---- the real engine, with one sample house. The sample day opens at 13:50 of the house's own clock and runs on from there.
const CODE_SIGNS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const ticketCode = (): string => Array.from({ length: 8 }, () => CODE_SIGNS[randomBelow(CODE_SIGNS.length)]).join("");
const digest = (x: string): string => shaHex(sha256(shaUtf8(x.trim().toUpperCase())));
let BORN = Date.now(), NOON = 0;
const now = (): number => NOON + Math.floor((Date.now() - BORN) / 1000);
function startHouse(): BookHouse {
  const zone = C.pack().tz; BORN = Date.now(); NOON = bkAt(bkDate(Math.floor(BORN / 1000), zone), 830, zone);
  return new BookHouse(now, zone, C.pack().currency, { code: ticketCode, digest }, PEOPLE, (e) => { LOG.emit(e.type, e.payload, e.origin); });
}
const word = (w: string): string => t(w === "bo_k_event" ? "bo_k_event" : w === "bo_k_tour" ? "bo_k_tour" : w === "bo_k_class" ? "bo_k_class" : w === "bo_k_stay" ? "bo_k_stay" : "bo_k_appointment");
const clock = (s: number): string => C.clock(s * 1000);
let H: BookHouse, ROOMS: LiveHotel, ITEMS = 0;
function clear(): void { Object.assign(N, { guests: 1, name: "", pick: "", code: "", sure: false, note: "", ok: true, look: null, kind: "food", item: "", many: "", each: "" }); S.typed = ""; }
function seed(): void { H = startHouse(); ROOMS = new LiveHotel(H.B); H.B.units.filter((u) => u.kind === "room").forEach((u, i) => { ROOMS.room(u.id, i ? "dirty" : "clean", "o1"); }); clear(); }

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const PATH = "/booking";
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "today", kind: "action", title: t("bo_today"), act: "view:today" }, ...(GATE.limited ? [] : [{ id: "new", kind: "action", title: t("bo_new"), act: "view:new" } as Entry, { id: "rooms", kind: "action", title: t("of_page_bk_rooms"), act: "view:rooms" } as Entry])],
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
/** What the check says, with what to do: only "ok" lets someone in. */
function lookHtml(r: BhLook): string {
  const due = r.to_pay ? noticeHtml(t, { level: "info", text: t("bo_d_to_pay", { amount: C.money(r.to_pay, H.currency) }) }) : "";
  if (r.answer === "ok") return `${noticeHtml(t, { level: "success", text: t("bh_ok", { n: r.guests ?? 1 }), cls: "biglook" })}${due}`;
  if (r.answer === "wait") return noticeHtml(t, { level: "warning", text: t("bh_wait", { n: Math.max(1, H.waits()) }), how: t("bh_wait_how"), cls: "biglook" });
  const text = r.answer === "used" ? t("bo_d_used") : r.answer === "early" ? t("bo_d_early") : r.answer === "over" ? t("bo_d_over") : r.answer === "elsewhere" ? t("bo_d_elsewhere") : t("bo_d_not_valid");
  return noticeHtml(t, { level: "warning", text, how: t("bo_d_how"), cls: "biglook" });
}
const codeBox = (): string => `<label class="field" for="tkCode"><span>${esc(t("bo_ticket_code"))}</span><input id="tkCode" data-field="typed" data-sensitive value="${esc(S.typed)}" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr"></label>`;
const money = (n: number): string => C.money(n, H.currency);
const said = (): string => (N.note ? noticeHtml(t, N.ok ? { level: "success", text: N.note } : { level: "error", text: N.note, how: t("fd_choose_other") }) : "");
const unitName = (b: Bk): string => b.units.map((u) => { const x = H.B.unit(u); return !x ? "" : x.kind === "room" ? `${t("bo_u_room")} ${x.name}` : x.name; }).join(", ");
const what = (b: Bk): string => [clock(b.from), word(H.B.service(b.service)!.name), unitName(b)].filter(Boolean).join(" · ");
const state = (b: Bk): string => t(b.state === "checked_in" ? "bo_s_checked_in" : b.state === "no_show" ? "bo_s_no_show" : b.state === "cancelled" ? "bo_s_cancelled" : "bo_s_confirmed");
const row = (b: Bk): string => `<li><button class="jb" data-act="open:${b.id}"><strong>${esc(b.customer)}</strong><span>${esc(what(b))}</span><span>${esc(t("bo_guests_n", { n: b.guests }))}${H.due(b.id) && b.state === "confirmed" ? ` · ${esc(`${t("bo_to_pay")}: ${money(H.due(b.id))}`)}` : ""}</span>${H.waiting(b.id) ? chip("queued") : ""}</button></li>`;
function today(): string {
  const all = GATE.limited ? [] : (H.B.day(H.place, H.today(), me()) ?? []).map((x) => H.B.get(x.booking)!);            // the quiet duress view shows no guests
  const col = (id: string, title: string, l: Bk[]): string => `<section class="col" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)} <span>${l.length}</span></h3>${l.length ? `<ul data-order="fixed" data-why="time_size">${l.map(row).join("")}</ul>` : `<p class="sub">${esc(t("sd_none"))}</p>`}</section>`;
  return `<h2>${esc(t("bo_today"))}</h2>${said()}<div class="ask">${codeBox()}<button class="secondary" data-act="check">${esc(t("bo_check_ticket"))}</button><button class="secondary" data-act="view:rooms">${esc(t("of_page_bk_rooms"))}</button><button class="primary" data-act="view:new">${esc(t("bo_new"))}</button></div>
    <div class="cols">${col("c", t("bh_coming"), all.filter((b) => b.state === "confirmed" && b.to > now()))}${col("h", t("bh_here"), all.filter((b) => b.state === "checked_in" && b.to > now()))}</div>`;
}
const isStay = (b: Bk): boolean => H.B.service(b.service)!.way === "nights";
const ROOM_WORD: Record<string, string> = { dirty: "ho_r_dirty", clean: "ho_r_clean", checked: "ho_r_checked", closed: "ho_r_closed" };
const roomState = (unit: string): string => ROOMS.rooms.get(unit)?.state ?? "checked";
/** What this guest still owes: a stay by its bill, everything else by its booking. */
const owes = (b: Bk): number => (isStay(b) && b.state === "checked_in" ? ROOMS.bill(b.id).owes.find((o) => o.who === "guest")?.left ?? 0 : H.due(b.id));
const decimals = (): number => new Intl.NumberFormat("en", { style: "currency", currency: H.currency }).resolvedOptions().maximumFractionDigits ?? 2;
const field = (id: string, label: string, value: string, eg: string, more = ""): string => `<label class="field" for="bh_${id}"><span>${esc(label)}</span><input id="bh_${id}" data-field="${id}" value="${esc(value)}" placeholder="${esc(t("of_grid_eg", { x: eg }))}" autocomplete="off"${more}></label>`;
/** Every room of the house, one line each: its state, who is in it or comes today, and the next step of its cleaning. */
function roomsView(): string {
  const on = (u: string): Bk | undefined => H.B.bookings.filter((b) => b.units.includes(u) && ["checked_in", "confirmed"].includes(b.state) && b.to > now()).sort((a, b) => a.from - b.from)[0];
  const rows = H.B.units.filter((u) => u.kind === "room").map((u) => { const st = roomState(u.id), b = on(u.id), here = b && (b.state === "checked_in" || bkDate(b.from, H.B.place(H.place)!.zone) === H.today());
    return `<li class="row"><div><strong>${esc(`${t("bo_u_room")} ${u.name}`)}</strong><span class="sub">${esc(`${t(ROOM_WORD[st]!)} · ${here ? `${b.customer} · ${state(b)}` : t("ho_empty")}`)}</span></div><div class="acts">${(st === "closed" ? [] : st === "dirty" ? ["clean"] : st === "clean" ? ["checked", "dirty"] : ["dirty"]).map((x) => `<button class="secondary" data-act="room:${u.id}:${x}">${esc(t(ROOM_WORD[x]!))}</button>`).join("")}</div></li>`; });
  return `${backLink()}<h2>${esc(t("of_page_bk_rooms"))}</h2>${said()}<ul class="card" data-order="fixed" data-why="numbered">${rows.join("")}</ul>`;
}
/** The guest's bill: every night, tax and item, what is still to pay, and one more item. */
function billHtml(b: Bk): string {
  const l = ROOMS.bill(b.id), left = owes(b), line = (a: string, x: string, strong = false): string => `<div><dt>${strong ? `<strong>${esc(a)}</strong>` : esc(a)}</dt><dd>${esc(x)}</dd></div>`;
  return `<section aria-labelledby="c_b"><h3 id="c_b">${esc(t("of_page_bk_bills"))}</h3><dl class="card facts">${l.items.map((i) => line(i.kind === "room" || i.kind === "tax" ? i.name : `${i.name} · ${i.n} × ${money(i.each)}`, money(i.amount))).join("")}${line(t("bo_total"), money(l.total), true)}${line(t("bo_to_pay"), money(left), true)}</dl></section>
    <section class="card" aria-labelledby="c_a"><h3 id="c_a">${esc(t("ho_add_to_bill"))}</h3><div class="two"><label class="field" for="bh_kind"><span>${esc(t("bo_kind"))}</span><select id="bh_kind" data-field="kind">${HT_ADD.map((k) => `<option value="${k}"${N.kind === k ? " selected" : ""}>${esc(t(HT_KIND[k]))}</option>`).join("")}</select></label>${field("item", t("of_item"), N.item, t("ho_eg_item"))}${field("many", t("ho_how_many"), N.many, "2", ' inputmode="numeric"')}${field("each", t("ho_price_each"), N.each, decimals() ? "4.50" : "450", ' inputmode="decimal"')}</div><div class="acts"><button class="primary" data-act="item" data-saves>${esc(t("ho_add_to_bill"))}</button></div></section>`;
}
function guestView(): string {
  const b = H.B.get(S.open)!, stay = isStay(b), inHouse = stay && b.state === "checked_in", due = owes(b), live = b.state === "confirmed", soon = live && now() < b.from + 900;
  const facts: [string, string][] = [[t("bo_what"), what(b)], [t("bo_guests"), String(b.guests)], ...(inHouse ? [] : [[t("bo_total"), money(b.quote.total)], [t("bo_paid"), money(H.B.paidIn(b))], [t("bo_to_pay"), money(live || b.state === "checked_in" ? due : 0)]] as [string, string][])];
  const acts = [live ? `<button class="primary" data-act="arrive">${esc(t("bh_arrived"))}</button>` : "", due && (live || b.state === "checked_in") ? `<button class="secondary" data-act="cash">${esc(t("bo_got_cash"))}</button>` : "", live && !soon ? `<button class="secondary" data-act="absent">${esc(t("bo_did_not_come"))}</button>` : "", live ? `<button class="secondary" data-act="cancel:ask">${esc(t("bo_cancel_booking"))}</button>` : ""].join("");
  return `${backLink()}<h2>${esc(b.customer)}</h2><p><span class="tag">${esc(state(b))}</span></p>${N.look ? lookHtml(N.look) : ""}${said()}${H.waiting(b.id) ? noticeHtml(t, { level: "info", text: t("bh_kept") }) : ""}${N.code ? `<section class="card" aria-labelledby="c_k"><h3 id="c_k">${esc(t("bo_ticket_code"))}</h3><p class="code" dir="ltr">${esc(N.code)}</p><p class="sub">${esc(t("bo_code_once"))}</p></section>` : ""}
    ${live && stay && b.units.some((u) => roomState(u) === "dirty") ? noticeHtml(t, { level: "warning", text: `${unitName(b)}: ${t("ho_r_dirty")}`, how: "" }) : ""}<dl class="card facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>${b.fee ? `<p>${esc(t("bo_fee_kept", { fee: money(b.fee) }))}</p>` : ""}${b.owed_back ? `<p>${esc(t(b.cash ? "bo_give_back" : "bo_back_provider"))}</p>` : ""}
    ${N.sure ? `<div class="card" role="alertdialog" aria-labelledby="c_q"><h3 id="c_q">${esc(t("bh_cancel_ask"))}</h3><div class="acts"><button class="primary" data-act="cancel:yes">${esc(t("bo_cancel_booking"))}</button><button class="secondary" data-act="cancel:no">${esc(t("bh_keep"))}</button></div></div>` : `<div class="acts">${acts}</div>`}${inHouse ? billHtml(b) : ""}`;
}
/** Only what is really free now is shown, with its price for these guests; nothing else can be picked. */
function newView(): string {
  const l = H.offers(N.guests), each = (o: (typeof l)[number]): number => { const q = H.B.quote(o.service, { ...o.ask, guests: N.guests }); return typeof q === "string" ? 0 : q.total; };
  if (!l.some((o) => o.key === N.pick)) N.pick = "";
  return `${backLink()}<h2>${esc(t("bo_new"))}</h2>${said()}<div class="two"><label class="field" for="bhName"><span>${esc(t("bh_name"))}</span><input id="bhName" data-field="name" value="${esc(N.name)}" placeholder="${esc(t("of_grid_eg", { x: "Aline" }))}" autocomplete="off"></label>
    <div class="field" role="group" aria-labelledby="c_g"><span id="c_g">${esc(t("bo_guests"))}</span><div class="step"><button class="secondary" data-act="guests:-1" aria-label="${esc(t("bh_less"))}"${N.guests < 2 ? " disabled" : ""}>−</button><output aria-live="polite">${N.guests}</output><button class="secondary" data-act="guests:1" aria-label="${esc(t("bh_more"))}">+</button></div></div></div>
    <h3>${esc(t("bh_free_now"))}</h3>${l.length ? `<ul class="picks" data-order="fixed" data-why="time_size">${l.map((o) => `<li><button class="jb" data-act="pick:${esc(o.key)}" aria-pressed="${N.pick === o.key}"><strong>${esc(`${clock(o.from)} · ${word(o.word)}`)}</strong><span>${esc(money(each(o)))}${o.left !== null ? ` · ${esc(t("bo_left_n", { n: o.left }))}` : ""}</span></button></li>`).join("")}</ul>` : `<p>${esc(t("bo_nothing_free"))}</p>`}
    <div class="acts"><button class="primary" data-act="book" data-saves${N.pick ? "" : " disabled"}>${esc(t("bo_book"))}</button></div>`;
}
const codeView = (): string => `${backLink()}<h2>${esc(t("bo_check_ticket"))}</h2>${N.look ? lookHtml(N.look) : ""}${codeBox()}<div class="acts"><button class="primary" data-act="check">${esc(t("bo_check_ticket"))}</button></div>`;

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "booking.front_desk", "Front desk", { short_side: 768, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): today, a guest, a new booking and a ticket; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "today" ? undefined : S.view } : null),
    state: S, keys: ["view", "open"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { clear(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "today"; S.open = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-booking")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    if (S.view !== "today" && (GATE.limited || (S.view === "guest" && !H.B.get(S.open)))) { S.view = "today"; S.open = ""; }
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${S.view === "guest" ? guestView() : S.view === "new" ? newView() : S.view === "code" ? codeView() : S.view === "rooms" ? roomsView() : today()}</div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function why(w: string | undefined): string { return t(w === "customer" ? "bh_name_missing" : w === "full" ? "bo_why_full" : w === "per_person" ? "bo_why_per_person" : w === "too_early" ? "bo_why_too_early" : w === "past" ? "bo_why_past" : "sd_why_state"); }
/** A stay's bill opens when the guest is in: the nights and taxes as they were booked, once. */
function openBill(id: string, who: string): void { const b = H.B.get(id); if (b && isStay(b) && b.state === "checked_in") ROOMS.open(id, who); }
/** Cash is money in the till at once, with or without the internet. What a guest pays on a bill is recorded like any other cash. */
function cash(id: string, who: string): { ok: boolean; why?: string } {
  const b = H.B.get(id)!; if (!isStay(b) || b.state !== "checked_in") return H.cash(id, S.online);
  const n = owes(b), key = `cash-${id}-${ROOMS.paid.length}`; if (n < 1) return { ok: false, why: "nothing" };
  const r = ROOMS.pay({ key, booking: id, who: "guest", way: "cash", amount: n, by: who }); if (r.ok) LOG.emit("PaymentRecorded", { payment_id: key, sale_id: id, method: "cash", amount: n, status: "cash_received", currency: H.currency }); return r;
}
function told(r: { ok: boolean; why?: string }, good: string): void { N.ok = r.ok; N.note = r.ok ? good : why(r.why); }
function act(a: string): void {
  if (GATE.act(a)) return;
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), who = me();
  if (k === "back") { back(); return; }
  if (GATE.limited) { S.typed = ""; draw(); return; }
  N.note = ""; if (k !== "check") N.look = null;
  if (k === "view") { clear(); S.open = ""; S.view = v === "new" ? "new" : v === "rooms" ? "rooms" : "today"; }
  else if (k === "open") { clear(); S.open = v; S.view = "guest"; }
  else if (k === "check") {
    if (!S.typed.trim()) { document.getElementById("tkCode")?.focus(); return; }
    N.look = H.check(S.typed, who, S.online, "by_hand"); S.typed = ""; if (N.look.booking) openBill(N.look.booking, who);
    if (N.look.booking && N.look.answer !== "elsewhere") { S.open = N.look.booking; S.view = "guest"; } else S.view = "code";
  }
  else if (k === "arrive") { N.look = H.arrive(S.open, who, S.online); openBill(S.open, who); }
  else if (k === "cash") told(cash(S.open, who), t("bo_ok_paid"));
  else if (k === "room") { const [u = "", x = ""] = v.split(":"), had = ROOMS.rooms.get(u), r = ROOMS.room(u, x as "dirty", who); if (r.ok) told(r, t("acl_ok_saved")); else { N.ok = false; N.note = t(had?.by === who && x === "checked" ? "bo_why_someone_else" : "sd_why_state"); } }
  else if (k === "item") {
    const many = N.many.trim() ? Number(/^\d{1,4}$/.test(N.many.trim()) ? N.many : NaN) : 1, each = htMinor(N.each, decimals()), kind = pick(HT_ADD, N.kind, "food") as HtKind;
    const r = !each || !(many >= 1) ? { ok: false } : ROOMS.add({ key: `desk${++ITEMS}`, booking: S.open, kind, name: N.item.trim() || t(HT_KIND[kind]), n: many, each, by: who });
    N.ok = r.ok; N.note = r.ok ? t("acl_ok_saved") : t("bo_why_number"); if (r.ok) Object.assign(N, { item: "", many: "", each: "" });
  }
  else if (k === "absent") told(H.absent(S.open, who, S.online), t("bo_s_no_show"));
  else if (k === "cancel") { N.sure = v === "ask"; if (v === "yes") told(H.cancel(S.open, who, S.online), t("bo_s_cancelled")); }
  else if (k === "guests") N.guests = Math.min(20, Math.max(1, N.guests + Number(v)));
  else if (k === "pick") N.pick = v;
  else if (k === "book") {
    const r = H.walkIn(N.pick, N.guests, N.name, S.online);
    if (r.ok) { clear(); N.code = r.code ?? ""; N.note = t(S.online ? "bo_ok_booked" : "bh_kept"); S.open = r.id!; S.view = "guest"; } else told(r, "");
  }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "today", "guest", "arrived", "bill", "rooms", "to_pay", "too_early", "not_valid", "did_not_come", "cancel_ask", "cancelled", "new", "no_name", "booked"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); clear(); S.view = "today"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); S.view = "today"; S.open = "";
      const of = (n: string): string => H.B.bookings.find((b) => b.customer === n)!.id;
      if (k === "guest") act(`open:${of("Aline")}`);
      if (k === "arrived") { act(`open:${of("Marie")}`); act("arrive"); }
      if (k === "bill") { act(`open:${of("Marie")}`); act("arrive"); ROOMS.add({ key: "sample", booking: S.open, kind: "food", name: t("ho_eg_item"), n: 2, each: 450, by: me() }); N.look = null; }
      if (k === "rooms") act("view:rooms");
      if (k === "to_pay") act(`open:${of("Jean")}`);
      if (k === "too_early") { act(`open:${of("Grace")}`); act("arrive"); }
      if (k === "not_valid") { S.typed = "NOTATICKET"; act("check"); }
      if (k === "did_not_come") { act(`open:${of("David")}`); act("absent"); }
      if (k === "cancel_ask" || k === "cancelled") { act(`open:${of("Sara")}`); act(k === "cancelled" ? "cancel:yes" : "cancel:ask"); }
      if (["new", "no_name", "booked"].includes(k)) { act("view:new"); act("guests:1"); act(`pick:${H.offers(2)[0]!.key}`); if (k === "booked") N.name = "Kofi"; if (k !== "new") act("book"); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; if (e.key === "Enter" && (e.target as HTMLElement).id === "tkCode") { e.preventDefault(); act("check"); return; } DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["field"] === "typed") S.typed = plain(el.value).slice(0, 40); if (el.dataset["field"] === "name") N.name = plain(el.value).slice(0, 80); const w = el.dataset["field"]; if (w === "item" || w === "many" || w === "each" || w === "kind") N[w] = plain(el.value).slice(0, 80); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "country") { seed(); S.view = "today"; S.open = ""; } if (S.online) H.back(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
