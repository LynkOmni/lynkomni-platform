/** LynkSchool in the browser and the Business app (build section 9B; catalog/school.v1.json): the school's day, learners and their
 *  guardians, the attendance register, marks and report cards. Pages are drawn only here, from LynkSchool's engine
 *  (ts/src/schoollive.ts), which works on its own with no other LynkOmni product. A flag is something to look at, never a verdict, and a
 *  card is never held back because of money. Words live in web/office (prefix sch_). The host binds data-act and data-in (of:sch:...). */
import type { PlaceBook } from "./placebook.js";
import { LiveNamePass, NpDesk } from "./namepass.js";
import { SCHOOL } from "./school.generated.js";
import { LiveSchool, scCommentParts } from "./schoollive.js";
import type { ScCard, ScHere, ScLimit, ScRes, ScStaff } from "./schoollive.js";
import { SM_PAGES, SchoolMore } from "./schoolmore.js";
import { SchoolAcademyView } from "./schoolacademyview.js";
import type { SkSource } from "./schoollinks.js";
import { SQ_PAGES, SchoolCareView } from "./schoolcareview.js";
import type { LkInvoicer } from "./propertylinks.js";
import { SB_PAGES, SchoolBankView } from "./schoolbankview.js";
import { SL_PAGES, SchoolTeachView } from "./schoolteachview.js";
import { SchoolRotaView } from "./schoolrotaview.js";
import { SLF_PAGES, SchoolLifeView } from "./schoollifeview.js";
import { SPV_PAGES, SchoolPathsView } from "./schoolpathsview.js";
import { SBV_PAGES, SchoolBetterView } from "./schoolbetterview.js";
import { SchoolPublicView } from "./schoolpublicview.js";
import { SWV_PAGES, SchoolWideView } from "./schoolwideview.js";
import { SF_PAGES, SchoolFamilyView } from "./schoolfamilyview.js";
import { SchoolDayView } from "./schooldayview.js";
import { AGV_PAGES, SchoolAroundView } from "./schoolaroundview.js";
import { SchoolOwnView, SOV_PAGES } from "./schoolownview.js";
import { SchoolRoomView, SRV_PAGES } from "./schoolroomview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface ShCtx { /** Where the business's own places are (MAP). */ places?: PlaceBook; /** The languages this page carries and a word in one of them, for a letter or a report card in two languages. */ langs?: () => { code: string; name: string; dir: "ltr" | "rtl" }[]; say?: (lang: string, k: string, v?: Record<string, string | number>) => string; t: Tf; icon: (id: string) => string; today: string; /** A share in basis points, written the reader's way. */ share: (bp: number) => string; /** Money in the books' own currency: written, and read back from what a person typed (null when it is not an amount). */ money: (minor: number) => string; minor: (text: string) => number | null; currency: () => string; /** Seconds the school's clock is ahead of UTC. */ offset: () => number; /** LynkInv, when the business uses it. */ invoicer?: () => LkInvoicer | null; /** A guardian's legal name from their account's own gate, after their yes. */ legal?: (person: string) => string | null; /** Who a class or a house chose in LynkVote (services/vote_bridge.py). */ elected?: () => { learner: string; role: string }[]; /** LynkAcademy, when the school uses it. */ academy?: () => SkSource | null }
export const SCH_PAGES = ["sch_today", "sch_learners", "sch_register", "sch_marks", "sch_cards", ...SM_PAGES, ...SB_PAGES, ...SL_PAGES, ...SF_PAGES, ...SLF_PAGES, ...SPV_PAGES, ...SBV_PAGES, ...SWV_PAGES, ...AGV_PAGES, ...SRV_PAGES, ...SOV_PAGES, ...SQ_PAGES] as const;
export const shEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The sample's staff; a real school's own staff come from LynkHR or its own list. */
const SH_STAFF: readonly ScStaff[] = [{ id: "ama", name: "Ama", role: "head" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "ben", name: "Ben", role: "teacher" },
  { id: "olu", name: "Olu", role: "owner" }, { id: "bea", name: "Bea", role: "bursar" }, { id: "nia", name: "Nia", role: "nurse" }, { id: "cleo", name: "Cleo", role: "counsellor" }, { id: "dan", name: "Dan", role: "driver" }];
