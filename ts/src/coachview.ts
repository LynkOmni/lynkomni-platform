/** LynkMotion's safe driving and driving hours in the browser and the Business app (section 7B; catalog/motion.v1.json coaching and
 *  hours): a driver's week seen by the driver first, what happened and why, tips, the organisation's own hours rule, where a driver
 *  stands now and the days a driver confirms. Pages are drawn only here, from LynkMotion's engines (ts/src/motionlive.ts and
 *  ts/src/coachlive.ts), which work on their own. No position is shown. Words live in web/office (prefix dv_). The host binds
 *  data-act (of:dv:...) and data-in (of:dv:...). */
import { MOTION } from "./motion.generated.js";
import { LiveMotion } from "./motionlive.js";
import type { MoRes } from "./motionlive.js";
import { LiveCoach } from "./coachlive.js";
import type { CoEvent, CoSeen, CoTip, HoLimits, HoLimit } from "./coachlive.js";
import { DW_WHY, DashView } from "./dashview.js";
import { AW_WHY, AtWorkView } from "./atworkview.js";
import { TimetableView } from "./timetableview.js";
import { FleetAheadView, FAV_PAGES } from "./fleetaheadview.js";
import { FleetMoreView, FMV_PAGES } from "./fleetmoreview.js";
import { FleetView } from "./fleetview.js";
import type { FvHost } from "./fleetview.js";
import { TRIP_HOURS } from "./triphours.js";
import { flBooksDoor } from "./fleetlive.js";
import type { LiveBooks } from "./acclive.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface MvCtx { t: Tf; /** The business's username, or nothing yet. */ handle?: () => string; icon: (id: string) => string; today: string; /** Minutes between UTC and the business's own time. */ offset?: () => number; /** The country's confirmed driving hours, or nothing. */ law?: () => Partial<HoLimits> | null; /** LynkAcademy, when the business uses it: what a driver must learn, and giving them a course. LynkMotion keeps none of it. */ training?: MvTraining; books: () => LiveBooks; money: (n: number, cur: string) => string; minor: (text: string, cur: string) => number | null }
export interface MvTraining { /** null: this driver is not known there. */ of: (name: string) => { course: string; state: "to_do" | "late" | "done" | "exempt" | "renew"; due: string; until: string | null }[] | null; courses: () => [string, string][]; give: (name: string, course: string, days: number) => { ok: boolean; why?: string }; sample?: (names: readonly string[]) => void }
const MV_TRAIN: Record<string, string> = { to_do: "of_to_do", late: "of_case_late", done: "of_done", exempt: "dvt_exempt", renew: "dvt_renew" };
export const DV_PAGES = ["dv_drive", "dv_hours", "dv_fleet", "dv_costs", "dv_desk", "dv_shop", "dv_cover", "dv_power", "dv_work", "dv_lines", "dv_video", "dv_ask"] as const;
const mvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const MV_STAFF = [{ id: "grace", role: "owner", word: "of_sample_staff_1", role_word: "of_role_owner" }, { id: "eric", role: "manager", word: "of_sample_staff_2", role_word: "of_role_manager" }] as const;
const MV_DAY = 86_400, MV_WEEK = MOTION.hours.week_s;
const MV_WHY: Record<string, string> = { reason_missing: "ct_why_reason", source_missing: "cd_why_source", limits: "dv_why_limits", time: "dv_why_time", someone_else: "dv_why_someone", already_confirmed: "dv_why_confirmed", already_given: "dv_why_tip", day_not_over: "dv_why_day" };
const mvClock = (s: string): number | null => { const m = /^(\d{1,3}):([0-5]\d)$/.exec(s.trim()); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 : null; };
const mvShow = (s: number): string => { const m = Math.floor(Math.abs(s) / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };

export class DriveView {
  who = "grace"; note: { ok: boolean; text: string; how?: string } | null = null; sampleOn = false;
  f: Record<string, string> = {};
  now: number;
  private people: { id: string; role: string }[] = MV_STAFF.map((p) => ({ id: p.id as string, role: p.role as string }));
  private M: LiveMotion; private C: LiveCoach; readonly fleet: FleetView; /** Zones, warnings, groups, repairs (ts/src/fleetmoreview.ts). */ readonly more: FleetMoreView; /** Warranties, recalls, tyres, electric and borders (ts/src/fleetaheadview.ts). */ readonly ahead: FleetAheadView; /** Dashcams (ts/src/dashview.ts). */ readonly dash: DashView; /** Trailers, use, tanks, buses and paying in (ts/src/atworkview.ts). */ readonly work: AtWorkView; /** Lines and timetables (ts/src/timetableview.ts). */ readonly lines: TimetableView;
  constructor(private c: MvCtx) { this.now = Math.floor(Date.parse(`${c.today}T00:00:00Z`) / 1000) + 10 * 3600; this.M = new LiveMotion(this.people, () => this.now); this.C = this.make();
    const fh: FvHost = { t: this.t, motion: () => this.M, who: () => this.who, boss: () => this.boss(), now: () => this.now, offset: () => this.off(), books: flBooksDoor(c.books), money: c.money, minor: c.minor, top: (p) => this.top(p), said: (x, w) => this.said(x, w), tell: (ok, text) => { this.note = { ok, text }; },
      addDriver: (name) => { const had = this.people.find((p) => p.id.toLowerCase() === name.toLowerCase()); if (had) return had.id; this.people.push({ id: name, role: "driver" }); return name; } };
    this.fleet = new FleetView(fh); this.more = new FleetMoreView(fh); this.ahead = new FleetAheadView(fh, () => this.more.F.work.filter((w) => !w.done));
    this.dash = new DashView({ t: this.t, motion: () => this.M, coach: () => this.C, who: () => this.who, boss: () => this.boss(), now: () => this.now, offset: () => this.off(), top: (p) => this.top(p), said: (r, w) => this.said(r, w), empty: () => this.none(), name: (id) => { const p = MV_STAFF.find((x) => x.id === id); return p ? this.t(p.word) : id; } });
    this.work = new AtWorkView({ t: this.t, motion: () => this.M, who: () => this.who, boss: () => this.boss(), now: () => this.now, offset: () => this.off(), top: (p) => this.top(p), said: (r, w) => this.said(r, w), empty: () => this.none(), drivers: () => this.drivers(), currency: () => flBooksDoor(c.books).currency(), money: c.money, minor: c.minor, week: (x) => this.C.weekOf(this.now) - (x === "now" ? 0 : MV_WEEK) });
    this.lines = new TimetableView({ t: this.t, who: () => this.who, boss: () => this.boss(), people: () => this.people, now: () => this.now, zone: () => c.books().gl.entity.time_zone, company: () => c.books().gl.entity.name, handle: () => c.handle?.() || (this.sampleOn ? "sampleshop" : ""), lang: () => (typeof document === "undefined" ? "en" : document.documentElement.lang || "en"), top: (p) => this.top(p), said: (r, w) => this.said(r, w), tell: (ok, text, how) => { this.note = { ok, text, ...(how ? { how } : {}) }; } });
    TRIP_HOURS.ask = (name, monday) => this.hours(name, monday);
  }
  /** Link motion-hr: LynkHR's timesheet asks for the working days of the one driver with this name. */
  private hours(name: string, monday: string): { day: string; minutes: number }[] | null {
    const who = this.drivers().filter((d) => d.toLowerCase() === name.trim().toLowerCase()), at = Date.parse(`${monday}T00:00:00Z`) / 1000; if (who.length !== 1 || !Number.isInteger(at)) return null;
    return this.work.W.workDays(who[0]!, at - this.off(), this.off(), who[0]!)?.days.map((d) => ({ day: d.day, minutes: d.work })) ?? null;
  }
  private none(): string { return `<div class="of-empty"><p>${mvEsc(this.t("sd_none"))}</p><p class="note">${mvEsc(this.t("dv_first"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`; }
  private make(): LiveCoach { return new LiveCoach(this.M, 25_000, () => this.c.law?.() ?? null, () => this.off()); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  get X(): LiveCoach { return this.C; }
  get motion(): LiveMotion { return this.M; }
  /** The recalls written down in LynkMotion, one line for each vehicle, for LynkGuard to show and never to change. */
  recalls(): { ref: string; what: string; source: string; unit: string; day: string; fixed: { day: string; garage: string } | null }[] { return this.ahead.E.recalls.flatMap((r) => r.units.map((u) => ({ ref: r.ref, what: r.what, source: "LynkMotion", unit: this.M.units.find((x) => x.id === u.unit)?.name ?? "", day: "", fixed: u.fixed }))).filter((r) => r.unit); }
  reset(): void { this.note = null; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private off(): number { return (this.c.offset?.() ?? 0) * 60; }
  private when(s: number): string { return new Date((s + this.off()) * 1000).toISOString().slice(0, 16).replace("T", " "); }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:dv:${mvEsc(act)}">${mvEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, eg: string): string {
    return `<label class="of-field" for="${id}"><span>${mvEsc(this.t(label))}</span><input id="${id}" data-in="of:dv:f:${key}" autocomplete="off" value="${mvEsc(this.f[key] ?? "")}" placeholder="${mvEsc(this.t("of_grid_eg", { x: eg }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${mvEsc(this.t(label))}</span><select id="${id}" data-in="of:dv:f:${key}">${opts.map(([a, b]) => `<option value="${mvEsc(a)}"${a === v ? " selected" : ""}>${mvEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][]): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x) => `<th>${mvEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${mvEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${mvEsc(title)}</h2>${rule ? `<p class="note">${mvEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private boss(): boolean { return MV_STAFF.some((p) => p.id === this.who); }
  private drivers(): string[] { return this.people.filter((p) => p.role === "driver").map((p) => p.id); }
  /** The driver a page is about: the driver signed in, or the one a manager chose. */
  private about(): string { const d = this.drivers(); return this.boss() ? (d.includes(this.f["driver"] ?? "") ? this.f["driver"]! : d[0] ?? "") : this.who; }
  private week(): number { return this.C.weekOf(this.now) - (this.f["week"] === "now" ? 0 : MV_WEEK); }
  private top(page: string): string {
    const n = !this.note ? "" : this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.note.how ?? this.t("wf_fix") });
    const seats: [string, string][] = [...MV_STAFF.map((p) => [p.id, `${this.t(p.word)} · ${this.t(p.role_word)}`] as [string, string]), ...this.drivers().map((d) => [d, `${d} · ${this.t("gd_driver")}`] as [string, string])];
    const who = `<label class="of-field acl-who" for="moWho"><span>${mvEsc(this.t("acl_working_as"))}</span><select id="moWho" data-in="of:dv:who">${seats.map(([a, b]) => `<option value="${mvEsc(a)}"${a === this.who ? " selected" : ""}>${mvEsc(b)}</option>`).join("")}</select></label>`;
    const clock = this.sampleOn ? `<p class="note">${mvEsc(this.when(this.now))}</p><div class="acl-acts">${this.btn("tick:3600", "sd_hour_later")}${this.btn(`tick:${MV_DAY}`, "sd_day_later")}</div>` : "";
    return `<h1>${mvEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${mvEsc(this.t("dv_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}${this.boss() && this.drivers().length && (page === "dv_drive" || page === "dv_hours") ? this.select("moDriver", "driver", "gd_driver", this.drivers().map((d) => [d, d])) : ""}</div>${clock}${n}<p class="note">${mvEsc(this.t(`dv_rule_${page.slice(3)}`))}</p>`;
  }
  private said(r: MoRes, word = "acl_ok_kept"): boolean {
    this.note = r.ok ? { ok: true, text: this.t(word) } : r.why === "not_allowed" || r.why === "not_yours" ? { ok: false, text: this.t("sd_why_state"), how: this.t("fd_ask_manager") } : { ok: false, text: this.t(MV_WHY[r.why ?? ""] ?? DW_WHY[r.why ?? ""] ?? AW_WHY[r.why ?? ""] ?? (r.why === "litres" ? "dv_why_litres" : "sd_why_state")) };
    return r.ok;
  }

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    if (page === "dv_fleet" || page === "dv_costs" || page === "dv_ask") return this.fleet.draw(page);
    if ((FMV_PAGES as readonly string[]).includes(page)) return this.more.draw(page);
    if ((FAV_PAGES as readonly string[]).includes(page)) return this.ahead.draw(page);
    if (page === "dv_lines") return this.lines.draw(page);
    if (page === "dv_video") return this.dash.draw(page);
    if (page === "dv_work") return this.work.draw(page);
    const none = this.none();
    return page === "dv_drive" ? `${this.top(page)}${this.drivers().length ? this.drivePart() : none}` : page === "dv_hours" ? `${this.top(page)}${this.drivers().length ? this.hoursPart() : none}${this.rulePart()}` : "";
  }

  private event(e: CoSeen): string {
    const mine = e.driver === this.who, i = this.C.seen.indexOf(e);
    const said = e.said ? `<br>${mvEsc(e.said)}` : "", ans = e.answer ? `<br><span class="note">${mvEsc(this.t(e.answer.accepted ? "dv_left_out" : "dv_stays"))}${e.answer.why ? ` · ${mvEsc(e.answer.why)}` : ""}</span>` : e.said ? `<br><span class="note">${mvEsc(this.t("pt_ls_offered"))}</span>` : "";
    const act = mine && !e.answer ? `<li class="acl-form">${this.field(`moSay${i}`, `say${i}`, "dv_say", this.t("dv_eg_say"))}<span class="acl-acts">${this.btn(`say:${i}`, "acl_save")}</span></li>`
      : !mine && this.boss() && e.said && !e.answer ? `<li class="acl-form">${this.field(`moWhy${i}`, `why${i}`, "acl_f_reason", this.t("ct_hint_reason"))}<span class="acl-acts">${this.btn(`answer:yes:${i}`, "dv_leave_out")}${this.btn(`answer:no:${i}`, "dv_keep", "link")}</span></li>` : "";
    return `<li><span><div><strong>${mvEsc(this.t(`dv_e_${e.kind}`))}</strong>${said}${ans}</div></span><span class="note">${mvEsc(this.when(e.t))}</span></li>${act}`;
  }
  private drivePart(): string {
    const C = this.C, d = this.about(), from = this.week(), w = C.week(d, from, this.who), pick = `<div class="acl-form">${this.select("moWeek", "week", "bu_col_week", [["last", this.t("dv_last_week")], ["now", this.t("dv_this_week")]])}</div>`;
    const body = w === null ? "" : w === "driver_first" ? `<p class="note">${mvEsc(this.t("dv_driver_first"))}</p>` : `<p><strong>${mvEsc(w.score === null ? this.t("dv_too_little") : this.t("gl_score", { n: w.score }))}</strong> · ${mvEsc(this.t("gd_driven", { n: Math.floor(w.metres / 1000) }))}</p>${(Object.keys(w.counts) as CoEvent[]).some((k) => w.counts[k]) ? `<p>${(Object.keys(w.counts) as CoEvent[]).filter((k) => w.counts[k]).map((k) => mvEsc(`${this.t(`dv_e_${k}`)}: ${w.counts[k]}`)).join(" · ")}</p>` : ""}`;
    const list = C.events(d, from, this.who) ?? [], happened = list.length ? this.section(this.t("acl_trail"), `<ul class="rows">${list.map((e) => this.event(e)).join("")}</ul>`) : "";
    const mine = C.tips.filter((x) => x.driver === d), tips = mine.length ? `<ul class="rows">${mine.map((x) => { const s = C.since(x.id, this.who); return `<li><span><div><strong>${mvEsc(this.t(`dv_t_${x.tip}`))}</strong><br><span class="note">${mvEsc(this.t(x.agreed === null ? "gd_st_waiting" : "of_agreed"))}${s && s.before !== null && s.now !== null ? ` · ${mvEsc(this.t("dv_before_now", { a: s.before, b: s.now }))}` : ""}</span></div></span>${x.agreed === null && x.driver === this.who ? `<span class="acl-acts">${this.btn(`agree:${x.id}`, "gd_agree")}</span>` : ""}</li>`; }).join("")}</ul>` : "";
    const give = `<div class="acl-form">${this.select("moTip", "tip", "pt_pkind_tip", MOTION.coaching.tips.map((x) => [x, this.t(`dv_t_${x}`)]))}</div><div class="acl-acts">${this.btn("tip", this.boss() ? "dv_give_tip" : "dv_choose_tip")}</div>`;
    const team = this.boss() ? C.team(from, this.who) : null;
    return `${pick}${this.section(d, body)}${happened}${this.section(this.t("dv_tips"), tips + give)}${this.trainPart(d)}${this.boss() ? `<p class="note">${mvEsc(team ? this.t("dv_team", { n: team.score, d: team.drivers }) : this.t("dv_team_few"))}</p>` : ""}`;
  }

  /** What this driver must learn, read from LynkAcademy each time. A driver sees their own; only the office gives a course. */
  private trainPart(d: string): string {
    const T = this.c.training; if (!T) return ""; const l = T.of(d) ?? [], cs = T.courses(), rows = l.map((x) => [`<strong dir="auto">${mvEsc(x.course)}</strong>`, x.state === "late" ? `<strong>${mvEsc(this.t(MV_TRAIN[x.state]!))}</strong>` : mvEsc(this.t(MV_TRAIN[x.state]!)), `<bdi class="sch-day">${mvEsc(x.state === "done" ? (x.until && x.until !== "ever" ? x.until : "–") : x.due)}</bdi>`]);
    const give = !this.boss() ? "" : cs.length ? `<div class="acl-form">${this.select("moCourse", "course", "sch_z_course", cs)}${this.field("moDays", "cdays", "dvt_days", "14")}</div><div class="acl-acts">${this.btn("course", "dvt_give")}</div>` : `<p class="note">${mvEsc(this.t("dvt_none_yet"))}</p>`;
    return this.section(this.t("cs_step_training"), `${rows.length ? this.table(["sch_z_course", "of_col_state", "dvt_by"], rows) : `<p class="note">${mvEsc(this.t("dvt_nothing"))}</p>`}${give}`, "dvt_rule");
  }

  private lim(k: HoLimit): string { return this.t(`dv_l_${k}`); }
  private hoursPart(): string {
    const C = this.C, d = this.about(), n = C.hoursNow(d, this.who), L = C.limits(), yesterday = this.when(this.now - MV_DAY).slice(0, 10), day = (this.f["day"] ?? "").trim() || yesterday;
    const now = !n || !L ? `<p class="note">${mvEsc(this.t("dv_no_rule"))}</p>` : `<p><strong>${mvEsc(n.state === "over" ? this.t("dv_over_by", { time: mvShow(n.left_s), limit: this.lim(n.first) }) : this.t("dv_left", { time: mvShow(n.left_s), limit: this.lim(n.first) }))}</strong></p>${n.state === "soon" ? `<p>${mvEsc(this.t("dv_break_soon"))}</p>` : ""}${this.table(["cpq_f_rule", "fc_col_now", "ex_f_limit"], (["drive_unbroken_s", "drive_day_s", "drive_week_s"] as const).map((k) => [mvEsc(this.lim(k)), mvEsc(mvShow(n[k])), mvEsc(mvShow(L[k]))]))}`;
    const overs = C.overs(d, this.now - MV_WEEK, this.now + 1, this.who) ?? [], past = overs.length ? this.section(this.t("dv_overs"), `<ul class="rows">${overs.map((o) => `<li><span>${mvEsc(this.lim(o.limit))} · ${mvEsc(this.t("dv_longer", { time: mvShow(o.by_s) }))}</span><span class="note">${mvEsc(this.when(o.t))}</span></li>`).join("")}</ul>`) : "";
    const fig = C.dayFigure(d, day), kept = C.days.filter((x) => x.driver === d).slice(-7).reverse();
    const days = this.section(this.t("dv_days"), `${kept.length ? this.table(["sc_f_day", "dv_driving", "dv_other", "acl_f_reason"], kept.map((x) => [mvEsc(x.day), mvEsc(mvShow(x.drive_s)), mvEsc(mvShow(x.other_s)), mvEsc(x.reason || "–")])) : `<p class="note">${mvEsc(this.t("sd_none"))}</p>`}${this.who === d ? `<div class="acl-form">${this.field("moDay", "day", "sc_f_day", yesterday)}${this.field("moDr", "dreason", "dv_correct_why", this.t("dv_eg_work"))}</div>${fig ? `<p>${mvEsc(`${day} · ${this.t("dv_driving")} ${mvShow(fig.drive_s)} · ${this.t("dv_other")} ${mvShow(fig.other_s)}`)}</p>` : ""}<div class="acl-acts">${this.btn("confirm", "dv_confirm_day", "primary")}</div>` : ""}`, "dv_days_rule");
    const add = this.who === d ? this.section(this.t("dv_add_other"), `${this.grid().html(this.c.t, mvEsc, "of:dv:grid", this.tgWhy)}<div class="acl-acts">${this.btn("work", "acl_save")}</div>`) : "";
    return `${this.section(d, now)}${past}${days}${add}`;
  }
  // ---- other work: several rows at once, typed or pasted --------------------------------------------------------------------------
  private tg = new DataGrid("dv", [], 0); private tgWhy: (string | null)[] = [];
  private grid(): DataGrid {
    const cols: GridCol[] = [{ key: "day", label: "sc_f_day", kind: "date" }, { key: "from", label: "wh_f_from", kind: "text", example: "13:00" }, { key: "to", label: "wh_f_to", kind: "text", example: "13:30" }, { key: "note", label: "fa_f_note", kind: "text", example: this.t("dv_eg_work") }];
    const g = new DataGrid("dv", cols, 0), blank = Object.fromEntries(cols.map((c) => [c.key, ""]));
    g.rows = this.tg.rows.length ? this.tg.rows : [{ ...blank }, { ...blank }];
    (g as unknown as { pasted: string }).pasted = (this.tg as unknown as { pasted: string }).pasted ?? "";
    this.tg = g; return g;
  }
  private saveWork(): void {
    const g = this.grid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = [];
    let good = 0;
    for (const r of rows) {
      const v = (k: string): string => (r[k] ?? "").trim(), d = Date.parse(`${v("day")}T00:00:00Z`) / 1000, a = mvClock(v("from")), b = mvClock(v("to"));
      const res: MoRes = a === null || b === null || Number.isNaN(d) ? { ok: false, why: "time" } : this.C.addWork(this.who, d + a - this.off(), d + b - this.off(), v("note"), this.who);
      if (res.ok) good++; else { keep.push(r); why.push(MV_WHY[res.why ?? ""] ?? "sd_why_state"); }
    }
    g.rows = keep; if (!keep.length) g.reset(2);
    this.tgWhy = why;
    this.note = !rows.length ? { ok: false, text: this.t("dv_why_time") } : why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private rulePart(): string {
    const C = this.C, L = C.limits(), wait = C.rules.filter((r) => !r.ok).at(-1), eg: Record<HoLimit, string> = { drive_day_s: "8:00", drive_unbroken_s: "4:00", break_s: "0:30", rest_s: "11:00", drive_week_s: "40:00" };
    const line = (x: HoLimits): string => MOTION.hours.limits.map((k) => `${this.lim(k)}: ${mvShow(x[k])}`).join(" · "), last = C.rules.filter((r) => r.ok).at(-1);
    const have = L ? `<p>${mvEsc(line(L))}</p>${last ? `<p class="note">${mvEsc(last.source)}</p>` : ""}${this.c.law?.() ? `<p class="note">${mvEsc(this.t("dv_law_on"))}</p>` : ""}` : "";
    const w = wait ? `<p><strong>${mvEsc(this.t("gl_st_submitted"))}</strong><br>${mvEsc(line(wait.limits))}<br><span class="note">${mvEsc(wait.source)}</span></p>${this.boss() && wait.by !== this.who ? `<div class="acl-acts">${this.btn(`approve:${wait.id}`, "so_approve", "primary")}</div>` : ""}` : "";
    const form = this.boss() ? `<div class="acl-form">${MOTION.hours.limits.map((k) => this.field(`dv_${k}`, k, `dv_l_${k}`, eg[k])).join("")}${this.field("moSrc", "src", "cd_f_source", this.t("dv_eg_source"))}</div><div class="acl-acts">${this.btn("rule", "of_send_for_approval")}</div>` : "";
    return this.section(this.t("dv_our_rule"), have + w + form, "dv_our_rule_note");
  }

  // ---- the sample --------------------------------------------------------------------------------------------------------------
  private loadSample(): void {
    const names = ["Paul", "Chantal", "Rose", "Samuel", "Aline"], H = 3600, day0 = Math.floor(Date.parse(`${this.c.today}T00:00:00Z`) / 1000) - this.off();
    this.people = [...MV_STAFF.map((p) => ({ id: p.id as string, role: p.role as string })), ...names.map((id) => ({ id, role: "driver" }))];
    this.now = day0 + 10 * H; this.M = new LiveMotion(this.people, () => this.now); this.C = this.make(); this.sampleOn = true; this.c.training?.sample?.(names);
    const M = this.M, C = this.C, last = C.weekOf(this.now) - MV_WEEK;
    let n = 0;
    names.forEach((driver, i) => {
      const unit = M.addUnit({ name: `Van ${i + 1}`, kind: "vehicle", by: "grace" }).id!;
      const trip = (a: number, b: number, km: number): void => { M.trips.push({ id: `s${++n}`, unit, driver, purpose: "business", claimed: null, differs_m: 0, start: a, end: b, distance_m: km * 1000, duration_s: b - a, stopped_s: 0, stops: 0, idle_s: 0, gaps: 0, top_mms: 0, open: false }); };
      for (let d = 0; d < 4; d++) { trip(last + d * MV_DAY + 8 * H, last + d * MV_DAY + 11 * H, 25 + 5 * i); trip(last + d * MV_DAY + 12 * H, last + d * MV_DAY + 14 * H, 20); }
      if (i < 2) for (const [k, h] of [["hard_brake", 9], ["hard_turn", 10], ["hard_start", 12.5]] as const) C.felt({ unit, kind: k, t: last + i * MV_DAY + h * H, source: "tracker" });
      if (i === 0) { trip(day0 - MV_DAY + 7 * H, day0 - MV_DAY + 11.5 * H, 210); trip(day0 + 6 * H, day0 + 9.75 * H, 160); }
    });
    const r = C.setRule({ drive_day_s: 8 * H, drive_unbroken_s: 4 * H, break_s: H / 2, rest_s: 11 * H, drive_week_s: 40 * H }, this.t("dv_eg_source"), "grace").id!; C.approveRule(r, "eric");
    this.dash.fresh(); this.dash.sample(M.units.map((u) => u.id), day0 - MV_DAY + 7 * H); this.fleet.fresh(); this.fleet.sample(day0, (t) => { this.now = t; }); this.work.fresh(); this.work.sample(day0, (t) => { this.now = t; }, this.t("gd_ty_trailer")); this.now = day0 + 10 * H; this.lines.sample(); this.more.sample(day0); this.ahead.sample(day0);
    C.week("Paul", last, "Paul"); C.say(C.seen[0]!.id, "Paul", this.t("dv_eg_say")); C.tip("Paul", "keep_distance", "eric"); this.f["driver"] = "Paul";
  }

  // ---- actions -----------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:dv:")) return false;
    const p = a.split(":"), k = p[2] ?? "", v = p[3] ?? "", f = this.f, C = this.C, clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; };
    this.note = null;
    if (k === "dw") return this.dash.act(p.slice(3));
    if (k === "lv") return this.lines.act(p.slice(3));
    if (k === "aw") return this.work.act(p.slice(3));
    if (k === "fv") return this.fleet.act(p.slice(3));
    if (k === "mr") return this.more.act(p.slice(3));
    if (k === "ah") return this.ahead.act(p.slice(3));
    if (k === "sample") this.loadSample();
    else if (k === "tick") this.now += Number(v);
    else if (k === "say") { const e = C.seen[Number(v)]; if (e) this.said(C.say(e.id, this.who, f[`say${v}`] ?? "")); }
    else if (k === "answer") { const e = C.seen[Number(p[4])]; if (e) this.said(C.answer(e.id, this.who, v === "yes", f[`why${p[4]}`] ?? "")); }
    else if (k === "course" && this.c.training) { const n = Number((this.f["cdays"] ?? "").trim() || "14"), cs = this.c.training.courses(), id = cs.some(([a]) => a === this.f["course"]) ? this.f["course"]! : cs[0]?.[0] ?? "", r = !this.boss() ? { ok: false } : !Number.isInteger(n) || n < 1 || n > 365 ? { ok: false, why: "days" } : this.c.training.give(this.about(), id, n); this.note = r.ok ? { ok: true, text: this.t("dvt_given") } : { ok: false, text: this.t("why" in r && r.why === "days" ? "dvt_why_days" : "dvt_why") }; if (r.ok) this.f["cdays"] = ""; }
    else if (k === "tip") this.said(C.tip(this.about(), (f["tip"] || MOTION.coaching.tips[0]) as CoTip, this.who));
    else if (k === "agree") this.said(C.agreeTip(v, this.who));
    else if (k === "confirm") { const d = (f["day"] ?? "").trim() || this.when(this.now - MV_DAY).slice(0, 10); if (this.said(C.confirmDay(this.who, d, this.who, f["dreason"] ?? ""))) clear("dreason"); }
    else if (k === "work") this.saveWork();
    else if (k === "grid") { const n = this.grid().act(p.slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "rule") {
      const x = Object.fromEntries(MOTION.hours.limits.map((q) => [q, mvClock(f[q] ?? "") ?? NaN])) as HoLimits;
      if (this.said(C.setRule(x, f["src"] ?? "", this.who))) clear(...MOTION.hours.limits, "src");
    }
    else if (k === "approve") this.said(C.approveRule(v, this.who));
    else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:dv:")) return false;
    const k = key.slice(6);
    if (k.startsWith("dw:")) return this.dash.input(k.slice(3), value);
    if (k.startsWith("lv:")) return this.lines.input(k.slice(3), value);
    if (k.startsWith("aw:")) return this.work.input(k.slice(3), value);
    if (k.startsWith("mr:")) return this.more.input(k.slice(3), value);
    if (k.startsWith("ah:")) return this.ahead.input(k.slice(3), value);
    if (k.startsWith("fv:")) return this.fleet.input(k.slice(3), value);
    if (k === "who") { this.who = value; this.note = null; this.grid().reset(2); this.tgWhy = []; return true; }
    if (k.startsWith("grid:")) { this.grid().input(k.slice(5), value); return false; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return k === "f:driver" || k === "f:week"; }
    return false;
  }
}
