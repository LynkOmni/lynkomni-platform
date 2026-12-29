/** Grants, sponsors, the school's plan and the comparison, on screen (build section 9B; catalog/school.v1.json better), drawn with the
 *  parts of ts/src/schoolview.ts from ts/src/schoolbetter.ts. Words live in web/office (prefix sch_v_ and sch_x_). */
import { LiveSchoolBetter, sbtAverages } from "./schoolbetter.js";
import type { SbtFigure, SbtSent } from "./schoolbetter.js";
import { noticeHtml } from "./errorbox.js";
import { shAdd, shEsc } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";
import type { ScRes } from "./schoollive.js";

export const SBV_PAGES = ["sch_support", "sch_better"] as const;
const SBV_FIG: Record<SbtFigure, string> = { here_bp: "sch_here_col", class_size_x10: "sch_x_size", learners_per_teacher_x10: "sch_x_ratio" };
const sbvNum = (s: string): number => (/^\d{1,9}$/.test(s.trim()) ? Number(s.trim()) : NaN);

export class SchoolBetterView {
  B: LiveSchoolBetter; private others: SbtSent[] = [];
  constructor(private v: SchoolView) { this.B = new LiveSchoolBetter(v.E); }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  why(w: string): string | null { const W: Record<string, string> = { no_yes: "sch_v_why_yes", no_paper: "sch_v_why_paper", same_paper: "sch_v_why_same", steps: "sch_x_why_steps" }; return W[w] ?? null; }
  private none(): string { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
  private day(d: string): string { return `<bdi class="sch-day">${shEsc(d)}</bdi>`; }
  private kids(): [string, string][] { return this.v.E.learners.filter((l) => l.state === "enrolled").map((l) => [l.id, `${l.name} · ${this.v.E.cls(l.cls ?? "")?.name ?? ""}`]); }
  private fig(f: SbtFigure, n: number): string { return f === "here_bp" ? this.v.c.share(n) : (n / 10).toFixed(1); }

  private support(): string {
    const v = this.v, B = this.B, m = v.c.money, today = v.E.today(), money = v.E.can(v.who, ["owner", "head", "bursar"]), open = B.grants.filter((g) => !g.closed), rows = [...B.grants].reverse().map((g) => { const x = B.grant(g.id)!; return [`<strong dir="auto">${shEsc(g.name)}</strong><br><span class="note">${this.day(g.day)} · ${shEsc(`${g.count} × ${m(g.each)}`)}</span>`, m(x.due), m(x.came), m(x.open), g.closed ? shEsc(this.t("fc_cat_closed")) : v.btn(`vclose:${g.id}`, "sch_v_close")]; });
    const list = B.sponsors.filter((s) => !s.ended), wait = list.flatMap((s) => s.told.filter((r) => !r.approved).map((r) => ({ s, r }))), sp = [...list].reverse().map((s) => [`<strong><bdi>${shEsc(v.name(s.learner))}</bdi></strong><br><span class="note" dir="auto">${shEsc(s.sponsor)}</span>`, shEsc(this.t(s.yes ? "sch_v_said" : "sch_v_ask")), m(s.amount), m(s.got.reduce((n, x) => n + x.amount, 0)), v.btn(`vend:${s.id}`, "sch_v_end")]);
    const pickS = list.length ? v.select("svS", "vspon", "sch_help_sponsor", list.map((s) => [s.id, `${s.sponsor} · ${v.name(s.learner)}`])) : "";
    return `${v.top("sch_support")}${!money ? "" : `${v.section(this.t("sch_v_grants"), `${rows.length ? v.table(["ct_f_title", "sch_v_due", "sch_v_came", "sch_v_open", "of_col_action"], rows, [1, 2, 3]) : this.none()}
        ${open.length ? `<h3>${shEsc(this.t("sch_v_write"))}</h3><div class="acl-form">${v.select("svG", "vgrant", "gl_dim_grant", open.map((g) => [g.id, g.name]))}${v.field("svA", "vamount", "of_col_amount", "500", "decimal")}${v.field("svD", "vday", "of_col_date", today)}${v.field("svP", "vpaper", "sch_v_paper", "TR-2041")}${v.field("svN", "vnote", "sch_v_note", this.t("sch_v_note_eg"))}</div><div class="acl-acts">${v.btn("vgot", "acl_save", "primary")}</div>` : ""}
        <h3>${shEsc(this.t("sch_v_add"))}</h3><div class="acl-form">${v.field("svT", "vname", "crl_f_name", this.t("sch_v_eg"))}${v.field("svE", "veach", "sch_v_each", "25", "decimal")}${v.field("svC", "vcount", "sch_v_day", today)}${v.select("svK", "vcls", "sch_class", [["", this.t("sch_m_all")], ...v.classes()])}</div><div class="acl-acts">${v.btn("vadd", "acl_save")}</div>`)}`}
      ${v.section(this.t("sch_v_sponsors"), `${sp.length ? v.table(["sch_learner", "of_col_state", "sch_v_promised", "sch_v_came", "of_col_action"], sp, [2, 3]) : this.none()}
        ${wait.map(({ s, r }) => `<h3 dir="auto">${shEsc(`${this.t("sch_v_report")} · ${v.name(s.learner)}`)}</h3><p dir="auto">${shEsc(r.words)}</p><p class="note">${this.day(r.from)} – ${this.day(r.to)}${r.here_bp === null ? "" : ` · ${shEsc(this.t("sch_here", { share: v.c.share(r.here_bp) }))}`}</p><div class="acl-acts">${v.btn(`vok:${r.id}`, "of_do_approve")}</div>`).join("")}
        ${pickS ? `<div class="acl-form">${pickS}${v.field("svM", "vsamount", "of_col_amount", "500", "decimal")}</div><div class="acl-acts">${v.btn("vgave", "sch_v_dogave")}</div><div class="acl-form">${v.field("svW", "vwords", "sch_v_words", this.t("sch_v_words_eg"))}${v.field("svF", "vfrom", "acl_f_from", shAdd(today, -30))}${v.field("svO", "vto", "acl_f_to", today)}</div><div class="acl-acts">${v.btn("vreport", "sch_v_doreport")}</div>` : ""}
        <h3>${shEsc(this.t("sch_v_addsp"))}</h3><div class="acl-form">${v.field("svB", "vsponsor", "crl_f_name", this.t("sch_v_sp_eg"))}${v.select("svL", "vlearner", "sch_learner", this.kids())}${v.field("svQ", "vpromise", "sch_v_promised", "900", "decimal")}${v.field("svR", "vuntil", "acl_f_to", shAdd(today, 90))}</div><div class="acl-acts">${v.btn("vsp", "acl_save")}</div>`)}`;
  }
  private better(): string {
    const v = this.v, B = this.B, today = v.E.today(), late = B.late(), term = v.termNow(), staff = v.E.staff.map((s): [string, string] => [s.id, s.name]), own = term ? B.own(term.id) : {}, avg = sbtAverages([...this.others, ...(term && B.send(term.id) ? [B.send(term.id)!] : [])]);
    const goals = [...B.goals].reverse().map((g) => { const p = B.progress(g.id), now = g.looks.at(-1)?.value ?? g.start; return v.section(g.name, `<p><strong>${shEsc(this.t("sch_x_way", { share: v.c.share(p) }))}</strong> · ${shEsc(this.t("sch_x_from", { start: g.start, now, target: g.target, unit: g.unit }))}</p><p class="note">${shEsc(`${v.name(g.who)} · ${this.t("cs_f_due")}: `)}${this.day(g.due)}</p><ul class="rows">${g.steps.map((s, i) => `<li><span><bdi>${shEsc(s.what)}</bdi></span>${s.done ? `<span>${this.day(s.done)}</span>` : g.approved && !g.ended ? v.btn(`xstep:${g.id}:${i}`, "sch_x_done") : ""}</li>`).join("")}</ul>
        ${g.ended ? `<p dir="auto">${shEsc(g.ended.note)}</p>` : !g.approved ? `<div class="acl-acts">${v.btn(`xok:${g.id}`, "of_do_approve", "primary")}</div>` : `<div class="acl-form">${v.field(`sx1${g.id}`, `xv-${g.id}`, "sch_x_now", "12", "numeric")}${v.field(`sx2${g.id}`, `xn-${g.id}`, "sch_x_word", this.t("sch_x_word_eg"))}</div><div class="acl-acts">${v.btn(`xlook:${g.id}`, "sch_x_measure")}${v.btn(`xend:${g.id}`, "sch_x_end")}</div>`}`); }).join("");
    return `${v.top("sch_better")}${late.length ? noticeHtml(this.t, { level: "warning", text: `${this.t("sch_x_late")} ${late.map((g) => g.name).join(", ")}` }) : ""}${goals}
      ${v.section(this.t("sch_x_add"), `<div class="acl-form">${v.field("sxN", "xname", "cs_f_goal", this.t("sch_x_eg"))}${v.field("sxU", "xunit", "sch_x_unit", this.t("sch_x_unit_eg"))}${v.field("sxS", "xstart", "sch_x_start", "40", "numeric")}${v.field("sxT", "xtarget", "sch_x_target", "20", "numeric")}${v.field("sxD", "xdue", "cs_f_due", shAdd(today, 90))}${v.select("sxW", "xwho", "sch_x_who", staff)}${v.field("sxP", "xsteps", "sch_x_steps", this.t("sch_x_steps_eg"))}</div><div class="acl-acts">${v.btn("xadd", "acl_save")}</div>`)}
      ${v.section(this.t("sch_x_beside"), `<p class="note">${shEsc(this.t("sch_x_beside_how"))}</p>${v.table(["of_col_what", "sch_x_ours", "sch_x_theirs"], (Object.keys(SBV_FIG) as SbtFigure[]).map((f) => { const a = avg.find((x) => x.figure === f); return [shEsc(this.t(SBV_FIG[f])), own[f] === undefined ? "–" : shEsc(this.fig(f, own[f]!)), a ? shEsc(this.fig(f, a.avg)) : shEsc(this.t("sch_x_few"))]; }), [1, 2])}<div class="acl-acts">${v.btn(B.shares ? "xshare:n" : "xshare:y", B.shares ? "sch_x_stop" : "sch_x_share")}</div>`)}`;
  }
  draw(page: string): string { return page === "sch_support" ? this.support() : this.better(); }

  act(rest: string): boolean {
    const [k = "", a = "", b = ""] = rest.split(":"), v = this.v, f = v.f, B = this.B, did = (r: ScRes): boolean => v.said(r, "acl_ok_kept"), wipe = (...x: string[]): void => { for (const y of x) f[y] = ""; }, amt = (x: string): number => v.c.minor(f[x] ?? "") ?? NaN, today = v.E.today(), day = (x: string, d: string): string => (f[x] ?? "").trim() || d;
    const acts: Record<string, () => void> = {
      vadd: () => { if (did(B.addGrant(v.who, { name: f["vname"] ?? "", each: amt("veach"), day: day("vcount", today), classes: f["vcls"] ? [f["vcls"]] : [] }))) wipe("vname", "veach", "vcount"); }, vgot: () => { if (did(B.got(v.who, f["vgrant"] ?? "", amt("vamount"), day("vday", today), f["vpaper"] ?? ""))) wipe("vamount", "vday", "vpaper"); }, vclose: () => { if (did(B.closeGrant(v.who, a, f["vnote"] ?? ""))) wipe("vnote"); },
      vsp: () => { if (did(B.addSponsor(v.who, { sponsor: f["vsponsor"] ?? "", learner: f["vlearner"] ?? "", amount: amt("vpromise"), from: today, to: day("vuntil", shAdd(today, 90)) }))) wipe("vsponsor", "vpromise", "vuntil"); }, vgave: () => { if (did(B.gave(v.who, f["vspon"] ?? "", amt("vsamount"), today))) wipe("vsamount"); }, vend: () => did(B.endSponsor(v.who, a, this.t("sch_v_end"))),
      vreport: () => { if (did(B.draftReport(v.who, f["vspon"] ?? "", day("vfrom", shAdd(today, -30)), day("vto", today), f["vwords"] ?? ""))) wipe("vwords", "vfrom", "vto"); }, vok: () => did(B.approveReport(v.who, a)),
      xadd: () => { if (did(B.addGoal(v.who, { name: f["xname"] ?? "", unit: f["xunit"] ?? "", start: sbvNum(f["xstart"] ?? ""), target: sbvNum(f["xtarget"] ?? ""), due: day("xdue", shAdd(today, 90)), who: f["xwho"] ?? "", steps: (f["xsteps"] ?? "").split(/[,;\u060C\u3001\uFF0C]/) }))) wipe("xname", "xunit", "xstart", "xtarget", "xdue", "xsteps"); },
      xok: () => did(B.approveGoal(v.who, a)), xstep: () => did(B.stepDone(v.who, a, Number(b))), xlook: () => { if (did(B.measure(v.who, a, sbvNum(f[`xv-${a}`] ?? ""), f[`xn-${a}`] ?? ""))) wipe(`xv-${a}`, `xn-${a}`); }, xend: () => { if (did(B.endGoal(v.who, a, f[`xn-${a}`] ?? ""))) wipe(`xn-${a}`); }, xshare: () => did(B.setShare(v.who, a === "y")),
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; go(); return true;
  }
  /** The labelled sample: a grant partly paid, a sponsor whose report waits, a goal under way and five other schools that said yes. */
  sample(s: { zoe: string; kai: string }): void {
    const B = this.B, t = this.t, d = this.v.E.today(), g = B.addGrant("bea", { name: t("sch_v_eg"), each: 2_500, day: d, classes: [] }).id!; B.got("bea", g, 10_000, d, "TR-2041");
    const p = B.addSponsor("bea", { sponsor: t("sch_v_sp_eg"), learner: s.zoe, amount: 90_000, from: d, to: shAdd(d, 90) }).id!; B.agree("Nadia", p, true); B.gave("bea", p, 45_000, d); B.draftReport("tia", p, shAdd(d, -30), d, t("sch_v_words_eg")); B.addSponsor("bea", { sponsor: t("sch_v_sp_eg"), learner: s.kai, amount: 60_000, from: d, to: shAdd(d, 90) });
    const x = B.addGoal("omar", { name: t("sch_x_eg"), unit: t("sch_x_unit_eg"), start: 40, target: 20, due: shAdd(d, 60), who: "tia", steps: t("sch_x_steps_eg").split(/[,;\u060C\u3001\uFF0C]/) }).id!; B.approveGoal("ama", x); B.measure("tia", x, 32, ""); B.stepDone("tia", x, 0);
    this.others = [9_100, 9_350, 8_900, 9_420, 9_230].map((here_bp, i) => ({ here_bp, class_size_x10: 280 + i * 12, learners_per_teacher_x10: 190 + i * 7 }));
  }
}
