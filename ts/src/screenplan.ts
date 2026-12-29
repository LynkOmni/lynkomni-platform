/** What a fixed screen shows, which way it is held, and when it rests (build section 13, rows 73.9, 76.8 and 70.16). Rules:
 *  catalog/shared-screens.v1.json plan; the Python reference is core/shared_screens.py plan_now and plan_problems (shared cases). The owner or a
 *  manager sets it; the screen keeps it and follows it without internet. */
import { noticeHtml } from "./errorbox.js";
import { SHARED_SCREENS } from "./sharedscreens.generated.js";

const SP = SHARED_SCREENS.plan;
export type SpView = (typeof SP.views)[number];
export type SpDirection = (typeof SP.direction)[number];
export interface SpSlot { view: SpView; from: number; until: number }
export interface ScreenPlan { direction: SpDirection; view: SpView; slots: SpSlot[]; /** minutes of the day; may go past midnight */ rest: [number, number] | null; /** no customer can see this screen: said by the owner or a manager */ private?: boolean }
export const spNew = (): ScreenPlan => ({ direction: "free", view: "calls", slots: [], rest: null });
const spMinute = (m: unknown): m is number => typeof m === "number" && Number.isInteger(m) && m >= 0 && m < 1440;

export function spProblems(p: ScreenPlan): string[] {
  const out: string[] = []; if (!(SP.direction as readonly string[]).includes(p.direction)) out.push("direction"); if (!(SP.views as readonly string[]).includes(p.view)) out.push("view");
  if (p.slots.some((x) => !(SP.views as readonly string[]).includes(x.view) || !spMinute(x.from) || !(spMinute(x.until) || x.until === 1440))) out.push("slots"); else if (p.slots.some((x) => x.until <= x.from)) out.push("end");
  if (p.slots.length > SP.most) out.push("full"); if (p.rest && !(p.rest.length === 2 && spMinute(p.rest[0]) && spMinute(p.rest[1]) && p.rest[0] !== p.rest[1])) out.push("rest");
  if ([p.view, ...p.slots.map((x) => x.view)].includes("vehicles") && p.private !== true) out.push("private"); return out;
}
/** The view at this minute of the place's own day, or "rest". busy: a ticket is being called or something is due soon. */
export function spNow(p: ScreenPlan, minute: number, busy = false): SpView | "rest" {
  const r = p.rest; if (r && !busy && (r[0] < r[1] ? minute >= r[0] && minute < r[1] : minute >= r[0] || minute < r[1])) return "rest";
  const v = p.slots.find((x) => minute >= x.from && minute < x.until)?.view ?? p.view; return v === "vehicles" && p.private !== true ? "calls" : v;
}
/** The minute of the day at the place, whatever the clock of the screen says about other places. */
export const spMinuteAt = (now: number, tz: string): number => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(now).map((x) => [x.type, Number(x.value)])) as Record<string, number>; return p["hour"]! * 60 + p["minute"]!; };
/** How far the drawn device is turned from its own natural way: the plan's lock, else as it is held. In the plan, upright is always tall and
 *  sideways always wide; a wall screen is wide by nature (wide), so holding it upright means turning it. */
export const spTurn = (p: ScreenPlan, held: "upright" | "sideways" | undefined, wide = false): "upright" | "sideways" | undefined => (p.direction === "free" ? held : (p.direction === "upright") === wide ? "sideways" : "upright");

