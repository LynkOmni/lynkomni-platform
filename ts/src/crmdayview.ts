/** LynkCRM's daily work on screen (claude/lynkomni-options-lynkcrm.md piece 1): one person's page, my day and the calendar, and the
 *  part that a customer's page and a person's page share: labels, what is missing, what was said and done, what comes next, files.
 *  Rules: ts/src/crmday.ts and crmlive.ts. Words crd_ (web/office). Acts of:crd:…, typing data-in of:crd:…. */
import type { LiveCRM } from "./crmlive.js";
import { CRM_CHANNELS, CRM_KINDS, CRM_LIFECYCLES } from "./crmlive.js";
import { CD_LIMITS, CD_REPEATS, CD_TYPES, LiveCrmDay } from "./crmday.js";
import type { CdRepeat, CdRes, CdTask } from "./crmday.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import { sniffType } from "./drivers.js";

type CrT = (k: string, v?: Record<string, string | number>) => string;
export interface CrdCtx { t: CrT; icon: (id: string) => string; today: () => string; crm: () => LiveCRM; who: () => string; people: () => string; staff: () => [string, string][]; langs: () => [string, string][]; locale: () => string; openAccount: (id: string) => void; sample: () => void; deal: (id: string, who: string) => boolean;
  /** Writing to and calling this person, and the buttons that do several steps (ts/src/crmreachview.ts). */
  reach?: { person: (id: string) => string; press: (rec: string) => string; note: () => string } }
export const CRD_PAGES = ["crm_person", "crm_day", "crm_month"] as const;
const crdEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CRD_MISS: Record<string, string> = { country: "gl_f_jurisdiction", address: "crl_f_address", industry: "crl_f_industry", territory: "gv_col_area", contact: "of_kind_contact", email: "of_field_email", phone: "crl_f_phone", title: "crl_f_title", lang: "crl_f_lang" };
const CRD_ACC = ["name", "address", "territory", "industry", "country"] as const;

export class CrdView {
  D: LiveCrmDay; person = ""; note: { ok: boolean; text: string } | null = null; private f: Record<string, string> = {}; private ym = ""; private all = false; private shown = ""; private jump: string | null = null; private g1: { rec: string; g: DataGrid } | null = null; private edits = 0;
  constructor(private c: CrdCtx) { this.D = new LiveCrmDay(c.crm(), c.today, c.deal); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private name = (id: string): string => this.c.staff().find(([k]) => k === id)?.[1] ?? id;
  private btn(act: string, word: string, cls = "secondary", v?: Record<string, string | number>, of = ""): string { return `<button class="${cls}" data-act="of:crd:${crdEsc(act)}"${of ? ` aria-label="${crdEsc(`${this.t(word, v)}: ${of}`)}"` : ""}>${crdEsc(this.t(word, v))}</button>`; }
  private field(key: string, label: string, hint: string, value = "", type = "text", mode = "text"): string { return `<label class="of-field" for="crd_${key}"><span>${crdEsc(this.t(label))}</span><input id="crd_${key}" type="${type}" data-in="of:crd:f:${key}" inputmode="${mode}" autocomplete="off" value="${crdEsc(this.f[key] ?? value)}" placeholder="${crdEsc(type === "date" ? hint : this.t("of_grid_eg", { x: hint }))}"></label>`; }
  private select(key: string, label: string, opts: readonly (readonly [string, string])[], value = ""): string { const now = this.f[key] ?? value; return `<label class="of-field" for="crd_${key}"><span>${crdEsc(this.t(label))}</span><select id="crd_${key}" data-in="of:crd:f:${key}">${opts.map(([v, w]) => `<option value="${crdEsc(v)}"${v === now ? " selected" : ""}>${crdEsc(w)}</option>`).join("")}</select></label>`; }
  private said(r: CdRes, done: string, v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(done, v) } : { ok: false, text: this.t(r.why!) }; return r.ok; }
  noteHtml(): string { return this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : ""; }
  private typeWord = (k: string): string => (CD_TYPES as readonly string[]).includes(k) ? this.t(`crd_t_${k}`) : k;
  private recName(rec: string): string { const C = this.c.crm(); return C.account(rec)?.name ?? C.contact(rec)?.name ?? rec; }
  private repeatWord(r: CdRepeat): string { return r.n === 1 ? this.every(r.unit) : r.unit === "day" ? this.t("ivc_every_n", { n: r.n }) : `${this.every(r.unit)} × ${r.n}`; }
  /** True when a person reports, directly or through others, to the boss given: such a person is never offered as that boss's own boss. */
  private under(id: string, boss: string): boolean { const C = this.c.crm(), seen = new Set<string>(); for (let at = C.contact(id)?.reports_to; at && !seen.has(at); at = C.contact(at)?.reports_to) { if (at === boss) return true; seen.add(at); } return false; }
  private every(u: CdRepeat["unit"]): string { return this.t(u === "day" ? "fw_often_day" : `ivc_e_${u}`); }
  private repeats(): [string, string][] { return [["", this.t("crd_once")], ...CD_REPEATS.map((u) => [u, this.every(u)] as [string, string])]; }

