/** The arrivals board (build section 13, rows 72.9 and 91.9): what is coming to a stop, a station, a port or a loading dock, and what is
 *  leaving it, on LynkDScreen. Rules only in catalog/arrivals-board.v1.json. The timetable, LynkMotion and the staff say what they know
 *  (AbFact); the board works everything out from that and never makes a time up. A fact may come twice or in the wrong order: the
 *  outcome is the same. Never a driver, a passenger, a number plate or a position. */
import { ARRIVALS_BOARD } from "./arriveboard.generated.js";

const AB = ARRIVALS_BOARD, ABMIN = 60_000;
export type AbWay = "in" | "out";
export interface AbTrip { id: string; way: AbWay; line: string; place: string; bay: string; planned: number; /** runs every day at this wall time (08:30); planned is then worked out for the day */ daily?: string; /** no step to get in */ ramp?: boolean }
export type AbWhat = "expected" | "here" | "not_here" | "left" | "not_left" | "cancelled" | "not_cancelled" | "bay" | "room";
/** by: a person's word stays until the next one; a worked-out time (motion) counts only while it is fresh. */
export interface AbFact { id: string; trip: string; what: AbWhat; at: number; by: "motion" | "staff"; time?: number; bay?: string; room?: "plenty" | "few" | "full" }
export type AbState = "on_time" | "late" | "here" | "cancelled" | "timetable" | "no_word" | "left";
export interface AbRow { id: string; way: AbWay; line: string; place: string; bay: string; ramp: boolean; time: number; planned: number; state: AbState; late: number; room: "plenty" | "few" | "full"; hereAt: number | null }
export interface AbView { rows: AbRow[]; page: number; pages: number; fresh: boolean; call: { row: AbRow; key: string } | null }

