/** The calendar of a health place on the staff's own screen (MED, section 121; rules in ts/src/medday.ts): one day or one week, everybody or one
 *  doctor or room, and one form to book, move and call off. What LynkBooking brought stands beside the place's own appointments. */
import { medAppt, medApptOff, medAppts, medDayAdd, medDayOf, medMinuteOf, medWeekOf } from "./medday.js";
import type { MedAppt, MedBusy } from "./medday.js";
import { HEALTH_REG } from "./health.generated.js";
import type { LiveMed } from "./medcare.js";

export interface MedBooked { at: number; p?: string }
/** `start` and `until` in seconds; the cloud's side is services/health.py booked. */
export interface MedDayDoor { booked(by: string, start: number, until: number): Promise<MedBooked[]> }
export interface MedDayHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (x: string) => string; num: (n: number) => string; clock: (minute: number) => string; locale: () => string; tz: () => string; firstDay: () => number;
  M: () => LiveMed; me: () => string; hidden: () => boolean; online: () => boolean; draw: () => void; later: () => void; f: () => Record<string, string>; plain: (x: string) => string; name: (p: string) => string; born: (p: string) => string; open: (p: string) => boolean;
  staff: () => { id: string; name: string }[]; rooms: () => readonly string[]; room: (r: string) => string; known: (typed: string) => string[]; add: (name: string) => string; say: (m: { level: "error" | "warning" | "success"; text: string; how?: string; field?: string }) => void;
}

/** "Room", from the word for one numbered room. */
const roomWordOf = (t: MedDayHost["t"]): string => t("hc_room_n", { n: "" }).replace(/^[^\p{L}]+|[^\p{L}\p{M}]+$/gu, "");

