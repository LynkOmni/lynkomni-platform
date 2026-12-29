/** Around the lessons, on a guardian's phone (build section 9B; account.lynkomni.com/school/around), from ts/src/schoolaround.ts: times
 *  with teachers, clubs with a draw the family can check, trips with quiet help, the family's calendar, and the child's own page. */
import type { LiveSchool, ScRes } from "./schoollive.js";
import { sarIcs } from "./schoolaround.js";
import type { AgLine, LiveSchoolAround } from "./schoolaround.js";
import type { StExam } from "./schooltime.js";

export interface AgpHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; E: () => LiveSchool; A: () => LiveSchoolAround; me: () => string; child: () => string; kids: () => string[]; name: (id: string) => string; exams: () => readonly StExam[]; online: () => boolean;
  money: (n: number) => string; date: (d: string) => string; hour: (m: number) => string; weekday: (i: number) => string; card: (id: string, title: string, body: string) => string; row: (a: string, b: string, more?: string) => string; ul: (rows: string[], none?: string) => string; said: (r: ScRes) => void;
}
const AGP_KIND: Record<AgLine["kind"], string> = { event: "sch_ar_cal", closed: "sch_ar_no_school", exam: "sch_exam", trip: "cw_ab_trip", evening: "sch_ar_times", club: "sch_ar_clubs" };
export class FamilyAround {
  f: Record<string, string> = {}; private look = "";
  constructor(private o: AgpHost) {}
  reset(): void { this.f = {}; this.look = ""; }
  private e(k: string, v?: Record<string, string | number>): string { return this.o.esc(this.o.t(k, v)); }
  private btn(act: string, w: string, first = false, pressed?: boolean): string { return `<button class="${first ? "primary" : "secondary"}" data-act="ar:${act}"${pressed === undefined ? "" : ` aria-pressed="${pressed}"`}${this.o.online() ? "" : " disabled"}>${this.o.esc(w)}</button>`; }
  private times(): string {
    const o = this.o, A = o.A(), l = o.child(), d = o.E().today(), cls = o.E().learner(l)?.cls ?? "";
    return A.evenings.filter((x) => x.ok && x.day >= d && (!x.classes.length || x.classes.includes(cls))).map((x) => { const mine = A.mine(o.me(), x.id).filter((y) => y.learner === l), all = A.teachers(l), who = all.includes(this.f["teacher"] ?? "") ? this.f["teacher"]! : all[0] ?? "", open = d <= x.closes;
      return o.card(`ev${x.id}`, x.title, `<p>${o.esc(`${o.date(x.day)} · ${o.hour(x.from)} – ${o.hour(x.to)}`)}</p>${mine.length ? o.ul(mine.map((y) => o.row(`${o.hour(y.at)} · ${o.name(y.teacher)}`, y.speaks ? `${o.t("cw_sp_int")}: ${y.speaks}` : "", open ? this.btn(`unbook:${x.id}:${y.teacher}`, o.t("of_cancel")) : ""))) : ""}${!open ? "" : `<p class="note">${this.e("fam_until", { day: o.date(x.closes) })}</p><label class="mfield" for="ar_teacher"><span>${this.e("sch_role_teacher")}</span><select id="ar_teacher" data-in="ar:teacher">${all.map((y) => `<option value="${o.esc(y)}"${y === who ? " selected" : ""}>${o.esc(o.name(y))}</option>`).join("")}</select></label><label class="mfield" for="ar_lang"><span>${this.e("fam_lang")}</span><input id="ar_lang" data-in="ar:lang" value="${o.esc(this.f["lang"] ?? "")}" placeholder="${this.e("of_grid_eg", { x: "Kiswahili" })}" autocomplete="off"></label><div class="days" role="group" aria-label="${this.e("tc_y_free")}">${A.free(x.id, who).map((m) => this.btn(`book:${x.id}:${who}:${m}`, o.hour(m))).join("")}</div><p class="note">${this.e("fam_times_note")}</p>`}`); }).join("");
  }
  private clubs(): string {
    const o = this.o, l = o.child(), list = o.A().clubsFor(o.me(), l); if (!list.length) return "";
    return o.card("clubs", o.t("sch_ar_clubs"), `<p class="note">${this.e("sch_ar_club_rule")}</p>${list.map((c) => { const say = c.place === "in" ? "fam_club_in" : c.place === "offered" ? "fam_club_offer" : c.place === "waiting" ? "fam_club_wait" : c.place === "asked" ? "fam_club_asked" : "";
      return `<div class="ask"><p><strong dir="auto">${o.esc(c.name)}</strong></p><p>${o.esc(`${o.weekday(c.weekday)} · ${o.hour(c.from)} – ${o.hour(c.to)}`)}</p><p class="note">${o.esc([o.t("sch_ar_asked", { n: c.asked, all: c.places }), c.price ? o.money(c.price) : ""].filter(Boolean).join(" · "))}</p>${say ? `<p role="status">${this.e(say, { name: o.name(l), n: c.next ?? 0, day: o.date(c.until ?? c.closes) })}</p>` : ""}<div class="days">${c.place === "no" ? this.btn(`club:${c.id}`, o.t("fam_club_ask")) : c.place === "offered" ? `${this.btn(`seat:${c.id}:yes`, o.t("fam_take"), true)}${this.btn(`seat:${c.id}:no`, o.t("acl_no"))}` : c.place === "in" ? this.btn(`seat:${c.id}:no`, o.t("fam_club_leave")) : ""}</div><details class="ar-check"${this.look === c.id ? " open" : ""}><summary>${this.e("fam_check")}</summary><p>${this.e("fam_lock")}: <code dir="ltr">${o.esc(c.lock)}</code></p>${c.word ? `<p>${this.e("fam_word")}: <code dir="ltr">${o.esc(c.word)}</code></p>` : ""}</details></div>`; }).join("")}`);
  }
  private trips(): string {
    const o = this.o, list = o.A().tripsFor(o.me(), o.child()); if (!list.length) return "";
    return o.card("trips", o.t("ln_trips"), list.map((x) => { const help = this.f[`help${x.id}`] === "true" || (this.f[`help${x.id}`] === undefined && x.help), open = o.E().today() <= x.closes; return `<div class="ask"><p><strong dir="auto">${o.esc(x.title)}</strong></p><p>${o.esc(`${o.date(x.from)}${x.to !== x.from ? ` – ${o.date(x.to)}` : ""}${x.price ? ` · ${o.money(x.price)}` : ""}`)}</p><p dir="auto">${o.esc(x.text)}</p>${x.says === "differ" ? `<p role="status">${this.e("sch_ar_differ")}</p>` : ""}${x.off !== null ? `<p role="status">${this.e("fam_trip_off", { amount: o.money(x.off) })}</p>` : ""}${open ? `<p class="note">${this.e("sch_a_due")}: ${o.esc(o.date(x.closes))}</p>${x.price ? `<label class="tick"><input type="checkbox" data-in="ar:help${x.id}"${help ? " checked" : ""}><span>${this.e("fam_help")}</span></label><p class="note">${this.e("fam_help_note")}</p>` : ""}<div class="days" role="group" aria-label="${o.esc(x.title)}">${this.btn(`trip:${x.id}:yes`, o.t("fam_yes"), false, x.mine === true)}${this.btn(`trip:${x.id}:no`, o.t("fam_not_going"), false, x.mine === false)}</div>` : ""}</div>`; }).join(""));
  }
  private lines(): AgLine[] { const o = this.o; return o.A().calendar(o.me(), o.kids(), o.exams()); }
  private title(l: AgLine): string { const o = this.o; return `${l.kind === "event" ? "" : `${o.t(AGP_KIND[l.kind])}: `}${l.title}${l.learner ? ` (${o.name(l.learner)})` : ""}`; }
  private calendar(): string { const o = this.o, l = this.lines(); return o.card("cal", o.t("sch_ar_cal"), `${o.ul(l.slice(0, 12).map((x) => o.row(this.title(x), `${o.date(x.day)}${x.to !== x.day ? ` – ${o.date(x.to)}` : ""}${x.from !== null ? ` · ${o.hour(x.from)}` : ""}`)))}${l.length ? `<button class="secondary" data-act="ar:ics">${this.e("fam_cal_get")}</button>` : ""}`); }
  html(): string { const o = this.o; o.A().tick(); if (!o.A().speaks(o.me(), o.child())) return `<p class="note">${this.e("fam_nothing")}</p>`; const w = o.online() ? "" : `<p class="note">${this.e("fd_go_online")}</p>`; return `${w}${this.times()}${this.clubs()}${this.trips()}${this.calendar()}`; }
  act(rest: string): void {
    const [k = "", a = "", b = "", c = ""] = rest.split(":"), o = this.o, A = o.A(), me = o.me(), l = o.child();
    if (k === "ics") { const url = URL.createObjectURL(new Blob([sarIcs(this.lines(), (x) => this.title(x), o.t("sch_ar_cal"))], { type: "text/calendar" })), x = document.createElement("a"); x.href = url; x.download = "school.ics"; x.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); return; }
    if (!o.online()) return; if (k === "book") { const r = A.book(me, a, l, b, Number(c), this.f["lang"] ?? ""); o.said(r); if (r.ok) this.f["lang"] = ""; } else if (k === "unbook") o.said(A.unbook(me, a, l, b)); else if (k === "club") o.said(A.askClub(me, a, l)); else if (k === "seat") o.said(A.answerClub(me, a, l, b === "yes")); else if (k === "trip") { const help = this.f[`help${a}`]; o.said(A.sayTrip(me, a, l, b === "yes", help === undefined ? !!A.tripsFor(me, l).find((x) => x.id === a)?.help : help === "true")); }
  }
}
