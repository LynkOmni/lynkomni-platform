/** LIVE ALERTS (owner, 24 December 2026; catalog/alerts.v1.json): the one part that draws an alert about real life, on every screen.
 *  An alert never says Error or Warning: those belong to the app's own messages (ts/src/errorbox.ts). Red is an edge and a label for
 *  "now" only; the rest of the card is a normal card. Every level has its own shape and word, never colour alone. The card says who or
 *  what, how long, who is called, and offers I'm going, I need help, Pass to someone else and Done. Words in web/alerts (prefix al_),
 *  styles web/shell/alerts.css. Who may do what, and who is called, comes only from ts/src/alerts.ts. */
import { ringFor, stopSound } from "./soundplay.js";
import { alertLevel, alertSound, type AlertLevel, type AlertState, type AlertWord } from "./alerts.js";

type T = (k: string, v?: Record<string, string | number>) => string;
const alEsc = (v: string): string => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** The shape per level: a filled octagon, a clock, a diamond and an i, clear in black and white too. */
const AL_MARK: Record<AlertLevel, string> = {
  urgent: '<svg class="al-sign" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.1 1h5.8L15 5.1v5.8L10.9 15H5.1L1 10.9V5.1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 4.4v4.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="11.4" r="1.1" fill="currentColor"/></svg>',
  due: '<svg class="al-sign" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 4v4.2l2.6 1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  care: '<svg class="al-sign" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1l7 7-7 7-7-7z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 4.8v3.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="10.9" r="0.9" fill="currentColor"/></svg>',
  note: '<svg class="al-sign" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.4" y="1.4" width="13.2" height="13.2" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 7.2v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="4.9" r="0.9" fill="currentColor"/></svg>',
};
export const alertWord = (t: T, w: AlertWord): string => t(w === "sos" ? "al_sos" : w === "urgent" ? "al_urgent" : w === "overdue" ? "al_overdue" : w === "check_due" ? "al_check_due" : w === "please_check" ? "al_please_check" : w === "allergy" ? "al_allergy" : w === "take_care" ? "al_take_care" : "al_note");
/** The label alone, for a row in a list; `own`: the exact thing, where a plain word for it exists ("Late doses: 2", "May fall"). */
export const alertTagHtml = (t: T, w: AlertWord, own?: string): string => `<span class="al-tag al-${alertLevel(w)}">${AL_MARK[alertLevel(w)]}<span>${alEsc(own ?? alertWord(t, w))}</span></span>`;

export interface AlertAct { label: string; act: string; main?: boolean }
const alBtn = (a: AlertAct): string => `<button type="button" class="${a.main ? "primary" : "secondary"} al-act" data-act="${alEsc(a.act)}">${alEsc(a.label)}</button>`;
const alActs = (l: readonly (AlertAct | false | undefined)[]): string => { const all = l.filter((x): x is AlertAct => !!x); return all.length ? `<div class="al-acts">${all.map(alBtn).join("")}</div>` : ""; };

/** Something to know or to look at, in one line: an allergy, a sample that cannot be used, a boat off its way. */
export interface AlertNote { word: AlertWord; text: string; how?: string; acts?: readonly AlertAct[]; id?: string; cls?: string }
export function alertNoteHtml(t: T, n: AlertNote): string {
  const l = alertLevel(n.word);
  return `<div class="al al-l-${l}${n.cls ? ` ${alEsc(n.cls)}` : ""}" data-alert="${n.word}"${n.id ? ` id="${alEsc(n.id)}"` : ""} role="${l === "urgent" ? "alert" : "status"}"><p class="al-line">${alertTagHtml(t, n.word)} <strong>${alEsc(n.text)}</strong></p>${n.how ? `<p class="al-sub">${alEsc(n.how)}</p>` : ""}${alActs(n.acts ?? [])}</div>`;
}

