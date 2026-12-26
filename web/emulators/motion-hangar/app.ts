/** LynkMotion Air hangar (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.hangar): the engineers' tablet.
 *  Faults with the aircraft that must stay on the ground first, the repair in the engineer's words, the check by a second person who
 *  lets the aircraft fly again or sends the repair back, inspections by hours, engine hours, landings and days with their signature,
 *  and the hours of every aircraft. The real engine is ts/src/airlive.ts LiveAir and it works with no connection. Nobody checks their
 *  own repair; an inspection counted in hours is not signed while a flight has no log, because the hours would be wrong; a signature is
 *  kept with who, when and at which count, and never changes. It is advisory: the maintenance manual and the law decide. The contract
 *  has no event for these acts yet, so none is written here. Sample data only. */
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { LiveAir } from "../../../ts/src/airlive.js";
import type { AvDefect, AvInspection, AvMeasure } from "../../../ts/src/airlive.js";

declare const DATA: Build & { brand: { body: string } };
type View = "faults" | "work" | "crafts";
const VIEWS: readonly View[] = ["faults", "work", "crafts"];
const S: PanelState & { view: View; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "faults", ticks: 0 };
/** What is typed: `on` is the inspection being signed; the boxes of each fault keep their own words in TYPED, so typing in one never loses another. */
const TYPED: Record<string, string> = {};
const F = { craft: "", text: "", serious: false, note: "", name: "", every: "", unit: "airframe_seconds" as AvMeasure, on: "", msg: "", at: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so a signature is really theirs. 8642 is the sample
 *  duress PIN: the tablet looks the same but shows no aircraft, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "eng", name: "David", role: "staff", pin: "1357", duress: "8642" },
  { person: "en2", name: "Sofia", role: "staff", pin: "3690" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-hangar", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with two sample aircraft
const M = 60, H = 3_600, D = 86_400;
const PEOPLE = [{ id: "eng", role: "engineer" }, { id: "en2", role: "engineer" }, { id: "m1", role: "manager" }, { id: "o1", role: "owner" }, { id: "pil", role: "pilot" }];
const NAME: Record<string, string> = { ...Object.fromEntries(STAFF.staff.map((p) => [p.person, p.name])), pil: "Paul" };
let AGO = 0; const now = (): number => Math.floor(Date.now() / 1000), then = (): number => now() - AGO;
const me = (): string => GATE.me()?.person ?? "";
const boss = (): boolean => me() === "m1" || me() === "o1";
const engineer = (): boolean => me() === "eng" || me() === "en2";
let E = new LiveAir(PEOPLE, then), READY = false;
function wipe(): void { for (const k of Object.keys(TYPED)) delete TYPED[k]; Object.assign(F, { text: "", serious: false, note: "", name: "", every: "", on: "", msg: "", at: "" }); }
function seed(k = ""): void {
  AGO = 0; wipe(); E = new LiveAir(PEOPLE, then); const n0 = now(), a = t("hgr_field", { n: 1 }), b = t("hgr_field", { n: 2 });
  AGO = 40 * D; const one = E.addCraft({ name: "1", kind: "aircraft", airframe_s: 1_204 * H, landings: 1_890, engines: [402 * H], by: "o1" }).id!, two = E.addCraft({ name: "2", kind: "aircraft", airframe_s: 3_310 * H, landings: 5_120, engines: [1_188 * H, 1_190 * H], by: "o1" }).id!;
  F.craft = one; const add = (craft: string, name: string, measure: AvMeasure, every: number): void => { E.addInspection({ craft, name: t(name), measure, every, by: "m1" }); };
  add(one, "hgr_i_hours", "airframe_seconds", 100 * H); add(one, "hgr_i_oil", "engine_seconds", 13 * H); add(one, "hgr_i_gear", "landings", 40);
  add(two, "hgr_i_hours", "airframe_seconds", 100 * H); add(two, "hgr_i_year", "days", 60);
  // ten earlier flights of aircraft 1; in the state "logs" the last one has no log yet
  for (let i = 10; i > 0; i--) { AGO = i * D + 5 * H; const off = n0 - AGO, air = 70 * M, id = E.plan({ craft: one, ref: `A-${11 - i}`, pilot: "pil", from: a, to: b, leave: off, deadline: off + 2 * H, endurance_s: 5 * H, souls: 3, by: "m1" }).id!;
    E.start(id, off, "m1", "x"); AGO -= air + 5 * M; E.land(id, off + air, "pil"); if (!(k === "logs" && i === 1)) E.writeLog(id, { off_stand: off - 6 * M, take_off: off, landing: off + air, on_stand: off + air + 5 * M, landings: 1, night_s: 0 }, "pil"); }
  AGO = 3 * D; const seat = E.defect(two, t("hgr_seat"), false, "pil").id!; E.fix(seat, t("hgr_seat_done"), "en2"); E.release(seat, "eng");
  AGO = D; const tyre = E.defect(two, t("hgr_what_hint"), true, "pil").id!;
  if (["fixed", "own", "back_error", "sent_back"].includes(k)) E.fix(tyre, t("hgr_did_hint"), k === "own" ? "eng" : "en2");
  AGO = 0; if (k === "sent_back") E.sendBack(tyre, t("hgr_still_hint"), "eng");
  if (k === "signed") { const i = E.inspections.find((x) => x.measure === "engine_seconds")!; E.inspected(i.id, "en2", t("hgr_note_hint")); }
  READY = true;
}
const num = (n: number): string => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: 1 }).format(n);
/** Hours and minutes as pilots and engineers write them, 1:25. */
const hm = (s: number): string => `${num(Math.floor(s / H))}:${new Intl.NumberFormat(C.locale(), { minimumIntegerDigits: 2 }).format(Math.floor((s % H) / M))}`;
const day = (s: number): string => C.date(s * 1000);
const PATH = "/motion/air/hangar";
const craftName = (id: string): string => t("hgr_craft", { n: E.craft(id)!.name });

