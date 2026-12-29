/** The pharmacy's own tablet (MED, build section 9C; catalog/health.v1.json "pharmacy"). A pharmacist sees what waits, packs it with the code
 *  of every pack read, asks the doctor when something new speaks against it, hands it over or sends it to the door, and keeps the shelf:
 *  what ends soon, what is held, the book of controlled medicines, orders and recalls. A controlled medicine needs a second person's own
 *  PIN. The doctor signs in here too and only answers questions. Everything runs on the real engine (ts/src/medcare.ts and medpharm.ts) with
 *  no internet. Sample people, medicine list and amounts only, never medical advice. The product's name and mark wait for the lawyer (ledger
 *  item medix_name_clearance), so neither is shown here. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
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
import { LiveMedTodo, MedSandTasks, MedTodoView } from "../../../ts/src/medtodo.js";
import { LiveMed } from "../../../ts/src/medcare.js";
import type { MedList, MedOp, MedRole, MedRx } from "../../../ts/src/medcare.js";
import { LivePharmacy } from "../../../ts/src/medpharm.js";
import { LiveMedPost, MedPlacePost, MedSupplyPost } from "../../../ts/src/medpost.js";
import { MedPostView, MedSandPost } from "../../../ts/src/medpostview.js";
import { LiveSupplyDesk } from "../../../ts/src/medsupply.js";
import type { MedArrivalAnswer, MedArrivalCount, MedSupplyLine } from "../../../ts/src/medsupply.js";
import { maCount, medAskAct, medAskHtml } from "../../../ts/src/medask.js";
import { HwSim, hardwareLineHtml, hardwarePanelHtml, intakeSheetHtml } from "../../../ts/src/hardware.js";
import { pinPad } from "../../../ts/src/signin.js";
import { HEALTH_REG } from "../../../ts/src/health.generated.js";
import { medDayOk, medEvent } from "../../../ts/src/medreach.js";


declare const DATA: Build & { brand: { body: string } };
type View = "todo" | "pack" | "packed" | "shelf" | "batch" | "book" | "orders" | "arrive" | "recalls" | "questions" | "tasks";
type Msg = { level: "error" | "warning" | "success" | "info"; text: string; how?: string; field?: string } | null;
const S: PanelState & { view: View; id: string; f: Record<string, string>; read: string[]; ask: boolean; signed: string; two: { who: string; pin: string; wrong: boolean } | null; tick: Record<string, boolean>; printed: string; msg: Msg; ticks: number } =
  { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "todo", id: "", f: {}, read: [], ask: false, signed: "", two: null, tick: {}, printed: "", msg: null, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

/** Everyone has their own PIN (owner rule 2026-11-24). 8642 is the pharmacist's sample duress PIN: the screen looks the same but shows
 *  nobody, while the alert leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const TEAM: { id: string; name: string; role: MedRole; pin: string; duress?: string }[] = [
  { id: "paul", name: "Paul", role: "pharmacist", pin: "3691", duress: "8642" }, { id: "sara", name: "Sara", role: "pharmacist", pin: "5937" }, { id: "nia", name: "Nia", role: "nurse", pin: "1357" }, { id: "ama", name: "Ama", role: "doctor", pin: "2580" }];
const STAFF = new StaffLock(TEAM.map((x) => ({ person: x.id, name: x.name, role: x.role, pin: x.pin, ...(x.duress ? { duress: x.duress } : {}) })));
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "health-pharmacy", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const me = (): string => GATE.me()?.person ?? "";
const who = (id: string): string => TEAM.find((x) => x.id === id)?.name ?? "";
const HW = new HwSim(["scanner", "label_printer"]);

// ---- the real engine, with sample people and a sample of the licensed list
const RXDAY = 1440, now = (): number => Math.floor(Date.now() / 60_000);
const ITEMS = ["Amoxicillin", "Ibuprofen", "Insulin", "Morphine", "Paracetamol", "Warfarin"];
const LIST = (): MedList => ({ day: now() - 3 * RXDAY, of: { Amoxicillin: ["penicillin"], Ibuprofen: ["anti-inflammatory"], Insulin: ["insulin"], Morphine: ["opioid"], Paracetamol: ["paracetamol"], Warfarin: ["thinner"] }, clash: [["thinner", "anti-inflammatory"]], two_people: ["Morphine"] });
/** The supplier's own desk, played here: it says yes, packs and sends, exactly as on its own screen (web/emulators/health-supply). */
const PHDAY = 86_400_000, sday = (): number => Math.floor(Date.now() / PHDAY);
let SUP: LiveSupplyDesk, SUPD: MedSupplyPost, LETTERS: MedSandPost, POST: LiveMedPost, ORD: MedPlacePost;
function supplier(): void {
  const n = sday(); SUP = new LiveSupplyDesk("sample", [{ id: "vera", supplier: "sample", role: "senior" }, { id: "nils", supplier: "sample", role: "warehouse" }], new Map(ITEMS.map((item) => [item, { item, cents: 100, cold: item === "Insulin", controlled: item === "Morphine" }])), new Map([["north", { place: "north", licence_to: n + 400, controlled_to: n + 200, min_days: 90 }]]), sday);
  for (const [i, item] of ITEMS.entries()) { SUP.receive("nils", { item, batch: `S-${510 + i * 10}`, qty: 400, expiry: n + 200 + i * 20 }); SUP.receive("nils", { item, batch: `S-${511 + i * 10}`, qty: 5000, expiry: n + 420 + i * 20 }); }
  // the pharmacy and its supplier only ever meet in the cloud's letters (ts/src/medpost.ts); here a stand-in keeps them
  LETTERS = new MedSandPost(() => S.online, () => Math.floor(Date.now() / 1000)); POST = new LiveMedPost("north", LETTERS.door("north"), (by) => M.roleOf(by) ?? "", () => S.online); ORD = new MedPlacePost(POST);
  SUPD = new MedSupplyPost(SUP, new LiveMedPost("sample", LETTERS.door("sample", () => true), (by) => (by === "vera" ? "senior" : "warehouse"), () => true));
}
async function supplierSays(): Promise<boolean> {
  const net = async (): Promise<void> => { await SUPD.P.round("vera"); SUPD.sync(); }; let d = false; await net();
  for (const { order: o } of SUP.todo()) if (SUPD.accept("vera", o.id, sday()).ok) d = true;
  if (!d) for (const o of SUP.toPack()) if (SUP.pack("nils", o.id, SUP.take(o.id).from.map((x) => x.batch), "vera").ok && SUPD.send("nils", o.id, { recorder: "T-14" }).ok) d = true;
  if (!d) for (const q of SUP.openProblems()) if (!SUPD.chosen(q.id) && SUPD.answer("vera", q.id, q.kind === "too_many" ? "money_back" : "send_again").ok) d = true;
  if (d) await net(); return d;
}
/** What this pharmacy knows of one order: only what stands in its letter. */
const letterOf = (ref: string) => POST.letter("supply", ref, "sample"), saidIn = (ref: string, state: string): Record<string, unknown> | null => letterOf(ref)?.history.find((h) => h.state === state)?.d ?? null;
const tooFew = (ref: string): boolean => { const c = (saidIn(ref, "short")?.["counts"] ?? {}) as Record<string, MedArrivalCount>; return ORD.sent(ref).some((x) => (c[x.batch]?.counted ?? x.qty) < x.qty); };
const answersTo = (ref: string): { what: MedArrivalAnswer; why: string | null }[] => Object.values((saidIn(ref, "settled")?.["answers"] ?? {}) as Record<string, { what: MedArrivalAnswer; why: string | null }>);
const saidWord = (a: MedArrivalAnswer): string => t(a === "send_again" ? "rx_s_again" : a === "money_back" ? "rx_s_money" : "rx_s_refused");
const PO = new MedPostView({ t, esc, me, open: () => GATE.open, hidden: () => hidden(), online: () => S.online, screen: () => $("#screen"), draw: () => draw(), who, leads: () => role() === "pharmacist",
  label: (x) => { const id = x.go.do === "send" ? String(x.go.body["id"]) : x.go.do === "answer" ? x.go.id : "", kind = x.go.do === "recall" ? "" : x.go.kind; if (x.go.do === "send") return `${id}: ${(x.go.body["lines"] as MedSupplyLine[]).map((l) => `${l.item} · ${num(l.qty)}`).join(", ")}`; return `${id}: ${t(kind === "recall" ? "rx_recalls" : "rx_count")}`; },
  sync: () => undefined }, () => POST);
