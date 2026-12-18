/** LynkSurvey's global feedback programme on screen (enterprise step 7; catalog/feedback.v1.json; Johnny's SRV-01): the programme
 *  overview (the result of the viewer's part, its parts with anything below 5 answers hidden, and the loop), the surveys with
 *  their languages still to write, approval by someone other than the builder and sending within the contact rules, the results
 *  by place and language with the margin and the change against the 30 days before, and the follow-ups that close the loop. The
 *  same follow-ups show in LynkCRM (crm_feedback) when they became cases there. Pages are drawn only here, from LynkSurvey's
 *  engine (ts/src/feedlive.ts), which works on its own. Words live in web/office (prefix fb_). The host binds data-act (of:fb:...)
 *  and data-in (of:fb:...). */
import { FEEDBACK } from "./feedback.generated.js";
import { LiveFeedback } from "./feedlive.js";
import type { FbFigure, FbFollow, FbKey, FbMetric, FbOutcome, FbReason, FbRole } from "./feedlive.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface FbCtx { t: Tf; icon: (id: string) => string; today: string }
export const FB_PAGES = ["fb_programme", "fb_surveys", "fb_results", "fb_loop", "crm_feedback"] as const;
const FDV = FEEDBACK;
const fbEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The sample's people: id, role, place and name (sample names, never translated). */
const FB_SEATS: readonly { id: string; role: FbRole; unit: string; name: string }[] = [
  { id: "amara", role: "cx_lead", unit: "g", name: "Amara" }, { id: "ben", role: "cx_lead", unit: "g", name: "Ben" }, { id: "owner", role: "owner", unit: "g", name: "Grace" },
  { id: "elena", role: "unit_lead", unit: "r1", name: "Elena" }, { id: "kenji", role: "unit_lead", unit: "r2", name: "Kenji" }, { id: "ana", role: "analyst", unit: "c1", name: "Ana" },
  { id: "paul", role: "follow_up", unit: "b1", name: "Paul" },
];
/** The sample's tree: each place is shown as its kind and number, in the reader's language. */
const FB_TREE: [string, string | null, "global" | "region" | "country" | "branch", number][] = [
  ["g", null, "global", 1], ["r1", "g", "region", 1], ["r2", "g", "region", 2], ["c1", "r1", "country", 1], ["c2", "r1", "country", 2], ["c3", "r2", "country", 3],
  ["b1", "c1", "branch", 1], ["b2", "c1", "branch", 2], ["b3", "c2", "branch", 3], ["b4", "c3", "branch", 4],
];
const FB_LANGS = ["en", "fr", "es", "pt", "de", "ar", "zh-Hans", "ja", "sw", "hi"];
/** The current wave's answers: branch, score, reason, the customer's language, whether they may be contacted. */
const FB_NOW: [string, number, FbReason | null, string, boolean][] = [
  ["b1", 10, null, "fr", false], ["b1", 10, null, "fr", false], ["b1", 9, null, "fr", false], ["b1", 9, null, "fr", false], ["b1", 8, null, "fr", false], ["b1", 7, null, "fr", false], ["b1", 6, "service", "fr", true], ["b1", 3, "price", "fr", false],
  ["b2", 10, null, "fr", false], ["b2", 9, null, "fr", false], ["b2", 5, "delivery", "fr", true],
  ["b3", 10, null, "sw", false], ["b3", 9, null, "sw", false], ["b3", 9, null, "sw", false], ["b3", 8, null, "sw", false], ["b3", 2, "quality", "en", true], ["b3", 0, "quality", "en", true],
  ["b4", 9, null, "ja", false], ["b4", 8, null, "ja", false], ["b4", 7, null, "ja", false], ["b4", 6, "delivery", "ja", false], ["b4", 6, "service", "ja", true],
];
/** The wave before, at the first branch only. */
const FB_BEFORE = [8, 9, 6, 10, 5, 7, 9, 4];
const FB_WHY = new Set(["translations", "own", "role", "attempts", "told", "case_open", "note", "anonymous", "name", "languages", "text", "state"]);

