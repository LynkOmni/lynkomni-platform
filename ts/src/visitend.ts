/** One visit on a screen many people use, one after another (build section 13; blueprint 83, 99 and 102). Rules:
 *  catalog/shared-screens.v1.json; the Python reference is core/shared_screens.py (contract/vectors/shared-screens.v1.json). The host says
 *  where the person is, draws html() in place of its own screen whenever it gives one, and clears its own state in end(). */
import { SHARED_SCREENS } from "./sharedscreens.generated.js";
import { forgetVisit } from "./storage.js";

export type VePlace = "start" | "visit" | "finished";
export type VeWhat = "stay" | "ask" | "end" | "welcome";
type VeT = (k: string, v?: Record<string, string | number>) => string;

export function veNow(place: VePlace, quiet: number, extra = 0, busy = false): [VeWhat, number] {
  const R = SHARED_SCREENS; if (busy) return ["stay", 0];
  if (place === "start") return [quiet >= R.welcome_after_seconds ? "welcome" : "stay", 0];
  if (place === "finished") return [quiet >= R.finished_after_seconds ? "end" : "stay", 0];
  const asked = quiet - R.ask_after_seconds - extra; if (asked < 0) return ["stay", 0];
  const left = R.answer_within_seconds - asked; return left > 0 ? ["ask", left] : ["end", 0];
}

export interface VePort {
  now: () => number;
  place: () => VePlace;
  /** True while a payment waits for the provider: the visit never ends by itself then. */
  busy: () => boolean;
  /** Seconds more before the question, where a person looks for long without a touch (reading a paper). */
  patience?: () => number;
  /** Clears everything the person typed, chose or saw, and goes back to the start. */
  end: () => void;
  draw: () => void;
}
export interface VeCard { icon: string; title: string; text: string }
export interface VeLook { t: VeT; num: (n: number) => string; icon: (id: string) => string; logo: string; touch: boolean; still: boolean; cards: readonly VeCard[] }
const veE = (x: unknown): string => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class VisitEnd {
  state: "live" | "ask" | "welcome" = "live"; left = 0; step = 0;
  private last: number; private extra = 0; private since = 0;
  /** armed: the clock runs only once a real person has touched the device (a page that is only looked at never ends by itself). */
  armed = false;
  constructor(private p: VePort) { this.last = p.now(); }
  /** A touch, a key or a scan. Gives true when the touch only woke the screen: the host then does nothing else with it. */
  touch(): boolean {
    this.last = this.p.now(); this.armed = true;
    if (this.state !== "welcome") return false; this.state = "live"; this.p.draw(); return true;
  }
  tick(): void {
    if (!this.armed) return; const quiet = Math.floor((this.p.now() - this.last) / 1000), [what, left] = veNow(this.p.place(), quiet, this.extra + (this.p.patience?.() ?? 0), this.p.busy());
    if (what === "end") { this.finish(); return; }
    if (what === "stay") { if (this.state !== "live") { this.state = "live"; this.p.draw(); } return; }
    if (what === "welcome") {
      const s = Math.floor((this.p.now() - (this.state === "welcome" ? this.since : this.p.now())) / 1000 / SHARED_SCREENS.welcome_step_seconds);
      if (this.state !== "welcome") { this.state = "welcome"; this.since = this.p.now(); this.step = 0; this.p.draw(); } else if (s !== this.step) { this.step = s; this.p.draw(); } return;
    }
    if (this.state !== "ask" || this.left !== left) { const first = this.state !== "ask"; this.state = "ask"; this.left = left; if (first) this.p.draw(); else this.count(); }
  }
  /** Only the number changes each second, so nothing is read out again and the chosen button stays chosen. */
  private count(): void { const el = typeof document === "undefined" ? null : document.querySelector("[data-ve-left]"); if (el) el.textContent = this.say(this.left); }
  private say: (n: number) => string = String;
  /** The visit is over: by the person, or by itself. */
  finish(): void { this.state = "live"; this.extra = 0; this.left = 0; forgetVisit(SHARED_SCREENS.device_keeps); this.p.end(); this.last = this.p.now(); }
  /** The review panel shows a screen at once. */
  show(what: "ask" | "welcome"): void { this.state = what; this.left = SHARED_SCREENS.answer_within_seconds; this.step = 0; this.since = this.p.now(); this.armed = false; }
  act(a: string): boolean {
    if (a === "ve:end") { this.finish(); return true; }
    if (a !== "ve:go" && a !== "ve:more" && a !== "ve:start") return false;
    if (a === "ve:more") this.extra += SHARED_SCREENS.more_time_seconds; this.state = "live"; this.last = this.p.now(); this.p.draw(); return true;
  }
  /** The screen to show in place of the host's own, or nothing. What the person typed is never under it. */
  html(L: VeLook): string {
    const { t } = L; this.say = L.num;
    if (this.state === "ask") return `<div class="ve-ask" role="alertdialog" aria-labelledby="ve-h" aria-describedby="ve-p"><h2 id="ve-h">${veE(t("ve_still"))}</h2><p id="ve-p">${veE(t("ve_clear"))}</p><p class="ve-left"><span>${veE(t("ve_left"))}</span> <strong data-ve-left aria-hidden="true">${veE(L.num(this.left))}</strong></p>
      <button type="button" class="primary" data-act="ve:go">${veE(t("ve_yes"))}</button><button type="button" class="ghost" data-act="ve:more">${veE(t("ve_more"))}</button><button type="button" class="ghost" data-act="ve:end">${veE(t("ve_end"))}</button></div>`;
    if (this.state !== "welcome") return "";
    const n = L.cards.length, shown = L.still || !n ? L.cards : [L.cards[this.step % n]!];
    return `<div class="ve-welcome">${L.logo}<h2>${veE(t("ve_welcome"))}</h2><div class="ve-cards" aria-hidden="true">${shown.map((c) => `<div class="ve-card">${L.icon(c.icon)}<strong>${veE(c.title)}</strong><span>${veE(c.text)}</span></div>`).join("")}</div>${L.still || n < 2 ? "" : `<div class="ve-dots" aria-hidden="true">${L.cards.map((_, i) => `<i class="${i === this.step % n ? "on" : ""}"></i>`).join("")}</div>`}
      <button type="button" class="primary ve-start" data-act="ve:start">${veE(t(L.touch ? "ve_touch" : "ve_press"))}</button></div>`;
  }
}
