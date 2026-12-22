/** Private tracking links and asking from the tracker (TRACKING UPDATE, blueprint 72.3 and 72.8; section 7 row 72.9). The rules come
 *  only from catalog/track-links.v1.json (tracklinks.generated.ts); core/track_links.py is the reference and
 *  contract/vectors/track-links.v1.json proves both agree. The page draws what may be asked with trackAsksHtml: a request is sent,
 *  then agreed or not possible, and never moves a step by itself. */
import { TRACK_LINKS } from "./tracklinks.generated.js";
import { noticeHtml } from "./errorbox.js";
import type { TrackLook } from "./trackview.js";

export type LinkRole = "buyer" | "receiver";
export type AskState = "sent" | "confirmed" | "failed";
type ActionRule = { kinds: Record<string, readonly string[] | "any">; roles: readonly string[]; input: string; default_on: boolean; always_on?: boolean };
const TL = TRACK_LINKS.actions as Record<string, ActionRule>;
const TL_DAY = 86400;
export type LinkSettings = Record<string, boolean> | null;

export function linkState(made: number, now: number, endedAt: number | null = null, stopped = false): "open" | "stopped" | "ended" {
  if (stopped) return "stopped";
  let ends = made + TRACK_LINKS.link.longest_days * TL_DAY;
  if (endedAt !== null) ends = Math.min(ends, endedAt + TRACK_LINKS.link.ends_after_end_days * TL_DAY);
  return now < ends ? "open" : "ended";
}
export function askWhyNot(action: string, kind: string, step: string | null, role: LinkRole, settings: LinkSettings, online = true, waiting: readonly string[] = []): string | null {
  const a = TL[action], steps = a?.kinds[kind];
  if (!a || !steps) return "unknown";
  if (!a.roles.includes(role)) return "role";
  if (!(a.always_on || (settings?.[action] ?? a.default_on))) return "not_taken";
  if (waiting.includes(action)) return "waiting";
  if (steps !== "any" && !steps.includes(step ?? "")) return "too_late";
  return online ? null : "offline";
}
export const askOffered = (kind: string, step: string | null, role: LinkRole, settings: LinkSettings, waiting: readonly string[] = []): string[] =>
  Object.keys(TL).filter((a) => { const w = askWhyNot(a, kind, step, role, settings, true, waiting); return w === null || w === "waiting"; });
export function askChoiceProblem(action: string, choice: string | null): string | null {
  const kind = TL[action]!.input, c = (choice ?? "").trim();
  if (kind === "time") {
    const i = c.indexOf(":"), day = i < 0 ? c : c.slice(0, i), part = i < 0 ? "" : c.slice(i + 1);
    const days = Array.from({ length: TRACK_LINKS.days_ahead }, (_, n) => String(n + 1));
    return days.includes(day) && (TRACK_LINKS.day_parts as readonly string[]).includes(part) ? null : "choose_time";
  }
  if (kind === "reason") return (TRACK_LINKS.reasons as readonly string[]).includes(c) ? null : "choose_reason";
  if (kind === "sure") return c === "yes" ? null : "not_sure";
  if (kind === "place" && [...c].length > TRACK_LINKS.place_max) return "too_long";
  return c ? null : kind === "place" ? "type_place" : "choose_point";
}

