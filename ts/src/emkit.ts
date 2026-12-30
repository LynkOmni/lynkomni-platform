/** The device side of the Emulator Panel (EMULATOR UPDATE, master blueprint 70.4 to 70.10; build section 3A): what every emulator
 *  shows about its connection, on every device that runs one. The connect request with Accept or Deny; "Add to home screen" after
 *  Accept; the plain disconnected message with the Connect request button; Mark as lost and re-approval; practice mode clearly
 *  marked; key tones and press vibration with the device's settings; the hardware helper; the delivery menu; and the service's
 *  artwork in spare space. The rules are ts/src/emulators.ts (the port of core/emulators.py); the tones are the design tokens.
 *
 *  The device only asks: it writes EmulatorRequestAnswered, EmulatorConnectAsked, EmulatorSettingsChanged and DeviceHealthReported
 *  (contract v7). Connected, disconnected, lost, swapped and approved again are written by the cloud alone, so the screen shows
 *  them only when the cloud says so (here, the emulator's controls play the cloud). The five user states only. Every choice is a
 *  real button, so the kit works by touch and by arrows, OK and Back alike. */
import { loadPrefs, savePrefs } from "./soundprefs.js";
import { ACCESS_KINDS, deviceAccessHtml, openMicrophone } from "./permissions.js";
import { SoundHost, soundChoiceHtml } from "./soundview.js";
import { outsideChoiceHtml, outsideClock, outsideHtml, outsideNotes } from "./noticedevice.js";
import type { OutsideMode } from "./noticedevice.js";
import { NOTICE_PERSON } from "./notice.generated.js";
import { Beside, pagesLink } from "./noticebeside.js";
import { besideWith } from "./soundplay.js";
import type { Access } from "./permissions.js";
import type { Volume } from "./soundprefs.js";
import { esc } from "./shell.js";
import { wordsLang } from "./sounds.js";
import type { Icon, T } from "./shell.js";
import { newId } from "./emulator.js";
import { canRun, deliveryWays, fitScreen, hardwareAdvice, tones } from "./emulators.js";
import { HwSim, hardwareLineHtml, hardwarePanelHtml, fixSheetHtml, intakeSheetHtml } from "./hardware.js";
import { DeviceKeyboard } from "./keyboard.js";
import type { Caps, EmulatorRegister, Tones, ToneSetting, Way } from "./emulators.js";
import { PRIVATE_ENTRY, playSound, soundForAct } from "./keytones.js";
import { PageWait, wireBusy } from "./placeholder.js";
import type { Sound } from "./keytones.js";

export type Link = "connected" | "request" | "disconnected" | "asked" | "lost" | "reapproval";
export const LINKS: readonly Link[] = ["connected", "request", "disconnected", "asked", "lost", "reapproval"];
export type Emit = (type: string, payload: Record<string, unknown>, origin?: "device" | "server") => void;
type St = "queued" | "sent" | "accepted" | "confirmed" | "failed";

export interface KitLook { lang?: string; t: T; icon: Icon; online: boolean; busy: boolean }
export interface KitOptions {
  /** The register entry this device runs (catalog/emulators.v1.json), its device name and what the device can do. */
  emulator: string; service: string; deviceName: string; caps: Caps; os: string;
  /** Customer-facing screens follow the manager's tone setting; staff screens let the user change it where allowed. */
  customerFacing: boolean;
  /** The kinds of hardware this emulator may use (register "hardware"). */
  hardware: string[];
}

/** The tone and vibration for one press, from the design tokens; silent where the browser has no sound or vibration. */
export function play(reg: EmulatorRegister, kind: Sound, s: Tones): void { playSound(reg.sounds, kind, s); }

