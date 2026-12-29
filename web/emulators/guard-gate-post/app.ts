/** LynkGuard gate post (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator guard.gate_post). The person in the
 *  gatehouse signs in with their own PIN and sees which of the business's vehicles are expected to leave. They check who is driving
 *  and the seal against the pass, then let the vehicle out or hold it. When something differs, a manager or the owner, never the
 *  person at the gate, approves with their own PIN and a reason; one reported stolen never leaves. The person decides: LynkOmni
 *  never opens or closes a barrier by itself. The real engine is ts/src/gatepostlive.ts LiveGatePost; an alarm is an incident of
 *  ts/src/sentrylive.ts. No plate, name or place is in an event. Works with no connection. Sample data only. */
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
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
import { pinPad } from "../../../ts/src/signin.js";
import { LiveGatePost } from "../../../ts/src/gatepostlive.js";
import type { GpEntry, GpProblem, GpSeen } from "../../../ts/src/gatepostlive.js";

declare const DATA: Build & { brand: { body: string } };
type View = "board" | "unit" | "approve";
const S: PanelState & { view: View; open: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "board", open: "", ticks: 0 };
/** What the person at the gate has seen of the vehicle in front of them, and the manager's own PIN while it is typed. */
const G = { same: null as boolean | null, seal: "", checked: false, ask: false, reason: "", msg: "", who: "", pin: "", pictures: false, sound: true, sure: false };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person at the gate signs in with their own PIN, so every decision is theirs. 8642 is
 *  the sample duress PIN: the tablet looks the same but shows no vehicles, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "g1", name: "Paul", role: "staff", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "guard-gate-post", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with sample data
const PEOPLE = [...STAFF.staff.map((p) => ({ id: p.person, role: p.role })), { id: "d1", role: "driver" }, { id: "d2", role: "driver" }];
const NAME: Record<string, string> = { g1: "Paul", m1: "Eric", o1: "Grace", d1: "Jean", d2: "Aline" };
const UNITS = [{ id: "v1", n: 1, truck: false }, { id: "v2", n: 2, truck: true }, { id: "v3", n: 3, truck: false }, { id: "v4", n: 4, truck: true }, { id: "v5", n: 5, truck: false }];
const now = (): number => Math.floor(Date.now() / 1000);
const me = (): string => GATE.me()?.person ?? "";
let P = new LiveGatePost(PEOPLE, UNITS.map((u) => u.id), now), KEPT = new Set<string>();
const SEAL = "AB 4471";                                          // a sample code, not a word: seals carry Latin letters and digits everywhere
let STOLEN = "";
function clear(): void { G.same = null; G.seal = ""; G.checked = false; G.ask = false; G.reason = ""; G.msg = ""; G.who = ""; G.pin = ""; G.sure = false; }
function seed(): void {
  P = new LiveGatePost(PEOPLE, UNITS.map((u) => u.id), now); KEPT = new Set(); STOLEN = ""; clear();
  P.stolen = (u) => u === STOLEN;
  P.onAlarm = (a) => { LOG.emit("ProtectionAlertRaised", { alert_id: a.id, subject_id: a.about, alert: a.alarm, level: a.level }); };
  const t0 = now();
  P.give({ unit: "v1", driver: "d1", from: t0 - 600, until: t0 + 3600, seal: SEAL, by: "m1" });
  P.give({ unit: "v2", driver: "d2", from: t0 + 7200, until: t0 + 10_800, by: "m1" });
  P.give({ unit: "v4", driver: "d2", from: t0 - 1200, until: t0 + 1800, by: "m1" });
  P.letOut("v4", "m1", { driver: "d2", seal: "" });
}
const uname = (id: string): string => { const u = UNITS.find((x) => x.id === id)!; return u.truck ? t("gpo_truck", { n: u.n }) : t("gpo_van", { n: u.n }); };
const clock = (s: number): string => C.clock(s * 1000);
const seen = (): GpSeen => { const p = P.passOf(S.open); return { driver: p && G.same ? p.driver : "", seal: G.seal }; };
const PATH = "/guard/gate";
const wrote = (r: { ok: boolean; id?: string }): void => { if (r.ok && r.id && !S.online) KEPT.add(r.id); };

// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }),
  entries: (): Entry[] => [{ id: "board", kind: "action", title: t("gpo_board"), act: "view:board" }, ...(GATE.limited ? [] : UNITS.map((u): Entry => ({ id: u.id, kind: "action", title: uname(u.id), act: `open:${u.id}` })))],
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const windowOf = (id: string): string => { const p = P.passOf(id); return p ? t("gpo_window", { a: clock(p.from), b: clock(p.until) }) : ""; };
const unitButton = (id: string): string => { const h = P.heldSince(id), p = P.passOf(id);
  return `<li><button class="jb" data-act="open:${id}"><strong>${esc(uname(id))}</strong>${p ? `<span>${esc(t("gpo_driver", { name: NAME[p.driver] ?? "" }))}</span><span>${esc(windowOf(id))}</span>` : ""}${h ? `<span class="tag">${esc(t("gpo_held", { time: clock(h) }))}</span>` : ""}</button></li>`; };
const entry = (e: GpEntry): string => { const name = uname(e.unit), time = clock(e.t);
  return `<div class="row"><div><strong>${esc(t(e.what === "out" ? "gpo_l_out" : e.what === "in" ? "gpo_l_in" : e.what === "held" ? "gpo_l_held" : "gpo_l_un", { name, time }))}</strong><span class="sub">${esc(NAME[e.by] ?? "")}${e.allowed_by ? ` · ${esc(t("gpo_allowed", { name: NAME[e.allowed_by] ?? "" }))}` : ""}${e.reason ? ` · ${esc(e.reason)}` : ""}</span></div>${KEPT.has(e.id) ? chip("queued") : ""}</div>`; };