/** The code of a private link is after the # of the address: read once, then taken out so it is never copied, kept or sent on. */
export function takeCode(win: { location: { hash: string; pathname: string; search: string }; history: { replaceState: (d: unknown, u: string, url: string) => void } }): string | null {
  const code = win.location.hash.replace(/^#/, "");
  if (!/^[A-Za-z0-9_-]{32}$/.test(code)) return null;
  win.history.replaceState(null, "", win.location.pathname + win.location.search);
  return code;
}

export interface AskLook extends TrackLook {
  btn: { primary: string; secondary: string };
  /** a day some days from now, as the reader writes it */
  day: (ahead: number) => string;
  /** the pickup points the business offers: their own names */
  points: readonly { id: string; name: string }[];
  online: boolean;
}
export interface AskDraft { open: string | null; place: string; tried: string | null }
const TL_ICON: Record<string, string> = { new_time: "ui-info", place: "ui-home", pickup: "ui-grid", cancel: "ui-warning", problem: "ui-warning" };

function inputHtml(action: string, d: AskDraft, o: AskLook): string {
  const e = o.esc, kind = TL[action]!.input, off = o.online ? "" : " disabled";
  const pick = (c: string, label: string): string => `<button type="button" class="${o.btn.secondary}" data-act="ask:send:${e(action)}:${e(c)}"${off}>${e(label)}</button>`;
  if (kind === "time") return Array.from({ length: TRACK_LINKS.days_ahead }, (_, i) => i + 1).map((n) => `<fieldset class="tl-day"><legend>${e(o.day(n))}</legend><div class="tl-picks" data-order="fixed" data-why="time_size">${TRACK_LINKS.day_parts.map((p) => pick(`${n}:${p}`, o.t(`tl_${p}`))).join("")}</div></fieldset>`).join("");
  if (kind === "reason") return `<div class="tl-picks" data-order="fixed" data-why="most_used">${TRACK_LINKS.reasons.map((r) => pick(r, o.t(`tl_r_${r}`))).join("")}</div>`;
  if (kind === "point") return `<div class="tl-picks" data-order="alpha" data-menu="track:points">${o.points.map((p) => pick(p.id, p.name)).join("")}</div>`;
  if (kind === "sure") return `<p class="trk-sub">${e(o.t("tl_cancel_note"))}</p><div class="tl-picks" data-order="fixed" data-why="safety"><button type="button" class="${o.btn.primary}" data-act="ask:open:">${e(o.t("tl_keep"))}</button>${pick("yes", o.t("tl_cancel"))}</div>`;
  const wrong = d.tried ? askChoiceProblem(action, d.tried) : null;
  return `<div class="tl-place"><label for="tlPlace">${e(o.t("tl_place"))}</label><input id="tlPlace" type="text" maxlength="${TRACK_LINKS.place_max}" autocomplete="street-address" value="${e(d.place)}" placeholder="${e(o.t("tl_place_hint"))}">${wrong ? noticeHtml(o.t, { level: "error", text: o.t("tl_place_empty"), field: "tlPlace", how: o.t("fd_type_again") }) : ""}<button type="button" class="${o.btn.primary}" data-act="ask:place"${off}>${e(o.t("tl_send"))}</button></div>`;
}
/** What the person following the item may ask for now, each opening to its choice, with the answer beside it once asked. */
export function trackAsksHtml(can: readonly string[], asked: readonly { action: string; state: AskState }[], d: AskDraft, o: AskLook): string {
  const last = new Map(asked.map((a) => [a.action, a.state]));
  const show = Object.keys(TL).filter((a) => can.includes(a) || last.has(a));
  if (!show.length) return "";
  const rows = show.map((a) => {
    const st = last.get(a), open = d.open === a && st !== "sent" && can.includes(a), id = `tl-${a}`;
    const line = st ? `<p class="tl-answer" role="status">${o.chip(st)}<span>${o.esc(o.t(st === "sent" ? "tl_waiting" : st === "confirmed" ? "tl_agreed" : "tl_refused"))}</span></p>` : "";
    const head = st === "sent" || !can.includes(a) ? `<span class="tl-name">${o.icon(TL_ICON[a] ?? "ui-info")}<span>${o.esc(o.t(`tl_${a}`))}</span></span>`
      : `<button type="button" class="tl-open" data-act="ask:open:${o.esc(a)}" aria-expanded="${open}" aria-controls="${id}">${o.icon(TL_ICON[a] ?? "ui-info")}<span>${o.esc(o.t(`tl_${a}`))}</span></button>`;
    return `<li class="tl-row">${head}${line}<div id="${id}"${open ? "" : " hidden"}>${open ? inputHtml(a, d, o) : ""}</div></li>`;
  }).join("");
  return `<section class="tl" aria-labelledby="tl-h"><h2 id="tl-h">${o.esc(o.t("tl_title"))}</h2><ul class="tl-list" role="list" data-order="fixed" data-why="most_used">${rows}</ul>${o.online ? "" : `<p class="trk-empty" role="status">${o.icon("ui-offline")}<span>${o.esc(o.t("fd_go_online"))}</span></p>`}</section>`;
}

// ---- the business's side: what customers asked, its answer, and which requests it takes ------------------------------------
export interface AskRow { id: string; kind: string; record: string; action: string; choice: string }
export interface DeskLook extends TrackLook {
  btn: { primary: string; secondary: string };
  /** the item's name on the business's own screen (an order number, say) */
  name: (kind: string, record: string) => string;
  day: (ahead: number) => string;
  /** a pickup point's own name, and a new delivery place read from the vault for the person who will deliver */
  point: (id: string) => string;
  place: (ref: string) => string;
  /** only the owner or a manager chooses what the business takes */
  mayChange: boolean;
  online: boolean;
}
/** What was chosen, in words: the day and part of the day, the pickup point, the new place or the reason. */
export function askChoiceText(r: AskRow, o: DeskLook): string {
  const kind = TL[r.action]?.input;
  if (kind === "time") { const i = r.choice.indexOf(":"); return `${o.day(Number(r.choice.slice(0, i)))} · ${o.t(`tl_${r.choice.slice(i + 1)}`)}`; }
  if (kind === "reason") return o.t(`tl_r_${r.choice}`);
  if (kind === "point") return o.point(r.choice);
  if (kind === "place") return o.place(r.choice);
  return "";
}
/** The requests nobody has answered yet, oldest first, each with Accept and Decline. The answer tells the customer; the change
 *  itself (a new time on the delivery, a cancelled order) is made as usual and moves the tracker by its own event. */
export function trackRequestsHtml(rows: readonly AskRow[], o: DeskLook): string {
  const e = o.esc, off = o.online ? "" : " disabled";
  const list = rows.length ? `<ul class="tl-list tl-desk" role="list" data-order="fixed" data-why="time_size">${rows.map((r) => {
    const what = askChoiceText(r, o);
    return `<li class="tl-ask"><span class="tl-main"><span class="trk-nm">${e(o.name(r.kind, r.record))}</span><span class="trk-sub">${e(o.t(`tl_${r.action}`))}</span>${what ? `<span class="tl-what">${TL[r.action]?.input === "place" ? `<span class="trk-sub">${e(o.t("tl_new_place"))}</span> ` : ""}${e(what)}</span>` : ""}</span>
      <span class="tl-picks" data-order="fixed" data-why="safety"><button type="button" class="${o.btn.secondary}" data-act="tlk:answer:${e(r.id)}:no" data-wait${off}>${e(o.t("tl_decline"))}</button><button type="button" class="${o.btn.primary}" data-act="tlk:answer:${e(r.id)}:yes" data-wait${off}>${e(o.t("tl_accept"))}</button></span></li>`;
  }).join("")}</ul><p class="trk-sub">${e(o.t("tl_answer_note"))}</p>` : `<p class="trk-empty">${o.icon("ui-check")}<span>${e(o.t("tl_asked_none"))}</span></p>`;
  return `<section class="trk-panel" aria-labelledby="tl-asked-h"><h2 id="tl-asked-h">${e(o.t("tl_asked_title"))}</h2>${list}${o.online ? "" : `<p class="trk-empty" role="status">${o.icon("ui-offline")}<span>${e(o.t("fd_go_online"))}</span></p>`}</section>`;
}
/** Which requests the business takes: a switch for each, Report a problem always on. */
export function trackTakeHtml(settings: LinkSettings, o: DeskLook): string {
  const e = o.esc;
  const rows = Object.keys(TL).map((a) => {
    const rule = TL[a]!, on = !!(rule.always_on || (settings?.[a] ?? rule.default_on)), label = o.t(`tl_${a}`);
    const sw = rule.always_on ? `<span class="trk-sub">${e(o.t("tl_always_on"))}</span>`
      : `<button type="button" class="tl-switch" role="switch" aria-checked="${on}" aria-label="${e(label)}" data-act="tlk:take:${e(a)}"${o.mayChange ? "" : ' disabled data-why="shown"'}><span class="tl-sw" aria-hidden="true"></span></button>`;
    return `<li class="tl-take" data-label="${e(label)}"><span class="tl-name">${o.icon(TL_ICON[a] ?? "ui-info")}<span>${e(label)}</span></span>${sw}</li>`;
  }).join("");
  return `<section class="trk-panel" aria-labelledby="tl-take-h"><h2 id="tl-take-h">${e(o.t("tl_take_title"))}</h2><p class="trk-sub">${e(o.t("tl_take_note"))}</p><ul class="tl-list" role="list" data-order="alpha" data-menu="track:take">${rows}</ul>${o.mayChange ? "" : `<p class="trk-sub">${e(o.t("tl_owner_only"))}</p>`}</section>`;
}
