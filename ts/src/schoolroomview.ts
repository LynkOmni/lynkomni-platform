/** Seating, one action for several learners, extra help for a group and which course fits, on the school's own page (build section 9B;
 *  catalog/school.v1.json room), drawn with the parts of ts/src/schoolview.ts from ts/src/schoolroom.ts. Words in web/office (sch_rm_). */
import type { ScRes } from "./schoollive.js";
import { LiveSchoolRoom } from "./schoolroom.js";
import type { SrmLook } from "./schoolroom.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";

export const SRV_PAGES = ["sch_room"] as const;
const SRV_WHY: Record<string, string> = { look_first: "sch_rm_why_look", no_place: "sch_rm_why_place", place_taken: "sch_rm_why_place", no_work: "sch_rm_why_work", no_learner: "sch_why_learner", text_missing: "crl_why_name", figure: "prp_check_what_you_typed", teacher: "sch_why_class" };
export class SchoolRoomView {
  private kept: LiveSchoolRoom | null = null; private pick = ""; private idea: Record<string, number> | null = null; private seen: (SrmLook & { what: string; to: string }) | null = null; private group = "";
  constructor(private v: SchoolView) {}
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  get R(): LiveSchoolRoom { const v = this.v; if (this.kept?.school !== v.E) { this.kept = new LiveSchoolRoom(v.E, v.paths.P); this.pick = ""; this.idea = null; this.seen = null; this.group = ""; } return this.kept; }
  why(w: string): string | null { return SRV_WHY[w] ?? null; }
  private none(): string { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
  private nm(l: string): string { return `<bdi>${shEsc(this.v.name(l))}</bdi>`; }
  private kids(cls = ""): [string, string][] { return this.v.E.learners.filter((l) => l.state === "enrolled" && (!cls || l.cls === cls)).sort((a, b) => (a.name < b.name ? -1 : 1)).map((l) => [l.id, cls ? l.name : `${l.name} · ${this.v.E.cls(l.cls ?? "")?.name ?? ""}`]); }

  private seats(): string {
    const v = this.v, R = this.R, pickC = v.select("rmC", "rmcls", "sch_class", v.classes()), cls = v.f["rmcls"] ?? "", p = R.plan(cls), form = `<div class="acl-form">${pickC}${v.field("rmA", "rmrows", "pp_rows", "4", "numeric")}${v.field("rmB", "rmcols", "sch_rm_cols", "5", "numeric")}</div><div class="acl-acts">${v.btn("rmmake", "sch_rm_make", p ? "secondary" : "primary")}</div>`;
    if (!p) return v.section(this.t("sch_seats"), form); const at = this.idea ?? p.seats, on = new Map(Object.entries(at).map(([l, i]) => [i, l])), bad = R.notKept(cls), kids = this.kids(cls);
    const cell = (i: number): string => { const l = on.get(i), gap = p.gaps.includes(i), where = `${this.t("pp_rows")} ${Math.floor(i / p.columns) + 1}, ${this.t("sch_seat_n", { n: (i % p.columns) + 1 })}`; return `<button class="rm-seat${gap ? " rm-gap" : l ? " rm-on" : ""}" data-act="of:sch:rmseat:${i}" aria-label="${shEsc(`${where}: ${gap ? this.t("sch_rm_gap") : l ? v.name(l) : this.t("pp_k_open")}`)}"${l && l === this.pick ? ' aria-pressed="true"' : ""}>${gap ? "×" : l ? this.nm(l) : "–"}</button>`; };
    const map = `<div class="rm-room" role="group" aria-label="${shEsc(this.t("sch_seats"))}"><p class="rm-front">${shEsc(this.t("sch_rm_front"))}</p><div class="rm-grid" style="--rm-cols:${p.columns}">${Array.from({ length: p.rows * p.columns }, (_, i) => cell(i)).join("")}</div></div>`;
    if (this.idea) return v.section(this.t("sch_seats"), `${map}<div class="acl-acts">${v.btn("rmkeep", "sch_rm_keep", "primary")}${v.btn("rmdrop", "sch_rm_leave")}</div>`);
    const tell = [...bad.front.map((l) => this.t("sch_rm_notfront", { name: v.name(l) })), ...bad.apart.map(([a, b]) => this.t("sch_rm_notapart", { a: v.name(a), b: v.name(b) }))];
    const rules = [...p.front.map((l) => `<li>${this.nm(l)} · ${shEsc(this.t("sch_rm_near"))} ${v.btn(`rmnear:${l}:0`, "sch_q_out", "link")}</li>`), ...p.apart.map(([a, b]) => `<li>${this.nm(a)}, ${this.nm(b)} · ${shEsc(this.t("sch_rm_apart"))} ${v.btn(`rmpart:${a}:${b}:0`, "sch_q_out", "link")}</li>`)];
    return v.section(this.t("sch_seats"), `${form}<p>${shEsc(this.t("sch_rm_pick"))}</p><div class="acl-form">${v.select("rmP", "rmwho", "sch_learner", kids)}</div>${map}${bad.standing.length ? `<p>${shEsc(this.t("sch_rm_stand"))} ${bad.standing.map((l) => this.nm(l)).join(", ")}</p>` : ""}${tell.map((x) => `<p dir="auto">${shEsc(x)}</p>`).join("")}${rules.length ? `<ul data-order="fixed" data-why="steps">${rules.join("")}</ul>` : ""}
      <div class="acl-form">${v.select("rmO", "rmother", "sch_rm_from", kids)}</div><div class="acl-acts">${v.btn("rmsuggest", "sch_rm_suggest", "primary")}${v.btn("rmstand", "sch_rm_up")}${v.btn("rmnear", "sch_rm_near")}${v.btn("rmpart", "sch_rm_apart")}</div>`);
  }
  private several(): string {
    const v = this.v, open = this.R.helps.filter((g) => !g.ended), opts: [string, string][] = [...v.classes().map(([id, n]): [string, string] => [`move:${id}`, this.t("sch_rm_mv", { cls: n })]), ...open.map((g): [string, string] => [`help:${g.id}`, this.t("sch_rm_add", { name: g.name })])];
    const s = this.seen, why = (w: string): string => this.t(w === "already" ? "sch_rm_is" : w === "too_many" ? "sch_why_place" : w === "not_allowed" ? "sch_why_not_allowed" : "sch_why_learner");
    const boxes = this.kids().map(([id, n]) => `<label class="of-check"><input type="checkbox" data-in="of:sch:f:rms-${id}"${this.ticked(id) ? " checked" : ""}><span><bdi>${shEsc(n)}</bdi></span></label>`).join("");
    return v.section(this.t("sch_rm_several"), `<div class="rm-many">${boxes}</div><div class="acl-form">${v.select("rmW", "rmwhat", "sch_note_do", opts)}</div><div class="acl-acts">${v.btn("rmlook", "sch_rm_look", s ? "secondary" : "primary")}</div>${s ? `<div role="status"><p><strong>${shEsc(this.t("sch_rm_reach", { n: s.can.length }))}</strong> ${s.can.map((l) => this.nm(l)).join(", ")}</p>${s.not.map((x) => `<p>${this.nm(x.learner)}: ${shEsc(why(x.why))}</p>`).join("")}</div>${s.can.length ? `<div class="acl-acts">${v.btn("rmdo", "sch_rm_doit", "primary")}</div>` : ""}` : ""}`);
  }
  private ticked(id: string): boolean { const x = this.v.f[`rms-${id}`]; return x === "true" || x === "on"; }
  private groups(): string {
    const v = this.v, R = this.R, E = v.E, d = E.today(), pct = (n: number | null): string => (n === null ? "–" : v.c.share(n)), diff = (n: number | null): string => (n === null ? "–" : `<bdi dir="ltr">${n > 0 ? "+" : n < 0 ? "−" : ""}${shEsc(v.c.share(Math.abs(n)))}</bdi>`);
    const list = R.helps.filter((g) => !g.ended), one = list.map((g) => { const w = R.worked(v.who, g.id), works = E.works.filter((x) => x.subject === g.subject && x.id !== g.before);
      const more = this.group === g.id && w ? `${w.rows.length ? v.table(["sch_learner", "sch_rm_before", "sch_rm_after", "sch_rm_change", "of_col_action"], w.rows.map((r) => [this.nm(r.learner), pct(r.before), pct(r.after), diff(r.change), v.btn(`rmout:${g.id}:${r.learner}`, "sch_q_out", "link")]), [1, 2, 3]) : this.none()}<p>${w.average === null ? shEsc(this.t("sch_rm_few")) : `${shEsc(this.t("sch_rm_avg"))} ${diff(w.average)}`}</p>${works.length ? `<div class="acl-form">${v.select("rmX", "rmafter", "sch_rm_after", works.map((x) => [x.id, `${x.title} · ${E.cls(x.cls)?.name ?? ""}`]))}</div>` : ""}<div class="acl-acts">${works.length ? v.btn(`rmaft:${g.id}`, "acl_save", "primary") : ""}${v.btn(`rmend:${g.id}`, "sch_rm_end")}</div>` : "";
      return `<h3 dir="auto">${shEsc(g.name)}</h3><p dir="auto">${shEsc(g.aim)}</p><p>${this.nm(g.lead)} · <bdi>${shEsc(g.subject)}</bdi> · <bdi class="sch-day">${shEsc(g.from)}</bdi> – <bdi class="sch-day">${shEsc(g.to)}</bdi></p>${w ? `<div class="acl-acts">${v.btn(`rmopen:${g.id}`, this.group === g.id ? "gr_close" : "sch_rm_see", "link")}</div>` : ""}${more}`; }).join("");
    const works = E.works.map((x): [string, string] => [x.id, `${x.subject}: ${x.title} · ${E.cls(x.cls)?.name ?? ""}`]);
    return v.section(this.t("sch_rm_groups"), `${one || this.none()}${works.length ? `<div class="acl-form">${v.field("rgA", "rgn", "crl_f_name", this.t("sch_rm_group_eg"))}${v.field("rgB", "rga", "sch_rm_aim", this.t("sch_rm_aim_eg"))}${v.select("rgC", "rgl", "sch_role_teacher", E.staff.filter((s) => s.role === "teacher" || s.role === "head").map((s) => [s.id, s.name]))}${v.select("rgD", "rgw", "sch_rm_before", works)}${v.field("rgE", "rgf", "acl_f_from", d)}${v.field("rgF", "rgt", "acl_f_to", shAdd(d, 42))}</div><div class="acl-acts">${v.btn("rgadd", "acl_save")}</div>` : ""}`);
  }
  private courses(): string {
    const v = this.v, P = v.paths.P, term = v.termNow()?.id ?? ""; if (!P.aims.length || !P.courses.some((c) => c.term === term)) return "";
    const kid = v.select("rcA", "rcl", "sch_learner", this.kids()), aim = v.select("rcB", "rca", "sch_z_aim", P.aims.map((a) => [a.id, a.name])), l = v.f["rcl"] ?? "", rows = this.R.fits(l, term, v.f["rca"] ?? "");
    const say = (s: string, m: string[]): string => (s === "needs" ? `${this.t("sch_z_needs")}: ${m.map((x) => P.courses.find((c) => c.code === x)?.name ?? x).join(", ")}` : s === "clash" ? this.t("sch_z_why_clash") : s === "full" ? this.t("sch_why_place") : s === "have_it" ? this.t("sch_z_why_have") : this.t("sch_rm_free"));
    const table = rows.length ? v.table(["sch_z_course", "sch_z_credits", "of_col_state", "sch_rm_advice"], rows.map((r) => { const c = P.courses.find((x) => x.id === r.course)!; return [`<strong dir="auto">${shEsc(c.name)}</strong><br><bdi class="note">${shEsc(c.code)}</bdi>${r.must ? `<br>${shEsc(this.t("sch_rm_must"))}` : ""}`, String(r.credits), shEsc(say(r.stop, r.missing)), r.advice.map((a) => `<span dir="auto">${shEsc(a.words)}</span><br><span class="note">${this.nm(a.by)}</span>`).join("<br>") || "–"]; }), [1]) : this.none();
    return v.section(this.t("sch_rm_fit"), `<div class="acl-form">${kid}${aim}</div>${table}${rows.length ? `<div class="acl-form">${v.select("rcC", "rcc", "sch_z_course", rows.map((r) => [r.course, P.courses.find((x) => x.id === r.course)!.name]))}${v.field("rcD", "rcw", "sch_rm_advice", this.t("sch_rm_advice_eg"))}</div><div class="acl-acts">${v.btn("rcsay", "acl_save")}</div>` : ""}`);
  }
  draw(): string { return `${this.v.top("sch_room")}${this.seats()}${this.several()}${this.groups()}${this.courses()}`; }

  act(rest: string): boolean {
    const [k = "", a = "", b = "", c = ""] = rest.split(":"), v = this.v, f = v.f, R = this.R, w = v.who, cls = f["rmcls"] ?? "", s = (x: string): string => (f[x] ?? "").trim(), did = (r: ScRes, word = "acl_ok_kept", x?: Record<string, string | number>): boolean => v.said(r, word, x), who = f["rmwho"] ?? "", other = f["rmother"] ?? "";
    const [what = "", to = ""] = (f["rmwhat"] ?? "").split(":"), acts: Record<string, () => void> = {
      rmmake: () => { if (did(R.room(w, cls, shInt(s("rmrows")), shInt(s("rmcols"))))) { f["rmrows"] = ""; f["rmcols"] = ""; } },
      rmseat: () => { const at = Number(a), p = R.plan(cls), there = p && Object.keys(p.seats).find((l) => p.seats[l] === at); if (this.idea) return; if (p?.gaps.includes(at)) { did(R.gap(w, cls, at)); return; } if (there && there !== this.pick && !this.pick) { this.pick = there; f["rmwho"] = there; return; } const l = this.pick || who; this.pick = ""; if (there === l) return; if (did(R.sit(w, cls, l, at))) { const left = R.notKept(cls).standing[0]; if (left) f["rmwho"] = left; } },
      rmstand: () => { this.pick = ""; did(R.sit(w, cls, who, null)); }, rmnear: () => did(R.near(w, cls, a || who, b !== "0")), rmpart: () => did(R.apart(w, cls, a || who, b || other, c !== "0")),
      rmsuggest: () => { this.pick = ""; this.idea = R.suggest(w, cls); if (!this.idea) did({ ok: false, why: "not_allowed" }); }, rmkeep: () => { const i = this.idea; this.idea = null; if (i) did(R.keep(w, cls, i)); }, rmdrop: () => { this.idea = null; },
      rmlook: () => { this.seen = null; const r = R.look(w, what, to, v.E.learners.filter((l) => this.ticked(l.id)).map((l) => l.id)); if (r.ok) this.seen = { can: r.can!, not: r.not!, what, to }; else did(r); },
      rmdo: () => { const x = this.seen; this.seen = null; if (!x) return; const r = R.doIt(w, x.what, x.to); if (did(r, "sch_rm_done", { n: r.done?.length ?? 0 })) for (const y of Object.keys(f)) if (y.startsWith("rms-")) f[y] = ""; },
      rgadd: () => { const before = f["rgw"] ?? "", r = R.addHelp(w, { name: s("rgn"), aim: s("rga"), lead: f["rgl"] ?? "", subject: v.E.works.find((x) => x.id === before)?.subject ?? "", from: s("rgf"), to: s("rgt"), before }); if (did(r)) { this.group = r.id!; for (const y of ["rgn", "rga", "rgf", "rgt"]) f[y] = ""; } },
      rmopen: () => { this.group = this.group === a ? "" : a; }, rmout: () => did(R.out(w, a, b)), rmaft: () => did(R.after(w, a, f["rmafter"] ?? "")), rmend: () => did(R.endHelp(w, a)), rcsay: () => { if (did(R.advise(w, f["rcc"] ?? "", f["rcl"] ?? "", s("rcw")))) f["rcw"] = ""; },
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; if (!["rmlook", "rmdo"].includes(k)) this.seen = null; go(); return true;
  }
  /** The labelled sample: a room with a rule not kept yet, a group with its work before and after, and advice for a course. */
  sample(s: { a: string; zoe: string; kai: string; lea: string; max: string }): void {
    const R = this.R, v = this.v, d = v.E.today(), M = v.E.works.filter((w) => w.cls === s.a && w.by === "tia"); R.room("tia", s.a, 3, 4); [[s.zoe, 0], [s.kai, 1], [s.lea, 9]].forEach(([l, i]) => R.sit("tia", s.a, l as string, i as number)); R.gap("tia", s.a, 6); R.near("tia", s.a, s.lea, true); R.apart("tia", s.a, s.zoe, s.kai, true);
    if (M.length > 1) { const g = R.addHelp("tia", { name: this.t("sch_rm_group_eg"), aim: this.t("sch_rm_aim_eg"), lead: "tia", subject: M[0]!.subject, from: shAdd(d, -30), to: shAdd(d, 12), before: M[0]!.id }).id!; R.look("tia", "help", g, [s.zoe, s.kai, s.lea, s.max]); R.doIt("tia", "help", g); R.after("tia", g, M[1]!.id); this.group = g; }
    const c = v.paths.P.courses.find((x) => x.term === v.termNow()?.id); if (c) R.advise("tia", c.id, s.zoe, this.t("sch_rm_advice_eg"));
  }
}
