/** LIVE ALERTS (owner, 24 December 2026; register catalog/alerts.v1.json): the rules for every alert about real life, for every
 *  service. The port of core/alerts.py; contract/vectors/alerts.v1.json proves both give the same answers. An alert's state comes only
 *  from what was written down: looking never closes it, taking it stops the calls, silence starts them again, done needs a note. */
import { ALERT_REG } from "./alerts.generated.js";

export type AlertLevel = keyof typeof ALERT_REG.levels;
export type AlertWord = keyof typeof ALERT_REG.words;
export type AlertDo = "raised" | "seen" | "going" | "help" | "pass" | "accept" | "note" | "safe" | "done";
export interface AlertStep { t: number; by: string; what: AlertDo; to?: string; text?: string }
/** step: the wait between two calls; each: calls to one person before the next; round: start again after the last; quiet: silence after "I'm going". */
export interface AlertRule { step: number; each: number; round: boolean; quiet: number }
export interface AlertState { state: "open" | "going" | "done"; opened: number | null; waited: number; calls: number; call: string[]; who: string | null; to: string | null; helpers: string[]; seen: string[]; again: boolean; help: boolean; safe: boolean; done: { by: string; t: number; text: string } | null }
export interface AlertItem { id: string; about: string; word: AlertWord; opened: number }

export const alertLevel = (w: AlertWord): AlertLevel => ALERT_REG.words[w];
/** The waits of a level. A place's own times count only where they are shorter. */
export function alertCalling(l: "urgent" | "due", own: { step?: number; quiet?: number } = {}): AlertRule {
  const b = ALERT_REG.calling[l], less = (a: number, x: number | undefined): number => (x !== undefined && Number.isSafeInteger(x) && x > 0 ? Math.min(a, x) : a);
  return { step: less(b.step, own.step), each: b.each, round: b.round, quiet: less(b.quiet, own.quiet) };
}

export function alertState(rule: AlertRule, steps: readonly AlertStep[], line: readonly string[], now: number, everyone = false): AlertState {
  const o: AlertState = { state: "open", opened: null, waited: 0, calls: 0, call: [], who: null, to: null, helpers: [], seen: [], again: false, help: false, safe: false, done: null };
  let since = 0, held = 0;
  for (const s of steps) {
    if (s.what === "raised") { o.opened ??= s.t; if (o.who === null) since = s.t; }
    else if (s.what === "seen") { if (!o.seen.includes(s.by)) o.seen.push(s.by); }
    else if (s.what === "going") {
      if (o.who === null || (s.by !== o.who && s.t - held >= 2 * rule.quiet)) { o.who = s.by; o.to = null; o.help = false; held = s.t; }   // nobody has it, or whoever had it went silent
      else if (s.by === o.who) held = s.t;
      else if (!o.helpers.includes(s.by)) { o.helpers.push(s.by); o.help = false; }
    }
    else if (s.what === "help") { if (s.by === o.who) { o.help = true; held = s.t; } }
    else if (s.what === "pass") { if (s.by === o.who && s.to && s.to !== s.by) o.to = s.to; }
    else if (s.what === "accept") { if (s.by === o.to) { o.who = s.by; o.to = null; held = s.t; } }
    else if (s.what === "note") { if (s.by === o.who) held = s.t; }
    else if (s.what === "safe") o.safe = true;
    else if ((s.text ?? "").trim()) { o.done = { by: s.by, t: s.t, text: s.text!.trim() }; break; }
  }
  if (o.opened === null) return o;
  if (o.done) { o.state = "done"; o.waited = o.done.t - o.opened; return o; }
  o.waited = Math.max(0, now - o.opened);
  if (o.who !== null && now - held < 2 * rule.quiet) {
    o.state = "going"; o.again = now - held >= rule.quiet;
    o.call = [...new Set([...(o.again ? [o.who] : []), ...(o.to !== null ? [o.to] : []), ...(o.help ? line.filter((p) => p !== o.who && !o.helpers.includes(p)) : [])])];
    return o;
  }
  if (o.who !== null) { since = held + 2 * rule.quiet; o.who = null; o.to = null; o.again = true; }   // taken, then silent twice as long as agreed: open again for everybody
  o.calls = Math.floor(Math.max(0, now - since) / rule.step) + 1;
  if (line.length) { const i = Math.floor((o.calls - 1) / rule.each); o.call = everyone ? [...line] : [line[rule.round ? i % line.length : Math.min(i, line.length - 1)]!]; }
  return o;
}

/** Whether a person may write a step now: "" when yes, otherwise why not. */
export function alertMay(what: AlertDo, st: AlertState, by: string, o: { text?: string; to?: string; manages?: boolean; sos?: boolean } = {}): string {
  if (st.state === "done") return "closed";
  if (what === "seen" || what === "safe" || what === "going") return "";
  if (what === "help" || what === "note") return by === st.who || (what === "note" && !!o.manages) ? "" : "not_yours";
  if (what === "pass") return by !== st.who ? "not_yours" : !o.to || o.to === by ? "no_person" : "";
  if (what === "accept") return by === st.to ? "" : "not_yours";
  if (what !== "done") return "unknown";
  if (by !== st.who && !o.manages) return "not_yours";
  if (!(o.text ?? "").trim()) return "note_missing";
  return o.sos && !st.safe && !o.manages ? "person_not_safe" : "";
}

/** The most urgent first, then the longest waiting. */
export function alertOrder<T extends AlertItem>(all: readonly T[]): T[] {
  const r = (a: T): number => ALERT_REG.levels[alertLevel(a.word)].rank * 2 + (a.word === "sos" ? 0 : 1);
  return [...all].sort((a, b) => r(a) - r(b) || a.opened - b.opened || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
/** One card for each person, vehicle or place, holding all its alerts; the most urgent one speaks for the card. */
export function alertCards<T extends AlertItem>(all: readonly T[]): { about: string; alerts: T[] }[] {
  const by = new Map<string, T[]>();
  for (const a of alertOrder(all)) by.set(a.about, [...(by.get(a.about) ?? []), a]);
  return [...by].map(([about, alerts]) => ({ about, alerts }));
}
/** What a locked phone, a wall or a public screen may show: the level's word and the place, nothing else. */
export function alertPublic(word: AlertWord, place: string): { word: AlertWord; place: string } {
  const l = alertLevel(word); return { word: l === "urgent" ? "urgent" : l === "due" ? word : "note", place };
}
/** Which priority sounds. A silent alert never sounds where it was sent; at night only the urgent ones do. */
export function alertSound(word: AlertWord, o: { night?: boolean; silent?: boolean } = {}): "critical" | "normal" | null {
  if (o.silent) return null;
  const l = alertLevel(word); return l === "urgent" ? "critical" : l === "due" && !o.night ? "normal" : null;
}
/** Kinds often not answered at the first call, the worst first, so a manager can correct them. */
export function alertOften(past: readonly { kind: string; calls: number }[]): { kind: string; came: number; late: number }[] {
  const m = new Map<string, { kind: string; came: number; late: number }>();
  for (const p of past) { const x = m.get(p.kind) ?? { kind: p.kind, came: 0, late: 0 }; x.came++; if (p.calls > 1) x.late++; m.set(p.kind, x); }
  const r = ALERT_REG.often;
  return [...m.values()].filter((x) => x.came >= r.at_least && x.late * 100 >= x.came * r.share_percent).sort((a, b) => b.late - a.late || (a.kind < b.kind ? -1 : 1));
}
