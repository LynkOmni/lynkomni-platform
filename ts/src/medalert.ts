/** A dangerous result on any health screen (LIVE ALERTS; ts/src/alertcard.ts): one card on whatever page the person is, answered by the
 *  clinicians and only told to the others. The rules are LiveMed.dangerous and LiveMed.answer (ts/src/medcare.ts). */
import { alertListHtml, alertRead } from "./alertcard.js";
import type { AlertCard } from "./alertcard.js";
import type { LiveCheckIn, MedArrival } from "./medcheckin.js";
import type { LiveCallBacks, MedBack } from "./medcalls.js";
import type { LiveMed, MedOrder, MedR } from "./medcare.js";
import type { AlertDo } from "./alerts.js";

/** What the person is doing on a card now: writing what was done, or choosing who takes over. */
export interface MedAlertBox { id: string; what: "done" | "pass"; missing: boolean }
export interface MedAlertHost { t: (k: string, v?: Record<string, string | number>) => string; me: string; line: readonly string[]; people: readonly { id: string; name: string }[]; name: (id: string) => string; num: (n: number) => string; when: (minute: number) => string; text: (o: MedOrder) => string; typed: string; box: MedAlertBox | null }
export function medAlertCards(m: LiveMed, h: MedAlertHost): AlertCard[] {
  const orders = new Map(m.orders().map((o) => [o.id, o])), answer = m.can(h.me, "confirm");
  return m.dangerous(h.line).sort((a, b) => b.st.waited - a.st.waited).map((x) => ({ id: x.order, word: "urgent", text: h.text(orders.get(x.order)!), st: x.st, minutes: x.st.waited, me: h.me, name: h.name, num: h.num, when: h.when, answer, people: h.people.filter((p) => m.can(p.id, "confirm")), open: h.box?.id === x.order ? { what: h.box.what, text: h.typed, missing: h.box.missing } : null }));
}
/** Somebody who asked for help or has a sign of danger at the check-in screen: a number, never a name, until a person has been there. */
export function medArrivalCards(c: LiveCheckIn, h: Omit<MedAlertHost, "text">, may: (id: string) => boolean, text: (a: MedArrival) => string, more: (a: MedArrival) => string[]): AlertCard[] {
  return c.calls(h.line).map((a) => ({ id: a.number, word: a.ask === "help" ? "sos" : "urgent", text: text(a), st: a.st!, minutes: a.st!.waited, me: h.me, name: h.name, num: h.num, when: h.when, answer: may(h.me), people: h.people.filter((p) => may(p.id)), more: more(a), open: h.box?.id === a.number ? { what: h.box.what, text: h.typed, missing: h.box.missing } : null }));
}
/** Somebody on a medicine call said they feel ill (MED-31): the same card, for everybody who may call people. */
export function medCallCards(c: LiveCallBacks, h: Omit<MedAlertHost, "text">, text: (b: MedBack) => string, more: (b: MedBack) => string[]): AlertCard[] {
  return !c.may(h.me) ? [] : c.ill(h.line).map((b) => ({ id: b.id, word: "urgent", text: text(b), st: b.st, minutes: b.st.waited, me: h.me, name: h.name, num: h.num, when: h.when, answer: true, people: h.people.filter((p) => c.may(p.id)), more: more(b), open: h.box?.id === b.id ? { what: h.box.what, text: h.typed, missing: h.box.missing } : null }));
}
export const medAlertsHtml = (m: LiveMed, h: MedAlertHost): string => alertListHtml(h.t, medAlertCards(m, h), h.num);
/** Handles a card's button. null: it was not an alert's. Otherwise the box to show next, and whether something was written down. */
/** Whatever keeps the alert: a result (LiveMed) or a patient on the ward (LiveWard). */
export interface MedAnswers { answer(by: string, id: string, what: AlertDo, o?: { to?: string; text?: string }): MedR }
export function medAlertAct(m: MedAnswers, me: string, act: string, typed: string): { box: MedAlertBox | null; wrote: boolean } | null {
  const a = alertRead(act); if (!a) return null;
  if (a.what === "done" || a.what === "pass") { if (a.what === "done") m.answer(me, a.id, "seen"); return { box: { id: a.id, what: a.what, missing: false }, wrote: false }; }
  if (a.what === "shut") return { box: null, wrote: false };
  const r = a.what === "to" ? m.answer(me, a.id, "pass", { to: a.to }) : a.what === "save" ? m.answer(me, a.id, "done", { text: typed }) : m.answer(me, a.id, a.what as AlertDo);
  return r.ok ? { box: null, wrote: true } : { box: r.why === "note_missing" ? { id: a.id, what: "done", missing: true } : null, wrote: false };
}
/** A finger or the mouse is down: a button drawn anew under it would lose the tap. */
let PRESSED = false, HEARS = false;
function hearPresses(): void {
  if (HEARS) return; HEARS = true;
  document.addEventListener("pointerdown", () => { PRESSED = true; }, true);
  for (const e of ["pointerup", "pointercancel"]) document.addEventListener(e, () => window.setTimeout(() => { PRESSED = false; }), true);
}
/** A minute passes: the waiting times are drawn again, never while somebody types, has a list open or presses something, nor while the page
 *  shows where a button is. Whoever uses the keyboard stays on the same button and the same place of the page. False: ask again shortly. */
export function medMinuteDraw(screen: HTMLElement, draw: () => void): boolean {
  hearPresses(); if (PRESSED || screen.querySelector(".mo-found")) return false;
  const f = document.activeElement as HTMLElement | null, inside = !!f && f !== screen && screen.contains(f);
  if ((inside && /^(INPUT|SELECT|TEXTAREA)$/.test(f!.tagName)) || screen.querySelector('[aria-expanded="true"]')) return false;
  const act = inside ? f!.dataset["act"] ?? "" : "", same = (): HTMLElement[] => [...screen.querySelectorAll<HTMLElement>("[data-act]")].filter((x) => x.dataset["act"] === act), at = act ? same().indexOf(f!) : -1, top = screen.querySelector(".rbody")?.scrollTop ?? 0;
  draw(); const b = screen.querySelector(".rbody"); if (b && top) b.scrollTop = top;
  if (at >= 0) (same()[at] ?? same()[0])?.focus({ preventScroll: true }); return true;
}
/** Something new came in: the page follows now, or a moment later when a finger is down or somebody types, so that nothing new is lost. */
let LATER: number | null = null;
export function medDrawSoon(screen: () => HTMLElement | null, draw: () => void): void {
  const go = (): void => { LATER = null; const el = screen(); if (el && !medMinuteDraw(el, draw)) LATER = window.setTimeout(go, 300); }; if (LATER !== null) window.clearTimeout(LATER); go();
}
/** The cloud's own no. Anything else (no internet, a session that ended, too many at once) is tried again later; a failure of ours holds back only its own letter. */
export const MP_NO: ReadonlySet<string> = new Set(["role", "unknown", "reason", "state", "not_theirs", "changed", "private", "amount", "lines", "not_right", "licence", "not_connected", "another_person", "nothing", "soon", "too_big", "needs_a_yes", "not_shared", "decides_alone"]);
