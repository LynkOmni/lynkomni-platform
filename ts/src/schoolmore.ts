/** LynkSchool's other pages (build section 9B; catalog/school.v1.json): admissions, fees, the timetable with cover, and exams. Drawn with the
 *  parts of ts/src/schoolview.ts, from the engines schooladmit.ts, schoolfees.ts and schooltime.ts. A person makes every offer and refusal; a
 *  payment by link counts only when the provider confirms it; who helps with a fee is never on a family's statement; the seating plan
 *  never says why someone sits apart. Words live in web/office (prefix sch_). */
import { SCHOOL } from "./school.generated.js";
import { LiveAdmissions } from "./schooladmit.js";
import type { SaChild, SaReason } from "./schooladmit.js";
import { LiveFees } from "./schoolfees.js";
import type { SfHelpKind } from "./schoolfees.js";
import { LiveTimetable } from "./schooltime.js";
import type { StLesson } from "./schooltime.js";
import type { ScRes } from "./schoollive.js";
import { LiveSchoolLinks } from "./schoollinks.js";
import type { SkSource } from "./schoollinks.js";
import { skSampleSource } from "./schoolacademyview.js";
import { lkInvoicerFor } from "./propertylinks.js";
import { LiveInvoices } from "./invlive.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";

export const SM_PAGES = ["sch_admit", "sch_fees", "sch_times", "sch_exams"] as const;
const SM_CHILD: Record<SaChild["state"], string> = { applied: "sch_st_applied", waiting: "sd_col_waiting", offered: "cc_col_offered", accepted: "so_q_accepted", declined: "pt_col_declined", refused: "sc_f_refused", withdrawn: "gw_cs_withdrawn" };
const SM_REASON: Record<SaReason, string> = { sibling: "sch_by_sibling", staff_child: "sch_by_staff", distance: "sch_by_distance", entrance_mark: "sch_by_mark", date_applied: "sch_by_date", special_need: "sch_by_need" };
const SM_HELP: Record<SfHelpKind, string> = { sibling: "sch_help_sibling", sponsor: "sch_help_sponsor", grant: "gl_dim_grant", bursary: "sch_help_bursary" };
const smTime = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const smClock = (s: string): number => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

export class SchoolMore {
  A: LiveAdmissions; F: LiveFees; T: LiveTimetable; L: LiveSchoolLinks;
  /** The sample's own LynkInv; a real school's is the one it uses. */
  I: LiveInvoices | null = null;
  private g = new Map<string, DataGrid>(); private bad = new Map<string, (string | null)[]>(); private left: { cls: string; subject: string; missing: number }[] = []; private twice: string[] = [];
  constructor(private v: SchoolView) { this.A = new LiveAdmissions(v.E); this.F = new LiveFees(v.E, v.c.currency()); this.T = new LiveTimetable(v.E, 5, 6); this.L = this.joined(); }
  /** LynkAcademy, where the school uses it; the sample brings one of its own. */
  private eg: SkSource | null = null;
  get academy(): SkSource | null {
    const v = this.v, cls = (): string => v.f["cls"] || v.E.classes[0]?.id || ""; if (!v.sampleOn) return v.c.academy?.() ?? null;
    return (this.eg ??= skSampleSource(() => v.E.roll(cls()).map((l) => l.id), () => v.E.works.find((w) => w.id === v.f["work"])?.max ?? 0, (k) => v.t(k === "quiz" ? "sch_quiz" : "sch_ac_class")));
  }
  private joined(): LiveSchoolLinks {
    const v = this.v; this.I = v.sampleOn ? new LiveInvoices(v.E.staff.map((s) => ({ id: s.id, name: s.name, role: s.role === "bursar" ? "accountant" : "owner" })) as never, () => v.c.today) : null; if (this.I) this.I.base = v.c.currency();
    const inv = this.I ? lkInvoicerFor(this.I) : v.c.invoicer?.() ?? null; const door = (): SkSource["door"] | undefined => this.academy?.door; return new LiveSchoolLinks(v.E, this.F, { ...(inv ? { inv } : {}), get academy() { return door(); } });
  }
  private invBox(): string { const v = this.v, on = !!this.I || !!v.c.invoicer; return v.section(this.t("c3_src_lynkinv"), `${this.note(this.t(on ? "prp_sent_inv" : "cs_why_no_billing", { n: Object.keys(this.L.sent).length }))}${on ? `<div class="acl-acts">${v.btn("fee:inv", "prp_send_inv")}</div>` : ""}`); }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  draw(page: string): string { return page === "sch_admit" ? this.admitPage() : page === "sch_fees" ? this.feesPage() : page === "sch_times" ? this.timesPage() : this.examsPage(); }
  /** The words for what these engines refuse; null leaves it to the first pages' words. */
  why(w: string): string | null {
    const W: Record<string, string> = { already_applied: "sch_why_already", out_of_order: "sch_why_order", no_place: "sch_why_place", not_open: "sch_why_round", places: "sch_why_places", order: "sch_why_reasons", guardian: "sch_why_guardian", figure: "sch_why_figure", no_plan: "sch_why_plan", already_billed: "sch_why_billed", amount: "sch_why_amount", from: "sch_why_from", parts: "sch_why_parts", nothing_owed: "sch_why_owed", no_bill: "sch_why_owed",
      room: "sch_why_room", needs: "sch_why_needs", does_not_fit: "sch_why_fit", clash: "sch_why_clash", not_free: "sch_why_free", time: "sch_why_time", two_at_once: "sch_why_twice", room_full: "sch_why_full" };
    return W[w] ?? null;
  }