export class MedDayView {
  private day = ""; private week = false; private only = ""; private on = ""; private p = ""; private move = ""; private sure = ""; private extra: { key: string; list: MedBooked[]; at: number } = { key: "", list: [], at: 0 };
  constructor(private readonly h: MedDayHost, private door: () => MedDayDoor) {}
  /** Gone at Lock and for the next person. */
  clear(): void { this.day = this.only = this.on = this.p = this.move = this.sure = ""; this.week = false; this.extra = { key: "", list: [], at: 0 }; }
  private today(): string { return medDayOf(this.h.M().clock(), this.h.tz()); }
  private now(): string { return this.day || this.today(); }
  private days(): string[] { return this.week ? medWeekOf(this.now(), this.h.firstDay()) : [this.now()]; }
  /** Midnight on the place's own clock; where the clock jumps over midnight, the first hour there is. */
  private start(day: string): number { return medMinuteOf(day, "00:00", this.h.tz()) ?? medMinuteOf(day, "01:00", this.h.tz())!; }
  private label(day: string, long = false): string { return new Intl.DateTimeFormat(this.h.locale(), { timeZone: "UTC", weekday: long ? "long" : "short", day: "numeric", month: long ? "long" : "short" }).format(Date.parse(`${day}T12:00:00Z`)); }
  /** Asks the cloud for the days on the screen; the last answer stays while there is no internet. */
  tick(now: number, open: boolean): void {
    const h = this.h, d = this.days(); if (!open || h.hidden() || !h.online() || !h.M().can(h.me(), "arrivals")) return;
    const key = `${d[0]}/${d.length}/${h.me()}`; if (key === this.extra.key && now - this.extra.at < 60_000) return; if (key !== this.extra.key) this.extra = { key, list: [], at: now }; else this.extra.at = now;
    void this.door().booked(h.me(), this.start(d[0]!) * 60, this.start(medDayAdd(d.at(-1)!, 1)) * 60).then((l) => { if (this.extra.key !== key || JSON.stringify(l) === JSON.stringify(this.extra.list)) return; this.extra.list = l; h.later(); }, () => undefined);
  }
  private btn(a: string, word: string, main = false, more = ""): string { return `<button class="${main ? "primary" : "secondary"}" data-act="md:${this.h.esc(a)}"${more}>${this.h.esc(word)}</button>`; }
  private box(id: string, label: string, eg: string, was: string, max = 10): string { const { esc, t } = this.h; return `<label class="field" for="f_${id}"><span>${esc(t(label))}</span><input id="f_${id}" data-field="${id}" value="${esc(this.h.f()[id] ?? was)}" placeholder="${esc(eg)}" maxlength="${max}"${max < 13 ? ' data-count="off"' : ""} autocomplete="off"></label>`; }
  private pick(id: string, label: string, all: readonly (readonly [string, string])[], was: string): string { const { esc, t } = this.h, v = this.h.f()[id] ?? was; return `<label class="field" for="f_${id}"><span>${esc(label ? t(label) : roomWordOf(t))}</span><select id="f_${id}" data-field="${id}">${all.map(([k, w]) => `<option value="${esc(k)}"${k === v ? " selected" : ""}${k ? "" : ' data-place="first"'}>${esc(w)}</option>`).join("")}</select></label>`; }
  private who(id: string): string { return this.h.staff().find((x) => x.id === id)?.name ?? ""; }
  private one(a: MedAppt): string {
    const { t, esc, h } = { ...this.h, h: this.h }, m = h.M(), past = a.at <= m.clock(), sub = [this.who(a.who), a.room ? h.room(a.room) : "", t("hc_minutes", { n: h.num(a.minutes) })].filter(Boolean).join(" · "), tag = a.off ? t(a.off === "person" ? "md_off_person" : a.off === "place" ? "md_off_place" : a.off === "missed" ? "md_missed" : "md_move") : a.came ? t("md_here") : "";
    const acts = this.on === a.id && !a.off ? `<div class="acts po-acts">${h.open(a.p) ? `<button class="secondary" data-act="open:${esc(a.p)}">${esc(t("hc_open_visit"))}</button>` : ""}${a.came ? "" : `${this.btn(`move:${a.id}`, t("md_move"))}${past ? this.btn(`missed:${a.id}`, t("md_missed")) : `${this.btn(`person:${a.id}`, t("md_off_person"))}${this.btn(`place:${a.id}`, t("md_off_place"))}`}`}</div>` : "";
    return `<li class="row"><div><strong>${esc(`${h.clock(a.at)} · ${h.name(a.p)}`)}</strong><span class="sub">${esc(sub)}</span></div>${tag ? `<span class="tag">${esc(tag)}</span>` : this.on === a.id ? "" : this.btn(`on:${a.id}`, t("mb_change"), false, ` aria-label="${esc(`${t("mb_change")}: ${h.clock(a.at)} ${h.name(a.p)}`)}"`)}${acts}</li>`;
  }
  private list(day: string): string {
    const h = this.h, from = this.start(day), until = this.start(medDayAdd(day, 1)), mine = medAppts(h.M(), from, until).filter((a) => a.off !== "moved" && (!this.only || (this.only.startsWith("r:") ? a.room === this.only.slice(2) : a.who === this.only)));
    const rows: [number, string][] = [...mine.map((a): [number, string] => [a.at, this.one(a)]), ...(this.only ? [] : this.extra.list.filter((x) => x.at >= from * 60 && x.at < until * 60).map((x): [number, string] => [x.at / 60, `<li class="row"><div><strong>${h.esc([h.clock(x.at / 60), x.p ? h.name(x.p) : ""].filter(Boolean).join(" · "))}</strong></div><span class="tag">${h.esc(h.t("md_online"))}</span></li>`]))];
    return rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join("")}</ul>` : `<p class="sub">${h.esc(h.t("hc_none"))}</p>`;
  }
  knownHtml(): string { const h = this.h, x = (h.f()["md_name"] ?? "").trim(), l = h.known(x); return `${l.length ? `<ul data-order="fixed" data-why="most_used">${l.map((p) => `<li class="row"><div><strong>${h.esc([h.name(p), h.born(p)].filter(Boolean).join(" · "))}</strong></div>${this.btn(`pick:${p}`, h.t("hl_choose"), true)}</li>`).join("")}</ul>` : ""}${x.length > 1 && !l.some((p) => h.name(p).toLowerCase() === x.toLowerCase()) ? `<div class="acts">${this.btn("add", h.t("hc_add"))}</div>` : ""}`; }
  private form(): string {
    const { t, esc } = this.h, h = this.h, old = this.move ? medAppts(h.M()).find((a) => a.id === this.move) : undefined; if (!this.p) return `${this.box("md_name", "md_person", t("hc_name_hint"), "", 60)}<div id="md_known" aria-live="polite">${this.knownHtml()}</div>`;
    const next = (): string => { const n = Math.ceil((h.M().clock() + 15) / 30) * 30; return medDayOf(n, h.tz()) === this.now() ? this.time(n) : "09:00"; };
    return `<p><strong>${esc(h.name(this.p))}</strong></p><div class="two">${this.box("md_on", "md_day", "2026-12-31", old ? medDayOf(old.at, h.tz()) : this.now())}${this.box("md_at", "md_time", "09:30", old ? this.time(old.at) : next(), 5)}${this.box("md_for", "md_minutes", "20", String(old?.minutes ?? HEALTH_REG.chart.day.usual), 3)}${this.pick("md_who", "md_who", [["", t("hl_choose")], ...h.staff().map((x) => [x.id, x.name] as const)], old?.who ?? (this.only && !this.only.startsWith("r:") ? this.only : ""))}${this.pick("md_room", "", [["", t("hl_choose")], ...h.rooms().map((r) => [r, h.room(r)] as const)], old?.room ?? (this.only.startsWith("r:") ? this.only.slice(2) : ""))}</div>
      <div class="acts">${this.btn("save", t(this.sure ? "md_sure" : this.move ? "md_move" : "hx_save"), !this.sure, " data-saves")}${this.btn("stop", t("back"))}</div>`;
  }
  private time(minute: number): string { return new Intl.DateTimeFormat("en-GB", { timeZone: this.h.tz(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(minute * 60_000); }
  html(notice: string): string {
    const { t, esc } = this.h, h = this.h, n = this.week ? 7 : 1, d = this.days(), form = `<section class="card" aria-labelledby="md_new"><h3 id="md_new">${esc(t(this.move ? "md_move" : "md_book"))}</h3>${this.form()}</section>`;
    return `<h2>${esc(t("md_tab"))}</h2>${notice}<div class="acts" role="group" aria-label="${esc(t("md_tab"))}">${this.btn("day", t("md_day"), false, ` aria-pressed="${!this.week}"`)}${this.btn("week", t("md_week"), false, ` aria-pressed="${this.week}"`)}${this.btn(`go:${medDayAdd(this.now(), -n)}`, this.label(medDayAdd(d[0]!, -n)))}${this.btn("go:", t("md_today"), false, ` aria-pressed="${this.now() === this.today()}"`)}${this.btn(`go:${medDayAdd(this.now(), n)}`, this.label(medDayAdd(d[0]!, n)))}</div>
      <label class="field" for="f_md_only"><span>${esc(t("md_show"))}</span><select id="f_md_only" data-field="md_only"><option value="" data-place="first">${esc(t("mb_filter_all"))}</option>${h.staff().map((x) => `<option value="${esc(x.id)}"${this.only === x.id ? " selected" : ""}>${esc(x.name)}</option>`).join("")}${h.rooms().map((r) => `<option value="r:${esc(r)}"${this.only === `r:${r}` ? " selected" : ""}>${esc(h.room(r))}</option>`).join("")}</select></label>
      ${this.p ? form : ""}${this.week ? `<div class="lines">${d.map((x) => `<section class="card" aria-label="${esc(this.label(x, true))}"><h3>${esc(this.label(x, true))}</h3>${this.list(x)}</section>`).join("")}</div>` : `<section class="card" aria-label="${esc(this.label(d[0]!, true))}"><h3>${esc(this.label(d[0]!, true))}</h3>${this.list(d[0]!)}</section>`}${this.p ? "" : form}`;
  }
  /** The coming appointments of one patient, on their own page. */
  patient(p: string): string { const h = this.h, l = medAppts(h.M(), h.M().clock()).filter((a) => a.p === h.M().id(p) && !a.off); return `<section class="card" aria-labelledby="md_next"><h3 id="md_next">${h.esc(h.t("hl_booking"))}</h3>${l.length ? `<ul data-order="fixed" data-why="time_size">${l.map((a) => `<li class="row"><div><strong>${h.esc(`${this.label(medDayOf(a.at, h.tz()))} · ${h.clock(a.at)}`)}</strong><span class="sub">${h.esc([this.who(a.who), a.room ? h.room(a.room) : ""].filter(Boolean).join(" · "))}</span></div></li>`).join("")}</ul>` : `<p class="sub">${h.esc(h.t("hc_none"))}</p>`}<div class="acts">${this.btn("book", h.t("md_book"))}</div></section>`; }
  /** A patient is chosen on their own page. */
  choose(p: string): void { this.p = p; this.move = this.sure = ""; }
  typed(id: string, value: string): boolean { if (id === "md_only") { this.only = this.h.staff().some((x) => x.id === value) || value.startsWith("r:") ? value : ""; this.h.draw(); return true; } if (id === "md_name") { const e = document.getElementById("md_known"); if (e) e.innerHTML = this.knownHtml(); return true; } return false; }
  private wipe(): void { for (const k of Object.keys(this.h.f())) if (k.startsWith("md_")) delete this.h.f()[k]; this.sure = ""; }
  private busy(l: readonly MedBusy[], x: { who: string; room: string }): string { return [...new Set(l.map((b) => this.h.t("md_busy", { name: b.what === "who" ? this.who(x.who) : b.what === "room" ? this.h.room(x.room) : this.h.name(this.p), time: this.h.clock(b.at) })))].join(" "); }
  act(a: string): boolean {
    if (!a.startsWith("md:")) return false; const h = this.h, M = h.M(), me = h.me(), i = a.indexOf(":", 3), k = i < 0 ? a.slice(3) : a.slice(3, i), v = i < 0 ? "" : a.slice(i + 1), f = h.f(), ok = (): void => { this.wipe(); this.on = this.p = this.move = ""; h.say({ level: "success", text: h.t("hc_saved") }); };
    if (k === "day" || k === "week") { this.week = k === "week"; this.on = ""; }
    else if (k === "go") { this.day = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ""; this.on = ""; this.wipe(); }
    else if (k === "on") this.on = v;
    else if (k === "pick") { if (M.patients().includes(v)) { this.wipe(); this.p = v; } }
    else if (k === "add") { const p = h.add((f["md_name"] ?? "").trim()); if (p) { this.wipe(); this.p = p; } }
    else if (k === "stop") { this.wipe(); this.p = this.move = ""; }
    else if (k === "move") { const x = medAppts(M).find((y) => y.id === v && !y.off); if (x) { this.wipe(); this.move = v; this.p = x.p; } }
    else if (k === "person" || k === "place" || k === "missed") { if (medApptOff(M, me, v, k).ok) ok(); }
    else if (k === "save" && this.p) {
      const old = this.move ? medAppts(M).find((x) => x.id === this.move) : undefined, val = (id: string): string => h.plain((f[id] ?? (document.getElementById(`f_${id}`) as HTMLInputElement | null)?.value ?? "").trim()), at = medMinuteOf(val("md_on"), val("md_at"), h.tz()), n = val("md_for"), x = { p: this.p, at: at ?? 0, minutes: /^\d{1,3}$/.test(n) ? Number(n) : 0, who: val("md_who"), room: val("md_room") }, key = JSON.stringify(x), bad = (field: string, text: string, how: string): void => { h.say({ level: "error", text: h.t(text), how: h.t(how), field: `f_${field}` }); };
      if (medMinuteOf(val("md_on"), "12:00", h.tz()) === null) bad("md_on", "hc_not_possible", "md_day"); else if (at === null) bad("md_at", "hc_not_possible", "md_time");
      else { const r = medAppt(M, me, { ...x, ...(old ? { moves: old.id } : {}), sure: this.sure === key }); if (r.ok) { this.day = val("md_on"); ok(); } else if (r.why === "busy" && "busy" in r) { this.sure = key; h.say({ level: "warning", text: this.busy(r.busy, x), how: h.t("md_time") }); } else if (r.why === "past") bad("md_on", "md_past", "md_day"); else if (r.why === "minutes") bad("md_for", "hc_not_possible", "md_minutes"); else bad("md_on", "hc_not_possible", "md_day"); }
    }
    h.draw(); return true;
  }
}

/** A stand-in for the cloud in demos: one appointment that LynkBooking brought, tomorrow. */
export class MedSandBooked implements MedDayDoor { constructor(private readonly net: () => boolean, private readonly all: () => MedBooked[]) {} async booked(_: string, start: number, until: number): Promise<MedBooked[]> { if (!this.net()) throw new Error("offline"); return this.all().filter((x) => x.at >= start && x.at < until); } }
