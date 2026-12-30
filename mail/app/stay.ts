/** What the screens show of the mail kept on this device: the setting, and while there is no internet what waits to go out. */
import { esc } from "./app.js";
import type { KeptState } from "./kept.js";
import type { Word } from "./words.js";
type T = (w: Word, x?: Record<string, string | number>) => string;
export interface Stay { state(): KeptState; waiting(): { letters: { id: string; box: string; subject: string; to: string[] }[]; more: number }; /** False when something still waits to go out. */ choose(days: number, files?: boolean): Promise<boolean>; flush(): Promise<void> }
export const KEEP_DAYS = [0, 7, 30, 90];
export const daysName = (t: T, n: number): string => n ? t("kp_days", { n }) : t("quiet_off");
/** One line under the setting: for how long, how much, and when it was brought up to date. */
export const staySays = (t: T, s: KeptState, bytes: (n: number) => string, when: (at: number) => string): string => !s.days ? t("quiet_off") : `${daysName(t, s.days)}. ${s.last ? t("kp_has", { n: s.emails.toLocaleString(), x: bytes(s.bytes), t: when(s.last) }) : t("kp_going")}`;
export const stayPick = (t: T, i: (n: string) => string, now: number): string => `<div class="menu pickone" data-k="kept" role="menu" aria-label="${t("kp")}" data-order="fixed" data-why="time_size"><h2>${t("kp")}</h2><p class="hint">${t("kp_say")}</p>${KEEP_DAYS.map((d) => `<button type="button" role="menuitemradio" aria-checked="${d === now}" data-act="keptset" data-v="${d}">${d === now ? i("check") : `<span class="i"></span>`}<span>${daysName(t, d)}</span></button>`).join("")}</div>`;
/** Above the list, only while it means something: no internet, or something that hasn't left yet. */
export function stayNote(t: T, i: (n: string) => string, s: Stay, off: boolean): string {
  const w = s.waiting(), n = w.letters.length, on = s.state().days > 0; if (!off && !n) return ""; return `<div class="note hush stay" role="status">${i(off ? "offline" : "clock")}<span>${off ? t(on ? "kp_off" : "kp_off_none") : ""}${off && n ? " " : ""}${n ? t(n === 1 ? "kp_wait_one" : "kp_wait", { n }) : ""}</span>${n ? `<button class="btn" data-act="keptlist">${t("kp_see")}</button>` : ""}</div>`;
}
/** The emails that wait, each of which can be opened again before it leaves. */
export const stayList = (t: T, i: (n: string) => string, s: Stay): string => `<div class="menu sheet" role="dialog" aria-label="${t("kp_list")}"><h2>${t("kp_list")}</h2><p class="hint">${t("kp_list_say")}</p><ul class="whos" data-order="fixed" data-why="numbered">${s.waiting().letters.map((l) => `<li>${i("send")}<span><b>${esc(l.subject || "...")}</b><small dir="ltr">${esc(l.to.join(", "))}</small></span><button type="button" class="btn" data-act="keptback" data-v="${esc(l.id)}">${t("un_plan")}</button></li>`).join("")}</ul><div class="feet"><button type="button" class="btn main" data-act="shut" data-first>${t("done")}</button></div></div>`;
