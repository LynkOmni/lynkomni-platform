/** Customer service on screen (enterprise step 7a; catalog/service.v1.json; Johnny's CRM-08): the case console with every service
 *  level in words (met, missed, at risk with its due time, paused), routing and its reasons, notes that only the team sees, the
 *  collision guard and saved replies; LynkChat's one inbox across channels; the service settings (calendars, targets, entitlements,
 *  routing); knowledge with review, versions and translations; the customer portal as a customer sees it; quality reviews,
 *  satisfaction (hidden below 5 answers) and root causes; and field visits with their clashes. Pages are drawn only here, from
 *  LynkCRM's service engine (ts/src/servicelive.ts) on LynkChat's inbox (ts/src/inboxlive.ts). Words live in web/office (prefix
 *  sd_). The host binds data-act (of:sd:...) and data-in (of:sd:...). */
import { LiveInbox } from "./inboxlive.js";
import { LiveService, sampleCalendar } from "./servicelive.js";
import type { SvCase, SvCause, SvPriority, SvSeverity, SvTargetState, SvVisit } from "./servicelive.js";
import { SERVICE } from "./service.generated.js";
import { GOLIVE } from "./golive.generated.js";
import { noticeHtml } from "./errorbox.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface SdCtx { t: Tf; icon: (id: string) => string; placeOf?: (name: string) => LocPlace | null; today: string }
/** LynkCRM's service pages and LynkChat's inbox as LynkCRM's door. */
/** The sample's customer organisations: key and name (sample names, never translated). */
const SD_ORGS: [string, string][] = [["contoso", "Contoso"], ["fabrikam", "Fabrikam"]];
/** The word for a kind of case: the desk's own, one an industry pack brought, or a case moved in from an earlier system. */
const sdCatWord = (c: string): string => (c === "billing" || c === "technical" ? `sd_cat_${c}` : c === "moved_in" ? "of_page_ent_movein" : Object.values(GOLIVE.industry).some((p) => (p.cases as readonly string[]).includes(c)) ? `gvc_${c}` : "of_col_case");
import { PlaceBook } from "./placebook.js";
import { PageMap } from "./pagemap.js";
import type { PmShow } from "./pagemap.js";
import { mwTown } from "./mapworld.js";
import { tmPlace } from "./terrmap.js";
import type { LocPlace } from "./location.js";
export const SD_PAGES = ["crm_cases", "crm_inbox", "crm_service", "crm_knowledge", "crm_portal", "crm_quality", "crm_visits"] as const;
const sdEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Who you can work as (the sample is labelled Sample). */
export const SD_SEATS: readonly { id: string; role: string; name: string }[] = [
  { id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "ana", role: "agent", name: "of_sample_staff_1" }, { id: "ben", role: "agent", name: "of_sample_staff_2" },
  { id: "max", role: "lead", name: "wk_sample_staff_3" }, { id: "kim", role: "knowledge_editor", name: "wk_sample_staff_4" }, { id: "lee", role: "qa_reviewer", name: "" },
];
/** Reasons said in their own words; every other refusal says it cannot be done now. */
const SD_WHY = new Set(["role", "reason", "empty", "placeholder", "someone_else", "root_cause", "root_cause_note", "solved", "scores", "rating", "top"]);
const sdMin = (day: string, h: number, m = 0): number => Date.parse(`${day}T00:00:00Z`) / 60_000 + h * 60 + m;
const hhmm = (min: number): string => new Date(min * 60_000).toISOString().slice(0, 16).replace("T", " ");