let M: LiveMed, P: LivePharmacy, NAMES: Record<string, string> = {}, sent = 0, TRACK: Record<string, string> = {}, DOOR: string[] = [];
/** Sample tasks, as the automations of the cloud would write them. */
let TASKS = new MedSandTasks(() => null);
function taskSeed(): void {
  TASKS = new MedSandTasks((by) => M.roleOf(by)); const s = Math.floor(Date.now() / 1000), pid = (n: string): string => Object.keys(NAMES).find((x) => NAMES[x] === n) ?? "";
  TASKS.add("refill", "pharmacist", s - 7200, { p: pid("Omar"), item: "Metformin" }); TASKS.add("order_stock", "pharmacist", s - 5400, { lines: [{ item: "Paracetamol", qty: 155 }] }); TASKS.add("reach_people", "pharmacist", s - 900, { batch: "P-198", people: [pid("Alma"), pid("Sam")] });
  TASKS.add("recall_list", "nurse", s - 9000, { p: pid("Bea") }); TASKS.add("referral_waits", "doctor", s - 9000, { p: pid("Jean") });
  TODO.use(new LiveMedTodo(TASKS, () => S.online));
}
function seed(): void {
  let at = now() - 40 * RXDAY; NAMES = {}; TRACK = {}; DOOR = []; supplier();
  M = new LiveMed("rx", [...TEAM.map((x) => ({ id: x.id, role: x.role })), { id: "rosa", role: "reception" }], () => (at || now()), { list: LIST(), law: () => (C.pack().sample ? null : C.pack().hl ?? {}) });
  P = new LivePharmacy(M, (x) => { DOOR.push(x.ref); LOG.emit("parcel_asked", { ref: x.ref }); return true; }, (o) => { LOG.emit("supply_ordered", { ref: o.ref, lines: o.lines.length }); ORD.order(me() || "paul", "sample", o.ref, o.lines); return true; });
  P.agreed = (ref) => { const l = letterOf(ref); return l?.state === "refused" ? [] : ((saidIn(ref, "accepted")?.["lines"] as MedSupplyLine[] | undefined) ?? null); };
  const add = (name: string): string => { const r = M.register("rosa", { ref: `vault-${name}` }); if (r.ok) NAMES[r.p] = name; return r.ok ? r.p : ""; }, hint = t("rx_take_hint");
  const rx = (p: string, item: string, qty: number, days?: number): string => { at += 2; const r = M.prescribe("ama", p, item, qty, undefined, hint, days); return r.ok ? r.id : ""; };
  const pack = (id: string, second?: string): void => { P.pack("paul", id, P.take(id).from.map((x) => x.batch), second); at += 1; };
  for (const [item, batch, qty, days] of [["Amoxicillin", "A-114", 300, 240], ["Paracetamol", "P-198", 20, 60], ["Paracetamol", "P-220", 500, 130], ["Ibuprofen", "I-031", 14, 340], ["Insulin", "N-052", 24, 160], ["Morphine", "M-009", 40, 200], ["Warfarin", "W-007", 60, 190], ["Warfarin", "W-002", 12, 39]] as const) M.receive("paul", item, batch, qty, at + days * RXDAY);
  P.level("paul", "Ibuprofen", 50, 200); P.level("paul", "Paracetamol", 100, 600);
  const lina = add("Lina"), omar = add("Omar"), alma = add("Alma"), jean = add("Jean"), bea = add("Bea"), sam = add("Sam");
  const old = rx(lina, "Warfarin", 10, 42); pack(old); P.handOver("paul", old, true);
  const o2 = rx(sam, "Paracetamol", 10); pack(o2); P.handOver("paul", o2, true);
  at = now() - 55; rx(alma, "Amoxicillin", 21); M.allergy("nia", alma, "penicillin"); rx(jean, "Morphine", 6); rx(omar, "Paracetamol", 30); rx(bea, "Ibuprofen", 20);
  const done = rx(lina, "Paracetamol", 10); pack(done); at = 0; sent = M.log.size; taskSeed();
}
/** What leaves the device: a kind, a time and a tracking number, never who with what (ts/src/medreach.ts medEvent). */
function tell(): void {
  const all = [...M.log.all()].sort((a, b) => Number(a.id.split(":")[1]) - Number(b.id.split(":")[1]));
  for (const o of all.slice(sent)) { const e = medEvent(o as MedOp, (p) => (TRACK[p] ??= `T${Object.keys(TRACK).length + 1}`)); LOG.emit(e.type, { ref: e.ref }); }
  sent = all.length;
}
const role = (): MedRole => M.roleOf(me()) ?? "nurse";
const hidden = (): boolean => GATE.limited;               // the quiet duress view shows nobody
const RX_TABS: Partial<Record<MedRole, View[]>> = { pharmacist: ["todo", "tasks", "packed", "shelf", "orders", "recalls"], nurse: ["todo", "tasks", "packed"], doctor: ["questions", "tasks"] };
const tabs = (): View[] => RX_TABS[role()] ?? ["todo"];
const HOME: Partial<Record<View, View>> = { pack: "todo", batch: "shelf", book: "shelf", arrive: "orders" };   // a page inside another keeps that tab lit
const tabOf = (v: View): View => HOME[v] ?? v;
const PATH: Record<View, string> = { todo: "/health/medicines", pack: "/health/medicines/pack", packed: "/health/medicines/packed", shelf: "/health/medicines/stock", batch: "/health/medicines/batch", book: "/health/medicines/controlled", orders: "/health/medicines/orders", arrive: "/health/medicines/orders/arrived", recalls: "/health/medicines/recalls", questions: "/health/medicines/questions", tasks: "/health/for-you" };
const tabWord = (v: View): string => v === "tasks" ? TODO.tab() : t(v === "todo" ? "rx_todo" : v === "packed" ? "rx_packed" : v === "shelf" ? "rx_stock" : v === "orders" ? "rx_orders" : v === "recalls" ? "rx_recalls" : "rx_questions");
const name = (p: string): string => NAMES[p] ?? NAMES[M.id(p)] ?? "";
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
const day = (at: number): string => C.date(at * 60_000);

