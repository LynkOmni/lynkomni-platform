/** The school's day at a glance and plain questions (build section 9B; blueprint 80.16; rules in catalog/school.v1.json asking), drawn on
 *  LynkSchool's first page. What is about a person now is a live alert (ts/src/alertcard.ts): a roll call with someone missing, a learner
 *  still on the bus, words on the private line for those who may read them. The rest is LynkAssist's list of what waits for somebody, each
 *  with the page it is done on, and answers counted from the school's records. Nothing here decides or changes anything. */
import { alertNoteHtml } from "./alertcard.js";
import { saAnswer, saMay, saToday } from "./schoolassist.js";
import type { SaAsk, SaFact } from "./schoolassist.js";
import { SCHOOL } from "./school.generated.js";
import { SCHOOL_KIND } from "./schoolkinds.js";
import type { ScRes } from "./schoollive.js";
import { LiveSchoolNeeds } from "./schoolneeds.js";
import type { SchoolView } from "./schoolview.js";
import { shEsc } from "./schoolview.js";

const SDV_ASK: Record<SaAsk, string> = { here_today: "sch_d_q_here", away_today: "sch_d_q_away", often_away: "sch_d_q_often", class_here: "sch_d_q_class", class_marks: "sch_d_q_marks", fees_late: "sch_d_q_late", fees_soon: "sch_d_q_soon", class_size: "sch_d_q_size", no_teacher: "sch_d_q_cover", things_late: "sch_d_q_things" };
const SDV_FROM: Record<string, string> = { register: "of_page_sch_register", marks: "of_page_sch_marks", fees: "of_page_sch_fees", classes: "of_page_sch_learners", timetable: "of_page_sch_times", loans: "of_page_sch_meals" };

