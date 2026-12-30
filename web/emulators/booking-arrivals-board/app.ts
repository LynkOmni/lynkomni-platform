/** LynkBooking arrivals board (build section 8; BOOKING UPDATE, master blueprint 64, emulator booking.arrivals_board). A wall screen on
 *  any TV with a browser: what starts today, the next first, with its time and whether to come in now, wait, or that it is full or
 *  cancelled. Never a guest's name or a ticket. With no internet it says from when its list is. The rules are ts/src/booklive.ts.
 *  Sample data only. */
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
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, randomBelow, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { BhRow } from "../../../ts/src/bookhouse.js";
import { bkAt, bkDate } from "../../../ts/src/booklive.js";

declare const DATA: Build;
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: true, lang: "en", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const PEOPLE = [{ id: "o1", role: "owner" }];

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
let H: BookHouse, LIST: BhRow[] = [], AS_OF = 0, EMPTY = false;
function seed(): void { H = startHouse(); read(); }
function read(): void { LIST = EMPTY ? [] : H.board(); AS_OF = now(); }
const DM = new DeviceMode(DEVICES, "queue-display");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "booking.arrivals_board", "Arrivals board", { short_side: 1080, keys: true, speaker: true }, "tv"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined, SHOWN = "", ROOM = 8;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tv"), screens: [$("#screen")], turn: S.turn, width: 724, sidewaysWidth: 460, shape: { width: 1920, height: 1080, device: "queue-display" } }, REFIT);
const says = (r: BhRow): string => t(r.shows === "open" ? "bh_open" : r.shows === "started" ? "bh_started" : r.shows === "full" ? "bh_full" : r.shows === "stopped" ? "bo_s_cancelled" : "bh_later");
const row = (r: BhRow): string => `<li class="brow ${r.shows}"><span class="bt">${esc(clock(r.from))}</span><strong>${esc(word(r.word))}</strong><span class="bs">${icon(r.shows === "open" ? "ui-check" : r.shows === "stopped" ? "ui-warning" : "ui-clock")}<span>${esc(says(r))}</span></span></li>`;
/** Drawn again only when it changes, so nothing flickers in the room. */
function face(n: number): string {
  return `<div class="bhead"><h2>${esc(t("bo_today"))}</h2><span class="bclock">${esc(clock(now()))}</span></div>${S.online ? "" : noticeHtml(t, { level: "info", text: t("bh_as_of", { time: clock(AS_OF) }) })}${LIST.length ? `<ul class="brows" data-order="fixed" data-why="time_size">${LIST.slice(0, n).map(row).join("")}</ul>` : `<p class="bnone">${esc(t("bh_nothing"))}</p>`}`;
}
function draw(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.dataset["alone"] = ""; turnNow();
  for (ROOM = 8; ; ROOM--) { SHOWN = face(ROOM); el.innerHTML = SHOWN; if (ROOM === 1 || el.scrollHeight <= el.clientHeight) break; }   // only the rows that fit: the next ones to start
  KW.after(el); wireNotices(el);
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["today", "nothing_more"], (k) => { EMPTY = k === "nothing_more"; seed(); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) DEV.act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) { panel(); draw(); return; } if (panelChange(el, S, DATA)) panel(); if (el.dataset["ctl"] === "country") seed(); draw(); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (S.online) read(); if (face(ROOM) !== SHOWN) draw(); }, 400);
  REFIT = fitRig($("#rig"), 724); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