/** What waits for whoever is signed in: the same list on every health screen (ts/src/medtodo.ts). */
const TODO = new MedTodoView({ t, esc, me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), who, name, num, date: (s) => C.date(s * 1000), money: (c) => C.money(c), f: () => S.f }, new LiveMedTodo(TASKS, () => S.online));

const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("rx_title"), path: PATH[S.view] }),
  entries: (): Entry[] => [...tabs().map((v): Entry => ({ id: v, kind: "action", title: tabWord(v), act: `view:${v}` })),
    ...(hidden() || !tabs().includes("shelf") ? [] : M.stock().map((b): Entry => ({ id: b.batch, kind: "action", title: `${b.item} · ${b.batch}`, act: `batch:${b.batch}` })))],
  account: () => sampleAccount(t, "manager", ["manager"], t("rx_place"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

// ---- the screens
const field = (id: string, label: string, hint: string, o: { whole?: boolean; max?: number } = {}): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><input id="f_${id}" data-field="${id}" value="${esc(S.f[id] ?? "")}" placeholder="${esc(hint)}" aria-label="${esc(label)}" maxlength="${o.max ?? 300}"${o.whole ? ' inputmode="numeric"' : ""} autocomplete="off"></label>`;
const choice = (id: string, label: string, all: readonly string[], word: (x: string) => string): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><select id="f_${id}" data-field="${id}">${all.map((x) => `<option value="${esc(x)}"${(S.f[id] ?? all[0]) === x ? " selected" : ""}>${esc(word(x))}</option>`).join("")}</select></label>`;
const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}" data-saves>${esc(word)}</button>`;
const card = (id: string, title: string, body: string): string => `<section class="card" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)}</h3>${body}</section>`;
const line = (a: string, b: string, more = ""): string => `<li class="row"><div><strong>${esc(a)}</strong>${b ? `<span class="sub">${esc(b)}</span>` : ""}</div>${more}</li>`;
const list = (rows: string[], none: string): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="sub">${esc(none)}</p>`);
const notice = (): string => (S.msg ? noticeHtml(t, { level: S.msg.level, text: S.msg.text, ...(S.msg.how ? { how: S.msg.how } : {}), ...(S.msg.field ? { field: S.msg.field } : {}) } as Parameters<typeof noticeHtml>[1]) : "");
const tag = (word: string): string => `<span class="tag">${esc(word)}</span>`;
const tickBox = (id: string, label: string): string => `<label class="tick"><input type="checkbox" data-tick="${id}"${S.tick[id] ? " checked" : ""}><span>${esc(label)}</span></label>`;
const warnWords = (w: string[]): string => w.map((x) => (x.startsWith("allergy:") ? `${t("rx_allergic", { list: x.slice(8) })}.` : x.startsWith("clash:") ? t("rx_w_clash", { what: x.slice(6) }) : t("rx_w_list"))).join(" ");
const allergies = (p: string): string => { const a = M.allergies(p); return a.length ? alertNoteHtml(t, { word: "allergy", text: a.join(", "), how: t("rx_allergic_how") }) : `<p class="sub">${esc(t("rx_no_allergy"))}</p>`; };
const others = (): string[] => TEAM.filter((x) => x.id !== me() && M.can(x.id, "dispense")).map((x) => x.id);
/** The second person of a controlled medicine: chosen by name, then their own PIN on the shared pad. */
function second(): string {
  if (S.signed) return `<p class="ok">${icon("ui-check")} ${esc(t("rx_approved_by", { name: who(S.signed) }))}</p>`;
  const w = S.two;
  return card("two", t("rx_second"), !w ? `<p class="sub">${esc(t("rx_second_how"))}</p><div class="acts">${others().map((x) => `<button class="secondary" data-act="two:${x}">${esc(`${who(x)} · ${t(`role_${TEAM.find((y) => y.id === x)!.role}`)}`)}</button>`).join("")}</div>`
    : `<div class="dk-gate">${pinPad({ entered: w.pin.length, length: STAFF.lengthOf(w.who), wrong: STAFF.wrong.get(w.who) ?? 0, waitLeft: Math.max(0, Math.ceil(((STAFF.waitUntil.get(w.who) ?? 0) - Date.now()) / 1000)), pictures: GATE.pictures, sound: GATE.sound, title: t("dk_pin_for", { name: who(w.who) }) }, t, icon)}</div><div class="acts"><button class="secondary" data-act="two:">${esc(t("rx_cancel"))}</button></div>`);
}
const stateTag = (r: MedRx): string => (r.asked ? tag(t("rx_waits_doctor")) : r.given.length ? tag(t("rx_owed", { n: num(r.left) })) : M.needsTwo(r.item) ? tag(t("rx_second")) : "");
function todo(): string {
  const all = hidden() ? [] : P.waiting(), soon = hidden() || role() !== "pharmacist" ? [] : P.endingSoon(7);
  return `<h2>${esc(t("rx_todo"))} <span class="count">${esc(num(all.length))}</span></h2>${notice()}
    ${all.length ? `<ul class="line" data-order="fixed" data-why="time_size">${all.map((r) => { const n = r.asked ? [] : M.news(r); return `<li><button class="jb" data-act="pack:${esc(r.id)}"><strong>${esc(name(r.p))}</strong><span>${esc(`${r.item} · ${num(r.left)}`)}</span>${n.length ? `<span class="tri tri-orange">${icon("ui-warning")}${esc(t("rx_new_warning"))}</span>` : stateTag(r)}</button></li>`; }).join("")}</ul>` : `<p class="sub">${esc(t("rx_nobody"))}</p>`}
    ${soon.length ? card("soon", t("rx_low"), list(soon.map((r) => line(`${name(r.p)} · ${r.item}`, t("rx_until", { day: day(LivePharmacy.ends(r)!) }), `<button class="secondary" data-act="more:${esc(r.id)}">${esc(t("rx_ask_more"))}</button>`)), "")) : ""}`;
}
function pack(): string {
  const r = M.rx().find((x) => x.id === S.id); if (!r) return todo();
  const news = r.asked ? [] : M.news(r), { from, short } = P.take(r.id), here = from.reduce((n, x) => n + x.qty, 0), all = from.length > 0 && from.every((x) => S.read.includes(x.batch)), two = M.needsTwo(r.item);
  const head = `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(name(r.p))}</h2>${notice()}${allergies(r.p)}
    ${card("what", `${r.item} · ${num(r.left)}`, `<p>${esc(r.how ?? "")}</p>${r.reason ? `<p class="sub">${esc(`${t("rx_reason")}: ${r.reason}`)}</p>` : ""}`)}`;
  if (r.asked) return `${head}${noticeHtml(t, { level: "info", text: t("rx_waits_doctor"), how: r.asked.why })}`;
  const ask = role() !== "pharmacist" ? "" : S.ask || news.length ? card("ask", t("rx_ask"), `${field("ask", t("rx_your_question"), t("rx_ask_hint"), { max: 200 })}<div class="acts">${btn("ask", t("rx_send"), news.length > 0)}</div>`) : `<div class="acts"><button class="secondary" data-act="askopen">${esc(t("rx_ask"))}</button></div>`;
  if (news.length) return `${head}${alertNoteHtml(t, { word: "please_check", text: `${t("rx_new_warning")}: ${warnWords(news)}`, how: t("rx_ask") })}${ask}`;
  const tries = [...new Set([...from.map((x) => x.batch), ...M.stock().filter((b) => !from.some((x) => x.batch === b.batch)).slice(0, 1).map((b) => b.batch)])].sort();
  return `${head}${card("take", t("rx_take"), from.length ? `<ul data-order="fixed" data-why="steps">${from.map((x) => `<li class="row"><div><strong>${esc(x.batch)}</strong><span class="sub">${esc(num(x.qty))}</span></div>${S.read.includes(x.batch) ? `<span class="tri tri-green">${icon("ui-check")}${esc(t("rx_right"))}</span>` : ""}</li>`).join("")}</ul>
    ${short ? alertNoteHtml(t, { word: "please_check", text: t("rx_short", { n: num(here) }) }) : ""}
    ${all ? "" : `<div class="inline">${field("code", t("rx_code"), from[0]!.batch, { max: 40 })}${btn("read", t("rx_check"))}</div><p class="sub">${esc(t("rx_samples"))}</p><div class="acts" data-order="fixed" data-why="numbered">${tries.map((b) => `<button class="secondary" data-act="scan:${esc(b)}">${icon("ui-qr")}${esc(b)}</button>`).join("")}</div>`}`
    : alertNoteHtml(t, { word: "please_check", text: t("rx_not_enough"), how: t("rx_not_enough_how") }))}
    ${all && two ? second() : ""}${all ? `<div class="acts">${btn("packit", t("rx_pack_it"), true)}</div>` : ""}${ask}`;
}
/** The label on the bag: what, how, for whom, from where. It is printed here and never sent in a message. */
const label = (r: MedRx): string => `<div class="rxlabel"><strong>${esc(`${r.item} · ${num(r.given.filter((g) => g.at === r.ready).reduce((n, g) => n + g.qty, 0))}`)}</strong><span>${esc(r.how ?? "")}</span><span>${esc(`${name(r.p)} · ${day(r.ready ?? 0)}`)}</span><span>${esc(t("rx_place"))}</span><span>${esc(t("rx_children"))}</span></div>`;
function packed(): string {
  const all = hidden() ? [] : P.packed();
  return `<h2>${esc(t("rx_packed"))} <span class="count">${esc(num(all.length))}</span></h2><p class="sub">${esc(t("rx_told_note"))}</p>${notice()}
    ${all.map((r) => { const bad = P.bad(r), way = r.door !== null; return card(`k${r.id.replace(":", "")}`, name(r.p), `${label(r)}${way ? tag(t("rx_on_the_way")) : bad ? `${alertNoteHtml(t, { word: "please_check", text: t("rx_bad"), how: t("rx_put_back") })}<div class="acts">${btn(`unpack:${r.id}`, t("rx_put_back"), true)}</div>`
      : `${tickBox(`name:${r.id}`, t("rx_name_asked"))}<div class="acts">${btn(`hand:${r.id}`, t("rx_hand"), true)}</div>${M.allows("medicine_delivery") ? tickBox(`yes:${r.id}`, t("rx_yes_door")) : `<p class="sub">${esc(`${t("rx_door")}: ${t("rx_soon")}`)}</p>`}<div class="acts">${M.allows("medicine_delivery") ? btn(`door:${r.id}`, t("rx_door")) : ""}<button class="secondary" data-act="print:${esc(r.id)}">${esc(t("rx_print"))}</button>${btn(`unpack:${r.id}`, t("rx_put_back"))}</div>${S.printed === r.id ? `<p class="ok">${icon("ui-check")} ${esc(t("done"))}</p>` : ""}`}`); }).join("") || `<p class="sub">${esc(t("rx_nobody"))}</p>`}`;
}
const holdWord = (w: string): string => (w === "recall" ? t("rx_recalls") : w === "cold_chain" || w === "too_warm" ? t("rx_too_warm") : w === "looks_wrong" ? t("rx_looks_wrong") : t("rx_held"));
const shelfLine = (b: ReturnType<LiveMed["stock"]>[number]): string => { const gone = b.expiry <= now(); return `<li><button class="jb" data-act="batch:${esc(b.batch)}"><strong>${esc(`${b.item} · ${b.batch}`)}</strong><span>${esc(`${t("rx_left", { n: num(b.left) })} · ${t("rx_until", { day: day(b.expiry) })}`)}</span>${b.hold ? `<span class="tri tri-orange">${esc(`${t("rx_held")}: ${holdWord(b.hold)}`)}</span>` : gone ? `<span class="tri tri-orange">${esc(t("rx_expired"))}</span>` : b.expiry - now() <= HEALTH_REG.pharmacy.soon_days * RXDAY ? `<span class="tri tri-yellow">${esc(t("rx_ending"))}</span>` : ""}</button></li>`; };
function shelf(): string {
  const all = hidden() ? [] : [...M.stock()].filter((b) => b.left > 0).sort((a, b) => a.expiry - b.expiry || (a.batch < b.batch ? -1 : 1));
  return `<h2>${esc(t("rx_stock"))}</h2>${notice()}${all.length ? `<ul class="line" data-order="fixed" data-why="safety">${all.map(shelfLine).join("")}</ul>` : `<p class="sub">${esc(t("rx_none"))}</p>`}
    ${hidden() ? "" : `<div class="acts"><button class="secondary" data-act="view:book">${esc(t("rx_controlled"))}</button></div>${card("new", t("rx_new_delivery"), `<div class="two">${choice("item", t("rx_item"), ITEMS, (x) => x)}${field("batch", t("rx_batch"), "P-231", { max: 40 })}${field("qty", t("rx_how_many"), num(100), { whole: true, max: 6 })}${field("until", t("rx_last_day"), "2028-06-30", { max: 10 })}</div><div class="acts">${btn("receive", t("rx_add"), true)}</div>`)}`}`;
}
const WHYS = ["broken", "lost", "not_known"] as const, whyWord = (w: string): string => t(w === "broken" ? "rx_broken" : w === "lost" ? "rx_lost" : w === "too_warm" ? "rx_too_warm" : w === "looks_wrong" ? "rx_looks_wrong" : w === "out_of_date" ? "rx_expired" : "rx_not_known");
function batch(): string {
  const b = M.stock().find((x) => x.batch === S.id); if (!b || hidden()) return shelf(); const gone = b.expiry <= now(), two = M.needsTwo(b.item), recalled = P.recalls().includes(b.batch);
  return `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(`${b.item} · ${b.batch}`)}</h2>${notice()}<p>${esc(`${t("rx_left", { n: num(b.left) })} · ${t("rx_until", { day: day(b.expiry) })}`)}</p>
    ${b.hold ? alertNoteHtml(t, { word: "please_check", text: `${t("rx_held")}: ${holdWord(b.hold)}` }) : gone ? alertNoteHtml(t, { word: "please_check", text: t("rx_expired"), how: t("rx_throw") }) : ""}
    ${second()}
    ${card("count", t("rx_count"), `<div class="inline">${field("counted", t("rx_counted"), num(b.left), { whole: true, max: 6 })}${choice("cwhy", t("rx_reason"), WHYS, whyWord)}${btn("count", t("rx_save"), true)}</div>`)}
    ${b.hold ? (recalled ? "" : card("letgo", t("rx_let_go"), `<div class="inline">${field("lwhy", t("rx_reason"), t("rx_let_hint"), { max: 200 })}${btn("letgo", t("rx_let_go"))}</div>`)) : card("hold", t("rx_hold"), `<div class="inline">${choice("hwhy", t("rx_reason"), ["looks_wrong", "too_warm"], whyWord)}${btn("hold", t("rx_hold"))}</div>`)}
    ${b.left > 0 ? card("throw", t("rx_throw"), `<div class="inline">${choice("twhy", t("rx_reason"), gone ? ["out_of_date"] : ["broken", "too_warm", "looks_wrong"], whyWord)}${btn("throw", t("rx_throw"))}</div>${two ? `<p class="sub">${esc(t("rx_second"))}</p>` : ""}`) : ""}`;
}
function book(): string {
  const items = ITEMS.filter((x) => M.needsTwo(x));
  return `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(t("rx_controlled"))}</h2>${hidden() ? "" : items.map((x) => card(`b${x}`, x, `<ul data-order="fixed" data-why="time_size">${P.book(x).map((l) => `<li class="row"><div><strong>${esc(`${l.kind === "in" ? t("rx_received") : l.kind === "out" ? t("rx_given") : l.kind === "thrown" ? t("rx_thrown") : t("rx_count")} · ${l.qty > 0 ? "+" : ""}${num(l.qty)}`)}</strong><span class="sub">${esc([day(l.at), l.batch, l.p ? name(l.p) : "", [who(l.by), l.second ? who(l.second) : ""].filter(Boolean).join(" + ")].filter(Boolean).join(" · "))}</span></div><span class="sub">${esc(`${t("rx_balance")}: ${num(l.balance)}`)}</span></li>`).join("")}</ul>`)).join("")}`;
}
function orders(): string {
  const low = hidden() ? [] : P.low(); for (const l of low) if (l.order) S.f[`o_${l.item}`] ??= String(l.order);
  const draft = low.filter((l) => l.order > 0), all = hidden() ? [] : P.orders();
  return `<h2>${esc(t("rx_orders"))}</h2>${notice()}${card("low", t("rx_low"), `${low.length ? `<ul data-order="fixed" data-why="time_size">${low.map((l) => `<li class="row"><div><strong>${esc(l.item)}</strong><span class="sub">${esc([t("rx_left", { n: num(l.usable) }), l.coming ? t("rx_coming", { n: num(l.coming) }) : ""].filter(Boolean).join(" · "))}</span></div>${l.order ? `<div class="inline">${field(`o_${l.item}`, t("rx_how_many"), num(l.order), { whole: true, max: 6 })}</div>` : ""}</li>`).join("")}</ul>` : `<p class="sub">${esc(t("rx_none"))}</p>`}${!draft.length ? "" : M.allows("supplier_link") ? `<div class="acts">${btn("order", t("rx_send"), true)}</div>` : `<p class="sub">${esc(t("rx_soon"))}</p>`}`)}
    ${PO.html((x) => !!x.fail || x.go.do !== "send")}${all.length ? card("sent", t("rx_orders"), list(all.map((o) => { const l = letterOf(o.ref), w = POST.waits("supply", o.ref), st = l?.state ?? "", why = saidIn(o.ref, st)?.["why"], said = answersTo(o.ref), next = o.here && role() === "pharmacist" ? ORD.toOrderAgain(o.ref) : null;
      const word = w || !l ? "" : st === "refused" ? t("rx_s_refused") : st === "accepted" ? t("rx_s_promised", { day: C.date(Number(saidIn(o.ref, "accepted")?.["promised"] ?? 0) * PHDAY + PHDAY / 2) }) : st === "sent" ? t("rx_on_the_way") : st === "ordered" ? t("rx_s_ordered") : tooFew(o.ref) ? t("rx_s_short") : t("rx_received");
      return line(o.lines.map((x) => `${x.item} · ${num(x.qty)}`).join(", "), [o.ref, typeof why === "string" ? why : "", ...said.map((a) => `${t("rx_supplier")}: ${saidWord(a.what)}${a.why ? `, ${a.why}` : ""}`)].filter(Boolean).join(" · "), `${PO.tag("supply", o.ref)}${word ? tag(word) : ""}${!o.here && !w && st === "sent" ? `<button class="secondary" data-act="unpackit:${esc(o.ref)}">${esc(t("rx_unpack"))}</button>` : ""}${next ? `<button class="secondary" data-act="orderagain:${esc(o.ref)}">${esc(t("rx_s_again"))}</button>` : ""}`); }), "")) : ""}
    ${hidden() ? "" : card("level", t("rx_below"), `<div class="two">${choice("litem", t("rx_item"), ITEMS, (x) => x)}${field("lmin", t("rx_below"), num(50), { whole: true, max: 6 })}${field("lmax", t("rx_fill"), num(200), { whole: true, max: 6 })}</div><div class="acts">${btn("level", t("rx_save"))}</div>`)}`;
}
/** The delivery is counted, batch by batch. What is good goes on the shelf with its batch and last day already written. */
function arrive(): string {
  const l = letterOf(S.id), o = { id: S.id, sent: ORD.sent(S.id) }; if (hidden() || l?.state !== "sent" || POST.waits("supply", S.id) || P.orders().find((x) => x.ref === S.id)?.here) return orders();
  return `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(`${t("rx_unpack")} · ${o.id}`)}</h2>${notice()}<p class="sub">${esc(t("rx_unpack_how"))}</p>
    ${o.sent.map((b) => card(`a_${b.batch}`, `${b.item} · ${b.batch}`, `<p class="sub">${esc([t("rx_n_sent", { n: num(b.qty) }), t("rx_until", { day: C.date(b.expiry * PHDAY + PHDAY / 2) })].join(" · "))}</p><div class="two">${field(`c_${b.batch}`, t("rx_counted"), num(b.qty), { whole: true, max: 6 })}${field(`d_${b.batch}`, t("rx_broken"), num(0), { whole: true, max: 6 })}</div>${tickBox(`w_${b.batch}`, t("rx_too_warm"))}`)).join("")}<div class="acts">${btn("arrived", t("rx_save"), true)}</div>`;
}
/** What the supplier calls back and this place has not answered yet. */
const called = (): ReturnType<MedPlacePost["recalls"]> => (hidden() ? [] : ORD.recalls());
function recalls(): string {
  const all = hidden() ? [] : P.recalls();
  return `<h2>${esc(t("rx_recalls"))}</h2>${notice()}${PO.html((x) => x.go.do === "answer" && x.go.kind === "recall")}${called().map((n) => card(`s_${n.batch}`, `${n.item} · ${n.batch}`, `${alertNoteHtml(t, { word: "please_check", text: t("rx_from_supplier"), how: n.why })}<div class="acts">${btn(`callback:${n.batch}`, t("rx_stop_batch"), true)}</div>`)).join("")}${all.map((b) => { const l = P.toTell(b), left = l.filter((x) => !x.told).length, it = M.stock().find((x) => x.batch === b); return card(`r${b}`, `${it?.item ?? ""} · ${b}`, `<p>${esc(t("rx_tell", { n: num(left) }))}</p>${list(l.map((x) => line(name(x.p), x.here ? t("rx_in_a_bag") : "", x.told ? tag(t("rx_told")) : `<button class="secondary" data-act="told:${esc(b)}:${esc(x.p)}">${esc(t("rx_told"))}</button>`)), t("rx_none"))}`); }).join("") || `<p class="sub">${esc(t("rx_none"))}</p>`}
    ${hidden() ? "" : card("newr", t("rx_new_recall"), `<div class="two">${field("rbatch", t("rx_batch"), "P-198", { max: 40 })}${field("rnote", t("rx_notice"), t("rx_notice_hint"), { max: 200 })}</div><div class="acts">${btn("recall", t("rx_stop_batch"), true)}</div>`)}`;
}
const asks = (): string => `<h2>${esc(t("rx_questions"))} <span class="count">${esc(num(hidden() ? 0 : maCount(P)))}</span></h2>${notice()}${(hidden() ? "" : medAskHtml(P, { t, esc, name, who, num, warn: warnWords, typed: (k) => S.f[k] ?? "" })) || `<p class="sub">${esc(t("rx_none"))}</p>`}`;

const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
const fresh = (): void => { S.msg = null; S.f = {}; S.read = []; S.ask = false; S.signed = ""; S.two = null; S.tick = {}; S.printed = ""; };
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "pack" || S.view === "batch" || S.view === "arrive" ? "one" : undefined } : null), state: S, keys: ["view", "id"], draw: () => { fresh(); draw(); }, scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function draw(): void {
  const el = $("#screen"); if (!el) return;
  if (GATE.open && !tabs().includes(tabOf(S.view))) { S.view = tabs()[0]!; S.id = ""; }
  if (GATE.open && hidden() && HOME[S.view]) S.view = tabOf(S.view);                       // the quiet view never opens a person or a pack
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><strong>${esc(t("rx_title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { const T = tabs(), body = { todo, pack, packed, shelf, batch, book, orders, arrive, recalls, questions: asks, tasks: () => TODO.html() }[S.view]();
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${T.length > 1 ? `<nav class="acts" aria-label="${esc(t("rx_title"))}" data-order="fixed" data-why="most_used">${T.map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${tabOf(S.view) === v}">${esc(tabWord(v))}</button>`).join("")}</nav>` : ""}${hardwareLineHtml(t, HW)}${intakeSheetHtml(t, HW)}${body}<p class="sub">${esc(t("rx_sample"))}</p></div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body; const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  wireNotices(el); if (GATE.open) pageWaiting(WAIT, S, el, t, draw);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
function back(): void { fresh(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = tabOf(S.view); S.id = ""; draw(); } }
const whole = (k: string): number | null => { const v = plain(S.f[k] ?? "").trim(); return /^\d{1,6}$/.test(v) ? Number(v) : null; };
const need = (k: string, text = t("rx_need")): void => { S.msg = { level: "error", text, how: t("rx_need_how"), field: `f_${k}` }; };
const fail = (text: string, how: string): void => { S.msg = { level: "error", text, how }; };
const done = (...k: string[]): void => { for (const x of k) delete S.f[x]; S.msg = { level: "success", text: t("rx_saved") }; };
/** Every refusal of the engine, in words and with what to do next. */
function refused(why: string): void {
  if (why === "second_person" || why === "role") fail(t("rx_second"), t("rx_second_how")); else if (why === "not_enough") fail(t("rx_not_enough"), t("rx_not_enough_how")); else if (why === "ask_the_name" || why === "needs_a_yes") fail(t("rx_tick_first"), t(why === "needs_a_yes" ? "rx_yes_door" : "rx_name_asked"));
  else if (why === "held") fail(t("rx_bad"), t("rx_put_back")); else if (why === "other_pack") fail(t("rx_other_pack"), t("rx_read_again")); else if (why === "wrong_pack") fail(t("rx_wrong_pack"), t("rx_read_again")); else fail(t("rx_changed"), t("rx_open_again"));
}
/** One code, from the scanner or typed: only a pack the shelf asked for is taken. */
function readCode(code: string): void {
  const c = plain(code).trim().toUpperCase(), from = P.take(S.id).from; delete S.f.code;
  if (from.some((x) => x.batch === c)) { if (!S.read.includes(c)) S.read.push(c); S.msg = null; } else fail(t("rx_wrong_pack"), t("rx_take_list", { list: from.filter((x) => !S.read.includes(x.batch)).map((x) => x.batch).join(", ") }));
}
function pinKey(x: string): void {
  const w = S.two; if (!w) return;
  if (x === "clear") w.pin = w.pin.slice(0, -1); else if (/^\d$/.test(x) && w.pin.length < STAFF.lengthOf(w.who)) w.pin += x;
  if (w.pin.length < STAFF.lengthOf(w.who)) return;
  const r = STAFF.signIn(w.who, w.pin, Date.now()); w.pin = ""; if (r.ok) { S.signed = w.who; S.two = null; S.msg = null; }
}
function act(a: string): void {
  if (a.startsWith("emk:")) { const [, k, v] = a.split(":"); if (k === "intake") HW.open(v!, "file"); else if (k === "paper") HW.open(v!, "paper"); else if (k === "fisample") HW.sample(v === "program" ? "program" : "good"); else if (k === "fisend") HW.send(S.online); else if (k === "ficlose") HW.close(); draw(); return; }
  if (GATE.act(a)) { if (!GATE.open) { fresh(); S.id = ""; S.view = "todo"; HW.close(); } draw(); return; }
  if (!GATE.open || (hidden() && !a.startsWith("view:"))) { draw(); return; }
  if (TODO.act(a) || PO.act(a)) return;
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), u = me(), f = (x: string): string => (S.f[x] ?? "").trim(), two = S.signed || undefined;
  const go = (r: { ok: boolean; why?: string }, ...clear: string[]): boolean => { if (r.ok) { done(...clear); S.signed = ""; } else refused(r.why ?? ""); return r.ok; };
  if (k === "back") { back(); return; }
  if (k === "pin") { if (v === "pictures") GATE.pictures = !GATE.pictures; else if (v === "sound") GATE.sound = !GATE.sound; else pinKey(v); draw(); return; }
  if (k === "view") { fresh(); S.view = v as View; S.id = ""; }
  else if (k === "pack") { fresh(); S.view = "pack"; S.id = v; }
  else if (k === "batch") { fresh(); S.view = "batch"; S.id = v; }
  else if (k === "two") S.two = v ? { who: v, pin: "", wrong: false } : null;
  else if (k === "read") { if (!f("code")) need("code"); else readCode(f("code")); }
  else if (k === "scan") { if (HW.down("scanner")) S.f.code = v; else readCode(v); }
  else if (k === "packit") { const r = P.pack(u, S.id, S.read, two); if (go(r)) { S.view = "packed"; S.id = ""; S.read = []; } }
  else if (k === "askopen") S.ask = true;
  else if (k === "ask") { if (!f("ask")) need("ask"); else if (go(P.ask(u, S.id, f("ask")), "ask")) { S.view = "todo"; S.id = ""; S.ask = false; } }
  else if (k === "more") go(P.askAgain(u, v));
  else if (k === "hand") go(P.handOver(u, v, S.tick[`name:${v}`] === true));
  else if (k === "door") go(P.toDoor(u, v, S.tick[`yes:${v}`] === true));
  else if (k === "print") { if (!HW.down("label_printer")) S.printed = v; }
  else if (k === "unpack") go(P.unpack(u, v));
  else if (k === "count") { const n = whole("counted"); if (n === null) need("counted", t("rx_need_whole")); else go(P.count(u, S.id, n, two, f("cwhy") || WHYS[0]), "counted"); }
  else if (k === "hold") go(M.hold(u, S.id, f("hwhy") || "looks_wrong"));
  else if (k === "letgo") { if (!f("lwhy")) need("lwhy"); else { const r = P.letGo(two ?? u, S.id, f("lwhy")); go(r, "lwhy"); } }
  else if (k === "throw") { const gone = (M.stock().find((b) => b.batch === S.id)?.expiry ?? 0) <= now(); go(P.throwAway(u, S.id, f("twhy") || (gone ? "out_of_date" : "broken"), two)); }
  else if (k === "receive") { const n = whole("qty"), d = plain(f("until")); if (!f("batch")) need("batch"); else if (!n) need("qty", t("rx_need_whole")); else if (!medDayOk(d)) need("until", t("rx_need_day")); else { const r = M.receive(u, f("item") || ITEMS[0]!, plain(f("batch")).toUpperCase(), n, Date.parse(d) / 60_000 + RXDAY); if (!r.ok && r.why === "out_of_date") need("until", t("rx_expired")); else go(r, "batch", "qty", "until"); } }
  else if (k === "order") { const l = P.low().filter((x) => x.order > 0).map((x) => ({ item: x.item, qty: S.f[`o_${x.item}`] ? whole(`o_${x.item}`) ?? 0 : x.order })); const bad = l.find((x) => x.qty < 1); if (bad) need(`o_${bad.item}`, t("rx_need_whole")); else go(P.order(u, l), ...l.map((x) => `o_${x.item}`)); }
  else if (k === "orderagain") { const n = ORD.toOrderAgain(v); if (n) go(P.order(u, n.lines, n.id)); }
  else if (k === "unpackit") { fresh(); S.view = "arrive"; S.id = v; }
  else if (k === "arrived") {
    const o = { sent: ORD.sent(S.id) }, count: Record<string, MedArrivalCount> = {}; if (!o.sent.length) { draw(); return; }
    for (const b of o.sent) { const c = whole(`c_${b.batch}`), d = f(`d_${b.batch}`) ? whole(`d_${b.batch}`) : 0; if (c === null) { need(`c_${b.batch}`, t("rx_need_whole")); draw(); return; } if (d === null || d > c) { need(`d_${b.batch}`, t("rx_need_whole")); draw(); return; } count[b.batch] = { counted: c, damaged: d, too_warm: S.tick[`w_${b.batch}`] === true }; }
    const odd = o.sent.find((b) => { const h = M.stock().find((x) => x.batch === b.batch); return !!h && h.item !== b.item; }); if (odd) { fail(t("rx_other_pack"), odd.batch); draw(); return; }
    const l = [...o.sent]; if (!ORD.arrive(u, S.id, count).ok) { refused(""); draw(); return; } for (const b of l) { const c = count[b.batch]!, good = c.counted - (c.damaged ?? 0); if (good > 0 && M.receive(u, b.item, b.batch, good, (b.expiry + 1) * RXDAY).ok && c.too_warm) M.hold(u, b.batch, "too_warm"); }
    if (go(P.here(u, S.id))) { S.view = "orders"; S.id = ""; S.tick = {}; S.f = {}; }
  }
  else if (k === "callback") { const n = called().find((x) => x.batch === v), left = M.stock().filter((x) => x.batch === v).reduce((a1, x) => a1 + Math.max(0, x.left), 0); if (n) { if (M.stock().some((x) => x.batch === v)) P.recall(u, v, n.why); if (ORD.kept(u, v, left).ok) done(); else refused(""); } }
  else if (k === "level") { const lo = whole("lmin"), hi = whole("lmax"); if (lo === null) need("lmin", t("rx_need_whole")); else if (hi === null || hi <= lo) need("lmax", t("rx_need_whole")); else go(P.level(u, f("litem") || ITEMS[0]!, lo, hi), "lmin", "lmax"); }
  else if (k === "recall") { const b = plain(f("rbatch")).toUpperCase(); if (!b || !M.stock().some((x) => x.batch === b)) need("rbatch"); else if (!f("rnote")) need("rnote"); else go(P.recall(u, b, f("rnote")), "rbatch", "rnote"); }
  else if (k === "told") { const j = v.indexOf(":"); go(P.told(u, v.slice(0, j), v.slice(j + 1))); }
  else { const r = medAskAct(P, u, a, (x) => S.f[x] ?? ""); if (r) { if ("done" in r) done(); else if ("need" in r) need(r.need, t("ma_why")); else refused(""); } }
  tell(); draw(); void PO.kick();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwarePanelHtml(t, HW);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "todo", "pack", "new_warning", "controlled_medicine", "part", "packed", "stock", "batch", "book", "orders", "delivery", "recall", "supplier_recall", "fridge", "for_you", "waits_to_go", "not_accepted"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); fresh(); S.view = "todo"; S.id = ""; draw(); return; }
    GATE.goAfterPin(() => { S.online = k !== "waits_to_go"; panel(); seed(); fresh(); S.id = ""; const id = (item: string, p?: string): string => P.waiting().find((r) => r.item === item && (!p || name(r.p) === p))?.id ?? "";
      S.view = k === "packed" ? "packed" : k === "stock" || k === "fridge" ? "shelf" : k === "book" ? "book" : k === "orders" || k === "waits_to_go" || k === "not_accepted" ? "orders" : k === "delivery" ? "arrive" : k === "recall" || k === "supplier_recall" ? "recalls" : k === "for_you" ? "tasks" : "todo";
      const open = (item: string): void => { S.view = "pack"; S.id = id(item); };
      if (k === "pack") open("Paracetamol"); if (k === "new_warning") open("Amoxicillin"); if (k === "controlled_medicine") { open("Morphine"); S.read = P.take(S.id).from.map((x) => x.batch); } if (k === "part") open("Ibuprofen");
      if (k === "book") { P.pack("paul", id("Morphine"), ["M-009"], "nia"); P.count("paul", "M-009", 34, "sara"); }
      if (k === "batch") { S.view = "batch"; S.id = "M-009"; }
      if (k === "waits_to_go" || k === "not_accepted") { if (k === "not_accepted") LETTERS.no.set("O-RX-1", "licence"); P.order("paul", [{ item: "Paracetamol", qty: 100 }]); if (k === "not_accepted") P.order("paul", [{ item: "Ibuprofen", qty: 60 }]); void PO.kick(); }
      if (k === "delivery" || k === "supplier_recall") { const o = P.order("paul", [{ item: "Ibuprofen", qty: 60 }, { item: "Insulin", qty: 10 }]); if (o.ok) void (async () => {
        const both = async (): Promise<void> => { await POST.round("paul"); await supplierSays(); await POST.round("paul"); }; await both(); await both(); if (k === "delivery") { S.id = o.ref; draw(); return; }
        const l = ORD.sent(o.ref); ORD.arrive("paul", o.ref, Object.fromEntries(l.map((x) => [x.batch, { counted: x.qty }]))); for (const x of l) M.receive("paul", x.item, x.batch, x.qty, (x.expiry + 1) * RXDAY); P.here("paul", o.ref); await POST.round("paul"); await SUPD.P.round("vera"); SUPD.sync();
        SUPD.recall("vera", l[0]!.batch, t("rx_notice_hint")); await SUPD.P.round("vera"); await POST.round("paul"); tell(); draw(); })(); }
      if (k === "recall") P.recall("paul", "P-198", t("rx_notice_hint"));
      if (k === "fridge") { const r = M.fridge("paul", ["N-052"], [{ at: now() - 60, centi: 400 }, { at: now() - 50, centi: 1200 }, { at: now() - 5, centi: 1300 }], { low: 200, high: 800, minutes: 30 }); S.msg = { level: "error", text: t("rx_fridge_warm", { n: num(r.outside) }), how: t("rx_fridge_how") }; }
      tell(); draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; if (e.type === "input" && DSH.input(el)) return; const q = el.dataset?.["tick"]; if (q) { S.tick[q] = el.checked; return; } const k = el.dataset?.["field"]; if (k) S.f[k] = e.type === "input" && el.tagName === "INPUT" ? el.value.slice(0, 300) : el.value; };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (c.dataset["kit"]?.startsWith("hw:")) { HW.set(c.dataset["kit"].slice(3), c.value); draw(); return; } if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); TODO.tick(Date.now()); const el = document.getElementById("log"); if (el && S.ticks % 3 === 0) el.innerHTML = LOG.html(esc, chip, t("no_events")); if (GATE.tick()) draw();
    if (S.ticks % 10 === 0) void supplierSays(); PO.tick(Date.now()); }, 400);   // the supplier's answers, played here
  new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
watchNames(document.body, () => t);
