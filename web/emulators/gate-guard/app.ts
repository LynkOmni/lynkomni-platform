/** LynkGate guard (build section 9; GATE UPDATE, master blueprint section 90, emulator gate.guard). The phone a guard carries at a
 *  gate: they sign in with their own PIN, see who is expected, scan a visitor's pass (it is checked without the internet), let the
 *  person in or out, open with a reason when something is not right, and at a school let a child go only with an adult the parents
 *  listed for today. The real engines are ts/src/gatelive.ts LiveGate and ts/src/gateplacelive.ts LiveGatePlace. The guard decides;
 *  a doubt is "Please check", never an accusation. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { gvAnswerHtml } from "../../../ts/src/gateanswer.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, plain, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { designedState, panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";

import { LiveGate } from "../../../ts/src/gatelive.js";
import type { GtAnswer, GtRes } from "../../../ts/src/gatelive.js";
import { LiveGatePlace } from "../../../ts/src/gateplacelive.js";
import { gvPassedHtml } from "../../../ts/src/gateview.js";
import { LiveGateGuard } from "../../../ts/src/gateguardlive.js";
import { LiveGateAsks } from "../../../ts/src/gatehomelive.js";
import { GG_TITLE, GG_VIEWS, gateGuard, type GgView } from "../../../ts/src/gateguard.js";

declare const DATA: Build & { brand: { body: string } };
type View = "home" | "scan" | "result" | "pickup" | "child" | GgView;
const S: PanelState & { view: View; child: number; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", child: 0, ticks: 0 };
/** What the guard scanned, typed and picked just now. */
const F = { lane: "", reason: "", why: false, msg: "", how: "", done: "", adult: "", name: "", passed: "" };
let AT: GtAnswer | null = null;
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each guard signs in with their own PIN, so every decision is theirs. 8642 is the sample
 *  duress PIN: the phone looks the same but shows nobody, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "g1", name: "Paul", role: "guard", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "gate-guard", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engines, with a sample site
