/** The waiting room screen (MED, build section 9C; catalog/health.v1.json "board"): which number goes to which room, on any TV with a
 *  browser. It only follows the clinic's own tablets; the buttons beside it play them. Numbers only: never a name, a reason or a colour of
 *  danger. Two soft notes and a voice in up to two languages, one of them the person's own; off until switched on, and the words on the
 *  screen always say the same. When it hears nothing from the clinic it says so instead of showing an old number. Everything runs on the
 *  real engine (ts/src/medboard.ts) with no internet. The product's name and mark wait for the lawyer (ledger item medix_name_clearance),
 *  so neither is shown here. Nobody signs in to it, so it has no staff PIN. */
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, reducedMotion, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { LiveMed } from "../../../ts/src/medcare.js";
import type { MedOp } from "../../../ts/src/medcare.js";
import { HEALTH_REG } from "../../../ts/src/health.generated.js";
import { medEvent } from "../../../ts/src/medreach.js";
import { LiveCheckIn } from "../../../ts/src/medcheckin.js";
import { LiveBoard, medBoardOld, medVoices } from "../../../ts/src/medboard.js";
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { loadPrefs } from "../../../ts/src/soundprefs.js";
import { watchNames } from "../../../ts/src/names.js";

declare const DATA: Build & { brand: { body: string } };
const S: PanelState & { ticks: number; sound: boolean; second: string; heard: number; lost: boolean; msg: string } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0, sound: false, second: "fr", heard: 0, lost: false, msg: "" };
const W = new Words(DATA.i18n, () => S.lang), t = W.t, C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();

// ---- the real engine, with sample people; the clinic hands in its rooms and minutes
const now = (): number => Math.floor(Date.now() / 60_000), num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n), ROOMS = ["1", "2", "3"] as const, STAFF: Record<string, string> = { "1": "ama", "2": "nia", "3": "ben" }, TONGUES = ["en", "sw", "fr", "en", "ar"];
const midnight = (at: number): number => { const d = new Date(at * 60_000); d.setHours(0, 0, 0, 0); return Math.floor(d.getTime() / 60_000); };
let M: LiveMed, CHECK: LiveCheckIn, BOARD: LiveBoard, came = 0, sent = 0, TRACK: Record<string, string> = {}, SAID = "";
function seed(people: number): void {
  M = new LiveMed("wall", [{ id: "kiosk", role: "kiosk" }, { id: "rosa", role: "reception" }, { id: "nia", role: "nurse" }, { id: "ama", role: "doctor" }, { id: "ben", role: "doctor" }], now); came = 0; sent = 0; TRACK = {}; SAID = "";
  CHECK = new LiveCheckIn(M, "kiosk", { section: "CLN", after: "A2K9P2", minutes: 12, rooms: () => BOARD.openRooms(), midnight }); BOARD = new LiveBoard(M, CHECK, { rooms: ROOMS, minutes: 12 });
  BOARD.setRoom("ama", "1", "open"); BOARD.setRoom("nia", "2", "open"); for (let i = 0; i < people; i++) arrive(); tell();
}
const arrive = (): void => { CHECK.withoutName({ lang: TONGUES[came++ % TONGUES.length]! }); };
/** What leaves the clinic: a kind, a time and a tracking number, never who with what (ts/src/medreach.ts medEvent). */
function tell(): void {
  const all = [...M.log.all()].sort((a, b) => Number(a.id.split(":")[1]) - Number(b.id.split(":")[1]));
  for (const o of all.slice(sent)) { const e = medEvent(o as MedOp, (p) => (TRACK[p] ??= `T${Object.keys(TRACK).length + 1}`)); LOG.emit(e.type, { ref: e.ref }); }
  sent = all.length; S.heard = Date.now() / 1000;
}

// ---- the voice: only the words change with the language; the number is read sign by sign in every one
const wordsIn = (lang: string, k: string, v: Record<string, string>): string => (W.isTest() ? t(k, v) : (DATA.i18n[lang]?.texts[k] ?? DATA.i18n["en"]?.texts[k] ?? k).replace(/\{(\w+)\}/g, (m, x: string) => v[x] ?? m));
const spelled = (number: string): string => [...number.replace("-", "")].join(" ");
const voices = (person: string): string[] => medVoices([S.lang, ...(S.second && S.second !== S.lang ? [S.second] : [])], DATA.i18n[person] ? person : "");
const saying = (x: { number: string; room: string; lang: string }): { lang: string; text: string }[] => voices(x.lang).map((lang) => ({ lang, text: wordsIn(lang, "bo_say", { number: spelled(x.number), room: x.room }) }));
/** Two soft notes, then the call read aloud, through the screen's own speaker. */
function chime(all: { lang: string; text: string }[]): void {
  if (!S.sound) return;
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return;
    const ac = new AC(), start = ac.currentTime, vol = loadPrefs().volume, loud = 3 * (EMULATOR_REGISTER.sounds.volume_gain[vol] ?? 0.06);
    for (const [i, f] of [660, 880].entries()) { const o = ac.createOscillator(), g = ac.createGain(), at = start + i * 0.22; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(loud, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2); o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.21); }
    if ("speechSynthesis" in window) for (const x of all) { const u = new SpeechSynthesisUtterance(x.text); u.lang = x.lang; u.rate = 0.85; u.volume = vol === "low" ? 0.4 : vol === "medium" ? 0.7 : 1; window.speechSynthesis.speak(u); }
  } catch { /* no sound on this device: the screen still shows and says the call in words */ }
}

