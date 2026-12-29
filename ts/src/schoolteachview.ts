/** LynkSchool's teaching on screen (build section 9B; catalog/school.v1.json teaching), drawn with the parts of ts/src/schoolview.ts from
 *  ts/src/schoolteach.ts: lessons and the school's curriculum, homework with what an evening holds, catch-up, learning from home,
 *  learning plans and the head's report. Curriculum and lessons are typed in tables. Words live in web/office (prefix sch_). */
import { LiveTeaching } from "./schoolteach.js";
import type { SltWay } from "./schoolteach.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { qrSvg } from "./qr.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";
import type { ScRes } from "./schoollive.js";

export const SL_PAGES = ["sch_teach", "sch_homework", "sch_plans"] as const;
const SL_WAY: Record<SltWay, string> = { online: "cc_status_online", paper: "sch_w_paper", basic_phone: "sch_w_phone" };

export class SchoolTeachView {
  X: LiveTeaching; private n = 0;
  private tables: Record<string, { g: DataGrid; bad: (string | null)[] }> = {}; private papers: { homework: string; list: { learner: string; code: string }[] } | null = null; private shown = "";
  constructor(private v: SchoolView) { this.X = new LiveTeaching(v.E, () => this.code()); }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  /** The page's own codes for paper sheets; real ones come from the cloud's random codes. */
  private code(): string { const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; let x = (++this.n * 2_654_435_761 + this.v.E.now()) >>> 0, out = ""; for (let i = 0; i < 8; i++) { x = (Math.imul(x, 1_103_515_245) + 12_345) >>> 0; out += A[(x >>> 16) % A.length]; } return `${out.slice(0, 4)}-${out.slice(4)}`; }
  why(w: string): string | null {
    const W: Record<string, string> = { source_missing: "sch_why_source", same_point: "sch_why_point", no_point: "sch_why_figure", minutes: "sch_why_figure", too_early: "cm_why_day", draft: "sd_why_state", no_sheet: "sch_why_sheet", not_home: "sd_why_state", already_home: "sch_why_home", has_plan: "sch_why_plan2", steps: "sch_why_words" };
    return W[w] ?? null;
  }
  private day(d: string): string { return `<bdi class="sch-day">${shEsc(d)}</bdi>`; }
  private none(): string { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
  private cls(): string { const c = this.v.classes(); return c.some(([a]) => a === this.v.f["lcls"]) ? this.v.f["lcls"]! : c[0]?.[0] ?? ""; }
  /** The class and, where it matters, the subject the page is about. */
  private pick(subject: boolean): string {
    const v = this.v, cls = this.cls(), subs = v.E.cls(cls)?.subjects ?? []; if (!subs.some((s) => s.subject === v.f["lsub"])) v.f["lsub"] = subs[0]?.subject ?? "";
    return `<div class="acl-form">${v.select("slCls", "lcls", "sch_class", v.classes())}${subject ? v.select("slSub", "lsub", "sch_subject", subs.map((s) => [s.subject, `${s.subject} · ${v.name(s.teacher)}`])) : ""}</div>`;
  }

  // ---- lessons and the curriculum ----
  private grid(id: "p" | "l"): DataGrid {
    const pts = this.X.points.filter((p) => p.cls === this.cls() && p.subject === this.v.f["lsub"] && !p.ended).map((p) => [p.id, p.text] as [string, string]);
    const cols: GridCol[] = id === "p" ? [{ key: "text", label: "sch_t_point", kind: "text", hint: "sch_t_point_eg" }, { key: "source", label: "sch_t_src", kind: "text", hint: "sch_t_src_eg" }]
      : [{ key: "day", label: "of_col_date", kind: "text", eg: this.v.c.today }, { key: "title", label: "ct_f_title", kind: "text", hint: "sch_t_point_eg" }, { key: "point", label: "sch_t_point", kind: "choice", options: [["", "–"], ...pts] }, { key: "minutes", label: "sn_f_minutes", kind: "text", eg: "45" }, { key: "home", label: "sch_t_home", kind: "text", hint: "sch_t_home_eg" }];
    const g = new DataGrid(`sl${id}`, cols, 2, {}), was = this.tables[id]; if (was) { if (was.g.rows.length) g.rows = was.g.rows; (g as unknown as { pasted: string }).pasted = (was.g as unknown as { pasted?: string }).pasted ?? ""; }
    this.tables[id] = { g, bad: was?.bad ?? [] }; return g;
  }
  private table(id: "p" | "l", word: string): string { return `${this.grid(id).html(this.v.c.t, shEsc, `of:sch:tg${id}`, this.tables[id]!.bad)}<div class="acl-acts">${this.v.btn(`tsave:${id}`, word, "primary")}</div>`; }
  private save(id: "p" | "l"): void {
    const g = this.grid(id), rows = g.filled(), keep: Record<string, string>[] = [], bad: string[] = [], v = this.v, cls = this.cls(), subject = v.f["lsub"] ?? "";
    for (const r of rows) {
      const x = id === "p" ? this.X.addPoint(v.who, { cls, subject, text: r["text"] ?? "", source: r["source"] ?? "" }) : this.X.plan(v.who, { cls, subject, day: (r["day"] ?? "").trim(), title: r["title"] ?? "", points: r["point"] ? [r["point"]] : [], minutes: shInt(r["minutes"] ?? ""), steps: "", home: r["home"] ?? "" });
      if (!x.ok) { keep.push(r); bad.push(x.why === "name" ? "crl_why_name" : x.why === "days" ? "cm_why_day" : x.why === "no_school" ? "sch_closed" : x.why === "not_allowed" ? "sch_why_not_allowed" : this.why(x.why ?? "") ?? "sd_why_state"); }
    }
    const good = rows.length - keep.length; g.rows = keep; if (!keep.length) g.reset(2); this.tables[id]!.bad = bad;
    v.note = !rows.length ? { ok: false, text: this.t("crl_why_name") } : keep.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: keep.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private teach(): string {
    const v = this.v, X = this.X, pick = this.pick(true), cls = this.cls(), subject = v.f["lsub"] ?? "", c = X.covered(cls, subject), pts = X.points.filter((p) => p.cls === cls && p.subject === subject && !p.ended), today = v.E.today();
    const lessons = X.lessons.filter((l) => l.cls === cls && l.subject === subject).sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 12);
    const rows = lessons.map((l) => [`<strong dir="auto">${shEsc(l.title)}</strong><br><span class="note" dir="auto">${shEsc(l.points.map((p) => X.points.find((x) => x.id === p)?.text ?? "").join(", ") || "–")}</span>${l.home ? `<br><span class="note" dir="auto">${shEsc(`${this.t("sch_t_home")}: ${l.home}`)}</span>` : ""}`, this.day(l.day), shEsc(this.t(l.draft ? "sch_q_draft" : l.taught ? "sch_t_was" : l.day < today ? "bu_col_flags" : "sd_visit_planned")),
      l.draft ? v.btn(`tkeep:${l.id}`, "acl_save") : !l.taught && l.day <= today ? v.btn(`ttaught:${l.id}`, "sch_t_taught") : "–"]);
    return `${v.top("sch_teach")}${pick}${v.section(this.t("sch_t_lessons"), rows.length ? v.table(["sch_lesson", "of_col_date", "of_col_state", "of_col_action"], rows) : this.none())}${v.section(this.t("sch_t_plan"), this.table("l", "acl_save"))}
      ${v.section(this.t("sch_t_curr"), `${c.bp === null ? "" : `<p><strong>${shEsc(this.t("sch_t_was"))}: ${shEsc(v.c.share(c.bp))}</strong> <bdi dir="ltr">(${c.taught.length} / ${pts.length})</bdi></p>`}${pts.length ? v.table(["sch_t_point", "sch_t_src", "of_col_state", "of_col_action"], pts.map((p) => [`<strong dir="auto">${shEsc(p.text)}</strong>`, `<span dir="auto">${shEsc(p.source)}</span>`, shEsc(c.taught.includes(p.id) ? this.t("sch_t_was") : "–"), v.btn(`tend:${p.id}`, "gl_remove")])) : this.none()}${this.table("p", "acl_save")}`)}`;
  }

  // ---- homework, catching up and learning from home ----
  private work(): string {
    const v = this.v, X = this.X, E = v.E, pick = this.pick(true), cls = this.cls(), today = E.today(), most = X.nightOf(cls), roll = E.roll(cls);
    const list = X.homework.filter((h) => h.cls === cls).sort((a, b) => (a.due < b.due ? 1 : -1)), eve = [...X.evenings(cls)].filter(([d]) => d >= today).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, 7);
    const rows = list.map((h) => [`<strong dir="auto">${shEsc(h.title)}</strong><br><span class="note" dir="auto">${shEsc(`${h.subject} · ${this.t("sk_minutes", { n: h.minutes })}`)}</span>${h.kind === "revision" ? `<br><span class="note">${shEsc(this.t("sch_h_rev"))}</span>` : ""}`, this.day(h.due), `<bdi dir="ltr">${roll.filter((l) => ["handed_in", "late"].includes(X.stateOf(h.id, l.id))).length} / ${roll.length}</bdi>`, v.btn(`topen:${h.id}`, "sc_show")]);
    const h = list.find((x) => x.id === this.shown), miss = h ? X.missing(h.id) : [], word = { open: "–", handed_in: "sch_q_in", late: "of_case_late", excused: "sch_excused" } as const;
    const one = !h ? "" : v.section(h.title, `${v.table(["sch_learner", "of_col_state", "of_col_action"], roll.map((l) => { const s = X.stateOf(h.id, l.id); return [`<strong dir="auto">${shEsc(l.name)}</strong>`, shEsc(s === "open" ? this.t(miss.includes(l.id) ? "sch_h_notin" : "acl_col_open") : this.t(word[s])), s === "open" ? v.btn(`thand:${h.id}:${l.id}`, "sch_h_in") : "–"]; }))}<div class="acl-acts">${v.btn(`tpaper:${h.id}`, "sch_h_paper")}</div>
      ${this.papers?.homework === h.id ? `<div class="sch-slips">${this.papers.list.map((p) => `<figure class="sch-slip">${qrSvg(p.code, this.t("sch_h_code"), shEsc)}<figcaption><bdi dir="ltr">${shEsc(p.code)}</bdi><br><span dir="auto">${shEsc(v.name(p.learner))}</span></figcaption></figure>`).join("")}</div>` : ""}`);
    const load = `${eve.length ? v.table(["of_col_date", "sn_f_minutes", "of_col_state"], eve.map(([d, m]) => [this.day(d), String(m), shEsc(m > most ? this.t("bu_col_flags") : "–")]), [1]) : this.none()}<div class="acl-form">${v.field("slMost", "hmost", "sch_h_most", String(most), "numeric")}</div><div class="acl-acts">${v.btn("tnight", "acl_save")}</div>`;
    const back = roll.flatMap((l) => X.catchUp(l.id)), home = X.homes.find((x) => x.cls === cls && !x.ended && x.to >= today), on = X.homeOn(cls, today), quiet = on && !on.ended ? X.quiet(cls) : [];
    const about = (k: string, id: string): string => (k === "lesson" ? X.lessons.find((x) => x.id === id)?.title : X.homework.find((x) => x.id === id)?.title) ?? "";
    return `${v.top("sch_homework")}${pick}${v.section(this.t("of_page_sch_homework"), `${rows.length ? v.table(["of_page_sch_homework", "cs_f_due", "sch_q_in", "of_col_action"], rows, [2]) : this.none()}<div class="acl-form">${v.field("slCode", "hcode", "sch_h_code", "K7QM-2XWP")}</div><div class="acl-acts">${v.btn("tscan", "sch_h_in")}</div>`)}${one}
      ${v.section(this.t("sch_h_set"), `<div class="acl-form">${v.field("slT", "htitle", "ct_f_title", this.t("sch_t_home_eg"))}${v.field("slD", "hdue", "cs_f_due", shAdd(today, 2))}${v.field("slM", "hmin", "sn_f_minutes", "30", "numeric")}${v.select("slK", "hkind", "acl_col_journal_kind", [["homework", this.t("of_page_sch_homework")], ["revision", this.t("sch_h_rev")]])}${v.field("slW", "hwhy", "of_credit_reason", this.t("sch_exam"))}</div><div class="acl-acts">${v.btn("tset", "sch_h_set", "primary")}</div>`)}${v.section(this.t("sch_h_eve"), load)}
      ${v.section(this.t("sch_c_title"), back.length ? v.table(["sch_learner", "of_col_what", "of_col_date", "of_col_action"], back.map((x) => [`<strong dir="auto">${shEsc(v.name(x.learner))}</strong>`, `<span dir="auto">${shEsc(`${this.t(x.kind === "lesson" ? "sch_lesson" : "of_page_sch_homework")}: ${about(x.kind, x.about)}`)}</span>`, this.day(x.day), v.btn(`tcaught:${x.learner}:${x.about}`, "sch_c_done")])) : this.none())}
      ${v.section(this.t("sch_f_title"), home ? `${noticeHtml(this.t, { level: "info", text: this.t("sch_f_on", { day: home.to }) })}<p class="note" dir="auto">${shEsc(home.reason)}</p>${quiet.length ? `<h3>${shEsc(this.t("sch_f_quiet"))}</h3><div class="acl-form">${v.select("slWay", "hway", "sch_w_how", (Object.keys(SL_WAY) as SltWay[]).map((k) => [k, this.t(SL_WAY[k])]))}</div>${v.table(["sch_learner", "of_col_action"], quiet.map((l) => [`<strong dir="auto">${shEsc(v.name(l))}</strong>`, v.btn(`ttook:${l}`, "sch_f_took")]))}` : ""}${on ? `<div class="acl-acts">${v.btn(`tback:${home.id}`, "sch_f_back")}</div>` : ""}`
        : `<div class="acl-form">${v.field("slF", "hfrom", "acl_f_from", shAdd(today, 1))}${v.field("slO", "hto", "acl_f_to", shAdd(today, 5))}${v.field("slR", "hreason", "of_credit_reason", this.t("sch_f_eg"))}</div><div class="acl-acts">${v.btn("thome", "sch_f_start")}</div>`)}`;
  }