/** The device side of a panel emulator. The waiting state (first open, skeletons, Updating, Retry) comes from PageWait (83). */
export class EmKit extends PageWait {
  link: Link = "connected";
  practice = false;
  homeAdded = false;
  /** The connect request on screen: which business, which emulator, who sent it (word keys, so the request follows the screen's
   *  language; never a code in an event). */
  request: { assignment: string; business: string; sentBy: string; state: St } | null = null;
  askState: St | null = null;
  /** The manager's default and the user's own choice where allowed (70.6). */
  manager: ToneSetting = { tones: true, vibration: true, volume: "medium", user_may_change: true, pin_same_tone: false };
  /** The signed-in person's own choice: their account's Sounds and vibration, remembered and followed here (catalog/sounds.v1.json). */
  user: ToneSetting = (({ tones, vibration, volume }) => ({ tones, vibration, volume }))(loadPrefs());
  silent = false;
  quietHours = false;
  /** Beside the device: LynkOmni open, or what the device itself shows in its top bar and on its locked screen (NOTICE). */
  outside: OutsideMode = "open";
  /** An answer given from the top bar can be taken back for ten seconds (NOTICE_PERSON undo_s). */
  answered: { nid: string; at: number } | null = null;
  sheet: "" | "settings" | "sounds" | "access" | "hardware" | "delivery" = "";
  /** This device's access (PERMISSIONS UPDATE, section 109): decided once by the owner or a manager; staff are never asked. */
  access: Partial<Record<Access, boolean>> = {};
  /** The signed-in person's role where the device has a staff PIN; without one, the person at the settings is the manager. */
  role: (() => string | null) | null = null;
  /** Whether the person at the device may change its access: only the owner or a manager signed in with their own PIN. A device
   *  without a staff PIN (a kiosk, a display) is set up by the manager at its settings. */
  mayChangeAccess(): boolean { if (!this.role) return true; const r = this.role(); return r === "owner" || r === "manager"; }
  /** Choose your sounds for this device (NOTICE part 4): the same screen as in the account, for the owner or a manager; the device's
   *  microphone is used only where the manager switched it on. */
  ownSounds: SoundHost | null = null;
  soundHost(redraw: () => void): SoundHost {
    return (this.ownSounds ??= new SoundHost({ redraw, may: () => this.mayChangeAccess(), mic: async () => { if (this.access["microphone"]) return openMicrophone(); this.sheet = "access"; redraw(); return null; } }));
  }
  /** Phones side by side ring once (NOTICE point 148): only a staff device where somebody has signed in; the others always ring. */
  private near: Beside | null = null; private nearAsked = false;
  beside(): Beside | null {
    if (!this.role?.()) return null;
    if (!this.nearAsked) { this.nearAsked = true; const l = pagesLink(); if (l) { const b = (this.near = new Beside(l, () => this.role?.() ?? "")); besideWith((k) => (this.role?.() ? b.rings(k) : "ring")); b.hello(); setInterval(() => { if (this.role?.()) b.hello(); }, 30_000); document.addEventListener("pointerdown", () => b.touched(), true); document.addEventListener("keydown", () => b.touched(), true); } }
    return this.near;
  }
  setAccess(kind: string, on: boolean): boolean {
    const k = ACCESS_KINDS.find((x) => x === kind);
    if (!k || !this.mayChangeAccess()) return false;
    this.access[k] = on; this.press(on ? "confirm" : "key"); return true;
  }
  hwKind = "";
  /** The condition of each piece of this device's hardware, set by the tester's Hardware control (DRIVER UPDATE D13). */
  hw: HwSim;
  lastWay = "";
  /** "To their LynkOmni account" (70.16): a device that can draw a code shows one the customer scans; it works once, for an hour, and the shop never learns who kept it (services/person_side.py offer). */
  keepQr: ((address: string, label: string) => string) | null = null;
  private keepCode = "";
  /** Opens the delivery menu on a fresh one-time code for the customer's own account. */
  toAccount(): void { this.sheet = "delivery"; this.lastWay = "account"; this.keepCode = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, "0")).join(""); }
  readonly deviceId = newId();
  constructor(private reg: EmulatorRegister, private o: KitOptions, private emit: Emit) { super(); this.hwKind = o.hardware[0] ?? ""; this.hw = new HwSim(o.hardware); }

  get vibrates(): boolean { return typeof navigator !== "undefined" && "vibrate" in navigator; }
  /** The tones in force now (core/emulators.tones through the port). */
  now(): Tones { return tones(this.manager, this.o.customerFacing ? null : this.user, this.o.customerFacing, this.silent, this.quietHours, true); }
  press(kind: Sound): void { play(this.reg, kind, this.now()); }

  // ---- what the cloud says (the emulator's controls play the cloud) ------------------------------------------------------------
  /** A manager offered this emulator to the device (QR code, Lynk Code or link). */
  offered(business: string, sentBy: string): void { this.request = { assignment: newId(), business, sentBy, state: "sent" }; this.link = "request"; this.sheet = ""; }
  cloud(link: Link): void {
    if (link === "connected" && this.link === "disconnected") this.askState = null;
    this.link = link; if (link !== "request") this.request = null; this.sheet = "";
  }
  /** The person at the device taps Accept or Deny. Answering needs the cloud once (class C), so offline it waits for the link. */
  answer(accept: boolean, online: boolean): boolean {
    const r = this.request; if (!r || !online) return false;
    this.emit("EmulatorRequestAnswered", { assignment_id: r.assignment, device_id: this.deviceId, answer: accept ? "accept" : "deny" }, "device");
    r.state = accept ? "accepted" : "failed";
    if (accept) { this.link = "connected"; this.homeAdded = false; this.press("confirm"); }
    else { this.link = "disconnected"; this.press("cancel"); }
    return true;
  }
  /** The Connect request button on a disconnected emulator: a question for the manager, kept and sent when the link is back. */
  ask(online: boolean): void {
    if (this.link !== "disconnected") return;
    this.emit("EmulatorConnectAsked", { device_id: this.deviceId, emulator: this.o.emulator }, "device");
    this.link = "asked"; this.askState = online ? "sent" : "queued";
  }
  /** Key tones on or off, vibration on or off, volume (where the manager lets the user change them). */
  setTone(key: "tones" | "vibration" | "volume", value: boolean | string): boolean {
    if (this.o.customerFacing || this.manager.user_may_change === false) return false;
    if (key === "volume") { if (!["low", "medium", "high"].includes(String(value))) return false; this.user.volume = String(value); }
    else this.user[key] = Boolean(value);
    savePrefs(key === "volume" ? { volume: String(value) as Volume } : { [key]: Boolean(value) });
    const s = this.now();
    this.emit("EmulatorSettingsChanged", { device_id: this.deviceId, tones: s.tones, vibration: s.vibration, volume: s.volume, pin_same_tone: s.pin_tones === "same", by: "device" }, "device");
    this.press("key"); return true;
  }
  health(online: boolean, unsent: number, printer?: string): void {
    const p: Record<string, unknown> = { device_id: this.deviceId, online, unsent };
    if (printer) p["printer"] = printer;
    this.emit("DeviceHealthReported", p, "device");
  }
  /** Whether the screen behind may be used: only when connected (practice included). */
  usable(): boolean { return this.link === "connected"; }

  get customerFacing(): boolean { return this.o.customerFacing; }
  get emulatorId(): string { return this.o.emulator; }

  act(a: string, L: KitLook): boolean {
    if (!a.startsWith("emk:")) return false;
    const [, k = "", v = ""] = a.split(":");
    switch (k) {
      case "retry": this.retry(); break;                     // Retry starts the wait again; online it arrives, offline it waits again
      case "accept": this.answer(true, L.online); break;
      case "deny": this.answer(false, L.online); break;
      case "ask": this.ask(L.online); this.press("confirm"); break;
      case "home": this.homeAdded = true; this.press("confirm"); break;
      case "sheet": this.sheet = (["settings", "sounds", "access", "hardware", "delivery", ""] as const).includes(v as never) ? (v as EmKit["sheet"]) : ""; if (this.sheet !== "sounds") this.ownSounds?.shut(); this.keepCode = ""; this.press("key"); break;
      case "tones": this.setTone("tones", v === "on"); break;
      case "vibration": this.setTone("vibration", v === "on"); break;
      case "volume": this.setTone("volume", v); break;
      case "hw": this.hwKind = v; this.press("key"); break;
      case "intake": this.hw.open(v, "file"); this.press("key"); break;            // the ladder's last step (DRIVER UPDATE D19 to D21)
      case "paper": this.hw.open(v, "paper"); this.press("key"); break;
      case "fisample": this.hw.sample(v === "program" ? "program" : "good"); this.press("key"); break;
      case "fisend": this.hw.send(L.online); this.press(this.hw.intake?.state === "failed" ? "error" : "confirm"); break;
      case "fix": this.hw.openFix(v); this.press("key"); break;                       // Fix this and Report a problem (D25, D30, D76)
      case "fxtick": this.hw.tick(v); this.press("key"); break;
      case "fxcheck": this.press(this.hw.recheck() ? "confirm" : "error"); break;
      case "fxreport": this.hw.report(L.online); this.press("confirm"); break;
      case "ficlose": this.hw.close(); this.press("key"); break;
      case "way": this.lastWay = v; if (v === "account") this.toAccount(); this.press(v === "print" ? "printer" : "confirm"); break;
      default: return false;
    }
    return true;
  }

  // ---- drawing ------------------------------------------------------------------------------------------------------------
  /** The screen that stands in for the emulator while it is not connected, or "" when the emulator itself shows. */
  cover(L: KitLook): string {
    const t = L.t;
    const box = (ic: string, title: string, body: string, more = ""): string =>
      `<div class="emk" role="region" aria-label="${esc(title)}"><div class="emk-card"><span class="emk-ic" aria-hidden="true">${L.icon(ic)}</span><h2>${esc(title)}</h2>${body}${more}</div></div>`;
    switch (this.link) {
      case "request": {
        const r = this.request; if (!r) return "";
        return box("ui-bell", t("emk_request_title"), `<p><strong>${esc(t(r.business))}</strong></p><p>${esc(t("emk_request_body", { emulator: t(`emk_em_${this.o.emulator.replace(".", "_")}`), by: t(r.sentBy) }))}</p>
          ${L.online ? "" : `<p class="emk-note" role="status">${esc(t("emk_request_offline"))}</p>`}`,
          `<div class="emk-row"><button type="button" class="emk-btn primary" data-act="emk:accept" ${L.online ? "" : "disabled"}>${esc(t("emk_accept"))}</button><button type="button" class="emk-btn" data-act="emk:deny" ${L.online ? "" : "disabled"}>${esc(t("emk_deny"))}</button></div>`);
      }
      case "disconnected":
      case "asked":
        return box("ui-lock", t("emk_disconnected_title"), `<p>${esc(t("emk_disconnected_body", { emulator: t(`emk_em_${this.o.emulator.replace(".", "_")}`) }))}</p>`,
          this.link === "asked" ? `<p class="emk-state" role="status">${chipHtml(this.askState ?? "sent", t, L.icon)} ${esc(t("emk_asked"))}</p>`
            : `<button type="button" class="emk-btn primary" data-act="emk:ask">${esc(t("emk_connect_request"))}</button>`);
      case "lost": return box("ui-lock", t("emk_lost_title"), `<p>${esc(t("emk_lost_body"))}</p>`);
      case "reapproval": return box("ui-sync", t("emk_reapproval_title"), `<p>${esc(t("emk_reapproval_body"))}</p>`);
      default: return "";
    }
  }
  /** Shown above a connected emulator: practice mode, and the one-time "Add to home screen" step after Accept. */
  banner(L: KitLook): string {
    const t = L.t; let out = ""; this.beside();   // the phones beside this one hear it from the first screen after the PIN
    if (this.practice) out += `<p class="emk-practice" role="status">${L.icon("ui-info")} <strong>${esc(t("emk_practice"))}</strong> ${esc(t("emk_practice_body"))}</p>`;
    if (this.link === "connected" && this.request?.state === "accepted" && !this.homeAdded)
      out += `<div class="emk-home"><p>${esc(t("emk_home_body", { name: t(`emk_em_${this.o.emulator.replace(".", "_")}`) }))}</p><button type="button" class="emk-btn" data-act="emk:home">${esc(t("emk_home"))}</button></div>`;
    return out;
  }
  /** The device's own settings sheet: key tones, vibration and volume (where allowed), the hardware helper and the delivery menu. */
  sheetHtml(L: KitLook): string {
    if (!this.sheet) return "";
    const t = L.t, s = this.now(), may = !this.o.customerFacing && this.manager.user_may_change !== false;
    const onOff = (key: "tones" | "vibration", on: boolean, label: string): string =>
      `<button type="button" class="emk-toggle" data-act="emk:${key}:${on ? "off" : "on"}" aria-pressed="${on}" ${may ? "" : "disabled"}><span>${esc(label)}</span><strong>${esc(t(on ? "emk_on" : "emk_off"))}</strong></button>`;
    const head = `<div class="emk-tabs" role="group" aria-label="${esc(t("emk_device_settings"))}">${(["settings", ...(this.mayChangeAccess() ? ["sounds" as const] : []), "access", "hardware", "delivery"] as const).map((k) =>
      `<button type="button" class="emk-btn" data-act="emk:sheet:${k}" aria-pressed="${this.sheet === k}">${esc(t(k === "access" ? "pm_device_title" : k === "sounds" ? "sy_title" : `emk_tab_${k}`))}</button>`).join("")}<button type="button" class="emk-btn" data-act="emk:sheet:">${esc(t("emk_close"))}</button></div>`;
    let body = "";
    if (this.sheet === "settings") {
      body = `<h2>${esc(this.o.deviceName)}</h2>${onOff("tones", s.tones, t("emk_key_tones"))}${onOff("vibration", s.vibration, t("emk_vibration"))}
        <div class="emk-row" role="group" aria-label="${esc(t("emk_volume"))}"><span>${esc(t("emk_volume"))}</span>${["low", "medium", "high"].map((v) =>
          `<button type="button" class="emk-btn" data-act="emk:volume:${v}" aria-pressed="${s.volume === v}" ${may ? "" : "disabled"}>${esc(t(`emk_vol_${v}`))}</button>`).join("")}</div>
        <p class="emk-note">${esc(t(may ? "emk_tones_note" : this.o.customerFacing ? "emk_tones_manager_kiosk" : "emk_tones_manager"))}</p>
        ${this.vibrates ? "" : `<p class="emk-note">${esc(t("emk_no_vibration"))}</p>`}${this.silent || this.quietHours ? `<p class="emk-note">${esc(t("emk_quiet"))}</p>` : ""}
        <p class="emk-note">${esc(t(s.pin_tones === "same" ? "emk_pin_same" : "emk_pin_per_key"))}</p>${this.beside() ? `<h3>${esc(t("nx_d_beside"))}</h3><p class="emk-note">${esc(t("nx_d_beside_note"))}</p><p class="emk-note" role="status">${esc(t("nx_d_beside_near", { n: new Intl.NumberFormat(wordsLang(L.lang)).format(this.near?.near() ?? 0) }))}</p>` : ""}`;
    } else if (this.sheet === "sounds" && this.mayChangeAccess() && this.ownSounds) {
      body = soundChoiceHtml(this.ownSounds, t, L.icon, L.lang ?? "en");
    } else if (this.sheet === "access") {
      body = deviceAccessHtml(t, this.access, this.mayChangeAccess());   // the shared part: the same everywhere (ts/src/permissions.ts)
    } else if (this.sheet === "hardware") {
      const adv = this.hwKind ? hardwareAdvice(this.reg, this.hwKind, this.o.os) : { ways: [], fallback: null };
      body = `<h2>${esc(t("emk_hw_title"))}</h2><div class="emk-choices">${this.o.hardware.map((h) => `<button type="button" class="emk-choice" data-act="emk:hw:${h}" aria-pressed="${this.hwKind === h}"><strong>${esc(t(`emk_hw_${h}`))}</strong></button>`).join("") || `<p class="emk-note">${esc(t("emk_hw_none"))}</p>`}</div>
        ${this.hwKind ? (adv.ways.length ? `<p>${esc(t("emk_hw_ways"))}</p><ol class="emk-ways">${adv.ways.map((w) => `<li>${esc(t(`emk_way_${w}`))}</li>`).join("")}</ol>`
          : `<p role="status">${esc(t("emk_hw_another"))}</p>`) : ""}<p class="emk-note">${esc(t("emk_hw_note"))}</p>`;
    } else if (this.keepCode && this.keepQr) {   // the code fills the sheet, so a small screen shows it whole
      return `<div class="emk-sheet" role="dialog" aria-label="${esc(t("emk_send_account"))}"><div class="emk-keep"><h2>${esc(t("emk_send_account"))}</h2>${this.keepQr(`https://account.lynkomni.com/keep#${this.keepCode}`, t("emk_send_account"))}<p>${esc(t("emk_keep_how"))}</p>${L.online ? "" : `<p class="emk-note">${esc(t("emk_keep_wait"))}</p>`}<div class="emk-tabs"><button type="button" class="emk-btn" data-act="emk:sheet:">${esc(t("emk_close"))}</button><button type="button" class="emk-btn" data-act="emk:sheet:delivery">${esc(t("emk_send_title"))}</button></div></div></div>`;
    } else {
      const ways: Way[] = deliveryWays(this.o.caps, L.online, Boolean(this.o.caps.device_print), true, true);
      body = `<h2>${esc(t("emk_send_title"))}</h2><div class="emk-choices">${ways.map((w) => `<button type="button" class="emk-choice" data-act="emk:way:${w.way}" aria-pressed="${this.lastWay === w.way}"><strong>${esc(t(`emk_send_${w.way}`))}</strong>${w.state === "queued" ? `<span>${esc(t("st_queued"))}</span>` : ""}</button>`).join("")}</div>
        <p class="emk-note">${esc(t("emk_send_note"))}</p>`;
    }
    return `<div class="emk-sheet" role="dialog" aria-label="${esc(t("emk_device_settings"))}">${head}${body}</div>`;
  }
  /** The check before assigning, as this device would answer it ("Will it work?"). */
  willItWork(t: T): string {
    const r = canRun(this.reg, this.o.emulator, { ...this.o.caps, os: this.o.os });
    return r.ok ? (r.missing.length ? r.missing.map((m) => t(`emk_way_round_${m.way}`)).join(" ") : t("emk_will_work")) : t(`emk_refused_${r.refused}`);
  }
  /** The service's artwork in spare space beside a fitted screen (70.5): never during a payment, cash count or signature, never in lite mode. */
  art(screenW: number, screenH: number, designW: number, designH: number, picture: string, lite: boolean, busy: boolean): string {
    const f = fitScreen(this.reg, screenW, screenH, designW, designH);
    if (lite || f.artwork === "none" || !picture) return "";
    return `<div class="emk-art ${f.artwork}${busy ? " still" : ""}" aria-hidden="true">${picture}</div>`;
  }
}

