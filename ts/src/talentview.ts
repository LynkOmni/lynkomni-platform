/** LynkHR's talent pages (section 6 leader gaps; catalog/workforce.v1.json talent): internal moves, gigs and mentors with LynkAssist's
 *  labelled drafts (hr_talent), succession (hr_succession), workforce plans (hr_plan), pay equity (hr_equity), and the handbook and ID
 *  cards (hr_handbook). Drawn only here from LynkHR's talent engine (ts/src/talentlive.ts) on LynkHR's working records and pay, with
 *  the Working as and sample of ts/src/workforceview.ts. Succession, plans and pay equity are shown only to HR and the owner. Words
 *  live in web/work (prefix tl_). The host binds data-act (wk:tl:...) and data-in (wk:tl:...). */
import { moneyIn } from "./payview.js";
import { LiveTalent } from "./talentlive.js";
import type { Readiness } from "./talentlive.js";
import type { WorkforceView } from "./workforceview.js";
import type { LivePay } from "./paylive.js";
import { noticeHtml } from "./errorbox.js";
import { randomBelow } from "./emulator.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface TalentCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; wf: WorkforceView; pay: () => LivePay }
export const TALENT_PAGES = ["hr_talent", "hr_succession", "hr_plan", "hr_equity", "hr_handbook"] as const;
const tlEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TL_READY: readonly Readiness[] = ["now", "one_year", "two_years"];
const TL_ALPHA = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
/** A whole-percent share from basis points (5,000 is 50%). */
const tlPct = (bp: number): string => String(Math.floor(bp / 100));

export class TalentView {
  note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; draft: { what: string; lines: { key: string; vars: Record<string, string | number> }[] } | null = null;
  shownCode: { card: string; code: string } | null = null;
  private T: LiveTalent | null = null;
  constructor(private c: TalentCtx) {}
  get L(): LiveTalent { if (!this.T) this.T = new LiveTalent(this.c.wf.E, this.c.pay()); return this.T; }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get who(): string { return this.c.wf.who; }
  private boss(): boolean { return this.L.boss(this.who); }
  private name(id: string): string { return this.c.wf.E.person(id)?.name ?? id; }
  private posTitle(id: string): string { return this.c.wf.E.position(id)?.title ?? id; }

