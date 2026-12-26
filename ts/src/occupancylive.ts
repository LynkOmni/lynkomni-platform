/** How full a place is, now and over time (LynkAttend, build section 13). Rules: catalog/occupancy.v1.json; the Python reference is
 *  core/occupancy.py (contract/vectors/occupancy.v1.json, `python3 tools/occupancy_vectors.py` after a change). Only totals for each
 *  hour, never who was inside; a usual hour is shown only after enough such days; the door never stops anyone because of it. */
import { OCCUPANCY } from "./occupancy.generated.js";
import { noticeHtml } from "./errorbox.js";
import { asciiDigits } from "./codefield.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";

export type OcStay = readonly [number, number | null];
export type OcSlot = readonly [number, number, number];
export type OcHours = Record<number, number>;
export type OcDay = readonly [number, number, OcHours];
export type OcLevel = (typeof OCCUPANCY.levels)[number][0] | "over";
export interface OcSummary { days: number; week: (number | null)[][]; busiest: [number, number, number] | null; top: [number, number] | null; usual: number | null; over: number | null }

export function ocDayHours(slots: readonly OcSlot[], stays: readonly OcStay[], now: number): Map<number, [number, number]> {
  const ends = stays.map(([a, b]) => [a, b ?? Math.min(now, a + OCCUPANCY.open_hours * 3600)] as const).filter(([a, b]) => b > a), out = new Map<number, [number, number]>();
  for (const [hour, x, y] of slots) {
    if (x >= now) continue;
    let inside = 0, secs = 0; const steps: [number, number][] = [];
    for (const [a, b] of ends) {
      if (b <= x || a >= y) continue; secs += Math.max(0, Math.min(b, y, now) - Math.max(a, x)); if (a <= x) inside++; else steps.push([a, 1]); if (b < y) steps.push([b, -1]);
    }
    let most = inside; for (const [, d] of steps.sort((p, q) => p[0] - q[0] || p[1] - q[1])) { inside += d; most = Math.max(most, inside); }
    const was = out.get(hour) ?? [0, 0]; out.set(hour, [Math.max(was[0], most), was[1] + secs]);
  }
  return out;
}
const ocOpen = (h: OcHours): boolean => Object.values(h).some((v) => v > 0);
export function ocUsualWeek(days: readonly OcDay[]): (number | null)[][] {
  return Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_x, k) => {
    const v = days.filter((x) => x[1] === d && ocOpen(x[2]) && x[2][k] !== undefined).map((x) => x[2][k]!).sort((a, b) => a - b); return v.length >= OCCUPANCY.least_days ? v[Math.floor(v.length / 2)]! : null;
  }));
}
export function ocSummary(days: readonly OcDay[], room: number | null): OcSummary {
  const opened = days.filter((x) => ocOpen(x[2])), week = ocUsualWeek(opened); let busiest: OcSummary["busiest"] = null, top: OcSummary["top"] = null, over = 0;
  week.forEach((r, d) => r.forEach((v, k) => { if (v && (!busiest || v > busiest[2])) busiest = [d, k, v]; }));
  const tops = opened.map(([n, , h]) => { const v = Object.values(h), m = Math.max(...v); if (room) over += v.filter((x) => x > room).length; if (!top || m >= top[0]) top = [m, n]; return m; }).sort((a, b) => a - b);
  return { days: opened.length, week, busiest, top, usual: tops.length >= OCCUPANCY.least_days ? tops[Math.floor((tops.length * OCCUPANCY.usual_percent + 99) / 100) - 1]! : null, over: room ? over : null };
}
export function ocLevel(n: number, room: number | null): OcLevel | null {
  if (!room) return null; if (n > room) return "over"; return [...OCCUPANCY.levels].reverse().find(([, p]) => n * 100 >= p * room)![0];
}

const ocFormats = new Map<string, Intl.DateTimeFormat>();
/** How far the place's clock is from UTC at a moment, in seconds. */
function ocOffset(tz: string, at: number): number {
  let f = ocFormats.get(tz); if (!f) { f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }); ocFormats.set(tz, f); }
  const p: Record<string, number> = {}; for (const x of f.formatToParts(at * 1000)) p[x.type] = Number(x.value);
  return Date.UTC(p["year"]!, p["month"]! - 1, p["day"]!, p["hour"]!, p["minute"]!, p["second"]!) / 1000 - at;
}
export const ocDayOf = (tz: string, at: number): number => Math.floor((at + ocOffset(tz, at)) / 86_400);
/** 0 is Monday (1 January 1970 was a Thursday). */
export const ocWeekday = (day: number): number => (((day + 3) % 7) + 7) % 7;
function ocMidnight(tz: string, day: number): number { const g = day * 86_400, x = g - ocOffset(tz, g), o = ocOffset(tz, x); return g - o; }
/** The hours of one day on the place's own clock; 23 or 25 of them when the clocks change. */
export function ocSlots(tz: string, day: number): OcSlot[] {
  const out: OcSlot[] = [], end = ocMidnight(tz, day + 1); for (let x = ocMidnight(tz, day); x < end; x += 3600) out.push([Math.floor((((x + ocOffset(tz, x)) % 86_400) + 86_400) % 86_400 / 3600), x, Math.min(x + 3600, end)]); return out;
}