export class SdView {
  who = "ana"; note: { ok: boolean; text: string } | null = null; sampleOn = false; open = ""; held = false; org = "contoso"; article = ""; visit = "";
  f: Record<string, string> = {};
  now = 0;
  /** Where the customers of the visits are (LynkCRM's own places first come from its customer map), and the map they stand on. */
  book = new PlaceBook((n) => this.c.placeOf?.(n) ?? null, mwTown); private map = new PageMap((k, v) => this.t(k, v), "sdMap", () => this.mapWhat());
  private E: LiveService | null = null;
  private jump: string | null = null;
  constructor(private c: SdCtx) { this.now = sdMin(c.today, 10); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  get X(): LiveService {
    if (!this.E) {
      this.E = new LiveService(new LiveInbox(), { ask: (id) => id });
      for (const s of SD_SEATS) this.E.addAgent({ id: s.id, name: s.id, role: s.role as never, skills: ["billing", "technical"].slice(0, s.id === "ben" ? 2 : 1), langs: ["en"], entitlements: ["standard", "premium"], online: true, calendar: sampleCalendar().id, team: "t1" });
      this.E.addCategory({ id: "billing", skills: ["billing"], rootCause: false }); this.E.addCategory({ id: "technical", skills: ["technical"], rootCause: true });
    }
    return this.E;
  }
  private role(id = this.who): string { return SD_SEATS.find((p) => p.id === id)?.role ?? ""; }
  title(page: string): string { return this.t(`of_page_${page}`); }
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  reset(): void { this.note = null; this.held = false; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = `<label class="of-field acl-who" for="sdWho"><span>${sdEsc(this.t("acl_working_as"))}</span><select id="sdWho" data-in="of:sd:who">${SD_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${sdEsc(p.role === "owner" ? this.t(p.name) : `${this.who2(p.id)} · ${this.t(`sd_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    const clock = `<p class="note">${sdEsc(this.t("sd_now", { time: hhmm(this.now) }))}</p><div class="acl-acts">${this.btn("tick:60", "sd_hour_later")}${this.btn("tick:1440", "sd_day_later")}</div>`;
    return `<h1>${sdEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${sdEsc(this.t("sd_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${clock}${n}<p class="note">${sdEsc(this.t(`sd_rule_${page}`))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:sd:${sdEsc(act)}">${sdEsc(this.t(word, vars))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${sdEsc(this.t(label))}</span><input id="${id}" data-in="of:sd:f:${key}" inputmode="${mode}" autocomplete="off" value="${sdEsc(this.f[key] ?? "")}" placeholder="${sdEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${sdEsc(this.t(label))}</span><select id="${id}" data-in="of:sd:f:${key}">${opts.map(([a, b]) => `<option value="${sdEsc(a)}"${a === v ? " selected" : ""}>${sdEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    // three columns or more turn into cards on a narrow screen: the support levels' words are long in some languages
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${sdEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${sdEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${sdEsc(this.t(title))}</h2>${rule ? `<p class="note">${sdEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${sdEsc(this.t("sd_none"))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: r.why === "own_work" ? this.t("rv_why_own") : this.t(`sd_why_${SD_WHY.has(r.why ?? "") ? r.why : "state"}`) }; return r.ok; }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${sdEsc(this.t("sd_no_cases"))}</p><p class="note">${sdEsc(this.t("sd_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
  }
  /** A service level in words: met, missed, at risk with its due time, running with its due time, or paused; never a colour alone. */
  private level(s: SvTargetState): string {
    const word = this.t(`sd_sla_${s.state}`), used = this.t("sd_used", { used: s.elapsed, target: s.target });
    return `<strong>${sdEsc(word)}</strong><br><span class="note">${sdEsc(used)}${s.due !== null ? ` · ${sdEsc(this.t("sd_due", { time: hhmm(s.due) }))}` : ""}</span>`;
  }
  private who2(id: string | null): string { const s = SD_SEATS.find((p) => p.id === id); return s ? (s.name ? this.t(s.name) : "Lee") : id ?? ""; }   // a person's name is never translated

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    if (!this.X.cases.length && page !== "crm_service") return this.empty(page);
    switch (page) {
      case "crm_cases": return this.casesPage();
      case "crm_inbox": return this.inboxPage();
      case "crm_service": return this.settingsPage();
      case "crm_knowledge": return this.knowledgePage();
      case "crm_portal": return this.portalPage();
      case "crm_quality": return this.qualityPage();
      case "crm_visits": return this.visitsPage();
      default: return "";
    }
  }
  private casesPage(): string {
    const X = this.X;
    const row = (c: SvCase): string[] => [
      `<strong>${sdEsc(c.ref)}</strong><br><span class="note">${sdEsc(this.t(sdCatWord(c.category)))} · ${sdEsc(this.t(`sd_ch_${c.channel}`))}</span>`,
      `${sdEsc(this.t(`sd_prio_${c.priority}`))}<br><span class="note">${sdEsc(this.t(`sd_sev_${c.severity}`))}</span>`,
      this.level(X.sla(c.id, "first", this.now)), this.level(X.sla(c.id, "resolve", this.now)),
      `${sdEsc(this.t(`sd_state_${c.state}`))}<br><span class="note">${c.agent ? sdEsc(this.who2(c.agent)) : sdEsc(this.t(`sd_queue_${c.queueWhy ?? "none"}`))}${c.level ? ` · ${sdEsc(this.t(`sd_level_${SERVICE.escalation.levels[c.level]}`))}` : ""}</span>`,
      `<span class="acl-acts">${this.btn(`open:${c.id}`, "sd_open", "link")}</span>`];
    const head = ["of_col_case", "of_col_priority", "sd_col_first", "sd_col_resolve", "of_col_state", "of_col_action"];
    const open = X.cases.filter((c) => c.state !== "solved" && c.state !== "closed").map(row), solved = X.cases.filter((c) => c.state === "solved").map(row);
    const list = this.section("sd_cases", open.length ? this.table(head, open) : this.none()) + (solved.length ? this.section("sd_state_solved", this.table(head, solved)) : "");
    return `${this.top("crm_cases")}${this.open ? this.console(this.open) : ""}${list}<div class="acl-acts">${this.btn("route", "sd_route_queue")}</div>`;
  }
  private console(id: string): string {
    const X = this.X, c = X.case(id); if (!c) return "";
    X.inbox.look(c.conv, this.who, this.now);
    const msgs = X.inbox.staffView(c.conv).map((m) => `<div class="of-form"><p class="note">${sdEsc(m.fromCustomer ? this.t("sd_from_customer") : this.who2(m.author))} · ${sdEsc(hhmm(m.at))}${m.kind === "note" ? ` · <strong>${sdEsc(this.t("sd_note_only_team"))}</strong>` : ""}</p><p>${sdEsc(m.text)}</p></div>`).join("");
    const others = X.inbox.others(c.conv, this.who, this.now);
    const guard = others.length ? noticeHtml(this.t, { level: "warning", text: this.t("sd_someone_else", { name: others.map((o) => this.who2(o)).join(", ") }), how: this.t("sd_someone_else_how") }) : "";
    const saved = X.inbox.saved.length ? this.select("sdSaved", "saved", "sd_f_saved", [["", this.t("sd_saved_none")], ...X.inbox.saved.map((s) => [s.id, s.title] as [string, string])]) : "";
    const write = `<div class="acl-form">${saved}${this.field("sdText", "text", "sd_f_answer", "sd_hint_answer")}</div><div class="acl-acts">${this.btn("send", "sd_send_answer", "primary")}${this.held ? this.btn("sendany", "sd_send_anyway") : ""}${this.btn("addnote", "sd_add_note")}</div>`;
    const states = `<div class="acl-acts">${(["open", "waiting_on_customer", "waiting_on_third_party"] as const).filter((s) => s !== c.state).map((s) => this.btn(`state:${s}`, `sd_to_${s}`)).join("")}</div>`;
    const solve = `<div class="acl-form">${this.select("sdCause", "cause", "sd_f_cause", [["", this.t("sd_cause_pick")], ...SERVICE.root_cause.causes.map((x) => [x, this.t(`sd_cause_${x}`)] as [string, string])])}${this.field("sdCauseNote", "causenote", "sd_f_cause_note", "sd_hint_cause_note")}</div><div class="acl-acts">${this.btn("solve", "sd_solve", "primary")}</div>`;
    const esc = `<div class="acl-form">${this.field("sdEsc", "escwhy", "sd_f_escalate", "sd_hint_escalate")}</div><div class="acl-acts">${this.btn("escalate", "sd_escalate")}</div>`;
    const hist = c.history.map((h) => `${sdEsc(hhmm(h.at))} · ${sdEsc(this.t(h.what.startsWith("escalated_") ? "sd_h_escalated" : ["open", "waiting_on_customer", "waiting_on_third_party", "solved", "closed"].includes(h.what) ? `sd_state_${h.what}` : `sd_h_${h.what}`))}${h.reason ? ` · ${sdEsc(h.reason === "at_risk" || h.reason === "missed" ? this.t(`sd_sla_${h.reason}`) : h.reason)}` : ""}`).join("<br>");
    return this.section("sd_console", `<p><strong>${sdEsc(c.ref)}</strong> · ${sdEsc(this.t(`sd_state_${c.state}`))}${c.outside ? ` · ${sdEsc(this.t("sd_outside"))}` : ""}${c.linkedTo ? ` · ${sdEsc(this.t("sd_linked", { id: X.refOf(c.linkedTo) }))}` : ""}</p>
      <p><span class="note">${sdEsc(this.t("sd_col_first"))}</span><br>${this.level(X.sla(c.id, "first", this.now))}</p><p><span class="note">${sdEsc(this.t("sd_col_resolve"))}</span><br>${this.level(X.sla(c.id, "resolve", this.now))}</p>${msgs}${guard}${c.state === "solved" || c.state === "closed" ? "" : write + states + solve + esc}<p class="note">${hist}</p><div class="acl-acts">${this.btn("close", "sd_close_console", "link")}</div>`, "sd_console_rule");
  }
  /** A customer organisation by its name, never its key (the sample's two organisations). */
  private orgName(org: string): string { return SD_ORGS.find(([k]) => k === org)?.[1] ?? org; }
  private inboxPage(): string {
    const X = this.X, I = X.inbox;
    const rows = [...I.convs].sort((a, b) => b.last - a.last).map((cv) => {
      const last = I.staffView(cv.id).slice(-1)[0];
      const cs = X.cases.find((c) => c.conv === cv.id);
      return [`<strong>${sdEsc(this.t(`sd_ch_${cv.channel}`))}</strong><br><span class="note">${sdEsc(this.orgName(cv.org))}</span>`, sdEsc(last ? last.text : ""), sdEsc(cv.assignee ? this.who2(cv.assignee) : this.t("sd_unassigned")), sdEsc(hhmm(cv.last)), cs ? `<span class="acl-acts">${this.btn(`open:${cs.id}`, "sd_open", "link")}</span>` : ""];
    });
    const saved = I.saved.map((s) => [sdEsc(s.title), sdEsc(s.text)]);
    const add = `<div class="acl-form">${this.field("sdSrT", "srtitle", "sd_f_saved_title", "sd_hint_saved_title")}${this.field("sdSrX", "srtext", "sd_f_saved_text", "sd_hint_saved_text")}</div><div class="acl-acts">${this.btn("addsaved", "sd_add_saved", "primary")}</div>`;
    return `${this.top("crm_inbox")}${this.section("sd_conversations", rows.length ? this.table(["sd_col_channel", "sd_col_last", "sd_col_assignee", "sd_col_when", "of_col_action"], rows) : this.none())}${this.section("sd_saved", (saved.length ? this.table(["sd_col_title", "sd_col_text"], saved) : this.none()) + add, "sd_saved_rule")}`;
  }
  private settingsPage(): string {
    const X = this.X, cal = X.calendars[0]!;
    const days = cal.days.map((d) => this.t(`wf_day_${["", "mon", "tue", "wed", "thu", "fri", "sat", "sun"][d]}`)).join(", ");
    const hours = `${String(Math.floor(cal.open / 60)).padStart(2, "0")}:${String(cal.open % 60).padStart(2, "0")}–${String(Math.floor(cal.close / 60)).padStart(2, "0")}:${String(cal.close % 60).padStart(2, "0")}`;
    const targets = SERVICE.case.priorities.map((p) => [sdEsc(this.t(`sd_prio_${p}`)), ...Object.keys(SERVICE.entitlements.levels).flatMap((e) => {
      const sc = SERVICE.entitlements.levels[e as keyof typeof SERVICE.entitlements.levels].scale_bp, tg = SERVICE.sla.targets[p];
      return [sdEsc(this.t("sd_minutes", { n: Math.floor((tg.first * sc + 5000) / 10000) })), sdEsc(this.t("sd_minutes", { n: Math.floor((tg.resolve * sc + 5000) / 10000) }))];
    })]);
    const routing = SERVICE.routing.order.map((r, i) => `${i + 1}. ${sdEsc(this.t(`sd_route_${r}`))}`).join("<br>");
    const ents = Object.entries(SERVICE.entitlements.levels).map(([k, v]) => [sdEsc(this.t(`sd_ent_${k}`)), sdEsc(`${v.scale_bp / 100}%`), sdEsc(v.channels.map((ch) => this.t(`sd_ch_${ch}`)).join(", "))]);
    return `${this.top("crm_service")}${this.section("sd_calendar", `<p>${sdEsc(days)} · <span dir="ltr">${sdEsc(hours)}</span> · UTC</p>`, "sd_calendar_rule")}${this.section("sd_targets", this.table(["of_col_priority", "sd_col_std_first", "sd_col_std_resolve", "sd_col_pre_first", "sd_col_pre_resolve"], targets, [1, 2, 3, 4]), "sd_targets_rule")}${this.section("sd_entitlements", this.table(["sd_col_level", "sd_col_scale", "sd_col_channels"], ents))}${this.section("sd_routing", `<p>${routing}</p>`, "sd_routing_rule")}`;
  }
  private knowledgePage(): string {
    const X = this.X;
    const rows = X.articles.map((a) => {
      const p = X.published(a), open = a.versions.find((v) => v.state === "draft" || v.state === "in_review"), late = X.outOfDate(a.id);
      const acts: string[] = [];
      if (open?.state === "draft" && open.by === this.who) acts.push(this.btn(`submit:${a.id}`, "sd_submit"));
      if (open?.state === "in_review") acts.push(this.btn(`approve:${a.id}`, "sd_publish", "primary"));
      return [`<strong>${sdEsc(a.title)}</strong><br><span class="note">${sdEsc(this.t(`sd_aud_${a.audience}`))}</span>`, sdEsc(p ? this.t("gl_version_n", { n: p.n }) : this.t("sd_not_published")), sdEsc(open ? this.t(`sd_kb_${open.state}`) : ""), sdEsc(late.length ? this.t("sd_out_of_date", { langs: late.join(", ") }) : ""), `<span class="acl-acts">${acts.join("")}</span>`];
    });
    const add = `<div class="acl-form">${this.field("sdKbT", "kbtitle", "sd_f_kb_title", "sd_hint_kb_title")}${this.select("sdKbA", "kbaud", "sd_f_audience", SERVICE.knowledge.audiences.map((x) => [x, this.t(`sd_aud_${x}`)] as [string, string]))}${this.field("sdKbX", "kbtext", "sd_f_kb_text", "sd_hint_kb_text")}</div><div class="acl-acts">${this.btn("addkb", "sd_add_article", "primary")}</div>`;
    return `${this.top("crm_knowledge")}${this.section("sd_articles", rows.length ? this.table(["sd_col_title", "sd_col_published", "sd_col_waiting", "sd_col_translations", "of_col_action"], rows) : this.none())}${this.section("sd_add_article", add)}`;
  }
  private portalPage(): string {
    const X = this.X;
    const orgs = SD_ORGS;
    const pick = `<div class="acl-form">${this.select("sdOrg", "org", "sd_f_portal_as", orgs)}</div>`;
    const mine = X.portalCases(this.f["org"] ?? this.org).map(({ case: c, messages }) => this.section("sd_portal_case", `<p><strong>${sdEsc(c.ref)}</strong> · ${sdEsc(this.t(`sd_state_${c.state}`))}</p>${messages.map((m) => `<p><span class="note">${sdEsc(m.fromCustomer ? this.t("sd_you") : this.t("sd_support"))} · ${sdEsc(hhmm(m.at))}</span><br>${sdEsc(m.text)}</p>`).join("")}${c.state === "solved" || c.state === "closed" ? "" : `<div class="acl-acts">${this.btn(`csolve:${c.id}`, "sd_solved_it")}</div>`}`));
    const arts = X.portalArticles(true).map((a) => [sdEsc(a.title), sdEsc(X.published(a)?.text ?? ""), `<span class="acl-acts">${this.btn(`helped:${a.id}`, "sd_helped")}</span>`]);
    return `${this.top("crm_portal")}${pick}${mine.join("") || this.none()}${this.section("sd_help_articles", arts.length ? this.table(["sd_col_title", "sd_col_text", "of_col_action"], arts) : this.none(), "sd_avoided_rule")}<p class="note">${sdEsc(this.t("sd_avoided", { n: X.avoided }))}</p>`;
  }
  private qualityPage(): string {
    const X = this.X, r = X.report(this.now);
    const sat = X.satisfaction("agent").map((g) => [sdEsc(this.who2(g.group)), sdEsc(String(g.count)), g.hidden ? sdEsc(this.t("sd_hidden_below", { n: SERVICE.csat.min_answers })) : sdEsc(this.t("sd_avg", { avg: (g.avg100! / 100).toFixed(2), scale: SERVICE.csat.scale }))]);
    const qa = X.reviews.map((q) => [sdEsc(X.refOf(q.case)), sdEsc(this.who2(q.agent)), sdEsc(this.who2(q.reviewer)), sdEsc(`${q.bp / 100}%`)]);
    const solved = X.cases.filter((c) => (c.state === "solved" || c.state === "closed") && !X.reviews.some((q) => q.case === c.id));
    const form = solved.length ? `<div class="acl-form">${this.select("sdQaCase", "qacase", "sd_f_review_case", solved.map((c) => [c.id, c.ref] as [string, string]))}${Object.keys(SERVICE.qa.criteria).map((k) => this.select(`sdQa${k}`, `qa_${k}`, `sd_qa_${k}`, Array.from({ length: SERVICE.qa.scale + 1 }, (_, i) => [String(i), String(i)] as [string, string]))).join("")}</div><div class="acl-acts">${this.btn("review", "sd_save_review", "primary")}</div>` : "";
    const causes = Object.entries(r.causes).map(([k, n]) => [sdEsc(this.t(`sd_cause_${k}`)), sdEsc(String(n))]);
    const sla = [[sdEsc(this.t("sd_col_first")), sdEsc(String(r.first.met)), sdEsc(String(r.first.missed)), sdEsc(String(r.first.running))], [sdEsc(this.t("sd_col_resolve")), sdEsc(String(r.resolve.met)), sdEsc(String(r.resolve.missed)), sdEsc(String(r.resolve.running))]];
    return `${this.top("crm_quality")}${this.section("sd_sla_report", this.table(["sd_col_target", "sd_sla_met", "sd_sla_missed", "sd_col_running"], sla, [1, 2, 3]))}${this.section("sd_satisfaction", sat.length ? this.table(["sd_col_agent", "sd_col_answers", "sd_col_result"], sat, [1]) : this.none(), "sd_satisfaction_rule")}${this.section("sd_reviews", (qa.length ? this.table(["of_col_case", "sd_col_agent", "sd_col_reviewer", "sd_col_score"], qa, [3]) : this.none()) + form, "sd_reviews_rule")}${this.section("sd_causes", causes.length ? this.table(["sd_col_cause", "sd_col_count"], causes, [1]) : this.none())}`;
  }
  /** Each person's visits in the order they arrive; a visit without a time comes last. */
  private round(): { v: SvVisit; place: string; n: number }[] {
    const hour = (v: SvVisit): string => { const m = /^(\d{1,2}):(\d\d)$/.exec((v.fields["arrival"] ?? "").trim()); return m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : "99"; }, n: Record<string, number> = {};
    return [...this.X.visits].sort((a, b) => (a.agent + hour(a) < b.agent + hour(b) ? -1 : 1)).map((v) => ({ v, place: this.orgName(this.X.case(v.case)?.org ?? ""), n: (n[v.agent] = (n[v.agent] ?? 0) + 1) }));
  }
  private mapWhat(): PmShow {
    const all = this.round().flatMap((x, i) => { const at = this.book.get(x.place)?.at; return at ? [{ ...x, at, i }] : []; }), paths: { pts: LocPlace[]; gap?: boolean }[] = [];
    all.forEach((x, i) => { const y = all[i + 1]; if (y && y.v.agent === x.v.agent) paths.push({ pts: [x.at, y.at], ...(y.v.state === "done" ? {} : { gap: true }) }); });
    return { label: this.t("sdm_title"), act: "of:sd:spot", paths, items: all.map((x) => ({ id: `v${x.i}`, at: x.at, text: String(x.n), name: `${x.place} · ${this.who2(x.v.agent)}`, on: this.visit === x.v.id })) };
  }
  private mapPart(): string {
    const list = this.round(), names = list.map((x) => x.place), missing = this.book.missing(names), placed = names.some((n) => this.book.get(n)), one = list.find((x) => x.v.id === this.visit); if (!list.length) return "";
    const card = one && placed ? `<p aria-live="polite"><strong>${sdEsc(one.place)}</strong> · ${sdEsc(this.who2(one.v.agent))} · ${sdEsc(this.t(`sd_visit_${one.v.state}`))}${one.v.fields["arrival"] ? ` · <bdi>${sdEsc(one.v.fields["arrival"])}</bdi>` : ""}</p>` : "";
    const put = missing.length ? `<h3>${sdEsc(this.t("fcm_places"))}</h3><p class="note">${sdEsc(this.t("fcm_places_rule"))}</p><div class="acl-form">${this.select("sdPn", "pn", "fcm_col_missing", missing.map((n) => [n, n]))}<label class="of-field" for="sdPp"><span>${sdEsc(this.t("fcm_col_place"))}</span><input id="sdPp" data-in="of:sd:f:pp" autocomplete="off" value="${sdEsc(this.f["pp"] ?? "")}" placeholder="${sdEsc(this.t("of_grid_eg", { x: "-1.9441, 30.0619" }))}"></label></div><div class="acl-acts">${this.btn("placed", "acl_save")}</div>` : "";
    return this.section("sdm_title", `${placed ? this.map.html() : ""}${card}${put}`, "sdm_rule");
  }
  private visitsPage(): string {
    const X = this.X;
    const rows = X.visits.map((v) => [sdEsc(X.refOf(v.case)), sdEsc(this.who2(v.agent)), sdEsc(this.t(`sd_visit_${v.state}`)), sdEsc(Object.entries(v.fields).map(([k, x]) => `${this.t(`sd_vf_${k}`)}: ${x}`).join(" · "))]);
    const clashes = X.clashes.filter((c) => !c.settled).map((c) => [sdEsc(this.t(`sd_vf_${c.field}`)), sdEsc(`${c.device} (${this.who2(c.deviceBy)})`), sdEsc(`${c.cloud} (${this.who2(c.cloudBy)})`), `<span class="acl-acts">${this.btn(`settle:${c.id}:device`, "sd_keep_device")}${this.btn(`settle:${c.id}:cloud`, "sd_keep_office")}</span>`]);
    return `${this.top("crm_visits")}${this.section("sd_visits", rows.length ? this.table(["of_col_case", "sd_col_agent", "of_col_state", "sd_col_fields"], rows) : this.none(), "sd_visits_rule")}${this.mapPart()}${this.section("sd_clashes", clashes.length ? this.table(["sd_col_field", "sd_col_device", "sd_col_office", "of_col_action"], clashes) : this.none(), "sd_clashes_rule")}`;
  }

  // ---- the sample: Contoso and Fabrikam with cases on every channel, a field visit with a clash, knowledge and answers -------------
  private loadSample(): void {
    this.E = null; const X = this.X, I = X.inbox, d = this.c.today;
    X.addCustomer({ id: "c-contoso", org: "contoso", entitlement: "standard", calendar: sampleCalendar().id });
    X.addCustomer({ id: "c-fabrikam", org: "fabrikam", entitlement: "premium", calendar: sampleCalendar().id });
    const mk = (cust: string, ch: "chat" | "email" | "portal" | "phone", h: number, cat: string, p: SvPriority, sev: SvSeverity, text: string): string => {
      const at = sdMin(d, h); const cv = I.open(ch, cust, cust.slice(2), "en", "", at).id!; I.fromCustomer(cv, text, at);
      return X.open({ conv: cv, category: cat, priority: p, severity: sev, at }).id!;
    };
    const a = mk("c-contoso", "email", 9, "billing", "normal", "sev3", "Our invoice shows the wrong number of seats (sample).");
    const b = mk("c-fabrikam", "chat", 9, "technical", "high", "sev2", "The export to a spreadsheet stopped working (sample).");
    mk("c-contoso", "portal", 9, "billing", "low", "sev1", "We were charged twice this month (sample).");
    mk("c-contoso", "phone", 9, "technical", "normal", "sev3", "The sync stops every hour (sample).");
    X.answer(a, "ana", "note", "They moved to the new plan last week (sample note).", sdMin(d, 9, 20));
    X.answer(a, "ana", "public", "Thank you. We are checking the seats now (sample).", sdMin(d, 9, 30));
    X.answer(b, "ben", "public", "Turn the export off and on again in Settings (sample).", sdMin(d, 9, 40));
    X.solve(b, "ben", sdMin(d, 9, 50), "how_to");
    I.addSaved("Refund on its way (sample)", "Hello {name}, your refund is on its way (sample).");
    const kb = X.draftArticle("ana", "Change your billing address (sample)", "customers", "Open Billing, then Address, then Save (sample).", sdMin(d, 8)).id!; X.submit(kb, "ana"); X.approve(kb, "kim", sdMin(d, 8, 30));
    X.translate(kb, "fr", "Open Billing, then Address, then Save (sample).", "kim");
    this.book = new PlaceBook((n) => this.c.placeOf?.(n) ?? null, mwTown); this.visit = ""; this.book.set(this.orgName("contoso"), [-1_286_400, 36_817_200], "max"); this.book.set(this.orgName("fabrikam"), [-303_100, 36_080_000], "max");
    X.planVisit(a, "ben", { arrival: "14:30", parts: "none", notes: "" });
    const v = X.planVisit(b, "ben", { arrival: "11:00", parts: "none", notes: "" }).id!;
    X.cloudEdit(v, "max", { parts: "filter" });
    X.sync(v, { device: "ben-phone", seq: 1, by: "ben", base: 0, changes: { parts: "pump", notes: "Pump replaced (sample)." }, state: "done" });
    this.now = sdMin(d, 10); this.sampleOn = true;
  }

  // ---- actions -----------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:sd:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, f = this.f;
    this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "go") this.jump = v;
    else if (k === "spot") { const ids = v.split("+"), x = this.round()[Number(ids[0]!.slice(1))]?.v.id ?? ""; this.map.pressed(ids); this.visit = this.visit === x ? "" : x; }
    else if (k === "placed") { const list = this.book.missing(this.round().map((x) => x.place)), n = list.includes(f["pn"] ?? "") ? f["pn"]! : list[0] ?? "", r = this.book.set(n, tmPlace(f["pp"] ?? ""), this.who); this.note = r.ok ? { ok: true, text: this.t("fcm_ok_places", { n: 1 }) } : { ok: false, text: this.t(r.why!) }; if (r.ok) { f["pn"] = ""; f["pp"] = ""; } }
    else if (k === "tick") { this.now += Number(v); const r = X.tick(this.now); X.routeQueue(this.now); this.note = { ok: true, text: this.t("sd_ok_tick", { up: r.escalated, closed: r.closed }) }; }
    else if (k === "open") { this.open = v; this.held = false; }
    else if (k === "close") this.open = "";
    else if (k === "route") this.note = { ok: true, text: this.t("sd_ok_routed", { n: X.routeQueue(this.now) }) };
    else if (k === "send" || k === "sendany") {
      const sv = f["saved"] ? X.inbox.fill(f["saved"], { name: "Dana" }) : null;
      const text = (f["text"] ?? "").trim() || sv?.text || "";
      const r = X.answer(this.open, this.who, "public", text, this.now, k === "sendany");
      this.held = !!r.held && !r.ok;
      if (this.said(r, "sd_ok_sent")) { f["text"] = ""; f["saved"] = ""; }
    } else if (k === "addnote") { if (this.said(X.answer(this.open, this.who, "note", (f["text"] ?? "").trim(), this.now), "sd_ok_note")) f["text"] = ""; }
    else if (k === "state") this.said(X.setState(this.open, v as never, this.who, this.now), "sd_ok_state");
    else if (k === "solve") this.said(X.solve(this.open, this.who, this.now, (f["cause"] || undefined) as SvCause | undefined, f["causenote"] ?? ""), "sd_ok_solved");
    else if (k === "escalate") { if (this.said(X.escalate(this.open, this.who, (f["escwhy"] ?? "").trim(), this.now), "sd_ok_escalated")) f["escwhy"] = ""; }
    else if (k === "addsaved") { if (this.said(X.inbox.addSaved((f["srtitle"] ?? "").trim(), (f["srtext"] ?? "").trim()), "sd_ok_saved")) { f["srtitle"] = ""; f["srtext"] = ""; } }
    else if (k === "addkb") { if (this.said(X.draftArticle(this.who, (f["kbtitle"] ?? "").trim(), (f["kbaud"] || "public") as never, (f["kbtext"] ?? "").trim(), this.now), "sd_ok_article")) { f["kbtitle"] = ""; f["kbtext"] = ""; } }
    else if (k === "submit") this.said(X.submit(v, this.who), "sd_ok_submitted");
    else if (k === "approve") this.said(X.approve(v, this.who, this.now), "sd_ok_published");
    else if (k === "csolve") this.said(X.customerSolves(v, f["org"] ?? this.org, this.now), "sd_ok_solved");
    else if (k === "helped") this.said(X.avoidedByArticle(v), "sd_ok_helped");
    else if (k === "review") {
      const scores = Object.fromEntries(Object.keys(SERVICE.qa.criteria).map((c) => [c, Number(f[`qa_${c}`] ?? "0")]));
      const solved = X.cases.filter((c) => (c.state === "solved" || c.state === "closed") && !X.reviews.some((q) => q.case === c.id));
      const r = X.review(f["qacase"] || solved[0]?.id || "", this.who, scores, this.now);
      this.said(r, "sd_ok_review", { score: `${(r.value ?? 0) / 100}%` });
    } else if (k === "settle") this.said(X.settle(v, this.who, (parts[4] ?? "device") as "device" | "cloud"), "sd_ok_settled");
    else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:sd:")) return false;
    const k = key.slice(6);
    if (k === "who") { this.who = value; this.note = null; return true; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return k === "f:org" || k === "f:saved" || k === "f:cause"; }
    return false;
  }
  /** for a case's own record (the open case), the case itself */
  openCase(): SvCase | undefined { return this.X.case(this.open); }
}
