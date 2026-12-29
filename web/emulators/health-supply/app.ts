/** The medicine supplier's own desk (MED, build section 9C; catalog/health.v1.json "supply_desk"): orders to answer, packing, the shelf, what
 *  arrived and recalls. LynkOmni only carries the order: the supplier sells, packs and sends. A place whose licence has ended is sent
 *  nothing, the pack that ends first leaves first, every batch is read, a controlled medicine needs a second person's own PIN, the courier
 *  never learns what is inside, and a recall stays open until every place has answered. The supplier sees medicines, amounts and a place,
 *  never a patient, a prescriber or a reason. Everything runs on the real engine (ts/src/medsupply.ts). Sample places and amounts only.
 *  The product's name and mark wait for the lawyer (ledger item medix_name_clearance), so neither is shown here. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { alertNoteHtml, alertTagHtml } from "../../../ts/src/alertcard.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { HwSim, hardwareLineHtml, hardwarePanelHtml, intakeSheetHtml } from "../../../ts/src/hardware.js";
import { pinPad } from "../../../ts/src/signin.js";
import { LiveMedPost, MedSupplyPost } from "../../../ts/src/medpost.js";
import { MedPostView, MedSandPost } from "../../../ts/src/medpostview.js";
import { LiveSupplyDesk } from "../../../ts/src/medsupply.js";
import type { MedArrivalAnswer, MedArrivalCount, MedArrivalProblem, MedSupplyFlag, MedSupplyItem, MedSupplyPlace, MedSupplyRole } from "../../../ts/src/medsupply.js";
import type { MedSupplyOrder } from "../../../ts/src/medlink.js";
import { medDayOk } from "../../../ts/src/medreach.js";

declare const DATA: Build & { brand: { body: string } };
type View = "todo" | "order" | "topack" | "pack" | "shelf" | "arrived" | "recalls" | "report";
type Msg = { level: "error" | "warning" | "success" | "info"; text: string; how?: string; field?: string } | null;
const S: PanelState & { view: View; id: string; f: Record<string, string>; read: string[]; signed: string; two: { who: string; pin: string } | null; msg: Msg; ticks: number } =
  { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "todo", id: "", f: {}, read: [], signed: "", two: null, msg: null, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });


/** Everyone has their own PIN (owner rule 2026-11-24). 8642 is Vera's sample duress PIN: the screen looks the same but shows nobody, while
 *  the alert leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const TEAM: { id: string; name: string; role: MedSupplyRole; pin: string; duress?: string }[] = [
  { id: "vera", name: "Vera", role: "senior", pin: "2580", duress: "8642" }, { id: "tom", name: "Tom", role: "orders", pin: "1357" }, { id: "nils", name: "Nils", role: "warehouse", pin: "2468" }, { id: "ada", name: "Ada", role: "warehouse", pin: "3691" }];
const STAFF = new StaffLock(TEAM.map((x) => ({ person: x.id, name: x.name, role: x.role, pin: x.pin, ...(x.duress ? { duress: x.duress } : {}) })));
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "health-supply", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const me = (): string => GATE.me()?.person ?? "";
const who = (id: string): string => TEAM.find((x) => x.id === id)?.name ?? "";
const role = (): MedSupplyRole => TEAM.find((x) => x.id === me())?.role ?? "warehouse";
const hidden = (): boolean => GATE.limited;               // the quiet duress view shows nobody
const HW = new HwSim(["scanner"]);

// ---- the real engine, with sample places, medicines and days
const SYDAY = 86_400_000, today = (): number => Math.floor(Date.now() / SYDAY);
const ITEMS: MedSupplyItem[] = [["Amoxicillin", 45, false, false], ["Ibuprofen", 12, false, false], ["Insulin", 900, true, false], ["Morphine", 380, false, true], ["Paracetamol", 8, false, false], ["Warfarin", 30, false, false]].map(([item, cents, cold, controlled]) => ({ item, cents, cold, controlled }) as MedSupplyItem);
let D: LiveSupplyDesk, CLOUD: MedSandPost, POST: LiveMedPost, DESK: MedSupplyPost, sent = 0;
const COUNTS = new Map<string, Record<string, MedArrivalCount>>();
/** The desk works on the cloud's letters (ts/src/medpost.ts); in this demo a stand-in keeps them. */
function link(): void { CLOUD = new MedSandPost(() => S.online, () => Math.floor(Date.now() / 1000)); CLOUD.fromSupply(D, COUNTS); POST = new LiveMedPost("sample", CLOUD.door("sample"), (by) => TEAM.find((x) => x.id === by)?.role ?? "", () => S.online, CLOUD.kept("sample", ["orders", "warehouse", "senior"])); DESK = new MedSupplyPost(D, POST); DESK.sync(); }
function seed(): void {
  let back = 0; const n = today(); sent = 0;
  const places: MedSupplyPlace[] = [{ place: "north", licence_to: n + 400, controlled_to: n + 200, min_days: 90 }, { place: "lake", licence_to: n + 150, controlled_to: null, min_days: 60 }, { place: "hill", licence_to: n - 6, controlled_to: null, min_days: 60 }];
  D = new LiveSupplyDesk("sample", TEAM.map((x) => ({ id: x.id, supplier: "sample", role: x.role })), new Map(ITEMS.map((x) => [x.item, x])), new Map(places.map((p) => [p.place, p])), () => today() - back);
  back = 60; for (const [item, batch, qty, left] of [["Paracetamol", "P-310", 900, 80], ["Paracetamol", "P-322", 4000, 420], ["Ibuprofen", "I-077", 260, 300], ["Amoxicillin", "A-205", 1200, 250], ["Insulin", "N-091", 80, 170], ["Morphine", "M-030", 120, 330], ["Warfarin", "W-018", 500, 95]] as const) D.receive("nils", { item, batch, qty, expiry: n + left });
  const order = (id: string, place: string, ago: number, ...l: [string, number][]): void => { back = ago; D.order({ id, place, lines: l.map(([item, qty]) => ({ item, qty })) }); };
  const go = (id: string, promised: number, second?: string, leave = true): void => { D.accept("tom", id, promised); if (leave) { D.pack("nils", id, D.take(id).from.map((x) => x.batch), second); D.send("nils", id, { recorder: "T-14" }); } };
  const arrive = (place: string, id: string, c: Record<string, MedArrivalCount>): void => { COUNTS.set(id, c); D.arrive(place, id, c); };
  const whole1 = (place: string, id: string): void => { arrive(place, id, Object.fromEntries(D.L.orders.get(id)!.sent.map((x) => [x.batch, { counted: x.qty }]))); };
  order("S-401", "north", 40, ["Paracetamol", 200]); go("S-401", n - 38); back = 38; whole1("north", "S-401");
  order("S-402", "north", 30, ["Paracetamol", 300], ["Warfarin", 60]); go("S-402", n - 28); back = 28; whole1("north", "S-402");
  order("S-403", "north", 20, ["Paracetamol", 250]); go("S-403", n - 18); back = 17; whole1("north", "S-403");
  order("S-404", "lake", 8, ["Amoxicillin", 200], ["Insulin", 20]); go("S-404", n - 6); back = 6; arrive("lake", "S-404", { "A-205": { counted: 190, damaged: 4 }, "N-091": { counted: 20, too_warm: true } });
  order("S-405", "lake", 3, ["Ibuprofen", 60]); go("S-405", n - 1, undefined, false); order("S-406", "north", 2, ["Morphine", 10], ["Insulin", 5]); go("S-406", n, undefined, false); order("S-407", "north", 2, ["Amoxicillin", 100]); go("S-407", n + 1);
  order("S-411", "lake", 1, ["Warfarin", 40]); order("S-412", "north", 1, ["Ibuprofen", 300], ["Warfarin", 30]); order("S-413", "north", 0, ["Paracetamol", 1500]); order("S-414", "lake", 0, ["Morphine", 10]); order("S-415", "hill", 0, ["Paracetamol", 100]);
  back = 0; sent = D.log.length; link();
}
/** What leaves the device: a kind and an order number, never what was ordered. */
function tell(): void { for (const l of D.log.slice(sent)) LOG.emit(`supply_${l.kind}`, { ref: l.ref }); sent = D.log.length; }
const SY_TABS: Record<MedSupplyRole, View[]> = { orders: ["todo", "arrived", "report"], warehouse: ["topack", "shelf"], senior: ["todo", "topack", "shelf", "arrived", "recalls", "report"] };
const tabs = (): View[] => SY_TABS[role()];
const tabOf = (v: View): View => (v === "order" ? "todo" : v === "pack" ? "topack" : v);
const PATH: Record<View, string> = { todo: "/health/supply", order: "/health/supply/order", topack: "/health/supply/packing", pack: "/health/supply/pack", shelf: "/health/supply/stock", arrived: "/health/supply/arrived", recalls: "/health/supply/recalls", report: "/health/supply/report" };
const tabWord = (v: View): string => t(v === "todo" || v === "order" ? "sy_orders" : v === "topack" || v === "pack" ? "sy_topack" : v === "shelf" ? "sy_stock" : v === "arrived" ? "sy_problems" : v === "recalls" ? "sy_recalls" : "sy_report");
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n), money = (c: number): string => C.money(c), day = (d: number): string => C.date(d * SYDAY + SYDAY / 2);
const placeWord = (p: string): string => t(p === "north" ? "sy_north" : p === "lake" ? "sy_lake" : "sy_hill");
const flagWord = (f: MedSupplyFlag): string => t(f === "place_licence" ? "sy_f_licence" : f === "controlled_licence" ? "sy_f_controlled" : f === "likely_double" ? "sy_f_double" : f === "more_than_usual" ? "sy_f_usual" : "sy_f_enough");
const stops = (f: MedSupplyFlag): boolean => f === "place_licence" || f === "controlled_licence";
const kindWord = (k: MedArrivalProblem["kind"]): string => t(k === "short" ? "sy_p_short" : k === "damaged" ? "sy_p_broken" : k === "too_warm" ? "sy_p_warm" : "sy_p_many");