// ---- the shell parts on this device (41 B)
const tab = (v: View): string => t(v === "faults" ? "hgr_faults" : v === "work" ? "hgr_work" : "hgr_crafts");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("sample_shop"), path: PATH }),
  entries: (): Entry[] => (GATE.limited ? [] : VIEWS.map((v): Entry => ({ id: v, kind: "action", title: tab(v), act: `view:${v}` }))),
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const field = (id: string, label: string, val: string, hint: string, extra = ""): string => `<label class="field" for="${id}"><span>${esc(label)}</span><input id="${id}" data-field="${id}" value="${esc(val)}" placeholder="${esc(hint)}" autocomplete="off"${extra}></label>`;
const err = (at: string, how: string): string => (F.msg && F.at === at ? noticeHtml(t, { level: "error", text: F.msg, field: at, how }) : "");
const warn0 = (at: string, msg: string): void => { F.at = at; F.msg = msg; };
const card = (id: string, title: string, body: string): string => `<section class="card" aria-labelledby="${id}"><h3 id="${id}">${esc(title)}</h3>${body}</section>`;
const craftBox = (): string => `<label class="field" for="f_craft"><span>${esc(t("hgr_crafts"))}</span><select id="f_craft" data-choose="craft" data-order="fixed" data-why="numbered">${E.crafts.map((c) => `<option value="${c.id}"${F.craft === c.id ? " selected" : ""}>${esc(craftName(c.id))}</option>`).join("")}</select></label>`;
const unitWord = (m: AvMeasure): string => t(m === "airframe_seconds" ? "hgr_u_h" : m === "engine_seconds" ? "hgr_u_e" : m === "landings" ? "hgr_landings" : "hgr_u_d");
const amountOf = (m: AvMeasure, n: number): string => (m === "airframe_seconds" || m === "engine_seconds" ? hm(n) : num(n));