function board(): string {
  const all = GATE.limited ? [] : UNITS.map((u) => u.id);                       // the quiet duress view shows no vehicles
  const inside = all.filter((id) => !P.outside.has(id));
  const col = (id: string, title: string, list: string[]): string => `<section class="col" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)} <span>${list.length}</span></h3>${list.length ? `<ul data-order="fixed" data-why="time_size">${list.map(unitButton).join("")}</ul>` : `<p class="sub">${esc(t("gpo_none"))}</p>`}</section>`;
  const log = GATE.limited ? [] : [...P.log].reverse().slice(0, 8);
  return `<h2>${esc(t("gpo_board"))}</h2><div class="cols">${col("d", t("gpo_due"), inside.filter((id) => P.passOf(id)).sort((a, b) => P.passOf(a)!.from - P.passOf(b)!.from))}${col("n", t("gpo_in"), inside.filter((id) => !P.passOf(id)))}${col("o", t("gpo_away"), all.filter((id) => P.outside.has(id)))}</div>
    <section class="card" aria-labelledby="c_l"><h3 id="c_l">${esc(t("gpo_log"))}</h3>${log.length ? log.map(entry).join("") : `<p class="sub">${esc(t("gpo_none"))}</p>`}</section><p class="sub">${esc(t("gpo_rule"))}</p>`;
}
function why(x: GpProblem): string {
  const p = P.passOf(S.open);
  return x === "no_pass" ? t("gpo_no_pass") : x === "too_early" ? t("gpo_early", { time: clock(p?.from ?? 0) }) : x === "too_late" ? t("gpo_late", { time: clock(p?.until ?? 0) }) : x === "other_driver" ? t("gpo_other") : x === "seal_differs" ? t("gpo_seal_bad") : t("gpo_theft");
}
function unitView(): string {
  const id = S.open, p = P.passOf(id), h = P.heldSince(id), head = `${backLink()}<h2>${esc(uname(id))}</h2>`;
  if (P.outside.has(id)) return `${head}<p>${esc(t("gpo_away"))}</p><div class="acts"><button class="primary" data-act="in">${esc(t("gpo_back_in"))}</button></div>`;
  const ask = p ? `<section class="card" aria-labelledby="c_d"><h3 id="c_d">${esc(t("gpo_is_driver", { name: NAME[p.driver] ?? "" }))}</h3><div class="acts"><button class="secondary" data-act="same:yes" aria-pressed="${G.same === true}">${esc(t("ppl_sv_yes"))}</button><button class="secondary" data-act="same:no" aria-pressed="${G.same === false}">${esc(t("ppl_sv_no"))}</button></div>
      ${p.seal !== null ? `<label class="field" for="gSeal"><span>${esc(t("gpo_seal"))}</span><input id="gSeal" data-field="seal" value="${esc(G.seal)}" placeholder="${SEAL}" autocomplete="off"></label>` : ""}
      ${G.checked ? "" : `${G.ask ? noticeHtml(t, { level: "error", text: t("gpo_is_driver", { name: NAME[p!.driver] ?? "" }), how: t("fd_must_choose") }) : ""}<div class="acts"><button class="primary" data-act="check">${esc(t("gpo_check"))}</button></div>`}</section>` : "";
  const ready = !p || G.checked, bad = ready ? P.check(id, seen()) : [];
  const result = !ready ? "" : !bad.length ? `${noticeHtml(t, { level: "success", text: t("gpo_ok") })}<div class="acts"><button class="primary" data-act="out">${esc(t("gpo_let_out"))}</button></div>`
    : `${bad.map((x) => alertNoteHtml(t, { word: "please_check", text: why(x) })).join("")}<div class="acts"><button class="primary" data-act="hold">${esc(t("gpo_hold"))}</button>${bad.includes("theft_mode") ? "" : `<button class="secondary" data-act="ask">${esc(t("gpo_allow"))}</button>`}</div>`;
  return `${head}${p ? `<p>${esc(windowOf(id))}</p>` : ""}${h ? `<p><span class="tag">${esc(t("gpo_held", { time: clock(h) }))}</span></p>` : ""}${ask}${result}${G.sure ? `<div class="card" role="alertdialog" aria-labelledby="gSure"><h3 id="gSure">${esc(t("gpo_sure"))}</h3><div class="acts"><button class="primary" data-act="passed:yes">${esc(t("ppl_sv_yes"))}</button><button class="secondary" data-act="passed:no">${esc(t("ppl_sv_no"))}</button></div></div>` : `<div class="acts"><button class="secondary" data-act="passed:ask">${esc(t("gpo_unchecked"))}</button></div>`}`;
}
/** A manager or the owner, never the person at the gate, with a reason and their own PIN on this tablet. */
function approveView(): string {
  const head = `${backLink()}<h2>${esc(t("gpo_allow"))}</h2><p>${esc(uname(S.open))}</p>${P.check(S.open, seen()).map((x) => `<p>${esc(why(x))}</p>`).join("")}`;
  const box = `${G.msg ? noticeHtml(t, { level: "error", text: G.msg, field: "gReason", how: t("gpo_need_how") }) : ""}<label class="field" for="gReason"><span>${esc(t("gpo_reason"))}</span><input id="gReason" data-field="reason" value="${esc(G.reason)}" placeholder="${esc(t("gpo_reason_hint"))}" autocomplete="off"></label>`;
  if (!G.who) return `${head}${box}<h3>${esc(t("gpo_who"))}</h3><div class="acts" role="group" aria-label="${esc(t("gpo_who"))}">${STAFF.staff.filter((x) => (x.role === "manager" || x.role === "owner") && x.person !== me()).map((x) => `<button class="secondary" data-act="staff:pick:${x.person}">${esc(x.name)} · ${esc(t(`role_${x.role}`))}</button>`).join("")}</div>`;
  const m = STAFF.staff.find((x) => x.person === G.who)!, wait = Math.max(0, Math.ceil(((STAFF.waitUntil.get(G.who) ?? 0) - Date.now()) / 1000));
  const pad = pinPad({ entered: G.pin.length, length: STAFF.lengthOf(G.who), wrong: STAFF.wrong.get(G.who) ?? 0, waitLeft: wait, pictures: G.pictures, sound: G.sound, title: t("dk_pin_for", { name: m.name }) }, t, icon);
  return `${head}<p>${esc(t("gpo_reason"))}: ${esc(G.reason)}</p>${STAFF.hard.has(G.who) ? noticeHtml(t, { level: "error", text: t("dk_hard_locked"), how: t("fd_ask_manager") }) : ""}<div class="pin dk-gate" data-fit-pin>${pad}</div>`;
}
/** The manager's PIN is checked by the same lock as signing in: wrong tries wait, then lock, and nothing is ever deleted. */
function approvePin(x: string): void {
  if (x === "pictures") G.pictures = !G.pictures; else if (x === "sound") G.sound = !G.sound; else if (x === "clear") G.pin = G.pin.slice(0, -1);
  else if (/^\d$/.test(x) && G.pin.length < STAFF.lengthOf(G.who)) G.pin += x;
  if (G.pin.length < STAFF.lengthOf(G.who)) return;
  const pin = G.pin; G.pin = "";
  const ok = STAFF.signIn(G.who, pin, Date.now());
  if (!ok.ok || ok.view !== "full") return;
  const r = P.letOut(S.open, me(), seen(), { by: G.who, reason: G.reason }); wrote(r);
  if (r.ok) toBoard();
}
function toBoard(): void { clear(); S.view = "board"; S.open = ""; }