export class SchoolDayView {
  private asked: SaAsk | "" = "";
  /** What kind of school it is, and so which pages its menu shows. */
  N: LiveSchoolNeeds;
  constructor(private v: SchoolView) { this.N = new LiveSchoolNeeds(v.E); }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  private iso = (s: string): string => `\u2068${s}\u2069`;
  private cls(id: string): string { return this.v.E.cls(id)?.name ?? ""; }
  private none(): string { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
  /** About a person, now. The private line is told only to those who may read it, and never with its words. */
  alerts(): string {
    const v = this.v, facts = saToday(v.E, v.care.C, v.more.T, v.who), C = v.care.C, line = v.E.can(v.who, SCHOOL.care.incidents.private_read) ? C.line.filter((x) => !x.seen).length : 0, out: string[] = [];
    for (const f of facts) {
      if (f.what === "roll_open") out.push(alertNoteHtml(this.t, { word: "urgent", text: this.t("sch_roll_left", { n: f.n, all: C.rolls.find((r) => r.id === f.about)!.list.length }), how: this.t("sch_roll_how") }));
      if (f.what === "bus_waiting") out.push(alertNoteHtml(this.t, { word: "urgent", text: this.t("sch_d_bus", { bus: this.iso(C.routes.find((r) => r.id === f.about)?.name ?? ""), n: f.n }), how: this.t("sch_d_bus_how") }));
    }
    if (line) out.push(alertNoteHtml(this.t, { word: "urgent", text: this.t("sch_d_line", { n: line }), how: this.t("sch_d_line_how", { page: this.t("of_page_sch_health") }) }));
    return out.join("");
  }
  private fact(f: SaFact): [string, string] | null {
    const v = this.v, E = v.E;
    if (f.what === "register_open") return [this.t("sch_d_register", { cls: this.iso(this.cls(f.about)), n: f.n }), "of_page_sch_register"];
    if (f.what === "cover") return [this.t("sch_d_cover", { cls: this.iso(this.cls(f.about)) }), "of_page_sch_times"];
    if (f.what === "look_at") return [`${this.iso(v.name(f.about))}: ${f.source.endsWith("/in_a_row") ? this.t("sch_in_a_row", { n: f.n }) : this.t("sch_here", { share: v.c.share(f.n) })}`, "of_page_sch_register"];
    if (f.what === "marks_waiting") return [this.t("sch_d_marks", { work: this.iso(E.works.find((w) => w.id === f.about)?.title ?? ""), n: f.n }), "of_page_sch_marks"];
    if (f.what === "card_waiting") return [this.t("sch_cards_wait", { n: f.n }), "of_page_sch_cards"];
    if (f.what === "loan_late") return [this.t("sch_d_loan", { thing: this.iso(f.about), n: f.n }), "of_page_sch_meals"];
    return null;
  }
  html(): string {
    const v = this.v, facts = saToday(v.E, v.care.C, v.more.T, v.who), rows = facts.map((f) => this.fact(f)).filter((x) => x !== null);
    return `${v.section(this.t("sch_d_title"), rows.length ? v.table(["of_col_what", "gl_f_page"], rows.map(([a, b]) => [shEsc(a), shEsc(this.t(b))])) : `<p>${shEsc(this.t("sch_d_none"))}</p>`)}${this.ask()}${this.kind()}`;
  }
  private ask(): string {
    const v = this.v, may = saMay(v.E, v.who); if (!may.length) return "";
    return v.section(this.t("sch_d_ask"), `<p class="note">${shEsc(this.t("sch_d_rule"))}</p><div class="acl-form">${v.select("sdQ", "dq", "fb_col_question", may.map((q) => [q, this.t(SDV_ASK[q])]))}</div><div class="acl-acts">${v.btn("dask", "sch_d_answer", "primary")}</div>${this.asked && may.includes(this.asked) ? this.answer(this.asked) : ""}`);
  }
  private answer(q: SaAsk): string {
    const v = this.v, a = saAnswer(v.E, v.care.C, v.more.T, v.more.F, v.who, q); if (!a) return "";
    const num = (n: number | null): string => (n === null ? this.t("sch_u_few") : a.unit === "bp" ? v.c.share(n) : a.unit === "money" ? v.c.money(n) : String(n));
    const who = (x: string): string => v.E.cls(x)?.name ?? v.name(x), day = q === "fees_soon", col = q === "class_here" ? "sch_here_col" : q === "class_marks" ? "sch_term_mark" : a.unit === "money" ? "of_col_amount" : q === "often_away" ? "sch_absent" : q === "things_late" ? "acl_col_days_late" : q === "class_size" ? "of_page_sch_learners" : "sch_present";
    const big = q === "here_today" ? this.t("sch_d_a_here", { n: a.n!, all: a.of! }) : a.n !== null ? num(a.n) : "";
    const rows = q === "away_today" ? v.table(["sch_learner", "sch_class"], a.rows.map((r) => [`<bdi>${shEsc(who(r.about))}</bdi>`, `<bdi>${shEsc(who(r.more))}</bdi>`])) : q === "no_teacher" ? v.table(["sch_class", "sch_subject", "sch_lesson"], a.rows.map((r) => [`<bdi>${shEsc(who(r.about))}</bdi>`, `<bdi>${shEsc(r.more)}</bdi>`, String(r.n)]), [2])
      : v.table([day ? "of_col_date" : q === "things_late" ? "of_col_what" : q === "often_away" ? "sch_learner" : "sch_class", ...(a.rows.some((r) => r.more) ? [q === "class_marks" ? "sch_subject" : q === "things_late" ? "sch_learner" : "sch_class"] : []), col], a.rows.map((r) => [`<bdi>${shEsc(day ? r.about : who(r.about))}</bdi>`, ...(a.rows.some((y) => y.more) ? [`<bdi>${shEsc(who(r.more))}</bdi>`] : []), shEsc(num(r.n))]), [a.rows.some((r) => r.more) ? 2 : 1]);
    return `<div role="status"><h3>${shEsc(this.t(SDV_ASK[q]))}</h3>${big ? `<p><strong>${shEsc(big)}</strong></p>` : ""}${a.open ? `<p>${shEsc(this.t("sch_open", { n: a.open }))}</p>` : ""}${a.rows.length ? rows : big ? "" : this.none()}<p class="note">${shEsc(this.t("sch_d_source", { from: this.t(SDV_FROM[a.source]!), day: a.day }))}</p></div>`;
  }
  /** Does a page outside the menu hold something? Then the list says so, and nobody thinks it is gone. */
  private holds(page: string): boolean {
    const v = this.v, L = v.life.L, X = v.paths.P, W = v.wide.W, B = v.better.B, T = v.lead.X, M = v.kin.F, C = v.care.C, has: Record<string, number> = { sch_marks: v.E.works.length, sch_cards: v.E.cards.length, sch_times: v.more.T.tables.length, sch_exams: v.more.T.exams.length, sch_bank: v.bank.B.questions.length, sch_homework: T.homework.length, sch_plans: T.plans.length, sch_proud: M.cards.length + M.merits.length + M.items.length, sch_small: L.notes.length + L.stays.length, sch_house: L.beds.length + L.passes.length + Object.keys(L.limits).length,
      sch_skills: X.skills.length + X.packs.length, sch_courses: X.courses.length, sch_support: B.grants.length + B.sponsors.length, sch_better: B.goals.length, sch_shifts: W.shifts.length + W.houses.length, sch_after: W.plans.length, sch_around: v.around.A.clubs.length + v.around.A.trips.length + v.around.A.evenings.length + v.around.A.events.length, sch_room: v.room.R.plans.length + v.room.R.helps.length, sch_fields: v.own.O.fields.length, sch_reports: v.own.O.reports.length, sch_shop: v.own.O.items.length, sch_lockers: v.own.O.lockers.length, sch_bus: C.routes.length, sch_meals: C.served.length + C.loans.length, sch_returns: v.care.Y.returns.length };
    return (has[page] ?? 0) > 0;
  }
  private kind(): string {
    const v = this.v, N = this.N, lead = v.E.can(v.who, SCHOOL.menu.change), out = N.outside(), open = (p: string): string => `<button class="link" data-act="of:go:${p}">${shEsc(this.t("sch_e_open"))}</button>`, by = Object.keys(N.hand).filter((p) => N.hand[p]);
    if (!lead && !out.length) return "";
    const set = lead ? `<p class="note">${shEsc(this.t("sch_e_rule"))}</p>${N.kinds.length ? `<ul class="rows">${N.kinds.map((k) => `<li><strong>${shEsc(this.t(SCHOOL_KIND[k]!))}</strong>${v.btn(`edrop:${k}`, "gl_remove", "link")}</li>`).join("")}</ul>` : `<p>${shEsc(this.t("sch_e_all"))}</p>`}<div class="acl-form">${v.select("seK", "ekind", "sch_n_kind", Object.keys(SCHOOL_KIND).filter((k) => !N.kinds.includes(k)).map((k) => [k, this.t(SCHOOL_KIND[k]!)]))}</div><div class="acl-acts">${v.btn("eadd", "sch_e_add")}</div>` : "";
    const row = (p: string, on: boolean): string[] => [`<strong>${shEsc(this.t(`of_page_${p}`))}</strong>${!on && this.holds(p) ? `<br><span class="note">${shEsc(this.t("sch_e_has"))}</span>` : ""}`, `${open(p)}${lead ? v.btn(`${on ? "eout" : "eput"}:${p}`, on ? "sch_e_out" : "sch_e_put", "link") : ""}`];
    return v.section(this.t(lead ? "sch_e_title" : "sch_e_more"), `${set}${out.length || by.length ? `${lead && out.length ? `<h3>${shEsc(this.t("sch_e_more"))}</h3>` : ""}${v.table(["gl_f_page", "of_col_action"], [...by.map((p) => row(p, true)), ...out.map((p) => row(p, false))])}` : ""}`);
  }
  act(rest: string): boolean {
    const v = this.v, [k = "", a = ""] = rest.split(":"), did = (r: ScRes): boolean => v.said(r, "acl_ok_kept");
    const acts: Record<string, () => void> = { dask: () => { this.asked = (v.f["dq"] ?? "") as SaAsk; }, eadd: () => { if (did(this.N.addKind(v.who, v.f["ekind"] ?? ""))) v.f["ekind"] = ""; }, edrop: () => { did(this.N.dropKind(v.who, a)); }, eput: () => { did(this.N.put(v.who, a, true)); }, eout: () => { did(this.N.put(v.who, a, false)); } };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; go(); return true;
  }
}
