/** LynkHR's people pages on screen (EVERY OPTION, piece 1; rules in catalog/workforce.v1.json people): People (the directory and who
 *  reports to whom), Staff record, Leave (who is away and what waits), Joining and leaving with the trial time, Cases, and Documents
 *  ending. Drawn only here from ts/src/hrpeoplelive.ts on the working records of ts/src/workforceview.ts, for the person working. Words
 *  live in web/work (prefix lr_). The host binds data-act (wk:lr:...) and data-in (wk:lr:...). */
import { LivePeople } from "./hrpeoplelive.js";
import type { PlAnswer, PlCaseKind, PlOutcome, PlStep, PlWhich, PlWho } from "./hrpeoplelive.js";
import type { WorkforceView } from "./workforceview.js";
import type { LivePay } from "./paylive.js";
import type { WfRes } from "./workforcelive.js";
import type { AdLeadPhone } from "./adleadview.js";
import { WORKFORCE } from "./workforce.generated.js";
import { HR } from "./hr.generated.js";
import { moneyIn } from "./payview.js";
import { noticeHtml } from "./errorbox.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface HrPeopleCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; wf: WorkforceView; pay: () => LivePay; phone?: () => AdLeadPhone | undefined; country?: () => string }
export const HR_PEOPLE_PAGES = ["hr_people", "hr_record", "hr_leave", "hr_joining", "hr_cases", "hr_expiry"] as const;
const HPR = WORKFORCE.people, HPH = HR as unknown as { workers: string[]; expiry: { kinds: string[] } };
const hpEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const HPV_WHO: Readonly<Record<PlWho, string>> = { hr: "wk_viewer_hr", manager: "wk_viewer_manager", person: "wk_viewer_self" };
const HPV_FIX: Readonly<Record<string, string>> = { asked: "wf_lv_asked", corrected: "wf_cs_corrected", unchanged: "lr_unchanged" };
const HPV_OUT: Readonly<Record<PlOutcome, string>> = { upheld: "lr_upheld", partly: "lr_partly", not_upheld: "lr_not_upheld" };