  // ---- learning plans and the head's report ----
  private plans(): string {
    const v = this.v, X = this.X, E = v.E, all = E.can(v.who, ["owner", "head", "counsellor"]), mine = X.plans.filter((p) => p.state !== "ended" && (all || E.classes.some((c) => c.id === E.learner(p.learner)?.cls && (c.teacher === v.who || c.subjects.some((s) => s.teacher === v.who))) && p.state === "running"));
    const cards = mine.map((p) => { const wait = p.state === "draft", l = E.learner(p.learner)!, g = E.guardians.find((x) => x.learner === l.id && x.limit === "none");
      return v.section(l.name, `<p><strong dir="auto">${shEsc(p.goal)}</strong></p>${all && p.why ? `<p class="note" dir="auto">${shEsc(`${this.t("fb_col_why")}: ${p.why}`)}</p>` : ""}${v.table(["sch_p_what", "of_col_who"], p.steps.map((s) => [`<span dir="auto">${shEsc(s.what)}</span>`, shEsc(v.name(s.who))]))}<p class="note">${shEsc(`${this.t("sch_p_review")}: ${p.review}`)}${!wait && p.review < E.today() ? ` · ${shEsc(this.t("bu_col_flags"))}` : ""}</p>
        ${wait ? `${p.agreed ? "" : `<p>${shEsc(this.t("sch_p_wait_g"))}</p>`}${p.approved ? "" : `<p>${shEsc(this.t("sch_p_wait_h"))}</p>`}<div class="acl-acts">${p.agreed || !g ? "" : v.btn(`tagree:${p.id}`, "sch_p_yes")}${p.approved ? "" : v.btn(`tapprove:${p.id}`, "of_do_approve")}</div>` : all ? `<div class="acl-form">${v.field(`slS${p.id}`, `psaw-${p.id}`, "sch_p_saw", this.t("sch_p_goal_eg"))}${v.field(`slN${p.id}`, `pnext-${p.id}`, "sch_p_review", shAdd(E.today(), 30))}</div><div class="acl-acts">${v.btn(`ton:${p.id}`, "sch_p_on")}${v.btn(`tstop:${p.id}`, "sch_p_end")}</div>` : ""}`); }).join("");
    const kids = E.learners.filter((l) => l.state === "enrolled" && !X.plans.some((p) => p.learner === l.id && p.state !== "ended")).map((l) => [l.id, l.name] as [string, string]), staff = E.staff.map((s) => [s.id, `${s.name} · ${v.role(s.role)}`] as [string, string]);
    const make = all ? v.section(this.t("sch_p_new"), `<div class="acl-form">${v.select("slL", "plearner", "sch_learner", kids)}${v.field("slG", "pgoal", "cs_f_goal", this.t("sch_p_goal_eg"))}${v.field("slY", "pwhy", "fb_col_why", this.t("sch_why_eg"))}${v.field("slE", "previewday", "sch_p_review", shAdd(E.today(), 30))}${[1, 2, 3].map((i) => `${v.field(`slP${i}`, `pwhat${i}`, "sch_p_what", this.t("sch_p_what_eg"))}${v.select(`slQ${i}`, `pwho${i}`, "of_col_who", staff)}`).join("")}</div><div class="acl-acts">${v.btn("tplan", "acl_save", "primary")}</div>`) : "";
    const term = v.termNow(), r = term ? X.report(v.who, term.id) : null, of = (a: number, b: number): string => `<bdi dir="ltr">${a} / ${b}</bdi>`;
    const rep = r ? v.section(`${this.t("sch_r_title")} · ${term!.name}`, `${v.table(["of_col_what", "sch_r_n"], [[shEsc(this.t("sch_r_reg")), of(r.registers.open, r.registers.of)], [shEsc(this.t("sch_r_les")), of(r.lessons.taught, r.lessons.planned)], [shEsc(this.t("sch_r_eve")), String(r.homework.over)], [shEsc(this.t("sch_c_title")), String(r.catch_up)], [shEsc(this.t("sch_r_past")), of(r.plans.past, r.plans.running)]], [1])}
      <h3>${shEsc(this.t("sch_t_curr"))}</h3>${v.table(["sch_class", "sch_subject", "sch_t_was"], r.curriculum.filter((x) => x.of).map((x) => [shEsc(E.cls(x.cls)?.name ?? ""), `<span dir="auto">${shEsc(x.subject)}</span>`, `${shEsc(x.bp === null ? "–" : v.c.share(x.bp))} ${of(x.taught, x.of)}`]))}<p class="note">${shEsc(this.t("sc_col_fingerprint"))}: <bdi dir="ltr">${r.print.slice(0, 16)}</bdi></p>`) : "";
    return `${v.top("sch_plans")}${cards || this.none()}${make}${rep}${v.kin.group()}${v.pub.teachers()}`;
  }
  draw(page: string): string { return page === "sch_teach" ? this.teach() : page === "sch_homework" ? this.work() : this.plans(); }

