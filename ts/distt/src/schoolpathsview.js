/** LynkSchool's other ways to learn on screen (build section 9B; catalog/school.v1.json paths), drawn with the parts of
 *  ts/src/schoolview.ts from ts/src/schoolpaths.ts. Words live in web/office (prefix sch_y_ and sch_z_). */
import { LiveSchoolPaths } from "./schoolpaths.js";
import { noticeHtml } from "./errorbox.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
export const SPV_PAGES = ["sch_skills", "sch_courses"];
const spvMin = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
const spvClock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export class SchoolPathsView {
    v;
    P;
    constructor(v) {
        this.v = v;
        this.P = new LiveSchoolPaths(v.E);
    }
    t = (k, x) => this.v.t(k, x);
    why(w) { const W = { skills_left: "sch_y_why_left", needs: "sch_z_why_needs", clash: "sch_z_why_clash", too_many: "sch_z_why_many", have_it: "sch_z_why_have", teacher_busy: "sch_z_why_busy", nobody: "sch_z_why_nobody", changed: "sch_z_why_changed", no_mark: "sch_z_why_mark", no_lessons: "sch_y_why_lessons", minutes: "sch_why_figure" }; return W[w] ?? null; }
    none() { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
    who(l) { return `<strong><bdi>${shEsc(this.v.name(l))}</bdi></strong>`; }
    kids(cls = "") { return this.v.E.learners.filter((l) => l.state === "enrolled" && (!cls || l.cls === cls)).map((l) => [l.id, `${l.name} · ${this.v.E.cls(l.cls ?? "")?.name ?? ""}`]); }
    day(d) { return `<bdi class="sch-day">${shEsc(d)}</bdi>`; }
    when(x) { return x.map((t) => `${shEsc(this.t(`fw_wd_${t.day + 1}`))} <bdi dir="ltr">${spvClock(t.from)}–${spvClock(t.to)}</bdi>`).join("<br>"); }
    // ---- skills, hours, reciting, levels and lesson packs ----
    skillsPage() {
        const v = this.v, P = this.P, cs = v.classes(), pickC = v.select("syC", "ycls", "sch_class", cs), cls = v.f["ycls"] ?? "", subs = (v.E.cls(cls)?.subjects ?? []).map((s) => [s.subject, s.subject]), pickS = v.select("syS", "ysub", "sch_subject", subs), sub = v.f["ysub"] ?? "", roll = this.kids(cls), pickL = v.select("syL", "ylearner", "sch_learner", roll), l = v.f["ylearner"] ?? "";
        const skills = P.skills.filter((s) => !s.ended && s.cls === cls && s.subject === sub), sh = P.shown(l, cls, sub), rows = skills.map((s) => { const x = P.signs.filter((y) => y.skill === s.id && y.learner === l).at(-1); return [`<strong dir="auto">${shEsc(s.name)}</strong><br><span class="note" dir="auto">${shEsc(s.must)}</span>`, x ? `${shEsc(this.t(x.ok ? "sch_y_yes" : "pt_not_yet"))}${x.note ? `<br><span class="note" dir="auto">${shEsc(x.note)}</span>` : ""}` : "–", `<div class="acl-acts">${x?.ok ? "" : v.btn(`ysign:${s.id}:y`, "sch_y_sign")}${v.btn(`ysign:${s.id}:n`, "sch_y_notyet")}</div>`]; });
        const test = P.tests.filter((x) => x.learner === l && x.cls === cls && x.subject === sub).at(-1), h = P.logged(l), wait = P.hours.filter((x) => x.learner === l && !x.yes), books = P.books.map((b) => [b.id, b.name]), pickB = books.length ? v.select("syB", "ybook", "sch_y_book", books) : "", bk = books.length ? P.recited(l, v.f["ybook"] ?? "") : null, end = P.ending(), packs = P.packs.filter((p) => p.learner === l && !p.ended), lev = P.levels[l] ?? [];
        return `${v.top("sch_skills")}${end.length ? noticeHtml(this.t, { level: "info", text: `${this.t("sch_y_ending")} ${end.map((x) => `${v.name(x.learner)} (${x.left}, ${x.until})`).join(", ")}` }) : ""}<div class="acl-form">${pickC}${pickS}${pickL}</div>
      ${v.section(this.t("sch_y_title"), `${rows.length ? `${v.table(["sch_y_skill", "of_col_state", "of_col_action"], rows)}<p><strong>${shEsc(this.t("sch_y_shown", { n: sh.done.length, m: skills.length }))}</strong></p>` : this.none()}<div class="acl-form">${v.field("syN", "ynote", "sch_y_missing", this.t("sch_y_missing_eg"))}</div>${test ? `<p>${shEsc(this.t(test.passed ? "fw_test_pass" : "sch_y_again"))} · ${this.day(test.day)} · ${shEsc(v.name(test.by))}</p>` : ""}${skills.length && !sh.left.length && !test?.passed ? `<div class="acl-form">${v.field("syT", "ytnote", "sch_y_tnote", this.t("sch_y_tnote_eg"))}</div><div class="acl-acts">${v.btn("ytest:y", "sch_y_pass", "primary")}${v.btn("ytest:n", "sch_y_notpass")}</div>` : ""}
        <h3>${shEsc(this.t("sch_y_add"))}</h3><div class="acl-form">${v.field("syA", "yname", "crl_f_name", this.t("sch_y_eg"))}${v.field("syM", "ymust", "sch_y_must", this.t("sch_y_must_eg"))}</div><div class="acl-acts">${v.btn("yadd", "acl_save")}</div>`)}
      ${v.section(this.t("sch_y_hours"), `<p><strong>${shEsc(this.t("sch_y_count", { h: Math.floor(h.minutes / 60), m: h.minutes % 60 }))}</strong></p>${wait.length ? v.table(["of_col_date", "of_col_what", "sn_f_minutes", "of_col_action"], wait.map((x) => [this.day(x.day), `<span dir="auto">${shEsc(x.what)}</span>`, String(x.minutes), v.btn(`yyes:${x.id}`, "ag_confirm")]), [2]) : ""}<div class="acl-form">${v.field("syD", "yday", "of_col_date", v.c.today)}${v.field("syI", "ymin", "sn_f_minutes", "120", "numeric")}${v.field("syW", "ywhat", "of_col_what", this.t("sch_y_what_eg"))}</div><div class="acl-acts">${v.btn("ylog", "acl_save")}</div>`)}
      ${v.section(this.t("sch_y_heart"), `${books.length ? `<div class="acl-form">${pickB}</div><p><strong>${shEsc(this.t("sch_y_known", { n: bk.known.length, share: v.c.share(bk.bp) }))}</strong></p>${bk.again.length ? `<p>${shEsc(this.t("sch_y_say", { list: bk.again.join(", ") }))}</p>` : ""}<div class="acl-form">${v.field("syP", "ypart", "sch_y_part", "1", "numeric")}</div><div class="acl-acts">${v.btn("yhear:y", "sch_y_knows")}${v.btn("yhear:n", "sch_y_notyet")}</div>` : this.none()}<div class="acl-form">${v.field("syE", "ybname", "crl_f_name", this.t("sch_y_book_eg"))}${v.field("syF", "ybparts", "sch_y_parts", "30", "numeric")}</div><div class="acl-acts">${v.btn("ybook", "acl_save")}</div>`)}
      ${v.section(this.t("sch_y_packs"), `${lev.length ? `<p>${shEsc(this.t("sd_col_level"))}: <strong><bdi>${shEsc(lev.at(-1).level)}</bdi></strong></p>` : ""}${packs.length ? v.table(["ct_f_title", "sch_y_left", "bo_valid_until", "of_col_action"], packs.map((p) => [`<span dir="auto">${shEsc(p.name)}</span>`, `${P.packLeft(p.id)} / ${p.lessons}`, this.day(p.until), `<div class="acl-acts">${P.packLeft(p.id) ? v.btn(`yuse:${p.id}`, "sch_y_use") : "–"}${p.used.length ? v.btn(`yback:${p.id}`, "sch_y_back") : ""}</div>`])) : this.none()}
        <div class="acl-form">${v.field("syG", "ylevel", "sd_col_level", "A2")}</div><div class="acl-acts">${v.btn("ylevel", "acl_save")}</div><div class="acl-form">${v.field("syH", "ypname", "ct_f_title", this.t("sch_y_pack_eg"))}${v.field("syJ", "ypn", "sch_y_lessons", "10", "numeric")}${v.field("syK", "ypuntil", "bo_valid_until", shAdd(v.c.today, 90))}</div><div class="acl-acts">${v.btn("ypack", "acl_save")}</div>`)}`;
    }
    // ---- courses, papers, marks asked about again and finishing ----
    coursesPage() {
        const v = this.v, P = this.P, term = v.termNow(), kids = this.kids(), pickL = v.select("szL", "zlearner", "sch_learner", kids), l = v.f["zlearner"] ?? "", list = P.courses.filter((c) => c.term === term?.id), teachers = v.E.staff.filter((s) => s.role === "teacher").map((s) => [s.id, s.name]), wd = [0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), this.t(`fw_wd_${d + 1}`)]);
        const rows = list.map((c) => { const inn = c.in.includes(l), w = c.wait.indexOf(l), fin = P.done.some((d) => d.learner === l && d.code === c.code); return [`<strong><bdi>${shEsc(c.code)}</bdi> <span dir="auto">${shEsc(c.name)}</span></strong><br><span class="note">${shEsc(v.name(c.teacher))}${c.needs.length ? ` · ${shEsc(`${this.t("sch_z_needs")}: ${c.needs.join(", ")}`)}` : ""}</span>`, this.when(c.times), String(c.credits), `${c.in.length} / ${c.places}${c.wait.length ? `<br><span class="note">${shEsc(this.t("sch_z_waiting", { n: c.wait.length }))}</span>` : ""}`, fin ? shEsc(this.t("fw_run_done")) : `<div class="acl-acts">${inn ? `${v.who === c.teacher ? v.btn(`zfin:${c.id}`, "sch_z_fin") : ""}${v.btn(`zdrop:${c.id}`, "sch_z_leave")}` : w >= 0 ? `<span class="note">${shEsc(this.t("sch_z_place", { n: w + 1 }))}</span>${v.btn(`zdrop:${c.id}`, "sch_z_leave")}` : v.btn(`zin:${c.id}`, "rd_choose")}</div>`]; });
        const look = P.toLookAt(v.who), appeals = P.appeals.filter((a) => !a.answer), aims = P.aims.map((a) => [a.id, a.name]), pickA = aims.length ? v.select("szA", "zaim", "sch_z_aim", aims) : "", go = aims.length ? P.toGo(l, v.f["zaim"] ?? "") : null, load = term && v.E.can(v.who, ["owner", "head"]) ? P.load(term.id) : [];
        return `${v.top("sch_courses")}<div class="acl-form">${pickL}</div>
      ${v.section(this.t("sch_z_title"), `${rows.length ? `${v.table(["sch_z_course", "sd_col_when", "sch_z_credits", "sch_z_places", "of_col_action"], rows, [2])}<p><strong>${shEsc(this.t("sch_z_now", { n: term ? P.credits(l, term.id) : 0 }))}</strong></p>` : this.none()}
        <h3>${shEsc(this.t("sch_z_add"))}</h3><div class="acl-form">${v.field("szC", "zcode", "gl_f_code", "MA101")}${v.field("szN", "zname", "crl_f_name", this.t("sch_z_eg"))}${v.select("szT", "zteach", "sch_role_teacher", teachers)}${v.field("szR", "zcred", "sch_z_credits", "6", "numeric")}${v.field("szP", "zplaces", "sch_z_places", "40", "numeric")}${v.select("szD", "zday", "sc_f_day", wd)}${v.field("szF", "zfrom", "acl_f_from", "09:00")}${v.field("szO", "zto", "acl_f_to", "10:30")}${v.field("szB", "zneeds", "sch_z_needs", "MA100")}</div><div class="acl-acts">${v.btn("zadd", "acl_save")}</div>`)}
      ${look.length ? v.section(this.t("sch_z_look"), look.map((p) => `<h3 dir="auto">${shEsc(`${v.name(p.learner)} · ${p.title}`)}</h3><p>${shEsc(this.t("sch_z_same", { share: v.c.share(p.same.bp), name: v.name(P.papers.find((x) => x.id === p.same.with).learner) }))}</p><div class="acl-form">${v.field(`szX${p.id}`, `zl-${p.id}`, "sch_z_lnote", this.t("sch_z_lnote_eg"))}</div><div class="acl-acts">${v.btn(`zlook:${p.id}:y`, "sch_z_fine")}${v.btn(`zlook:${p.id}:n`, "sch_z_notfine")}</div>`).join("")) : ""}
      ${v.section(this.t("sch_z_again"), `${appeals.length ? appeals.map((a) => { const w = v.E.works.find((x) => x.id === a.work); return `<h3 dir="auto">${shEsc(`${v.name(a.learner)} · ${w.title}`)}</h3><p dir="auto">${shEsc(a.why)}</p><div class="acl-form">${v.field(`szY${a.id}`, `za-${a.id}`, "dp_answer", this.t("sch_z_answer_eg"))}</div><div class="acl-acts">${v.btn(`zans:${a.id}:y`, "sch_z_change")}${v.btn(`zans:${a.id}:n`, "sch_z_stays")}</div>`; }).join("") : this.none()}`)}
      ${v.section(this.t("sch_z_finish"), `${aims.length ? `<div class="acl-form">${pickA}</div>${go ? `<p>${this.who(l)}: ${shEsc(go.credits || go.must.length ? this.t("sch_z_togo", { n: go.credits, list: go.must.join(", ") || "–" }) : this.t("sch_z_ready"))}</p>` : ""}${P.finishes.filter((f) => f.aim === v.f["zaim"]).map((f) => `<ul class="rows">${f.who.map((x) => `<li>${this.who(x)}</li>`).join("")}</ul>${f.approved ? `<p class="note">${shEsc(this.t("sch_approved_by", { name: v.name(f.approved) }))}</p>` : `<div class="acl-acts">${v.btn(`zok:${f.id}`, "of_do_approve", "primary")}</div>`}`).join("")}<div class="acl-acts">${v.btn("zlist", "sch_z_make")}</div>` : this.none()}
        <div class="acl-form">${v.field("szG", "zaname", "sch_z_aim", this.t("sch_z_aim_eg"))}${v.field("szH", "zacred", "sch_z_credits", "180", "numeric")}${v.field("szI", "zamust", "sch_z_must", "MA101, MA102")}</div><div class="acl-acts">${v.btn("zaim", "acl_save")}</div>`)}
      ${load.length ? v.section(this.t("sch_z_load"), v.table(["sch_role_teacher", "sch_z_week", "of_page_sch_learners"], load.map((x) => [shEsc(v.name(x.teacher)), shEsc(this.t("sch_y_count", { h: Math.floor(x.minutes / 60), m: x.minutes % 60 })), String(x.learners)]), [2])) : ""}`;
    }
    draw(page) { return page === "sch_skills" ? this.skillsPage() : this.coursesPage(); }
    act(rest) {
        const [k = "", a = "", b = ""] = rest.split(":"), v = this.v, f = v.f, P = this.P, did = (r) => v.said(r, "acl_ok_kept"), wipe = (...x) => { for (const y of x)
            f[y] = ""; }, l = f["ylearner"] ?? "", z = f["zlearner"] ?? "", list = (x) => x.split(",").map((y) => y.trim()).filter(Boolean);
        const acts = {
            yadd: () => { if (did(P.addSkill(v.who, { cls: f["ycls"] ?? "", subject: f["ysub"] ?? "", name: f["yname"] ?? "", must: f["ymust"] ?? "" })))
                wipe("yname", "ymust"); }, ysign: () => { if (did(P.sign(v.who, a, l, b === "y", b === "y" ? "" : f["ynote"] ?? "")))
                wipe("ynote"); }, ytest: () => { if (did(P.test(v.who, l, f["ycls"] ?? "", f["ysub"] ?? "", a === "y", f["ytnote"] ?? "")))
                wipe("ytnote"); },
            ylog: () => { if (did(P.log(v.who, { learner: l, day: (f["yday"] ?? "").trim() || v.c.today, minutes: shInt(f["ymin"] ?? ""), what: f["ywhat"] ?? "", where: "" })))
                wipe("yday", "ymin", "ywhat"); }, yyes: () => did(P.confirmHours(v.who, a)),
            ybook: () => { const r = P.addBook(v.who, f["ybname"] ?? "", shInt(f["ybparts"] ?? "")); if (did(r)) {
                f["ybook"] = r.id;
                wipe("ybname", "ybparts");
            } }, yhear: () => { if (did(P.hear(v.who, l, f["ybook"] ?? "", shInt(f["ypart"] ?? ""), a === "y")))
                wipe("ypart"); },
            ylevel: () => { if (did(P.setLevel(v.who, l, f["ylevel"] ?? "")))
                wipe("ylevel"); }, ypack: () => { if (did(P.addPack(v.who, { learner: l, name: f["ypname"] ?? "", lessons: shInt(f["ypn"] ?? ""), until: (f["ypuntil"] ?? "").trim() })))
                wipe("ypname", "ypn", "ypuntil"); }, yuse: () => did(P.useLesson(v.who, l, P.packs.find((p) => p.id === a)?.name ?? "")), yback: () => did(P.giveLessonBack(v.who, a, this.t("sch_y_back"))),
            zadd: () => { const from = spvMin(f["zfrom"] ?? ""), to = spvMin(f["zto"] ?? ""); if (did(P.addCourse(v.who, { term: v.termNow()?.id ?? "", code: f["zcode"] ?? "", name: f["zname"] ?? "", credits: shInt(f["zcred"] ?? ""), places: shInt(f["zplaces"] ?? ""), teacher: f["zteach"] ?? "", times: [{ day: Number(f["zday"] ?? 0), from, to }], needs: list(f["zneeds"] ?? "") })))
                wipe("zcode", "zname", "zcred", "zplaces", "zfrom", "zto", "zneeds"); },
            zin: () => { const r = P.choose(v.who, a, z); if (did(r) && r.waiting)
                v.note = { ok: true, text: this.t("sch_z_onlist") };
            else if (r.missing)
                v.note = { ok: false, text: `${this.t("sch_z_why_needs")} ${r.missing.join(", ")}` }; }, zdrop: () => { const r = P.drop(v.who, a, z); if (did(r) && r.next)
                v.note = { ok: true, text: this.t("sch_z_next", { name: v.name(r.next) }) }; }, zfin: () => did(P.finish(v.who, a, z)),
            zlook: () => did(P.looked(v.who, a, b === "y", f[`zl-${a}`] ?? "")), zans: () => did(P.answerAppeal(v.who, a, b === "y", f[`za-${a}`] ?? "")),
            zaim: () => { const r = P.addAim(v.who, f["zaname"] ?? "", shInt(f["zacred"] ?? ""), list(f["zamust"] ?? "")); if (did(r)) {
                f["zaim"] = r.id;
                wipe("zaname", "zacred", "zamust");
            } }, zlist: () => did(P.finishList(v.who, f["zaim"] ?? "")), zok: () => did(P.approveFinish(v.who, a)),
            hses: () => { if (did(P.session(v.who, { learner: f["hslearner"] ?? "", minutes: shInt(f["hsmin"] ?? ""), kind: f["hskind"] ?? "", goal: f["hsgoal"] ?? "", notes: f["hsnotes"] ?? "" })))
                wipe("hsmin", "hskind", "hsgoal", "hsnotes"); },
        };
        const go = Object.hasOwn(acts, k) ? acts[k] : undefined;
        if (!go)
            return false;
        v.note = null;
        go();
        return true;
    }
    /** Therapy sessions, on the health page, only for whoever may read them. */
    therapy() {
        const v = this.v;
        if (!v.E.can(v.who, ["owner", "head", "counsellor", "nurse"]))
            return "";
        const pick = v.select("shL", "hslearner", "sch_learner", this.kids()), l = v.f["hslearner"] ?? "", s = this.P.therapy.some((x) => x.learner === l) ? this.P.sessions(v.who, l) ?? [] : [];
        return v.section(this.t("sch_y_therapy"), `<div class="acl-form">${pick}</div>${s.length ? v.table(["of_col_date", "acl_col_journal_kind", "cs_f_goal", "sd_vf_notes"], [...s].reverse().slice(0, 8).map((x) => [this.day(x.day), `<span dir="auto">${shEsc(x.kind)}</span><br><span class="note">${shEsc(this.t("sk_minutes", { n: x.minutes }))}</span>`, `<span dir="auto">${shEsc(x.goal)}</span>`, `<span dir="auto">${shEsc(x.notes ?? "")}</span>`])) : this.none()}<div class="acl-form">${v.field("shK", "hskind", "acl_col_journal_kind", this.t("sch_y_therapy_eg"))}${v.field("shM", "hsmin", "sn_f_minutes", "30", "numeric")}${v.field("shG", "hsgoal", "cs_f_goal", this.t("sch_p_goal_eg"))}${v.field("shN", "hsnotes", "sd_vf_notes", this.t("sch_y_notes_eg"))}</div><div class="acl-acts">${v.btn("hses", "acl_save")}</div>`);
    }
    /** The labelled sample: two skills, a course with a waiting list, an aim, a book by heart and a lesson pack. */
    sample(s) {
        const P = this.P, t = this.t, d = this.v.E.today(), add = (code, name, day, places, needs = []) => P.addCourse("omar", { term: s.term, code, name, credits: 6, places, teacher: "tia", times: [{ day, from: 540, to: 630 }], needs }).id;
        const k = P.addSkill("tia", { cls: s.a, subject: s.M, name: t("sch_y_eg"), must: t("sch_y_must_eg") }).id;
        P.sign("tia", k, s.zoe, true);
        P.log("tia", { learner: s.zoe, day: d, minutes: 150, what: t("sch_y_what_eg"), where: "" });
        const x = add("MA101", t("sch_z_eg"), 0, 2), y = add("MA102", `${t("sch_z_eg")} 2`, 1, 40, ["MA101"]);
        for (const l of [s.zoe, s.kai, s.lea])
            P.choose("omar", x, l);
        P.finish("tia", x, s.zoe);
        P.choose("omar", y, s.zoe);
        P.addAim("ama", t("sch_z_aim_eg"), 6, ["MA101"]);
        const w = this.v.E.works.find((x) => this.v.E.markOf(x.id, s.zoe)?.state === "final");
        if (w)
            P.appeal("Nadia", s.zoe, w.id, t("sch_z_answer_eg"));
        const b = P.addBook("tia", t("sch_y_book_eg"), 30).id;
        for (const n of [1, 2, 3])
            P.hear("tia", s.zoe, b, n, n < 3);
        P.setLevel("tia", s.zoe, "A2");
        P.addPack("omar", { learner: s.zoe, name: t("sch_y_pack_eg"), lessons: 10, until: shAdd(d, 10) });
        P.useLesson("tia", s.zoe, t("sch_y_pack_eg"));
    }
}
