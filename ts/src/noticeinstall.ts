/** Installing LynkOmni, or LynkOmni Lite where the device is weak (NOTICE, owner 2026-12-25, points 54 to 60), and what a page keeps of a person's
 *  notification choices. The rules are core/notice.py's (ts/src/noticeout.ts); the website takes this part only when its Download page asks for it
 *  (ts/src/later.ts). No is as large as Yes; Not now twice means never by itself. Words: nx_i_ in web/notice. */
import { AskDesk } from "./notice.js";
import type { Busy } from "./notice.js";
import { browserHere, browserKind, installOffer, switchOffer } from "./noticeout.js";
import type { HowMuch, InstallOffer, QuietTime } from "./noticeout.js";
import { NOTICE_OUT, NOTICE_PERSON } from "./notice.generated.js";
import { keepValue, keptValue } from "./storage.js";
import type { T } from "./shell.js";

const NC_KEY = "lynkomni.notice.v1";
export const ncEsc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const ncNow = (): number => Math.floor(Date.now() / 1000);
export interface NoticeChoices { much: HowMuch; quiet: QuietTime[]; discreet: boolean; simple: boolean; said: Record<string, number[]>; visits: number; last_visit: number; arrived: number | null; weak: [number, boolean][]; /** One device from setting up to giving away (ts/src/noticedevices.ts DeviceKept). */ device?: { was?: "granted" | "denied" | "ask" | null; lost?: number; sounds?: boolean; privacy?: boolean; day?: string | null; day_said?: string; old_said?: string } }
export function loadNotice(): NoticeChoices {
  const d: NoticeChoices = { much: "everything", quiet: [], discreet: false, simple: false, said: {}, visits: 0, last_visit: 0, arrived: null, weak: [] };
  try { const k = JSON.parse(keptValue(NC_KEY) ?? "{}") as Partial<NoticeChoices>; return k && typeof k === "object" ? { ...d, ...k, quiet: Array.isArray(k.quiet) ? k.quiet.slice(0, NOTICE_PERSON.quiet_most) : [], said: k.said && typeof k.said === "object" ? k.said : {} } : d; } catch { return d; }
}

/** What one page keeps, and its one question at a time about installing. */
export class InstallHost {
  c = loadNotice(); desk: AskDesk; offer: InstallOffer | null = null; other = false;
  constructor(protected i: { redraw: () => void; install?: () => Promise<void> }) {
    this.desk = new AskDesk({ get: (id) => this.c.said[id] ?? [], add: (id, at) => { this.c.said[id] = [...(this.c.said[id] ?? []), at].slice(-2); this.keep(); } });
    if (ncNow() - this.c.last_visit > 1800) { this.c.visits += 1; }                       // a visit is a return after half an hour
    this.c.last_visit = ncNow(); this.keep();
  }
  private gone = false;
  keep(): void { if (!this.gone) keepValue(NC_KEY, JSON.stringify(this.c)); }
  /** The device is given to someone else: nothing of the person stays here or is written again by this page. */
  forget(): void { this.gone = true; keepValue(NC_KEY, null); this.c = loadNotice(); }
  /** Whether this device was weak today (catalog/lite.v1.json, worked out here and never sent); three such days in a row offer the other LynkOmni once. */
  dayWas(weak: boolean, installed: "full" | "lite"): "full" | "lite" | null {
    const day = Math.floor(ncNow() / 86400); this.c.weak = [...this.c.weak.filter(([d]) => d !== day), [day, weak] as [number, boolean]].slice(-NOTICE_OUT.install.switch.days); this.keep();
    return this.c.weak[0]![0] === day - NOTICE_OUT.install.switch.days + 1 ? switchOffer(installed, this.c.weak.map(([, w]) => w)) : null;
  }
  /** The install card for this device now, asked through the one desk so it never stands beside another question. */
  installNow(weak: string | null, canPrompt: boolean, f: { ordered?: boolean; reading?: boolean; shared?: boolean; role?: string; opened?: boolean; screen?: string | null; busy?: Busy | null } = {}): InstallOffer | null {
    const b = browserHere();
    this.offer = installOffer(browserKind(b), weak, canPrompt, b.standalone, ncNow(), { visits: this.c.visits, said: this.c.said["install_card"] ?? [], ...f });
    return this.offer && this.desk.ask("install_card", { screen: f.screen ?? null, busy: f.busy ?? null, opened: f.opened ?? false }) ? this.offer : null;
  }
  actInstall(what: string): boolean {
    if (what === "notnow") { this.desk.notNow("install_card"); this.offer = null; }
    else if (what === "other") this.other = !this.other;
    else if (what === "install") { this.desk.closed("install_card"); void this.i.install?.().then(() => this.i.redraw()); return true; }
    this.i.redraw(); return true;
  }
}

/** The install card: the device decides which LynkOmni fits, the other one is one tap away. qr: drawn by the page, for a computer. */
export function installCardHtml(h: InstallHost, offer: InstallOffer, t: T, o: { qr?: string } = {}): string {
  const app = h.other ? offer.other : offer.app, lite = app === "lite";
  const steps = offer.way === "share" ? `<ol class="nx-steps"><li>${ncEsc(t("nx_i_share_1"))}</li><li>${ncEsc(t("nx_i_share_2"))}</li></ol>` : offer.way === "dock" ? `<p>${ncEsc(t("nx_i_dock"))}</p>` : offer.way === "qr" ? `<p>${ncEsc(t("nx_i_qr"))}</p>${o.qr ? `<div class="nx-qr">${o.qr}</div>` : ""}` : offer.way === "menu" ? `<p>${ncEsc(t("nx_i_menu"))}</p>` : "";
  return `<section class="nx-card" role="dialog" aria-label="${ncEsc(t(lite ? "nx_i_lite" : "nx_i_full"))}"><h2>${ncEsc(lite ? t("nx_i_lite") : t("nx_i_full"))}</h2><p>${ncEsc(lite ? t("nx_i_small") : t("nx_i_gain"))}</p>${steps}
    <div class="nx-row">${offer.way === "button" ? `<button type="button" class="nx-btn" data-act="nc:install:${app}">${ncEsc(t("nx_i_install"))}</button>` : ""}<button type="button" class="nx-btn" data-act="nc:notnow">${ncEsc(t("nx_i_not_now"))}</button><button type="button" class="nx-btn" data-act="nc:other">${ncEsc(lite ? t("nx_i_take_full") : t("nx_i_take_lite"))}</button></div></section>`;
}
/** Later, once: the other LynkOmni when the device has changed (points 59 and 60); nothing is lost. */
export const switchCardHtml = (to: "full" | "lite", t: T): string => `<section class="nx-card"><p>${ncEsc(to === "lite" ? t("nx_i_to_lite") : t("nx_i_to_full"))}</p><div class="nx-row"><button type="button" class="nx-btn" data-act="nc:switch:${to}">${ncEsc(t("nx_i_change"))}</button><button type="button" class="nx-btn" data-act="nc:notnow">${ncEsc(t("nx_i_not_now"))}</button></div></section>`;
/** LynkOmni is on this device. open: the act that leads to the app, where Set up this device stands (point 142). */
export const installedHtml = (t: T, open = ""): string => `<p role="status">${ncEsc(t("nx_i_have"))}</p>${open ? `<div class="nx-row"><button type="button" class="nx-btn" data-act="${ncEsc(open)}">${ncEsc(t("nx_d_set"))}</button></div>` : ""}`;