/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "guard.gate_post", "Gate post", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The gate post is a tablet with a touch screen, or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the board, an open vehicle and a manager's approval; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "board" ? undefined : S.view } : null),
    state: S, keys: ["view", "open"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { G.msg = ""; G.who = ""; G.pin = ""; if (TRAIL?.canBack()) TRAIL.back(); else { toBoard(); draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-guard")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  if (S.view !== "board" && (GATE.limited || !UNITS.some((u) => u.id === S.open))) { S.view = "board"; S.open = ""; }
  // Back to an approval whose facts are gone shows the vehicle to check again: never an approval that was already used
  const stale = S.view === "approve" && (P.outside.has(S.open) || (P.passOf(S.open) !== null && !G.checked));
  return S.view === "board" ? board() : S.view === "approve" && !stale ? approveView() : unitView();
}
function act(a: string): void {
  if (S.view === "approve" && GATE.open && !GATE.limited && (G.checked || !P.passOf(S.open)) && !P.outside.has(S.open)) {
    if (a.startsWith("staff:pick:")) { if (G.reason.trim()) { G.who = a.slice(11); G.msg = ""; } else G.msg = t("gpo_need"); draw(); return; }
    if (a.startsWith("pin:") && G.who) { approvePin(a.slice(4)); draw(); return; }
  }
  if (GATE.act(a)) return;
  const [k = "", v = ""] = a.split(":"), who = me();
  if (k === "back") { back(); return; }
  if (GATE.limited) { draw(); return; }
  if (k === "view") toBoard();
  else if (k === "open") { clear(); S.open = v; S.view = "unit"; }
  else if (k === "same") { S.view = "unit"; G.same = v === "yes"; G.checked = false; G.ask = false; }
  else if (k === "check") { G.ask = G.same === null; G.checked = !G.ask; }
  else if (k === "out") { const r = P.letOut(S.open, who, seen()); wrote(r); if (r.ok) toBoard(); }
  else if (k === "hold") { const r = P.hold(S.open, who, seen()); wrote(r); if (r.ok) toBoard(); }
  else if (k === "ask") { S.view = "approve"; G.who = ""; G.pin = ""; G.msg = ""; }
  else if (k === "in") { const r = P.back(S.open, who); wrote(r); if (r.ok) toBoard(); }
  else if (k === "passed" && v !== "yes") G.sure = v === "ask";
  else if (k === "passed") { const r = P.unchecked(S.open, who); wrote(r); if (r.ok) toBoard(); }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "board", "vehicle", "may_leave", "differs", "too_early", "no_pass", "stolen", "drove_past", "held", "approve", "no_reason", "outside"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); toBoard(); draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(); toBoard(); const bad = ["differs", "held", "approve", "no_reason"].includes(k);
      const id = { vehicle: "v1", may_leave: "v1", too_early: "v2", no_pass: "v3", drove_past: "v3", stolen: "v5", outside: "v4" }[k as string] ?? (bad ? "v1" : "");
      if (k === "stolen") STOLEN = "v5";
      if (id) act(`open:${id}`);
      if (k === "may_leave") { G.same = true; G.seal = SEAL; G.checked = true; }
      if (k === "too_early") { G.same = true; G.checked = true; }
      if (bad) { G.same = false; G.seal = "AB 4472"; G.checked = true; }
      if (k === "drove_past") act("passed:ask");
      if (k === "held") act("hold");
      if (k === "approve" || k === "no_reason") act("ask");
      if (k === "no_reason") act("staff:pick:o1");
      draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (S.view === "approve" && G.who && /^\d$|^Backspace$/.test(e.key) && GATE.open) { e.preventDefault(); act(`pin:${e.key === "Backspace" ? "clear" : e.key}`); return; } if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const v = plain(el.value).slice(0, 200); if (el.dataset["field"] === "reason") G.reason = v; if (el.dataset["field"] === "seal") { G.seal = v; if (G.checked) { G.checked = false; draw(); const f = document.getElementById("gSeal") as HTMLInputElement | null; f?.focus(); f?.setSelectionRange(v.length, v.length); } } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.online) KEPT.clear(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick() || (S.view === "approve" && (STAFF.waitUntil.get(G.who) ?? 0) > Date.now())) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
