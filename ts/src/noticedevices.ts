/** NOTICE part 2 (owner 2026-12-29, points 142 to 149): one device, from setting it up to giving it away. The rules are the port of
 *  core/notice_device.py on catalog/notice.v1.json device (contract/vectors/notice-device.v1.json proves the two agree); the cards stand on
 *  the page This device (account.lynkomni.com/device). Nothing here comes by itself except one line, said once: the browser switched the
 *  notifications off, or will soon be too old. Everything is worked out on the device and never sent. Words: nx_d_ in web/notice. */
import { NOTICE_DEVICE } from "./noticedevices.generated.js";
import { browserHere, browserKind, installWay, outsideHere } from "./noticeout.js";
import type { Allowed, InstallWay } from "./noticeout.js";
import { ncEsc, ncNow } from "./noticeinstall.js";
import type { NoticeHost } from "./noticecards.js";
import { allowSteps } from "./noticecards.js";
import type { T } from "./shell.js";

export type SetupStep = (typeof NOTICE_DEVICE.setup.steps)[number];
export type StepState = "done" | "open";
export function setupSteps(allowed: Allowed, o: { can?: boolean; sounds?: boolean; install?: InstallWay; privacy?: boolean; tested?: boolean } = {}): [SetupStep, StepState][] {
  const done: Record<SetupStep, boolean> = { notifications: allowed === "granted", sounds: o.sounds ?? false, install: false, privacy: o.privacy ?? false, test: o.tested ?? false };
  const out: Partial<Record<SetupStep, boolean>> = { notifications: o.can === false, install: (o.install ?? "none") === "none", test: allowed !== "granted" };
  return NOTICE_DEVICE.setup.steps.filter((s) => !out[s]).map((s) => [s, done[s] ? "done" : "open"]);
}
export const nextStep = (steps: readonly (readonly [SetupStep, StepState])[]): SetupStep | null => steps.find(([, d]) => d === "open")?.[0] ?? null;
export const permissionLost = (before: Allowed, now: Allowed): boolean => before === "granted" && (now === "ask" || now === "denied");

export interface Ending { browser: string; below: number; on: string }
export interface OldNews { on: string; days: number; ways: string[] }
const ndDay = (iso: string): number => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
export function browserTooOld(browser: string, version: number | null, today: string, lastSaid: string | null = null, ending: readonly Ending[] = NOTICE_DEVICE.too_old.ending): OldNews | null {
  const e = ending.find((x) => x.browser === browser && version !== null && version < x.below); if (!e) return null;
  const days = ndDay(e.on) - ndDay(today);
  return days > NOTICE_DEVICE.too_old.warn_days || (lastSaid !== null && ndDay(today) - ndDay(lastSaid) < NOTICE_DEVICE.too_old.every_days) ? null : { on: e.on, days, ways: [...NOTICE_DEVICE.too_old.ways] };
}
/** The browser's family and version, read here and never sent. Null where the browser does not say. */
export function browserVersion(ua: string): { browser: string; version: number | null } {
  const at = (r: RegExp): number | null => { const m = r.exec(ua); return m ? Number(m[1]) : null; };
  const ff = at(/Firefox\/(\d+)/), cr = at(/Chrome\/(\d+)/), sf = at(/Version\/(\d+)[\d.]* (?:Mobile\/\w+ )?Safari/);
  return ff !== null ? { browser: "firefox", version: ff } : cr !== null ? { browser: "chromium", version: cr } : { browser: "safari", version: sf };
}

export type GiveStep = (typeof NOTICE_DEVICE.hand_on.order)[number];
export type Give = { now: "send" | "offline"; unsent: number } | { now: "go"; steps: GiveStep[] };
export const giveAway = (unsent: number, online = true): Give => (unsent > 0 ? { now: online ? "send" : "offline", unsent } : { now: "go", steps: [...NOTICE_DEVICE.hand_on.order] });

