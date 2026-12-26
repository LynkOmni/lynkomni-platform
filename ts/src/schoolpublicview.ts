/** The school's public page as the office writes it, on the admissions page, and the teachers a group of schools is missing, on the page
 *  with the head's report (build section 9B; catalog/school.v1.json public and wide.teachers). Words live in web/office (prefix sch_n_). */
import { SCHOOL_KIND } from "./schoolkinds.js";
import { LiveSchoolPublic } from "./schoolpublic.js";
import { swdTeachers } from "./schoolwide.js";
import type { SwdNeed } from "./schoolwide.js";
import { swvParts } from "./schoolwideview.js";
import { shEsc, shInt } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";
import type { ScRes } from "./schoollive.js";

export class SchoolPublicView {
  P: LiveSchoolPublic; needs: SwdNeed[] = [];
  constructor(private v: SchoolView) { this.P = new LiveSchoolPublic(v.E, v.more.A, v.more.F); }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  private words(d: { about: string; kinds: string[]; languages: string[] }): string { return `<p dir="auto">${shEsc(d.about)}</p><p class="note" dir="auto">${shEsc(`${d.kinds.map((k) => this.t(SCHOOL_KIND[k] ?? "sch_n_primary")).join(", ")} · ${d.languages.join(", ")}`)}</p>`; }
  html(): string {
    const v = this.v, P = this.P, now = P.page(), kinds = Object.keys(SCHOOL_KIND).map((k) => [k, this.t(SCHOOL_KIND[k]!)] as [string, string]);
    return v.section(this.t("sch_n_title"), `<p class="note">${shEsc(this.t("sch_n_rule"))}</p>${now ? `<p><strong>${shEsc(this.t("sch_n_live"))}</strong></p>${this.words(now)}<p>${shEsc(now.checked ? this.t("sch_n_badge", { day: now.checked }) : this.t("sch_n_nobadge"))}</p><div class="acl-acts">${v.btn("ndown", "sch_n_down")}</div>` : `<p>${shEsc(this.t("sch_n_none"))}</p>`}
      ${P.draft ? `<h3>${shEsc(this.t("sch_n_wait"))}</h3>${this.words(P.draft)}<div class="acl-acts">${v.btn("nok", "of_do_approve", "primary")}</div>` : ""}<div class="acl-form">${v.field("snA", "nabout", "sch_n_about", this.t("sch_n_about_eg"))}${v.field("snL", "nlangs", "sch_n_langs", this.t("sch_n_langs_eg"))}${v.select("snK", "nkind", "sch_n_kind", kinds)}${v.select("snB", "nkind2", "sch_n_also", [["", "–"], ...kinds])}</div><div class="acl-acts">${v.btn("nsave", "acl_save")}</div>`);
  }
  teachers(): string {
    const v = this.v; if (!v.E.can(v.who, ["owner", "head"])) return ""; const r = swdTeachers(this.needs, shInt(v.f["nweek"] || "20"));
    return v.section(this.t("sch_n_need"), `${r && this.needs.length ? `${v.table(["of_entity_school", "sch_n_lessons", "sch_n_teachers", "sch_n_missing", "of_col_action"], r.rows.map((x, i) => [`<strong dir="auto">${shEsc(x.school)}</strong>`, String(this.needs[i]!.lessons), String(this.needs[i]!.teachers), x.missing > 0 ? String(x.missing) : x.missing < 0 ? shEsc(this.t("sch_n_spare", { n: -x.missing })) : "0", v.btn(`nout:${i}`, "gl_remove", "link")]), [1, 2, 3])}${r.help.length ? `<ul class="rows">${r.help.map((h) => `<li><bdi>${shEsc(this.t("sch_n_help", { from: `\u2068${h.from}\u2069`, to: `\u2068${h.to}\u2069`, n: h.n }))}</bdi></li>`).join("")}</ul>` : ""}<p><strong>${shEsc(this.t("sch_n_short", { n: r.short }))}</strong></p>` : `<p class="note">${shEsc(this.t("so_none"))}</p>`}
      <div class="acl-form">${v.field("snW", "nweek", "sch_n_weekly", "20", "numeric")}${v.field("snS", "nschool", "crl_f_name", "Hill")}${v.field("snE", "nlessons", "sch_n_lessons", "120", "numeric")}${v.field("snT", "nteachers", "sch_n_teachers", "5", "numeric")}</div><div class="acl-acts">${v.btn("nadd", "acl_save")}</div>`);
  }
  act(rest: string): boolean {
    const [k = "", a = ""] = rest.split(":"), v = this.v, f = v.f, P = this.P, did = (r: ScRes): boolean => v.said(r, "acl_ok_kept");
    const acts: Record<string, () => void> = {
      nsave: () => { if (did(P.write(v.who, { about: f["nabout"] ?? "", kinds: [f["nkind"] ?? "", f["nkind2"] ?? ""].filter(Boolean), languages: swvParts(f["nlangs"] ?? ""), phone: "" }))) { f["nabout"] = ""; f["nlangs"] = ""; } }, nok: () => did(P.approve(v.who)), ndown: () => did(P.takeDown(v.who)),
      nadd: () => { const d = { school: (f["nschool"] ?? "").trim(), lessons: shInt(f["nlessons"] ?? ""), teachers: shInt(f["nteachers"] ?? "") }, ok = !!d.school && !this.needs.some((x) => x.school.toLowerCase() === d.school.toLowerCase()); if (did(!ok ? { ok: false, why: "name" } : Number.isNaN(d.lessons + d.teachers) ? { ok: false, why: "figure" } : { ok: true })) { this.needs.push(d); for (const x of ["nschool", "nlessons", "nteachers"]) f[x] = ""; } }, nout: () => { this.needs.splice(Number(a), 1); },
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; go(); return true;
  }
  /** The labelled sample: an approved page without the badge, new words waiting for a head, and three schools of a group. */
  sample(): void { const P = this.P, w = { about: this.t("sch_n_about_eg"), kinds: ["primary"], languages: swvParts(this.t("sch_n_langs_eg")), phone: "" }; P.write("omar", w); P.approve("ama"); P.write("omar", { ...w, kinds: ["primary", "secondary"] }); this.needs = [{ school: "North", lessons: 480, teachers: 20 }, { school: "South", lessons: 700, teachers: 30 }, { school: "Hill", lessons: 121, teachers: 9 }]; }
}