  // ---- the part a customer and a person share ------------------------------------------------------------------------------------
  sections(rec: string, recs: readonly string[] = [rec]): string {
    const D = this.D, who = this.c.who(), L = D.labelsOf(rec), miss = D.missing(rec), E = D.about(recs, { type: this.f["w_type"] ?? "", words: this.f["w_words"] ?? "" }), many = D.about(recs).length > 0, T = D.open({ recs }), F = D.filesOf(rec); D.looked(rec, who);
    const kinds: [string, string][] = [...CD_TYPES, ...D.kinds].map((k) => [k, this.typeWord(k)]);
    return `<div class="acl-acts">${this.btn(`follow:${rec}`, D.following(rec, who) ? "crd_unfollow" : "crd_follow")}</div>${this.c.reach?.press(rec) ?? ""}${L.length ? `<p class="crd-labels">${L.map((x) => `<span class="of-tag"><bdi>${crdEsc(x)}</bdi></span>`).join(" ")}</p>` : ""}
      ${miss.length ? `<p class="note">${crdEsc(this.t("crd_missing", { list: miss.map((k) => this.t(CRD_MISS[k]!)).join(", ") }))}</p>` : ""}
      <h2>${crdEsc(this.t("crd_next"))}</h2>${T.length ? this.taskList(T, false) : `<p class="note">${crdEsc(this.t("crd_no_tasks"))}</p>`}${this.taskForm(rec)}
      <h2>${crdEsc(this.t("crd_done_said"))}</h2><section class="of-form ivc-grid" aria-label="${crdEsc(this.t("crd_write"))}">${this.select("n_type", "crl_f_kind", kinds, "note")}${this.field("n_day", "of_col_date", this.t("of_hint_date"), this.c.today(), "date")}
        <label class="of-field" for="crd_n_text"><span>${crdEsc(this.t("crd_what"))}</span><textarea id="crd_n_text" rows="3" maxlength="${CD_LIMITS.text}" data-draft="crm-note-${crdEsc(rec)}" data-in="of:crd:f:n_text" placeholder="${crdEsc(this.t("of_grid_eg", { x: this.t("crd_eg_note") }))}">${crdEsc(this.f["n_text"] ?? "")}</textarea></label><div class="acl-acts">${this.btn(`write:${rec}`, "acl_save", "primary")}</div></section>
      ${many ? `<section class="of-form ivc-grid" aria-label="${crdEsc(this.t("tc_find"))}">${this.select("w_type", "crl_f_kind", [["", this.t("of_filter_all")], ...kinds])}<label class="of-field" for="crd_w_words"><span>${crdEsc(this.t("tc_find"))}</span><input id="crd_w_words" type="search" data-recents="crm-notes" data-in="of:crd:f:w_words" value="${crdEsc(this.f["w_words"] ?? "")}" placeholder="${crdEsc(this.t("of_grid_eg", { x: this.t("crd_eg_find") }))}"></label></section>` : ""}
      ${E.length ? `<ul class="rows crd-said">${E.map((e) => this.f[`e_${e.id}`] !== undefined ? `<li><label class="of-field" for="crd_e_${e.id}"><span>${crdEsc(this.t("crd_what"))}</span><textarea id="crd_e_${e.id}" rows="3" maxlength="${CD_LIMITS.text}" data-draft="crm-entry-${e.id}" data-in="of:crd:f:e_${e.id}" placeholder="${crdEsc(this.t("of_grid_eg", { x: this.t("crd_eg_note") }))}">${crdEsc(this.f[`e_${e.id}`]!)}</textarea></label><div class="acl-acts">${this.btn(`rewrite:${e.id}`, "acl_save", "primary")}${this.btn(`leave:${e.id}`, "of_cancel", "link")}</div></li>`
        : `<li><span class="note">${crdEsc([e.pinned ? this.t("crd_pinned") : "", this.typeWord(e.type), e.day, this.name(e.by), recs.length > 1 && e.rec !== rec ? this.recName(e.rec) : "", e.changed ? this.t("crd_changed", { date: e.changed }) : ""].filter(Boolean).join(" · "))}</span>${e.text.split("\n").map((x) => `<p><bdi>${crdEsc(x)}</bdi></p>`).join("")}<div class="acl-acts">${this.btn(`pin:${e.id}`, e.pinned ? "crd_unpin" : "crd_pin", "link")}${e.by === who ? this.btn(`edit:${e.id}`, "bu_change", "link") : ""}${this.btn(`gone:${e.id}`, "of_grid_remove_short", "link")}</div></li>`).join("")}</ul>` : `<p class="note">${crdEsc(this.t(many ? "ivc_nothing" : "crd_nothing"))}</p>`}
      <h2>${crdEsc(this.t("ct_files"))}</h2><section class="of-form" aria-label="${crdEsc(this.t("ct_files"))}"><label class="of-field" for="crdFile"><span>${crdEsc(this.t("gl_f_file"))}</span><input id="crdFile" type="file" data-file="of:crd:file:${crdEsc(rec)}"></label>${F.length ? `<ul class="rows">${F.map((x) => `<li>${uploadHtml(x.name, 100, "queued", this.t)}<span class="note">${crdEsc(`${this.t("acl_doc_size", { n: Math.max(1, Math.round(x.size / 1024)) })} · ${this.name(x.by)} · ${x.at}`)}</span> ${this.btn(`unfile:${rec}:${encodeURIComponent(x.name)}`, "of_grid_remove_short", "link", undefined, x.name)}</li>`).join("")}</ul>` : ""}</section>
      <h2>${crdEsc(this.t("tc_pk_labels"))}</h2><section class="of-form" aria-label="${crdEsc(this.t("tc_pk_labels"))}">${this.field("labels", "crd_labels_how", this.t("crd_eg_labels"), L.join(", "))}${D.allLabels().length ? `<p class="note">${crdEsc(D.allLabels().join(" · "))}</p>` : ""}<div class="acl-acts">${this.btn(`labels:${rec}`, "acl_save")}</div></section>`;
  }
  private taskForm(rec: string | null): string {
    return `<details class="of-form"${this.f["t_text"] ? " open" : ""}><summary>${crdEsc(this.t("crd_add_task"))}</summary><section class="ivc-grid crd-task">${this.field("t_text", "crd_what", this.t("crd_eg_task"))}${this.field("t_due", "of_col_date", this.t("of_hint_date"), this.c.today(), "date")}${this.field("t_time", "dr_f_time", "09:30", "", "time")}${this.select("t_owner", "gl_f_owner", this.c.staff(), this.c.who())}
      ${this.select("t_rep", "gl_f_every", this.repeats())}${this.field("t_n", "crd_every_n", "2", "1", "text", "numeric")}${this.field("t_remind", "crd_remind", "1", "", "text", "numeric")}<div class="acl-acts">${this.btn(`task:${rec ?? ""}`, "acl_save", "primary")}</div></section></details>`;
  }
  private taskList(L: readonly CdTask[], where = true): string {
    const d = this.c.today();
    return `<ul class="rows crd-tasks">${L.map((x) => `<li><span><strong><bdi>${crdEsc(x.text)}</bdi></strong> <span class="note">${crdEsc([`${x.due}${x.time ? ` ${x.time}` : ""}`, this.name(x.owner), x.repeat ? this.repeatWord(x.repeat) : "", x.remind !== null ? this.t("crd_reminds", { n: x.remind }) : ""].filter(Boolean).join(" · "))}</span>${x.due < d ? ` <span class="of-tag">${crdEsc(this.t("of_case_late"))}</span>` : ""}</span>
      <span class="acl-acts">${where && x.rec ? `<button class="link" data-act="of:crd:to:${crdEsc(x.rec)}"><bdi>${crdEsc(this.recName(x.rec))}</bdi></button>` : ""}${this.btn(`finish:${x.id}`, "of_done", "secondary", undefined, x.text)}${this.btn(`later:${x.id}`, "crd_tomorrow", "link", undefined, x.text)}${this.btn(`drop:${x.id}`, "of_grid_remove_short", "link", undefined, x.text)}</span></li>`).join("")}</ul>`;
  }
  /** Every detail of a company can be changed after it was added. */
  accountForm(id: string): string {
    const C = this.c.crm(), a = C.account(id)!, hint: Record<typeof CRD_ACC[number], string> = { name: "crl_hint_company", address: "crl_hint_address", territory: "crl_hint_territory", industry: "crl_hint_industry", country: "" };
    return `<details class="of-form"${this.edits ? " open" : ""}><summary>${crdEsc(this.t("crd_change_company"))}</summary><section class="ivc-grid">${CRD_ACC.map((k) => this.field(`a_${k}`, CRD_MISS[k] ?? "crl_f_name", hint[k] ? this.t(hint[k]) : a.country || "DE", a[k])).join("")}${this.select("a_kind", "crl_f_kind", CRM_KINDS.map((k) => [k, this.t(`crl_kind_${k}`)]), a.kind)}${this.select("a_lifecycle", "crl_f_lifecycle", CRM_LIFECYCLES.map((k) => [k, this.t(`crl_life_${k}`)]), a.lifecycle)}
      ${this.select("a_parent", "crl_f_parent", [["", this.t("gl_none")], ...C.liveAccounts().filter((x) => x.id !== id).sort((x, y) => x.name.localeCompare(y.name)).map((x) => [x.id, x.name] as [string, string])], a.parent ?? "")}<div class="acl-acts">${this.btn(`saveacc:${id}`, "acl_save", "primary")}${this.btn(`copy:${id}`, "crd_copy")}</div></section></details>`;
  }