function chipHtml(s: St, t: T, icon: Icon): string { return `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`; }

/** The emulator's own controls play the cloud's side for the kit (testers only; never on a real device). */
export function kitControl(k: EmKit, t: T): string {
  return `<div class="ctl-extra" role="group" aria-label="${esc(t("emk_panel_testing"))}"><p class="plabel">${esc(t("emk_panel_testing"))}</p>
    <label><span>${esc(t("emk_cloud_says"))}</span> <select data-kit="link">${(["connected", "request", "disconnected", "lost", "reapproval"] as const).map((l) =>
      `<option value="${l}" ${k.link === l || (l === "disconnected" && k.link === "asked") ? "selected" : ""}>${esc(t(`emk_link_${l}`))}</option>`).join("")}</select></label>
    <label><input type="checkbox" data-kit="practice" ${k.practice ? "checked" : ""}> <span>${esc(t("emk_practice"))}</span></label>
    <label><input type="checkbox" data-kit="quiet" ${k.quietHours ? "checked" : ""}> <span>${esc(t("emk_quiet_hours"))}</span></label>
    <label><input type="checkbox" data-kit="firstopen" ${k.firstOpen ? "checked" : ""}> <span>${esc(t("emk_first_open"))}</span></label>
    ${k.customerFacing ? "" : outsideChoiceHtml(k.outside, t)}
    <button type="button" class="emk-btn" data-act="emk:sheet:settings">${esc(t("emk_device_settings"))}</button></div>${hardwarePanelHtml(t, k.hw)}`;
}
/** The control changes: what the cloud says, practice mode and quiet hours. */
export function kitChange(k: EmKit, el: HTMLInputElement & HTMLSelectElement, business: string, sentBy: string): boolean {
  const w = el.dataset["kit"]; if (!w) return false;
  if (w.startsWith("hw:")) { k.hw.set(w.slice(3), el.value); return true; }
  if (w === "link") { const v = el.value as Link; if (v === "request") k.offered(business, sentBy); else k.cloud(v); }
  else if (w === "outside") k.outside = el.value === "bar" ? "bar" : el.value === "locked" ? "locked" : "open";
  else if (w === "practice") k.practice = el.checked;
  else if (w === "firstopen") { k.setFirstOpen(el.checked); }
  else if (w === "quiet") k.quietHours = el.checked;
  return true;
}
/** The sound for a pressed control on a device (every press also shows on the screen). */
export function soundFor(el: HTMLElement, device?: HTMLElement | null, pinTones: "same" | "per_key" = "per_key"): Sound {
  const pressedAttr = el.getAttribute("aria-pressed") ?? el.getAttribute("aria-checked");
  const privateEntry = Boolean(el.closest(PRIVATE_ENTRY) || device?.querySelector(PRIVATE_ENTRY));
  return soundForAct(el.dataset["act"] ?? "", { primary: el.classList.contains("primary") || el.classList.contains("dsh-primary"), pressed: pressedAttr === null ? null : pressedAttr === "true",
    privateEntry, pinTones, text: el.textContent?.trim() });
}