const NAME: Record<string, string> = { g1: "Paul", m1: "Eric", o1: "Grace" };
const now = (): number => Math.floor(Date.now() / 1000);
const me = (): string => GATE.me()?.person ?? "";
const PEOPLE = [...STAFF.staff.map((p) => ({ id: p.person, role: p.role as string })), { id: "h1", role: "resident" }, { id: "h2", role: "resident" }];
let P = new LiveGate(PEOPLE, "sample", now), H = new LiveGatePlace(P), U = new LiveGateGuard(P), A = new LiveGateAsks(P), IN = "", OUT = "", KEPT = new Set<string>();
/** Sample passes: two for today, one for tomorrow, one that ended and one from another site. */
let QR: { id: string; name: string; qr: string }[] = [];
const ADULTS: Record<string, string> = { a1: "Jean", a2: "Aline", a3: "Efua" };     // sample first names; the real list holds only the school's own numbers
const CHILDREN = ["c1", "c2"];
const clock = (s: number): string => C.clock(s * 1000);
const PATH = "/gate/guard";
let SEAL = 1;
function clear(): void { F.lane = ""; F.reason = ""; F.why = false; F.msg = ""; F.how = ""; F.adult = ""; F.name = ""; AT = null; }
function seed(): void {
  P = new LiveGate(PEOPLE, "sample", now, "Plus"); H = new LiveGatePlace(P); U = new LiveGateGuard(P); A = new LiveGateAsks(P); KEPT = new Set(); clear(); F.done = ""; F.passed = ""; PG.reset();
  const s = P.addSite({ name: "Sample", kind: "private", currency: C.pack().currency }, "m1").id!, t0 = now(); SITE = s;
  IN = P.addLane({ site: s, name: "1", dir: "in", types: ["qr", "manual"], people: true }, "m1").id!; OUT = P.addLane({ site: s, name: "1", dir: "out", types: ["qr", "manual"], people: true }, "m1").id!;
  const pass = (name: string, from: number, until: number): { id: string; name: string; qr: string } => { const r = P.invite({ kind: "visitor", site: s, name, from: t0 + from, until: t0 + until }, "m1"); return { id: r.id!, name, qr: r.qr! }; };
  QR = [pass("Jean", -3600, 7200), pass("Aline", -1800, 10_800), pass("Efua", 86_400, 90_000)];
  WHO = {};
  for (const [name, plate, host] of [["Ama Mensah", "LK 204 A", "h1"], ["Kofi Boateng", "LK 118 C", "h2"], ["Kivu Foods", "LK 317 B", ""]] as const) { const id = P.addAccount({ name, kind: "allowed", site: s, plates: [plate] }, "m1").id!; if (host) WHO[id] = host; }
  A.notes["h1"] = t("ga_h_note_eg"); const q = P.invite({ kind: "visitor", site: s, name: "Yaw", from: t0 - 600, until: t0 + 7200 }, "h1"); QR.unshift({ id: q.id!, name: "Yaw", qr: q.qr! });
  H.book({ site: s, from: t0, until: t0 + 3600, plate: "LK 317 B", firm: "Kivu Foods" }); H.book({ site: s, from: t0 + 7200, until: t0 + 10_800, plate: "LK 552 D", firm: "Volta Steel" });
  P.makeGlass(2, "o1", (n) => (n === 0 ? 0 : (SEAL = (SEAL * 7 + 3) % n)));
  H.guardians = { c1: ["a1", "a2"], c2: ["a2"] }; H.mayCollect("c1", "a1", "a1", null); H.mayCollect("c1", "a2", "a2", null); H.mayCollect("c2", "a2", "a2", null);
}
/** Sample people of the site: only some can be asked on their own phone. */
let WHO: Record<string, string> = {}, SITE = "";
const PG = gateGuard({ t: (k, v) => t(k, v), esc, num: (n) => new Intl.NumberFormat(C.locale()).format(n), clock, date: (x) => C.date(x * 1000), online: () => S.online, me, manager: () => GATE.role() === "manager" || GATE.role() === "owner", name: (id) => NAME[id] ?? "", siteName: () => t("sample_shop"), dir: () => ({ lang: S.lang, dir: DATA.i18n[S.lang]?.dir ?? "ltr" }), person: (a) => WHO[a] ?? null, G: () => P, H: () => H, U: () => U, A: () => A, site: () => SITE, lanes: () => ({ in: IN, out: OUT }), through: (id) => { wrote({ ok: true, id }); F.passed = id; }, redraw: () => draw() });
const extra = (v: View): v is GgView => (GG_VIEWS as readonly string[]).includes(v);
/** What the phone cannot do alone here: the answers of the person who was asked. */
function hostSays(k: "yes" | "no" | "none"): void { const a = A.asks.find((x) => x.id === PG.asked()); if (!a) return; if (k === "none") { a.t -= 1_000; A.tick(); } else A.answer(a.id, k === "yes", a.host); }
const wrote = (r: GtRes): void => { if (r.ok && r.id && !S.online) KEPT.add(r.id); };

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "home", kind: "action", title: t("ga_visitors"), act: "view:home" }, ...(GATE.limited ? [] : [{ id: "scan", kind: "action", title: t("ga_scan"), act: "view:scan" } as Entry, { id: "pickup", kind: "action", title: t("ga_pickup"), act: "view:pickup" } as Entry, ...GG_VIEWS.map((v) => ({ id: v, kind: "action", title: t(GG_TITLE[v]), act: `view:${v}` }) as Entry)])],
  account: () => sampleAccount(t, GATE.role() || "guard", ["guard", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const top2 = (title: string): string => `${backLink()}<h2>${esc(title)}</h2>`;
const okHtml = (): string => (F.done ? noticeHtml(t, { level: "success", text: F.done }) : "");
const row = (name: string, sub: string, extra = ""): string => `<li><div><strong>${esc(name)}</strong><span class="sub">${esc(sub)}</span></div>${extra}</li>`;
function home(): string {
  if (GATE.limited) return `<h2>${esc(t("ga_visitors"))}</h2><p class="hint">${esc(t("ga_none"))}</p>${appShortFooter(C)}`;      // the quiet duress view shows nobody
  const today = P.passes.filter((p) => !p.cancelled && !p.used.length && p.until > now() && p.from < now() + 43_200), inside = P.passes.filter((p) => P.inside(p.id, p.site)), log = [...P.passed].reverse().slice(0, 6);
  const name = (id: string | null): string => P.passes.find((p) => p.id === id)?.name ?? "";
  return `<h2>${esc(t("ga_visitors"))}</h2>${okHtml()}${PG.said ? noticeHtml(t, { level: "success", text: PG.said }) : ""}${PG.car(F.passed)}${today.length ? `<ul class="points" data-order="fixed" data-why="time_size">${today.map((p) => row(p.name, t("ga_window", { a: clock(p.from), b: clock(p.until) }))).join("")}</ul>` : `<p class="hint">${esc(t("ppl_at_no_visitors"))}</p>`}
    <div class="stack"><button class="primary" data-act="view:scan">${icon("ui-qr")}${esc(t("ga_scan"))}</button><button class="secondary" data-act="view:pickup">${esc(t("ga_pickup"))}</button>${GG_VIEWS.map((v) => `<button class="secondary" data-act="view:${v}">${esc(t(GG_TITLE[v]))}</button>`).join("")}</div>
    ${inside.length ? `<h3>${esc(t("ga_inside"))}</h3><ul class="points" data-order="fixed" data-why="time_size">${inside.map((p) => row(p.name, t("ga_l_in", { time: clock(p.used[0] ?? 0) }))).join("")}</ul>` : ""}
    <section class="mcard" aria-labelledby="c_g"><h3 id="c_g">${esc(t("ga_today"))}</h3>${log.length ? log.map((p) => gvPassedHtml(p, t, clock, String, name(p.who), p.by ? NAME[p.by] ?? "" : "", KEPT.has(p.id) ? chip("queued") : "")).join("") : `<p class="hint">${esc(t("ga_none"))}</p>`}</section>${appShortFooter(C)}`;
}
/** A real phone reads the pass with its camera; here a labelled sample pass goes through the same check. */
function scanView(): string {
  return `${top2(t("ga_scan"))}<p>${esc(t("ga_scan_pick"))}</p><section class="mcard" aria-labelledby="c_s"><h3 id="c_s">${esc(t("bd_sample"))}</h3><div class="stack">${QR.map((q, i) => `<button class="secondary" data-act="read:${i}">${icon("ui-qr")}${esc(q.name)}</button>`).join("")}<button class="secondary" data-act="read:9">${icon("ui-qr")}${esc(t("ga_other"))}</button></div></section>`;
}
function resultView(): string {
  const p = P.passes.find((x) => x.id === AT!.who), out = F.lane === OUT, let_ = t(out ? "ga_let_out" : "ga_let_in");
  const box = `${F.msg ? noticeHtml(t, { level: "error", text: F.msg, field: "gReason", how: F.how }) : ""}<label class="field" for="gReason"><span>${esc(t("ga_reason"))}</span><input id="gReason" data-field="reason" value="${esc(F.reason)}" autocomplete="off" placeholder="${esc(t("ga_reason_hint_person"))}"></label>`;
  return `${top2(F.name || t("ga_other"))}${gvAnswerHtml(AT!, t, String)}${p ? `<p class="hint">${esc(t("ga_window", { a: clock(p.from), b: clock(p.until) }))}</p>${PG.pass(p)}` : ""}${AT!.answer === "open" ? "" : F.why ? box : ""}
    <div class="stack">${AT!.answer === "open" || F.why ? `<button class="primary" data-act="open">${esc(let_)}</button>` : `<button class="secondary" data-act="why">${esc(t("ga_open_why"))}</button>`}<button class="secondary" data-act="turned">${esc(t("ga_turned_person"))}</button></div>`;
}
function pickupView(): string {
  return `${top2(t("ga_pickup"))}${okHtml()}<ul class="points" data-order="fixed" data-why="numbered">${CHILDREN.map((c, i) => { const g = H.collected.find((x) => x.child === c); return row(t("ga_child", { n: i + 1 }), g ? t("ga_left_with", { name: ADULTS[g.adult] ?? "", time: clock(g.t) }) : t("ga_inside"), g ? "" : `<button class="secondary" data-act="child:${i}">${esc(t("ga_check"))}</button>`); }).join("")}</ul>`;
}
/** Only an adult the parents listed for today. The guard compares the face with the person in front of them; LynkOmni recognises nobody. */
function childView(): string {
  const gone = H.collected.find((x) => x.child === CHILDREN[S.child]);
  if (gone) return `${top2(t("ga_child", { n: S.child + 1 }))}${noticeHtml(t, { level: "success", text: t("ga_left_with", { name: ADULTS[gone.adult] ?? "", time: clock(gone.t) }) })}`;
  const c = CHILDREN[S.child]!, ok = H.pickup.some((p) => p.child === c && p.adult === F.adult);
  return `${top2(t("ga_child", { n: S.child + 1 }))}<p><strong>${esc(t("ga_who_came"))}</strong></p><div class="stack" role="group" aria-label="${esc(t("ga_who_came"))}">${Object.entries(ADULTS).map(([id, n]) => `<button class="secondary" data-act="adult:${id}" aria-pressed="${F.adult === id}">${esc(n)}</button>`).join("")}<button class="secondary" data-act="adult:none" aria-pressed="${F.adult === "none"}">${esc(t("ga_other"))}</button></div>
    ${!F.adult ? "" : ok ? `${noticeHtml(t, { level: "success", text: t("ga_listed") })}<div class="stack"><button class="primary" data-act="leave">${esc(t("ga_child_go"))}</button></div>` : alertNoteHtml(t, { word: "please_check", text: t("ga_not_listed") })}`;
}

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "gate.guard", "Gate guard", { short_side: 390, touch: true, camera: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** A guard's phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
/** Beside the phone: the made-up answer of the person who was asked. */
function askedBox(): void {
  const el = document.getElementById("till"); if (!el) return; const on = GATE.open && !GATE.limited && A.asks.some((x) => x.id === PG.asked() && x.state === "waiting"); el.hidden = !on; el.innerHTML = ""; if (!on) return; applyRoot(el, W);
  el.innerHTML = `<h3>${esc(t("ga_p_play"))}</h3><div class="tbtns">${([["yes", "ga_g_pl_yes"], ["no", "ga_g_pl_no"], ["none", "ga_g_pl_none"]] as const).map(([k, w]) => `<button type="button" data-play="${k}">${esc(t(w))}</button>`).join("")}</div>`;
}
function draw(): void { askedBox(); drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the lists, a scan and a child's pick-up; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "home", path: PATH, step: S.view === "home" ? undefined : S.view } : null),
    state: S, keys: ["view", "child"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { clear(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "home"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-gate")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (GATE.limited) S.view = "home";
  // Back to a scan already answered asks for the pass again: never an answer that was already used
  return S.view === "scan" || (S.view === "result" && !AT) ? scanView() : S.view === "result" ? resultView() : S.view === "pickup" ? pickupView() : S.view === "child" ? childView() : extra(S.view) ? `${top2(t(GG_TITLE[S.view]))}${PG.html(S.view)}` : home();
}
function go(v: View): void { clear(); if (v !== S.view) PG.reset(); S.view = v; }
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = ""] = a.split(":");
  if (k === "back") { back(); return; }
  if (GATE.limited) { draw(); return; }
  if (PG.act(a)) { if (F.passed && S.view === "new") { S.view = "home"; draw(); } return; }
  F.msg = ""; F.done = "";
  if (k === "view") { F.passed = ""; go(v === "scan" || v === "pickup" || extra(v as View) ? (v as View) : "home"); }
  else if (k === "read") {
    const q = QR[Number(v)], lane = q && P.inside(q.id, P.lane(IN)!.site) ? OUT : IN, r = P.arrive(lane, { qr: q?.qr ?? "g1.other.1.2.x" });
    if ("answer" in r) { go("result"); AT = r; F.lane = lane; F.name = q?.name ?? ""; }
  } else if (k === "why") F.why = true;
  else if (k === "turned") { P.turnBack(F.lane, me()); go("home"); }
  else if (k === "open") {
    const r = P.open(F.lane, me(), F.reason);
    if (r.ok) { wrote(r); P.through(r.id!, 1); go("home"); F.passed = r.id!; F.done = t("ga_opened"); }
    else { F.why = true; F.msg = t(r.why === "needs_manager" ? "ga_need_manager" : "ga_need_reason"); F.how = t(r.why === "needs_manager" ? "fd_ask_manager" : "ga_need_how"); }
  } else if (k === "child") { go("child"); S.child = Number(v) === 1 ? 1 : 0; }
  else if (k === "adult") { F.adult = v; if (v !== "none" && ADULTS[v] === undefined) F.adult = ""; }
  else if (k === "leave") { const n = ADULTS[F.adult] ?? "", r = H.collect(CHILDREN[S.child]!, F.adult, me()); if (r.ok) { go("pickup"); F.done = t("ga_left_with", { name: n, time: clock(now()) }); } }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(DM.touch() ? ["online", "country", "dark", "lang", "turn"] : ["online", "country", "dark", "lang"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "visitors", "scan", "may_enter", "too_early", "unknown_pass", "no_reason", "came_in", "leaving", "pickup", "child", "listed", "not_listed", "child_left", "guard_new", "guard_asked", "guard_yes", "guard_no", "guard_silent", "guard_find", "guard_trucks", "guard_weigh", "guard_book", "guard_note", "guard_code", "guard_error"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); go("home"); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); go("home");
      if (k === "scan") act("view:scan"); if (k === "may_enter") act("read:0"); if (k === "too_early" || k === "no_reason") act("read:2"); if (k === "unknown_pass") act("read:9");
      if (k === "no_reason") { act("why"); act("open"); }
      if (k === "came_in" || k === "leaving") { act("read:1"); act("open"); } if (k === "leaving") act("read:1");
      if (k === "pickup") act("view:pickup"); if (["child", "listed", "not_listed", "child_left"].includes(k)) act("child:0");
      if (k === "listed" || k === "child_left") act("adult:a1"); if (k === "not_listed") act("adult:a3"); if (k === "child_left") act("leave");
      if (k === "guard_new" || k === "guard_error") act("view:new"); if (k === "guard_error") act("gg:ask"); if (k === "guard_find") { act("view:find"); PG.typed({ find: "Ama" }); } if (k === "guard_note") { act("view:note"); U.happened(SITE, { kind: "damage", text: t("ga_g_words_eg"), pics: [] }, "g1"); } if (k === "guard_code") act("view:code"); if (["guard_trucks", "guard_weigh", "guard_book"].includes(k)) act("view:trucks"); if (k === "guard_weigh") act(`gg:truck:${H.slots[0]!.id}`);
      if (["guard_asked", "guard_yes", "guard_no", "guard_silent"].includes(k)) { act("view:new"); PG.typed({ name: "Efua" }, Object.keys(WHO)[0]!); act("gg:ask"); if (k === "guard_yes") hostSays("yes"); if (k === "guard_no") hostSays("no"); if (k === "guard_silent") hostSays("none"); }
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.getElementById("till")?.addEventListener("click", (e) => { const k = (e.target as HTMLElement).closest<HTMLElement>("[data-play]")?.dataset["play"]; if (k === "yes" || k === "no" || k === "none") { hostSays(k); draw(); } });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (PG.input(el.dataset["field"] ?? "", plain(el.value).slice(0, 500)) && !GATE.limited) { draw(); const b = document.getElementById(el.id) as HTMLInputElement | null; b?.focus(); b?.setSelectionRange(b.value.length, b.value.length); } if (el.dataset["field"] === "reason") F.reason = plain(el.value).slice(0, 120); });
  document.addEventListener("change", (e) => { const el = e.target as HTMLInputElement, f = el.files?.[0]; if (el.dataset?.["pick"]) PG.input(el.dataset["pick"], el.value); if (f && el.dataset["file"] && GATE.open && !GATE.limited) PG.file(el.dataset["file"], f, F.passed); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.online) KEPT.clear(); draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const w = A.asks.filter((x) => x.state === "waiting").length; A.tick(); if (GATE.tick() || w !== A.asks.filter((x) => x.state === "waiting").length) draw(); }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
void fitToWidth;
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
