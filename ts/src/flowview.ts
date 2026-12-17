/** LynkFlow's builder on screen (enterprise step 7; catalog/flows.v1.json; Johnny's FLW-01): the business's own automations with
 *  each version's state and the next step (simulate, send for approval, approve, publish, pause, resume, new version, retire), the
 *  visual builder that draws a version as a chain of step cards (add, move and remove steps on a draft only), runs with every step's
 *  outcome and the clock, dead letters retried or discarded with a reason, and the log. LynkCRM shows the automations that touch its
 *  records (crm_flows). Pages are drawn only here, from LynkFlow's engine (ts/src/flowlive.ts), which works on its own. Words live in
 *  web/office (prefix fw_). The host binds data-act (of:fw:...) and data-in (of:fw:...). */
import { FLOW_BUILDER } from "./flows.generated.js";
import { LiveFlow, fwMemoryDoor } from "./flowlive.js";
import type { FwFlow, FwRole, FwStep, FwStepKind, FwTrigger, FwVersion } from "./flowlive.js";
import { noticeHtml } from "./errorbox.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface FwCtx { t: Tf; icon: (id: string) => string; today: string }
export const FW_PAGES = ["fw_flows", "fw_builder", "fw_runs", "fw_dead", "fw_log", "crm_flows"] as const;
const FWV = FLOW_BUILDER;
const fwEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The sample business's people (sample names, never translated). */
const FW_SEATS: readonly { id: string; role: FwRole; name: string }[] = [
  { id: "grace", role: "owner", name: "Grace" }, { id: "ana", role: "manager", name: "Ana" }, { id: "kofi", role: "accountant", name: "Kofi" }, { id: "johnny", role: "staff", name: "Johnny" },
];
const FW_BUSINESS = "sample";
/** Ready-made starting points for the builder; each becomes the business's own draft. */
const FW_KITS: Record<string, { trigger: FwTrigger; steps: FwStep[] }> = {
  welcome: { trigger: "lead_created", steps: [{ kind: "send_message", template: "welcome" }, { kind: "wait", days: 3 }, { kind: "condition", field: "replied", op: "eq", value: false }, { kind: "send_message", template: "follow_up" }, { kind: "create_task", title: "call" }] },
  reminders: { trigger: "invoice_overdue", steps: [{ kind: "for_each", query: "overdue" }, { kind: "send_message", template: "reminder" }] },
  provision: { trigger: "invoice_overdue", steps: [{ kind: "condition", field: "days_overdue", op: "gte", value: 90 }, { kind: "draft_journal", lines: [["6800", 12_500, 0], ["1105", 0, 12_500]] }] },
};
/** A step added from the palette starts with these settings, then the person changes them. */
const FW_NEW: Record<FwStepKind, FwStep> = {
  condition: { kind: "condition", field: "replied", op: "eq", value: false }, wait: { kind: "wait", days: 1 }, for_each: { kind: "for_each", query: "overdue" },
  send_message: { kind: "send_message", template: "reminder" }, update_field: { kind: "update_field", field: "title", value: "contacted" }, create_task: { kind: "create_task", title: "call" },
  notify_owner: { kind: "notify_owner", text: "note" }, draft_journal: { kind: "draft_journal", lines: [["6800", 10_000, 0], ["1105", 0, 10_000]] },
  draft_bill: { kind: "draft_bill", supplier: "sample", account: "6100", net: 10_000 }, emit_event: { kind: "emit_event", emit: "ping" },
};
const FW_WHY = new Set(["role", "name", "person", "trigger", "steps", "step", "condition", "wait", "for_each", "accounting", "template", "field", "emit", "published", "draft_open", "retired",
  "simulate", "state", "own", "twice", "reason", "rights", "consent", "missing", "retries", "flow", "fan_out"]);

