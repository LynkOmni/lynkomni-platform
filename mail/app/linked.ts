/** The days of the business's other services as they stand in the calendar: a row like an event, and the small card behind it. Only in the app that is sold. */
import { esc } from "./app.js"; import type { Word } from "./words.js"; import { DAY, dayText, longDay, myZone, timeText, wallOf, type Say } from "./dates.js"; import type { Seen } from "./event.js"; import type { DayKind, LinkedDay, LinkedDays } from "../src/linked.js";
export type { LinkedDays } from "../src/linked.js";
/** The home of these rows, beside the mailboxes. */
export const LINKS = "links";
const plain = (s: string): string => { const x = document.createElement("textarea"); x.innerHTML = s; return x.value; };
/** What the business shares, by the name of the kind. */
export const linkedName = (k: DayKind, t: Say): string => t(`oz_all_${k}` as Word);
/** One day in words, not yet safe for a page. */
export const linkedTitle = (d: LinkedDay, t: Say): string => d.kind === "leave" && d.title ? plain(t("oz_leave_x", { x: esc(d.title) })) : d.title || plain(t(`oz_${d.kind}${d.number && (d.kind === "invoice_due" || d.kind === "promise_to_pay") ? "_x" : ""}` as Word, { x: esc(d.number) }));
export function linkedRow(d: LinkedDay, k: number, t: Say): Seen {
  const day = d.at === null; return { id: "", cal: d.kind, uid: String(k), at: null, title: linkedTitle(d, t), place: "", link: "", day, start: day ? d.day : d.at!, end: day ? d.until + DAY : d.end!, wall: day ? d.day : wallOf(d.at!, myZone()), zone: "", repeats: false, odd: false, by: null, guests: 0, mine: "", state: "fixed", free: false, secret: false, remind: [], family: "", home: LINKS, may: "see" };
}
export function linkedCard(d: LinkedDay, t: Say, i: (name: string) => string): string {
  const when = d.at !== null ? `${longDay(d.day)}, ${timeText(d.at)} – ${timeText(d.end!)}` : d.until > d.day ? `${dayText(d.day)} – ${dayText(d.until)}` : longDay(d.day);
  return `<div class="menu lkcard" role="dialog" aria-label="${esc(linkedTitle(d, t))}"><b>${esc(linkedTitle(d, t))}</b><p>${when}${d.kind === "task" && d.number ? `<br><bdi class="no" dir="ltr">${esc(d.number)}</bdi>` : ""}</p><p class="hint">${t("oz_from", { x: linkedName(d.kind, t) })}</p>${d.link ? `<button type="button" class="btn main" data-act="mk_see" data-v="${esc(d.link)}">${i("chevron-right")}${t("oz_open")}</button>` : ""}</div>`;
}