// ---- the page's own state and cards ---------------------------------------------------------------------------------------------------
/** What these cards remember on the device, beside the person's other notification choices (catalog/storage.v1.json notice_choices). */
export interface DeviceKept { was?: Allowed; lost?: number; sounds?: boolean; privacy?: boolean; day?: string | null; day_said?: string; old_said?: string }
export interface CareLook {
  host: NoticeHost; redraw: () => void; online: () => boolean; waiting: () => number; sendNow: () => void; day: (iso: string) => string; num: (n: number) => string; today: () => string; line: () => "wifi" | "mobile" | null; home: () => boolean; light: () => boolean;
  /** Opens the place of one step, or does one step of giving the device away. */
  open: (step: SetupStep) => void | Promise<void>; give: (step: GiveStep) => Promise<void>; lightDay: (on: boolean) => void; ending?: readonly Ending[]; ua?: () => string; canPrompt?: () => boolean;
}
export type DayState = "none" | "offer" | "on";
export function lightDay(day: string, line: "wifi" | "mobile" | null, o: { home?: boolean; started?: string | null; said?: string | null; light?: boolean } = {}): { state: DayState; started: string | null } {
  if (o.started === day && line !== "wifi") return { state: "on", started: day };
  return { state: line === "mobile" && o.home === false && !o.light && o.started !== day && o.said !== day ? "offer" : "none", started: null };
}
/** One device: set it up, notice what changed, save data today, and give it away. */
export class DeviceCare {
  open = false; giving: "" | "sure" | "wait" | "going" | "done" = "";
  constructor(private l: CareLook) { this.look(); }
  private get k(): DeviceKept { return (this.l.host.c.device ??= {}); }
  private keep(): void { this.l.host.keep(); }
  /** At every visit: did the browser take the permission back since the last one? */
  look(now: Allowed = outsideHere().allowed): void { if (permissionLost(this.k.was ?? null, now)) this.k.lost = ncNow(); else if (now === "granted") delete this.k.lost; if (now !== null) this.k.was = now; this.keep(); }
  steps(): [SetupStep, StepState][] {
    const h = outsideHere(), b = browserHere();
    return setupSteps(h.allowed, { can: h.supported, sounds: this.k.sounds ?? false, install: installWay(browserKind(b), this.l.canPrompt?.() ?? false, b.standalone), privacy: this.k.privacy ?? false, tested: this.l.host.c.arrived !== null });
  }
  dayNow(): DayState {
    const d = lightDay(this.l.today(), this.l.line(), { home: this.l.home(), started: this.k.day ?? null, said: this.k.day_said ?? null, light: this.l.light() });
    if ((this.k.day ?? null) !== d.started) { this.k.day = d.started; this.keep(); this.l.lightDay(d.started !== null); } return d.state;
  }
  old(): OldNews | null { const v = browserVersion(this.l.ua?.() ?? browserHere().ua); return browserTooOld(v.browser, v.version, this.l.today(), this.k.old_said ?? null, this.l.ending ?? NOTICE_DEVICE.too_old.ending); }

  act(a: string): boolean {
    if (!a.startsWith("nd:")) return false; const [, what = "", v = ""] = a.split(":");
    if (what === "setup") this.open = !this.open;
    else if (what === "step") { if (v === "sounds" || v === "privacy") { this.k[v] = true; this.keep(); } this.l.open(v as SetupStep); }
    else if (what === "again") { void Promise.resolve(this.l.open("notifications")).then(() => { this.look(); this.l.redraw(); }); return true; }
    else if (what === "seen") { if (v === "lost") delete this.k.lost; else if (v === "old") this.k.old_said = this.l.today(); else if (v === "day") this.k.day_said = this.l.today(); this.keep(); }
    else if (what === "day") { this.k.day = v === "on" ? this.l.today() : null; if (v !== "on") this.k.day_said = this.l.today(); this.keep(); this.l.lightDay(v === "on"); }
    else if (what === "give") { if (v === "yes") { void this.giveNow(); return true; } this.giving = v === "no" ? "" : "sure"; }
    this.l.redraw(); return true;
  }
  /** What waits goes out first and is never thrown away; then every trace of the person leaves, in the register's order. */
  async giveNow(): Promise<void> {
    const g = giveAway(this.l.waiting(), this.l.online());
    if (g.now !== "go") { this.giving = "wait"; if (g.now === "send") this.l.sendNow(); this.l.redraw(); return; }
    this.giving = "going"; this.l.redraw();
    for (const s of g.steps) { try { await this.l.give(s); } catch { /* this browser has none of it: the rest still leaves */ } if (s === "choices") this.l.host.forget(); }
    this.giving = "done"; this.l.redraw();
  }
}
const ndBtn = (act: string, label: string, first = false): string => `<button type="button" class="nx-btn${first ? " primary" : ""}" data-act="nd:${act}"><span>${ncEsc(label)}</span></button>`;
const ndCard = (title: string, body: string): string => `<section class="nx-card" aria-label="${ncEsc(title)}"><h2>${ncEsc(title)}</h2>${body}</section>`;