  // ---- parts -----------------------------------------------------------------------------------------------------------------
  private top(page: string, rule: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const E = this.c.wf.E, opts = [...E.users.map((u) => u.id), ...E.staff.filter((e) => E.placed(e.id, this.c.today)).slice(0, 12).map((e) => e.id)];
    const label = (id: string): string => id === "owner" ? this.t("wf_u_owner") : id === "hr" ? this.t("wf_u_hr") : id === "hr-de" ? this.t("wf_u_hr_de") : this.name(id);
    return `<h1>${tlEsc(this.t(`wk_page_${page}`))}</h1>${this.c.wf.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${tlEsc(this.t("wf_sample_on"))}</span></p>` : ""}
      <div class="acl-form"><label class="of-field" for="tlWho"><span>${tlEsc(this.t("wf_working_as"))}</span><select id="tlWho" data-in="wk:wf:who">${opts.map((id) => `<option value="${tlEsc(id)}"${id === this.who ? " selected" : ""}>${tlEsc(label(id))}</option>`).join("")}</select></label></div>${n}<p class="note">${tlEsc(this.t(rule))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="wk:tl:${tlEsc(act)}">${tlEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${tlEsc(this.t(label))}</span><input id="${id}" data-in="wk:tl:f:${key}" inputmode="${mode}" autocomplete="off" value="${tlEsc(this.f[key] ?? "")}" placeholder="${tlEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${tlEsc(this.t(label))}</span><select id="${id}" data-in="wk:tl:f:${key}">${opts.map(([a, b]) => `<option value="${tlEsc(a)}"${a === v ? " selected" : ""}>${tlEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${tlEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${tlEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${tlEsc(this.t(title))}</h2>${rule ? `<p class="note">${tlEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${tlEsc(this.t("wf_none"))}</p>`; }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private said(r: { ok: boolean; why?: string }, okWord = "wf_ok_saved"): boolean { this.note = r.ok ? { ok: true, text: this.t(okWord) } : { ok: false, text: this.t(r.why ?? "wf_why_state") }; return r.ok; }
  private hrOnly(page: string, rule: string): string { return `${this.top(page, rule)}<p class="note">${tlEsc(this.t("tl_hr_only"))}</p>`; }
  private people(): [string, string][] { return this.c.wf.E.scope(this.who, this.c.today).map((p) => [p.id, p.name] as [string, string]); }
  private positions(): [string, string][] { return this.c.wf.E.positions.map((p) => [p.id, `${p.id} · ${p.title}`] as [string, string]); }
  private skills(): [string, string][] { return this.c.wf.E.skills.map((s) => [s.id, s.name] as [string, string]); }
  private draftHtml(): string {
    if (!this.draft) return "";
    const body = this.draft.lines.length ? `<ul class="tl-draft">${this.draft.lines.map((l) => `<li>${tlEsc(this.t(l.key, l.vars))}</li>`).join("")}</ul>` : this.none();
    return `<div class="tl-draftbox" role="group" aria-label="${tlEsc(this.t("tl_draft_label"))}">${noticeHtml(this.t, { level: "info", text: this.t("tl_draft_label") })}<h3>${tlEsc(this.t(this.draft.what))}</h3>${body}<div class="acl-acts">${this.btn("dropdraft", "of_done")}</div></div>`;
  }

  draw(page: string): string {
    if (!this.c.wf.E.units.length) return `${this.top(page, `tl_rule_${page}`)}<div class="of-empty"><p>${tlEsc(this.t("tl_empty"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
    switch (page) {
      case "hr_talent": return this.talentPage();
      case "hr_succession": return this.boss() ? this.successionPage() : this.hrOnly(page, "tl_rule_hr_succession");
      case "hr_plan": return this.boss() ? this.planPage() : this.hrOnly(page, "tl_rule_hr_plan");
      case "hr_equity": return this.boss() ? this.equityPage() : this.hrOnly(page, "tl_rule_hr_equity");
      case "hr_handbook": return this.handbookPage();
      default: return "";
    }
  }

  // ---- internal moves, gigs, mentors and drafts -------------------------------------------------------------------------------
  private talentPage(): string {
    const L = this.L, me = this.who, E = this.c.wf.E;
    const moves = L.moves(me).map((m) => [tlEsc(this.name(m.person)), tlEsc(this.posTitle(m.position)), `<span dir="ltr">${tlEsc(tlPct(m.share))}%</span>`,
      tlEsc(m.missing.length ? m.missing.map((s) => E.skills.find((x) => x.id === s)?.name ?? s).join(", ") : this.t("tl_nothing_missing")), this.acts([this.btn(`dev:${m.person}:${m.position}`, "tl_draft_plan", "link")])]);
    const gigs = L.gigs.slice().reverse().map((g) => [tlEsc(g.title), tlEsc(E.skills.find((s) => s.id === g.skill)?.name ?? g.skill), tlEsc(this.t("tl_hours", { n: g.hours })),
      tlEsc(this.t(g.state === "open" ? "wf_pos_open" : g.state === "filled" ? "wf_pos_filled" : "wf_pos_closed")) + (g.picked ? `<br><span class="note">${tlEsc(this.name(g.picked))}</span>` : g.interested.length ? `<br><span class="note">${tlEsc(this.t("tl_interested", { n: g.interested.length }))}</span>` : ""),
      this.acts(g.state !== "open" ? [] : [...(E.placed(me) && !g.interested.includes(me) ? [this.btn(`interest:${g.id}`, "tl_im_interested", "primary")] : []),
        ...((g.by === me || this.boss()) ? g.interested.filter((p) => p !== me).map((p) => this.btn(`pick:${g.id}:${p}`, "tl_pick", "link").replace("</button>", ` · ${tlEsc(this.name(p))}</button>`)) : [])])]);
    const mineOn = !L.noSuggest.has(me), mentorOn = L.mentors.has(me);
    const mine = E.placed(me) ? `<div class="acl-acts">${this.btn(`suggestme:${mineOn ? "no" : "yes"}`, mineOn ? "tl_stop_suggest" : "tl_start_suggest")}${this.btn(`mentor:${mentorOn ? "no" : "yes"}`, mentorOn ? "tl_stop_mentor" : "tl_be_mentor")}</div>` : "";
    const mentorSkill = this.f["msk"] ?? this.skills()[0]?.[0] ?? "", mentors = mentorSkill ? L.mentorsFor(mentorSkill, me) : [];
    const needs = this.boss() ? this.section("tl_set_needs", `<div class="acl-form">${this.select("tlNP", "np", "wf_f_position", this.positions())}${this.select("tlNS", "ns", "wf_f_skill", this.skills())}${this.select("tlNL", "nl", "tl_f_level", [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]])}</div><div class="acl-acts">${this.btn("need", "tl_add_need", "primary")}${this.btn(`jobpost:${this.f["np"] ?? this.positions()[0]?.[0] ?? ""}`, "tl_draft_job")}</div>`, "tl_needs_rule") : "";
    return `${this.top("hr_talent", "tl_rule_hr_talent")}${this.draftHtml()}${mine}
      ${this.section("tl_moves", moves.length ? this.table(["wf_f_name", "wf_f_position", "tl_col_covers", "tl_col_missing", "of_col_action"], moves, [2]) : this.none(), "tl_moves_rule")}
      ${this.section("tl_gigs", `${gigs.length ? this.table(["tl_f_title", "wf_f_skill", "py_col_hours", "wf_col_state", "of_col_action"], gigs) : this.none()}<div class="acl-form">${this.field("tlGT", "gt", "tl_f_title", "tl_hint_gig")}${this.select("tlGS", "gs", "wf_f_skill", this.skills())}${this.select("tlGL", "gl", "tl_f_level", [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]])}${this.field("tlGH", "gh", "py_col_hours", "tl_hint_hours", "numeric")}</div><div class="acl-acts">${this.btn("gig", "tl_post_gig")}</div>`, "tl_gigs_rule")}
      ${this.section("tl_mentors", `<div class="acl-form">${this.select("tlMS", "msk", "wf_f_skill", this.skills())}</div>${mentors.length ? `<ul class="list">${mentors.map((p) => `<li><p>${tlEsc(this.name(p))}</p></li>`).join("")}</ul>` : this.none()}`, "tl_mentors_rule")}
      ${needs}`;
  }

  // ---- succession --------------------------------------------------------------------------------------------------------------
  private successionPage(): string {
    const b = this.L.bench(this.who) ?? [];
    const rows = b.map((x) => [tlEsc(this.posTitle(x.position)), x.nominees.length ? x.nominees.map((n) => `${tlEsc(this.name(n.person))} · ${tlEsc(this.t(`tl_ready_${n.readiness}`))}`).join("<br>") : tlEsc(this.t("tl_nobody")),
      x.atRisk ? `<strong>${tlEsc(this.t("tl_at_risk"))}</strong>` : tlEsc(this.t("tl_covered"))]);
    return `${this.top("hr_succession", "tl_rule_hr_succession")}${this.section("tl_bench", rows.length ? this.table(["wf_f_position", "tl_col_successors", "wf_col_state"], rows) : this.none())}
      ${this.section("tl_mark_key", `<div class="acl-form">${this.select("tlKP", "kp", "wf_f_position", this.positions())}</div><div class="acl-acts">${this.btn("key", "tl_mark_key_do", "primary")}</div>`)}
      ${this.section("tl_nominate", `<div class="acl-form">${this.select("tlSP", "sp", "wf_f_position", this.positions())}${this.select("tlSN", "sn", "wf_f_name", this.people())}${this.select("tlSR", "sr", "tl_f_ready", TL_READY.map((r) => [r, this.t(`tl_ready_${r}`)] as [string, string]))}</div><div class="acl-acts">${this.btn("nominate", "acl_save", "primary")}</div>`)}`;
  }

  // ---- workforce plans ---------------------------------------------------------------------------------------------------------
  private planPage(): string {
    const month = this.f["pm"] || this.c.today.slice(0, 7), fte = (n: number): string => `<span dir="ltr">${tlEsc((n / 10000).toFixed(2))}</span>`;
    const rows = (this.L.planGaps(month, this.who) ?? []).map((g) => [tlEsc(this.c.wf.E.unit(g.unit)?.name ?? g.unit), fte(g.planned), fte(g.actual), g.gap > 0 ? `<strong>${fte(g.gap)}</strong>` : fte(g.gap), fte(g.open)]);
    const units = this.c.wf.E.units.map((u) => [u.id, u.name] as [string, string]);
    return `${this.top("hr_plan", "tl_rule_hr_plan")}${this.section("tl_plan_for", `<div class="acl-form">${this.field("tlPM", "pm", "py_f_period", "py_hint_period")}</div>${rows.length ? this.table(["wf_f_unit", "wk_col_planned", "of_col_actual", "tl_col_gap", "tl_col_open"], rows, [1, 2, 3, 4]) : this.none()}`, "tl_plan_rule")}
      ${this.section("tl_plan_add", `<div class="acl-form">${this.select("tlPU", "pu", "wf_f_unit", units)}${this.field("tlPF", "pf", "wk_col_planned", "tl_hint_fte", "decimal")}</div><div class="acl-acts">${this.btn("plan", "acl_save", "primary")}</div>`)}`;
  }

  // ---- pay equity ----------------------------------------------------------------------------------------------------------------
  private equityPage(): string {
    const rows = (this.L.equity(this.who) ?? []).flatMap((r) => [...r.groups.map((g) => [tlEsc(r.job), tlEsc(g.group), tlEsc(String(g.people)), g.median === null ? "—" : tlEsc(moneyIn(this.c.money, g.median, r.currency, this.c.wf.currency())), g.gapBp === null ? "—" : `<span dir="ltr">${tlEsc((g.gapBp / 100).toFixed(2))}%</span>`]),
      ...(r.hidden ? [[tlEsc(r.job), tlEsc(this.t("tl_hidden_groups")), tlEsc(String(r.hidden)), "—", "—"]] : [])]);
    return `${this.top("hr_equity", "tl_rule_hr_equity")}${this.section("tl_equity", rows.length ? this.table(["tl_col_job", "of_group", "of_people", "tl_col_median", "tl_col_gap_pay"], rows, [2, 3, 4]) : this.none(), "tl_equity_rule")}
      ${this.section("tl_set_group", `<div class="acl-form">${this.select("tlEG", "eg", "wf_f_name", this.people())}${this.field("tlEN", "en", "of_group", "tl_hint_group")}</div><div class="acl-acts">${this.btn("group", "acl_save", "primary")}</div>`, "tl_group_rule")}`;
  }

  // ---- handbook and ID cards ---------------------------------------------------------------------------------------------------
  private handbookPage(): string {
    const L = this.L, me = this.who, h = L.handbookOn(), E = this.c.wf.E;
    const ack = h ? (h.acks[me] ? `<p>${tlEsc(this.t("tl_acked", { day: h.acks[me]! }))}</p>` : E.placed(me) ? `<div class="acl-acts">${this.btn(`ack:${h.id}`, "tl_ack", "primary")}</div>` : "") : "";
    const versions = L.handbooks.slice().reverse().map((x) => [tlEsc(String(x.version)), tlEsc(x.title), tlEsc(x.from), tlEsc(String(Object.keys(x.acks).length))]);
    const missing = this.boss() ? L.notAcknowledged(me) : [];
    const cards = L.cards.filter((c) => this.boss() || c.person === me).slice().reverse().map((c) => [tlEsc(this.name(c.person)), tlEsc(c.until), tlEsc(this.t(c.revoked ? "tl_card_revoked" : "tl_card_active")),
      this.acts(c.revoked || !this.boss() ? [] : [this.btn(`revoke:${c.id}`, "tl_revoke", "link")])]);
    const mine = L.cards.find((c) => c.person === me && !c.revoked);
    const pos = E.placed(me) ? this.posTitle(E.placed(me)!.position) : "";
    const card = mine ? `<div class="tl-card" role="group" aria-label="${tlEsc(this.t("tl_my_card"))}"><span class="tl-card-pic" aria-hidden="true">${this.c.icon("ui-person")}</span><p class="tl-card-name">${tlEsc(this.name(me))}</p><p>${tlEsc(pos)}</p><p class="tl-card-id" dir="ltr">${tlEsc(me)}</p><p class="note">${tlEsc(this.t("tl_valid_until", { day: mine.until }))}</p></div>` : "";
    const code = this.shownCode ? noticeHtml(this.t, { level: "success", text: this.t("tl_card_code_once", { code: this.shownCode.code }) }) : "";
    return `${this.top("hr_handbook", "tl_rule_hr_handbook")}${h ? `<h2>${tlEsc(h.title)}</h2><p class="note">${tlEsc(this.t("tl_version", { n: h.version, day: h.from }))}</p>` : ""}${ack}
      ${this.boss() ? this.section("tl_versions", `${versions.length ? this.table(["tl_col_version", "tl_f_title", "wf_f_day", "tl_col_acked"], versions, [0, 3]) : this.none()}${missing.length ? `<p class="note">${tlEsc(this.t("tl_not_acked", { n: missing.length }))}</p>` : ""}
        <div class="acl-form">${this.field("tlHT", "ht", "tl_f_title", "tl_hint_handbook")}${this.field("tlHF", "hf", "wf_f_day", "of_hint_date")}</div><div class="acl-acts">${this.btn("publish", "tl_publish", "primary")}</div>`, "tl_handbook_rule") : ""}
      ${this.section("tl_cards", `${card}${code}${cards.length ? this.table(["wf_f_name", "wf_col_valid_until", "wf_col_state", "of_col_action"], cards) : this.none()}${this.boss() ? `<div class="acl-form">${this.select("tlCP", "cp", "wf_f_name", this.people())}</div><div class="acl-acts">${this.btn("card", "tl_issue_card", "primary")}</div>` : ""}`, "tl_cards_rule")}`;
  }

  // ---- sample ----------------------------------------------------------------------------------------------------------------
  private loadSample(): void {
    const wf = this.c.wf, E = wf.E, L = this.L;
    if (!E.units.length) wf.act("wk:wf:sample");
    if (L.handbooks.length) return;
    const ids = E.staff.map((s) => s.id), pos = E.positions[0]?.id ?? "";
    if (!E.skills.length) { E.addSkill("SK-SQL", this.t("tl_sample_skill_1"), "owner"); E.addSkill("SK-LEAD", this.t("tl_sample_skill_2"), "owner"); }
    const [a, b] = E.skills; if (a && b && pos) L.setNeeds(pos, [{ skill: a.id, level: 3 }, { skill: b.id, level: 2 }], "owner");
    L.publishHandbook(this.t("tl_sample_handbook"), this.c.today, "owner");
    if (ids[0] && pos) { L.markKey(pos, true, "owner"); if (ids[1]) L.nominate(pos, ids[1], "one_year", "owner"); }
    const unit = E.units[0]?.id; if (unit) L.planFte(unit, this.c.today.slice(0, 7), 120_000, "owner");
    if (a) L.postGig({ title: this.t("tl_sample_gig"), skill: a.id, level: 2, hours: 16 }, "owner");
    wf.sampleOn = true;
  }

  // ---- buttons and typing -----------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("wk:tl:")) return false;
    const [, , k = "", v = "", x = ""] = a.split(":"), who = this.who, L = this.L, f = this.f;
    this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "need") { const pos = f["np"] ?? this.positions()[0]?.[0] ?? "", have = L.needs[pos] ?? []; const sk = f["ns"] ?? this.skills()[0]?.[0] ?? ""; this.said(L.setNeeds(pos, [...have.filter((n) => n.skill !== sk), { skill: sk, level: Number(f["nl"] ?? "1") }], who)); }
    else if (k === "jobpost") { const lines = L.draftJobPost(v); this.draft = lines ? { what: "tl_draft_job", lines } : null; }
    else if (k === "dev") { const lines = L.draftDevelopment(v, x); this.draft = lines ? { what: "tl_draft_plan", lines } : null; }
    else if (k === "dropdraft") this.draft = null;
    else if (k === "suggestme") this.said(L.setSuggestMe(who, v === "yes", who));
    else if (k === "mentor") this.said(L.setMentor(who, v === "yes", who));
    else if (k === "gig") { const h = /^\d{1,4}$/.test((f["gh"] ?? "").trim()) ? Number(f["gh"]) : -1; if (this.said(L.postGig({ title: f["gt"] ?? "", skill: f["gs"] ?? this.skills()[0]?.[0] ?? "", level: Number(f["gl"] ?? "1"), hours: h }, who))) { f["gt"] = ""; f["gh"] = ""; } }
    else if (k === "interest") this.said(L.interest(v, who));
    else if (k === "pick") this.said(L.pickGig(v, x, who));
    else if (k === "key") this.said(L.markKey(f["kp"] ?? this.positions()[0]?.[0] ?? "", true, who));
    else if (k === "nominate") this.said(L.nominate(f["sp"] ?? this.positions()[0]?.[0] ?? "", f["sn"] ?? this.people()[0]?.[0] ?? "", (f["sr"] ?? "now") as Readiness, who));
    else if (k === "plan") { const m = /^(\d{1,4})(?:\.(\d{1,2}))?$/.exec((f["pf"] ?? "").trim()); const fte = m ? Number(m[1]) * 10000 + Number((m[2] ?? "").padEnd(2, "0")) * 100 : -1; this.said(L.planFte(f["pu"] ?? this.c.wf.E.units[0]?.id ?? "", f["pm"] || this.c.today.slice(0, 7), fte, who)); }
    else if (k === "group") { if (this.said(L.setGroup(f["eg"] ?? this.people()[0]?.[0] ?? "", f["en"] ?? "", who))) f["en"] = ""; }
    else if (k === "ack") this.said(L.acknowledge(v, who));
    else if (k === "publish") { if (this.said(L.publishHandbook(f["ht"] ?? "", (f["hf"] ?? "").trim() || this.c.today, who))) { f["ht"] = ""; f["hf"] = ""; } }
    else if (k === "card") { const code = Array.from({ length: 6 }, () => TL_ALPHA[randomBelow(TL_ALPHA.length)]!).join(""); const r = L.issueCard(f["cp"] ?? this.people()[0]?.[0] ?? "", who, code); this.shownCode = r.ok ? { card: r.id!, code } : null; this.said(r); }
    else if (k === "revoke") this.said(L.revokeCard(v, who));
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("wk:tl:f:")) return false;
    this.f[key.slice(8)] = value; return true;
  }
}