const answerWord = (a: MedArrivalAnswer): string => t(a === "send_again" ? "sy_again" : a === "money_back" ? "sy_money_back" : "sy_refuse");
/** What waits to go to the places, and what the cloud did not take. */
const PO = new MedPostView({ t, esc, me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), who, leads: () => role() === "senior",
  label: (x) => { if (x.go.do === "recall") return `${x.go.item} · ${x.go.batch}: ${t("sy_new_recall")}`; if (x.go.do === "send") return ""; const to = x.go.to, word = to === "accepted" ? t("sy_accept") : to === "refused" ? t("sy_r_refused") : to === "sent" ? t("sy_courier") : t("sy_answer"); return `${placeWord(x.go.other)} · ${x.go.id}: ${word}`; },
  sync: () => DESK.sync() }, () => POST);

const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("sy_title"), path: PATH[S.view] }),
  entries: (): Entry[] => tabs().map((v): Entry => ({ id: v, kind: "action", title: tabWord(v), act: `view:${v}` })),
  account: () => sampleAccount(t, "manager", ["manager"], t("sy_supplier"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

// ---- the screens
const field = (id: string, label: string, hint: string, o: { whole?: boolean; max?: number } = {}): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><input id="f_${id}" data-field="${id}" value="${esc(S.f[id] ?? "")}" placeholder="${esc(hint)}" aria-label="${esc(label)}" maxlength="${o.max ?? 300}"${o.whole ? ' inputmode="numeric"' : ""} autocomplete="off"></label>`;
const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}" data-saves>${esc(word)}</button>`;
const card = (id: string, title: string, body: string): string => `<section class="card" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)}</h3>${body}</section>`;
const line = (a: string, b: string, more = ""): string => `<li class="row"><div><strong>${esc(a)}</strong>${b ? `<span class="sub">${esc(b)}</span>` : ""}</div>${more}</li>`;
const list = (rows: string[], none: string): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="sub">${esc(none)}</p>`);
const notice = (): string => (S.msg ? noticeHtml(t, { level: S.msg.level, text: S.msg.text, ...(S.msg.how ? { how: S.msg.how } : {}), ...(S.msg.field ? { field: S.msg.field } : {}) } as Parameters<typeof noticeHtml>[1]) : "");
const tag = (word: string): string => `<span class="tag">${esc(word)}</span>`;
const dl = (rows: readonly (readonly [string, string])[]): string => `<dl class="sydl">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>`;
const days = (n: number): string => t("sy_days", { n: num(n) });
const back1 = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const lines = (l: readonly { item: string; qty: number }[]): string => l.map((x) => `${x.item} · ${num(x.qty)}`).join(", ");
const others = (): string[] => TEAM.filter((x) => x.id !== me() && D.can(x.id, "pack")).map((x) => x.id);
const TRY_BATCH = "P-300";
function todo(): string {
  const all = hidden() ? [] : D.todo(), late = hidden() ? [] : D.late();
  return `<h2>${esc(t("sy_orders"))} <span class="count">${esc(num(all.length))}</span></h2>${notice()}${PO.html()}
    ${late.length ? card("late", t("sy_late"), list(late.map((o) => line(`${placeWord(o.place)} · ${o.id}`, t("sy_promised", { day: day(D.work.get(o.id)!.promised!) }), alertTagHtml(t, "overdue"))), "")) : ""}
    ${all.length ? `<ul class="line" data-order="fixed" data-why="time_size">${all.map((x) => `<li><button class="jb" data-act="order:${esc(x.order.id)}"><strong>${esc(placeWord(x.order.place))}</strong><span>${esc([lines(x.order.lines), day(x.work.day)].join(" · "))}</span>${PO.tag("supply", x.order.id)}${x.flags.map((f) => alertTagHtml(t, "please_check", flagWord(f))).join("")}</button></li>`).join("")}</ul>` : `<p class="sub">${esc(t("sy_none"))}</p>`}`;
}
function order(): string {
  const o = D.L.orders.get(S.id), w = D.work.get(S.id); if (!o || !w || hidden()) return todo(); const flags = D.flags(o.id), stop = flags.some(stops), lic = D.places.get(o.place)!;
  const head = `${back1()}<h2>${esc(`${placeWord(o.place)} · ${o.id}`)}</h2>${notice()}${o.state === "ordered" ? flags.map((f) => alertNoteHtml(t, { word: "please_check", text: flagWord(f), how: t(stops(f) ? "sy_f_stop_how" : f === "not_enough" ? "sy_f_part_how" : "sy_f_how") })).join("") : ""}
    ${card("what", t("sy_place"), dl([[t("sy_asked_on"), day(w.day)], [t("sy_licence_to"), day(lic.licence_to)], [t("sy_total"), money(D.cents(o.id))]]))}`;
  if (POST.waits("supply", o.id)) return `${head}${PO.html()}`;
  if (o.state !== "ordered") return `${head}<p class="sub">${esc(t("sy_changed"))}</p>`;
  for (const l of o.lines) S.f[`q_${l.item}`] ??= String(Math.min(l.qty, D.free(l.item, o.place, o.id)));
  const reason = field("why", t("sy_reason"), t("sy_reason_hint"), { max: 200 });
  return `${head}${stop ? card("no", t("sy_answer"), `${reason}<div class="acts">${btn("refuse", t("sy_refuse"))}</div>`)
    : card("yes", t("sy_answer"), `<ul data-order="fixed" data-why="numbered">${o.lines.map((l) => `<li class="row"><div><strong>${esc(`${l.item} · ${num(l.qty)}`)}</strong><span class="sub">${esc(t("sy_left", { n: num(D.free(l.item, o.place, o.id)) }))}</span></div><div class="inline">${field(`q_${l.item}`, t("sy_give"), num(l.qty), { whole: true, max: 6 })}</div></li>`).join("")}</ul>
      <div class="two">${field("day", t("sy_arrives"), dayText(today() + 2), { max: 10 })}${reason}</div><p class="sub">${esc(t("sy_less_note"))}</p><div class="acts">${btn("accept", t("sy_accept"), true)}${btn("refuse", t("sy_refuse"))}</div>`)}`;
}
const dayText = (d: number): string => new Date(d * SYDAY).toISOString().slice(0, 10);
function topack(): string {
  const all = hidden() ? [] : D.toPack();
  return `<h2>${esc(t("sy_topack"))} <span class="count">${esc(num(all.length))}</span></h2>${notice()}${PO.html()}${all.length ? `<ul class="line" data-order="fixed" data-why="time_size">${all.map((o) => { const w = D.work.get(o.id)!; return `<li><button class="jb" data-act="pack:${esc(o.id)}"><strong>${esc(`${placeWord(o.place)} · ${o.id}`)}</strong><span>${esc([lines(w.agreed), t("sy_promised", { day: day(w.promised!) })].join(" · "))}</span>${PO.tag("supply", o.id)}${w.promised! < today() ? alertTagHtml(t, "overdue") : ""}${w.packed.length ? tag(t("sy_packed")) : D.needsTwo(o.id) ? tag(t("sy_second")) : ""}${D.cold(o.id) ? tag(t("sy_cold")) : ""}</button></li>`; }).join("")}</ul>` : `<p class="sub">${esc(t("sy_none"))}</p>`}`;
}
/** The second person of a controlled medicine: chosen by name, then their own PIN on the shared pad. */
function second(): string {
  if (S.signed) return `<p class="ok">${icon("ui-check")} ${esc(t("sy_approved_by", { name: who(S.signed) }))}</p>`; const w = S.two;
  return card("two", t("sy_second"), !w ? `<p class="sub">${esc(t("sy_second_how"))}</p><div class="acts" data-order="fixed" data-why="most_used">${others().map((x) => `<button class="secondary" data-act="two:${x}">${esc(who(x))}</button>`).join("")}</div>`
    : `<div class="dk-gate">${pinPad({ entered: w.pin.length, length: STAFF.lengthOf(w.who), wrong: STAFF.wrong.get(w.who) ?? 0, waitLeft: Math.max(0, Math.ceil(((STAFF.waitUntil.get(w.who) ?? 0) - Date.now()) / 1000)), pictures: GATE.pictures, sound: GATE.sound, title: t("dk_pin_for", { name: who(w.who) }) }, t, icon)}</div><div class="acts"><button class="secondary" data-act="two:">${esc(t("sy_cancel"))}</button></div>`);
}
function pack(): string {
  const o = D.L.orders.get(S.id), w = D.work.get(S.id); if (!o || !w || hidden()) return topack(); const head = `${back1()}<h2>${esc(`${placeWord(o.place)} · ${o.id}`)}</h2>${notice()}<p class="sub">${esc(t("sy_promised", { day: day(w.promised ?? today()) }))}</p>`;
  if (POST.waits("supply", o.id)) return `${head}${PO.html()}`;
  if (o.state !== "accepted") return `${head}<p class="sub">${esc(t("sy_changed"))}</p>`;
  if (w.packed.length) return `${head}${card("ready", t("sy_packed"), `${list(w.packed.map((x) => line(`${x.item} · ${num(x.qty)}`, x.batch)), "")}<p class="sub">${esc([who(w.packed_by ?? ""), w.second ? who(w.second) : ""].filter(Boolean).join(" + "))}</p>`)}
    ${card("go", t("sy_courier"), `<p class="sub">${esc(t("sy_courier_note"))}</p>${D.cold(o.id) ? field("rec", t("sy_recorder"), "T-14", { max: 30 }) : ""}<div class="acts">${btn("send", t("sy_courier"), true)}${btn("unpack", t("sy_put_back"))}</div>`)}`;
  const { from, short } = D.take(o.id), left = from.filter((x) => !S.read.includes(x.batch)), all = from.length > 0 && !left.length, two = D.needsTwo(o.id), tries = [...left.slice(0, 2).map((x) => x.batch), TRY_BATCH];
  return `${head}${short.length ? alertNoteHtml(t, { word: "please_check", text: t("sy_f_enough"), how: lines(short) }) : ""}${card("take", t("sy_take"), `<ul data-order="fixed" data-why="steps">${from.map((x) => `<li class="row"><div><strong>${esc(`${x.item} · ${num(x.qty)}`)}</strong><span class="sub">${esc(`${x.batch} · ${t("sy_until", { day: day(x.expiry) })}`)}</span></div>${S.read.includes(x.batch) ? `<span class="tri tri-green">${icon("ui-check")}${esc(t("sy_right"))}</span>` : ""}</li>`).join("")}</ul>
    ${all ? "" : `<div class="inline">${field("code", t("sy_code"), left[0]?.batch ?? TRY_BATCH, { max: 40 })}${btn("read", t("sy_check"))}</div><p class="sub">${esc(t("sy_samples"))}</p><div class="acts" data-order="fixed" data-why="numbered">${tries.map((b) => `<button class="secondary" data-act="scan:${esc(b)}">${icon("ui-qr")}${esc(b)}</button>`).join("")}</div>`}`)}
    ${all && two ? second() : ""}${all && (!two || S.signed) && !short.length ? `<div class="acts">${btn("packit", t("sy_pack_it"), true)}</div>` : ""}`;
}
function shelf(): string {
  const all = hidden() ? [] : [...D.shelf.values()].sort((a, b) => (a.item < b.item ? -1 : a.item > b.item ? 1 : a.expiry - b.expiry)), soon = new Set(D.soon().map((b) => b.batch));
  return `<h2>${esc(t("sy_stock"))}</h2>${notice()}${all.length ? card("all", t("sy_here"), list(all.map((b) => line(`${b.item} · ${b.batch}`, [t("sy_left", { n: num(b.qty) }), t("sy_until", { day: day(b.expiry) })].join(" · "), b.hold ? tag(t("sy_held")) : soon.has(b.batch) && b.qty ? tag(t("sy_ending")) : "")), "")) : `<p class="sub">${esc(t("sy_none"))}</p>`}
    ${hidden() ? "" : card("new", t("sy_new"), `<div class="two">${choice("item", t("sy_item"), ITEMS.map((x) => x.item))}${field("batch", t("sy_batch"), "P-340", { max: 40 })}${field("qty", t("sy_how_many"), num(500), { whole: true, max: 7 })}${field("until", t("sy_last_day"), "2028-06-30", { max: 10 })}</div><div class="acts">${btn("receive", t("sy_add"), true)}</div>`)}`;
}
const choice = (id: string, label: string, all: readonly string[]): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><select id="f_${id}" data-field="${id}">${all.map((x) => `<option value="${esc(x)}"${(S.f[id] ?? all[0]) === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
function arrived(): string {
  const all = hidden() ? [] : D.openProblems();
  return `<h2>${esc(t("sy_problems"))} <span class="count">${esc(num(all.length))}</span></h2>${notice()}${PO.html()}${all.map((p) => card(p.id.replace(/\W/g, "_"), `${p.item} · ${num(p.qty)}`, `${alertNoteHtml(t, { word: "please_check", text: kindWord(p.kind) })}<p class="sub">${esc([placeWord(D.L.orders.get(p.order)?.place ?? ""), p.order, p.batch, day(p.day)].join(" · "))}</p>${DESK.chosen(p.id) ? tag(`${t("sy_answer")}: ${answerWord(DESK.chosen(p.id)!)}`) : `${field(`n_${p.id}`, t("sy_reason"), t("sy_no_hint"), { max: 200 })}<div class="acts">${p.kind === "too_many" ? "" : btn(`again:${p.id}`, t("sy_again"), true)}${btn(`money:${p.id}`, t("sy_money_back"))}${btn(`no:${p.id}`, t("sy_refuse"))}</div>`}`)).join("") || `<p class="sub">${esc(t("sy_none"))}</p>`}`;
}
function recalls(): string {
  const all = hidden() ? [] : D.recalls();
  return `<h2>${esc(t("sy_recalls"))}</h2>${notice()}${PO.html()}${all.map((r) => card(`r_${r.batch}`, `${r.item} · ${r.batch}`, `<p>${esc(r.why)}</p><p class="sub">${esc([t("sy_answered", { n: num(r.answered), all: num(r.places.length) }), t("sy_left", { n: num(r.here) })].join(" · "))}</p>${list(r.places.map((p) => line(placeWord(p.place), t("sy_sent_n", { n: num(p.sent) }), p.answered === null ? alertTagHtml(t, "please_check", t("sy_waiting")) : tag(t("sy_kept", { n: num(p.kept ?? 0) })))), t("sy_nowhere"))}`)).join("") || `<p class="sub">${esc(t("sy_none"))}</p>`}
    ${hidden() ? "" : card("newr", t("sy_new_recall"), `<div class="two">${field("rbatch", t("sy_batch"), "A-205", { max: 40 })}${field("rwhy", t("sy_notice"), t("sy_notice_hint"), { max: 200 })}</div><p class="sub">${esc(t("sy_recall_note"))}</p><div class="acts">${btn("recall", t("sy_stop_batch"), true)}</div>`)}`;
}
function report(): string {
  const r = D.report(today() - 60), of = (n: number): string => t("sy_n_of", { n: num(n), all: num(r.arrived) });
  return `<h2>${esc(t("sy_report"))}</h2>${hidden() ? `<p class="sub">${esc(t("sy_none"))}</p>` : card("figures", t("sy_supplier"), dl([[`${t("sy_orders")} · ${days(60)}`, num(r.orders)], [t("sy_waiting"), num(r.waiting)], [t("sy_r_refused"), num(r.refused)], [t("sy_r_arrived"), num(r.arrived)], [t("sy_r_on_time"), of(r.on_time)], [t("sy_r_whole"), of(r.whole)], [t("sy_total"), money(r.cents)]]))}`;
}

const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
const fresh = (): void => { S.msg = null; S.f = {}; S.read = []; S.two = null; S.signed = ""; };
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "order" || S.view === "pack" ? "one" : undefined } : null), state: S, keys: ["view", "id"], draw: () => { fresh(); draw(); }, scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function draw(): void {
  const el = $("#screen"); if (!el) return;
  if (GATE.open && !tabs().includes(tabOf(S.view))) { S.view = tabs()[0]!; S.id = ""; }
  if (GATE.open && hidden()) S.view = tabOf(S.view);                       // the quiet view never opens a person or a pack
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><strong>${esc(t("sy_supplier"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { const T = tabs(), body = { todo, order, topack, pack, shelf, arrived, recalls, report }[S.view]();
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${T.length > 1 ? `<nav class="acts" aria-label="${esc(t("sy_supplier"))}" data-order="fixed" data-why="most_used">${T.map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${tabOf(S.view) === v}">${esc(tabWord(v))}</button>`).join("")}</nav>` : ""}${hardwareLineHtml(t, HW)}${intakeSheetHtml(t, HW)}${body}<p class="sub">${esc(t("sy_sample"))}</p></div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body; const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  wireNotices(el); if (GATE.open) pageWaiting(WAIT, S, el, t, draw);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
function back(): void { fresh(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = tabOf(S.view); S.id = ""; draw(); } }
const whole = (k: string): number | null => { const v = plain(S.f[k] ?? "").trim(); return /^\d{1,7}$/.test(v) ? Number(v) : null; };
const need = (k: string, text = t("sy_need")): void => { S.msg = { level: "error", text, how: t("sy_need_how"), field: `f_${k}` }; };
const fail = (text: string, how: string): void => { S.msg = { level: "error", text, how }; };
const done = (): void => { S.f = {}; S.msg = { level: "success", text: t("sy_saved") }; };
/** Every refusal of the engine, in words and with what to do next. */
function go(r: { ok: boolean; why?: string }, k = "why"): boolean {
  if (r.ok) { done(); return true; } const w = r.why;
  if (w === "reason") need(k, t("sy_need")); else if (w === "whole_number") fail(t("sy_whole"), t("sy_need_how")); else if (w === "day") need("day", t("sy_need_day")); else if (w === "recorder") need("rec"); else if (w === "more_than_asked") fail(t("sy_more"), t("sy_need_how")); else if (w === "not_enough") fail(t("sy_f_enough"), t("sy_f_part_how"));
  else if (w === "place_licence" || w === "controlled_licence") fail(flagWord(w), t("sy_f_stop_how")); else if (w === "not_read") fail(t("sy_code"), t("sy_read_again")); else if (w === "second_person") fail(t("sy_second"), t("sy_second_how")); else if (w === "held") fail(t("sy_held"), t("sy_put_back")); else if (w === "other_pack") need("batch", t("sy_other_pack")); else if (w === "out_of_date") need("until", t("sy_expired")); else fail(t("sy_changed"), t("sy_open_again")); return false;
}
function readCode(c: string): void { const b = plain(c).toUpperCase(), { from } = D.take(S.id); S.f.code = ""; if (from.some((x) => x.batch === b)) { if (!S.read.includes(b)) S.read.push(b); S.msg = null; } else fail(t("sy_wrong_pack"), t("sy_take_list", { list: from.filter((x) => !S.read.includes(x.batch)).map((x) => x.batch).join(", ") })); }
function pinKey(x: string): void { const w = S.two; if (!w) return; if (x === "clear") w.pin = w.pin.slice(0, -1); else if (/^\d$/.test(x) && w.pin.length < STAFF.lengthOf(w.who)) w.pin += x; if (w.pin.length < STAFF.lengthOf(w.who)) return; const r = STAFF.signIn(w.who, w.pin, Date.now()); w.pin = ""; if (r.ok) { S.signed = w.who; S.two = null; S.msg = null; } }
function act(a: string): void {
  if (a.startsWith("emk:")) { const [, k, v] = a.split(":"); if (k === "intake") HW.open(v!, "file"); else if (k === "paper") HW.open(v!, "paper"); else if (k === "fisample") HW.sample(v === "program" ? "program" : "good"); else if (k === "fisend") HW.send(S.online); else if (k === "ficlose") HW.close(); draw(); return; }
  if (GATE.act(a)) { if (!GATE.open) { fresh(); S.id = ""; S.view = "todo"; HW.close(); } draw(); return; }
  if (!GATE.open || (hidden() && !a.startsWith("view:"))) { draw(); return; }
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), u = me(), f = (x: string): string => (S.f[x] ?? "").trim(), list1 = (): void => { S.view = tabOf(S.view); S.id = ""; S.read = []; S.signed = ""; };
  if (k === "back") { back(); return; }
  if (PO.act(a)) return;
  if (k === "pin") { if (v === "pictures") GATE.pictures = !GATE.pictures; else if (v === "sound") GATE.sound = !GATE.sound; else pinKey(v); draw(); return; }
  S.msg = null;
  if (k === "view") { fresh(); S.view = v as View; S.id = ""; }
  else if (k === "order" || k === "pack") { fresh(); S.view = k; S.id = v; }
  else if (k === "accept") { const o = D.L.orders.get(S.id), d = f("day") ? plain(f("day")) : dayText(today() + 2), l = (o?.lines ?? []).map((x) => ({ item: x.item, qty: whole(`q_${x.item}`) ?? -1 })), bad = l.find((x) => x.qty < 0); if (bad) need(`q_${bad.item}`, t("sy_whole")); else if (!medDayOk(d)) need("day", t("sy_need_day")); else if (go(DESK.accept(u, S.id, Math.floor(Date.parse(d) / SYDAY), { lines: l, why: f("why") }))) { LOG.emit("supply_accepted", { ref: S.id }); list1(); } }
  else if (k === "refuse") { if (go(DESK.refuse(u, S.id, f("why")))) { LOG.emit("supply_refused", { ref: S.id }); list1(); } }
  else if (k === "read") { if (!f("code")) need("code"); else readCode(f("code")); }
  else if (k === "scan") { if (HW.down("scanner")) S.f.code = v; else readCode(v); }
  else if (k === "two") S.two = v ? { who: v, pin: "" } : null;
  else if (k === "packit") { if (go(D.pack(u, S.id, S.read, S.signed || undefined))) { S.read = []; S.signed = ""; } }
  else if (k === "send") { if (go(DESK.send(u, S.id, { recorder: f("rec") }))) { LOG.emit("supply_sent", { ref: S.id }); list1(); } }
  else if (k === "unpack") go(D.unpack(u, S.id));
  else if (k === "receive") { const n = whole("qty"), d = plain(f("until")); if (!f("batch")) need("batch"); else if (!n) need("qty", t("sy_whole")); else if (!medDayOk(d)) need("until", t("sy_need_day")); else go(D.receive(u, { item: f("item") || ITEMS[0]!.item, batch: plain(f("batch")).toUpperCase(), qty: n, expiry: Math.floor(Date.parse(d) / SYDAY) })); }
  else if (k === "again" || k === "money" || k === "no") go(DESK.answer(u, v, k === "again" ? "send_again" : k === "money" ? "money_back" : "no", { why: f(`n_${v}`) }), `n_${v}`);
  else if (k === "recall") { const b = plain(f("rbatch")).toUpperCase(); if (!D.shelf.has(b)) need("rbatch"); else go(DESK.recall(u, b, f("rwhy")), "rwhy"); }
  tell(); draw(); void PO.kick();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwarePanelHtml(t, HW);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "orders", "order", "licence_ended", "to_pack", "pack", "controlled_medicine", "packed", "stock", "problems", "recall", "report", "waits_to_go", "not_accepted"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); fresh(); S.view = "todo"; S.id = ""; draw(); return; }
    GATE.goAfterPin(() => { S.online = k !== "waits_to_go"; panel(); seed(); fresh(); S.id = ""; S.view = k === "orders" || k === "waits_to_go" || k === "not_accepted" ? "todo" : k === "to_pack" ? "topack" : k === "stock" ? "shelf" : k === "problems" ? "arrived" : k === "recall" ? "recalls" : k === "report" ? "report" : k === "order" || k === "licence_ended" ? "order" : "pack";
      if (k === "order") S.id = "S-412"; if (k === "licence_ended") S.id = "S-415"; if (k === "pack" || k === "packed") S.id = "S-405"; if (k === "controlled_medicine") { S.id = "S-406"; S.read = D.take(S.id).from.map((x) => x.batch); }
      if (k === "packed") D.pack("nils", "S-405", D.take("S-405").from.map((x) => x.batch)); if (k === "recall") { D.recall("vera", "A-205", t("sy_notice_hint")); D.kept("lake", "A-205", 150); link(); }
      if (k === "waits_to_go" || k === "not_accepted") { if (k === "not_accepted") CLOUD.no.set("S-413", "licence"); DESK.accept("tom", "S-413", today() + 2); DESK.refuse("tom", "S-411", t("sy_no_hint")); void PO.kick(); }
      tell(); draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; if (e.type === "input" && DSH.input(el)) return; const k = el.dataset?.["field"]; if (k) S.f[k] = e.type === "input" && el.tagName === "INPUT" ? el.value.slice(0, 300) : el.value; };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (c.dataset["kit"]?.startsWith("hw:")) { HW.set(c.dataset["kit"].slice(3), c.value); draw(); return; } if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); PO.tick(Date.now()); const el = document.getElementById("log"); if (el && S.ticks % 3 === 0) el.innerHTML = LOG.html(esc, chip, t("no_events")); if (GATE.tick()) draw(); }, 400);
  new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
watchNames(document.body, () => t);
