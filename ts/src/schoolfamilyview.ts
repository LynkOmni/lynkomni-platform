/** LynkSchool and its families on screen (build section 9B; catalog/school.v1.json families), drawn with the parts of
 *  ts/src/schoolview.ts from ts/src/schoolfamilies.ts: messages, forms that ask for a yes, student cards, points for something good, the
 *  portfolio, and the totals of a group of schools. Words live in web/office (prefix sch_). */
import { LiveFamilies, LiveSchoolGroup } from "./schoolfamilies.js";
import type { SfmAnswer, SfmItem, SfmKind } from "./schoolfamilies.js";
import { LiveSchool } from "./schoollive.js";
import { noticeHtml } from "./errorbox.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";
import type { ScRes } from "./schoollive.js";

export const SF_PAGES = ["sch_messages", "sch_proud"] as const;
const SFV_KIND: Record<SfmKind, string> = { newsletter: "gr_kit_newsletter", notice: "sch_m_notice", urgent: "sch_m_urgent" };
const SFV_SAYS: Record<SfmAnswer, string> = { yes: "acl_yes", no: "acl_no", differ: "sch_a_differ", none: "sch_a_none" };
const SFV_ITEM: Record<SfmItem["kind"], string> = { work: "sch_o_work", award: "sch_o_award", activity: "sch_o_act" };