export const shInt = (s: string): number => (/^\d{1,5}$/.test(s.trim()) ? Number(s.trim()) : NaN);
export const shAdd = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export class SchoolView {
  who = "ama"; note: { ok: boolean; text: string; how?: string } | null = null; sampleOn = false; open = "";
  f: Record<string, string> = {};
  E: LiveSchool; private told = 0; private n = 0;
  /** Admissions, fees, the timetable and exams (ts/src/schoolmore.ts). */
  more: SchoolMore;
  /** Care, the gate, the bus, meals, records and returns (ts/src/schoolcareview.ts). */
  care: SchoolCareView;
  /** The question bank and quizzes (ts/src/schoolbankview.ts). */
  bank: SchoolBankView;
  /** Lessons, homework and learning plans (ts/src/schoolteachview.ts). */
  lead: SchoolTeachView;
  /** Messages, forms, student cards and achievements (ts/src/schoolfamilyview.ts). */
  kin: SchoolFamilyView;
  /** Small children, the boarding house and money paid ahead (ts/src/schoollifeview.ts). */
  life: SchoolLifeView;
  /** Skills, courses, reciting, therapy and lesson packs (ts/src/schoolpathsview.ts). */
  paths: SchoolPathsView;
  /** Grants, sponsors, the school's plan and the comparison (ts/src/schoolbetterview.ts). */
  better: SchoolBetterView;
  /** Shifts, houses, after school, letters and exam lists (ts/src/schoolwideview.ts). */
  wide: SchoolWideView;
  /** The public page and a group's missing teachers (ts/src/schoolpublicview.ts). */
  pub: SchoolPublicView;
  /** What needs somebody today, and plain questions (ts/src/schooldayview.ts). */
  brief: SchoolDayView;
  /** The supervision rota on the timetable page (ts/src/schoolrotaview.ts). */
  rota: SchoolRotaView;
  /** Who gave their legal name for an enrolment (ts/src/namepass.ts). */
  legal: NpDesk; readonly acad = new SchoolAcademyView(this); /** Times with teachers, clubs, trips and the calendar (ts/src/schoolaroundview.ts). */ readonly around = new SchoolAroundView(this); /** Seating, groups and course advice (ts/src/schoolroomview.ts). */ readonly room = new SchoolRoomView(this); /** Own fields, own reports, the shop and lockers (ts/src/schoolownview.ts). */ readonly own = new SchoolOwnView(this);
  private fresh(): NpDesk { return new NpDesk(new LiveNamePass(() => this.c.today, (person) => (this.sampleOn ? `${person} Example` : this.c.legal?.(person) ?? null)), (k, x) => this.t(k, x), "npread", (a, w) => this.btn(a, w, "link")); }
  constructor(readonly c: ShCtx) { this.E = this.make(); this.legal = this.fresh(); this.more = new SchoolMore(this); this.care = new SchoolCareView(this); this.bank = new SchoolBankView(this); this.lead = new SchoolTeachView(this); this.kin = new SchoolFamilyView(this); this.life = new SchoolLifeView(this); this.paths = new SchoolPathsView(this); this.better = new SchoolBetterView(this); this.wide = new SchoolWideView(this); this.brief = new SchoolDayView(this); this.pub = new SchoolPublicView(this); this.rota = new SchoolRotaView(this); }
  private make(): LiveSchool { return new LiveSchool(SH_STAFF, () => this.c.today, () => Math.floor(Date.parse(`${this.c.today}T08:00:00Z`) / 1000) - this.c.offset() + ++this.n, () => { this.told++; }); }
  get S(): LiveSchool { return this.E; }
  reset(): void { this.note = null; this.open = ""; }
  t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);

  // ---- parts ----
  role(r: string): string { return this.t(r === "head" ? "sch_role_head" : r === "teacher" ? "sch_role_teacher" : r === "owner" ? "of_role_owner" : r === "bursar" ? "sch_role_bursar" : r === "nurse" ? "sch_role_nurse" : r === "counsellor" ? "sch_role_counsellor" : r === "driver" ? "fb_focus_driver" : "of_dept_office"); }
  name(id: string): string { return this.E.staff.find((s) => s.id === id)?.name ?? this.E.learner(id)?.name ?? id; }
  btn(act: string, word: string, cls = "secondary", v?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:sch:${shEsc(act)}">${shEsc(this.t(word, v))}</button>`; }
  field(id: string, key: string, label: string, eg: string, mode = "text"): string { return `<label class="of-field" for="${id}"><span>${shEsc(this.t(label))}</span><input id="${id}" data-in="of:sch:f:${key}" inputmode="${mode}" autocomplete="off" value="${shEsc(this.f[key] ?? "")}" placeholder="${shEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
  select(id: string, key: string, label: string, opts: readonly (readonly [string, string])[]): string {
    if (!opts.some(([a]) => a === this.f[key])) this.f[key] = opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${shEsc(this.t(label))}</span><select id="${id}" data-in="of:sch:f:${key}">${opts.map(([a, b]) => `<option value="${shEsc(a)}"${a === this.f[key] ? " selected" : ""}>${shEsc(b)}</option>`).join("")}</select></label>`;
  }
  table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${shEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${shEsc(h[i])}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  section(title: string, body: string): string { return `<section class="of-form"><h2>${shEsc(title)}</h2>${body}</section>`; }
  top(page: string): string {
    const n = !this.note ? "" : noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.note.how ?? this.t("wf_fix") });
    const who = `<label class="of-field acl-who" for="schWho"><span>${shEsc(this.t("acl_working_as"))}</span><select id="schWho" data-in="of:sch:who">${this.E.staff.map((s) => `<option value="${s.id}"${s.id === this.who ? " selected" : ""}>${shEsc(`${s.name} · ${this.role(s.role)}`)}</option>`).join("")}</select></label>`;
    return `<h1>${shEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${shEsc(this.t("sch_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${shEsc(this.t(`sch_rule_${page.slice(4)}`))}</p>`;
  }
  private why(w: string): { text: string; how?: string } {
    if (w === "not_allowed") return { text: this.t("sch_why_not_allowed"), how: this.t("fd_ask_manager") };
    if (w === "own_work") return { text: this.t("acl_why_own"), how: this.t("fd_ask_manager") };
    if (w === "days" || w === "terms_overlap") return { text: this.t(w === "days" ? "cm_why_day" : "sch_why_terms") };
    if (w === "reason_missing") return { text: this.t("ct_why_reason") };
    const more = this.more.why(w) ?? this.care.why(w) ?? this.bank.why(w) ?? this.lead.why(w) ?? this.kin.why(w) ?? this.rota.why(w) ?? this.life.why(w) ?? this.paths.why(w) ?? this.better.why(w) ?? this.wide.why(w) ?? this.around.why(w) ?? this.room.why(w) ?? this.own.why(w); if (more) return { text: this.t(more) };
    return { text: this.t(w === "name" || w === "subject" ? "crl_why_name" : w === "marks_missing" || w === "comment_missing" ? `sch_why_${w}` : w === "paper_missing" ? "sch_why_paper" : w === "changed_since" ? "sch_why_changed" : w === "weights_over" || w === "weight" ? "sch_why_weights" : w === "points" || w === "max" ? "sch_why_points" : w === "class" ? "sch_why_class" : w === "no_school" ? "sch_closed" : "sd_why_state") };
  }
  said(r: ScRes, word = "acl_ok_kept", v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(word, v) } : { ok: false, ...this.why(r.why ?? "") }; return r.ok; }
  classes(): [string, string][] { return this.E.classes.map((c) => [c.id, c.name]); }
  termNow() { const d = this.c.today; return this.E.terms.find((t) => t.from <= d && d <= t.to) ?? this.E.terms.at(-1); }
  private share(bp: number | null): string { return bp === null ? "–" : this.c.share(bp); }

  // ---- pages ----
  draw(page: string): string {
    if (!this.E.classes.length && page !== "sch_learners") return `${this.top(page)}<div class="of-empty"><p>${shEsc(this.t("sd_none"))}</p><p class="note">${shEsc(this.t("sch_first"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`;
    if ((SM_PAGES as readonly string[]).includes(page)) return this.more.draw(page);
    if ((SB_PAGES as readonly string[]).includes(page)) return this.bank.draw(page);
    if ((SL_PAGES as readonly string[]).includes(page)) return this.lead.draw(page);
    if ((SF_PAGES as readonly string[]).includes(page)) return this.kin.draw(page);
    if ((SLF_PAGES as readonly string[]).includes(page)) return this.life.draw(page);
    if ((SPV_PAGES as readonly string[]).includes(page)) return this.paths.draw(page);
    if ((SBV_PAGES as readonly string[]).includes(page)) return this.better.draw(page);
    if ((SWV_PAGES as readonly string[]).includes(page)) return this.wide.draw(page);
    if ((AGV_PAGES as readonly string[]).includes(page)) return this.around.draw();
    if ((SRV_PAGES as readonly string[]).includes(page)) return this.room.draw();
    if ((SOV_PAGES as readonly string[]).includes(page)) return this.own.draw(page);
    if ((SQ_PAGES as readonly string[]).includes(page)) return this.care.draw(page) + (page === "sch_health" ? this.paths.therapy() : "");
    return page === "sch_today" ? this.todayPage() : page === "sch_learners" ? this.learnersPage() : page === "sch_register" ? this.registerPage() : page === "sch_marks" ? this.marksPage() : page === "sch_cards" ? this.cardsPage() : "";
  }
  private todayPage(): string {
    const E = this.E, d = this.c.today, on = E.isSchoolDay(d);
    const rows = E.classes.map((c) => { const roll = E.roll(c.id), left = E.open(c.id, d).length, s = E.session(c.id, d), k = (m: ScHere): number => roll.filter((l) => s?.ticks[l.id]?.at(-1)?.mark === m).length;
      return [`<strong>${shEsc(c.name)}</strong><br><span class="note">${shEsc(this.name(c.teacher))}</span>`, String(roll.length), String(k("present") + k("late")), String(k("absent")), String(left), left && on ? this.btn(`goto:${c.id}`, "of_page_sch_register", "link") : ""]; });
    return `${this.top("sch_today")}${this.brief.alerts()}${on ? "" : noticeHtml(this.t, { level: "info", text: this.t("sch_closed") })}${this.table(["sch_class", "of_page_sch_learners", "sch_present", "sch_absent", "sch_unmarked", "of_col_action"], rows, [1, 2, 3, 4])}${this.brief.html()}`;
  }

  private lg = new DataGrid("sch", [], 0); private lgWhy: (string | null)[] = [];
  private grid(): DataGrid {
    const cols: GridCol[] = [{ key: "name", label: "sch_learner", kind: "text", eg: "Zoe" }, { key: "cls", label: "sch_class", kind: "choice", options: this.classes() }, { key: "who", label: "sch_guardian", kind: "text", eg: "Nadia" }, { key: "home", label: "of_entity_household", kind: "text", eg: "1" }];
    const g = new DataGrid("sch", cols, 0, { cls: this.classes()[0]?.[0] ?? "" }); g.rows = this.lg.rows.length ? this.lg.rows : [0, 1].map(() => ({ name: "", cls: this.classes()[0]?.[0] ?? "", who: "", home: "" }));
    (g as unknown as { pasted: string }).pasted = (this.lg as unknown as { pasted: string }).pasted ?? ""; this.lg = g; return g;
  }
  private saveLearners(): void {
    const g = this.grid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = []; let good = 0;
    for (const r of rows) {
      const x = this.E.enrol(this.who, { name: r["name"] ?? "", adult: false, cls: r["cls"] ?? "" });
      if (!x.ok) { keep.push(r); why.push(x.why === "name" ? "crl_why_name" : x.why === "class" ? "sch_why_class" : x.why === "not_allowed" ? "sch_why_not_allowed" : "sd_why_state"); continue; }
      const p = (r["who"] ?? "").trim(); if (p) this.E.addGuardian(this.who, x.id!, p, (r["home"] ?? "").trim() || p, ""); good++;
    }
    g.rows = keep; if (!keep.length) g.reset(2); this.lgWhy = why;
    this.note = !rows.length ? { ok: false, text: this.t("crl_why_name") } : why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private limitWord(l: ScLimit): string { return this.t(l === "none" ? "sch_limit_none" : l === "no_records" ? "sch_limit_records" : "sch_limit_contact"); }
  private learnersPage(): string {
    const E = this.E, all = E.learners.filter((l) => l.state === "enrolled"), l = E.learner(this.open);
    const rows = all.map((x) => [`<strong>${shEsc(x.name)}</strong>`, shEsc(x.cls ? E.cls(x.cls)!.name : ""), shEsc(E.guardians.filter((g) => g.learner === x.id).map((g) => g.person).join(", ") || "–"), this.btn(`open:${x.id}`, "sc_show")]);
    const g = l ? E.guardians.filter((x) => x.learner === l.id) : [];
    const one = l ? this.section(l.name, `${g.length ? this.table(["sch_guardian", "of_entity_household", "sch_limit"], g.map((x) => [shEsc(x.person), shEsc(x.household), shEsc(this.limitWord(x.limit))])) : `<p class="note">${shEsc(this.t("so_none"))}</p>`}
      <div class="acl-form">${this.field("schGName", "gname", "sch_guardian", "Nadia")}${this.field("schGHome", "ghome", "of_entity_household", "1")}</div><div class="acl-acts">${this.btn("guardian", "sch_add_guardian")}</div>
      ${g.length ? `<h3>${shEsc(this.t("sch_limit"))}</h3><div class="acl-form">${this.select("schLWho", "lwho", "sch_guardian", g.map((x) => [x.person, x.person]))}${this.select("schLim", "lim", "sch_limit", SCHOOL.record.guardians.limits.map((x) => [x, this.limitWord(x)]))}${this.field("schPaper", "paper", "sch_paper", this.t("sch_paper_eg"))}</div><div class="acl-acts">${this.btn("limit", "acl_save")}</div>` : ""}${this.legal.html("school_enrolment", l.id, g.filter((x) => x.limit !== "no_contact").map((x) => ({ id: x.person, name: x.person })))}`) : "";
    const setup = this.section(this.t("sch_add_class"), `<div class="acl-form">${this.field("schCName", "cname", "crl_f_name", "Primary 4")}${this.select("schCT", "cteacher", "sch_role_teacher", E.staff.filter((s) => s.role === "teacher").map((s) => [s.id, s.name]))}${this.field("schCS", "csubjects", "sch_subjects", this.t("sch_subjects_eg"))}</div><div class="acl-acts">${this.btn("class", "acl_save")}${E.classes.length ? "" : this.btn("sample", "so_load_sample", "primary")}</div>`)
      + this.section(this.t("sch_add_term"), `${E.terms.length ? `<ul class="rows">${E.terms.map((x) => `<li><span>${shEsc(`${x.name} · ${x.from} – ${x.to}`)}</span></li>`).join("")}</ul>` : ""}<div class="acl-form">${this.field("schTName", "tname", "crl_f_name", "2026-1")}${this.field("schTF", "tfrom", "so_f_promo_from", "2026-09-07", "numeric")}${this.field("schTT", "tto", "so_f_promo_to", "2026-12-18", "numeric")}</div><div class="acl-acts">${this.btn("term", "acl_save")}</div>`);
    return `${this.top("sch_learners")}${rows.length ? this.table(["sch_learner", "sch_class", "sch_guardian", "of_col_action"], rows) : `<div class="of-empty"><p>${shEsc(this.t("sd_none"))}</p><p class="note">${shEsc(this.t("sch_first"))}</p></div>`}${one}
      ${E.classes.length ? this.section(this.t("sch_add_learners"), `${this.grid().html(this.c.t, shEsc, "of:sch:grid", this.lgWhy)}<div class="acl-acts">${this.btn("learners", "acl_save", "primary")}</div>`) : ""}${E.learners.length ? this.acad.listBox() : ""}${setup}`;
  }

  cls(): string { if (!this.E.cls(this.f["cls"] ?? "")) this.f["cls"] = this.E.classes[0]?.id ?? ""; return this.f["cls"]!; }
  hereWord(m: ScHere | undefined): string { return this.t(m === "present" ? "sch_present" : m === "late" ? "sch_late" : m === "absent" ? "sch_absent" : m === "excused" ? "sch_excused" : "sch_unmarked"); }
  private registerPage(): string {
    const E = this.E, cls = this.cls(), day = (this.f["day"] ||= this.c.today), s = E.session(cls, day), term = this.termNow(), on = E.isSchoolDay(day);
    const rows = E.roll(cls).filter((l) => l.since <= day).map((l) => { const m = s?.ticks[l.id]?.at(-1), h = term ? E.here(l.id, term.from, term.to) : null;
      const acts = (["present", "late", "absent", "excused"] as const).filter((x) => x !== m?.mark).map((x) => `<button class="link" data-act="of:sch:tick:${l.id}:${x}">${shEsc(this.hereWord(x))}</button>`).join(" ");
      return [`<strong>${shEsc(l.name)}</strong>`, `${shEsc(this.hereWord(m?.mark))}${m?.reason ? `<br><span class="note">${shEsc(m.reason)}</span>` : ""}`, shEsc(this.share(h?.bp ?? null)), acts]; });
    const open = E.open(cls, day).length;
    return `${this.top("sch_register")}<div class="acl-form">${this.select("schRCls", "cls", "sch_class", this.classes())}${this.field("schRDay", "day", "of_col_date", "2026-11-20", "numeric")}${this.field("schRWhy", "why", "sch_change_why", this.t("sch_why_eg"))}</div>
      ${on ? "" : noticeHtml(this.t, { level: "info", text: this.t("sch_closed") })}<p class="note">${shEsc(this.t("sch_open", { n: open }))}${this.told ? ` · ${shEsc(this.t("sch_told", { n: this.told }))}` : ""}</p>
      ${rows.length ? this.table(["sch_learner", "of_col_state", "sch_here_col", "of_col_action"], rows, [2]) : `<p class="note">${shEsc(this.t("so_none"))}</p>`}${open && on ? `<div class="acl-acts">${this.btn("allhere", "sch_all_here", "primary")}</div>` : ""}${open && on ? this.acad.hereBox() : ""}`;
  }

  private marksPage(): string {
    const E = this.E, cls = this.cls(), c = E.cls(cls)!, term = this.termNow(); if (!term) return `${this.top("sch_marks")}<p class="note">${shEsc(this.t("sch_first"))}</p>`;
    const pick = this.select("schMSub", "subject", "sch_subject", c.subjects.map((s) => [s.subject, s.subject])), subject = this.f["subject"]!, works = E.works.filter((w) => w.cls === cls && w.subject === subject && w.term === term.id);
    const w = works.find((x) => x.id === this.f["work"]) ?? works.at(-1); if (w) this.f["work"] = w.id;
    const rows = E.roll(cls).map((l) => { const m = w ? E.markOf(w.id, l.id) : undefined, s = E.subject(l.id, cls, subject, term.id);
      const mine = !w ? "–" : m?.state === "proposed" ? `${m.points} / ${w.max}<br><span class="note">${shEsc(this.t("sch_proposed"))}</span>` : m ? (m.points === null ? shEsc(`${this.t("sch_excused")}: ${m.excused}`) : `${m.points} / ${w.max}`) : shEsc(this.t("acl_acq_missing"));
      const box = w ? `<input id="schP${l.id}" aria-label="${shEsc(`${this.t("pl_col_points")} · ${l.name}`)}" data-in="of:sch:f:pts-${l.id}" inputmode="numeric" autocomplete="off" value="${shEsc(this.f[`pts-${l.id}`] ?? "")}" placeholder="${shEsc(this.t("of_grid_eg", { x: String(Math.round(w.max * 0.7)) }))}">${m?.state === "proposed" ? `<div class="acl-acts">${this.btn(`confirm:${l.id}`, "sch_confirm")}</div>` : ""}` : "";
      return [`<strong>${shEsc(l.name)}</strong>`, mine, `${shEsc(this.share(s.bp))}${s.band ? ` · ${shEsc(s.band)}` : ""}`, box]; });
    return `${this.top("sch_marks")}<div class="acl-form">${this.select("schMCls", "cls", "sch_class", this.classes())}${pick}${works.length ? this.select("schMWork", "work", "sch_work", works.map((x) => [x.id, `${x.title} · ${this.share(x.weight)}`])) : ""}${this.field("schMWhy", "why", "sch_change_why", this.t("sch_why_eg"))}</div>
      <p class="note">${shEsc(`${term.name} · ${term.from} – ${term.to}`)}</p>${works.length ? `${this.table(["sch_learner", "sch_mark", "sch_term_mark", "pl_col_points"], rows, [2])}<div class="acl-acts">${this.btn("marks", "acl_save", "primary")}</div>` : `<p class="note">${shEsc(this.t("so_none"))}</p>`}
      ${this.acad.marksBox()}${this.section(this.t("sch_add_work"), `<div class="acl-form">${this.field("schWT", "wtitle", "crl_f_name", this.t("sch_work_eg"))}${this.field("schWM", "wmax", "sch_max", "40", "numeric")}${this.field("schWW", "wweight", "sch_weight", "30", "numeric")}</div><div class="acl-acts">${this.btn("work", "acl_save")}</div>`)}`;
  }

  /** The published card once more, with its own words in a second language; subjects and the teacher's words stay as they were written. */
  private second(c: ScCard): string {
    const L = this.c.langs?.() ?? [], say = this.c.say; if (!L.length || !say) return ""; const pick = this.select("schKLang", "cardlang", "sch_j_lang2", [["", "–"], ...L.map((x) => [x.code, x.name] as [string, string])]), g = L.find((x) => x.code === this.f["cardlang"]);
    return `<div class="acl-form">${pick}</div>${g ? `<div class="sch-card" lang="${g.code}" dir="${g.dir}"><strong><bdi>${shEsc(this.name(c.learner))}</bdi></strong><ul class="rows">${c.subjects.map((s) => `<li><span><bdi>${shEsc(s.subject)}</bdi></span><span>${shEsc(this.share(s.bp))}${s.band ? ` · ${shEsc(s.band)}` : ""}</span></li>`).join("")}</ul><p>${shEsc(say(g.code, "sch_here", { share: this.share(c.here_bp) }))}</p><p>${shEsc(say(g.code, "sch_comment"))}: <span dir="auto">${shEsc(c.comment)}</span></p></div>` : ""}`;
  }
  private cardsPage(): string {
    const E = this.E, cls = this.cls(), term = this.termNow(); if (!term) return `${this.top("sch_cards")}<p class="note">${shEsc(this.t("sch_first"))}</p>`;
    const rows = E.roll(cls).map((l) => { const c = E.card(l.id, term.id); return [`<strong>${shEsc(l.name)}</strong>`, shEsc(c ? `${this.t(c.state === "draft" ? "of_state_draft" : "fw_state_published")} · ${this.t("gl_col_version")} ${c.version}${c.state === "published" && !E.unchanged(c.id) ? ` · ${this.t("prp_something_changed_since_look")}` : ""}` : this.t("fb_todo_missing")), this.btn(`card:${l.id}`, "sc_show")]; });
    const l = E.learner(this.open), c = l ? E.card(l.id, term.id) : undefined, live = l?.cls ? E.cls(l.cls)!.subjects.map((s) => E.subject(l.id, l.cls!, s.subject, term.id)) : [], h = l ? E.here(l.id, term.from, term.to) : null;
    const show = c?.state === "published" ? c.subjects : live, f0 = !!l && this.f["suggested"] === l.id;
    const one = l ? this.section(l.name, `${this.table(["sch_subject", "sch_term_mark"], show.map((s) => [shEsc(s.subject), `${shEsc(this.share(s.bp))}${s.band ? ` · ${shEsc(s.band)}` : ""}${s.missing.length ? `<br><span class="note">${shEsc(this.t("sch_missing", { list: s.missing.join(", ") }))}</span>` : ""}`]), [1])}
      <p>${shEsc(this.t("sch_here", { share: this.share(c?.state === "published" ? c.here_bp : h?.bp ?? null) }))}</p>${c ? `<p><strong>${shEsc(this.t("sch_comment"))}:</strong> <span dir="auto">${shEsc(c.comment)}</span> · ${shEsc(this.name(c.by))}</p>` : ""}${c?.state === "published" ? `<p class="note">${shEsc(this.t("sch_approved_by", { name: this.name(c.approved_by ?? "") }))}</p>` : ""}${c?.state === "published" ? this.second(c) : ""}
      ${c?.state === "draft" ? `<div class="acl-acts">${this.btn(`publish:${c.id}`, "sd_publish", "primary")}</div>` : ""}<label class="of-field" for="schCom"><span>${shEsc(this.t("sch_comment"))}</span><textarea class="of-note" id="schCom" rows="4" data-draft data-in="of:sch:f:comment" placeholder="${shEsc(this.t("of_grid_eg", { x: this.t("sch_comment_eg") }))}">${shEsc(this.f["comment"] ?? "")}</textarea></label><div class="acl-form">${c?.state === "published" ? this.field("schCWhy", "why", "sch_change_why", this.t("sch_why_eg")) : ""}</div><div class="acl-acts">${this.btn(`draft:${l.id}`, "sch_draft")}${this.btn(`suggest:${l.id}`, "sch_suggest")}</div>${f0 ? `<p class="note">${shEsc(this.t("sch_suggest_note"))}</p>` : ""}`) : "";
    return `${this.top("sch_cards")}<div class="acl-form">${this.select("schKCls", "cls", "sch_class", this.classes())}</div><p class="note">${shEsc(`${term.name} · ${term.from} – ${term.to}`)}</p>${this.table(["sch_learner", "of_col_state", "of_col_action"], rows)}${one}`;
  }

  /** A labelled sample: two classes with a register, marks, a proposed mark, a court's limit and cards in every state. */
  sample(): void {
    this.E = this.make(); this.told = 0; this.sampleOn = true; this.note = null; this.open = ""; this.f = {}; this.legal = this.fresh(); this.more = new SchoolMore(this); this.care = new SchoolCareView(this); this.bank = new SchoolBankView(this); this.lead = new SchoolTeachView(this); this.kin = new SchoolFamilyView(this); this.life = new SchoolLifeView(this); this.paths = new SchoolPathsView(this); this.better = new SchoolBetterView(this); this.wide = new SchoolWideView(this); this.pub = new SchoolPublicView(this); this.rota = new SchoolRotaView(this); const E = this.E, d = this.c.today, term = E.addTerm("ama", this.t("sch_term_1"), shAdd(d, -60), shAdd(d, 30)).id!, M = this.t("sch_maths"), R = this.t("sch_science");
    const a = E.addClass("omar", "4A", "tia", [{ subject: M, teacher: "tia" }, { subject: R, teacher: "ben" }]).id!, b = E.addClass("omar", "4B", "ben", [{ subject: M, teacher: "tia" }, { subject: R, teacher: "ben" }]).id!;
    const kid = (n: string, cls: string, g: string): string => { const l = E.enrol("omar", { name: n, adult: false, cls, since: shAdd(d, -60) }).id!; E.addGuardian("omar", l, g, g, ""); return l; };
    const zoe = kid("Zoe", a, "Nadia"), kai = kid("Kai", a, "Peter"), lea = kid("Lea", a, "Rosa"), max = kid("Max", a, "Ivan"), ida = kid("Ida", b, "Mona"); kid("Tom", b, "Lucy");
    this.legal.N.give("school_enrolment", zoe, "Nadia"); E.addGuardian("omar", zoe, "Marc", "Marc", ""); E.limit("ama", zoe, "Marc", "no_records", this.t("sch_paper_eg"));
    const wd = Array.from({ length: 7 }, (_, i) => shAdd(d, -1 - i)).reverse(); for (const x of wd) { for (const l of [zoe, lea, max]) E.tick("tia", a, x, l, "present"); E.tick("tia", a, x, kai, x > wd[3]! ? "absent" : "present"); E.tick("ben", b, x, ida, "present"); }
    E.tick("tia", a, d, zoe, "present"); E.tick("tia", a, d, kai, "absent"); E.tick("tia", a, d, lea, "late", this.t("sch_why_eg"));
    const work = (cls: string, subject: string, by: string, title: string, max_: number, weight: number): string => E.addWork(by, { cls, subject, term, title, max: max_, weight }).id!;
    const q = work(a, M, "tia", this.t("sch_quiz"), 30, 4000), x = work(a, M, "tia", this.t("sch_exam"), 50, 6000), s = work(a, R, "ben", this.t("sch_exam"), 40, 10_000);
    for (const [l, p] of [[zoe, [24, 41, 33]], [kai, [15, 22, 18]], [lea, [27, 46, 37]]] as const) { E.mark("tia", q, l, p[0]); E.mark("tia", x, l, p[1]); E.mark("ben", s, l, p[2]); }
    E.mark("tia", q, max, null, this.t("sch_why_eg")); E.propose("lynkacademy", x, max, 35); E.mark("ben", s, max, 29);
    E.publish(E.draft("tia", zoe, term, this.t("sch_comment_eg")).id!, "ama"); E.draft("tia", lea, term, this.t("sch_comment_eg")); this.more.sample({ a, b, zoe, kai, lea, max, ida, term, M, R }); this.care.sample({ a, b, zoe, kai, lea, max, ida, term, M, R }); this.bank.sample({ b, ida, term, M }); this.lead.sample({ a, b, zoe, kai, lea, M, R }); this.kin.sample({ a, zoe, kai, lea }); this.rota.sample(); this.life.sample({ zoe, kai, lea }); this.paths.sample({ a, zoe, kai, lea, term, M }); this.better.sample({ zoe, kai }); this.wide.sample({ a, b, zoe, kai, lea }); this.around.sample({ zoe, kai, lea }); this.room.sample({ a, zoe, kai, lea, max }); this.own.sample({ a, zoe, kai, lea, max }); this.pub.sample(); this.told = 0;
  }
  act(a: string): boolean {
    if (!a.startsWith("of:sch:")) return false;
    const on = this.care.chart.act(a, this.who); if (on) { this.note = on.note; return true; }
    const rest = a.slice(7), [k = "", v = "", x = ""] = rest.split(":"), E = this.E, f = this.f, why = f["why"] ?? "";
    if (k === "npread") { this.note = null; const r = this.legal.read("school_enrolment", v, rest.split(":").slice(2).join(":"), { id: this.who, role: E.staff.find((s) => s.id === this.who)?.role ?? "" }); if (!r.ok) this.said({ ok: false, why: r.why! }); return true; } this.legal.close(); if (this.acad.act(rest)) return true;
    if (this.more.act(rest) || this.care.act(rest) || this.bank.act(rest) || this.lead.act(rest) || this.kin.act(rest) || this.rota.act(rest) || this.life.act(rest) || this.paths.act(rest) || this.better.act(rest) || this.wide.act(rest) || this.around.act(rest) || this.room.act(rest) || this.own.act(rest) || this.pub.act(rest) || this.brief.act(rest)) return true;
    if (k === "grid") { const n = this.grid().act(rest.slice(5)); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; return true; }
    this.note = null;
    if (k === "sample") this.sample();
    else if (k === "open" || k === "card") { this.open = this.open === v ? "" : v; f["comment"] = ""; f["suggested"] = ""; }
    else if (k === "goto") f["cls"] = v;
    else if (k === "learners") this.saveLearners();
    else if (k === "class") { const s = (f["csubjects"] ?? "").split(/[,;،、，]/).map((y) => y.trim()).filter(Boolean); if (this.said(E.addClass(this.who, f["cname"] ?? "", f["cteacher"] ?? "", s.map((subject) => ({ subject, teacher: f["cteacher"] ?? "" }))))) { f["cname"] = ""; f["csubjects"] = ""; } }
    else if (k === "term") { if (this.said(E.addTerm(this.who, f["tname"] ?? "", (f["tfrom"] ?? "").trim(), (f["tto"] ?? "").trim()))) { f["tname"] = ""; f["tfrom"] = ""; f["tto"] = ""; } }
    else if (k === "guardian") { const p = (f["gname"] ?? "").trim(); if (!p) this.note = { ok: false, text: this.t("crl_why_name") }; else if (this.said(E.addGuardian(this.who, this.open, p, (f["ghome"] ?? "").trim() || p, ""))) { f["gname"] = ""; f["ghome"] = ""; } }
    else if (k === "limit") { if (this.said(E.limit(this.who, this.open, f["lwho"] ?? "", f["lim"] as ScLimit, f["paper"] ?? ""))) f["paper"] = ""; }
    else if (k === "tick") { if (this.said(E.tick(this.who, this.cls(), f["day"] ?? "", v, x as ScHere, why))) f["why"] = ""; }
    else if (k === "allhere") { let last: ScRes = { ok: true }; for (const l of E.open(this.cls(), f["day"] ?? "")) { last = E.tick(this.who, this.cls(), f["day"] ?? "", l, "present"); if (!last.ok) break; } this.said(last); }
    else if (k === "work") { const m = shInt(f["wmax"] ?? ""), w = shInt(f["wweight"] ?? ""), r = E.addWork(this.who, { cls: this.cls(), subject: f["subject"] ?? "", term: this.termNow()?.id ?? "", title: f["wtitle"] ?? "", max: m, weight: w * 100 }); if (this.said(r)) { f["work"] = r.id!; f["wtitle"] = ""; f["wmax"] = ""; f["wweight"] = ""; } }
    else if (k === "marks") {
      const typed = E.roll(this.cls()).filter((l) => (f[`pts-${l.id}`] ?? "").trim()); let bad: ScRes | null = null, good = 0;
      for (const l of typed) { const r = E.mark(this.who, f["work"] ?? "", l.id, shInt(f[`pts-${l.id}`]!), "", why); if (r.ok) { good++; f[`pts-${l.id}`] = ""; } else bad = r; }
      if (bad) this.said(bad); else this.note = typed.length ? { ok: true, text: this.t("acl_rows_saved", { n: good }) } : { ok: false, text: this.t("sch_why_points") }; if (!bad) f["why"] = "";
    }
    else if (k === "confirm") this.said(E.confirm(this.who, f["work"] ?? "", v));
    else if (k === "draft") { if (this.said(E.draft(this.who, v, this.termNow()?.id ?? "", f["comment"] ?? "", why))) { f["comment"] = ""; f["why"] = ""; f["suggested"] = ""; } }
    else if (k === "suggest") this.suggest(v);
    else if (k === "publish") this.said(E.publish(v, this.who), "sch_sent");
    return true;
  }
  /** LynkAssist's draft goes into the teacher's own box and nowhere else: from the marks and the register, for the class teacher alone,
   *  and never over words the teacher already typed. */
  private suggest(learner: string): void {
    const E = this.E, l = E.learner(learner), t = this.termNow(), c = l?.cls ? E.cls(l.cls) : undefined; if (!l || !t || !c) return;
    if (c.teacher !== this.who) { this.said({ ok: false, why: "not_allowed" }); return; }
    const h = E.here(l.id, t.from, t.to), p = scCommentParts(c.subjects.map((s) => E.subject(l.id, c.id, s.subject, t.id)), h.sessions, h.bp), out: string[] = [];
    if (p.strong.length) out.push(this.t("sch_say_strong", { name: l.name, list: p.strong.join(", ") }));
    if (p.grow.length) out.push(this.t("sch_say_grow", { name: l.name, list: p.grow.join(", ") }));
    if (p.here_bp !== null) out.push(this.t("sch_here", { share: this.share(p.here_bp) }));
    if (p.missing) out.push(this.t("sch_say_missing", { n: p.missing }));
    if (!out.length) { this.note = { ok: false, text: this.t("sch_say_nothing") }; return; }
    const had = (this.f["comment"] ?? "").trim(), text = out.join("\n");
    this.f["comment"] = had.includes(text) ? had : had ? `${had}\n${text}` : text; this.f["suggested"] = l.id;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:sch:")) return false;
    if (this.care.chart.input(key, value)) return false;
    const rest = key.slice(7);
    if (rest === "who") { this.who = value; this.note = null; this.care.shut(); }
    else if (this.bank.input(rest, value) || this.lead.input(rest, value) || this.more.input(rest, value)) { /* a table of the other pages */ }
    else if (rest.startsWith("grid:")) this.grid().input(rest.slice(5), value);
    else if (rest.startsWith("f:")) { this.f[rest.slice(2)] = value; if (rest === "f:hl" || rest === "f:yl") this.care.shut(); }
    return true;
  }
}