/** One fault with what may be done next, by the person signed in. */
function faultCard(d: AvDefect): string {
  const mine = d.fixed_by === me(), mayCheck = engineer() || boss();
  const next = !d.fixed_by ? (engineer() ? `${err(`work_${d.id}`, t("hgr_did_hint"))}${field(`work_${d.id}`, t("hgr_did"), TYPED[`work_${d.id}`] ?? "", t("hgr_did_hint"))}<div class="acts"><button class="primary" data-act="fix:${d.id}" data-saves>${esc(t("hgr_fix"))}</button></div>` : `<p class="sub">${esc(t("hgr_only"))}</p>`)
    : mine ? `<p class="sub">${esc(t("hgr_other"))}</p>` : mayCheck ? `<div class="acts"><button class="primary" data-act="release:${d.id}">${esc(t("hgr_release"))}</button></div>${err(`why_${d.id}`, t("hgr_still_hint"))}${field(`why_${d.id}`, t("hgr_still"), TYPED[`why_${d.id}`] ?? "", t("hgr_still_hint"))}<div class="acts"><button class="secondary" data-act="back0:${d.id}" data-saves>${esc(t("hgr_back"))}</button></div>` : "";
  return `<section class="card" aria-labelledby="d_${d.id}"><h3 id="d_${d.id}">${esc(craftName(d.craft))} · ${esc(d.text)}</h3><p class="sub">${esc(NAME[d.by] ?? "")} · ${esc(day(d.t))}</p>${d.grounding ? alertNoteHtml(t, { word: "please_check", text: t("hgr_grounded") }) : ""}<p><strong>${esc(t(d.fixed_by ? "hgr_fixed" : "hgr_open"))}</strong></p>
    ${d.backs.map((b) => `<p>${esc(t("hgr_back_by", { name: NAME[b.by] ?? "", why: b.why }))}</p>`).join("")}${d.fixed_by ? `<p>${esc(t("hgr_by", { name: NAME[d.fixed_by] ?? "", work: d.work }))}</p>` : ""}${next}</section>`;
}
function faultsView(): string {
  const open = E.defects.filter((d) => !d.released_by).sort((a, b) => Number(b.grounding) - Number(a.grounding) || a.t - b.t), done = E.defects.filter((d) => d.released_by).slice().reverse();
  return `<h2>${esc(t("hgr_faults"))}</h2><div class="flow">${open.map(faultCard).join("")}
    ${card("rT", t("hgr_report"), `${craftBox()}${err("text", t("fd_type_again"))}${field("text", t("hgr_what"), F.text, t("hgr_what_hint"))}<label class="tick"><input type="checkbox" data-serious${F.serious ? " checked" : ""}> <span>${esc(t("hgr_serious"))}</span></label><div class="acts"><button class="${open.length ? "secondary" : "primary"}" data-act="report" data-saves>${esc(t("save"))}</button></div>`)}
    ${done.length ? card("oT", t("hgr_done"), done.map((d) => `<div class="row"><div><strong>${esc(craftName(d.craft))} · ${esc(d.text)}</strong><span>${esc(t("hgr_by", { name: NAME[d.fixed_by!] ?? "", work: d.work }))}</span><span class="sub">${esc(t("hgr_checked", { name: NAME[d.released_by!] ?? "" }))}</span></div></div>`).join("")) : ""}</div>`;
}
const RANKS = { due: 0, soon: 1, ok: 2 };
function workView(): string {
  const list = E.crafts.flatMap((c) => E.due(c.id).map((d) => ({ d, i: E.inspections.find((x) => x.id === d.id) as AvInspection }))).sort((a, b) => RANKS[a.d.state] - RANKS[b.d.state]);
  const row = ({ d, i }: (typeof list)[number]): string => {
    const missing = i.measure === "days" ? 0 : E.hours(i.craft).unlogged, amount = d.left < 0 ? t("hgr_past", { n: amountOf(i.measure, -d.left) }) : t("hgr_left", { n: amountOf(i.measure, d.left) }), state = t(d.state === "due" ? "hgr_now" : d.state === "soon" ? "hgr_soon" : "hgr_later");
    const sign = F.on === d.id ? (missing ? alertNoteHtml(t, { word: "please_check", text: t("hgr_logs", { n: num(missing) }) }) : `<p>${esc(t("hgr_sure"))}</p>${field("note", t("hgr_note"), F.note, t("hgr_note_hint"))}<div class="acts"><button class="primary" data-act="signed:${d.id}" data-saves>${esc(t("ppl_sv_yes"))}</button><button class="secondary" data-act="open:">${esc(t("ppl_sv_no"))}</button></div>`)
      : engineer() ? `<div class="acts"><button class="secondary" data-act="open:${d.id}" aria-label="${esc(`${t("hgr_sign")}: ${craftName(i.craft)}, ${d.name}`)}">${esc(t("hgr_sign"))}</button></div>` : "";
    return `<section class="card" aria-label="${esc(`${craftName(i.craft)}, ${d.name}`)}"><div class="head"><strong>${esc(craftName(i.craft))} · ${esc(d.name)}</strong><span class="tag">${esc(state)}</span></div>${d.state === "due" ? alertNoteHtml(t, { word: "check_due", text: `${unitWord(i.measure)} · ${amount}` }) : `<p>${esc(unitWord(i.measure))} · ${esc(amount)}</p>`}${sign}</section>`;
  };
  const done = E.signed.slice().reverse(), units: readonly AvMeasure[] = ["airframe_seconds", "engine_seconds", "landings", "days"];
  const add = engineer() || boss() ? card("nT", t("hgr_new"), `${craftBox()}${err("name", t("fd_type_again"))}${field("name", t("hgr_name"), F.name, t("hgr_i_hours"))}<div class="pair"><label class="field" for="f_unit"><span>${esc(t("hgr_unit"))}</span><select id="f_unit" data-choose="unit" data-order="fixed" data-why="most_used">${units.map((u) => `<option value="${u}"${F.unit === u ? " selected" : ""}>${esc(unitWord(u))}</option>`).join("")}</select></label>${field("every", t("hgr_every"), F.every, "100", ' inputmode="numeric"')}</div>${err("every", t("hgr_whole"))}<div class="acts"><button class="secondary" data-act="add" data-saves>${esc(t("save"))}</button></div>`) : "";
  return `<h2>${esc(t("hgr_work"))}</h2>${engineer() ? "" : `<p class="sub">${esc(t("hgr_only"))}</p>`}<div class="flow">${list.map(row).join("")}${done.length ? card("sT", t("hgr_signed"), done.map((x) => `<div class="row"><div><strong>${esc(craftName(x.craft))} · ${esc(x.name)}</strong>${x.note ? `<span>${esc(x.note)}</span>` : ""}<span class="sub">${esc(NAME[x.by] ?? "")} · ${esc(day(x.t))}</span></div></div>`).join("")) : ""}${add}</div>`;
}
function craftsView(): string {
  return `<h2>${esc(t("hgr_crafts"))}</h2><div class="flow">${E.crafts.map((c) => {
    const h = E.hours(c.id), open = E.defects.filter((d) => d.craft === c.id && !d.released_by), next = E.due(c.id)[0], i = next && E.inspections.find((x) => x.id === next.id);
    return card(`c_${c.id}`, craftName(c.id), `${open.some((d) => d.grounding) ? alertNoteHtml(t, { word: "please_check", text: t("hgr_grounded") }) : ""}${h.unlogged ? alertNoteHtml(t, { word: "please_check", text: t("hgr_logs", { n: num(h.unlogged) }) }) : ""}<p>${esc(t("hgr_air", { n: hm(h.airframe_s) }))}</p>${h.engines.map((e, k) => `<p>${esc(t("hgr_engine", { n: num(k + 1), time: hm(e) }))}</p>`).join("")}<p>${esc(t("hgr_landings"))}: ${esc(num(h.landings))}</p><p>${esc(t("hgr_unfixed", { n: num(open.length) }))}</p>${next && i ? `<p><strong>${esc(next.name)}</strong>: ${esc(t(next.state === "due" ? "hgr_now" : next.state === "soon" ? "hgr_soon" : "hgr_later"))} · ${esc(unitWord(i.measure))} · ${esc(next.left < 0 ? t("hgr_past", { n: amountOf(i.measure, -next.left) }) : t("hgr_left", { n: amountOf(i.measure, next.left) }))}</p>` : ""}`); }).join("")}</div>`;
}
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.hangar", "Hangar", { short_side: 768, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
/** Back and Forward (NAVIGATION UPDATE 102): the faults, the inspections and the aircraft; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "faults" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function back(): void { F.msg = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "faults"; draw(); } }
function draw(): void {
  if (!READY) return;
  const el = $("#screen"); DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    const tabs = GATE.limited ? "" : `<div class="acts" role="group" data-order="fixed" data-why="most_used">${VIEWS.map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${S.view === v}">${esc(tab(v))}</button>`).join("")}</div>`;
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${GATE.limited ? `<p class="sub">${esc(t("hgr_none"))}</p>` : `${tabs}${S.online ? "" : noticeHtml(t, { level: "info", text: t("hgr_kept") })}${S.view === "work" ? workView() : S.view === "crafts" ? craftsView() : faultsView()}`}<p class="sub">${esc(t("hgr_rule"))}</p></div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  KW.after(el); wireNotices(el);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
function addOne(): void {
  const n = /^\d{1,6}$/.test(F.every.trim()) ? Number(F.every.trim()) : 0;
  if (!F.name.trim()) { warn0("name", t("hgr_name")); return; }
  if (!n) { warn0("every", t("hgr_every")); return; }
  const by_hours = F.unit === "airframe_seconds" || F.unit === "engine_seconds";
  if (E.addInspection({ craft: F.craft, name: F.name, measure: F.unit, every: by_hours ? n * H : n, by: me() }).ok) wipe();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = ""] = a.split(":");
  if (k === "back") { back(); return; }
  if (!GATE.open || GATE.limited) { draw(); return; }
  F.msg = "";
  if (k === "view") { wipe(); S.view = v as View; }
  else if (k === "report") { const r = E.defect(F.craft, F.text, F.serious, me()); if (r.ok) wipe(); else if (r.why === "text_missing") warn0("text", t("hgr_what")); }
  else if (k === "fix") { const r = E.fix(v, TYPED[`work_${v}`] ?? "", me()); if (r.ok) wipe(); else if (r.why === "work_missing") warn0(`work_${v}`, t("hgr_did")); }
  else if (k === "release") { if (E.release(v, me()).ok) wipe(); }
  else if (k === "back0") { const r = E.sendBack(v, TYPED[`why_${v}`] ?? "", me()); if (r.ok) wipe(); else if (r.why === "reason_missing") warn0(`why_${v}`, t("hgr_still")); }
  else if (k === "open") { F.on = v; F.note = ""; }
  else if (k === "signed") { if (E.inspected(v, me(), F.note).ok) wipe(); }
  else if (k === "add") addOne();
  draw();
}
const STATES = ["lock_screen", "duress", "faults", "fix_error", "fixed", "own", "back_error", "sent_back", "work", "sign", "logs", "signed", "add_error", "crafts"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STATES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); seed(); S.view = "faults"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(k); S.view = ["work", "sign", "logs", "signed", "add_error"].includes(k) ? "work" : k === "crafts" ? "crafts" : "faults";
      const open = E.defects.find((d) => !d.released_by)!.id;
      if (k === "fix_error") act(`fix:${open}`); if (k === "back_error") act(`back0:${open}`); if (k === "add_error") { F.name = t("hgr_i_gear"); act("add"); }
      if (k === "sign" || k === "logs") act(`open:${E.inspections.find((i) => i.measure === "engine_seconds")!.id}`);
      draw(); }); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; if (el.dataset["serious"] !== undefined) { F.serious = el.checked; return; } const v = plain(el.value).slice(0, 200), k = el.dataset["field"] ?? ""; if (k.startsWith("work_") || k.startsWith("why_")) TYPED[k] = v; else if (k === "text" || k === "note" || k === "name" || k === "every") F[k] = v; });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement, k = el.dataset["choose"]; if (k === "craft") F.craft = el.value; else if (k === "unit") F.unit = el.value as AvMeasure; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