export class FwView {
  who = "ana"; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  f: Record<string, string> = {};
  open = "";
  private E: LiveFlow | null = null;
  private clock = 0;
  private seq = 0;
  constructor(private c: FwCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  get X(): LiveFlow {
    if (!this.E) {
      this.E = new LiveFlow();
      this.E.now = () => this.clock;
      for (const s of FW_SEATS) this.E.addPerson({ id: s.id, name: s.name, role: s.role, business: FW_BUSINESS });
      const records: Record<string, Record<string, unknown>> = { L1: { consent: true, replied: false }, L2: { consent: true, replied: true }, L3: { consent: false, replied: false } };
      const many = Array.from({ length: 120 }, (_, i) => `C${i + 1}`);
      for (const c of many) records[c] = { consent: true };
      this.E.addDoor(fwMemoryDoor(FW_BUSINESS, records, { overdue: ["C1", "C2", "C3"], overdue_many: many }));
    }
    return this.E;
  }
  title(page: string): string { return this.t(`of_page_${page}`); }
  reset(): void { this.note = null; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private name(id: string): string { return FW_SEATS.find((s) => s.id === id)?.name ?? id; }
  private when(min: number): string { const d = Math.floor(min / 1440), m = min % 1440; return this.t("fw_at", { day: d + 1, time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` }); }
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = `<label class="of-field acl-who" for="fwWho"><span>${fwEsc(this.t("acl_working_as"))}</span><select id="fwWho" data-in="of:fw:who">${FW_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${fwEsc(`${p.name} · ${this.t(`fw_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    return `<h1>${fwEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${fwEsc(this.t("fw_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div><p class="note">${fwEsc(this.when(this.clock))}</p>${n}<p class="note">${fwEsc(this.t(`fw_rule_${page}`))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:fw:${fwEsc(act)}">${fwEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, hint: string): string {
    return `<label class="of-field" for="${id}"><span>${fwEsc(this.t(label))}</span><input id="${id}" data-in="of:fw:f:${key}" autocomplete="off" value="${fwEsc(this.f[key] ?? "")}" placeholder="${fwEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${fwEsc(this.t(label))}</span><select id="${id}" data-in="of:fw:f:${key}">${opts.map(([a, b]) => `<option value="${fwEsc(a)}"${a === v ? " selected" : ""}>${fwEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${fwEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${fwEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${fwEsc(this.t(title))}</h2>${rule ? `<p class="note">${fwEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${fwEsc(this.t("sd_none"))}</p>`; }
  private whyWord(why: string): string { return why ? this.t(FW_WHY.has(why) ? `fw_why_${why}` : (FWV.stop_reasons as readonly string[]).includes(why) ? `fw_stop_${why}` : "sd_why_state") : ""; }
  private said(r: { ok: boolean; why?: string }, okWord: string): boolean { this.note = r.ok ? { ok: true, text: this.t(okWord) } : { ok: false, text: this.whyWord(r.why ?? "") }; return r.ok; }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${fwEsc(this.t("fw_empty"))}</p><p class="note">${fwEsc(this.t("fw_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
  }
  private current(): FwFlow | undefined { return this.X.flow(this.open) ?? this.X.flows[0]; }
  private flowOpts(): [string, string][] { return this.X.flows.map((f) => [f.id, f.name]); }
  /** One step in words: its kind and its setting. */
  private stepText(s: FwStep): string {
    const k = this.t(`fw_step_${s.kind}`);
    const set = s.kind === "condition" ? this.t("fw_set_condition", { field: this.t(`fw_field_${s.field}`), op: this.t(`fw_op_${s.op}`), value: typeof s.value === "boolean" ? this.t(s.value ? "fw_yes" : "fw_no") : String(s.value) })
      : s.kind === "wait" ? this.t("fw_set_wait", { n: s.days! }) : s.kind === "for_each" ? this.t(`fw_query_${s.query}`) : s.kind === "send_message" ? this.t(`fw_tpl_${s.template}`)
      : s.kind === "draft_journal" ? this.t("fw_set_journal", { n: s.lines!.length }) : s.kind === "emit_event" ? s.emit! : s.kind === "update_field" ? this.t(`fw_field_${s.field}`) : "";
    return set ? `${k} · ${set}` : k;
  }

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  private flowsPage(): string {
    const X = this.X;
    const rows = X.flows.map((f) => {
      const v = X.latest(f), live = X.live(f) ?? f.versions.find((x) => x.state === "paused");
      const acts = this.nextActs(f, v);
      return [`<button class="secondary" data-act="of:fw:open:${f.id}">${fwEsc(f.name)}</button>`, fwEsc(this.t(`fw_trigger_${v.trigger}`)), fwEsc(`${v.n} · ${this.t(`fw_state_${v.state}`)}`), fwEsc(live ? String(live.n) : "—"), fwEsc(this.name(f.runAs)), `<div class="acl-acts">${acts}</div>`];
    });
    const kits: [string, string][] = Object.keys(FW_KITS).map((k) => [k, this.t(`fw_kit_${k}`)]);
    const make = `${this.field("fwName", "name", "fw_flow_name", "fw_hint_name")}${this.select("fwKit", "kit", "fw_start_from", kits)}<div class="acl-acts">${this.btn("create", "fw_create", "primary")}</div>`;
    const reason = `${this.field("fwWhy", "why", "fw_reason", "fw_hint_reason")}`;
    return `${this.top("fw_flows")}${rows.length ? this.section("of_page_fw_flows", this.table(["fw_col_flow", "fw_col_trigger", "fw_col_latest", "fw_col_live", "fw_col_runs_as", "of_col_action"], rows) + reason) : `<div class="of-empty"><p>${fwEsc(this.t("fw_empty"))}</p><p class="note">${fwEsc(this.t("fw_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`}${this.section("fw_new_flow", make, "fw_new_rule")}`;
  }
  private nextActs(f: FwFlow, v: FwVersion): string {
    const id = f.id, out: string[] = [];
    if (v.state === "draft") { out.push(this.btn(`simulate:${id}`, "fw_simulate")); out.push(this.btn(`submit:${id}`, "fw_submit")); }
    if (v.state === "in_review") { out.push(this.btn(`approve:${id}`, "fw_approve", "primary")); out.push(this.btn(`back:${id}`, "fw_send_back")); }
    if (v.state === "approved") out.push(this.btn(`publish:${id}`, "fw_publish", "primary"));
    if (f.versions.some((x) => x.state === "published")) out.push(this.btn(`pause:${id}`, "fw_pause"));
    if (f.versions.some((x) => x.state === "paused")) out.push(this.btn(`resume:${id}`, "fw_resume"));
    if (["published", "paused", "superseded"].includes(v.state)) out.push(this.btn(`version:${id}`, "fw_new_version"));
    if (f.versions.some((x) => x.state !== "retired")) out.push(this.btn(`retire:${id}`, "fw_retire"));
    return out.join("");
  }
  /** The visual builder: the trigger, then each step as a card joined by arrows; a draft can add, move and remove steps. */
  private builderPage(): string {
    const f = this.current();
    if (!f) return `${this.top("fw_builder")}${this.none()}`;
    const v = this.X.latest(f), draft = v.state === "draft";
    const pick = this.select("fwOpen", "open", "fw_col_flow", this.flowOpts());
    const card = (body: string, idx: number | null): string => `<li class="of-form fw-card"><p><strong>${idx === null ? fwEsc(this.t("fw_when")) : fwEsc(String(idx + 1))}</strong> ${body}</p>${draft && idx !== null ? `<div class="acl-acts">${idx > 0 ? this.btn(`up:${idx}`, "fw_move_up") : ""}${this.btn(`remove:${idx}`, "fw_remove")}</div>` : ""}</li>`;
    const chain = `<ol class="fw-chain" aria-label="${fwEsc(this.t("fw_chain"))}">${card(fwEsc(this.t(`fw_trigger_${v.trigger}`)), null)}${v.steps.map((s, i) => `<li class="fw-arrow" aria-hidden="true">↓</li>${card(fwEsc(this.stepText(s)), i)}`).join("")}</ol>`;
    const palette = draft ? this.section("fw_add_step", `${this.select("fwKind", "kind", "fw_step", (Object.keys(FWV.steps) as FwStepKind[]).map((k) => [k, this.t(`fw_step_${k}`)]))}<div class="acl-acts">${this.btn("add", "fw_add", "primary")}</div>`, "fw_add_rule") : `<p class="note">${fwEsc(this.t("fw_frozen", { n: v.n }))}</p>`;
    const versions = this.table(["fw_col_version", "of_col_state", "fw_col_by", "fw_col_print"], f.versions.map((x) => [String(x.n), fwEsc(this.t(`fw_state_${x.state}`)), fwEsc(this.name(x.by)), fwEsc(x.fp ? x.fp.slice(0, 12) : "—")]), [0]);
    const ok = this.X.verify(f.id);
    return `${this.top("fw_builder")}<div class="acl-form">${pick}</div>${this.section("fw_builder_title", chain + palette)}${this.section("fw_versions", versions + `<p class="note">${fwEsc(this.t(ok ? "fw_unchanged" : "fw_changed"))}</p>`, "fw_versions_rule")}`;
  }
  private runsPage(page: string): string {
    const X = this.X, crm = page === "crm_flows";
    const trig = `<div class="acl-acts">${(["lead_created", "invoice_overdue", "deal_won"] as FwTrigger[]).map((k) => this.btn(`emit:${k}`, `fw_emit_${k}`)).join("")}${this.btn("clock:60", "fw_hour")}${this.btn("clock:1440", "fw_day")}</div>`;
    const flowsHere = crm ? X.flows.filter((f) => X.latest(f).steps.some((s) => FWV.steps[s.kind].area === "crm")) : X.flows;
    const runs = X.runs.filter((r) => flowsHere.some((f) => f.id === r.flow)).slice(-20).reverse();
    const rows = runs.map((r) => {
      const last = r.log[r.log.length - 1];
      return [fwEsc(X.flow(r.flow)!.name), String(r.version), fwEsc(this.t(`fw_trigger_${r.event.kind}`)), fwEsc(this.t(`fw_run_${r.state}`)),
        fwEsc([last ? `${this.t(`fw_step_${last.step}`)} · ${this.t(`fw_out_${last.outcome}`)}` : "", this.whyWord(r.why || (last?.why === "condition" ? "" : last?.why ?? ""))].filter(Boolean).join(" · ")),
        r.state === "held" ? this.btn(`release:${r.id}`, "fw_release", "primary") : ""];
    });
    const list = crm ? this.section("fw_crm_flows", flowsHere.length ? this.table(["fw_col_flow", "fw_col_trigger", "of_col_state"], flowsHere.map((f) => [fwEsc(f.name), fwEsc(this.t(`fw_trigger_${X.latest(f).trigger}`)), fwEsc(this.t(`fw_state_${X.latest(f).state}`))])) : this.none(), "fw_crm_rule") : "";
    return `${this.top(page)}${list}${crm ? "" : this.section("fw_try", trig, "fw_try_rule")}${this.section("of_page_fw_runs", rows.length ? this.table(["fw_col_flow", "fw_col_version", "fw_col_trigger", "of_col_state", "fw_col_last", "of_col_action"], rows, [1]) : this.none())}`;
  }
  private deadPage(): string {
    const X = this.X;
    const rows = X.dead.map((d) => {
      const r = X.run(d.run)!, s = X.flow(r.flow)!.versions.find((v) => v.n === r.version)!.steps[d.pc]!;
      return [fwEsc(X.flow(r.flow)!.name), fwEsc(this.t(`fw_step_${s.kind}`)), fwEsc(d.item), fwEsc(this.whyWord(d.why)), fwEsc(this.t(`fw_dead_${d.state}`)),
        d.state === "open" ? `<div class="acl-acts">${this.btn(`retry:${d.id}`, "fw_retry")}${this.btn(`discard:${d.id}`, "fw_discard")}</div>` : fwEsc(d.reason)];
    });
    return `${this.top("fw_dead")}${this.field("fwDeadWhy", "why", "fw_reason", "fw_hint_discard")}${this.section("of_page_fw_dead", rows.length ? this.table(["fw_col_flow", "fw_step", "fw_col_record", "fw_col_why", "of_col_state", "of_col_action"], rows) : this.none())}`;
  }
  private logPage(): string {
    const X = this.X;
    const rows = X.log.slice(-40).reverse().map((l) => [fwEsc(this.when(l.at)), fwEsc(l.who ? this.name(l.who) : this.t("fw_system")), fwEsc(this.t(`fw_log_${l.what}`)), fwEsc(X.flow(l.flow)?.name ?? ""), String(l.version)]);
    return `${this.top("fw_log")}${this.section("of_page_fw_log", rows.length ? this.table(["of_col_date", "fw_col_by", "fw_col_what", "fw_col_flow", "fw_col_version"], rows, [4]) : this.none())}`;
  }

  // ---- the sample --------------------------------------------------------------------------------------------------------------
  /** The sample: the welcome journey published and running, overdue reminders over many records waiting for approval, and the
   *  provision with its money step waiting for the accountant. */
  loadSample(): void {
    const X = this.X;
    if (X.flows.length) { this.sampleOn = true; return; }
    const make = (name: string, kit: string): string => X.create("ana", { name, ...FW_KITS[kit]! }).id!;
    const w = make("Welcome journey", "welcome");
    X.simulate("ana", w, ["L1", "L2", "L3"].map((r, i) => ({ id: `past-${i}`, kind: "lead_created" as const, business: FW_BUSINESS, record: r })));
    X.submit("ana", w); X.approve("grace", w); X.publish("ana", w);
    for (const r of ["L1", "L2", "L3"]) this.fire("lead_created", r);
    const m = make("Overdue reminders", "reminders");
    X.edit("ana", m, [{ kind: "for_each", query: "overdue_many" }, { kind: "send_message", template: "reminder" }]);
    X.simulate("ana", m, []); X.submit("ana", m); X.approve("grace", m); X.publish("ana", m);
    const p = make("Provision for old debts", "provision");
    X.simulate("ana", p, []); X.submit("ana", p); X.approve("grace", p);
    this.open = w; this.sampleOn = true;
  }
  private fire(kind: FwTrigger, record: string, data: Record<string, unknown> = {}): void {
    this.seq += 1; this.X.emit({ id: `ev-${this.seq}`, kind, business: FW_BUSINESS, record, data });
  }

  act(a: string): boolean {
    if (!a.startsWith("of:fw:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, f = this.f;
    this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "open") { this.open = v; this.note = { ok: true, text: this.t("fw_ok_opened") }; }
    else if (k === "create") { const kit = FW_KITS[f["kit"] || "welcome"]!; const r = X.create(this.who, { name: f["name"] ?? "", ...kit }); if (this.said(r, "fw_ok_created")) { this.open = r.id!; f["name"] = ""; } }
    else if (k === "simulate") {
      const r = X.simulate(this.who, v, X.runs.filter((x) => x.business === FW_BUSINESS).map((x) => x.event));
      this.note = r.ok ? { ok: true, text: this.t("fw_ok_simulated", { runs: r.report!.runs, actions: Object.values(r.report!.actions).reduce((x, y) => x + y, 0), refused: Object.values(r.report!.refused).reduce((x, y) => x + y, 0) }) } : { ok: false, text: this.whyWord(r.why ?? "") };
    }
    else if (k === "submit") this.said(X.submit(this.who, v), "fw_ok_submitted");
    else if (k === "approve") this.said(X.approve(this.who, v), "fw_ok_approved");
    else if (k === "back") this.said(X.sendBack(this.who, v, f["why"] ?? ""), "fw_ok_back");
    else if (k === "publish") this.said(X.publish(this.who, v), "fw_ok_published");
    else if (k === "pause") this.said(X.pause(this.who, v), "fw_ok_paused");
    else if (k === "resume") this.said(X.resume(this.who, v), "fw_ok_resumed");
    else if (k === "version") { if (this.said(X.newVersion(this.who, v), "fw_ok_version")) this.open = v; }
    else if (k === "retire") this.said(X.retire(this.who, v, f["why"] ?? ""), "fw_ok_retired");
    else if (k === "add" || k === "remove" || k === "up") {
      const fl = this.current(); if (!fl) return true;
      const steps = X.latest(fl).steps.map((s) => ({ ...s })), i = Number(v);
      if (k === "add") steps.push({ ...FW_NEW[(f["kind"] || "send_message") as FwStepKind] });
      if (k === "remove") steps.splice(i, 1);
      if (k === "up" && i > 0) [steps[i - 1], steps[i]] = [steps[i]!, steps[i - 1]!];
      this.said(X.edit(this.who, fl.id, steps), "fw_ok_saved");
    }
    else if (k === "emit") { this.fire(v as FwTrigger, v === "lead_created" ? "L1" : "INV-1", v === "invoice_overdue" ? { days_overdue: 95 } : {}); this.note = { ok: true, text: this.t("fw_ok_event") }; }
    else if (k === "clock") { this.clock += Number(v); const n = X.tick(); this.note = { ok: true, text: this.t("fw_ok_clock", { n }) }; }
    else if (k === "release") this.said(X.release(this.who, v), "fw_ok_released");
    else if (k === "retry") this.said(X.retryDead(this.who, v), "fw_ok_retried");
    else if (k === "discard") { if (this.said(X.discardDead(this.who, v, f["why"] ?? ""), "fw_ok_discarded")) f["why"] = ""; }
    else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:fw:")) return false;
    const k = key.slice(6);
    if (k === "who") { this.who = value; this.note = null; return true; }
    if (k === "f:open") { this.open = value; return true; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return ["f:kit", "f:kind"].includes(k); }
    return false;
  }
  draw(page: string): string {
    if (!this.X.flows.length && page !== "fw_flows") return this.empty(page);
    switch (page) {
      case "fw_flows": return this.flowsPage();
      case "fw_builder": return this.builderPage();
      case "fw_runs": case "crm_flows": return this.runsPage(page);
      case "fw_dead": return this.deadPage();
      case "fw_log": return this.logPage();
      default: return "";
    }
  }
}