/** Why a trip cannot go on the board, or null. A number plate or a contact detail is refused as a line or a place name. */
export function abProblem(x: Pick<AbTrip, "line" | "place" | "bay">): "line" | "place" | "bay" | null {
  const n = (s: string): number => [...s.trim()].length, contact = (s: string): boolean => /@|:\/\//.test(s) || [...s].filter((c) => /\p{Nd}/u.test(c)).length >= 7;
  if (!n(x.line) || n(x.line) > AB.limits.line_letters || contact(x.line)) return "line";
  if (!n(x.place) || n(x.place) > AB.limits.place_letters || contact(x.place)) return "place";
  return n(x.bay) > AB.limits.bay_letters || contact(x.bay) ? "bay" : null;
}
/** The moment of a wall time (08:30) at the place, so many days from now's day there; null when it is not a time. */
export function abWall(hhmm: string, day: number, tz: string, now: number): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm); if (!m) return null;
  const there = (ms: number): number => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(ms).map((x) => [x.type, Number(x.value)])) as Record<string, number>; return Date.UTC(p["year"]!, p["month"]! - 1, p["day"]!, p["hour"]!, p["minute"]!); };
  const d = new Date(there(now)), want = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + day, Number(m[1]), Number(m[2])); let ms = want; for (let i = 0; i < 2; i++) ms += want - there(ms); return ms;
}
export class LiveArrivals {
  private trips = new Map<string, AbTrip>(); private facts = new Map<string, AbFact[]>(); private seen = new Set<string>(); private heardAt: number | null = null;
  /** The moment of a wall time at the place, so many days from today; needed for trips that run every day. */
  constructor(private wall: (hhmm: string, day: number) => number | null = () => null) {}
  heard(now: number): void { this.heardAt = Math.max(this.heardAt ?? 0, now); }
  /** Puts a trip of the timetable on the board. The same trip again only corrects it. */
  plan(x: AbTrip): boolean { if (abProblem(x) || (!this.trips.has(x.id) && this.trips.size >= AB.limits.trips)) return false; this.trips.set(x.id, { ...x, line: x.line.trim(), place: x.place.trim(), bay: x.bay.trim() }); return true; }
  take(f: AbFact, now: number): boolean {
    this.heard(now); if (this.seen.has(f.id)) return false; if (f.what === "expected" && !Number.isSafeInteger(f.time)) throw new Error("an expected time is a time");
    this.seen.add(f.id); const l = this.facts.get(f.trip) ?? []; l.push(f); l.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); this.facts.set(f.trip, l); return true;
  }
  /** One trip as it stands now; null once it is off the board. */
  row(id: string, now: number): AbRow | null {
    const y = this.trips.get(id); if (!y) return null;
    const days = y.daily ? [-1, 0, 1].flatMap((d) => this.wall(y.daily!, d) ?? []) : [], x = days.length ? { ...y, planned: days.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a)) } : y; let here: number | null = null, left: number | null = null, off = false, bay = x.bay, room: AbRow["room"] = "plenty", exp: AbFact | null = null;
    for (const f of this.facts.get(id) ?? []) {
      if (f.at > now || (days.length && f.at < x.planned - 720 * ABMIN)) continue;   // yesterday's words are not today's
      if (f.what === "expected") exp = f; else if (f.what === "here") here ??= f.at; else if (f.what === "not_here") here = null; else if (f.what === "left") left ??= f.at; else if (f.what === "not_left") left = null;
      else if (f.what === "cancelled") off = true; else if (f.what === "not_cancelled") off = false; else if (f.what === "bay" && f.bay !== undefined && !abProblem({ line: "x", place: "x", bay: f.bay })) bay = f.bay.trim(); else if (f.what === "room" && f.room) room = f.room;
    }
    const live = exp !== null && (exp.by === "staff" || now - exp.at <= AB.report_fresh_seconds * 1000), time = live ? exp!.time! : x.planned, late = Math.max(0, Math.round((time - x.planned) / ABMIN));
    const base = { id, way: x.way, line: x.line, place: x.place, bay, ramp: x.ramp === true, planned: x.planned, time, late: late >= AB.late_from_minutes ? late : 0, room, hereAt: here };
    if (left !== null) return now - left <= AB.left_shows_seconds * 1000 ? { ...base, state: "left" } : null;
    if (off) return now - x.planned <= AB.cancelled_shows_minutes * ABMIN && x.planned - now <= AB.show_minutes * ABMIN ? { ...base, time: x.planned, late: 0, state: "cancelled" } : null;
    if (here !== null) return { ...base, state: "here" };
    if (time - now > AB.show_minutes * ABMIN || now - time > AB.off_after_minutes * ABMIN) return null;
    return { ...base, state: now - time > AB.no_word_after_minutes * ABMIN ? "no_word" : live ? (base.late ? "late" : "on_time") : "timetable" };
  }
  rows(now: number, way?: AbWay): AbRow[] {
    const top = (r: AbRow): number => (r.state === "left" ? 0 : r.state === "here" ? 1 : 2);
    return [...this.trips.keys()].flatMap((id) => this.row(id, now) ?? []).filter((r) => !way || r.way === way).sort((a, b) => top(a) - top(b) || a.time - b.time || (a.line < b.line ? -1 : a.line > b.line ? 1 : a.id < b.id ? -1 : 1));
  }
  /** Until somebody speaks, the timetable alone is enough; once a source was there and falls silent, the board says so. */
  fresh(now: number): boolean { return this.heardAt === null || now - this.heardAt <= AB.silent_after_seconds * 1000; }
  view(now: number, way: AbWay | undefined, shape: "upright" | "sideways"): AbView {
    const all = this.rows(now, way), size = AB.page[shape], pages = Math.max(1, Math.ceil(all.length / size)), page = Math.floor(now / (AB.page.seconds * 1000)) % pages;
    const call = all.filter((r) => r.state === "here" && r.hereAt !== null).sort((a, b) => b.hereAt! - a.hereAt!)[0];
    return { rows: all.slice(page * size, (page + 1) * size), page, pages, fresh: this.fresh(now), call: call ? { row: call, key: `${call.id}:${call.hereAt}` } : null };
  }
  /** How the place runs, from what was really seen: the share that came in on time and the average time at the berth or stop. Nothing below
   *  figures_from arrivals, and never one ship, vehicle or company alone. */
  runs(now: number): { n: number; onTimeBp: number; stay: number | null } | null {
    const seen: { late: number; stay: number | null }[] = [];
    for (const [id, x] of this.trips) {
      if (x.way !== "in") continue; const today = x.daily ? this.wall(x.daily, 0) : x.planned; if (today === null) continue; const days = new Map<number, AbFact[]>();
      for (const y of this.facts.get(id) ?? []) if (y.at <= now) { const k = x.daily ? Math.round((y.at - today) / (1440 * ABMIN)) : 0; days.set(k, [...(days.get(k) ?? []), y]); }
      for (const [k, f] of days) {
        let here: number | null = null, left: number | null = null; const planned = x.daily ? this.wall(x.daily, k) ?? today : today;
        for (const y of f) if (y.what === "here") here ??= y.at; else if (y.what === "not_here") here = null; else if (y.what === "left") left ??= y.at; else if (y.what === "not_left") left = null;
        if (here !== null) seen.push({ late: (here - planned) / ABMIN, stay: left !== null && left >= here ? (left - here) / ABMIN : null });
      }
    }
    if (seen.length < AB.figures_from) return null; const stays = seen.flatMap((x) => x.stay ?? []);
    return { n: seen.length, onTimeBp: Math.floor((seen.filter((x) => x.late < AB.late_from_minutes).length * 20000 + seen.length) / (2 * seen.length)), stay: stays.length < AB.figures_from ? null : Math.round(stays.reduce((a, b) => a + b, 0) / stays.length) };
  }
  /** Staff say it will be later: one step more than what the board shows now. */
  later(id: string, now: number, fact: string): AbFact | null { const r = this.row(id, now); if (!r || !["on_time", "late", "timetable", "no_word"].includes(r.state)) return null; const time = r.time + AB.late_step_minutes * ABMIN; return time - r.planned > AB.late_max_minutes * ABMIN ? null : { id: fact, trip: id, what: "expected", at: now, by: "staff", time }; }
}

