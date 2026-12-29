/** LynkSchool and LynkAcademy together, on screen (build section 9B, blueprint 78.17; rules in ts/src/schoollinks.ts): the class list that
 *  goes across, quiz results that come back as proposed marks, and who was in a live class. Only where the school uses LynkAcademy; every
 *  result still waits for the teacher, and nobody is marked absent by it. Words: web/office (sch_ac_). */
import type { SkSource } from "./schoollinks.js";
import type { SchoolView } from "./schoolview.js";
import { shEsc } from "./schoolview.js";

/** The labelled sample: a quiz with everybody's points and one live class that a learner missed. */
export function skSampleSource(kids: () => string[], points: () => number, label: (k: "quiz" | "live") => string): SkSource {
  const had = new Map<string, string>();
  return { papers: () => [{ course: "c", lesson: "l", label: label("quiz") }], lives: () => [{ id: "v", label: label("live") }],
    door: { unit: () => undefined, person: (p) => { const x = JSON.stringify(p), was = had.get(p.id); had.set(p.id, x); return !was ? (p.left ? "same" : "new") : was === x ? "same" : "changed"; },
      result: (p) => { const i = kids().indexOf(p), of = points(); return i < 0 || of < 1 ? null : { points: Math.max(0, of - 2 * i), of }; }, there: () => kids().slice(0, -1) } };
}
export class SchoolAcademyView {
  constructor(private v: SchoolView) {}
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  private src(): SkSource | null { return this.v.more.academy; }
  private box(body: string): string { return this.v.section("LynkAcademy", `<p class="note">${shEsc(this.t("sch_ac_rule"))}</p>${body}`); }
  listBox(): string { return this.src() ? this.box(`<div class="acl-acts">${this.v.btn("acsync", "sch_ac_sync")}</div>`) : ""; }
  marksBox(): string { const p = this.src()?.papers() ?? [], v = this.v; return p.length && v.f["work"] ? this.box(`<div class="acl-form">${v.select("schAcP", "acpaper", "sch_ac_paper", p.map((x, i) => [String(i), x.label]))}</div><div class="acl-acts">${v.btn("acmarks", "sch_ac_results")}</div>`) : ""; }
  hereBox(): string { const l = this.src()?.lives() ?? [], v = this.v; return l.length ? this.box(`<div class="acl-form">${v.select("schAcL", "aclive", "sch_ac_class", l.map((x) => [x.id, x.label]))}</div><div class="acl-acts">${v.btn("achere", "sch_ac_live")}</div>`) : ""; }
  act(rest: string): boolean {
    if (!["acsync", "acmarks", "achere"].includes(rest)) return false; const v = this.v, L = v.more.L, f = v.f; v.note = null;
    const said = (r: { ok: boolean; why?: string }, word: string, x: Record<string, string | number>): void => { if (r.why === "max_differs") v.note = { ok: false, text: this.t("sch_ac_max") }; else v.said(r, word, x); };
    if (rest === "acsync") { const r = L.sync(v.who); said(r, "sch_ac_synced", { n: r.added, m: r.changed }); }
    else if (rest === "acmarks") { const p = this.src()?.papers()[Number(f["acpaper"] ?? 0)]; if (p) { const r = L.results(v.who, f["work"] ?? "", p.course, p.lesson); said(r, "sch_ac_got", { n: r.proposed }); } }
    else { const r = L.liveClass(v.who, f["cls"] ?? "", f["day"] || v.c.today, 1, f["aclive"] || this.src()?.lives()[0]?.id || ""); said(r, "sch_ac_marked", { n: r.marked }); }
    return true;
  }
}