type SpT = (k: string, v?: Record<string, string | number>) => string;
const spE = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export interface SpLook { t: SpT; /** a minute of the day as the reader writes it */ time: (minute: number) => string; may: boolean }
export interface SpForm { view: SpView; from: string; until: string; why: string[] }
export const spNewForm = (): SpForm => ({ view: "board", from: "08:00", until: "12:00", why: [] });
const spWord: Record<SpView, string> = { calls: "sp_v_calls", in: "sp_in", out: "sp_out", board: "sp_board", map: "sp_map", vehicles: "sp_vehicles", check: "sp_check" }, spDir: Record<SpDirection, string> = { free: "sp_free", upright: "sp_upright", sideways: "sp_sideways" };
const spRead = (s: string): number => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s); return m ? +m[1]! * 60 + +m[2]! : -1; };
const spWrite = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** The owner's or manager's card. Acts and typed fields start with sp:. */
export function spCardHtml(p: ScreenPlan, f: SpForm, L: SpLook): string {
  const { t } = L, off = L.may ? "" : " disabled", b = (act: string, word: string, on: boolean): string => `<button type="button" data-act="sp:${act}" aria-pressed="${on}"${off}>${spE(word)}</button>`, when = (a: number, z: number): string => t("sp_when", { from: L.time(a), until: L.time(z % 1440) });
  const time = (id: string, label: string, v: string): string => `<label class="field" for="sp-${id}"><span>${spE(label)}</span><input id="sp-${id}" type="time" data-in="sp:${id}" value="${v}" placeholder="08:00"${off}></label>`;
  return `<section class="sp" data-item="screen_plan"><h2>${spE(t("sp_title"))}</h2><p><strong>${spE(t("sp_always"))}</strong></p><div class="sp-row" data-order="fixed" data-why="most_used">${SP.views.map((v) => b(`view:${v}`, t(spWord[v]), p.view === v)).join("")}</div>
    <p><strong>${spE(t("sp_other"))}</strong></p>${p.slots.length ? `<ul class="sp-slots" data-order="fixed" data-why="time_size">${p.slots.map((x, i) => `<li><span>${spE(t(spWord[x.view]))} · ${spE(when(x.from, x.until))}</span>${L.may ? `<button type="button" data-act="sp:drop:${i}">${spE(t("sp_remove"))}</button>` : ""}</li>`).join("")}</ul>` : ""}
    ${L.may && p.slots.length < SP.most ? `<div class="sp-row" data-order="fixed" data-why="most_used">${SP.views.map((v) => b(`slot:${v}`, t(spWord[v]), f.view === v)).join("")}</div><div class="sp-times">${time("from", t("sp_starts"), f.from)}${time("until", t("sp_ends"), f.until)}<button type="button" data-act="sp:add">${spE(t("sp_add"))}</button></div>${f.why.length ? noticeHtml(t, { level: "error", field: "sp-until", text: t("sp_other"), how: t(f.why.includes("private") ? "sp_vehicles_rule" : "sp_end") }) : ""}` : ""}
    ${[p.view, f.view, ...p.slots.map((x) => x.view)].includes("vehicles") ? `<p class="sub">${spE(t("sp_vehicles_rule"))}</p><div class="sp-row">${b("private", t("sp_private"), p.private === true)}</div>` : ""}
    <p><strong>${spE(t("sp_direction"))}</strong></p><div class="sp-row" data-order="fixed" data-why="most_used">${SP.direction.map((d) => b(`dir:${d}`, t(spDir[d]), p.direction === d)).join("")}</div>
    <div class="sp-row">${b("rest", t("sp_rest"), p.rest !== null)}</div>${p.rest ? `<p class="sub">${spE(when(p.rest[0], p.rest[1]))}. ${spE(t("sp_rest_help"))}</p><div class="sp-times">${time("rfrom", t("sp_starts"), spWrite(p.rest[0]))}${time("runtil", t("sp_ends"), spWrite(p.rest[1]))}</div>` : ""}</section>`;
}
/** One tap on the card. True: it was ours. */
export function spAct(a: string, p: ScreenPlan, f: SpForm, may: boolean): boolean {
  if (!a.startsWith("sp:")) return false; if (!may) return true; const [, what = "", v = ""] = a.split(":");
  if (what === "view" && (SP.views as readonly string[]).includes(v)) { p.view = v as SpView; } else if (what === "slot" && (SP.views as readonly string[]).includes(v)) f.view = v as SpView; else if (what === "dir" && (SP.direction as readonly string[]).includes(v)) p.direction = v as SpDirection;
  else if (what === "private") p.private = !p.private; else if (what === "rest") p.rest = p.rest ? null : [22 * 60, 6 * 60]; else if (what === "drop") p.slots.splice(Number(v), 1);
  else if (what === "add") { const n: ScreenPlan = { ...p, slots: [...p.slots, { view: f.view, from: spRead(f.from), until: spRead(f.until) }].sort((x, y) => x.from - y.from) }; f.why = spProblems(n); if (!f.why.length) { p.slots = n.slots; Object.assign(f, spNewForm()); } }
  return true;
}
export function spInput(k: string, v: string, p: ScreenPlan, f: SpForm): boolean {
  if (k === "sp:from") f.from = v; else if (k === "sp:until") f.until = v; else if ((k === "sp:rfrom" || k === "sp:runtil") && p.rest) { const m = spRead(v), r: [number, number] = k === "sp:rfrom" ? [m, p.rest[1]] : [p.rest[0], m]; if (m >= 0 && r[0] !== r[1]) p.rest = r; } else return false; return true;
}
/** The resting screen: dim, with the time only. It moves a little every minute, so nothing burns into the screen. */
export const spRestHtml = (clock: string, minute: number): string => `<div class="sp-rest"><span style="inset-inline-start:${10 + ((minute * 7) % 40)}%;inset-block-start:${10 + ((minute * 11) % 60)}%">${spE(clock)}</span></div>`;
