/** LynkSurvey's global feedback programme on screen (enterprise step 7; catalog/feedback.v1.json; Johnny's SRV-01): the programme
 *  overview (the result of the viewer's part, its parts with anything below 5 answers hidden, and the loop), the surveys with
 *  their languages still to write, approval by someone other than the builder and sending within the contact rules, the results
 *  by place and language with the margin and the change against the 30 days before, and the follow-ups that close the loop. The
 *  same follow-ups show in LynkCRM (crm_feedback) when they became cases there. Pages are drawn only here, from LynkSurvey's
 *  engine (ts/src/feedlive.ts), which works on its own. Catch-up 4 adds the key drivers (fb_drivers, always a view, never proof),
 *  topics in comments with suggestions (fb_topics), action plans (fb_plans) and customers who may leave on the follow-up page.
 *  Words live in web/office (prefix fb_). The host binds data-act (of:fb:...)
 *  and data-in (of:fb:...). */
import { FEEDBACK } from "./feedback.generated.js";
import { LiveFeedback } from "./feedlive.js";
import type { FbFigure, FbFollow, FbMetric, FbOutcome, FbReason, FbRole, FbSurvey, FbTextKey, FbPlan } from "./feedlive.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { ASK_TAG } from "./asktag.generated.js";
import { fnBeside, type FnRow } from "./feedbench.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
import { PlaceBook } from "./placebook.js";
import { mwTown } from "./mapworld.js";
import { PlaceMap } from "./placemap.js";
import type { PlShow } from "./placemap.js";
export interface FbCtx { places?: PlaceBook; t: Tf; icon: (id: string) => string; today: string }
export const FB_PAGES = ["fb_programme", "fb_surveys", "fb_results", "fb_drivers", "fb_topics", "fb_plans", "fb_loop", "crm_feedback"] as const;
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
/** The sample's places, for the map of results. */
const FB_AT: Record<string, [number, number]> = { r1: [25_000_000, 15_000_000], r2: [36_200_000, 138_250_000], c1: [46_600_000, 2_400_000], c2: [500_000, 37_900_000], c3: [36_200_000, 138_250_000], b1: [48_856_600, 2_352_200], b2: [45_764_000, 4_835_700], b3: [-1_286_400, 36_817_200], b4: [35_676_200, 139_650_300] };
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
const FB_WHY = new Set(["translations", "own", "role", "attempts", "told", "case_open", "note", "anonymous", "name", "languages", "text", "state",
  "attribute", "attributes_limit", "words", "topics_limit", "focus", "target", "owner", "due", "actions", "actions_limit", "actions_open", "reason", "survey"]);
/** The sample's attributes, its visit answers ([score, speed, staff, price, comment key]) and its topics (words for every language). */
const FB_ATTRS = ["speed", "staff", "price"];
const FB_VISIT: [number, number, number, number, string][] = [
  [5, 5, 5, 5, "fb_sc_friendly"], [5, 5, 5, 5, "fb_sc_friendly"], [5, 5, 5, 5, "fb_sc_team"], [5, 5, 5, 5, "fb_sc_price_good"], [5, 5, 5, 5, ""], [5, 5, 5, 5, ""],
  [2, 5, 5, 5, "fb_sc_wait"], [4, 1, 5, 5, "fb_sc_slow"], [2, 1, 5, 5, "fb_sc_wait"], [2, 1, 1, 5, "fb_sc_queue_rude"], [1, 1, 1, 1, "fb_sc_wait_dear"], [3, 1, 0, 1, "fb_sc_slow"],
  [5, 3, 5, 1, "fb_sc_price_fair"], [4, 3, 5, 1, "fb_sc_price_fair"], [3, 3, 0, 0, "fb_sc_dear"],
];
/** The sample's topics: each lists the sample comments that belong to it as phrases, so they match in every language. */
const FB_TOPIC_WORDS: [string, string[]][] = [["fb_topic_waiting", ["fb_sc_wait", "fb_sc_slow", "fb_sc_queue_rude", "fb_sc_wait_dear"]], ["fb_topic_staff", ["fb_sc_friendly", "fb_sc_team", "fb_sc_queue_rude"]], ["fb_topic_price", ["fb_sc_price_good", "fb_sc_wait_dear", "fb_sc_price_fair", "fb_sc_dear"]]];

/** The sample's comparison: this business and fourteen others in its field, each with its good, bad and all answers of the last months. */
const FB_FIELDS: Record<string, string> = { agriculture: "gvp_agriculture", construction: "gvp_construction", manufacturing: "gvp_manufacturing", nonprofit: "gvp_nonprofit", retail: "gvp_retail", services: "gvp_services" };
const FB_STANDS = { above: "fb_b_above", among: "fb_b_among", below: "fb_b_below" } as const;
const FB_OTHERS: readonly [number, number, number][] = [[96, 40, 180], [60, 45, 150], [150, 60, 300], [41, 9, 70], [210, 120, 400], [80, 20, 160], [33, 30, 90], [120, 30, 200], [55, 25, 110], [300, 90, 520], [28, 12, 60], [75, 60, 170], [140, 28, 220], [66, 22, 130], [90, 50, 190]];