export function setupCardHtml(d: DeviceCare, t: T): string {
  const steps = d.steps(), next = nextStep(steps);
  const words: Record<SetupStep, string> = { notifications: t("nx_h_allow"), sounds: t("nx_d_sounds"), install: t("nx_i_full"), privacy: t("nx_d_privacy"), test: t("nx_h_test") };
  const list = `<ol class="nx-checks">${steps.map(([s, st]) => `<li><span>${ncEsc(words[s])}</span>${st === "done" ? `<strong>${ncEsc(t("nx_h_ok"))}</strong>` : ndBtn(`step:${s}`, t("nx_open"), s === next)}</li>`).join("")}</ol>`;
  return ndCard(t("nx_d_set"), `<p>${ncEsc(next === null ? t("nx_d_ready") : t("nx_d_set_note"))}</p>${d.open || next === null ? list : ""}${next !== null ? `<div class="nx-row">${ndBtn("setup", d.open ? t("nx_d_close") : t("nx_d_begin"), !d.open)}</div>` : ""}`);
}
/** One line, said once: the notifications were switched off here, or this browser will soon be too old. Empty when there is nothing. */
export function deviceLineHtml(d: DeviceCare, look: Pick<CareLook, "day" | "host">, t: T): string {
  const lost = look.host.c.device?.lost !== undefined, old = lost ? null : d.old(), blocked = outsideHere().allowed === "denied";
  if (lost) return `<section class="nx-card" role="status"><p>${ncEsc(t("nx_d_lost"))}</p>${blocked ? `<p>${ncEsc(allowSteps(browserKind(browserHere()), t))}</p>` : ""}<div class="nx-row">${blocked ? "" : ndBtn("again", t("nx_d_again"), true)}${ndBtn("seen:lost", t("nx_i_not_now"))}</div></section>`;
  if (!old) return "";
  const way: Record<string, string> = { lite: t("nx_i_take_lite"), page: t("nx_d_old_page"), basic: t("nx_d_old_basic") };
  return `<section class="nx-card" role="status"><p>${ncEsc(t(old.days < 0 ? "nx_d_old_past" : "nx_d_old", { day: look.day(old.on) }))}</p><ul class="nx-steps"><li>${ncEsc(t("nx_d_old_update"))}</li>${old.ways.map((w) => `<li>${ncEsc(way[w] ?? w)}</li>`).join("")}</ul><div class="nx-row">${ndBtn("seen:old", t("nx_d_close"))}</div></section>`;
}
export function lightDayHtml(d: DeviceCare, t: T): string {
  const s = d.dayNow();
  return ndCard(t("nx_d_day"), s === "on" ? `<p role="status">${ncEsc(t("nx_d_day_on"))}</p><div class="nx-row">${ndBtn("day:off", t("nx_f_copy_end"))}</div>` : `<p>${ncEsc(t("nx_d_day_note"))}</p><div class="nx-row">${ndBtn("day:on", t("nx_d_day_start"), s === "offer")}${s === "offer" ? ndBtn("seen:day", t("nx_i_not_now")) : ""}</div>`);
}
export function giveCardHtml(d: DeviceCare, l: Pick<CareLook, "waiting" | "online" | "num">, t: T): string {
  if (d.giving === "done") return ndCard(t("nx_d_give"), `<p role="status">${ncEsc(t("nx_d_give_done"))}</p>`);
  const n = l.waiting(), wait = d.giving === "wait" && n > 0;
  const said = wait ? `<p role="status">${ncEsc(t("nx_d_give_wait", { n: l.num(n) }))}${l.online() ? "" : ` ${ncEsc(t("nx_d_give_offline"))}`}</p>` : "";
  return ndCard(t("nx_d_give"), `<p>${ncEsc(t("nx_d_give_note"))}</p>${said}<div class="nx-row">${d.giving === "" ? ndBtn("give:ask", t("nx_d_give_start")) : d.giving === "going" ? "" : `${ndBtn("give:yes", t("nx_d_give_sure"), true)}${ndBtn("give:no", t("nx_i_not_now"))}`}</div>`);
}