/** The kit's options for one emulator of the register: its service, whether it faces customers and its hardware come from
 *  catalog/emulators.v1.json, never typed in an emulator. */
export function kitFor(reg: EmulatorRegister, emulator: string, deviceName: string, caps: Caps, os: string): KitOptions {
  const e = reg.emulators.find((x) => x.id === emulator);
  if (!e) throw new Error(`${emulator} is not in catalog/emulators.v1.json`);
  return { emulator, service: e.shared_with ?? e.service, deviceName, caps, os, customerFacing: e.customer_facing, hardware: e.hardware };
}

export interface KitWiring {
  /** At the end of every draw: not connected, the kit's screen replaces the emulator's (still inside the screen, so arrows, OK and
   *  Back reach it); connected, the practice banner and "Add to home screen" go on top and the settings sheet over it. */
  after: (screen: HTMLElement) => void;
}
/** Wires the kit into an emulator. The kit listens for its own presses (emk:) and controls (data-kit), and gives every press on the
 *  device its tone and vibration; the emulator only calls after() at the end of draw(), which also keeps the tester control beside the device. */
export function wireKit(k: EmKit, o: { t: T; icon: Icon; online: () => boolean; busy?: () => boolean; redraw: () => void; device?: () => HTMLElement | null }): KitWiring {
  const look = (): KitLook => ({ lang: document.getElementById("screen")?.lang || document.documentElement.lang || "en", t: o.t, icon: o.icon, online: o.online(), busy: o.busy?.() ?? false });
  if (typeof document !== "undefined") {
    document.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-act]");
      if (!b || b.hasAttribute("disabled")) return;
      const a = b.dataset["act"] ?? "";
      if (a.startsWith("sy:") && b.closest(".emk-sheet")) { e.stopImmediatePropagation(); k.press("key"); k.soundHost(o.redraw).act(a); return; }
      if (a.startsWith("nx:")) {                                    // the device's own top bar or locked screen: a harmless answer there, everything else opens LynkOmni
        e.stopImmediatePropagation(); k.press("key"); const [, what = "", nid = ""] = a.split(":"), n = outsideNotes(o.t, Date.now()).find((l) => l.nid === nid);
        if (what === "undo" && k.answered) { const l = outsideNotes(o.t, Date.now(), true).find((x) => x.nid === nid); if (l) { l.acknowledged = false; l.seen = false; } k.answered = null; o.redraw(); return; }
        if (what === "here" && n) { n.acknowledged = true; n.seen = true; k.answered = { nid: n.nid, at: Date.now() }; for (let i = 1; i <= NOTICE_PERSON.undo_s; i++) setTimeout(() => { if (k.answered && k.outside !== "open") o.redraw(); }, i * 1000 + 20); } else { if (n) n.seen = true; k.outside = "open"; }
        o.redraw(); return;
      }
      if (a === "emk:sheet:sounds") k.soundHost(o.redraw);
      if (a.startsWith("emk:")) { e.stopImmediatePropagation(); k.act(a, look()); o.redraw(); return; }
      const dev = o.device?.() ?? document.getElementById("rig");
      if (dev && dev.contains(b) && !b.closest(".panel, aside:not(.ad-slot)")) k.press(soundFor(b, dev, k.now().pin_tones));
    }, true);
    wireBusy(document, o.t);
    document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el?.dataset?.["sy"] && el.closest(".emk-sheet")) { e.stopImmediatePropagation(); k.soundHost(o.redraw).input(el, false); } }, true);
    document.addEventListener("change", (e) => {
      const el = e.target as HTMLInputElement & HTMLSelectElement;
      if (el?.dataset?.["sy"] && el.closest(".emk-sheet")) { e.stopImmediatePropagation(); k.soundHost(o.redraw).input(el, true); return; }
      const pm = el?.dataset?.["pmIn"] ?? "";
      if (pm.startsWith("device:") && el.closest(".emk-sheet")) { e.stopImmediatePropagation(); k.setAccess(pm.slice(7), el.checked); o.redraw(); return; }
      if (!el?.dataset?.["kit"]) return;
      e.stopImmediatePropagation();
      kitChange(k, el, "emk_sample_business", "emk_sent_by_owner"); o.redraw();
    }, true);
  }
  // The device's own on-screen keyboard (owner, 2026-11-27): typing on a touch screen opens the keyboard drawn inside it, never the
  // tester's own phone keyboard. Devices whose screen takes no taps (buttons only) type with their own keys.
  let kbScreen: HTMLElement | null = null;
  const kb = new DeviceKeyboard(() => kbScreen, o.t);
  return {
    after: (screen) => {
      kbScreen = screen; if (typeof document !== "undefined") queueMicrotask(() => kb.after());
      if (typeof document !== "undefined") {                        // the tester control keeps its place beside the device across redraws
        let ctl = document.getElementById("emkCtl");
        if (!ctl) { document.querySelector("aside.panel")?.insertAdjacentHTML("beforeend", '<div id="emkCtl"></div>'); ctl = document.getElementById("emkCtl"); }
        if (ctl && !ctl.contains(document.activeElement)) ctl.innerHTML = kitControl(k, o.t);
      }
      const c = k.cover(look()), sh = k.sheetHtml(look());
      if (c) { screen.innerHTML = c + sh; return; }
      k.apply(screen, { t: o.t, online: o.online, redraw: o.redraw, retryAct: "emk:retry", retryClass: "emk-btn" });
      const b = k.banner(look());
      const locked = Boolean(screen.querySelector(".pinpad"));         // nothing is sent from a locked screen: the staff PIN comes first
      if (locked) k.hw.close();
      const hl = hardwareLineHtml(o.t, k.hw, !locked, !k.customerFacing);               // a piece that is down shows what is used instead (D12, D18)
      if (hl) screen.insertAdjacentHTML("afterbegin", hl);
      if (b) screen.insertAdjacentHTML("afterbegin", b);
      if (sh) screen.insertAdjacentHTML("beforeend", sh);
      const ih = locked ? "" : intakeSheetHtml(o.t, k.hw) + fixSheetHtml(o.t, k.hw, k.emulatorId);                         // sending a file, photo or paper form instead (D19 to D21)
      if (ih) screen.insertAdjacentHTML("beforeend", ih);
      if (k.outside !== "open") {
        const now = Date.now(), at = new Intl.DateTimeFormat(wordsLang(look().lang), { hour: "2-digit", minute: "2-digit" });
        screen.insertAdjacentHTML("beforeend", outsideHtml(k.outside, outsideNotes(o.t, now), o.t, o.icon, { shared: k.role !== null, clock: outsideClock((ms) => at.format(ms)), now, undo: k.answered && now - k.answered.at < NOTICE_PERSON.undo_s * 1000 ? { nid: k.answered.nid, left: Math.ceil(NOTICE_PERSON.undo_s - (now - k.answered.at) / 1000) } : null }));
      }
    },
  };
}