const DM = new DeviceMode(DEVICES, "queue-display");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tv"), screens: [$("#screen")], turn: S.turn, width: 724, sidewaysWidth: 460, shape: { width: 1920, height: 1080, device: "queue-display" } }, REFIT);

// ---- the screen
const clock = (): string => new Intl.DateTimeFormat(C.locale(), { timeZone: C.pack().tz, hour: "2-digit", minute: "2-digit" }).format(Date.now());
const roomWord = (r: string): string => t("bo_room", { n: num(Number(r)) });
const old = (): boolean => medBoardOld(S.lost ? S.heard - HEALTH_REG.board.old_after_seconds - 1 : S.heard, Date.now() / 1000);
function wall(): string {
  const top = `<header class="bo-top"><h2>${esc(t("bo_place"))}</h2><span class="bo-end"><button type="button" class="ghost" data-act="bo:sound" aria-pressed="${S.sound}">${esc(t("bo_sound"))}: ${esc(t(S.sound ? "bo_on" : "bo_off"))}</button><span class="bo-clock">${esc(clock())}</span></span></header>`;
  if (old()) return `${top}<div class="bo-old" role="status"><p class="bo-big">${esc(t("bo_old"))}</p><p>${esc(t("bo_old_how"))}</p></div>`;
  const b = BOARD.board(), [first, ...rest] = b.calls, soon = b.rooms.filter((r) => r.state === "soon"), open = b.rooms.some((r) => r.state === "open");
  const call = (x: (typeof b.calls)[number], big: boolean): string => `<li class="${big ? "bo-first" : "bo-row"}${x.calls > 1 ? " again" : ""}"><span class="bo-num" dir="ltr">${esc(x.number)}</span><span class="bo-arrow">${icon("ui-chevron-right")}</span><span class="bo-room">${esc(roomWord(x.room))}</span>${x.calls > 1 ? `<span class="bo-tag">${esc(t("bo_again"))}</span>` : ""}</li>`;
  return `${top}<div class="bo-main" data-wait-area data-shape="text"><section class="bo-calls"><h3>${esc(t("bo_now"))}</h3><ul aria-live="polite" data-order="fixed" data-why="time_size">${first ? call(first, true) + rest.map((x) => call(x, false)).join("") : `<li class="bo-none">${esc(t("bo_nobody"))}</li>`}</ul></section>
    <section class="bo-side"><p class="bo-wait"><span>${esc(t("bo_waiting"))}</span> <strong>${esc(num(b.waiting))}</strong></p><p>${esc(!open ? t("bo_no_room") : b.wait ? t("bo_about", { n: num(b.wait) }) : "")}</p>${soon.map((r) => `<p class="bo-soon">${esc(`${roomWord(r.room)}: ${t("bo_soon")}`)}</p>`).join("")}</section></div>
    <div class="bo-notes"><p class="bo-note">${esc(t("bo_danger"))}</p><p class="bo-note">${esc(t("bo_missed"))}</p><p class="bo-note bo-strong">${esc(t("bo_worse"))}</p></div><footer class="bo-foot"><p class="bo-voice" role="status">${first ? saying(first).map((x) => `<span lang="${esc(x.lang)}" dir="${esc(DATA.i18n[x.lang]?.dir ?? "ltr")}">${esc(x.text)}</span>`).join(" ") : esc(t("bo_sample"))}</p></footer>`;
}
/** The staff tablets, played beside the screen: here the staff see what the wall never shows. */
function tablets(): string {
  const b = (a: string, word: string): string => `<button type="button" data-act="bo:${a}">${esc(word)}</button>`, first = BOARD.waiting()[0], look = BOARD.lookFor();
  return `<h3>${esc(t("bo_tablets"))}</h3>${S.msg ? `<p class="bo-msg" role="status">${esc(S.msg)}</p>` : ""}${BOARD.rooms().filter((r) => r.state !== "closed" || r.room === "3").map((r) => {
    const x = r.now, go = r.state === "open" && !x && first && BOARD.danger(first.p) ? first : null;
    return `<p class="tname">${esc(roomWord(r.room))}${x ? ` · <span dir="ltr">${esc(x.number)}</span>` : ""}</p><div class="tbtns">${r.state !== "open" ? b(`open:${r.room}`, t("bo_open")) : go ? `<p><strong>${esc(t("bo_go_to", { name: go.number }))}</strong></p>${b(`fetch:${r.room}:${go.number}`, t("bo_bring"))}` : !x ? `${first ? b(`next:${r.room}`, t("bo_next")) : ""}${b(`soon:${r.room}`, t("bo_soon"))}` : x.state === "in" ? b(`finish:${r.room}`, t("bo_finish")) : `${b(`came:${r.room}`, t("bo_came"))}${x.state === "fetched" ? "" : x.calls < HEALTH_REG.board.call_times ? b(`again:${r.room}`, t("bo_call_again")) : b(`missed:${r.room}`, t("bo_not_there"))}`}</div>`;
  }).join("")}${look.length ? `<p class="tname">${esc(t("bo_look_for"))}</p><div class="tbtns">${look.map((x) => `<span dir="ltr">${esc(x.number)}</span>${b(`back:${x.number}`, t("bo_put_back"))}`).join("")}</div>` : ""}<div class="tbtns bo-more">${b("arrive", t("bo_arrives"))}${b("red", t("bo_red"))}</div>`;
}
function draw(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = wall();
  const top = old() ? undefined : BOARD.board().calls[0], key = top ? `${top.number}:${top.calls}:${top.room}` : "";
  if (top && key !== SAID) { chime(saying(top)); if (!reducedMotion()) el.querySelector(".bo-first")?.classList.add("fresh"); } SAID = key;
  const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = tablets(); turnNow(); pageWaiting(WAIT, S, el, t, draw);
}
function act(a: string): void {
  const [k, r = "", n = ""] = a.slice(3).split(":"), by = STAFF[r] ?? "rosa";
  if (k === "sound") { S.sound = !S.sound; draw(); return; }
  if (k === "next") BOARD.next(by, r); else if (k === "again") BOARD.again(by, r); else if (k === "came") BOARD.came(by, r); else if (k === "missed") BOARD.missed(by, r); else if (k === "fetch") BOARD.bring(by, r, n);
  else if (k === "open") BOARD.setRoom(by, r, "open"); else if (k === "soon") BOARD.setRoom(by, r, "soon"); else if (k === "back") BOARD.back("rosa", r);
  else if (k === "finish") { const x = BOARD.rooms().find((y) => y.room === r)?.now; if (x) M.seen("ama", x.p); } else if (k === "arrive") arrive(); else if (k === "red") danger();
  tell(); draw();
}
function danger(): void { arrive(); const x = CHECK.arrivals().at(-1); if (x) M.signs("nia", x.p, { pulse: 140 }, "red"); }
function panel(): void {
  const langs = Object.keys(DATA.i18n);
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + `<div class="ctl-extra"><label class="center"><span>${esc(t("bo_second"))}</span> <select data-kctl="second"><option value="">–</option>${langs.map((l) => `<option value="${esc(l)}"${S.second === l ? " selected" : ""}>${esc(DATA.i18n[l]?.native ?? l)}</option>`).join("")}</select></label></div>` + DEV.control() + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["waiting", "called", "two_called", "called_again", "back_soon", "in_danger", "not_there", "empty", "not_up_to_date"], (k) => {
    S.lost = k === "not_up_to_date"; seed(k === "empty" ? 0 : 6); const go = (r: string): void => { BOARD.next(STAFF[r]!, r); };
    if (k === "called" || k === "two_called" || k === "called_again" || k === "not_there") go("1"); if (k === "two_called") { go("2"); BOARD.setRoom("ben", "3", "open"); go("3"); } if (k === "called_again" || k === "not_there") BOARD.again("ama", "1");
    if (k === "back_soon") { go("1"); BOARD.setRoom("nia", "2", "soon"); } if (k === "in_danger") danger(); if (k === "not_there") { BOARD.again("ama", "1"); BOARD.missed("ama", "1"); go("1"); } tell(); draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(6); BOARD.next("ama", "1"); BOARD.came("ama", "1"); BOARD.next("nia", "2"); tell(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b?.dataset["act"]?.startsWith("bo:") && !b.hasAttribute("disabled")) act(b.dataset["act"]); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement & HTMLSelectElement; if (el.dataset["kctl"] === "second") { S.second = el.value; draw(); return; } if (DEV.change(el)) return; if (panelChange(el, S, DATA)) panel(); draw(); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  let shown = clock(); window.setInterval(() => { S.ticks += 1; if (!S.lost) S.heard = Date.now() / 1000; LOG.tick(S.online, false, S.ticks, () => undefined); if (clock() !== shown) { shown = clock(); draw(); } }, 400);
  REFIT = fitRig($("#rig"), 724); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