export class HrPeopleView {
  note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; open = ""; person = ""; tel = { country: "", digits: "" }; private L: LivePeople | null = null; private sampled = false;
  private vaultOf = new Map<string, string>(); private n = 0;
  constructor(private c: HrPeopleCtx) {}
  /** The engine; the vault of this page stands in for the platform's private vault, and the leaving steps stay in payroll. */
  get P(): LivePeople {
    if (!this.L) this.L = new LivePeople(this.c.wf.E, { put: (v) => { const r = `VLT-${++this.n}`; this.vaultOf.set(r, v); return r; }, get: (r) => this.vaultOf.get(r) ?? "", drop: (r) => { this.vaultOf.delete(r); } },
      { done: (p) => this.c.pay().leaving[p] ?? [], mark: (p, s, by) => this.c.pay().leavingStep(p, s, by) as WfRes });
    if (this.c.wf.sampleOn && !this.sampled) { this.sampled = true; this.loadSample(this.L); }
    return this.L;
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get who(): string { return this.c.wf.who; }
  private get E(): WorkforceView["E"] { return this.c.wf.E; }
  private name(id: string): string { return id === "owner" ? this.t("wf_u_owner") : id === "hr" ? this.t("wf_u_hr") : id === "hr-de" ? this.t("wf_u_hr_de") : this.E.person(id)?.name ?? id; }

  // ---- parts -----------------------------------------------------------------------------------------------------------------
  private top(page: string, rule: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const opts = [...this.E.users.map((u) => u.id), ...this.E.staff.filter((e) => this.E.placed(e.id)).slice(0, 12).map((e) => e.id)];
    return `<h1>${hpEsc(this.t(`wk_page_${page}`))}</h1>${this.c.wf.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${hpEsc(this.t("wf_sample_on"))}</span></p>` : ""}
      <div class="acl-form"><label class="of-field" for="lrWho"><span>${hpEsc(this.t("wf_working_as"))}</span><select id="lrWho" data-in="wk:wf:who">${opts.map((id) => `<option value="${hpEsc(id)}"${id === this.who ? " selected" : ""}>${hpEsc(this.name(id))}</option>`).join("")}</select></label></div>${n}<p class="note">${hpEsc(this.t(rule))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", v?: Record<string, string | number>): string { return `<button class="${cls}" data-act="wk:lr:${hpEsc(act)}">${hpEsc(this.t(word, v))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, o: { mode?: string; type?: string; secret?: boolean } = {}): string {
    return `<label class="of-field" for="${id}"><span>${hpEsc(this.t(label))}</span><input id="${id}" data-in="wk:lr:f:${key}"${o.type ? ` type="${o.type}"` : ` inputmode="${o.mode ?? "text"}"`} autocomplete="off"${o.secret ? " data-sensitive" : ""} value="${hpEsc(this.f[key] ?? "")}"${o.secret ? "" : ` placeholder="${hpEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"`}></label>`;
  }
  private area(id: string, key: string, label: string, hint: string): string { return `<label class="of-field" for="${id}"><span>${hpEsc(this.t(label))}</span><textarea id="${id}" class="of-note" rows="3" maxlength="2000" data-draft="${id}" data-in="wk:lr:f:${key}" placeholder="${hpEsc(this.t("of_grid_eg", { x: this.t(hint) }))}">${hpEsc(this.f[key] ?? "")}</textarea></label>`; }
  private val(key: string, opts: readonly [string, string][]): string { const v = this.f[key]; return v !== undefined && opts.some(([a]) => a === v) ? v : opts[0]?.[0] ?? ""; }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.val(key, opts); return `<label class="of-field" for="${id}"><span>${hpEsc(this.t(label))}</span><select id="${id}" data-in="wk:lr:f:${key}">${opts.map(([a, b]) => `<option value="${hpEsc(a)}"${a === v ? " selected" : ""}>${hpEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][]): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${h.map((x) => `<th>${hpEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${hpEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string, v?: Record<string, string | number>): string { return `<section class="of-form"><h2>${hpEsc(this.t(title, v))}</h2>${rule ? `<p class="note">${hpEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(word = "wf_none"): string { return `<p class="note">${hpEsc(this.t(word))}</p>`; }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private bar(list: string[]): string { return `<div class="acl-acts">${list.join("")}</div>`; }
  private why(word: string): string { return `<span class="of-why">${hpEsc(this.t(word))}</span>`; }
  private said(r: WfRes, word = "wf_ok_saved"): boolean { this.note = r.ok ? { ok: true, text: this.t(word) } : { ok: false, text: this.t(r.why ?? "wf_why_state", { n: r.value ?? 0 }) }; return r.ok; }
  private unitOpts(): [string, string][] { return [["", this.t("lr_all_units")], ...this.E.units.map((u) => [u.id, u.name] as [string, string])]; }
  private mine(): [string, string][] { return this.P.directory(this.who).filter((p) => this.P.eyes(this.who, p.id)).map((p) => [p.id, p.name] as [string, string]); }
  private cared(): [string, string][] { return this.P.directory(this.who).filter((p) => ["owner", "hr"].includes(this.P.eyes(this.who, p.id))).map((p) => [p.id, p.name] as [string, string]); }
  private day(v: string): string { return `<span dir="ltr">${hpEsc(v)}</span>`; }

  draw(page: string): string {
    const rules: Record<string, string> = { hr_people: "lr_rule_people", hr_record: "wk_record_rule", hr_leave: "lr_rule_away", hr_joining: "wk_checklist_rule", hr_cases: "wk_cases_rule", hr_expiry: "wk_expiry_rule" }, top = this.top(page, rules[page]!);
    if (!this.E.units.length) return `${top}<div class="of-empty"><p>${hpEsc(this.t("wf_empty"))}</p><p class="note">${hpEsc(this.t("wf_first"))}</p><div class="acl-acts"><button class="primary" data-act="wk:wf:sample">${hpEsc(this.t("wf_load_sample"))}</button></div></div>`;
    void this.P;
    switch (page) { case "hr_people": return top + this.people(); case "hr_record": return top + this.record(); case "hr_leave": return top + this.leave(); case "hr_joining": return top + this.joining(); case "hr_cases": return top + this.casesPage(); default: return top + this.docs(); }
  }

  // ---- people ----------------------------------------------------------------------------------------------------------------
  private people(): string {
    const kinds: [string, string][] = [["", this.t("lr_all_kinds")], ...HPH.workers.map((k) => [k, this.t(`wk_worker_${k}`)] as [string, string])], units = this.unitOpts();
    const all = this.P.directory(this.who, this.f["q"] ?? "", this.val("unit", units), this.val("kind", kinds)), most = HPR.search_most;
    const rows = all.slice(0, most).map((p) => [`<strong>${hpEsc(p.name)}</strong>${p.away ? `<br>${this.why("wf_away")}` : ""}`, `${hpEsc(p.title)}<br><span class="note">${hpEsc(this.t(`wk_worker_${p.kind}`))}</span>`, `${hpEsc(p.unitName)}<br><span class="note">${hpEsc(p.country)}</span>`, hpEsc(p.boss || "—"), this.P.eyes(this.who, p.id) ? this.btn(`rec:${p.id}`, "wk_page_hr_record", "link") : ""]);
    const find = `<div class="acl-form"><label class="of-field" for="lrFind"><span>${hpEsc(this.t("lr_find"))}</span><input id="lrFind" type="search" data-recents="hr-people" data-in="wk:lr:f:q" autocomplete="off" value="${hpEsc(this.f["q"] ?? "")}" placeholder="${hpEsc(this.t("wk_hint_person"))}"></label>${this.select("lrUnit", "unit", "wf_f_unit", units)}${this.select("lrKind", "kind", "wk_col_kind", kinds)}</div>${this.bar([this.btn("find", "lr_find")])}`;
    const by = new Map(this.P.directory(this.who).map((p) => [p.id, p])), tree = this.P.chart(this.who).slice(0, most);
    return `${find}${this.section("wf_people", `<p>${hpEsc(this.t("lr_count", { n: all.length }))}${all.length > most ? ` · ${hpEsc(this.t("lr_first", { n: most }))}` : ""}</p>${rows.length ? this.table(["wf_f_name", "wf_f_position", "wf_f_unit", "wf_col_manager", "of_col_action"], rows) : this.none("lr_nobody_found")}`)}
      ${this.section("lr_chart", `<ul class="lr-tree">${tree.map((x) => { const p = by.get(x.id)!; return `<li class="lr-d${Math.min(x.depth, 6)}"><strong>${hpEsc(p.name)}</strong><span>${hpEsc(p.title)}</span>${x.below ? `<small>${hpEsc(this.t("lr_below", { n: x.below }))}</small>` : ""}</li>`; }).join("")}</ul>`)}`;
  }

  // ---- staff record ------------------------------------------------------------------------------------------------------------
  private record(): string {
    const P = this.P, E = this.E, opts = this.mine(), all = P.fixesFor(this.who);
    if (!opts.length) return this.none();
    const id = opts.some(([a]) => a === this.person) ? this.person : opts.some(([a]) => a === this.who) ? this.who : opts[0]![0], e = E.person(id)!, at = E.placed(id), see = P.fields(this.who, id), self = id === this.who, pay = this.c.pay().payOn(id, this.c.today);
    const vals: [string, string][] = [["role", E.position(at?.position ?? "")?.title ?? ""], ["worker_kind", this.t(`wk_worker_${e.kind}`)], ["start_date", e.joined], ["branch", E.unit(at?.unit ?? "")?.name ?? ""], ["manager", at?.manager ? this.name(at.manager) : "—"], ["salary", pay ? moneyIn(this.c.money, pay.yearly, pay.currency, this.c.wf.currency()) : "—"]];
    const rows = vals.filter(([k]) => see.includes(k)).map(([k, v]) => [hpEsc(this.t(`wk_field_${k}`)), k === "start_date" ? this.day(v) : hpEsc(v)]);
    if (see.includes("emergency_contact_ref")) { const k = P.contact(this.who, id); rows.push([hpEsc(this.t("lr_contact")), k ? `${hpEsc(k.name)} <bdi dir="ltr">${hpEsc(k.phone)}</bdi>` : hpEsc(this.t("lr_empty"))]); }
    if (see.includes("bank_ref")) { const b = P.bank(this.who, id), w = P.bankWaiting(this.who, id)[0]; rows.push([hpEsc(this.t("lr_bank")), hpEsc(b ? this.t("lr_ends_in", { x: b.last4 }) : this.t("lr_empty")) + (w ? `<br>${`<span class="of-why">${hpEsc(this.t("lr_bank_waits", { x: w.last4 }))}</span>`}` : "")]); }
    if (see.includes("id_number_ref")) { const n = P.idNumber(this.who, id); rows.push([hpEsc(this.t("lr_id")), hpEsc(n ? this.t("lr_ends_in", { x: n }) : this.t("lr_empty"))]); }
    const eyes = P.eyes(this.who, id), may = self || eyes === "hr" || eyes === "owner", phone = this.c.phone?.();
    const contact = may && phone ? this.section("lr_contact", `<div class="acl-form">${this.field("lrCName", "cname", "wf_f_name", "wf_hint_name")}${phone.html("lrCPhone", this.t("of_field_phone"), this.tel.country || this.c.country?.() || "", this.tel.digits, false)}</div>${this.bar([this.btn(`contact:${id}`, "acl_save", "primary"), ...(P.contact(this.who, id) ? [this.btn(`nocontact:${id}`, "bd_remove", "link")] : [])])}`, "lr_contact_rule") : "";
    const bank = self && !this.E.user(id) ? this.section("lr_bank_new", `<div class="acl-form">${this.field("lrBank", "bank", "lr_bank", "", { secret: true })}</div>${this.bar([this.btn(`bank:${id}`, "wf_send_request", "primary")])}`, "lr_bank_rule") : "";
    const num = may ? this.section("lr_id", `<div class="acl-form">${this.field("lrIdNo", "idno", "lr_id", "", { secret: true })}</div>${this.bar([this.btn(`idno:${id}`, "acl_save", "primary")])}`, "lr_id_rule") : "";
    const queue = P.bankWaiting(this.who).filter((b) => b.person !== this.who).map((b) => [hpEsc(this.name(b.person)), hpEsc(this.t("lr_ends_in", { x: b.last4 })), this.day(b.day), this.acts([this.btn(`bankyes:${b.id}`, "wf_approve", "primary"), this.btn(`ask:bankno:${b.id}`, "wf_decline", "link")])]);
    const fixes = all.slice().reverse().slice(0, 40).map((x) => [hpEsc(this.name(x.person)), hpEsc(this.t(x.field === "name_ref" ? "wf_f_name" : `wk_field_${x.field}`)), hpEsc(x.words), hpEsc(this.t(HPV_FIX[x.state]!)) + (x.reason ? `<br><span class="note">${hpEsc(x.reason)}</span>` : ""), this.acts(x.state === "asked" && x.person !== this.who ? [this.btn(`ask:fixyes:${x.id}`, "wf_correct", "primary"), this.btn(`ask:fixno:${x.id}`, "lr_unchanged", "link")] : [])]);
    const told = P.told.filter((x) => x.person === this.who).slice(-5).reverse();
    const fieldOpts = HPR.fields.map((k) => [k, this.t(k === "name_ref" ? "wf_f_name" : `wk_field_${k}`)] as [string, string]);
    return `<div class="acl-form"><label class="of-field" for="lrPerson"><span>${hpEsc(this.t("wf_f_name"))}</span><select id="lrPerson" data-in="wk:lr:person">${opts.map(([a, b]) => `<option value="${hpEsc(a)}"${a === id ? " selected" : ""}>${hpEsc(b)}</option>`).join("")}</select></label></div>
      ${told.length ? this.section("of_messages", `<ul class="rows">${told.map((x) => `<li><span>${hpEsc(this.t(x.word))}</span>${this.day(x.day)}</li>`).join("")}</ul>`) : ""}
      <h2>${hpEsc(e.name)}</h2>${this.table(["wk_col_field", "wk_col_value"], rows)}<p class="note">${hpEsc(this.t(see.includes("salary") ? "wk_record_pay_seen" : "wk_record_pay_hidden"))}</p>${this.reasonBox()}
      ${queue.length ? this.section("lr_bank_queue", this.table(["wf_f_name", "lr_bank", "wf_f_day", "of_col_action"], queue), "lr_bank_queue_rule") : ""}${contact}${num}${bank}
      ${self ? this.section("wk_ask_correction", `<div class="acl-form">${this.select("lrFxField", "fxfield", "wk_col_field", fieldOpts)}${this.field("lrFxWords", "fxwords", "lr_fix_words", "lr_hint_fix")}</div>${this.bar([this.btn("fix", "wf_send_request", "primary")])}`) : ""}
      ${fixes.length ? this.section("lr_fixes", this.table(["wf_f_name", "wk_col_field", "lr_fix_words", "wf_col_state", "of_col_action"], fixes)) : ""}`;
  }
  /** The one box that asks for a reason (and, where needed, a day or a name) before an answer. */
  private reasonBox(): string {
    if (!this.open.startsWith("ask:")) return ""; const [, k = "", id = ""] = this.open.split(":");
    const words: Record<string, string> = { bankno: "wf_decline", fixyes: "wf_correct", fixno: "lr_unchanged", lvno: "wf_decline", extended: "lr_tr_longer", ended: "lr_tr_ended", appeal: "wk_case_step_appeal" }, fix = k === "fixyes" ? this.P.fixes.find((x) => x.id === id) : undefined;
    const name = fix?.field === "name_ref" ? this.field("lrNewName", "newname", "wf_f_name", "wf_hint_name") : "", day = k === "extended" ? this.field("lrTrDay", "trday", "wf_f_to", "of_hint_date", { type: "date" }) : "";
    return this.section(words[k] ?? "wf_f_reason", `${this.open.split(":")[1] === "extended" || k === "ended" ? `<p>${hpEsc(this.name(id))}</p>` : ""}<div class="acl-form">${name}${day}${this.field("lrWhy", "why", "wf_f_reason", "wf_hint_reason")}</div>${this.bar([this.btn(`do:${k}:${id}`, words[k] ?? "acl_save", "primary"), this.btn("close", "crl_cancel")])}`);
  }

  // ---- who is away --------------------------------------------------------------------------------------------------------------
  private leave(): string {
    const E = this.E, units = this.unitOpts(), from = /^\d{4}-\d{2}-\d{2}$/.test(this.f["from"] ?? "") ? this.f["from"]! : this.c.today; this.f["from"] ??= this.c.today;
    const rows = this.P.away(this.who, from, this.val("aunit", units)).map((d) => [`${this.day(d.day)} ${hpEsc(this.t(`wf_day_${["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(`${d.day}T00:00:00Z`).getUTCDay()]!}`))}`, d.names.map((n) => hpEsc(n.name) + (n.half ? ` (${hpEsc(this.t("lr_half_day"))})` : "")).join(", ") + (d.many ? `<br>${this.why("lr_many")}` : "")]);
    const wait = E.leave.filter((q) => q.state === "asked" && E.mayDecideLeave(q.id, this.who)).map((q) => { const clash = E.clashes(q.id); return [hpEsc(this.name(q.person)), hpEsc(this.t(`wk_leave_${q.kind}`)), `<span dir="ltr">${hpEsc(q.from)} → ${hpEsc(q.to)}</span>`, hpEsc(this.t("wk_half_days", { n: q.half })) + (clash.length ? `<br><span class="of-why">${hpEsc(this.t("wk_clash", { days: clash.join(", ") }))}</span>` : ""), this.acts([this.btn(`lvyes:${q.id}`, "wf_approve", "primary"), this.btn(`ask:lvno:${q.id}`, "wf_decline", "link")])]; });
    return `${this.section("lr_waiting", wait.length ? this.table(["wf_f_name", "wf_f_leave_kind", "wf_col_dates", "wf_col_half_days", "of_col_action"], wait) : this.none())}${this.reasonBox()}
      ${this.section("lr_away", `<div class="acl-form">${this.field("lrAwayFrom", "from", "wf_f_day", "of_hint_date", { type: "date" })}${this.select("lrAwayUnit", "aunit", "wf_f_unit", units)}</div>${this.bar([this.btn("find", "sc_show")])}${rows.length ? this.table(["wf_f_day", "lr_away"], rows) : this.none("lr_nobody_away")}`)}`;
  }

  // ---- joining and leaving -----------------------------------------------------------------------------------------------------
  private joining(): string {
    const P = this.P, boss = this.E.user(this.who) !== undefined;
    const list = (which: PlWhich): string => { const l = P.moving(this.who, which); if (!l.length) return this.none();
      return `${this.table(["wf_f_name", which === "joining" ? "wf_f_from" : "wf_f_to", "wf_col_checklist", "of_col_action"], l.map((x) => [hpEsc(this.name(x.person)), this.day(x.day), hpEsc(this.t("wf_steps_done", { done: x.steps.length - x.left, total: x.steps.length })) + (x.late ? ` · ${hpEsc(this.t("of_state_overdue"))}: ${x.late}` : ""), this.btn(`mv:${which}:${x.person}`, this.open === `mv:${which}:${x.person}` ? "wf_hide" : "acl_open_item", "link")]))}${l.map((x) => (this.open === `mv:${which}:${x.person}` ? this.stepsHtml(x.person, which, x.steps) : "")).join("")}`; };
    const trials = P.trialsFor(this.who).map((x) => [hpEsc(this.name(x.person)), this.day(x.end) + (x.reason ? `<br><span class="note">${hpEsc(x.reason)}</span>` : ""), hpEsc(x.left < 0 ? this.t("mq_n_late") : this.t("wk_days_left", { n: x.left })), this.acts([this.btn(`trok:${x.person}`, "lr_tr_passed", P.trialSoon(x.left) ? "primary" : "link"), this.btn(`ask:extended:${x.person}`, "lr_tr_longer", "link"), this.btn(`ask:ended:${x.person}`, "lr_tr_ended", "link")])]);
    const whos = HPR.who.map((w) => [w, this.t(HPV_WHO[w])] as [string, string]), whichs: [string, string][] = [["joining", this.t("wf_joining")], ["leaving", this.t("wf_ch_end")]], kinds: [string, string][] = [["", this.t("lr_all_kinds")], ...HPH.workers.map((k) => [k, this.t(`wk_worker_${k}`)] as [string, string])];
    const own = P.own.map((s) => [`${hpEsc(s.text)}<br><span class="note">${hpEsc(this.t(s.which === "joining" ? "wf_joining" : "wf_ch_end"))} · ${hpEsc(s.kinds.length ? s.kinds.map((k) => this.t(`wk_worker_${k}`)).join(", ") : this.t("lr_all_kinds"))}</span>`, hpEsc(this.t(HPV_WHO[s.who])), hpEsc(String(s.days)), boss ? this.btn(`noown:${s.id}`, "bd_remove", "link") : ""]);
    return `${this.section("wf_joining", list("joining"))}${this.section("wf_ch_end", list("leaving"))}
      ${this.section("lr_trials", trials.length ? this.table(["wf_f_name", "wf_f_to", "wf_col_state", "of_col_action"], trials) : this.none(), "lr_trial_rule")}${this.reasonBox()}
      ${this.section("lr_own_steps", `${own.length ? this.table(["pl_f_step", "lr_who", "lr_days", "of_col_action"], own) : this.none()}${boss ? `<div class="acl-form">${this.field("lrStText", "sttext", "pl_f_step", "lr_hint_step")}${this.select("lrStWhich", "stwhich", "wf_f_kind", whichs)}${this.select("lrStWho", "stwho", "lr_who", whos)}${this.field("lrStDays", "stdays", "lr_days", "wf_hint_days", { mode: "numeric" })}${this.select("lrStKind", "stkind", "wk_field_worker_kind", kinds)}</div>${this.bar([this.btn("own", "fw_add_step", "primary")])}` : ""}`, "lr_own_rule")}`;
  }
  private stepsHtml(person: string, which: PlWhich, steps: readonly PlStep[]): string {
    const ready = which === "leaving" ? `<p class="note">${hpEsc(this.t(this.P.payReady(person) ? "wk_final_pay_ready" : "wk_final_pay_waits"))}</p>` : "";
    return `<h3>${hpEsc(this.name(person))}</h3>${this.table(["pl_f_step", "lr_who", "wk_col_due", "wf_col_state"], steps.map((s) => [hpEsc(s.own ? s.text : this.t(`wk_step_${s.id}`)) + (s.must ? ` · ${hpEsc(this.t("wk_must"))}` : ""), hpEsc(this.t(HPV_WHO[s.who])), this.day(s.due) + (s.late ? ` · ${hpEsc(this.t("of_state_overdue"))}` : ""),
      s.done ? hpEsc(this.t("of_done")) : this.P.mayTick(person, s, this.who) ? this.btn(`tick:${which}:${person}:${s.id}`, "wk_mark_done", "link") : hpEsc(this.t("wk_not_yet"))]))}${ready}`;
  }

  // ---- cases -------------------------------------------------------------------------------------------------------------------
  private casesPage(): string {
    const P = this.P, staff = P.onStaff(this.who), boss = this.E.user(this.who)?.role === "hr", list = P.casesFor(this.who), mine = P.myCases(this.who);
    const about = P.directory(this.who).filter((p) => p.id !== this.who).map((p) => [p.id, p.name] as [string, string]), nobody: [string, string] = ["", this.t("wf_nobody")];
    const kinds = (staff ? ["grievance", "concern"] : boss ? ["discipline", "investigation"] : []).map((k) => [k, this.t(`wk_case_${k}`)] as [string, string]);
    const form = kinds.length ? this.section("lr_raise", `<div class="acl-form">${this.select("lrCsKind", "cskind", "wk_col_kind", kinds)}${this.select("lrCsAbout", "csabout", "cw_about", staff ? [nobody, ...about] : this.cared())}${this.area("lrCsWords", "cswords", "ct_col_what", "lr_hint_case")}</div>${this.bar([this.btn("case", "wf_send_request", "primary")])}`, staff ? "lr_raise_rule" : undefined) : "";
    const own = mine.map((c) => [hpEsc(this.t(`wk_case_${c.kind}`)), hpEsc(this.t(`wk_case_step_${c.step}`)), this.day(c.day), hpEsc(c.outcome ? this.t(HPV_OUT[c.outcome as PlOutcome]) : "—") + (c.reason ? `<br><span class="note">${hpEsc(c.reason)}</span>` : ""), c.appeal ? this.btn(`ask:appeal:${c.id}`, "wk_case_step_appeal", "link") : ""]);
    const rows = list.map((c) => [hpEsc(this.t(`wk_case_${c.kind}`)) + (c.about ? `<br><span class="note">${hpEsc(this.name(c.about))}</span>` : ""), hpEsc(this.t(`wk_case_step_${c.step}`)), c.due ? this.day(c.due) + (c.late ? ` · ${hpEsc(this.t("of_state_overdue"))}` : "") : "—", hpEsc(c.named ? this.name(c.named) : "—"), this.btn(`cs:${c.id}`, this.open === `cs:${c.id}` ? "wf_hide" : "acl_open_item", "link")]);
    const c = list.find((x) => this.open === `cs:${x.id}`), outs = HPR.case_answers.map((o) => [o, this.t(HPV_OUT[o])] as [string, string]);
    const next = c && c.step !== "closed", decide = c && (c.step === "meeting" || c.step === "appeal");
    const detail = c ? this.section(`wk_case_${c.kind}`, `<p>${hpEsc(c.words)}</p><p class="note">${hpEsc(c.kind === "concern" ? this.t("lr_no_name") : `${this.t("wf_col_by")}: ${this.name(c.by)}`)}</p>
      ${this.table(["pl_f_step", "wf_f_day", "wf_col_by", "acl_f_note"], c.steps.map((s) => [hpEsc(this.t(`wk_case_step_${s.step}`)), this.day(s.day), hpEsc(s.by ? this.name(s.by) : "—"), hpEsc(s.note || "—")]))}${c.outcome ? `<p>${hpEsc(this.t(HPV_OUT[c.outcome]))} · ${hpEsc(this.name(c.decidedBy))}</p>` : ""}
      ${next ? `<div class="acl-form">${decide ? this.select("lrCsOut", "csout", "lr_decision", outs) : ""}${this.field("lrCsNote", "csnote", decide ? "wf_f_reason" : "acl_f_note", "wf_hint_reason")}</div>${this.bar([this.btn(`move:${c.id}`, "cw_next_step", "primary")])}
      <div class="acl-form">${this.select("lrCsWho", "cswho", "lr_investigator", [["owner", this.t("wf_u_owner")], ...about.filter(([a]) => a !== c.about && a !== c.by)])}</div>${this.bar([this.btn(`named:${c.id}`, "acl_save")])}` : ""}`) : "";
    const handler = boss || list.length > 0;
    return `${handler ? this.section("of_page_crm_cases", rows.length ? this.table(["wk_col_kind", "wk_col_step", "wk_col_due", "lr_investigator", "of_col_action"], rows) : this.none()) : staff ? "" : this.none("wk_cases_hidden")}${detail}
      ${staff ? this.section("lr_your_cases", own.length ? this.table(["wk_col_kind", "wk_col_step", "wf_f_day", "lr_decision", "of_col_action"], own) : this.none()) : ""}${this.reasonBox()}${form}`;
  }

  // ---- documents ending --------------------------------------------------------------------------------------------------------
  private docs(): string {
    const cared = this.cared(), can = new Set(cared.map(([a]) => a)), kinds = HPH.expiry.kinds.map((k) => [k, this.t(`wk_doc_${k}`)] as [string, string]);
    const rows = this.P.docsFor(this.who).map((d) => [hpEsc(this.name(d.person)), hpEsc(this.t(`wk_doc_${d.kind}`)), this.day(d.until), hpEsc(d.stage === "expired" ? this.t("wk_expired") : d.stage === null ? this.t("wk_not_yet") : this.t("wk_days_left", { n: d.left })), can.has(d.person) ? this.btn(`nodoc:${d.id}`, "bd_remove", "link") : ""]);
    return `${this.section("wk_page_hr_expiry", rows.length ? this.table(["wf_f_name", "wk_col_document", "wk_col_ends", "wk_col_reminder", "of_col_action"], rows) : this.none())}
      ${cared.length ? this.section("lr_add_doc", `<div class="acl-form">${this.select("lrDcWho", "dcwho", "wf_f_name", cared)}${this.select("lrDcKind", "dckind", "wk_col_document", kinds)}${this.field("lrDcUntil", "dcuntil", "wk_col_ends", "of_hint_date", { type: "date" })}</div>${this.bar([this.btn("doc", "acl_save", "primary")])}`, "lr_doc_rule") : ""}`;
  }

  // ---- sample -----------------------------------------------------------------------------------------------------------------
  private loadSample(P: LivePeople): void {
    const id = (ref: string): string => this.E.person(ref)?.id ?? "", y = +this.c.today.slice(0, 4), mia = id("E-DE-S1"), sean = id("E-IE-S2"), cian = id("E-IE-M1"); if (!mia || !sean || !cian) return;
    P.addOwnStep({ which: "joining", text: this.t("lr_hint_step"), who: "manager", days: 1, kinds: [] }, "owner");
    P.addDoc({ person: mia, kind: "work_permit", until: `${y}-12-20` }, "owner"); P.addDoc({ person: cian, kind: "licence", until: `${y + 1}-06-30` }, "owner"); P.addDoc({ person: sean, kind: "contract", until: `${y}-11-20` }, "owner");
    P.askFix(sean, "start_date", this.t("lr_hint_fix"), sean); P.openCase({ kind: "concern", words: this.t("lr_hint_case") }, mia);
  }

  // ---- buttons and typing -----------------------------------------------------------------------------------------------------
  phoneTyped(id: string, country: string, digits: string): boolean { if (id !== "lrCPhone") return false; this.tel = { country, digits }; return true; }
  act(a: string): boolean {
    if (!a.startsWith("wk:lr:")) return false;
    const [, , k = "", v = "", x = "", z = ""] = a.split(":"), P = this.P, f = this.f, who = this.who; this.note = null;
    const wipe = (...keys: string[]): void => { for (const q of keys) f[q] = ""; };
    if (k === "find") { /* the list follows what is typed */ }
    else if (k === "rec") { this.person = v; this.jump = "hr_record"; }
    else if (k === "close") this.open = "";
    else if (k === "ask") { this.open = `ask:${v}:${x}`; wipe("why", "newname", "trday"); }
    else if (k === "mv" || k === "cs") { const o = k === "mv" ? `mv:${v}:${x}` : `cs:${v}`; this.open = this.open === o ? "" : o; }
    else if (k === "contact") { const tel = this.c.phone?.()?.value(this.tel.country || this.c.country?.() || "", this.tel.digits); if (this.said(P.setContact(v, { name: f["cname"] ?? "", phone: tel?.valid ? tel.international.replace(/[^+\d]/g, "") : "" }, who))) { wipe("cname"); this.tel = { country: this.tel.country, digits: "" }; } }
    else if (k === "nocontact") this.said(P.dropContact(v, who));
    else if (k === "idno") { if (this.said(P.setIdNumber(v, f["idno"] ?? "", who))) wipe("idno"); }
    else if (k === "bank") { if (this.said(P.askBank(v, f["bank"] ?? "", who), "wf_ok_requisition")) wipe("bank"); }
    else if (k === "bankyes") this.said(P.answerBank(v, true, who));
    else if (k === "fix") { if (this.said(P.askFix(who, this.val("fxfield", HPR.fields.map((q) => [q, ""] as [string, string])), f["fxwords"] ?? "", who), "wk_correction_note")) wipe("fxwords"); }
    else if (k === "lvyes") this.said(this.E.decideLeave(v, true, who));
    else if (k === "tick") this.said(P.tick(x, v as PlWhich, z, who));
    else if (k === "trok") this.said(P.answerTrial(v, "passed", who));
    else if (k === "do") {
      const why = f["why"] ?? "", r: WfRes = v === "bankno" ? P.answerBank(x, false, who, why) : v === "fixyes" ? P.answerFix(x, true, who, why, f["newname"] ?? "") : v === "fixno" ? P.answerFix(x, false, who, why) : v === "lvno" ? this.E.decideLeave(x, false, who, why) : v === "appeal" ? P.appeal(x, who, why) : P.answerTrial(x, v as PlAnswer, who, why, (f["trday"] ?? "").trim());
      if (this.said(r)) { this.open = ""; wipe("why", "newname", "trday"); }
    }
    else if (k === "own") { const days = /^\d{1,3}$/.test((f["stdays"] ?? "").trim()) ? +f["stdays"]! : (f["stdays"] ?? "").trim() ? -1 : 0; if (this.said(P.addOwnStep({ which: (f["stwhich"] ?? "joining") as PlWhich, text: f["sttext"] ?? "", who: (f["stwho"] ?? "hr") as PlWho, days, kinds: f["stkind"] ? [f["stkind"]] : [] }, who))) wipe("sttext", "stdays"); }
    else if (k === "noown") this.said(P.dropOwnStep(v, who));
    else if (k === "case") {
      const staff = P.onStaff(who), kind = f["cskind"] ?? "", allowed = staff ? ["grievance", "concern"] : ["discipline", "investigation"], opts = staff ? "" : this.cared()[0]?.[0] ?? "";
      if (this.said(P.openCase({ kind: (allowed.includes(kind) ? kind : allowed[0]!) as PlCaseKind, about: f["csabout"] || opts, words: f["cswords"] ?? "" }, who), "lr_ok_case")) wipe("cswords", "csabout");
    }
    else if (k === "move") { const step = P.casesFor(who).find((c) => c.id === v)?.step; if (this.said(P.moveCase(v, who, f["csnote"] ?? "", step === "meeting" || step === "appeal" ? ((f["csout"] || "upheld") as PlOutcome) : undefined))) wipe("csnote"); }
    else if (k === "named") this.said(P.name(v, f["cswho"] || "owner", who));
    else if (k === "doc") { if (this.said(P.addDoc({ person: this.val("dcwho", this.cared()), kind: f["dckind"] || HPH.expiry.kinds[0]!, until: (f["dcuntil"] ?? "").trim() }, who))) wipe("dcuntil"); }
    else if (k === "nodoc") this.said(P.dropDoc(v, who));
    return true;
  }
  /** The page to open next (from People to a record); the host takes it once. */
  private jump = "";
  takeJump(): string { const j = this.jump; this.jump = ""; return j; }
  input(key: string, value: string): boolean {
    if (key === "wk:lr:person") { this.person = value; this.open = ""; this.note = null; return true; }
    if (!key.startsWith("wk:lr:f:")) return false; this.f[key.slice(8)] = value; return true;
  }
}