export type AbT = (k: string, vars?: Record<string, string | number>) => string;
export interface AbLook { t: AbT; /** language tag for minutes and "now" */ locale: string; clock: (ms: number) => string; icon: (id: string) => string; /** an example of a place name for the form */ sample?: string }
const abE = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const abMinutes = (n: number, locale: string): string => new Intl.NumberFormat(locale, { style: "unit", unit: "minute", unitDisplay: "short" }).format(n);
/** The time as people read it: minutes only while the time is known to be right, otherwise the clock. */
export function abTime(r: AbRow, now: number, L: Pick<AbLook, "locale" | "clock">): string {
  if (!["on_time", "late"].includes(r.state)) return L.clock(r.time); const m = Math.ceil((r.time - now) / ABMIN);
  return m <= 0 ? new Intl.RelativeTimeFormat(L.locale, { numeric: "auto" }).format(0, "second") : m <= AB.minutes_until ? abMinutes(m, L.locale) : L.clock(r.time);
}
export const abState = (r: AbRow, L: Pick<AbLook, "t" | "locale">): string => (r.state === "late" ? L.t("ab_late", { n: abMinutes(r.late, L.locale) }) : L.t({ on_time: "ab_on", here: "ab_here", cancelled: "ab_off", timetable: "ab_plan", no_word: "ab_noword", left: "ab_left" }[r.state]));
const abIcon: Record<AbState, string> = { on_time: "ui-check", late: "ui-warning", here: "ui-bell", cancelled: "ui-close", timetable: "ui-clock", no_word: "ui-info", left: "ui-chevron-right" };
/** What the voice says when something is here. */
export const abVoice = (r: AbRow, t: AbT): string => t("ab_say", { line: r.line, place: r.place, bay: r.bay || "–" });
export function abBoardHtml(v: AbView, way: AbWay, o: AbLook & { place: string; now: number; flash: boolean; digits: (n: number) => string; footer: string }): string {
  const { t } = o, head = (k: string, c = ""): string => `<th scope="col"${c}>${abE(t(k))}</th>`;
  const rows = v.rows.map((r) => `<tr data-trip="${r.state}"${o.flash && v.call?.row.id === r.id ? ' class="on"' : ""}><td class="ab-time"><bdi>${abE(abTime(r, o.now, o))}</bdi></td><th scope="row" class="ab-line"><bdi>${abE(r.line)}</bdi></th><td class="ab-place"><bdi>${abE(r.place)}</bdi>${r.ramp || r.room !== "plenty" ? `<small>${[r.ramp ? t("ab_ramp") : "", r.room === "few" ? t("ab_few") : r.room === "full" ? t("ab_full") : ""].filter(Boolean).map(abE).join(" · ")}</small>` : ""}</td>
      <td class="ab-bay"><bdi>${abE(r.bay)}</bdi></td><td class="ab-state">${o.icon(abIcon[r.state])}<span>${abE(abState(r, o))}</span></td></tr>`).join("");
  return `<header class="ab-head"><h2>${abE(t(way === "in" ? "ab_in" : "ab_out"))}</h2><span>${abE(o.place)}</span><span class="ab-clock">${abE(o.clock(o.now))}</span></header>${v.fresh ? "" : `<p class="notice" role="status">${abE(t("ab_stale"))}</p>`}
    <div class="ab-body" data-wait-area data-shape="table">${rows ? `<table class="ab-table" aria-live="polite"><thead><tr>${head("ab_time")}${head("ab_line")}${head(way === "in" ? "ab_from" : "ab_to")}${head("ab_bay")}<td></td></tr></thead><tbody>${rows}</tbody></table>` : `<p class="ab-none">${abE(t("ab_none"))}</p>`}</div>
    <footer class="ab-foot">${v.pages > 1 ? `<span><bdi dir="ltr">${o.digits(v.page + 1)} / ${o.digits(v.pages)}</bdi></span>` : ""}${o.footer}</footer>`;
}