export class FbView {
  who = "amara"; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  f: Record<string, string> = {};
  day: string;
  private E: LiveFeedback | null = null;
  constructor(private c: FbCtx) { this.day = c.today; }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  get X(): LiveFeedback {
    if (!this.E) {
      this.E = new LiveFeedback();
      for (const [id, parent, kind] of FB_TREE) this.E.addUnit({ id, name: id, parent, kind });
      for (const s of FB_SEATS) this.E.addPerson({ id: s.id, name: s.name, role: s.role, unit: s.unit });
    }
    return this.E;
  }
  title(page: string): string { return this.t(`of_page_${page}`); }
  reset(): void { this.note = null; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private name(id: string | null): string { return FB_SEATS.find((s) => s.id === id)?.name ?? ""; }
  private place(id: string): string { const u = FB_TREE.find((x) => x[0] === id); return u ? (u[2] === "global" ? this.t("fb_kind_global") : this.t("fb_unit_name", { kind: this.t(`fb_kind_${u[2]}`), n: u[3] })) : id; }
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = `<label class="of-field acl-who" for="fbWho"><span>${fbEsc(this.t("acl_working_as"))}</span><select id="fbWho" data-in="of:fb:who">${FB_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${fbEsc(`${p.name} · ${this.t(`fb_role_${p.role}`)} · ${this.place(p.unit)}`)}</option>`).join("")}</select></label>`;
    return `<h1>${fbEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${fbEsc(this.t("fb_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div><p class="note">${fbEsc(this.t("fb_today", { day: this.day }))}</p>${n}<p class="note">${fbEsc(this.t(`fb_rule_${page}`))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:fb:${fbEsc(act)}">${fbEsc(this.t(word, vars))}</button>`; }
  /** A typing field; a hint in quotes ("…") is a code example shown as it is (language codes are never translated). */
  private field(id: string, key: string, label: string, hint: string): string {
    const x = hint.startsWith('"') ? hint.slice(1, -1) : this.t(hint);
    return `<label class="of-field" for="${id}"><span>${fbEsc(this.t(label))}</span><input id="${id}" data-in="of:fb:f:${key}" autocomplete="off" value="${fbEsc(this.f[key] ?? "")}" placeholder="${fbEsc(this.t("of_grid_eg", { x }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${fbEsc(this.t(label))}</span><select id="${id}" data-in="of:fb:f:${key}">${opts.map(([a, b]) => `<option value="${fbEsc(a)}"${a === v ? " selected" : ""}>${fbEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${fbEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${fbEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${fbEsc(this.t(title))}</h2>${rule ? `<p class="note">${fbEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${fbEsc(this.t("sd_none"))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean {
    const why = r.why ?? "";
    this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(this.whyWord(why)) }; return r.ok;
  }
  private whyWord(why: string): string { return FB_WHY.has(why) ? `fb_why_${why}` : "sd_why_state"; }
  /** A survey's wording is written several rows at once (language, part, words) in the shared editable table, typed or pasted from
   *  a spreadsheet of translations; each row is checked by the programme's own rules and a row with a problem stays with its reason. */
  private wr = new DataGrid("wr", [], 0); wrWhy: (string | null)[] = [];
  private wrGrid(s: { languages: readonly string[] } & Parameters<LiveFeedback["keysOf"]>[0]): DataGrid {
    const cols: GridCol[] = [{ key: "lang", label: "fb_f_lang", kind: "choice", options: s.languages.map((l) => [l, l] as [string, string]) },
      { key: "key", label: "fb_f_key", kind: "choice", options: this.X.keysOf(s).map((k) => [k, this.t(`fb_key_${k}`)] as [string, string]) },
      { key: "text", label: "fb_f_text", kind: "text", hint: "fb_hint_text" }];
    const g = new DataGrid("wr", cols, 0);
    g.rows = this.wr.rows.length ? this.wr.rows : [{ lang: "", key: "", text: "" }, { lang: "", key: "", text: "" }];
    (g as unknown as { pasted: string }).pasted = (this.wr as unknown as { pasted: string }).pasted ?? "";
    this.wr = g; return g;
  }
  private writeRows(): void {
    const X = this.X, s = X.survey(this.f["wsurvey"] ?? "") ?? X.surveys.find((x) => x.state === "draft");
    if (!s) { this.said({ ok: false, why: "state" }, ""); return; }
    const g = this.wrGrid(s), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = [];
    if (!rows.length) { this.said({ ok: false, why: "empty" }, ""); return; }
    let good = 0;
    for (const r of rows) {
      const res = X.write(this.who, s.id, r["lang"] || s.languages[0]!, (r["key"] || X.keysOf(s)[0]) as FbKey, r["text"] ?? "");
      if (res.ok) good++; else { keep.push(r); why.push(this.whyWord(res.why ?? "")); }
    }
    g.rows = keep; if (!keep.length) g.reset(2); this.wrWhy = why;
    this.note = why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${fbEsc(this.t("fb_empty"))}</p><p class="note">${fbEsc(this.t("fb_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
  }
  /** A result in tenths: NPS signed in points, a share in percent; always with its margin and how many answers. */
  private num(metric: FbMetric, v: number): string { const s = (Math.abs(v) / 10).toFixed(1); return FDV.metrics[metric].result === "net" ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${s}` : `${s}%`; }
  private fig(metric: FbMetric, f: FbFigure): string {
    if (f.hidden) return `<strong>${fbEsc(this.t(`fb_hidden_${f.why}`))}</strong>`;
    if (!f.n) return `<span class="note">${fbEsc(this.t("fb_no_answers"))}</span>`;
    return `<strong>${fbEsc(this.num(metric, f.value!))}</strong> <span class="note">${fbEsc(this.t("fb_margin", { m: (f.margin! / 10).toFixed(1), n: f.n }))}</span>`;
  }
  private surveyOpts(): [string, string][] { return this.X.surveys.map((s) => [s.id, s.name] as [string, string]); }
  private scope(): string | null { return this.X.scopeOf(this.who); }
  private unitOpts(): [string, string][] { const s = this.scope(); return s ? FB_TREE.filter(([id]) => this.X.below(s).has(id)).map(([id]) => [id, this.place(id)] as [string, string]) : []; }

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    if (!this.X.surveys.length && page !== "fb_surveys") return this.empty(page);
    switch (page) {
      case "fb_programme": return this.programmePage();
      case "fb_surveys": return this.surveysPage();
      case "fb_results": return this.resultsPage();
      case "fb_loop": case "crm_feedback": return this.loopPage(page);
      default: return "";
    }
  }
  private programmePage(): string {
    const X = this.X, s = X.surveys.find((x) => x.state === "live"), unit = this.scope();
    if (!s || !unit) return `${this.top("fb_programme")}<p class="note">${fbEsc(this.t("fb_no_part"))}</p>`;
    const r = X.results(this.who, { surveys: [s.id], unit }, this.day)!;
    const parts = r.children.map((c) => [fbEsc(this.place(c.unit)), this.fig(r.metric, c)]);
    const l = X.loop(this.who, unit, this.day)!;
    return `${this.top("fb_programme")}<section class="of-form"><h2>${fbEsc(`${s.name} · ${this.place(unit)}`)}</h2><p>${this.fig(r.metric, r)}</p><p class="note">${fbEsc(this.t(`fb_metric_${r.metric}`))}</p></section>
      ${parts.length ? this.section("fb_parts", this.table(["fb_col_place", "fb_col_result"], parts)) : ""}${this.section("of_page_fb_loop", `<p>${fbEsc(this.t("fb_loop_summary", { open: l.open, in_case: l.inCase, overdue: l.overdue, closed: l.closed, on_time: l.onTime }))}</p>`)}`;
  }
  private surveysPage(): string {
    const X = this.X;
    const rows = X.surveys.map((s) => {
      const m = X.missing(s.id);
      const acts = s.state === "draft" ? this.btn(`submit:${s.id}`, "fb_submit", "link") : s.state === "waiting" ? `${this.btn(`approve:${s.id}`, "fb_approve", "link")}${this.btn(`back:${s.id}`, "fb_send_back", "link")}` : s.state === "live" ? `${this.btn(`invite:${s.id}`, "fb_invite_all", "link")}${this.btn(`close:${s.id}`, "fb_close", "link")}` : "";
      return [`<strong>${fbEsc(s.name)}</strong><br><span class="note">${fbEsc(this.t(`fb_kindsv_${s.kind}`))}${s.anonymous ? ` · ${fbEsc(this.t("fb_anonymous"))}` : ""}</span>`, fbEsc(this.t(`fb_metric_${s.metric}`)),
        fbEsc(s.languages.join(", ")), fbEsc(String(m.length)), fbEsc(this.t(`fb_state_${s.state}`)), `<span class="acl-acts">${acts}</span>`];
    });
    const draft = X.surveys.filter((s) => s.state === "draft");
    const todo = draft.flatMap((s) => X.missing(s.id).map((m) => [fbEsc(s.name), fbEsc(m.lang), fbEsc(this.t(`fb_key_${m.key}`)), fbEsc(this.t(`fb_todo_${m.why}`))]));
    const metricOpts = (["nps", "csat", "ces"] as FbMetric[]).map((m) => [m, this.t(`fb_metric_${m}`)] as [string, string]);
    const build = `<div class="acl-form">${this.field("fbName", "name", "fb_f_name", "fb_hint_name")}${this.select("fbKind", "kind", "fb_f_kind", FDV.kinds.map((k) => [k, this.t(`fb_kindsv_${k}`)] as [string, string]))}${this.select("fbMetric", "metric", "fb_f_metric", metricOpts)}${this.field("fbLangs", "langs", "fb_f_languages", '"en, fr, sw"')}${this.select("fbAnon", "anon", "fb_f_anonymous", [["no", this.t("fb_no")], ["yes", this.t("fb_yes")]])}</div><div class="acl-acts">${this.btn("build", "fb_create", "primary")}</div>`;
    const cur = draft.find((s) => s.id === this.f["wsurvey"]) ?? draft[0];
    const write = cur ? `<div class="acl-form">${this.select("fbWs", "wsurvey", "fb_f_survey", draft.map((s) => [s.id, s.name] as [string, string]))}</div>${this.wrGrid(cur).html(this.c.t, fbEsc, "of:fb:grid", this.wrWhy)}<div class="acl-acts">${this.btn("write", "fb_save_text", "primary")}</div>` : "";   // every language's wording at once, typed or pasted
    return `${this.top("fb_surveys")}${rows.length ? this.section("of_page_fb_surveys", this.table(["fb_col_survey", "fb_col_measure", "fb_col_languages", "fb_col_to_write", "of_col_state", "of_col_action"], rows, [3])) : `<div class="of-empty"><p>${fbEsc(this.t("fb_empty"))}</p><p class="note">${fbEsc(this.t("fb_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`}
      ${todo.length ? this.section("fb_to_write", this.table(["fb_col_survey", "fb_col_language", "fb_col_question", "fb_col_why"], todo)) : ""}${cur ? this.section("fb_write", write) : ""}${this.section("fb_build", build)}`;
  }
  private resultsPage(): string {
    const X = this.X, units = this.unitOpts();
    if (!units.length) return `${this.top("fb_results")}<p class="note">${fbEsc(this.t("fb_no_part"))}</p>`;
    const sid = this.f["rsurvey"] && X.survey(this.f["rsurvey"]) ? this.f["rsurvey"] : X.surveys.find((s) => s.state !== "draft")?.id ?? X.surveys[0]!.id;
    const unit = units.some(([u]) => u === this.f["runit"]) ? this.f["runit"]! : units[0]![0];
    const pick = `<div class="acl-form">${this.select("fbRs", "rsurvey", "fb_f_survey", this.surveyOpts())}${this.select("fbRu", "runit", "fb_f_unit", units)}</div>`;
    const r = X.results(this.who, { surveys: [sid], unit }, this.day)!;
    const d = dayNumber(this.day);
    const cmp = X.compare(this.who, { surveys: [sid], unit, a: [fromDayNumber(d - 60), fromDayNumber(d - 31)], b: [fromDayNumber(d - 30), this.day] }, this.day)!;
    const change = cmp.diff === null ? this.t("fb_change_few") : this.t(cmp.real ? "fb_change_real" : "fb_change_chance", { diff: this.num(r.metric, cmp.diff), m: (cmp.margin! / 10).toFixed(1) });
    const split = r.good === null ? "" : `<p class="note">${fbEsc(this.t("fb_split", { good: r.good, mid: r.mid!, bad: r.bad! }))}</p>`;
    const parts = r.children.map((c) => [fbEsc(this.place(c.unit)), this.fig(r.metric, c)]);
    const langs = r.languages.map((l) => [fbEsc(l.lang), this.fig(r.metric, l)]);
    const reasons = r.reasons.map((x) => [fbEsc(this.t(`fb_reason_${x.reason}`)), fbEsc(String(x.n))]);
    return `${this.top("fb_results")}${pick}<section class="of-form"><h2>${fbEsc(this.place(unit))}</h2><p>${this.fig(r.metric, r)}</p>${split}<p class="note">${fbEsc(this.t("fb_change_title"))}: ${fbEsc(change)}</p></section>
      ${parts.length ? this.section("fb_parts", this.table(["fb_col_place", "fb_col_result"], parts)) : ""}${langs.length ? this.section("fb_by_language", this.table(["fb_col_language", "fb_col_result"], langs)) : ""}
      ${this.section("fb_reasons", reasons.length ? this.table(["fb_col_reason", "fb_col_answers"], reasons, [1]) : this.none())}${this.section("fb_comments", r.comments.length ? `<ul class="rows">${r.comments.map((c) => `<li>${fbEsc(c)}</li>`).join("")}</ul>` : this.none())}`;
  }
  private loopPage(page: string): string {
    const X = this.X, list = X.followUpsFor(this.who).filter((f) => page !== "crm_feedback" || f.caseId);
    const state = (f: FbFollow): string => `${fbEsc(this.t(`fb_loop_${f.state}`))}${f.caseRef ? `<br><span class="note">${fbEsc(this.t("fb_case", { ref: f.caseRef }))}</span>` : ""}${f.escalatedTo && f.state !== "closed" ? `<br><span class="note">${fbEsc(this.t("fb_escalated", { name: this.name(f.escalatedTo) }))}</span>` : ""}`;
    const rows = list.map((f) => [fbEsc(this.place(f.unit)), fbEsc(this.t(`fb_prio_${f.priority}`)), fbEsc(f.due), fbEsc(this.name(f.owner)), fbEsc(String(f.attempts.length)), state(f),
      f.state === "closed" ? fbEsc(this.t(`fb_outcome_${f.outcome}`)) : `<span class="acl-acts">${this.btn(`try:${f.id}`, "fb_attempt", "link")}${this.btn(`done:${f.id}`, "fb_close_follow", "link")}</span>`]);
    const scope = this.scope();
    const l = scope ? X.loop(this.who, scope, this.day) : null;
    const summary = l ? `<p>${fbEsc(this.t("fb_loop_summary", { open: l.open, in_case: l.inCase, overdue: l.overdue, closed: l.closed, on_time: l.onTime }))}</p><p class="note">${fbEsc(l.unreachable === null ? this.t("fb_unreachable_hidden") : this.t("fb_unreachable", { n: l.unreachable }))}${l.byReason.length ? ` · ${fbEsc(l.byReason.map((x) => `${this.t(`fb_reason_${x.reason}`)} ${x.n}`).join(", "))}` : ""}</p>` : "";
    const close = `<div class="acl-form">${this.field("fbNote", "note", "fb_f_note", "fb_hint_note")}${this.select("fbOut", "outcome", "fb_f_outcome", FDV.loop.outcomes.map((o) => [o, this.t(`fb_outcome_${o}`)] as [string, string]))}${this.select("fbTold", "told", "fb_f_told", [["yes", this.t("fb_yes")], ["no", this.t("fb_no")]])}</div>`;
    return `${this.top(page)}${summary}${rows.length ? this.table(["fb_col_place", "of_col_priority", "fb_col_due", "fb_col_owner", "fb_col_tries", "of_col_state", "of_col_action"], rows, [4]) : `<p class="note">${fbEsc(this.t("fb_no_follow"))}</p>`}
      ${rows.length ? this.section("fb_close_how", close) : ""}<div class="acl-acts">${this.btn("tick", "fb_day_later")}</div>`;
  }

  // ---- the sample --------------------------------------------------------------------------------------------------------------
  /** The sample: the tree of places, its people, 30 customers, a relationship NPS survey in 10 languages and an anonymous
   *  satisfaction survey, two waves of answers and their follow-ups, two of them closed. */
  loadSample(): void {
    const X = this.X, d = dayNumber(this.day), day = (n: number): string => fromDayNumber(d - n);
    if (X.surveys.length) { this.sampleOn = true; return; }
    const s = X.build("amara", { name: this.t("fb_sample_survey"), kind: "relationship", metric: "nps", languages: FB_LANGS, anonymous: false, day: day(60) }).id!;
    for (const l of FB_LANGS) for (const k of FDV.survey.keys) X.write("amara", s, l, k as FbKey, `${this.t(`fb_key_${k}`)} (${l})`);
    X.submit("amara", s); X.approve("ben", s);
    let n = 0;
    const wave = (rows: [string, number, FbReason | null, string, boolean][], sent: number, answered: number): void => {
      const ids = rows.map(([u, , , lang]) => { n += 1; X.addContact({ id: `k${n}`, unit: u, lang }); return `k${n}`; });
      const inv = X.invite("amara", s, ids, day(sent)).sent;
      rows.forEach(([unit, score, reason, , ok], i) => X.answer({ invite: inv[i]! }, { score, reason, comment: reason === "delivery" && unit === "b2" ? this.t("fb_sample_comment") : "", contactOk: ok }, day(answered)));
    };
    wave(FB_BEFORE.map((x) => ["b1", x, null, "fr", false] as [string, number, FbReason | null, string, boolean]), 55, 52);
    wave(FB_NOW, 23, 20);
    const a = X.build("amara", { name: this.t("fb_sample_visit"), kind: "transaction", metric: "csat", languages: ["fr", "en"], anonymous: true, day: day(30) }).id!;
    for (const l of ["fr", "en"]) for (const k of FDV.survey.anonymous_keys) X.write("amara", a, l, k as FbKey, `${this.t(`fb_key_${k}`)} (${l})`);
    X.submit("amara", a); X.approve("owner", a);
    ([[5, null], [4, null], [4, null], [2, "service"], [1, "service"], [1, "quality"], [3, null]] as [number, FbReason | null][]).forEach(([x, r]) => X.answer({ survey: a, unit: "b1", lang: "fr" }, { score: x, reason: r }, day(19)));
    const fs = X.follows;
    X.attempt("paul", fs[0]!.id, this.t("fb_sample_try1"), day(19)); X.attempt("paul", fs[0]!.id, this.t("fb_sample_try2"), day(18));
    X.closeFollow("paul", fs[0]!.id, { outcome: "could_not_reach", note: this.t("fb_sample_try2"), told: false }, day(18));
    X.closeFollow("elena", fs[1]!.id, { outcome: "fixed", note: this.t("fb_sample_fixed"), told: true }, day(19));
    X.tick(this.day);
    this.sampleOn = true;
  }

  act(a: string): boolean {
    if (!a.startsWith("of:fb:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, f = this.f;
    this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "build") {
      const langs = (f["langs"] ?? "").split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
      const r = X.build(this.who, { name: f["name"] ?? "", kind: (f["kind"] || "relationship") as never, metric: (f["metric"] || "nps") as FbMetric, languages: langs, anonymous: f["anon"] === "yes", day: this.day });
      if (this.said(r, "fb_ok_created")) { f["name"] = ""; f["langs"] = ""; f["wsurvey"] = r.id!; }
    } else if (k === "write") this.writeRows();
    else if (k === "grid") { const s = X.survey(f["wsurvey"] ?? "") ?? X.surveys.find((x) => x.state === "draft"); const added = s ? this.wrGrid(s).act(parts.slice(3).join(":")) : -1; if (added > 0) this.note = { ok: true, text: this.t("of_grid_added", { n: added }) }; }
    else if (k === "submit") this.said(X.submit(this.who, v), "fb_ok_submitted");
    else if (k === "approve") this.said(X.approve(this.who, v), "fb_ok_live");
    else if (k === "back") this.said(X.sendBack(this.who, v), "fb_ok_back");
    else if (k === "close") this.said(X.close(this.who, v), "fb_ok_closed");
    else if (k === "invite") {
      const r = X.invite(this.who, v, X.contacts.map((c) => c.id), this.day);
      this.said(r, "fb_sent", { sent: r.sent.length, skipped: Object.values(r.skipped).reduce((x, y) => x + y, 0) });
    } else if (k === "try") { if (this.said(X.attempt(this.who, v, f["note"] ?? "", this.day), "fb_ok_try")) f["note"] = ""; }
    else if (k === "done") { if (this.said(X.closeFollow(this.who, v, { outcome: (f["outcome"] || FDV.loop.outcomes[0]) as FbOutcome, note: f["note"] ?? "", told: (f["told"] || "yes") === "yes" }, this.day), "fb_ok_followed")) f["note"] = ""; }
    else if (k === "tick") { this.day = fromDayNumber(dayNumber(this.day) + 1); const r = X.tick(this.day); this.note = { ok: true, text: this.t("fb_ok_tick", { n: r.overdue }) }; }
    else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:fb:")) return false;
    const k = key.slice(6);
    if (k === "who") { this.who = value; this.note = null; return true; }
    if (k.startsWith("grid:")) { this.wr.input(k.slice(5), value); return false; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return ["f:kind", "f:metric", "f:anon", "f:wsurvey", "f:wlang", "f:wkey", "f:rsurvey", "f:runit", "f:outcome", "f:told"].includes(k); }
    return false;
  }
}
