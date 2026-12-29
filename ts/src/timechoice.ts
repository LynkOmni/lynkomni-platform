/** Choosing a time instead of waiting (SUPPORT 14.5): the one part for LynkOmni's own support page and for a business's help page. The
 *  engine says which times are free and keeps the one chosen; this only shows them, day by day, in the person's own time. Nothing is held
 *  while the person looks: a time somebody else took meanwhile is said, and the list is there again. Words: prefix ohc_. Acts are
 *  <area>:time:<what>, boxes <area>:time:day and <area>:time:at. */
import { noticeHtml } from "./errorbox.js";

export interface TcState { open: boolean; day: string; at: string; gone: boolean }
export const newTcState = (): TcState => ({ open: false, day: "", at: "", gone: false });
export interface TcLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; when: (at: number) => string; /** Only the day, and only the clock, of a moment. */ day: (at: number) => string; clock: (at: number) => string }
const tcBtn = (L: TcLook, act: string, key: string, cls = "", more = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${act}"${more}>${L.esc(L.t(key))}</button>`;
/** The days that have a free time, with their times. */
export function tcDays(times: readonly number[], day: (at: number) => string): { id: string; at: number[] }[] {
  const out: { id: string; at: number[] }[] = []; for (const x of times) { const id = day(x), had = out[out.length - 1]; if (had && had.id === id) had.at.push(x); else out.push({ id, at: [x] }); } return out;
}
/** chosen: the time they have, or null. times: only asked for while the choice is open. */
export function timeChoiceHtml(L: TcLook, area: string, st: TcState, chosen: number | null, times: () => readonly number[]): string {
  const { t, esc } = L, a = (x: string): string => `${area}:time:${x}`, yours = chosen === null ? "" : `<p role="status"><strong>${esc(t("ohc_yours", { when: L.when(chosen) }))}</strong></p>`, open = ` aria-expanded="${st.open}"`;
  const head = `${yours}<div class="sup-btns">${tcBtn(L, a("pick"), chosen === null ? "ohc_pick" : "ohc_change", "", open)}${chosen === null ? "" : tcBtn(L, a("back"), "ohc_back")}</div>`; if (!st.open) return `<div class="sup-time">${head}</div>`;
  const days = tcDays(times(), L.day), on = days.find((d) => d.id === st.day) ?? days[0]; if (!on) return `<div class="sup-time">${head}${noticeHtml(t, { level: "info", text: t("ohc_none") })}</div>`;
  const now = on.at.includes(Number(st.at)) ? st.at : String(on.at[0]);
  const pick = (id: string, box: string, label: string, list: readonly { v: string; l: string }[], now: string): string => `<label class="sup-field" for="${id}"><span>${esc(t(label))}</span><select id="${id}" data-in="${a(box)}" data-order="fixed" data-why="time_size">${list.map((o) => `<option value="${esc(o.v)}"${o.v === now ? " selected" : ""}>${esc(o.l)}</option>`).join("")}</select></label>`;
  return `<div class="sup-time" data-form>${head}<p>${esc(t("ohc_rule"))}</p>${st.gone ? noticeHtml(t, { level: "warning", text: t("ohc_gone"), fix: { label: t("ohc_at"), focus: `${area}TimeAt` } }) : ""}${pick(`${area}TimeDay`, "day", "ohc_day", days.map((d) => ({ v: d.id, l: d.id })), on.id)}${pick(`${area}TimeAt`, "at", "ohc_at", on.at.map((x) => ({ v: String(x), l: L.clock(x) })), now)}<div class="sup-btns">${tcBtn(L, a(`take-${now}`), "ohc_take", "sup-primary", " data-send")}</div></div>`;
}
/** One press; true: draw again. choose and back are the engine's. */
export function timeChoiceAct(st: TcState, what: string, E: { choose: (at: number) => boolean; back: () => boolean }): boolean {
  if (what === "pick") { Object.assign(st, newTcState(), { open: !st.open }); return true; } if (what === "back") { Object.assign(st, newTcState()); return E.back(); }
  const m = /^take-(\d+)$/.exec(what); if (!m) return false; // exactly the time on the button, never another one quietly
  if (E.choose(Number(m[1]))) Object.assign(st, newTcState()); else { st.gone = true; st.at = ""; } return true;
}
export function timeChoiceInput(st: TcState, box: string, value: string): boolean { if (box === "day") { st.day = value; st.at = ""; } else if (box === "at") st.at = value; else return false; st.gone = false; return true; }