export interface AbForm { way: AbWay; line: string; place: string; bay: string; time: string; daily: boolean; bad: string }
export const abNewForm = (): AbForm => ({ way: "out", line: "", place: "", bay: "", time: "", daily: false, bad: "" });
/** The staff's side: every trip with what may be said about it, and the form for a new one. */
export function abStaffHtml(b: LiveArrivals, now: number, L: AbLook, form?: AbForm): string {
  const { t } = L, step = abMinutes(AB.late_step_minutes, L.locale), btn = (what: string, id: string, w: string, on?: boolean): string => `<button type="button" data-act="ab:${what}:${abE(id)}"${on === undefined ? "" : ` aria-pressed="${on}"`}>${abE(w)}</button>`;
  const list = b.rows(now).map((r) => `<li><p><strong><bdi>${abE(r.line)}</bdi> <bdi>${abE(r.place)}</bdi></strong> <span>${abE(L.clock(r.time))}${r.bay ? ` · ${abE(t("ab_bay"))} <bdi>${abE(r.bay)}</bdi>` : ""} · ${abE(abState(r, L))}</span></p><div class="ab-say" data-order="fixed" data-why="steps">${r.state === "left" ? btn("not_left", r.id, t("ab_undo")) : r.state === "cancelled" ? btn("not_cancelled", r.id, t("ab_undo"))
    : r.state === "here" ? btn("left", r.id, t("ab_left")) + btn("not_here", r.id, t("ab_undo")) : btn("here", r.id, t("ab_here")) + btn("later", r.id, t("ab_more", { n: step })) + btn("cancelled", r.id, t("ab_off"))}</div></li>`).join("");
  const f = form, fld = (k: "line" | "place" | "bay" | "time", w: string, hint: string, type = "text"): string => `<label class="field" for="ab-${k}"><span>${abE(w)}</span><input id="ab-${k}" type="${type}" data-in="ab:${k}" value="${abE(f![k])}" placeholder="${abE(hint)}" autocomplete="off"${f!.bad === k ? ' aria-invalid="true"' : ""}></label>`;
  const g = b.runs(now), pct = (bp: number): string => new Intl.NumberFormat(L.locale, { style: "percent", maximumFractionDigits: 0 }).format(bp / 10000), figs = `<section class="ab-runs"><h3>${abE(t("ab_runs"))}</h3>${g ? `<dl><div><dt>${abE(t("ab_runs_on"))}</dt><dd>${abE(pct(g.onTimeBp))}</dd></div>${g.stay === null ? "" : `<div><dt>${abE(t("ab_runs_stay"))}</dt><dd>${abE(abMinutes(g.stay, L.locale))}</dd></div>`}</dl>` : `<p class="sub">${abE(t("ab_runs_few", { n: new Intl.NumberFormat(L.locale).format(AB.figures_from) }))}</p>`}</section>`;
  return `${list ? `<ul class="ab-staff" data-order="fixed" data-why="time_size">${list}</ul>` : `<p class="sub">${abE(t("ab_none"))}</p>`}${f ? `<div class="ab-form"><div class="ab-say">${(["in", "out"] as const).map((w) => btn("way", w, t(w === "in" ? "ab_in" : "ab_out"), f.way === w)).join("")}</div>${fld("line", t("ab_line"), "12")}${fld("place", t(f.way === "in" ? "ab_from" : "ab_to"), L.sample ?? "")}${fld("time", t("ab_time"), "08:30", "time")}${fld("bay", t("ab_bay"), "3")}
    <div class="ab-say">${btn("daily", "", t("ab_every"), f.daily)}</div><button type="button" class="primary" data-act="ab:add">${abE(t("ab_add"))}</button></div>` : ""}${figs}`;
}
/** What a press on the staff's side means. The host gives the ids and the moment of a wall time today. */
export function abAct(a: string, b: LiveArrivals, now: number, id: () => string, form?: AbForm, at?: (hhmm: string) => number | null): AbFact | "form" | null {
  if (!a.startsWith("ab:")) return null; const [, what = "", ...rest] = a.split(":"), trip = rest.join(":");
  if (what === "way" && form) { form.way = trip === "in" ? "in" : "out"; return "form"; } if (what === "daily" && form) { form.daily = !form.daily; return "form"; }
  if (what === "add" && form) { const planned = at?.(form.time) ?? null; form.bad = abProblem(form) ?? (planned === null ? "time" : ""); if (!form.bad && planned !== null && b.plan({ id: id(), way: form.way, line: form.line, place: form.place, bay: form.bay, planned, ...(form.daily ? { daily: form.time } : {}) })) Object.assign(form, abNewForm(), { way: form.way }); return "form"; }
  if (what === "later") { const f = b.later(trip, now, id()); if (f) b.take(f, now); return f; }
  if (!["here", "not_here", "left", "not_left", "cancelled", "not_cancelled"].includes(what) || !b.row(trip, now)) return null;
  const f: AbFact = { id: id(), trip, what: what as AbWhat, at: now, by: "staff" }; b.take(f, now); return f;
}