export interface AlertCard {
  id: string; word: AlertWord;
  /** Who or what, and why, in one sentence. */
  text: string;
  st: AlertState;
  /** Minutes since it came. */
  minutes: number;
  me: string; name: (id: string) => string; num?: (n: number) => string;
  /** May this person answer it here? Without it the card only tells. */
  answer: boolean;
  /** May this person close what someone else took? */
  manages?: boolean;
  /** Who it can be passed to; none means it cannot be passed here. */
  people?: readonly { id: string; name: string }[];
  /** What the person is doing on the card now. */
  open?: { what: "done" | "pass"; text: string; missing?: boolean } | null;
  when?: (t: number) => string;
  more?: readonly string[]; extra?: readonly AlertAct[]; practice?: boolean;
}
/** The state in words, for a card or a row: who is called, who is on the way, or who did what. */
export function alertStateText(t: T, c: Pick<AlertCard, "st" | "name" | "num" | "minutes" | "when">): string {
  const s = c.st, n = (x: number): string => (c.num ?? String)(x);
  if (s.done) return `${t("al_done", { name: c.name(s.done.by) })}${c.when ? ` · ${c.when(s.done.t)}` : ""} · ${s.done.text}`;
  const wait = t("al_waiting", { n: n(c.minutes) });
  if (s.state === "going") return [wait, t("al_going", { name: c.name(s.who!) }), s.again ? t("al_again", { name: c.name(s.who!) }) : "", s.help ? t("al_help", { name: c.name(s.who!) }) : "", s.to ? t("al_passing", { name: c.name(s.to) }) : ""].filter(Boolean).join(" · ");
  return [wait, s.call.length > 1 ? t("al_calling_all") : s.call.length ? t("al_calling", { name: c.name(s.call[0]!) }) : ""].filter(Boolean).join(" · ");
}
/** One alert. Its buttons are "al:<step>:<id>", handled by the screen (alertRead); its box is data-field "al_text". */
export function alertCardHtml(t: T, c: AlertCard): string {
  const l = alertLevel(c.word), s = c.st, mine = s.who === c.me && s.state === "going", id = alEsc(c.id), done = s.state === "done";
  const seen = !done && s.seen.length ? `<p class="al-sub">${alEsc(t("al_seen", { name: s.seen.map(c.name).join(", ") }))}</p>` : "";
  let acts = "";
  if (c.answer && !done) {
    if (c.open?.what === "done") acts = `<label class="field al-field" for="al_text_${id}"><span>${alEsc(t("al_done_what"))}</span><input id="al_text_${id}" data-field="al_text" value="${alEsc(c.open.text)}" placeholder="${alEsc(t("al_done_hint"))}" maxlength="300" autocomplete="off"${c.open.missing ? ` aria-invalid="true" aria-describedby="al_need_${id}"` : ""}></label>${c.open.missing ? `<p class="al-sub al-need" id="al_need_${id}">${alEsc(t("al_need_note"))}</p>` : ""}${alActs([{ label: t("al_done_act"), act: `al:save:${c.id}`, main: true }, { label: t("back"), act: `al:shut:${c.id}` }])}`;
    else if (c.open?.what === "pass") acts = `${alActs((c.people ?? []).filter((p) => p.id !== c.me).map((p) => ({ label: p.name, act: `al:to:${c.id}:${p.id}` })))}${alActs([{ label: t("back"), act: `al:shut:${c.id}` }])}`;
    else acts = alActs([
      s.to === c.me && { label: t("al_accept_act"), act: `al:accept:${c.id}`, main: true },
      s.who !== c.me && s.to !== c.me && !s.helpers.includes(c.me) && { label: t("al_going_act"), act: `al:going:${c.id}`, main: s.who === null || s.help },
      mine && s.again && { label: t("al_still_act"), act: `al:going:${c.id}`, main: true },
      (mine || (c.manages && s.who !== null)) && { label: t("al_done_act"), act: `al:done:${c.id}`, main: mine && !s.again },
      mine && !s.help && { label: t("al_help_act"), act: `al:help:${c.id}` },
      mine && !s.to && !!c.people?.some((p) => p.id !== c.me) && { label: t("al_pass_act"), act: `al:pass:${c.id}` },
      ...(c.extra ?? []),
    ]);
  }
  return `<section class="al al-card al-l-${done ? "calm" : l}${s.state === "going" && !s.again && !s.help ? " al-held" : ""}" data-alert="${c.word}" data-alert-state="${s.state}" role="${l === "urgent" && s.state === "open" ? "alert" : "status"}">`
    + `<p class="al-line">${alertTagHtml(t, c.word)}${c.practice ? ` <span class="al-tag al-note">${alEsc(t("al_practice"))}</span>` : ""} <strong>${alEsc(c.text)}</strong></p>`
    + `<p class="al-sub">${alEsc(alertStateText(t, c))}</p>${(c.more ?? []).map((x) => `<p class="al-sub">${alEsc(x)}</p>`).join("")}${seen}${acts}</section>`;
}
/** The cards in their order (alertOrder); two or more urgent ones say so above them. */
export const alertListHtml = (t: T, cards: readonly AlertCard[], num: (n: number) => string = String): string => { const n = cards.filter((c) => alertLevel(c.word) === "urgent" && c.st.state !== "done").length; return cards.length ? `<div class="al-stack">${n > 1 ? `<p class="al-count">${alEsc(t("al_count", { n: num(n) }))}</p>` : ""}${cards.map((c) => alertCardHtml(t, c)).join("")}</div>` : ""; };
/** "al:to:7:noa" as its parts; null when the button is not an alert's. */
export function alertRead(a: string): { what: string; id: string; to: string } | null { const m = /^al:([a-z]+):(.+?)(?::([^:]+))?$/.exec(a); if (!m) return null; return m[1] === "to" ? { what: "to", id: m[2]!, to: m[3] ?? "" } : { what: m[1]!, id: a.slice(4 + m[1]!.length), to: "" }; }