export class FbView {
  who = "amara"; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  f: Record<string, string> = {};
  day: string;
  private E: LiveFeedback | null = null; private shares = "";   // the field the owner chose, empty when nothing is shared
  /** Results on the map (MAP): made with the page, so looking at the map never counts as another look at the results. */
  private own: PlaceBook | null = null; private get book(): PlaceBook { return this.c.places ?? (this.own ??= new PlaceBook(undefined, mwTown)); }
  private shown: PlShow | null = null; private map = new PlaceMap((k, v) => this.t(k, v), "of:fb", "fbMap", () => this.book, () => this.shown);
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
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${fbEsc(this.t(title))}</h2>${rule ? `<p class="note">${fbEsc(this.t(rule, { n: FDV.website.rest_days.normal }))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${fbEsc(this.t("sd_none"))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean {
    const why = r.why ?? "";
    this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(this.whyWord(why)) }; return r.ok;
  }
  private whyWord(why: string): string { return FB_WHY.has(why) ? `fb_why_${why}` : "sd_why_state"; }
  /** A question's name: a fixed question in the reader's words, an attribute by its own question in the survey's first language. */
  private keyWord(s: FbSurvey | undefined, k: FbTextKey): string { return k.startsWith("attr:") ? this.attrName(s, k.slice(5)) : this.t(`fb_key_${k}`); }
  private attrName(s: FbSurvey | undefined, a: string): string { return (s && s.texts[s.languages[0]!]?.[`attr:${a}`]) || a; }
  /** A survey's wording is written several rows at once (language, part, words) in the shared editable table, typed or pasted from
   *  a spreadsheet of translations; each row is checked by the programme's own rules and a row with a problem stays with its reason. */
  private wr = new DataGrid("wr", [], 0); wrWhy: (string | null)[] = [];
  private wrGrid(s: FbSurvey): DataGrid {
    const cols: GridCol[] = [{ key: "lang", label: "fb_f_lang", kind: "choice", options: s.languages.map((l) => [l, l] as [string, string]) },
      { key: "key", label: "fb_f_key", kind: "choice", options: this.X.textKeys(s).map((k) => [k, this.keyWord(s, k)] as [string, string]) },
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
      const res = X.write(this.who, s.id, r["lang"] || s.languages[0]!, (r["key"] || X.keysOf(s)[0]) as FbTextKey, r["text"] ?? "");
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
      case "fb_drivers": return this.driversPage();
      case "fb_topics": return this.topicsPage();
      case "fb_plans": return this.plansPage();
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
    const todo = draft.flatMap((s) => X.missing(s.id).map((m) => [fbEsc(s.name), fbEsc(m.lang), fbEsc(this.keyWord(s, m.key)), fbEsc(this.t(`fb_todo_${m.why}`))]));
    const metricOpts = (["nps", "csat", "ces"] as FbMetric[]).map((m) => [m, this.t(`fb_metric_${m}`)] as [string, string]);
    const build = `<div class="acl-form">${this.field("fbName", "name", "fb_f_name", "fb_hint_name")}${this.select("fbKind", "kind", "fb_f_kind", FDV.kinds.map((k) => [k, this.t(`fb_kindsv_${k}`)] as [string, string]))}${this.select("fbMetric", "metric", "fb_f_metric", metricOpts)}${this.field("fbLangs", "langs", "fb_f_languages", '"en, fr, sw"')}${this.select("fbAnon", "anon", "fb_f_anonymous", [["no", this.t("fb_no")], ["yes", this.t("fb_yes")]])}${this.field("fbAttrs", "attrs", "fb_f_attrs", '"speed, staff, price"')}</div><p class="note">${fbEsc(this.t("fb_attrs_rule"))}</p><div class="acl-acts">${this.btn("build", "fb_create", "primary")}</div>`;
    const cur = draft.find((s) => s.id === this.f["wsurvey"]) ?? draft[0];
    const write = cur ? `<div class="acl-form">${this.select("fbWs", "wsurvey", "fb_f_survey", draft.map((s) => [s.id, s.name] as [string, string]))}</div>${this.wrGrid(cur).html(this.c.t, fbEsc, "of:fb:grid", this.wrWhy)}<div class="acl-acts">${this.btn("write", "fb_save_text", "primary")}</div>` : "";   // every language's wording at once, typed or pasted
    return `${this.top("fb_surveys")}${rows.length ? this.section("of_page_fb_surveys", this.table(["fb_col_survey", "fb_col_measure", "fb_col_languages", "fb_col_to_write", "of_col_state", "of_col_action"], rows, [3])) : `<div class="of-empty"><p>${fbEsc(this.t("fb_empty"))}</p><p class="note">${fbEsc(this.t("fb_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`}
      ${todo.length ? this.section("fb_to_write", this.table(["fb_col_survey", "fb_col_language", "fb_col_question", "fb_col_why"], todo)) : ""}${cur ? this.section("fb_write", write) : ""}${this.sitePart()}${this.section("fb_build", build)}`;
  }
  /** Beside others in the same field: the cloud works it out once a month (people/benchmarks.py); the sample shows one by the same rule. */
  private besidePart(metric: FbMetric): string {
    const B = FDV.benchmarks, own = this.who === "owner"; if (this.scope() !== "g") return "";
    if (!this.shares) return this.section("fb_b_title", own ? `<div class="acl-form">${this.select("fbField", "field", "fb_b_field", B.fields.map((x) => [x, this.t(FB_FIELDS[x]!)] as [string, string]))}</div><div class="acl-acts">${this.btn("share", "fb_b_join", "primary")}</div>` : `<p class="note">${fbEsc(this.t("fb_b_owner"))}</p>`, "fb_b_rule");
    const rows: FnRow[] = this.sampleOn && this.shares === "retail" ? FB_OTHERS.map(([good, bad, n], i) => ({ id: i ? `o${i}` : "me", field: "retail", country: "", metric, good, bad, n })) : this.sampleOn ? [{ id: "me", field: this.shares, country: "", metric, good: 96, bad: 40, n: 180 }] : [];
    const s = fnBeside(rows, "me", metric, this.shares, "");
    const body = s.state === "waits" ? `<p class="note">${fbEsc(this.t("fb_b_waits", { n: B.answers_min }))}</p>` : s.state === "few" ? `<p class="note">${fbEsc(this.t("fb_b_few", { n: s.needs }))}</p>`
      : `<p><strong>${fbEsc(this.t(FB_STANDS[s.stands]))}</strong></p><p>${fbEsc(this.t("fb_b_line", { a: this.num(metric, s.mine), b: this.num(metric, s.mid), c: this.num(metric, s.low), d: this.num(metric, s.high) }))}</p><p class="note">${fbEsc(this.t(s.where === "country" ? "fb_b_country" : "fb_b_world", { n: s.businesses }))}</p>`;
    return this.section("fb_b_title", `<p class="note">${fbEsc(this.t("fb_b_field"))}: ${fbEsc(this.t(FB_FIELDS[this.shares]!))}</p>${body}${own ? `<div class="acl-acts">${this.btn("unshare", "fb_b_leave")}</div>` : ""}`, "fb_b_rule");
  }
  /** The line a business puts in its own website (sdk/ask): the card's words are in the reader's language and are theirs to change. */
  private sitePart(): string {
    const W = FDV.website, live = this.X.surveys.filter((s) => s.state === "live"); if (!live.length) return "";
    const n = (k: string, r: { normal: number; least: number; most: number }): number => { const x = Number(this.f[k]); return Number.isInteger(x) && x >= r.least && x <= r.most ? x : r.normal; }, id = live.some((s) => s.id === this.f["site"]) ? this.f["site"]! : live[0]!.id;
    const at = `https://shop.lynkomni.com/yourshop/surveys/${id}`, tag = "scr" + "ipt", code = `<${tag} src="${ASK_TAG.src}" integrity="${ASK_TAG.integrity}" crossorigin="anonymous" defer data-survey="${at}" data-ask="${fbEsc(this.t("fb_w_ask"))}" data-yes="${fbEsc(this.t("fb_yes"))}" data-no="${fbEsc(this.t("fb_no"))}" data-share="${n("share", W.share_percent)}" data-after="${n("after", W.after_s)}"></${tag}>`;   // written in two parts: this page is itself inside such a tag
    const num = (id2: string, key: string, word: string, r: { normal: number; least: number; most: number }): string => `<label class="of-field" for="${id2}"><span>${fbEsc(this.t(word))}</span><input id="${id2}" data-in="of:fb:f:${key}" type="number" inputmode="numeric" min="${r.least}" max="${r.most}" value="${n(key, r)}" placeholder="${r.normal}"></label>`;
    return this.section("fb_w_title", `<div class="acl-form">${this.select("fbSite", "site", "fb_f_survey", live.map((s) => [s.id, s.name] as [string, string]))}${num("fbShare", "share", "fb_w_share", W.share_percent)}${num("fbAfter", "after", "fb_w_after", W.after_s)}</div><p class="note">${fbEsc(this.t("fb_w_code"))}</p><p class="xd-code" dir="ltr" data-names="off"><bdi>${fbEsc(code)}</bdi></p>`, "fb_w_rule");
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
    if (this.sampleOn) for (const [id, at] of Object.entries(FB_AT)) if (!this.book.get(this.place(id))) this.book.set(this.place(id), at, this.who);
    this.shown = r.children.length ? { heat: r.children.flatMap((c) => (c.hidden || !c.n ? [] : [{ place: this.place(c.unit), n: c.n }])), title: "fbm_title", rule: "fbm_rule", marks: r.children.map((c) => { const v = c.hidden || !c.n ? "–" : this.num(r.metric, c.value!); return { key: c.unit, place: this.place(c.unit), text: v, name: `${this.place(c.unit)}: ${c.hidden ? this.t(`fb_hidden_${c.why}`) : c.n ? v : this.t("fb_no_answers")}` }; }),
      card: (key) => { const c = r.children.find((x) => x.unit === key)!; return `<p><strong>${fbEsc(this.place(key))}</strong> · ${this.fig(r.metric, c)}</p>`; } } : null;
    return `${this.top("fb_results")}${pick}<section class="of-form"><h2>${fbEsc(this.place(unit))}</h2><p>${this.fig(r.metric, r)}</p>${split}<p class="note">${fbEsc(this.t("fb_change_title"))}: ${fbEsc(change)}</p></section>
      ${this.map.html()}${parts.length ? this.section("fb_parts", this.table(["fb_col_place", "fb_col_result"], parts)) : ""}${langs.length ? this.section("fb_by_language", this.table(["fb_col_language", "fb_col_result"], langs)) : ""}
      ${this.section("fb_reasons", reasons.length ? this.table(["fb_col_reason", "fb_col_answers"], reasons, [1]) : this.none())}${this.section("fb_comments", r.comments.length ? `<ul class="rows">${r.comments.map((c) => `<li>${fbEsc(c)}</li>`).join("")}</ul>` : this.none())}${this.besidePart(r.metric)}`;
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
    const risk = scope ? X.atRisk(this.who, scope, this.day) : null;
    const riskRows = (risk ?? []).map((r, i) => [fbEsc(this.t("fb_customer_n", { n: i + 1 })),   // numbered as listed: the stored reference is never shown
       fbEsc(this.place(r.unit)), fbEsc(r.day), fbEsc(r.previous === null ? String(r.score) : this.t("fb_from_to", { a: r.previous, b: r.score })), fbEsc(this.t(`fb_risk_${r.why}`))]);
    const riskPart = risk && page === "fb_loop" ? this.section("fb_risk", riskRows.length ? this.table(["fb_col_customer", "fb_col_place", "of_col_date", "fb_col_score", "fb_col_why"], riskRows) : this.none(), "fb_risk_rule") : "";
    return `${this.top(page)}${summary}${rows.length ? this.table(["fb_col_place", "of_col_priority", "fb_col_due", "fb_col_owner", "fb_col_tries", "of_col_state", "of_col_action"], rows, [4]) : `<p class="note">${fbEsc(this.t("fb_no_follow"))}</p>`}${riskPart}
      ${rows.length ? this.section("fb_close_how", close) : ""}<div class="acl-acts">${this.btn("tick", "fb_day_later")}</div>`;
  }