export class SchoolFamilyView {
  F: LiveFamilies; G: LiveSchoolGroup; private nth = 0; private form = ""; private found: { text: string; ok: boolean } | null = null;
  constructor(private v: SchoolView) { this.F = new LiveFamilies(v.E, () => this.code()); this.G = new LiveSchoolGroup("", () => v.E.today()); }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  /** The page's own codes; a real card's code comes from the cloud's random codes. */
  private code(): string { const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; let x = (++this.nth * 1_597_334_677 + this.v.E.now()) >>> 0, out = ""; for (let i = 0; i < 12; i++) { x = (Math.imul(x, 1_103_515_245) + 12_345) >>> 0; out += A[(x >>> 16) % A.length]; } return out.replace(/(.{4})(?=.)/g, "$1-"); }
  why(w: string): string | null { const W: Record<string, string> = { text_missing: "sch_why_words", no_photo_yes: "sch_why_photo", too_late: "sch_why_answer" }; return W[w] ?? null; }
  private none(): string { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
  private kids(): [string, string][] { return this.v.E.learners.filter((l) => l.state === "enrolled").map((l) => [l.id, `${l.name} · ${this.v.E.cls(l.cls ?? "")?.name ?? ""}`]); }
  private where(c: readonly string[]): string { return c.length ? c.map((x) => this.v.E.cls(x)?.name ?? "").join(", ") : this.t("sch_m_all"); }

  // ---- messages and forms ----
  private messages(): string {
    const v = this.v, F = this.F, all: [string, string][] = [["", this.t("sch_m_all")], ...v.classes()], today = v.E.today();
    const sent = [...F.notices].reverse().map((x) => [`<strong dir="auto">${shEsc(x.title)}</strong><br><span class="note" dir="auto">${shEsc(x.text)}</span>`, shEsc(`${this.t(SFV_KIND[x.kind])} · ${this.where(x.classes)}`), x.sent ? shEsc(this.t("sch_m_sent", { n: x.told.length })) : shEsc(this.t("gr_state_draft")), x.sent ? "–" : `${v.btn(`fsend:${x.id}`, "prp_approve_send")} ${v.btn(`fdrop:${x.id}`, "gl_remove")}`]);
    const calls = F.notices.flatMap((x) => { const u = x.sent ? F.unread(v.who, x.id) : null; return u?.length ? [noticeHtml(this.t, { level: "warning", text: `${x.title}. ${this.t("sch_m_unread")} ${u.join(", ")}` })] : []; }).join("");
    const forms = F.forms.filter((x) => !x.replaced), rows = [...forms].reverse().map((x) => { const y = F.tally(x.id); return [`<strong dir="auto">${shEsc(x.title)}</strong><br><span class="note" dir="auto">${shEsc(`${x.text} · ${this.where(x.classes)}`)}<br>${shEsc(this.t("sch_a_due"))}: <bdi class="sch-day">${shEsc(x.due)}</bdi></span>`, String(y.yes.length), String(y.no.length + y.differ.length), String(y.none.length), v.btn(`fopen:${x.id}`, "sc_show")]; });
    const open = forms.find((x) => x.id === this.form), one = !open ? "" : v.section(open.title, `${v.table(["sch_learner", "of_col_state"], (["differ", "none", "no", "yes"] as const).flatMap((k) => F.tally(open.id)[k].map((l) => [`<strong dir="auto">${shEsc(v.name(l))}</strong>`, shEsc(this.t(SFV_SAYS[k]))])))}
      ${F.tally(open.id).differ.map((l) => `<h3 dir="auto">${shEsc(v.name(l))}</h3><div class="acl-form">${v.field(`sfN${l}`, `fnote-${l}`, "sch_a_agreed", this.t("sch_a_text_eg"))}</div><div class="acl-acts">${v.btn(`fsettle:${l}:yes`, "sch_a_setyes")}${v.btn(`fsettle:${l}:no`, "sch_a_setno")}</div>`).join("")}`);
    return `${v.top("sch_messages")}${calls}${v.section(this.t("of_messages"), sent.length ? v.table(["ct_f_title", "acl_col_journal_kind", "of_col_state", "of_col_action"], sent) : this.none())}
      ${v.section(this.t("sch_m_write"), `<div class="acl-form">${v.select("sfK", "fkind", "acl_col_journal_kind", (Object.keys(SFV_KIND) as SfmKind[]).map((k) => [k, this.t(SFV_KIND[k])]))}${v.select("sfC", "fcls", "sch_class", all)}${v.field("sfT", "ftitle", "ct_f_title", this.t("sch_m_title_eg"))}${v.field("sfX", "ftext", "sch_m_text", this.t("sch_f_eg"))}</div><div class="acl-acts">${v.btn("fwrite", "acl_save", "primary")}</div>`)}
      ${v.section(this.t("sch_a_title"), `${rows.length ? v.table(["ct_f_title", "sch_a_yes", "sch_a_no", "sch_a_none", "of_col_action"], rows, [1, 2, 3]) : this.none()}<div class="acl-form">${v.field("sfA", "atitle", "ct_f_title", this.t("sch_a_eg"))}${v.field("sfB", "atext", "sch_m_text", this.t("sch_a_text_eg"))}${v.select("sfD", "acls", "sch_class", all)}${v.field("sfE", "adue", "sch_a_due", shAdd(today, 7))}${v.select("sfP", "aphoto", "sch_a_photo", [["", this.t("acl_no")], ["y", this.t("acl_yes")]])}</div><div class="acl-acts">${v.btn("fask", "sch_a_ask", "primary")}</div>`)}${one}`;
  }

  // ---- cards, points and the portfolio ----
  private proud(): string {
    const v = this.v, F = this.F, kids = this.kids(), pick = v.select("sfL", "flearner", "sch_learner", kids), l = v.f["flearner"] ?? "", today = v.E.today(), c = F.card(v.who, l), m = F.merit(v.who, l), p = F.portfolio(v.who, l);
    const said = this.found ? noticeHtml(this.t, this.found.ok ? { level: "success", text: this.found.text } : { level: "warning", text: this.found.text }) : "";
    const cards = `${c ? `<div class="sch-card"><strong dir="auto">${shEsc(c.name)}</strong><span dir="auto">${shEsc(`${this.t("sch_class")} ${c.cls}`)}</span><span>${shEsc(`${this.t("bo_valid_until")}: `)}<bdi>${shEsc(c.until)}</bdi></span></div><div class="acl-acts">${v.btn(`fstop:${l}`, "sch_k_stop")}</div>` : this.none()}<div class="acl-form">${v.field("sfU", "funtil", "bo_valid_until", shAdd(today, 300))}</div><div class="acl-acts">${v.btn("fcard", "sch_k_make")}</div><div class="acl-form">${v.field("sfV", "fcode", "sch_k_code", "K7QM-2XWP-9DRT")}</div><div class="acl-acts">${v.btn("fcheck", "sch_k_check")}</div>${said}`;
    const good = `${m?.list.length ? `<p><strong>${shEsc(`${this.t("pl_col_points")}: ${m.total}`)}</strong></p>${v.table(["of_credit_reason", "of_col_who", "pl_col_points", "of_col_action"], [...m.list].reverse().map((x) => [`<span dir="auto">${shEsc(x.why)}</span>`, shEsc(v.name(x.by)), String(x.points), v.btn(`fback:${x.id}`, "dp_take_back")]), [2])}` : this.none()}<div class="acl-form">${v.field("sfG", "fpoints", "pl_col_points", "5", "numeric")}${v.field("sfH", "fwhy", "of_credit_reason", this.t("sch_g_eg"))}</div><div class="acl-acts">${v.btn("fgive", "sch_g_give")}</div>`;
    const port = `${p?.length ? v.table(["ct_f_title", "acl_col_journal_kind", "of_col_date", "of_col_action"], [...p].reverse().map((x) => [`<strong dir="auto">${shEsc(x.title)}</strong>${x.shows.length ? `<br><span class="note" dir="auto">${shEsc(x.shows.map((y) => v.name(y)).join(", "))}</span>` : ""}`, shEsc(this.t(SFV_ITEM[x.kind])), `<bdi class="sch-day">${shEsc(x.day)}</bdi>`, v.btn(`fout:${x.id}`, "gl_remove")])) : this.none()}
      <div class="acl-form">${v.field("sfO", "fitem", "ct_f_title", this.t("sch_o_eg"))}${v.select("sfQ", "fitemk", "acl_col_journal_kind", (Object.keys(SFV_ITEM) as SfmItem["kind"][]).map((k) => [k, this.t(SFV_ITEM[k])]))}${v.select("sfS", "fshows", "sch_o_shows", [["", "–"], ...kids.filter(([k]) => k !== l)])}</div><div class="acl-acts">${v.btn("fadd", "sch_o_add")}</div>`;
    return `${v.top("sch_proud")}<div class="acl-form">${pick}</div>${v.section(this.t("sch_k_title"), cards)}${v.section(this.t("sch_g_title"), good)}${v.section(this.t("sch_o_title"), port)}`;
  }
  /** The schools of a group, on the page with the head's report: totals only. */
  group(): string {
    const g = this.G.view(); if (!g.length || !this.v.E.can(this.v.who, ["owner", "head"])) return "";
    return this.v.section(this.t("sch_u_title"), this.v.table(["of_col_what", "of_page_sch_learners", "sch_here_col", "sch_u_open"], g.map((x) => [`<strong dir="auto">${shEsc(x.name)}</strong>`, x.totals ? String(x.totals.learners) : shEsc(this.t("sch_u_few")), x.totals?.here_bp ? shEsc(this.v.c.share(x.totals.here_bp)) : "–", x.totals ? String(x.totals.registers_open) : "–"]), [1, 2, 3]));
  }
  draw(page: string): string { return page === "sch_messages" ? this.messages() : this.proud(); }

  act(rest: string): boolean {
    const [k = "", a = "", b = ""] = rest.split(":"), v = this.v, f = v.f, F = this.F, did = (r: ScRes): boolean => v.said(r, "acl_ok_kept"), wipe = (...x: string[]): void => { for (const y of x) f[y] = ""; };
    const acts: Record<string, () => void> = {
      fwrite: () => { if (did(F.write(v.who, { kind: (f["fkind"] || "newsletter") as SfmKind, title: f["ftitle"] ?? "", text: f["ftext"] ?? "", classes: f["fcls"] ? [f["fcls"]] : [] }))) wipe("ftitle", "ftext"); },
      fsend: () => did(F.approve(v.who, a)), fdrop: () => did(F.drop(v.who, a)), fopen: () => { this.form = this.form === a ? "" : a; },
      fask: () => { const r = F.ask(v.who, { title: f["atitle"] ?? "", text: f["atext"] ?? "", classes: f["acls"] ? [f["acls"]] : [], due: (f["adue"] ?? "").trim(), photo: f["aphoto"] === "y" }); if (did(r)) { wipe("atitle", "atext", "adue", "aphoto"); this.form = r.id!; } },
      fsettle: () => { if (did(F.settle(v.who, this.form, a, b === "yes", f[`fnote-${a}`] ?? ""))) wipe(`fnote-${a}`); },
      fcard: () => { const r = F.issue(v.who, f["flearner"] ?? "", (f["funtil"] ?? "").trim()); if (did(r)) { wipe("funtil"); v.note = { ok: true, text: this.t("sch_k_once", { code: r.code! }) }; } }, fstop: () => did(F.stop(v.who, a)),
      fcheck: () => { const r = F.check(f["fcode"] ?? ""); this.found = { ok: r.valid, text: this.t(r.valid ? "sch_k_ok" : r.real ? "sch_k_old" : "sch_k_fake") }; },
      fgive: () => { if (did(F.praise(v.who, f["flearner"] ?? "", shInt(f["fpoints"] ?? ""), f["fwhy"] ?? ""))) wipe("fpoints", "fwhy"); }, fback: () => { if (did(F.takeBack(v.who, a, f["fwhy"] ?? ""))) wipe("fwhy"); },
      fadd: () => { if (did(F.add(v.who, { learner: f["flearner"] ?? "", kind: (f["fitemk"] || "work") as SfmItem["kind"], title: f["fitem"] ?? "", shows: f["fshows"] ? [f["fshows"]] : [] }))) wipe("fitem", "fshows"); }, fout: () => did(F.remove(v.who, a)),
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; if (k !== "fcheck") this.found = null; go(); return true;
  }

  /** The labelled sample: a newsletter waiting, an urgent message somebody has not read, a trip two guardians see differently, a card. */
  sample(s: { a: string; zoe: string; kai: string; lea: string }): void {
    const F = this.F, E = this.v.E, t = this.t, d = E.today(); F.write("omar", { kind: "newsletter", title: t("sch_term_1"), text: t("sch_a_eg"), classes: [] }); const u = F.write("ama", { kind: "urgent", title: t("sch_m_title_eg"), text: t("sch_f_eg"), classes: [s.a] }).id!;
    for (const p of F.notices.find((x) => x.id === u)!.told.slice(1)) F.seen(p, u);
    E.addGuardian("omar", s.lea, "Paul", "Paul", ""); const q = F.ask("omar", { title: t("sch_a_eg"), text: t("sch_a_text_eg"), classes: [s.a], due: shAdd(d, 5) }).id!; F.answer("Nadia", q, s.zoe, true); F.answer("Rosa", q, s.lea, true); F.answer("Paul", q, s.lea, false); this.form = q;
    const p = F.ask("omar", { title: t("sch_a_photo"), text: t("sch_a_photo"), classes: [], due: shAdd(d, 30), photo: true }).id!; F.answer("Nadia", p, s.zoe, true); F.answer("Peter", p, s.kai, true);
    F.issue("omar", s.zoe, shAdd(d, 300)); F.praise("tia", s.zoe, 5, t("sch_g_eg")); F.add("tia", { learner: s.zoe, kind: "work", title: t("sch_o_eg"), shows: [s.kai] });
    this.G.join(E, "ama", "one", `${t("sch_class")} 4`); const two = new LiveSchool(E.staff, () => d, () => E.now()), c = two.addClass("omar", "1A", "tia", []).id!; for (const x of ["Uma", "Vic"]) two.enrol("omar", { name: x, adult: false, cls: c }); this.G.join(two, "ama", "two", `${t("sch_class")} 1`);
  }
}