/** When a device sounds: an urgent alert that nobody has taken, when it comes and again at each call; softer ones once, never at night. */
export class AlertBell {
  private rang = new Map<string, number>(); private loud = false;
  due(all: readonly { id: string; word: AlertWord; st: AlertState }[], o: { night?: boolean; silent?: boolean } = {}): "critical" | "normal" | null {
    let out: "critical" | "normal" | null = null;
    const live = all.filter((a) => a.st.state === "open" || (a.st.state === "going" && a.st.call.length));
    for (const id of [...this.rang.keys()]) if (!live.some((a) => a.id === id)) this.rang.delete(id);
    if (this.rang.size === 0 && this.loud) { this.loud = false; stopSound(); }   // somebody took it: a sound that goes on stops at once
    for (const a of live) {
      const s = alertSound(a.word, o), turn = a.st.state === "going" ? -1 : a.st.calls, was = this.rang.get(a.id);
      if (!s) continue;
      if (was === undefined || (s === "critical" && was !== turn)) { this.rang.set(a.id, turn); if (s === "critical" || !out) out = s; }
    }
    if (out === "critical") this.loud = true;
    return out;
  }
}
/** Rings an alert: the sound the person chose for this group (ts/src/soundplay.ts), else the tones handed in (ts/src/notify.ts
 *  feelFor) as the spare. A device with no sound still shows everything in words. */
export function alertRing(tones: readonly (readonly [number, number])[], gain: number, group = "danger"): void { if (tones.length) ringFor(group, () => alertTones(tones, gain)); }
function alertTones(tones: readonly (readonly [number, number])[], gain: number): void {
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return;
    const ac = new AC(), out = ac.createGain(); out.gain.value = gain; out.connect(ac.destination);
    let at = ac.currentTime;
    for (const [f, ms] of tones) { if (f) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(out); o.start(at); o.stop(at + ms / 1000); } at += ms / 1000; }
    window.setTimeout(() => { void ac.close(); }, (at - ac.currentTime) * 1000 + 200);
  } catch { /* no sound on this device */ }
}

/** One urgent message on a whole wall screen that nobody taps: what is happening, what to do now, and the ways to go (an icon with each). */
export const alertWallHtml = (n: { text: string; how: string; ways?: readonly { icon: string; text: string }[] }): string => `<section class="al-wall" role="alert"><h2>${AL_MARK.urgent}<span>${alEsc(n.text)}</span></h2><p>${alEsc(n.how)}</p>${n.ways?.length ? `<ul data-order="fixed" data-why="safety">${n.ways.map((w) => `<li>${w.icon}<span>${alEsc(w.text)}</span></li>`).join("")}</ul>` : ""}</section>`;