  // ---- pages -----------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    if (page !== this.shown) { if (this.shown) this.note = null; this.shown = page; this.f = {}; }
    const top = `<h1>${crdEsc(this.t(`of_page_${page}`))}</h1>${this.c.people()}${this.noteHtml()}${this.c.reach?.note() ?? ""}`; return page === "crm_person" ? this.onePerson(top) : page === "crm_day" ? this.day(top) : this.month(top);
  }
  private empty(): string { return `<div class="of-empty"><p>${crdEsc(this.t("crl_empty"))}</p><div class="acl-acts"><button class="primary" data-act="of:crm:go:crm_contacts">${crdEsc(this.t("crl_add_contacts"))}</button>${this.btn("sample", "crl_load_sample")}</div></div>`; }
  private grid(id: string): DataGrid {
    if (this.g1?.rec === id) return this.g1.g; const c = this.c.crm().contact(id)!, g = new DataGrid("crd1", [{ key: "name", label: "crl_f_name", kind: "text", hint: "crl_hint_person" }, { key: "email", label: "crl_f_email", kind: "text", format: "email" }, { key: "phone", label: "crl_f_phone", kind: "text", format: "phone" }, { key: "title", label: "crl_f_title", kind: "text", hint: "crl_hint_title" }], 1);
    g.one = true; g.rows = [{ name: c.name, email: c.email, phone: c.phone, title: c.title }]; this.g1 = { rec: id, g }; return g;
  }
  private onePerson(top: string): string {
    const C = this.c.crm(), all = C.liveContacts().sort((a, b) => a.name.localeCompare(b.name)); if (!all.length) return `${top}${this.empty()}`;
    const c = C.contact(this.person) ?? all[0]!; this.person = c.id; const g = this.grid(c.id);
    const at = c.accounts.map((x) => ({ a: C.account(x.account), role: x.role })).filter((x) => x.a), say = (["email", "phone", "chat", "post"] as const).map((k) => `<li><span>${crdEsc(this.t(`crd_ch_${k}`))}</span><span class="acl-acts"><span class="of-tag">${crdEsc(this.t(C.mayContact(c.id, k) ? "crd_yes" : "crd_no_yes"))}</span>${this.btn(`consent:${k}:${C.mayContact(c.id, k) ? 0 : 1}`, C.mayContact(c.id, k) ? "crd_said_no" : "crd_said_yes", "link", undefined, this.t(`crd_ch_${k}`))}</span></li>`).join("");
    return `${top}${this.select("person", "pl_f_person", all.map((x) => [x.id, x.accounts[0] ? `${x.name} · ${C.account(x.accounts[0].account)?.name ?? ""}` : x.name]), c.id)}
      ${at.length ? `<ul class="rows">${at.map((x) => `<li><button class="link" data-act="of:crd:to:${crdEsc(x.a!.id)}"><bdi>${crdEsc(x.a!.name)}</bdi></button>${x.role ? `<span class="note"><bdi>${crdEsc(x.role)}</bdi></span>` : ""}</li>`).join("")}</ul>` : ""}
      <h2>${crdEsc(this.t("crd_details"))}</h2>${g.html(this.t, crdEsc, "of:crd:grid")}<section class="of-form ivc-grid" aria-label="${crdEsc(this.t("crd_details"))}">${this.select("c_lang", "crl_f_lang", [["", this.t("gl_none")], ...this.c.langs()], c.lang)}${this.select("c_channel", "crd_best", CRM_CHANNELS.map((k) => [k, this.t(`crd_ch_${k}`)]), c.channel)}${this.field("c_tz", "crl_f_tz", "Africa/Kigali", c.tz)}
        ${this.select("c_boss", "pl_f_reports", [["", this.t("gl_none")], ...all.filter((x) => x.id !== c.id && !this.under(x.id, c.id) && x.accounts.some((y) => c.accounts.some((z) => z.account === y.account))).map((x) => [x.id, x.name] as [string, string])], c.reports_to ?? "")}<div class="acl-acts">${this.btn("saveperson", "acl_save", "primary")}</div></section>
      <h2>${crdEsc(this.t("crd_may"))}</h2><p class="note">${crdEsc(this.t("crd_may_how"))}</p><ul class="rows">${say}</ul>${this.c.reach?.person(c.id) ?? ""}${this.sections(c.id)}`;
  }
  private day(top: string): string {
    const who = this.c.who(), M = this.D.mine(who), N = this.D.news(who), part = (word: string, L: readonly CdTask[]): string => L.length ? `<h2>${crdEsc(this.t(word))} (${L.length})</h2>${this.taskList(L)}` : "";
    const lead = this.c.crm().people.find((p) => p.id === who)?.role !== "staff";
    return `${top}${M.soon.length ? noticeHtml(this.t, { level: "info", text: this.t("crd_soon", { list: M.soon.map((x) => `${x.text} (${x.due})`).join(", ") }) }) : ""}${part("of_case_late", M.late)}${part("dp_today", M.today)}${part("crd_week", M.next)}
      ${M.late.length + M.today.length + M.next.length ? "" : `<div class="of-empty"><p>${crdEsc(this.t("crd_free"))}</p></div>`}${this.taskForm(null)}
      ${N.length ? `<h2>${crdEsc(this.t("crd_news"))}</h2><ul class="rows">${N.map((x) => `<li><button class="link" data-act="of:crd:to:${crdEsc(x.rec)}"><bdi>${crdEsc(this.recName(x.rec))}</bdi></button><span class="note">${crdEsc(`${this.t("crd_changes", { n: x.n })} · ${x.last}`)}</span></li>`).join("")}</ul>` : ""}
      ${lead ? `<details class="of-form"><summary>${crdEsc(this.t("crd_hand_over"))}</summary><section class="ivc-grid">${this.select("h_from", "acl_f_from", this.c.staff(), who)}${this.select("h_to", "acl_f_to", this.c.staff())}<div class="acl-acts">${this.btn("hand", "crd_hand_over", "primary")}</div></section></details>
      <details class="of-form"><summary>${crdEsc(this.t("crd_kinds"))}</summary>${this.field("kinds", "crd_labels_how", this.t("crd_eg_kinds"), this.D.kinds.join(", "))}<div class="acl-acts">${this.btn("kinds", "acl_save")}</div></details>` : ""}`;
  }
  private first(): number { try { const x = new Intl.Locale(this.c.locale()) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }; return (x.getWeekInfo?.() ?? x.weekInfo ?? { firstDay: 1 }).firstDay % 7; } catch { return 1; } }
  private month(top: string): string {
    const ym = this.ym || (this.ym = this.c.today().slice(0, 7)), lang = this.c.locale().replace(/^xx.*/, "en"), M = this.D.month(ym, this.first(), this.all ? undefined : this.c.who()), fmt = (o: Intl.DateTimeFormatOptions, day: string): string => new Intl.DateTimeFormat(lang, { ...o, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
    return `${top}<div class="pk-chips" role="group" aria-label="${crdEsc(this.t("of_page_crm_month"))}"><button class="pk-chip" aria-pressed="${!this.all}" data-act="of:crd:whose:mine">${crdEsc(this.t("crd_mine"))}</button><button class="pk-chip" aria-pressed="${this.all}" data-act="of:crd:whose:all">${crdEsc(this.t("sd_aud_public"))}</button></div>
      <div class="acl-acts">${this.btn("month:-1", "crd_before")}<h2 class="crd-ym">${crdEsc(fmt({ month: "long", year: "numeric" }, `${ym}-01`))}</h2>${this.btn("month:1", "crd_after")}</div>
      <table class="crd-cal"><thead><tr>${M.slice(0, 7).map((x) => `<th scope="col">${crdEsc(fmt({ weekday: "short" }, x.day))}</th>`).join("")}</tr></thead><tbody>${Array.from({ length: M.length / 7 }, (_, w) => `<tr>${M.slice(w * 7, w * 7 + 7).map((x) => `<td class="${x.inMonth ? "" : "out"}${x.day === this.c.today() ? " now" : ""}${x.tasks.length ? "" : " free"}"><span class="crd-d"><span class="crd-long">${crdEsc(fmt({ weekday: "long" }, x.day))} </span>${crdEsc(fmt({ day: "numeric" }, x.day))}</span>${x.tasks.map((k) => `<button class="link" data-act="of:crd:${k.rec ? `to:${crdEsc(k.rec)}` : "myday"}"><bdi>${crdEsc(`${k.time ? `${k.time} ` : ""}${k.text}`)}</bdi></button>`).join("")}</td>`).join("")}</tr>`).join("")}</tbody></table>${M.some((x) => x.tasks.length) ? "" : `<p class="note">${crdEsc(this.t("crd_no_tasks"))}</p>`}${this.taskForm(null)}`;
  }

  // ---- acting ----------------------------------------------------------------------------------------------------------------------
  private saveFields(edit: (k: string, v: string) => { ok: boolean; why?: string }, L: readonly [string, string | undefined][]): boolean { for (const [k, v] of L) if (v !== undefined) { const r = edit(k, v); if (!r.ok) { this.note = { ok: false, text: this.t(r.why ?? "crl_why_missing") }; return false; } } this.note = { ok: true, text: this.t("acl_ok_kept") }; return true; }
  private clear(pre: string): void { for (const k of Object.keys(this.f)) if (k.startsWith(pre)) delete this.f[k]; }
  act(a: string): boolean {
    if (!a.startsWith("of:crd:")) return false; const p = a.split(":"), k = p[2] ?? "", v = p[3] ?? "", w = p[4] ?? "", D = this.D, C = this.c.crm(), who = this.c.who(), n = Number(v); if (k !== "grid") this.note = null;
    if (k === "grid") this.g1?.g.act(p.slice(3).join(":"));
    else if (k === "sample") this.c.sample();
    else if (k === "to") { if (C.account(v)) { this.c.openAccount(v); this.jump = "crm_list"; } else if (C.contact(v)) { this.show(v); } }
    else if (k === "myday") this.jump = "crm_day";
    else if (k === "follow") this.said(D.follow(v, who), D.following(v, who) ? "crd_ok_follow" : "crd_ok_unfollow");
    else if (k === "write") { if (this.said(D.write({ rec: v, type: this.f["n_type"] ?? "note", text: this.f["n_text"] ?? "", day: this.f["n_day"] ?? "" }, who), "acl_ok_kept")) this.clear("n_"); }
    else if (k === "edit") { const e = D.entries.find((x) => x.id === n); if (e) this.f[`e_${n}`] = e.text; }
    else if (k === "leave") delete this.f[`e_${n}`];
    else if (k === "rewrite") { if (this.said(D.rewrite(n, this.f[`e_${n}`] ?? "", who), "acl_ok_kept")) delete this.f[`e_${n}`]; }
    else if (k === "pin") D.pin(n, who);
    else if (k === "gone") this.said(D.remove(n, who), "gl_ok_removed");
    else if (k === "task") {
      const every = Number(this.f["t_n"] ?? "1"), rem = (this.f["t_remind"] ?? "").trim();
      if (this.said(D.addTask({ rec: v || null, text: this.f["t_text"] ?? "", due: this.f["t_due"] ?? this.c.today(), time: this.f["t_time"] ?? "", owner: this.f["t_owner"] ?? who, repeat: this.f["t_rep"] ? { unit: this.f["t_rep"] as CdRepeat["unit"], n: every } : null, remind: rem === "" ? null : /^\d{1,3}$/.test(rem) ? Number(rem) : -1 }, who), "acl_ok_kept")) this.clear("t_");
    }
    else if (k === "finish") { const r = D.finish(n, who); this.note = r.ok ? { ok: true, text: r.next ? this.t("crd_ok_again", { date: r.next }) : this.t("of_done") } : { ok: false, text: this.t(r.why!) }; }
    else if (k === "later") { const x = new Date(Date.parse(`${this.c.today()}T00:00:00Z`) + 864e5).toISOString().slice(0, 10); this.said(D.changeTask(n, { due: x }, who), "crd_ok_moved", { date: x }); }
    else if (k === "drop") this.said(D.dropTask(n, who), "gl_ok_removed");
    else if (k === "unfile") this.said(D.dropFile(v, decodeURIComponent(w), who), "gl_ok_removed");
    else if (k === "labels") { if (this.said(D.setLabels(v, (this.f["labels"] ?? D.labelsOf(v).join(",")).split(/[,،、，]/), who), "acl_ok_kept")) delete this.f["labels"]; }
    else if (k === "kinds") { if (this.said(D.setKinds((this.f["kinds"] ?? D.kinds.join(",")).split(/[,،、，]/), who), "acl_ok_kept")) delete this.f["kinds"]; }
    else if (k === "hand") { const r = D.giveAll(this.f["h_from"] ?? who, this.f["h_to"] ?? this.c.staff()[0]![0], who); this.said(r, "crd_ok_hand", { n: r.id ?? 0 }); }
    else if (k === "saveacc") { this.edits = 1; if (this.saveFields((x, y) => C.editAccount(v, x as "name", y, who), [...CRD_ACC, "kind", "lifecycle", "parent"].map((x) => [x, x === "country" ? this.f[`a_${x}`]?.trim().toUpperCase() : this.f[`a_${x}`]] as [string, string | undefined]))) { this.clear("a_"); this.edits = 0; } }
    else if (k === "copy") { const x = C.account(v)!, r = C.addAccount({ name: this.t("crd_copy_of", { name: x.name }), kind: x.kind, parent: x.parent, country: x.country, address: x.address, territory: x.territory, industry: x.industry, lifecycle: x.lifecycle }, who); this.note = r.ok ? { ok: true, text: this.t("acl_ok_kept") } : { ok: false, text: this.t(r.why!) }; if (r.ok) { this.c.openAccount(r.id!); this.edits = 1; } }
    else if (k === "saveperson") {
      const c = C.contact(this.person), r = c ? this.grid(c.id).rows[0]! : {}; if (!c) return true;
      if (this.saveFields((x, y) => C.editContact(c.id, x as "name", y, who), [["name", r["name"]], ["email", r["email"]], ["phone", r["phone"]], ["title", r["title"]], ["lang", this.f["c_lang"]], ["channel", this.f["c_channel"]], ["tz", this.f["c_tz"]]])) { const boss = this.f["c_boss"]; if (boss !== undefined) c.reports_to = boss || null; this.clear("c_"); this.g1 = null; }
    }
    else if (k === "consent") { const r = C.consent(this.person, v, w === "1", who); this.note = r.ok ? { ok: true, text: this.t("acl_ok_kept") } : { ok: false, text: this.t(r.why ?? "crl_why_missing") }; }
    else if (k === "whose") this.all = v === "all";
    else if (k === "month") { const [y, m] = this.ym.split("-").map(Number) as [number, number], d = new Date(Date.UTC(y, m - 1 + n, 1)); this.ym = d.toISOString().slice(0, 7); }
    return true;
  }
  show(id: string): void { this.person = id; this.g1 = null; this.f = {}; this.jump = "crm_person"; }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:crd:")) return false; const r = key.slice(7);
    if (r.startsWith("grid:")) this.g1?.g.input(r.slice(5), value); else if (r === "f:person") { this.person = value; this.g1 = null; this.f = {}; this.note = null; } else if (r.startsWith("f:")) this.f[r.slice(2)] = value; return true;
  }
  fileIn(key: string, bytes: Uint8Array, name: string): boolean { if (!key.startsWith("of:crd:file:")) return false; this.said(this.D.keepFile(key.slice(12), { name, size: bytes.length, program: sniffType(bytes) === "program" }, this.c.who()), "acl_ok_kept"); return true; }
}
