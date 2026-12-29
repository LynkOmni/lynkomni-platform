/** Around the lessons, on the school's own page (build section 9B; catalog/school.v1.json around): times with teachers, clubs, trips and
 *  the calendar, drawn with the parts of ts/src/schoolview.ts from ts/src/schoolaround.ts. Words live in web/office (prefix sch_ar_). */
import { LiveSchoolAround } from "./schoolaround.js";
import type { AgClub } from "./schoolaround.js";
import type { ScRes } from "./schoollive.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";

export const AGV_PAGES = ["sch_around"] as const;
const sarMin = (s: string): number => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
export const sarClock = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export class SchoolAroundView {
  private kept: LiveSchoolAround | null = null; private bill = "";
  constructor(private v: SchoolView) {}
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  get A(): LiveSchoolAround { const v = this.v; return this.kept?.school === v.E ? this.kept : (this.bill = "", this.kept = new LiveSchoolAround(v.E, v.more.F)); }
  why(w: string): string | null { const W: Record<string, string> = { asks_open: "sch_ar_why_early", time_taken: "sch_ar_why_taken", time_two: "sch_ar_why_same", places: "sch_why_places", time: "prp_check_what_you_typed" }; return W[w] ?? null; }
  private none(): string { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
  private day(d: string): string { return `<bdi class="sch-day">${shEsc(d)}</bdi>`; }
  private span(a: number, b: number): string { return `<bdi dir="ltr">${sarClock(a)}–${sarClock(b)}</bdi>`; }
  private who(l: readonly string[]): string { return l.map((x) => `<bdi>${shEsc(this.v.name(x))}</bdi>`).join(", ") || "–"; }
  weekday(i: number): string { return this.t((["fw_wd_1", "fw_wd_2", "fw_wd_3", "fw_wd_4", "fw_wd_5", "fw_wd_6", "fw_wd_7"] as const)[i]!); }
  private cls(id: string, key: string): string { return this.v.select(id, key, "sch_class", [["", this.t("cc_any")], ...this.v.classes()]); }

  private evenings(): string {
    const v = this.v, A = this.A, d = v.E.today(), l = A.evenings.filter((x) => x.day >= d);
    const one = l.map((x) => { const list = A.listFor(v.who, x.id); return `<h3 dir="auto">${shEsc(x.title)}</h3><p>${this.day(x.day)} · ${this.span(x.from, x.to)}</p>${x.ok ? (list.length ? v.table(["dr_f_time", "sch_role_teacher", "sch_learner", "of_col_who"], list.map((y) => [`<bdi dir="ltr">${sarClock(y.at)}</bdi>`, this.who([y.teacher]), this.who([y.learner]), `<bdi>${shEsc(y.who)}</bdi>${y.speaks ? `<br><span class="note">${shEsc(`${this.t("cw_sp_int")}: ${y.speaks}`)}</span>` : ""}`])) : this.none()) : `<div class="acl-acts">${v.btn(`arev:${x.id}`, "of_do_approve", "primary")}</div>`}`; }).join("");
    return v.section(this.t("sch_ar_times"), `${one}<div class="acl-form">${v.field("arA", "art", "ct_f_title", this.t("sch_ar_times_eg"))}${v.field("arB", "ard", "of_col_date", shAdd(d, 14))}${v.field("arC", "arf", "acl_f_from", "16:00")}${v.field("arD", "aru", "acl_f_to", "19:00")}${v.field("arE", "arm", "sch_ar_each", "10", "numeric")}${v.field("arF", "arc", "sch_ar_closes", shAdd(d, 12))}${this.cls("arG", "arcl")}</div><div class="acl-acts">${v.btn("arevadd", "acl_save")}</div>`);
  }
  private club(c: AgClub): string {
    const v = this.v, d = v.E.today(), n = (s: string): number => c.seats.filter((x) => x.state === s).length, wait = c.order.filter((l) => !c.seats.some((s) => s.learner === l)), here = c.here[d] ?? [];
    return `<h3 dir="auto">${shEsc(c.name)}</h3><p>${shEsc(this.weekday(c.weekday))} · ${this.span(c.from, c.to)} · ${this.who([c.leads])}${c.price ? ` · <bdi>${shEsc(v.c.money(c.price))}</bdi>` : ""}</p>${!c.opened ? `<p>${shEsc(this.t("sch_ar_asked", { n: c.asks.length, all: c.places }))} · ${shEsc(this.t("sch_ar_until"))}: ${this.day(c.closes)}</p><div class="acl-acts">${v.btn(`ardraw:${c.id}`, "sch_ar_draw")}</div>` : `<ul class="rows"><li><span>${shEsc(this.t("sch_ar_in", { n: n("in") }))}</span><span>${this.who(this.A.members(c.id))}</span></li><li><span>${shEsc(this.t("sch_ar_offered", { n: n("offered") }))}</span><span>${this.who(c.seats.filter((s) => s.state === "offered").map((s) => s.learner))}</span></li><li><span>${shEsc(this.t("sch_ar_wait", { n: wait.length }))}</span><span>${this.who(wait)}</span></li></ul>${this.A.members(c.id).length ? `<h4>${shEsc(this.t("sch_ar_here"))}</h4><div class="acl-acts">${this.A.members(c.id).map((l) => `<button class="secondary" data-act="of:sch:arcame:${c.id}:${l}" aria-pressed="${here.includes(l)}"><bdi>${shEsc(v.name(l))}</bdi></button>`).join("")}</div>` : ""}`}`;
  }
  private clubs(): string {
    const v = this.v, d = v.E.today(), days = [0, 1, 2, 3, 4, 5, 6].map((i): [string, string] => [String(i), this.weekday(i)]);
    return v.section(this.t("sch_ar_clubs"), `<p class="note">${shEsc(this.t("sch_ar_club_rule"))}</p>${this.A.clubs.map((c) => this.club(c)).join("")}<div class="acl-form">${v.field("acA", "acn", "crl_f_name", this.t("sch_ar_club_eg"))}${v.select("acB", "acl", "sch_ar_leads", v.E.staff.map((s) => [s.id, s.name]))}<label class="of-field" for="acC"><span>${shEsc(this.t("sch_ar_weekday"))}</span><select id="acC" data-order="fixed" data-why="time_size" data-in="of:sch:f:acw">${days.map(([a, b]) => `<option value="${a}"${(v.f["acw"] ?? "0") === a ? " selected" : ""}>${shEsc(b)}</option>`).join("")}</select></label>${v.field("acD", "acf", "acl_f_from", "15:00")}${v.field("acE", "act", "acl_f_to", "16:00")}${v.field("acF", "acp", "vt_places", "12", "numeric")}${v.field("acG", "acm", "of_price", "25.00", "decimal")}${v.field("acH", "acc", "sch_ar_until", shAdd(d, 7))}${this.cls("acI", "accl")}</div><div class="acl-acts">${v.btn("arcadd", "acl_save")}</div>`);
  }
  private trips(): string {
    const v = this.v, A = this.A, d = v.E.today(), one = A.trips.filter((x) => x.to >= d).map((x) => { const c = A.coming(x.id), help = A.helpAsked(v.who, x.id);
      return `<h3 dir="auto">${shEsc(x.title)}</h3><p>${this.day(x.from)}${x.to !== x.from ? ` – ${this.day(x.to)}` : ""}${x.price ? ` · <bdi>${shEsc(v.c.money(x.price))}</bdi>` : ""}</p><p dir="auto">${shEsc(x.text)}</p>${!x.ok ? `<div class="acl-acts">${v.btn(`artok:${x.id}`, "of_do_approve", "primary")}</div>` : `<p>${shEsc(this.t("sch_ar_coming", { n: c.yes.length, no: c.no.length, none: c.none.length }))}</p>${c.yes.length ? `<p>${this.who(c.yes)}</p>` : ""}${c.differ.length ? `<p><strong>${shEsc(this.t("sch_ar_differ"))}</strong>: ${this.who(c.differ)}</p>` : ""}${help?.length ? `<h4>${shEsc(this.t("sch_ar_help"))}</h4>${help.map((l) => `<p>${this.who([l])}</p><div class="acl-form">${v.field(`arh${l}`, `arh${l}`, "sch_ar_give", "10.00", "decimal")}</div><div class="acl-acts">${v.btn(`arhelp:${x.id}:${l}`, "acl_save")}</div>`).join("")}` : ""}${x.price && help ? `<div class="acl-acts">${v.btn(`arbill:${x.id}`, "sch_ar_bill")}</div>` : ""}`}`; }).join("");
    return v.section(this.t("ln_trips"), `${one}<div class="acl-form">${v.field("atA", "att", "ct_f_title", this.t("sch_a_eg"))}${v.field("atB", "atw", "sd_col_text", this.t("sch_a_text_eg"))}${v.field("atC", "atf", "acl_f_from", shAdd(d, 21))}${v.field("atD", "atu", "acl_f_to", shAdd(d, 21))}${v.field("atE", "atm", "of_price", "20.00", "decimal")}${v.field("atF", "atc", "sch_a_due", shAdd(d, 10))}${this.cls("atG", "atcl")}</div><div class="acl-acts">${v.btn("artadd", "acl_save")}</div>`);
  }
  private events(): string {
    const v = this.v, d = v.E.today(), rows = this.A.events.filter((x) => x.to >= d).sort((a, b) => (a.day < b.day ? -1 : 1)).map((x) => [`<strong dir="auto">${shEsc(x.title)}</strong>${x.closed ? `<br><span class="note">${shEsc(this.t("sch_ar_no_school"))}</span>` : ""}`, `${this.day(x.day)}${x.to !== x.day ? ` – ${this.day(x.to)}` : ""}${x.from !== null ? ` · <bdi dir="ltr">${sarClock(x.from)}</bdi>` : ""}`, shEsc(x.classes.map((c) => v.E.cls(c)?.name ?? c).join(", ") || this.t("cc_any")), `<div class="acl-acts">${x.ok ? "" : v.btn(`areok:${x.id}`, "of_do_approve", "link")}${v.btn(`aredrop:${x.id}`, "gl_remove", "link")}</div>`]);
    return v.section(this.t("sch_ar_cal"), `${rows.length ? v.table(["of_col_what", "of_col_date", "sch_class", "of_col_action"], rows) : this.none()}<div class="acl-form">${v.field("aeA", "aet", "ct_f_title", this.t("sch_ar_cal_eg"))}${v.field("aeB", "aed", "acl_f_from", shAdd(d, 9))}${v.field("aeC", "aeu", "acl_f_to", shAdd(d, 9))}${v.field("aeD", "aef", "dr_f_time", "09:00")}${this.cls("aeE", "aecl")}<label class="of-check"><input type="checkbox" data-in="of:sch:f:aec"${v.f["aec"] === "true" || v.f["aec"] === "on" ? " checked" : ""}><span>${shEsc(this.t("sch_ar_no_school"))}</span></label></div><div class="acl-acts">${v.btn("areadd", "acl_save")}</div>`);
  }
  draw(): string { this.A.tick(); return `${this.v.top("sch_around")}${this.evenings()}${this.clubs()}${this.trips()}${this.events()}`; }

  act(rest: string): boolean {
    const [k = "", a = "", b = ""] = rest.split(":"), v = this.v, f = v.f, A = this.A, w = v.who, did = (r: ScRes, word = "acl_ok_kept", x?: Record<string, string | number>): boolean => v.said(r, word, x), wipe = (...x: string[]): void => { for (const y of x) f[y] = ""; }, s = (x: string): string => (f[x] ?? "").trim(), one = (x: string): string[] => (s(x) ? [s(x)] : []), money = (x: string): number => (s(x) ? v.c.minor(s(x)) ?? NaN : 0);
    const acts: Record<string, () => void> = {
      arevadd: () => { if (did(A.addEvening(w, { title: s("art"), day: s("ard"), from: sarMin(s("arf")), to: sarMin(s("aru")), minutes: shInt(s("arm")), closes: s("arc"), classes: one("arcl") }))) wipe("art", "ard", "arf", "aru", "arm", "arc"); }, arev: () => did(A.okEvening(w, a)),
      arcadd: () => { if (did(A.addClub(w, { name: s("acn"), leads: s("acl"), weekday: Number(f["acw"] || 0), from: sarMin(s("acf")), to: sarMin(s("act")), places: shInt(s("acp")), price: money("acm"), term: v.termNow()?.id ?? "", classes: one("accl"), closes: s("acc") }))) wipe("acn", "acf", "act", "acp", "acm", "acc"); }, ardraw: () => did(A.draw(w, a)), arcame: () => did(A.came(w, a, b)),
      artadd: () => { if (did(A.addTrip(w, { title: s("att"), text: s("atw"), from: s("atf"), to: s("atu") || s("atf"), price: money("atm"), classes: one("atcl"), closes: s("atc") }))) wipe("att", "atw", "atf", "atu", "atm", "atc"); }, artok: () => did(A.okTrip(w, a)), arhelp: () => { if (did(A.giveHelp(w, a, b, money(`arh${b}`)))) wipe(`arh${b}`); }, arbill: () => { const r = A.billTrip(w, a, v.termNow()?.id ?? ""); did(r, "sch_ar_billed", { n: r.made.length, left: r.waiting.length }); },
      areadd: () => { if (did(A.addEvent(w, { title: s("aet"), day: s("aed"), to: s("aeu") || s("aed"), from: s("aef") ? sarMin(s("aef")) : null, classes: one("aecl"), closed: f["aec"] === "true" || f["aec"] === "on" }))) wipe("aet", "aed", "aeu", "aef", "aec"); }, areok: () => did(A.okEvent(w, a)), aredrop: () => did(A.dropEvent(w, a)),
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; go(); return true;
  }
  /** The labelled sample: an evening with a time taken, a club after its draw, a trip with quiet help, and a day in the calendar. */
  sample(s: { zoe: string; kai: string; lea: string }): void {
    const v = this.v, A = this.A, d = v.E.today(), t = (k: string): string => this.t(k), term = v.termNow()?.id ?? "", unit = v.c.minor("1") ?? 1, cls = v.E.learner(s.zoe)?.cls ?? "", e = A.addEvening("omar", { title: t("sch_ar_times_eg"), day: shAdd(d, 12), from: 960, to: 1080, minutes: 10, closes: shAdd(d, 10), classes: [] }).id!; A.okEvening("ama", e); const g = v.E.guardians.find((x) => x.learner === s.zoe)!.person; A.book(g, e, s.zoe, A.teachers(s.zoe)[0]!, 970, "Kiswahili");
    A.addClub("omar", { name: t("sch_ar_club_eg"), leads: "ben", weekday: 2, from: 900, to: 960, places: 12, price: 25 * unit, term, classes: [], closes: shAdd(d, 5) }); A.askClub(g, A.clubs[0]!.id, s.zoe); const tr = A.addTrip("tia", { title: t("sch_a_eg"), text: t("sch_a_text_eg"), from: shAdd(d, 21), to: shAdd(d, 21), price: 20 * unit, classes: cls ? [cls] : [], closes: shAdd(d, 9) }).id!; A.okTrip("ama", tr); A.sayTrip(g, tr, s.zoe, true, true);
    const x = A.addEvent("omar", { title: t("sch_ar_cal_eg"), day: shAdd(d, 8), to: shAdd(d, 8), from: 540, classes: [], closed: false }).id!; A.okEvent("ama", x);
  }
}