  // ---- tables people type into ----
  private yn(): [string, string][] { return [["", this.t("acl_no")], ["y", this.t("acl_yes")]]; }
  private cols(id: string): GridCol[] {
    const cls: GridCol = { key: "cls", label: "sch_class", kind: "choice", options: this.v.classes() };
    return id === "kids" ? [{ key: "who", label: "sch_guardian", kind: "text", eg: "Nadia" }, { key: "name", label: "sch_child", kind: "text", eg: "Zoe" }, { key: "sib", label: "sch_by_sibling", kind: "choice", options: this.yn() }, { key: "far", label: "sch_far", kind: "text", eg: "900" }, { key: "mark", label: "sch_by_mark_pc", kind: "text", eg: "72" }]
      : id === "items" ? [{ key: "name", label: "acl_f_item", kind: "text", hint: "sch_fee_tuition" }, { key: "amount", label: "of_col_amount", kind: "text", eg: "250" }]
      : [cls, { key: "subject", label: "sch_subject", kind: "choice", options: [...new Set(this.v.E.classes.flatMap((c) => c.subjects.map((s) => s.subject)))].map((s) => [s, s] as [string, string]) }, { key: "n", label: "sch_per_week", kind: "text", eg: "4" }];
  }
  private grid(id: string): DataGrid {
    const cols = this.cols(id), g = new DataGrid(`sm${id}`, cols, 0, Object.fromEntries(cols.flatMap((c) => (c.options?.length ? [[c.key, c.options[0]![0]]] : [])))), was = this.g.get(id), blank = (): Record<string, string> => Object.fromEntries(cols.map((c) => [c.key, c.options?.[0]?.[0] ?? ""]));
    g.rows = was?.rows.length ? was.rows : id === "kids" ? [blank()] : [blank(), blank()]; (g as unknown as { pasted: string }).pasted = (was as unknown as { pasted?: string } | undefined)?.pasted ?? ""; this.g.set(id, g); return g;
  }
  private gridHtml(id: string): string { return this.grid(id).html(this.v.c.t, shEsc, `of:sch:m:${id}`, this.bad.get(id) ?? []); }
  /** Saves every good row and keeps the others with their reason. */
  private keep(id: string, rows: readonly { r: Record<string, string>; why: string | null }[]): void {
    const g = this.grid(id), bad = rows.filter((x) => x.why), good = rows.length - bad.length; g.rows = bad.map((x) => x.r); if (!bad.length) g.reset(1); this.bad.set(id, bad.map((x) => x.why));
    this.v.note = !rows.length ? { ok: false, text: this.t("crl_why_name") } : bad.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: bad.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private word(r: ScRes): string | null { if (r.ok) return null; const w = r.why ?? ""; return this.why(w) ?? (w === "name" ? "crl_why_name" : w === "not_allowed" ? "sch_why_not_allowed" : w === "class" ? "sch_why_class" : "sd_why_state"); }
  private none(): string { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
  private note(text: string): string { return `<p class="note">${shEsc(text)}</p>`; }
  private link(act: string, word: string): string { return this.v.btn(act, word, "link"); }

  // ---- admissions ----
  private round() { const f = this.v.f; if (!this.A.round(f["round"] ?? "")) f["round"] = this.A.rounds.at(-1)?.id ?? ""; return this.A.round(f["round"]!); }
  private admitPage(): string {
    const v = this.v, r = this.round(), kinds = SCHOOL.admissions.criteria.map((x) => [x, this.t(SM_REASON[x])] as const);
    let list = this.none();
    if (r) {
      const live = this.A.list(r.id), rest = this.A.children.filter((c) => c.round === r.id && !live.some((x) => x.child.id === c.id)).map((child) => ({ child, why: [] as SaReason[] }));
      const rows = [...live, ...rest].map(({ child: c, why }, i) => { const last = c.steps.at(-1), again = last?.what === "again", b = (k: string, w: string): string => this.link(`adm:${k}:${c.id}`, w);
        const acts = c.state === "applied" ? [b("offer", "sch_offer"), b("wait", "sch_wait"), b("refuse", "wh_n_refuse")] : c.state === "waiting" ? [b("offer", "sch_offer"), b("refuse", "wh_n_refuse")] : c.state === "offered" ? [b("yes", "sch_family_yes"), b("no", "sch_family_no")] : c.state === "refused" ? (again ? [b("back", "sch_back_on"), b("uphold", "sch_uphold")] : c.steps.some((s) => s.what === "again") ? [] : [b("again", "sch_ask_again")]) : [];
        const facts = why.map((x) => (x === "distance" ? this.t("sch_metres", { n: c.facts.distance_m ?? 0 }) : x === "entrance_mark" ? `${this.t("sch_by_mark")} ${v.c.share(c.facts.entrance_mark ?? 0)}` : this.t(SM_REASON[x]))).join(" · ");
        const n = this.A.number(c.id), more = c.state === "offered" && c.until ? this.t("sch_until", { day: c.until }) : n ? this.t("sch_wait_no", { n }) : again || c.state === "refused" ? last?.text ?? "" : "";
        return [i < live.length ? String(i + 1) : "–", `<span class="sch-who"><strong dir="auto">${shEsc(c.name)}</strong><br><span class="note" dir="auto">${shEsc(c.form)}</span></span>`, shEsc(facts || "–"), `${shEsc(this.t(again ? "sch_asked_again" : SM_CHILD[c.state]))}${more ? `<br><span class="note" dir="auto">${shEsc(more)}</span>` : ""}`, [...acts, ...(r.order.includes("entrance_mark") && (c.state === "applied" || c.state === "waiting") ? [b("mark", "sch_by_mark")] : [])].join(" ")]; });
      list = `${this.note(`${v.E.cls(r.cls)?.name ?? ""} · ${r.from} – ${r.to} · ${this.t("sch_places_left", { n: this.A.free(r.id), all: r.places })}`)}${this.note(this.t("sch_order_is", { list: r.order.map((x, i) => `${i + 1}. ${this.t(SM_REASON[x])}`).join(", ") }))}
        ${rows.length ? `<div class="acl-form">${v.field("smWhy", "awhy", "acl_f_reason", this.t("sch_adm_why_eg"))}${v.field("smDays", "adays", "sch_offer_days", "14", "numeric")}${v.field("smMark", "amark", "sch_by_mark", "72", "numeric")}</div>${v.table(["ag_col_n", "sch_child", "sch_why_here", "of_col_state", "of_col_action"], rows, [0])}` : this.none()}`;
    }
    return `${v.top("sch_admit")}${this.A.rounds.length > 1 ? `<div class="acl-form">${v.select("smRound", "round", "sch_round", this.A.rounds.map((x) => [x.id, x.name]))}</div>` : ""}${r ? list : ""}
      ${r ? v.section(this.t("sch_add_children"), `${this.gridHtml("kids")}<div class="acl-acts">${v.btn("m:save:kids", "acl_save", "primary")}</div>`) : ""}
      ${v.section(this.t("sch_open_round"), `<div class="acl-form">${v.field("smRN", "rname", "crl_f_name", "2027")}${v.select("smRC", "rcls", "sch_class", v.classes())}${v.field("smRP", "rplaces", "sch_places", "30", "numeric")}${v.field("smRF", "rfrom", "so_f_promo_from", "2026-11-20", "numeric")}${v.field("smRT", "rto", "so_f_promo_to", "2026-12-18", "numeric")}${v.select("smO1", "ro1", "sch_first_reason", kinds)}${v.select("smO2", "ro2", "sch_then_reason", [["", "–"], ...kinds])}${v.select("smO3", "ro3", "sch_last_reason", [["", "–"], ...kinds])}</div><div class="acl-acts">${v.btn("adm:open", "sch_open_round")}</div>`)}${v.pub.html()}`;
  }
  private admit(k: string, id: string): void {
    const v = this.v, f = v.f, why = (f["awhy"] ?? "").trim(), c = this.A.child(id), days = shInt(f["adays"] ?? "") || 14;
    if (k === "open") { if (v.said(this.A.open(v.who, { name: f["rname"] ?? "", cls: f["rcls"] ?? "", places: shInt(f["rplaces"] ?? ""), from: (f["rfrom"] ?? "").trim(), to: (f["rto"] ?? "").trim(), order: [f["ro1"], f["ro2"], f["ro3"]].filter((x): x is SaReason => !!x) }))) { f["round"] = this.A.rounds.at(-1)!.id; f["rname"] = ""; f["rplaces"] = ""; f["rfrom"] = ""; f["rto"] = ""; } return; }
    if (k === "mark") { const n = shInt(f["amark"] ?? ""); if (v.said(this.A.entrance(v.who, id, n * 100))) f["amark"] = ""; return; }
    const ok = v.said(k === "offer" ? this.A.offer(v.who, id, days, why) : k === "wait" ? this.A.wait(v.who, id) : k === "refuse" ? this.A.refuse(v.who, id, why) : k === "yes" || k === "no" ? this.A.answer(c?.form ?? "", id, k === "yes") : k === "again" ? this.A.askAgain(c?.form ?? "", id, why) : this.A.lookAgain(v.who, id, k === "back", why), k === "yes" ? "sch_on_roll" : "acl_ok_kept");
    if (ok) f["awhy"] = "";
  }
  private saveKids(): void {
    const v = this.v, r = this.round(), out: { r: Record<string, string>; why: string | null }[] = [];
    for (const x of this.grid("kids").filled()) { const n = (s: string | undefined): number | null => ((s ?? "").trim() ? shInt(s!) : null), far = n(x["far"]), mark = n(x["mark"]);
      out.push({ r: x, why: !v.E.can(v.who, SCHOOL.admissions.take_in) ? "sch_why_not_allowed" : Number.isNaN(far) || Number.isNaN(mark) || (mark ?? 0) > 100 ? "sch_why_figure" : this.word(this.A.apply(r?.id ?? "", (x["who"] ?? "").trim(), [{ name: x["name"] ?? "", facts: { sibling: x["sib"] === "y", distance_m: far, entrance_mark: mark === null ? null : mark * 100 } }])) }); }
    this.keep("kids", out);
  }

  // ---- fees ----
  private home(family: string): string { const E = this.v.E; return [...new Set(E.guardians.filter((g) => g.household === family).map((g) => g.person))].join(", ") || v0(E.learner(family)?.name); }
  private feesPage(): string {
    const v = this.v, E = v.E, F = this.F, m = v.c.money, cls = v.cls(), term = v.termNow(); if (!term) return `${v.top("sch_fees")}${this.note(this.t("sch_first"))}`;
    const plan = F.plans.find((p) => p.cls === cls && p.term === term.id), fc = F.forecast(), day = v.c.today, fams = [...new Set(F.bills.map((b) => b.family))];
    const rows = fams.map((h) => { const d = F.dues(h), late = d.filter((x) => x.due < day).reduce((a, x) => a + x.amount, 0), cr = F.credit(h); return [`<strong dir="auto">${shEsc(this.home(h))}</strong>`, shEsc([...new Set(F.bills.filter((b) => b.family === h).map((b) => v.name(b.learner)))].join(", ")), shEsc(m(d.reduce((a, x) => a + x.amount, 0))), shEsc(late ? m(late) : "–"), shEsc(cr ? m(cr) : "–"), v.btn(`open:${h}`, "sc_show")]; });
    const h = fams.includes(v.open) ? v.open : "", bills = F.bills.filter((b) => b.family === h), pays = F.pays.filter((p) => p.family === h);
    const one = !h ? "" : v.section(this.home(h), `${bills.map((b) => `<h3 dir="auto">${shEsc(v.name(b.learner))}</h3>${v.table(["acl_f_item", "of_col_amount"], [...b.lines.map((l) => [shEsc(l.help ? this.t(SM_HELP[l.name as SfHelpKind]) : l.name), shEsc(m(l.amount))]), [`<strong>${shEsc(this.t("of_total"))}</strong>`, `<strong>${shEsc(m(b.total))}</strong>`]], [1])}`).join("")}
      ${F.dues(h).length ? `<h3>${shEsc(this.t("sch_to_pay"))}</h3><ul class="rows">${F.dues(h).map((d) => `<li><span>${shEsc(`${d.due} · ${v.name(d.learner)}${d.due < day ? ` · ${this.t("of_case_late")}` : ""}`)}</span><span>${shEsc(m(d.amount))}</span></li>`).join("")}</ul>` : ""}
      ${pays.length ? `<h3>${shEsc(this.t("of_state_paid"))}</h3><ul class="rows">${pays.map((p) => `<li><span>${shEsc(`${p.day} · ${this.t(p.way === "cash" ? "acl_way_cash" : "sch_by_link")}${p.state === "sent" ? ` · ${this.t("iv_waiting_provider")}` : p.state === "failed" ? ` · ${this.t("iv_rs_failed")}` : ""}`)}</span><span>${shEsc(m(p.amount))}</span></li>`).join("")}</ul>` : ""}
      <h3>${shEsc(this.t("sch_take"))}</h3><div class="acl-form">${v.field("smPA", "pamount", "of_col_amount", "120", "decimal")}${v.select("smPW", "pway", "pa_col_channel", [["cash", this.t("acl_way_cash")], ["link", this.t("sch_by_link")]])}</div><div class="acl-acts">${v.btn(`fee:pay:${h}`, "sch_take", "primary")}</div>
      <h3>${shEsc(this.t("sch_parts"))}</h3><div class="acl-form">${v.select("smPB", "pbill", "sch_learner", bills.map((b) => [b.id, v.name(b.learner)]))}</div><div class="acl-form">${v.field("smPD", "pdays", "sch_part_days", `${shAdd(day, 10)}, ${shAdd(day, 40)}`)}</div><div class="acl-acts">${v.btn("fee:parts", "sch_parts_go")}</div>`);
    const wait = F.help.filter((x) => !x.ok), help = `${wait.length ? v.table(["sch_learner", "acl_col_journal_kind", "sch_from_whom", "of_col_amount", "of_col_action"], wait.map((x) => [`<strong dir="auto">${shEsc(v.name(x.learner))}</strong>`, shEsc(this.t(SM_HELP[x.kind])), `<span dir="auto">${shEsc(x.from)}</span>`, shEsc(x.bp !== null ? v.c.share(x.bp) : m(x.amount!)), this.link(`fee:help:${x.id}`, "of_do_approve")]), [3]) : ""}
      <div class="acl-form">${v.select("smHL", "hlearner", "sch_learner", E.learners.filter((l) => l.state === "enrolled").map((l) => [l.id, l.name]))}${v.select("smHK", "hkind", "acl_col_journal_kind", SCHOOL.fees.help_kinds.map((x) => [x, this.t(SM_HELP[x])]))}${v.field("smHF", "hfrom", "sch_from_whom", "Hope Fund")}${v.field("smHA", "hamount", "sch_help_amount", "10%")}</div><div class="acl-acts">${v.btn("fee:ask", "acl_save")}</div>`;
    return `${v.top("sch_fees")}<div class="acl-form">${v.select("smFC", "cls", "sch_class", v.classes())}</div>${this.note(`${term.name} · ${term.from} – ${term.to}`)}
      ${F.bills.length ? `<div class="cc-pills"><span class="chip">${shEsc(`${this.t("of_case_late")}: ${m(fc.late)}`)}</span>${fc.days.slice(0, 3).map((d) => `<span class="chip">${shEsc(`${d.due}: ${m(d.amount)}`)}</span>`).join("")}</div>` : ""}
      ${rows.length ? v.table(["sch_family", "of_page_sch_learners", "c3_owed", "of_case_late", "acl_f_credit", "of_col_action"], rows, [2, 3, 4]) : this.none()}${one}
      ${v.section(this.t("sch_plan"), `${plan ? `<ul class="rows">${plan.items.map((i) => `<li><span dir="auto">${shEsc(i.name)}</span><span>${shEsc(m(i.amount))}</span></li>`).join("")}<li><span>${shEsc(this.t("iv_col_due"))}</span><span>${shEsc(plan.due)}</span></li></ul><div class="acl-acts">${v.btn("fee:bill", "sch_bill_class", "primary")}</div>` : ""}${this.gridHtml("items")}<div class="acl-form">${v.field("smFD", "fdue", "iv_col_due", shAdd(day, 10), "numeric")}</div><div class="acl-acts">${v.btn("m:save:items", "acl_save")}</div>`)}
      ${v.section(this.t("sch_help"), help)}${this.invBox()}`;
  }
  private fee(k: string, id: string): void {
    const v = this.v, f = v.f, F = this.F, term = v.termNow()?.id ?? "";
    if (k === "inv") { const r = this.L.toInv(v.who); v.said(r, "prp_sent_inv", { n: r.bills + r.pays }); if (r.ok && r.left.length) v.note = { ok: false, text: this.t("iv_why_rate") }; }
    else if (k === "bill") { const r = F.billClass(v.who, v.cls(), term); if (!v.said(r)) return; const n = r.nobody.map((x) => v.name(x)).join(", "), w = r.waiting.map((x) => v.name(x)).join(", "); v.note = { ok: true, text: [this.t("sch_billed", { n: r.made.length }), n && this.t("sch_nobody", { list: n }), w && this.t("sch_help_first", { list: w })].filter(Boolean).join(" ") }; }
    else if (k === "help") v.said(F.approveHelp(id, v.who));
    else if (k === "ask") { const x = (f["hamount"] ?? "").trim(), pc = /^(\d{1,3})\s*[%٪]$/.exec(x), n = pc ? null : v.c.minor(x); if (v.said(F.addHelp(v.who, { learner: f["hlearner"] ?? "", term, kind: f["hkind"] as SfHelpKind, from: f["hfrom"] ?? "", ...(pc ? { bp: Number(pc[1]) * 100 } : { amount: n ?? 0 }) }), "sch_help_sent")) { f["hfrom"] = ""; f["hamount"] = ""; } }
    else if (k === "pay") { const way = f["pway"] === "link" ? "link" as const : "cash" as const; if (v.said(F.pay(v.who, id, v.c.minor(f["pamount"] ?? "") ?? 0, way), way === "link" ? "iv_waiting_provider" : "acl_ok_kept")) f["pamount"] = ""; }
    else if (k === "parts") { if (v.said(F.inParts(v.who, f["pbill"] ?? "", (f["pdays"] ?? "").split(/[\s,;،、，]+/).filter(Boolean)))) f["pdays"] = ""; }
  }
  private savePlan(): void {
    const v = this.v, rows = this.grid("items").filled(), items = rows.map((r) => ({ name: r["name"] ?? "", amount: v.c.minor(r["amount"] ?? "") ?? 0 })), bad = items.map((i) => (!i.name.trim() ? "crl_why_name" : i.amount < 1 ? "sch_why_amount" : null));
    if (!rows.length || bad.some(Boolean)) { this.bad.set("items", bad); v.note = { ok: false, text: this.t(rows.length ? "crl_rows_to_fix" : "crl_why_name", { n: bad.filter(Boolean).length }) }; return; }
    this.bad.delete("items"); if (v.said(this.F.setPlan(v.who, { cls: v.cls(), term: v.termNow()?.id ?? "", items, due: (v.f["fdue"] ?? "").trim() }))) { this.grid("items").reset(2); v.f["fdue"] = ""; }
  }

  // ---- the timetable and cover ----
  private wd(d: number): string { return this.t(`fw_wd_${d + 1}`); }
  private week(lessons: readonly StLesson[], cls: string): string {
    const v = this.v, T = this.T, days = Array.from({ length: T.days }, (_, d) => d);
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr><th>${shEsc(this.t("sch_lesson"))}</th>${days.map((d) => `<th>${shEsc(this.wd(d))}</th>`).join("")}</tr></thead><tbody>${Array.from({ length: T.periods }, (_, p) => p).filter((p) => lessons.some((l) => l.cls === cls && l.period === p)).map((p) => `<tr><td data-label="${shEsc(this.t("sch_lesson"))}"><strong>${p + 1}</strong></td>${days.map((d) => { const l = lessons.find((x) => x.cls === cls && x.day === d && x.period === p); return `<td data-label="${shEsc(this.wd(d))}">${l ? `<span dir="auto">${shEsc(l.subject)}</span><br><span class="note" dir="auto">${shEsc(`${v.name(l.teacher)} · ${l.room}`)}</span>` : "–"}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private timesPage(): string {
    const v = this.v, E = v.E, T = this.T, cls = v.cls(), now = T.now(), draft = T.tables.find((x) => x.state === "draft"), show = draft ?? now, day = (v.f["cday"] ||= v.c.today);
    const covers = T.covers.filter((c) => c.date === day).map((c) => { const free = T.freeFor(c); if (!c.by && !free.includes(v.f[`cv_${c.id}`] ?? "")) v.f[`cv_${c.id}`] = c.cover ?? free[0] ?? "";
      return [String(c.lesson.period + 1), `<strong>${shEsc(E.cls(c.lesson.cls)?.name)}</strong> · <span dir="auto">${shEsc(c.lesson.subject)}</span>`, shEsc(v.name(c.away)), c.by ? shEsc(v.name(c.cover ?? "")) : free.length ? `<select aria-label="${shEsc(this.t("sch_cover_by"))}" data-in="of:sch:f:cv_${c.id}">${free.map((x) => `<option value="${x}"${x === v.f[`cv_${c.id}`] ? " selected" : ""}>${shEsc(v.name(x))}</option>`).join("")}</select>` : shEsc(this.t("sch_nobody_free")), c.by ? shEsc(this.t("sch_approved_by", { name: v.name(c.by) })) : free.length ? this.link(`tt:cover:${c.id}`, "ag_confirm") : ""]; });
    return `${v.top("sch_times")}<div class="acl-form">${v.select("smTC", "cls", "sch_class", v.classes())}</div>
      ${show ? `${this.note(`${this.t(draft ? "sch_tt_draft" : "sch_tt_now")} · ${this.t("gl_col_version")} ${show.version}${show.approved_by ? ` · ${this.t("sch_approved_by", { name: v.name(show.approved_by) })}` : ""}`)}${show.lessons.some((l) => l.cls === cls) ? this.week(show.lessons, cls) : this.none()}${draft ? `<div class="acl-acts">${v.btn(`tt:approve:${draft.id}`, "of_do_approve", "primary")}</div>` : ""}` : this.none()}
      ${now ? v.section(this.t("sch_cover"), `<div class="acl-form">${v.select("smCT", "cteach", "sch_who_away", E.staff.filter((s) => s.role === "teacher").map((s) => [s.id, s.name]))}${v.field("smCD", "cday", "of_col_date", v.c.today, "numeric")}</div><div class="acl-acts">${v.btn("tt:away", "sch_find_cover")}</div>${covers.length ? v.table(["sch_lesson", "sch_class", "sch_who_away", "sch_cover_by", "of_col_action"], covers) : ""}`) : ""}${v.rota.html()}
      ${v.section(this.t("sch_make_tt"), `${this.left.length ? noticeHtml(this.t, { level: "warning", text: this.t("sch_not_fit", { list: this.left.map((x) => `${E.cls(x.cls)?.name} ${x.subject} (${x.missing})`).join(", ") }), how: this.t("sch_not_fit_how") }) : ""}${this.gridHtml("needs")}<div class="acl-acts">${v.btn("tt:make", "sch_propose", "primary")}</div>`)}
      ${v.section(this.t("sch_rooms"), `${T.rooms.length ? `<ul class="rows">${T.rooms.map((r) => `<li><span dir="auto">${shEsc(r.id)}</span><span>${shEsc(this.t("sch_seats_n", { n: r.seats }))}</span></li>`).join("")}</ul>` : ""}<div class="acl-form">${v.field("smRI", "rid", "crl_f_name", "R1")}${v.field("smRS", "rseats", "cs_f_seats", "30", "numeric")}</div><div class="acl-acts">${v.btn("tt:room", "acl_save")}</div>`)}`;
  }
  private times(k: string, id: string): void {
    const v = this.v, f = v.f, T = this.T;
    if (k === "room") { if (v.said(T.addRoom(v.who, (f["rid"] ?? "").trim(), shInt(f["rseats"] ?? "")))) { f["rid"] = ""; f["rseats"] = ""; } }
    else if (k === "approve") v.said(T.approve(id, v.who));
    else if (k === "away") { if (v.said(T.teacherAway(v.who, f["cteach"] ?? "", (f["cday"] ?? "").trim()))) v.note = { ok: true, text: this.t("sch_covers_found", { n: T.covers.filter((c) => c.date === f["cday"] && !c.by).length }) }; }
    else if (k === "cover") v.said(T.confirmCover(id, v.who, f[`cv_${id}`]));
    else if (k === "make") { const rows = this.grid("needs").filled(), needs = rows.map((r) => ({ cls: r["cls"] ?? "", subject: r["subject"] ?? "", per_week: shInt(r["n"] ?? ""), kind: "class" })), r = T.propose(v.who, needs); this.left = r.left ?? []; v.said(r, "sch_tt_made"); }
  }

  // ---- exams ----
  private examsPage(): string {
    const v = this.v, E = v.E, T = this.T, term = v.termNow(), subjects = [...new Set(E.classes.flatMap((c) => c.subjects.map((s) => s.subject)))], e = T.exams.find((x) => x.id === v.open);
    const rows = [...T.exams].sort((a, b) => (a.date === b.date ? a.from - b.from : a.date < b.date ? -1 : 1)).map((x) => [`<strong dir="auto">${shEsc(x.paper)}</strong>`, shEsc(x.date), shEsc(`${smTime(x.from)} – ${smTime(x.from + x.minutes)}`), shEsc(x.room), String(x.takers.length), v.btn(`open:${x.id}`, "sch_seats")]);
    let plan = ""; if (e) { const s = T.seating(e.room, e.date, e.from, 4), nr = Math.max(0, ...s.seats.map((x) => x.row)), ns = Math.max(0, ...s.seats.map((x) => x.seat)), lo = Math.min(...s.seats.map((x) => x.row), ...s.seats.map((x) => x.seat), 1);
      plan = v.section(`${e.room} · ${e.date} · ${smTime(e.from)}`, `${s.seats.length ? `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr><th>${shEsc(this.t("of_col_row"))}</th>${Array.from({ length: ns - lo + 1 }, (_, i) => `<th>${shEsc(this.t("sch_seat_n", { n: i + 1 }))}</th>`).join("")}</tr></thead><tbody>${Array.from({ length: nr - lo + 1 }, (_, r) => `<tr><td data-label="${shEsc(this.t("of_col_row"))}"><strong>${r + 1}</strong></td>${Array.from({ length: ns - lo + 1 }, (_, i) => { const x = s.seats.find((y) => y.row === r + lo && y.seat === i + lo); return `<td data-label="${shEsc(this.t("sch_seat_n", { n: i + 1 }))}">${x ? `<span dir="auto">${shEsc(v.name(x.learner))}</span><br><span class="note" dir="auto">${shEsc(`${x.paper} · ${this.t("sk_minutes", { n: x.minutes })}`)}</span>` : "–"}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>` : this.none()}
        ${s.beside ? this.note(this.t("sch_beside", { n: s.beside })) : ""}${s.apart.length ? this.note(this.t("sch_apart", { list: s.apart.map((x) => v.name(x)).join(", ") })) : ""}`); }
    return `${v.top("sch_exams")}${this.twice.length ? noticeHtml(this.t, { level: "warning", text: this.t("sch_twice_who", { list: this.twice.map((x) => v.name(x)).join(", ") }), how: this.t("sch_twice_how") }) : ""}${rows.length ? v.table(["sch_paper_name", "of_col_date", "dr_f_time", "sch_room", "of_page_sch_learners", "of_col_action"], rows, [4]) : this.none()}${plan}
      ${v.section(this.t("sch_add_exam"), T.rooms.length && term ? `<div class="acl-form">${v.select("smEC", "ecls", "sch_class", v.classes())}${v.select("smES", "esub", "sch_subject", subjects.map((s) => [s, s]))}${v.field("smED", "eday", "of_col_date", shAdd(v.c.today, 7), "numeric")}${v.field("smEF", "efrom", "ag_start", "09:00", "numeric")}${v.field("smEM", "emin", "sn_f_minutes", "90", "numeric")}${v.select("smER", "eroom", "sch_room", T.rooms.map((r) => [r.id, r.id]))}</div><div class="acl-acts">${v.btn("ex:add", "acl_save", "primary")}</div>` : this.note(this.t("sch_rooms_first")))}
      ${v.section(this.t("sch_extra"), `<div class="acl-form">${v.select("smXL", "xlearner", "sch_learner", E.learners.filter((l) => l.state === "enrolled").map((l) => [l.id, l.name]))}${v.field("smXT", "xtime", "sch_extra_time", "25", "numeric")}${v.select("smXR", "xroom", "sch_own_room", this.yn())}</div><div class="acl-acts">${v.btn("ex:extra", "acl_save")}</div>`)}`;
  }
  private exam(k: string): void {
    const v = this.v, f = v.f, T = this.T; this.twice = [];
    if (k === "add") { const cls = f["ecls"] ?? "", r = T.addExam(v.who, { paper: `${f["esub"] ?? ""} ${v.E.cls(cls)?.name ?? ""}`, date: (f["eday"] ?? "").trim(), from: smClock(f["efrom"] ?? ""), minutes: shInt(f["emin"] ?? ""), takers: v.E.roll(cls).map((l) => l.id), room: f["eroom"] ?? "" }); this.twice = r.who ?? []; if (v.said(r)) f["efrom"] = ""; }
    else if (k === "extra") { const x = (f["xtime"] ?? "").trim(); if (v.said(T.arrange(v.who, f["xlearner"] ?? "", x ? shInt(x) * 100 : 0, f["xroom"] === "y"))) f["xtime"] = ""; }
  }

  act(rest: string): boolean {
    const [k = "", a = "", b = ""] = rest.split(":");
    if (k === "m") { this.v.note = null; if (a === "save") { if (b === "kids") this.saveKids(); else this.savePlan(); } else { const g = this.grid(a), n = g.act(rest.slice(k.length + a.length + 2)); if (n > 0) this.v.note = { ok: true, text: this.t("of_grid_added", { n }) }; } return true; }
    const go: Record<string, ((x: string, id: string) => void) | undefined> = { adm: (x, id) => this.admit(x, id), fee: (x, id) => this.fee(x, id), tt: (x, id) => this.times(x, id), ex: (x) => this.exam(x) };
    if (!Object.prototype.hasOwnProperty.call(go, k)) return false; this.v.note = null; go[k]!(a, b); return true;
  }
  input(rest: string, value: string): boolean { const m = /^m:([a-z]+):(.*)$/s.exec(rest); if (!m) return false; this.grid(m[1]!).input(m[2]!, value); return true; }

  /** The sample school's admissions, fees, week and exams. */
  sample(s: { a: string; b: string; zoe: string; kai: string; lea: string; max: string; ida: string; term: string; M: string; R: string }): void {
    const { A, F, T } = this, d = this.v.c.today, unit = this.v.c.minor("1") ?? 1;
    const r = A.open("ama", { name: String(Number(d.slice(0, 4)) + 1), cls: s.b, places: 2, from: shAdd(d, -20), to: shAdd(d, 20), order: ["sibling", "distance"] }).id!;
    A.apply(r, "Lucy", [{ name: "Eve", facts: { sibling: true, distance_m: 2400 } }]); A.apply(r, "Paul", [{ name: "Finn", facts: { distance_m: 650 } }, { name: "Gia", facts: { distance_m: 650 } }]); A.apply(r, "Sara", [{ name: "Hugo", facts: { distance_m: 3100 } }]);
    const id = (n: string): string => A.children.find((c) => c.name === n)!.id; A.offer("ama", id("Eve"), 14); A.wait("ama", id("Gia")); A.refuse("ama", id("Hugo"), this.t("sch_adm_why_eg")); A.askAgain("Sara", id("Hugo"), this.t("sch_adm_again_eg"));
    F.setPlan("bea", { cls: s.a, term: s.term, items: [{ name: this.t("sch_fee_tuition"), amount: 300 * unit }, { name: this.t("sch_fee_books"), amount: 45 * unit }], due: shAdd(d, -5) });
    F.approveHelp(F.addHelp("bea", { learner: s.kai, term: s.term, kind: "sponsor", from: "Hope Fund", bp: 5000 }).id!, "ama"); F.addHelp("bea", { learner: s.max, term: s.term, kind: "bursary", from: "Hope Fund", amount: 100 * unit });
    F.billClass("bea", s.a, s.term); const fam = F.bills.map((b) => b.family); F.pay("omar", fam[0]!, 360 * unit, "cash"); F.pay("omar", fam[1]!, 100 * unit, "cash"); if (fam[2]) F.pay("omar", fam[2], 345 * unit, "link");
    T.addRoom("omar", "R1", 24); T.addRoom("omar", "R2", 24);
    T.approve(T.propose("omar", [s.a, s.b].flatMap((cls) => [{ cls, subject: s.M, per_week: 5, kind: "class" }, { cls, subject: s.R, per_week: 4, kind: "class" }])).id ?? "", "ama");
    T.teacherAway("omar", "tia", d); let x = shAdd(d, 7); while (T.weekday(x) === null) x = shAdd(x, 1);
    T.arrange("ama", s.lea, 2500, false); T.arrange("ama", s.max, 0, true);
    T.addExam("omar", { paper: `${s.M} 4A`, date: x, from: 540, minutes: 90, takers: this.v.E.roll(s.a).map((l) => l.id), room: "R1" }); T.addExam("omar", { paper: `${s.R} 4B`, date: x, from: 540, minutes: 60, takers: this.v.E.roll(s.b).map((l) => l.id), room: "R1" });
  }
}
const v0 = (x: string | undefined): string => x ?? "–";