  act(rest: string): boolean {
    const g = /^tg([pl]):(.*)$/.exec(rest), v = this.v, f = v.f, X = this.X; if (g) { v.note = null; const n = this.grid(g[1] as "p" | "l").act(g[2]!); if (n > 0) v.note = { ok: true, text: this.t("of_grid_added", { n }) }; return true; }
    const [k = "", a = "", b = ""] = rest.split(":"), did = (r: ScRes, word = "acl_ok_kept"): boolean => v.said(r, word), wipe = (...x: string[]): void => { for (const y of x) f[y] = ""; };
    const acts: Record<string, () => void> = {
      tsave: () => this.save(a === "p" ? "p" : "l"), tkeep: () => did(X.keep(v.who, a)), ttaught: () => did(X.taught(v.who, a)), tend: () => did(X.endPoint(v.who, a)),
      topen: () => { this.shown = this.shown === a ? "" : a; }, thand: () => { if (!v.E.can(v.who, ["owner", "head", "office", "teacher"])) did({ ok: false, why: "not_allowed" }); else did(X.handIn(a, b, "paper")); },
      tpaper: () => { const list = X.paper(v.who, a); if (!list) did({ ok: false, why: "not_allowed" }); else this.papers = { homework: a, list }; },
      tscan: () => { const r = X.scan(v.who, (f["hcode"] ?? "").toUpperCase()); if (did(r)) { wipe("hcode"); this.shown = r.id!; v.note = { ok: true, text: `${this.t("sch_q_in")}: ${v.name(r.learner!)}` }; } },
      tset: () => { const r = X.setHomework(v.who, { cls: this.cls(), subject: f["lsub"] ?? "", title: f["htitle"] ?? "", due: (f["hdue"] ?? "").trim(), minutes: shInt(f["hmin"] ?? ""), kind: f["hkind"] === "revision" ? "revision" : "homework" }, f["hwhy"] ?? "");
        if (r.over) v.note = { ok: false, text: this.t("sch_h_over", { list: r.over.map((x) => `${x.day} (${this.t("sk_minutes", { n: x.minutes })})`).join(", ") }), how: this.t("ct_why_reason") }; else if (did(r)) { wipe("htitle", "hdue", "hmin", "hwhy"); this.shown = r.id!; } },
      tnight: () => { if (did(X.setNight(v.who, this.cls(), shInt(f["hmost"] ?? "")))) wipe("hmost"); }, tcaught: () => did(X.caughtUp(v.who, a, b)),
      thome: () => { if (did(X.fromHome(v.who, this.cls(), (f["hfrom"] ?? "").trim(), (f["hto"] ?? "").trim(), f["hreason"] ?? ""))) wipe("hfrom", "hto", "hreason"); }, ttook: () => did(X.tookPart(v.who, this.cls(), a, (f["hway"] ?? "online") as SltWay)), tback: () => did(X.backAtSchool(v.who, a)),
      tplan: () => { const steps = [1, 2, 3].map((i) => ({ what: f[`pwhat${i}`] ?? "", who: f[`pwho${i}`] ?? "" })).filter((s) => s.what.trim()); if (did(X.planFor(v.who, { learner: f["plearner"] ?? "", goal: f["pgoal"] ?? "", why: f["pwhy"] ?? "", steps, review: (f["previewday"] ?? "").trim() }))) wipe("pgoal", "pwhy", "pwhat1", "pwhat2", "pwhat3", "previewday"); },
      tagree: () => { const p = X.plans.find((x) => x.id === a), one = v.E.guardians.find((x) => x.learner === p?.learner && x.limit === "none"); if (!v.E.can(v.who, ["owner", "head", "counsellor"])) did({ ok: false, why: "not_allowed" }); else did(X.agree(one?.person ?? "", a)); }, tapprove: () => did(X.approvePlan(v.who, a)),
      ton: () => { if (did(X.lookAgain(v.who, a, f[`psaw-${a}`] ?? "", (f[`pnext-${a}`] ?? "").trim() || "-"))) wipe(`psaw-${a}`, `pnext-${a}`); }, tstop: () => { if (did(X.lookAgain(v.who, a, f[`psaw-${a}`] ?? "", null))) wipe(`psaw-${a}`); },
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; go(); return true;
  }
  input(rest: string, value: string): boolean { const g = /^tg([pl]):(.*)$/.exec(rest); if (!g) return false; this.grid(g[1] as "p" | "l").input(g[2]!, value); return true; }

  /** The labelled sample: a curriculum half taught, homework with a busy evening, Kai who was away, and two learning plans. */
  sample(s: { a: string; b: string; zoe: string; kai: string; lea: string; M: string; R: string }): void {
    const X = this.X, v = this.v, t = this.t, d = v.c.today, src = t("sch_t_src_eg"), pt = (text: string): string => X.addPoint("ama", { cls: s.a, subject: s.M, text, source: src }).id!, p1 = pt(t("sch_t_point_eg")), p2 = pt(t("sch_t_point2_eg")); 
    const les = (day: string, title: string, points: string[], home = "", from = ""): string => X.plan("tia", { cls: s.a, subject: s.M, day, title, points, minutes: 45, steps: "", home }, from).id!;
    X.taught("tia", les(shAdd(d, -1), t("sch_t_point_eg"), [p1], t("sch_t_home_eg"))); les(shAdd(d, -2), t("sch_quiz"), []); les(shAdd(d, 1), t("sch_t_point2_eg"), [p2]); les(shAdd(d, 2), t("sch_t_point2_eg"), [p2], t("sch_t_home_eg"), "lynkassist");
    const h = X.setHomework("tia", { cls: s.a, subject: s.M, title: t("sch_t_home_eg"), due: shAdd(d, 2), minutes: 80 }).id!; X.handIn(h, s.zoe, "online"); X.setHomework("ben", { cls: s.a, subject: s.R, title: t("sch_exam"), due: shAdd(d, 1), minutes: 30 }, t("sch_exam")); this.shown = h;
    X.fromHome("ama", s.b, shAdd(d, 0), shAdd(d, 3), t("sch_f_eg"));
    const plan = (learner: string, by: string): string => X.planFor(by, { learner, goal: t("sch_p_goal_eg"), why: t("sch_why_eg"), steps: [{ what: t("sch_p_what_eg"), who: "tia" }], review: shAdd(d, 30) }).id!, one = plan(s.lea, "cleo"); X.approvePlan("ama", one); X.agree("Rosa", one); plan(s.kai, "cleo");
  }
}