  /** The survey and place chosen on the drivers, topics and plans pages (only surveys with answers, only places the viewer sees). */
  private pickSU(sk: string, uk: string, withAttrs = false, comments = false): { s: FbSurvey; unit: string; html: string } | null {
    const X = this.X, units = this.unitOpts(), list = X.surveys.filter((s) => s.state !== "draft" && (!withAttrs || s.attrs.length));
    if (!units.length || !list.length) return null;
    // Until a survey is chosen, the topics page opens on the survey with the most comments, so it opens on something to read.
    const said = (x: FbSurvey): number => X.answers.filter((a) => a.survey === x.id && a.comment).length;
    const first = comments ? list.reduce((m, x) => (said(x) > said(m) ? x : m), list[0]!) : list[0]!;
    const s = list.find((x) => x.id === this.f[sk]) ?? first, unit = units.some(([u]) => u === this.f[uk]) ? this.f[uk]! : units[0]![0];
    this.f[sk] = s.id; this.f[uk] = unit;
    return { s, unit, html: `<div class="acl-form">${this.select(`fbS${sk}`, sk, "fb_f_survey", list.map((x) => [x.id, x.name] as [string, string]))}${this.select(`fbU${uk}`, uk, "fb_f_unit", units)}</div>` };
  }
  /** A difference in the result's tenths: signed points. */
  private pts(v: number): string { return `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v) / 10).toFixed(1)}`; }
  private driversPage(): string {
    const pk = this.pickSU("dsurvey", "dunit", true);
    if (!pk) return `${this.top("fb_drivers")}<p class="note">${fbEsc(this.t("fb_no_attrs"))}</p>`;
    const d = this.X.drivers(this.who, { surveys: [pk.s.id], unit: pk.unit }, this.day);
    if (!d) return `${this.top("fb_drivers")}${pk.html}<p class="note">${fbEsc(this.t("fb_no_part"))}</p>`;
    const rows = d.rows.map((r) => [fbEsc(this.attrName(pk.s, r.attr)), fbEsc(r.impact === null ? this.t("fb_hidden_few") : this.pts(r.impact)), fbEsc(r.performance === null ? this.t("fb_hidden_few") : `${(r.performance / 10).toFixed(1)}%`),
      fbEsc(r.rated === null ? this.t("fb_hidden_few") : String(r.rated)), `<strong>${fbEsc(this.t(r.quadrant ? `fb_q_${r.quadrant}` : "fb_q_none"))}</strong>`]);
    return `${this.top("fb_drivers")}${pk.html}${this.section("fb_drivers_title", `${this.table(["fb_col_attribute", "fb_col_impact", "fb_col_rated_high", "fb_col_rated", "fb_col_where"], rows, [1, 2, 3])}<p class="note">${fbEsc(this.t("fb_view_not_proof"))}</p>`, "fb_drivers_how")}`;
  }
  /** The topics table: several topics at once, each its name and its words (any language, a * for words that start the same). */
  private tg = new DataGrid("tg", [], 0); tgWhy: (string | null)[] = [];
  private topicGrid(): DataGrid {
    const g = new DataGrid("tg", [{ key: "name", label: "fb_f_topic", kind: "text", hint: "fb_hint_topic" }, { key: "words", label: "fb_f_words", kind: "text", hint: "fb_hint_words" }], 0);
    g.rows = this.tg.rows.length ? this.tg.rows : [{ name: "", words: "" }, { name: "", words: "" }];
    (g as unknown as { pasted: string }).pasted = (this.tg as unknown as { pasted: string }).pasted ?? "";
    this.tg = g; return g;
  }
  private saveTopics(): void {
    const g = this.topicGrid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = [];
    if (!rows.length) { this.said({ ok: false, why: "words" }, ""); return; }
    let good = 0;
    for (const r of rows) {
      const res = this.X.addTopic(this.who, { name: r["name"] ?? "", words: { "*": (r["words"] ?? "").split(",").map((w) => w.trim()) } }, this.day);
      if (res.ok) good++; else { keep.push(r); why.push(this.whyWord(res.why ?? "")); }
    }
    g.rows = keep; if (!keep.length) g.reset(2); this.tgWhy = why;
    this.note = why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private topicsPage(): string {
    const pk = this.pickSU("tsurvey", "tunit", false, true);
    if (!pk) return `${this.top("fb_topics")}<p class="note">${fbEsc(this.t("fb_no_part"))}</p>`;
    const X = this.X, r = X.topicResults(this.who, { surveys: [pk.s.id], unit: pk.unit }, this.day);
    if (!r) return `${this.top("fb_topics")}${pk.html}<p class="note">${fbEsc(this.t("fb_no_part"))}</p>`;
    const rows = r.rows.map((x) => [`<strong>${fbEsc(x.name)}</strong>${x.comments.length ? `<details><summary>${fbEsc(this.t("fb_comments_n", { n: x.comments.length }))}</summary><ul class="rows">${x.comments.map((c) => `<li>${fbEsc(c)}</li>`).join("")}</ul></details>` : ""}`,
      fbEsc(x.n === null ? this.t("fb_hidden_few") : String(x.n)), x.value === null ? fbEsc(x.n === 0 ? "—" : this.t("fb_hidden_few")) : `<strong>${fbEsc(this.num(r.metric, x.value))}</strong>`,
      fbEsc(x.sentiment ? this.t("fb_feelings", { p: x.sentiment.positive, m: x.sentiment.neutral, n: x.sentiment.negative }) : "—"), this.btn(`untopic:${x.topic}`, "fb_remove", "link")]);
    const sug = X.suggestTopics(this.who, { surveys: [pk.s.id], unit: pk.unit }, this.day) ?? [];
    const sugHtml = sug.length ? `<ul class="rows">${sug.map((x) => `<li>${fbEsc(this.t("fb_suggest_line", { word: x.word, n: x.n }))} ${this.btn(`addword:${x.word}`, "fb_add_topic", "link")}</li>`).join("")}</ul>` : this.none();
    const counts = `<p class="note">${fbEsc(r.comments === null ? this.t("fb_hidden_few") : this.t("fb_comments_count", { n: r.comments, none: r.none === null ? this.t("fb_hidden_few") : r.none }))}</p>`;
    return `${this.top("fb_topics")}${pk.html}${this.section("fb_topics_title", `${counts}${rows.length ? this.table(["fb_col_topic", "fb_col_mentions", "fb_col_result", "fb_col_feelings", "of_col_action"], rows, [1]) : this.none()}`, "fb_feelings_rule")}
      ${this.section("fb_suggested", sugHtml, "fb_suggested_rule")}${this.section("fb_add_topics", `${this.topicGrid().html(this.c.t, fbEsc, "of:fb:tgrid", this.tgWhy)}<div class="acl-acts">${this.btn("topics", "fb_save_topics", "primary")}</div>`, "fb_topics_rule")}`;
  }
  private focusWord(pl: FbPlan): string {
    const s = this.X.survey(pl.surveys[0]!);
    return pl.focus.kind === "driver" ? this.attrName(s, pl.focus.id) : pl.focus.kind === "topic" ? this.X.topics.find((t) => t.id === pl.focus.id)?.name ?? "—" : this.t(`fb_reason_${pl.focus.id}`);
  }
  /** Actions added several at once to the plan chosen: what, who and by when. */
  private ag = new DataGrid("ag", [], 0); agWhy: (string | null)[] = [];
  private actionGrid(): DataGrid {
    const g = new DataGrid("ag", [{ key: "text", label: "fb_f_action", kind: "text", hint: "fb_hint_action" }, { key: "owner", label: "fb_col_owner", kind: "choice", options: FB_SEATS.map((p) => [p.id, p.name] as [string, string]) }, { key: "due", label: "fb_col_due", kind: "date", format: "when" }], 0);
    g.rows = this.ag.rows.length ? this.ag.rows : [{ text: "", owner: "", due: "" }, { text: "", owner: "", due: "" }];
    (g as unknown as { pasted: string }).pasted = (this.ag as unknown as { pasted: string }).pasted ?? "";
    this.ag = g; return g;
  }
  private saveActions(): void {
    const id = this.f["plan"] ?? "", g = this.actionGrid(), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = [];
    if (!rows.length) { this.said({ ok: false, why: "actions" }, ""); return; }
    let good = 0;
    for (const r of rows) { const res = this.X.addAction(this.who, id, { text: r["text"] ?? "", owner: r["owner"] || FB_SEATS[0]!.id, due: (r["due"] ?? "").trim() }); if (res.ok) good++; else { keep.push(r); why.push(this.whyWord(res.why ?? "")); } }
    g.rows = keep; if (!keep.length) g.reset(2); this.agWhy = why;
    this.note = why.length ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) };
  }
  private plansPage(): string {
    const X = this.X, plans = X.plansFor(this.who), late = new Set(X.lateActions(this.who, this.day).map((x) => x.action));
    const res = (pl: FbPlan): string => {
      const m = X.survey(pl.surveys[0]!)!.metric, b = pl.baseline, a = pl.after;
      const base = b ? (b.value === null ? this.t("fb_hidden_few") : this.num(m, b.value)) : "—";
      const after = a ? (a.diff === null ? this.t("fb_change_few") : this.t(a.real ? "fb_change_real" : "fb_change_chance", { diff: this.pts(a.diff), m: (a.changeMargin! / 10).toFixed(1) })) : "";
      return `${fbEsc(this.t("fb_plan_from_to", { a: base, b: this.num(m, pl.target) }))}${after ? `<br><span class="note">${fbEsc(after)}</span>` : ""}`;
    };
    const acts = (pl: FbPlan): string => {
      const x: string[] = [];
      if (pl.state === "draft") x.push(this.btn(`psubmit:${pl.id}`, "fb_submit", "link"));
      if (pl.state === "waiting") { x.push(this.btn(`papprove:${pl.id}`, "fb_approve", "link")); x.push(this.btn(`pback:${pl.id}`, "fb_send_back", "link")); }
      if (pl.state === "active") x.push(this.btn(`pclose:${pl.id}`, "fb_plan_done", "link"));
      if (["draft", "waiting", "active"].includes(pl.state)) x.push(this.btn(`pdrop:${pl.id}`, "fb_plan_drop", "link"));
      return `<span class="acl-acts">${x.join("")}</span>`;
    };
    const rows = plans.map((pl) => [`<strong>${fbEsc(pl.title)}</strong><br><span class="note">${fbEsc(this.t(`fb_focus_${pl.focus.kind}`))}: ${fbEsc(this.focusWord(pl))}</span>`, fbEsc(this.place(pl.unit)), res(pl),
      fbEsc(this.t("fb_actions_done", { done: pl.actions.filter((a) => a.state !== "open").length, all: pl.actions.length })), fbEsc(this.t(`fb_pstate_${pl.state}`)), acts(pl)]);
    const cur = plans.find((p) => p.id === this.f["plan"]) ?? plans.find((p) => ["draft", "active"].includes(p.state));
    if (cur) this.f["plan"] = cur.id;
    const actRows = cur ? cur.actions.map((a) => [fbEsc(a.text), fbEsc(this.name(a.owner)), fbEsc(a.due), `${fbEsc(this.t(`fb_astate_${a.state}`))}${late.has(a.id) ? ` · <strong>${fbEsc(this.t("fb_late"))}</strong>` : ""}${a.reason ? `<br><span class="note">${fbEsc(a.reason)}</span>` : ""}`,
      a.state === "open" && cur.state === "active" ? `<span class="acl-acts">${this.btn(`adone:${cur.id}:${a.id}`, "fb_action_done", "link")}${this.btn(`adrop:${cur.id}:${a.id}`, "fb_action_drop", "link")}</span>` : ""]) : [];
    const planPick = plans.length ? `<div class="acl-form">${this.select("fbPlan", "plan", "fb_f_plan", plans.map((p) => [p.id, p.title] as [string, string]))}</div>` : "";
    const actions = cur ? this.section("fb_plan_actions", `${planPick}${actRows.length ? this.table(["fb_f_action", "fb_col_owner", "fb_col_due", "of_col_state", "of_col_action"], actRows) : this.none()}${["draft", "active"].includes(cur.state) ? `${this.actionGrid().html(this.c.t, fbEsc, "of:fb:agrid", this.agWhy)}<div class="acl-acts">${this.btn("actions", "fb_save_actions", "primary")}</div>` : ""}`, "fb_actions_rule") : "";
    const pk = this.pickSU("psurvey", "punit");
    const focus: [string, string][] = pk ? [...pk.s.attrs.map((a) => [`driver:${a}`, `${this.t("fb_focus_driver")}: ${this.attrName(pk.s, a)}`] as [string, string]), ...X.topics.map((t) => [`topic:${t.id}`, `${this.t("fb_focus_topic")}: ${t.name}`] as [string, string]), ...FDV.survey.reasons.map((r) => [`reason:${r}`, `${this.t("fb_focus_reason")}: ${this.t(`fb_reason_${r}`)}`] as [string, string])] : [];
    const make = pk ? `${pk.html}<div class="acl-form">${this.select("fbFocus", "focus", "fb_f_focus", focus)}${this.field("fbPTitle", "ptitle", "fb_f_plan_title", "fb_hint_plan")}${this.field("fbTarget", "target", "fb_f_target", "fb_hint_target")}</div><div class="acl-acts">${this.btn("plan", "fb_make_plan", "primary")}</div>` : "";
    const why = plans.length ? `<div class="acl-form">${this.field("fbPWhy", "note", "fb_f_reason", "fb_hint_drop")}</div>` : "";
    return `${this.top("fb_plans")}${this.section("of_page_fb_plans", rows.length ? this.table(["fb_col_plan", "fb_col_place", "fb_col_result", "fb_col_actions", "of_col_state", "of_col_action"], rows) + why : this.none())}
      ${actions}${make ? this.section("fb_new_plan", make, "fb_plan_rule") : ""}`;
  }

  // ---- the sample --------------------------------------------------------------------------------------------------------------
  /** The sample: the tree of places, its people, 30 customers, a relationship NPS survey in 10 languages and an anonymous
   *  satisfaction survey, two waves of answers and their follow-ups, two of them closed. */
  loadSample(): void {
    const X = this.X, d = dayNumber(this.day), day = (n: number): string => fromDayNumber(d - n);
    if (X.surveys.length) { this.sampleOn = true; return; }
    this.shares = "retail";
    const s = X.build("amara", { name: this.t("fb_sample_survey"), kind: "relationship", metric: "nps", languages: FB_LANGS, anonymous: false, day: day(60) }).id!;
    for (const l of FB_LANGS) for (const k of FDV.survey.keys) X.write("amara", s, l, k as FbTextKey, `${this.t(`fb_key_${k}`)} (${l})`);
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
    for (const at of FB_ATTRS) X.addAttribute("amara", a, at);
    for (const l of ["fr", "en"]) { for (const k of FDV.survey.anonymous_keys) X.write("amara", a, l, k as FbTextKey, `${this.t(`fb_key_${k}`)} (${l})`); for (const at of FB_ATTRS) X.write("amara", a, l, `attr:${at}`, this.t(`fb_attr_${at}`)); }
    X.submit("amara", a); X.approve("owner", a);
    ([[5, null], [4, null], [4, null], [2, "service"], [1, "service"], [1, "quality"], [3, null]] as [number, FbReason | null][]).forEach(([x, r]) => X.answer({ survey: a, unit: "b1", lang: "fr" }, { score: x, reason: r }, day(19)));
    // the visit survey's ratings and comments: speed is the driver to fix first; waiting, staff and price are the topics
    for (const [score, sp, st, pr, c] of FB_VISIT) {
      const ratings: Record<string, number> = {}; if (sp) ratings["speed"] = sp; if (st) ratings["staff"] = st; if (pr) ratings["price"] = pr;
      X.answer({ survey: a, unit: "b1", lang: "fr" }, { score, comment: c ? this.t(c) : "", ratings }, day(12));
    }
    for (const [n, w] of FB_TOPIC_WORDS) X.addTopic("amara", { name: this.t(n), words: { "*": w.map((k) => this.t(k)) } }, day(11));
    const pl = X.makePlan("elena", { unit: "b1", surveys: [a], focus: { kind: "driver", id: "speed" }, title: this.t("fb_sample_plan"), target: 750 }, day(10)).id!;
    X.addAction("elena", pl, { text: this.t("fb_sample_action1"), owner: "ana", due: day(3) });
    X.addAction("elena", pl, { text: this.t("fb_sample_action2"), owner: "elena", due: day(-20) });
    X.submitPlan("elena", pl); X.approvePlan("amara", pl, day(9));
    this.f["plan"] = pl;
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
    if (!["grid", "tgrid", "agrid"].includes(k)) this.note = null;
    const m = this.map.act(a, this.who); if (m) { this.note = m.note; return true; }
    if (k === "sample") this.loadSample();
    else if (k === "share") { if (this.who === "owner") this.shares = f["field"] || FDV.benchmarks.fields[0]!; }
    else if (k === "unshare") { if (this.who === "owner") { this.shares = ""; this.note = { ok: true, text: this.t("fb_b_off") }; } }
    else if (k === "build") {
      const langs = (f["langs"] ?? "").split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
      const r = X.build(this.who, { name: f["name"] ?? "", kind: (f["kind"] || "relationship") as never, metric: (f["metric"] || "nps") as FbMetric, languages: langs, anonymous: f["anon"] === "yes", day: this.day });
      if (r.ok) for (const at of (f["attrs"] ?? "").split(/[\s,]+/).map((x) => x.trim()).filter(Boolean)) { const a2 = X.addAttribute(this.who, r.id!, at); if (!a2.ok) { this.said(a2, ""); f["wsurvey"] = r.id!; return true; } }
      if (this.said(r, "fb_ok_created")) { f["name"] = ""; f["langs"] = ""; f["attrs"] = ""; f["wsurvey"] = r.id!; }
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
    else if (k === "tgrid") { const added = this.topicGrid().act(parts.slice(3).join(":")); if (added > 0) this.note = { ok: true, text: this.t("of_grid_added", { n: added }) }; }
    else if (k === "topics") this.saveTopics();
    else if (k === "untopic") this.said(X.removeTopic(this.who, v), "fb_ok_removed");
    else if (k === "addword") this.said(X.addTopic(this.who, { name: v, words: { "*": [v] } }, this.day), "fb_ok_topic");
    else if (k === "plan") {
      const [kind, id] = (f["focus"] || "").split(":"), pct = (f["target"] ?? "").replace(",", ".").trim();
      const target = /^-?\d+(\.\d)?$/.test(pct) ? Math.round(Number(pct) * 10) : Number.NaN;   // tenths typed with at most one decimal
      const r = X.makePlan(this.who, { unit: f["punit"] ?? "", surveys: [f["psurvey"] ?? ""], focus: { kind: (kind || "reason") as FbPlan["focus"]["kind"], id: id ?? "" }, title: f["ptitle"] ?? "", target }, this.day);
      if (this.said(r, "fb_ok_plan")) { f["plan"] = r.id!; f["ptitle"] = ""; f["target"] = ""; }
    }
    else if (k === "agrid") { const added = this.actionGrid().act(parts.slice(3).join(":")); if (added > 0) this.note = { ok: true, text: this.t("of_grid_added", { n: added }) }; }
    else if (k === "actions") this.saveActions();
    else if (k === "psubmit") this.said(X.submitPlan(this.who, v), "fb_ok_submitted");
    else if (k === "papprove") this.said(X.approvePlan(this.who, v, this.day), "fb_ok_plan_on");
    else if (k === "pback") this.said(X.sendBackPlan(this.who, v), "fb_ok_back");
    else if (k === "pclose") this.said(X.closePlan(this.who, v, this.day), "fb_ok_plan_done");
    else if (k === "pdrop") { if (this.said(X.dropPlan(this.who, v, f["note"] ?? "", this.day), "fb_ok_plan_dropped")) f["note"] = ""; }
    else if (k === "adone") this.said(X.doneAction(this.who, v, parts[4] ?? "", this.day), "fb_ok_action");
    else if (k === "adrop") { if (this.said(X.dropAction(this.who, v, parts[4] ?? "", f["note"] ?? ""), "fb_ok_action")) f["note"] = ""; }
    else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:fb:") || this.map.input(key, value)) return false;
    const k = key.slice(6);
    if (k === "who") { this.who = value; this.note = null; return true; }
    if (k.startsWith("grid:")) { this.wr.input(k.slice(5), value); return false; }
    if (k.startsWith("tgrid:")) { this.tg.input(k.slice(6), value); return false; }
    if (k.startsWith("agrid:")) { this.ag.input(k.slice(6), value); return false; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return ["f:kind", "f:metric", "f:anon", "f:wsurvey", "f:wlang", "f:wkey", "f:rsurvey", "f:runit", "f:outcome", "f:told", "f:dsurvey", "f:dunit", "f:tsurvey", "f:tunit", "f:psurvey", "f:punit", "f:focus", "f:plan"].includes(k); }
    return false;
  }
}