export interface OcPort { now: () => number; tz: () => string; stays: () => readonly OcStay[] }
export interface OcLook { t: (k: string, v?: Record<string, string | number>) => string; locale: string; dir: "ltr" | "rtl"; place: string; sample: boolean }
const ocE = (x: unknown): string => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class OcFull {
  room: number | null = null; typed: string | null = null; wrong = false; saved = false;
  private kept: { key: string; days: OcDay[] } | null = null;
  constructor(private p: OcPort) {}
  private secs(): number { return Math.floor(this.p.now() / 1000); }
  today(): number { return ocDayOf(this.p.tz(), this.secs()); }
  inside(): number { const n = this.secs(); return this.p.stays().filter(([a, b]) => a <= n && (b === null ? n - a < OCCUPANCY.open_hours * 3600 : b > n)).length; }
  hoursOf(day: number): OcHours { const s = ocSlots(this.p.tz(), day), a = s[0]![1] - OCCUPANCY.open_hours * 3600, z = s[s.length - 1]![2]; return Object.fromEntries([...ocDayHours(s, this.p.stays().filter(([i, o]) => i < z && (o === null ? i > a : o > s[0]![1])), this.secs())].map(([h, v]) => [h, v[0]])); }
  /** The days that are over, back to the number of weeks shown. */
  days(): OcDay[] {
    const t = this.today(), st = this.p.stays(), key = `${t} ${this.p.tz()} ${st.length} ${st.filter((x) => x[1] === null).length}`;
    if (this.kept?.key !== key) this.kept = { key, days: Array.from({ length: OCCUPANCY.weeks * 7 }, (_, i) => t - OCCUPANCY.weeks * 7 + i).map((d) => [d, ocWeekday(d), this.hoursOf(d)] as const) };
    return this.kept.days;
  }
  setRoom(text: string): boolean {
    const x = asciiDigits(text.trim()); this.saved = false; if (!x) { this.room = null; this.wrong = false; return this.saved = true; }
    const n = /^\d{1,6}$/.test(x) ? Number(x) : 0; this.wrong = n < 1 || n > OCCUPANCY.room_max; if (this.wrong) return false; this.room = n; return this.saved = true;
  }

  private words(L: OcLook) {
    const n = (x: number): string => new Intl.NumberFormat(L.locale).format(x), at = (o: Intl.DateTimeFormatOptions, x: number): string => new Intl.DateTimeFormat(L.locale, { timeZone: "UTC", ...o }).format(x);
    return { n, week: (d: number, w: "long" | "short" | "narrow"): string => at({ weekday: w }, (4 + d) * 86_400_000), hour: (h: number): string => at({ hour: "numeric" }, h * 3_600_000), day: (d: number): string => at({ day: "numeric", month: "short", weekday: "short" }, d * 86_400_000) };
  }
  private first(locale: string): number { const x = new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }; return ((x.getWeekInfo?.() ?? x.weekInfo)?.firstDay ?? 1) - 1; }
  private figures(L: OcLook, s: OcSummary): [string, string][] {
    const w = this.words(L), f: [string, string][] = [];
    if (s.busiest) f.push([L.t("oc_busiest"), `${w.week(s.busiest[0], "long")}, ${w.hour(s.busiest[1])}: ${w.n(s.busiest[2])}`]);
    if (s.usual !== null) f.push([L.t("oc_enough"), w.n(s.usual)]);
    if (s.top) f.push([L.t("oc_top"), `${w.n(s.top[0])} (${w.day(s.top[1])})`]);
    if (s.over !== null) f.push([L.t("oc_over_hours"), w.n(s.over)]);
    return f;
  }
  /** The usual week and today, hour by hour: the same figures for the screen, print and the spreadsheet. */
  private grid(L: OcLook, s: OcSummary): { order: number[]; hours: number[]; today: OcHours } {
    const f = this.first(L.locale), today = this.hoursOf(this.today()), order = Array.from({ length: 7 }, (_, i) => (f + i) % 7), has = Array.from({ length: 24 }, (_, h) => h).filter((h) => (today[h] ?? 0) > 0 || s.week.some((r) => (r[h] ?? 0) > 0));
    return { order, today, hours: has.length ? Array.from({ length: has[has.length - 1]! - has[0]! + 1 }, (_, i) => has[0]! + i) : [] };
  }
  doc(L: OcLook): OutDoc {
    const s = ocSummary(this.days(), this.room), g = this.grid(L, s), w = this.words(L), v = (x: number | null | undefined): string => (x === null || x === undefined ? "" : String(x));
    return { title: L.t("oc_title"), about: [L.place, w.day(this.today()), ...(L.sample ? [L.t("oc_sample")] : [])], lang: L.locale, dir: L.dir, file: `${L.t("oc_title")} ${L.place}`,
      sections: [{ heading: L.t("oc_title"), lines: [`${L.t("oc_now")}: ${w.n(this.inside())}`, ...this.figures(L, s).map(([a, b]) => `${a}: ${b}`)] },
        { heading: L.t("oc_week"), table: { head: [L.t("oc_hour"), ...g.order.map((d) => w.week(d, "long")), L.t("ppl_today")], rows: g.hours.map((h) => [w.hour(h), ...g.order.map((d) => v(s.week[d]![h])), v(g.today[h])]) } }] };
  }
  html(L: OcLook): string {
    const { t } = L, w = this.words(L), s = ocSummary(this.days(), this.room), g = this.grid(L, s), now = this.inside(), lv = ocLevel(now, this.room), most = Math.max(1, ...s.week.flat().map((x) => x ?? 0), ...Object.values(g.today));
    const cell = (x: number | null | undefined, cls = ""): string => { const l = x ? ocLevel(x, this.room) : null, tint = x ? (l === "over" ? "over" : `t${this.room ? { quiet: 1, busy: 2, nearly: 3, full: 4, over: 4 }[l!] : Math.max(1, Math.ceil((x * 4) / most))}`) : ""; return `<td class="${tint}${cls}">${x === null || x === undefined ? `<span aria-hidden="true">·</span>` : ocE(w.n(x))}${l === "over" ? `<span class="sr"> ${ocE(t("oc_l_over"))}</span>` : ""}</td>`; };
    const card = (item: string, title: string, body: string): string => `<section class="card oc-card" data-item="${item}"><h2>${ocE(title)}</h2>${body}</section>`;
    const field = `<label class="fld" for="oc-room"><span>${ocE(t("oc_room"))}</span><input id="oc-room" type="text" inputmode="numeric" autocomplete="off" aria-label="${ocE(t("oc_room"))}" data-in="oc:room" placeholder="${ocE(w.n(40))}" value="${ocE(this.typed ?? this.room ?? "")}"></label>`;
    const table = g.hours.length ? `<div class="oc-wrap"><table class="oc-grid"><caption class="sr">${ocE(t("oc_week"))}</caption><colgroup><col class="oc-h"><col span="7"><col class="oc-t"></colgroup><thead><tr><th scope="col"><span class="sr">${ocE(t("oc_hour"))}</span></th>${g.order.map((d) => `<th scope="col" aria-label="${ocE(w.week(d, "long"))}"><span class="oc-s">${ocE(w.week(d, "short"))}</span><span class="oc-n">${ocE(w.week(d, "narrow"))}</span></th>`).join("")}<th scope="col" class="now">${ocE(t("ppl_today"))}</th></tr></thead><tbody>${g.hours.map((h) => `<tr><th scope="row">${ocE(w.hour(h))}</th>${g.order.map((d) => cell(s.week[d]![h])).join("")}${cell(g.today[h], " now")}</tr>`).join("")}</tbody></table></div>` : `<p class="sub">${ocE(t("oc_few"))}</p>`;
    return card("occupancy_now", t("oc_title"), `<p class="oc-now"><span>${ocE(t("oc_now"))}</span> <strong>${ocE(this.room ? t("oc_of", { n: w.n(now), most: w.n(this.room) }) : w.n(now))}</strong>${lv ? ` <span class="oc-level ${lv}">${ocE(t(`oc_l_${lv}`))}</span>` : ""}</p>
      ${this.figures(L, s).length ? `<dl class="oc-figs">${this.figures(L, s).map(([a, b]) => `<div><dt>${ocE(a)}</dt><dd>${ocE(b)}</dd></div>`).join("")}</dl>` : ""}<p class="sub">${ocE(t("oc_total"))}</p>`)
      + card("occupancy_week", t("oc_week"), `${L.sample ? `<p class="sub">${ocE(t("oc_sample"))}</p>` : ""}<p class="sub">${ocE(t("oc_week_help", { n: w.n(OCCUPANCY.weeks), d: w.n(OCCUPANCY.least_days) }))}</p>${table}${g.hours.length ? outputsHtml((k) => t(k), ocE, "oc:out", "ghost") : ""}<p class="sub">${ocE(t("oc_open", { h: w.n(OCCUPANCY.open_hours) }))}</p>`)
      + card("occupancy_room", t("oc_room"), `<p class="sub">${ocE(t("oc_room_help"))}</p>${field}${this.wrong ? noticeHtml((k) => t(k), { level: "error", text: t("oc_e_room", { n: w.n(OCCUPANCY.room_max) }), field: "oc-room", how: t("oc_e_how") }) : ""}<div class="oc-acts"><button type="button" class="primary" data-act="oc:save" data-saves>${ocE(t("ppl_sv_save"))}</button></div>`);
  }
  act(a: string, L: () => OcLook): boolean {
    if (a === "oc:save") { if (this.setRoom(this.typed ?? String(this.room ?? ""))) this.typed = null; return true; }
    if (a.startsWith("oc:out:")) { deliverOutput(this.doc(L()), a.slice(7) as OutputKind); return true; }
    return false;
  }
  input(k: string, value: string): boolean { if (k !== "oc:room") return false; this.typed = value; return true; }
}
