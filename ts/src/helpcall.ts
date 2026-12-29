/** Help at the counter (LIVE ALERTS, build table 122.4): a person at a self-service screen asks the staff to come, and every counter of the
 *  shop shows one live alert until somebody has gone and written what was done. The screen keeps nobody's name: the staff see which
 *  screen it is and what the person was doing, never who they are, and asking for help is never held against anyone. It works inside the
 *  shop without the internet. The alert's rules are ts/src/alerts.ts, its card ts/src/alertcard.ts; the kinds are player_needs_help
 *  (LynkBet) and counter_help (LynkEssential) in catalog/alerts.v1.json. Words: web/alerts (prefix al_c_). */
import { alertListHtml, alertRead, type AlertCard } from "./alertcard.js";
import { alertCalling, alertMay, alertState, type AlertDo, type AlertState, type AlertStep } from "./alerts.js";

type HcT = (k: string, v?: Record<string, string | number>) => string;
export type HcAbout = "betting" | "buying";
export interface HcCall { id: string; about: HcAbout; screen: string; steps: AlertStep[] }
/** The plain word of what the person was doing (catalog/names.v1.json). */
const HC_WHAT: Record<HcAbout, string> = { betting: "nm_bet", buying: "nm_essential" };
export const HC_WORD = "please_check";
const hcEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Every call of one shop. `line`: the staff at work, in the order they are called. */
export class HelpCalls {
  readonly all: HcCall[] = []; private n = 0;
  constructor(private readonly o: { now: () => number; line: () => readonly string[]; say?: (type: string, payload: Record<string, unknown>) => void }) {}
  private call(id: string): HcCall | undefined { return this.all.find((c) => c.id === id); }
  state(c: HcCall): AlertState { return alertState(alertCalling("due"), c.steps, this.o.line(), this.o.now()); }
  /** Asked at a screen. The same screen asking again while it waits is the same call. */
  ask(about: HcAbout, screen: string): string {
    const have = this.all.find((c) => c.screen === screen && c.about === about && this.state(c).state !== "done"); if (have) return have.id;
    const id = `h${++this.n}`; this.all.push({ id, about, screen, steps: [{ t: this.o.now(), by: "", what: "raised" }] }); this.o.say?.("CounterHelpAsked", { help_id: id, about }); return id;
  }
  /** The person did not wait, or it was solved without anyone: the call ends and says so. */
  gone(id: string, words: string): void { const c = this.call(id); if (c && this.state(c).state !== "done") { c.steps.push({ t: this.o.now(), by: "", what: "done", text: words }); this.o.say?.("CounterHelpDone", { help_id: id }); } }
  step(id: string, what: AlertDo, by: string, o: { text?: string; to?: string; manages?: boolean } = {}): string {
    const c = this.call(id); if (!c) return "closed"; const no = alertMay(what, this.state(c), by, o); if (no) return no;
    c.steps.push({ t: this.o.now(), by, what, ...(o.text ? { text: o.text } : {}), ...(o.to ? { to: o.to } : {}) }); if (what === "done") this.o.say?.("CounterHelpDone", { help_id: id }); return "";
  }
  open(about?: HcAbout): HcCall[] { return this.all.filter((c) => (!about || c.about === about) && this.state(c).state !== "done"); }
}

/** The person's side: one button, then what is happening. */
export function hcAskHtml(t: HcT, st: AlertState | null, o: { act: string; icon: string }): string {
  if (!st || st.state === "done") return `<div class="hc"><button type="button" class="ghost" data-act="${hcEsc(o.act)}">${o.icon}<span>${hcEsc(t("al_c_ask"))}</span></button></div>`;
  return `<p class="hc hc-told" role="status">${o.icon}<span>${hcEsc(t(st.state === "going" ? "al_c_coming" : "al_c_told"))}</span></p>`;
}

export interface HcStaff { id: string; name: string; manages: boolean }
/** The counter's side: the cards on top of the staff's own screen, and what their buttons do. */
export class HelpDesk {
  private doing: { id: string; what: "done" | "pass"; text: string; missing?: boolean } | null = null;
  constructor(private readonly calls: HelpCalls) {}
  html(t: HcT, me: HcStaff, people: readonly HcStaff[], about: HcAbout | undefined, now: number, num: (n: number) => string): string {
    const name = (id: string): string => people.find((p) => p.id === id)?.name ?? "";
    return alertListHtml(t, this.calls.open(about).map((c): AlertCard => { const st = this.calls.state(c);
      return { id: c.id, word: HC_WORD, text: t("al_c_at", { place: c.screen }), st, minutes: Math.floor((now - (st.opened ?? now)) / 60), me: me.id, name, num, answer: true, manages: me.manages, people, open: this.doing?.id === c.id ? this.doing : null, more: [t(HC_WHAT[c.about])] }; }), num);
  }
  /** True when the press was the card's. */
  act(a: string, me: HcStaff): boolean {
    const r = alertRead(a); if (!r || !this.calls.all.some((c) => c.id === r.id)) return false;
    if (r.what === "done" || r.what === "pass") this.doing = { id: r.id, what: r.what, text: "" };
    else if (r.what === "shut") this.doing = null;
    else if (r.what === "save") { if (this.calls.step(r.id, "done", me.id, { text: this.doing?.text ?? "", manages: me.manages }) === "note_missing") this.doing = { id: r.id, what: "done", text: "", missing: true }; else this.doing = null; }
    else if (r.what === "to") { this.calls.step(r.id, "pass", me.id, { to: r.to }); this.doing = null; }
    else this.calls.step(r.id, r.what as AlertDo, me.id);
    return true;
  }
  input(value: string): void { if (this.doing) this.doing.text = value.slice(0, 300); }
}
