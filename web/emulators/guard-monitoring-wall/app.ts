/** The LynkSentry monitoring wall (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator guard.monitoring_wall),
 *  on any TV with a browser. It shows a whole room which alarms are open and whether someone has each one, and nobody acts from it.
 *  Visitors may see it: it never shows a person's name, a place or a note, and a call for help shows only that the control room is
 *  needed. When no news has come for a minute it says so, because a wall that stands still must never look calm. An urgent alarm
 *  nobody has sounds when it comes and again every two minutes; only the volume changes. The real rules are ts/src/sentrywall.ts on
 *  the real incidents of ts/src/sentrylive.ts. Sample data only. */
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { feelFor } from "../../../ts/src/notify.js";
import { watchNames } from "../../../ts/src/names.js";
import { noticeHtml } from "../../../ts/src/errorbox.js";
import { GUARDING } from "../../../ts/src/guarding.generated.js";
import type { GdAlarmName } from "../../../ts/src/guardlive.js";
import { LiveSentry } from "../../../ts/src/sentrylive.js";
import { WlBell, wlStale, wlView } from "../../../ts/src/sentrywall.js";
import type { WlRow } from "../../../ts/src/sentrywall.js";

declare const DATA: Build;
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: true, lang: "en", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

// ---- the real incidents, with sample alarms; the wall only reads them
const PEOPLE = [{ id: "o1", role: "owner" }, { id: "m1", role: "manager" }, { id: "g1", role: "operator" }];
const now = (): number => Math.floor(Date.now() / 1000);
let AGO = 0; const then = (): number => now() - AGO;                    // the sample alarms came a few minutes ago
let I = new LiveSentry(PEOPLE, then), BELL = new WlBell(), LAST = now(), n = 0;
const up = (about: string, alarm: GdAlarmName): string => I.raise({ id: `a${++n}`, about, alarm, level: GUARDING.alarms[alarm].level, t: then() }).id ?? "";
function show(k: string): void {
  AGO = 600; I = new LiveSentry(PEOPLE, then); BELL = new WlBell(); LAST = now();
  if (k === "quiet") return;
  const a = up("v1", "moved_without_owner"); AGO = 420;
  if (k === "one") return;
  if (k === "taken") { I.hasIt(a, "g1"); return; }
  const b = up("v2", "door_opened"); I.hasIt(b, "g1");
  if (k === "help") { up("g1", "sos"); return; }
  up("t3", "seal_broken"); up("v4", "tamper"); up("t5", "zone_breach"); up("v6", "crash");
  if (k === "not_up_to_date") LAST = now() - GUARDING.wall.stale_s - 60;
}
const thing = (id: string): string => (id.startsWith("t") ? t("gwl_truck", { n: id.slice(1) }) : t("gwl_van", { n: id.slice(1) }));
const kind = (k: WlRow["kind"]): string => t(k === "theft" ? "gwl_k_theft" : k === "tamper" ? "gwl_k_tamper" : k === "crash" ? "gwl_k_crash" : k === "custody" ? "gwl_k_custody" : k === "urgent" ? "gwl_k_urgent" : "gwl_k_other");
const clock = (s: number): string => C.clock(s * 1000);

const DM = new DeviceMode(DEVICES, "queue-display");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "guard.monitoring_wall", "Monitoring wall", { short_side: 1080, keys: true, speaker: true }, "tv"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
/** The alarm tone of the shared critical alert (ts/src/notify.ts). A browser with no sound still shows everything in words. */
function ring(): void {
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return;
    const ac = new AC(), out = ac.createGain(); out.gain.value = EMULATOR_REGISTER.sounds.volume_gain[KIT.now().volume] ?? 0.06; out.connect(ac.destination);
    let at = ac.currentTime;
    for (const [f, ms] of feelFor("critical", { quiet: false, silent: false, lowData: false }).tones) { if (f) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(out); o.start(at); o.stop(at + ms / 1000); } at += ms / 1000; }
    window.setTimeout(() => { void ac.close(); }, (at - ac.currentTime) * 1000 + 200);
  } catch { /* no sound on this device */ }
}
let REFIT: (() => void) | undefined, SHOWN = "", ROOM: number = GUARDING.wall.rows_max;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tv"), screens: [$("#screen")], turn: S.turn, width: 724, sidewaysWidth: 460, shape: { width: 1920, height: 1080, device: "queue-display" } }, REFIT);
const row = (r: WlRow): string => `<li class="wrow ${r.has ? "" : r.level}">${icon(r.has ? "ui-check" : "ui-warning")}<div><strong>${esc(kind(r.kind))}</strong>${r.about ? `<span>${esc(thing(r.about))}</span>` : ""}</div><div class="wt"><span>${esc(t(r.has ? "gwl_taken" : "gwl_nobody"))}</span><span>${esc(t("gwl_since", { time: clock(r.since) }))}</span></div></li>`;
/** What the wall says now; drawn again only when it changes, so nothing flickers in the room. */
function face(room: number): string {
  const v = wlView(I.incidents, room), old = wlStale(LAST, now());
  const head = `<div class="whead"><h2>${esc(t("gwl_alarms"))}</h2><span class="wclock">${esc(clock(now()))}</span></div>${old ? noticeHtml(t, { level: "warning", text: t("gwl_old", { time: clock(LAST) }), how: t("fd_go_online"), cls: "wold" }) : ""}`;
  const body = v.rows.length ? `<ul class="wcounts" data-order="fixed" data-why="time_size"><li>${esc(t("gwl_n_waiting", { n: v.waiting }))}</li><li>${esc(t("gwl_n_taken", { n: v.taken }))}</li>${v.more ? `<li>${esc(t("gwl_more", { n: v.more }))}</li>` : ""}</ul><ul class="wrows" data-order="fixed" data-why="time_size">${v.rows.map(row).join("")}</ul>`
    : old ? "" : `<div class="wquiet">${icon("ui-check")}<p>${esc(t("gwl_quiet"))}</p></div>`;                   // out of date and nothing to show is never "no open alarms"
  return `${head}${body}<p class="sub">${esc(t("gwl_rule"))}</p>`;
}
function draw(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  turnNow();
  for (ROOM = GUARDING.wall.rows_max; ; ROOM--) { SHOWN = face(ROOM); el.innerHTML = SHOWN; if (ROOM === 1 || el.scrollHeight <= el.clientHeight) break; }   // only the rows that fit; the rest are counted
  KW.after(el);
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["quiet", "one", "taken", "many", "help", "not_up_to_date"], (k) => { HELD = k === "not_up_to_date"; show(k); if (BELL.due(I.incidents, now())) ring(); draw(); });
}
let HELD = false;                                                       // the sample keeps the news away, as a cut cable would
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; show("many"); BELL.due(I.incidents, now()); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) DEV.act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) { panel(); draw(); return; } if (panelChange(el, S, DATA)) panel(); draw(); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined);
    if (S.online && !HELD) LAST = now();
    if (BELL.due(I.incidents, now())) ring();
    if (face(ROOM) !== SHOWN) draw(); }, 400);
  REFIT = fitRig($("#rig"), 724); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
