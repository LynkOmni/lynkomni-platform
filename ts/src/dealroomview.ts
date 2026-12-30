/** LynkCRM's deal room on screen (enterprise step 11; catalog/crm.v1.json deal_room; Johnny's CRM-03B): inside a deal, the team's
 *  notes with mentions, tasks, meetings and emails; and the page My deal work, with a person's messages, their tasks and their own
 *  email and calendar connections. Drawn only here from ts/src/dealroomlive.ts, on the deals of ts/src/pipeview.ts. Words live in
 *  web/office (prefix dr_). The host binds data-act (of:dr:...) and data-in (of:dr:...). */
import { LiveDealRoom, SandboxMailCalendar } from "./dealroomlive.js";
import type { DrItem, DrRes, DrScope, DrTask } from "./dealroomlive.js";
import type { PipeView } from "./pipeview.js";
import type { Deal } from "./deallive.js";
import { ACC_PEOPLE } from "./accview.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";

export interface DrCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; today: string; pipe: () => PipeView; /** An email and calendar provider is signed. */ signed?: () => boolean }
export const DR_PAGES = ["crm_mywork"] as const;
const DR_STATE: Record<string, string> = { none: "dr_st_none", asked: "dr_st_asked", live: "dr_st_live", refused: "sa_refused", ended: "iv_sub_ended" };
const drEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const drPad = (n: number): string => String(n).padStart(2, "0");

export class DrView {
  note: { ok: boolean; text: string } | null = null; jump: string | null = null; sampleOn = false;
  private f: Record<string, string> = {}; private tg = new DataGrid("drt", [], 0); private E: LiveDealRoom | null = null; private door = new SandboxMailCalendar(); private tick = 0;
  constructor(private c: DrCtx) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private get P(): PipeView { return this.c.pipe(); }
  private get who(): string { return this.P.who; }
  get X(): LiveDealRoom { return this.E ??= new LiveDealRoom(this.P.deals, this.door, () => `${this.c.today}T08:${drPad(this.tick++ % 60)}Z`, () => this.sampleOn || !!this.c.signed?.()); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:dr:${drEsc(act)}">${drEsc(this.t(word))}</button>`; }
  private acts(list: string[]): string { return list.length ? `<div class="acl-acts">${list.join("")}</div>` : ""; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${drEsc(this.t(label))}</span><input id="${id}" data-in="of:dr:f:${key}" inputmode="${mode}" autocomplete="off" value="${drEsc(this.f[key] ?? "")}" placeholder="${drEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""; this.f[key] = v;
    return `<label class="of-field" for="${id}"><span>${drEsc(this.t(label))}</span><select id="${id}" data-in="of:dr:f:${key}">${opts.map(([a, b]) => `<option value="${drEsc(a)}"${a === v ? " selected" : ""}>${drEsc(b)}</option>`).join("")}</select></label>`;
  }
  private ticks(legend: string, prefix: string, opts: readonly [string, string][]): string {
    return `<p class="note">${drEsc(this.t(legend))}</p>${opts.map(([id, name], i) => `<label class="gw-tick" for="${prefix}${i}"><input type="checkbox" id="${prefix}${i}" data-act="of:dr:tick:${prefix}:${drEsc(id)}"${this.on.has(`${prefix}:${id}`) ? " checked" : ""}><span>${drEsc(name)}</span></label>`).join("")}`;
  }
  private on = new Set<string>();
  private ticked(prefix: string): string[] { return [...this.on].filter((k) => k.startsWith(`${prefix}:`)).map((k) => k.slice(prefix.length + 1)); }
  private untick(prefix: string): void { for (const k of [...this.on]) if (k.startsWith(`${prefix}:`)) this.on.delete(k); }
  private table(head: string[], rows: string[][]): string {
    return `<div class="dg-wrap${head.length > 3 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${drEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${drEsc(this.t(head[i] ?? ""))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private name(id: string): string { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
  private team(d: Deal): [string, string][] { return d.team.map((m) => [m.who, this.name(m.who)] as [string, string]); }
  private contacts(ids: readonly string[]): string { return ids.map((i) => this.P.deals.crm.contact(i)?.name ?? "").filter(Boolean).join(", "); }
  /** A stored time (UTC) in the time of the device it is read on. */
  private when(at: string): string { const d = new Date(at.replace(/Z$/, ":00Z")); return `<bdi class="of-nowrap">${d.getFullYear()}-${drPad(d.getMonth() + 1)}-${drPad(d.getDate())} ${drPad(d.getHours())}:${drPad(d.getMinutes())}</bdi>`; }
  private notice(): string { return this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : ""; }
  private grid(d: Deal): DataGrid {
    const cols: GridCol[] = [{ key: "text", label: "ag_case_task", kind: "text", hint: "pl_hint_step" }, { key: "owner", label: "gl_f_owner", kind: "choice", options: this.team(d) }, { key: "due", label: "iv_col_due", kind: "date", hint: "of_hint_date" }];
    const g = new DataGrid("drt", cols, 0); g.rows = this.tg.rows.length ? this.tg.rows : [Object.fromEntries(cols.map((c) => [c.key, ""]))]; (g as unknown as { pasted: string }).pasted = (this.tg as unknown as { pasted: string }).pasted ?? ""; this.tg = g; return g;
  }
  private taskRow(x: DrTask, deal: string): string[] {
    const mine = x.owner === this.who || x.by === this.who || this.P.deals.byId(x.deal)?.owner === this.who;
    return [`${drEsc(x.text)}${deal ? `<br><span class="note">${drEsc(deal)}</span>` : ""}`, drEsc(this.name(x.owner)), `<bdi class="of-nowrap">${drEsc(x.due)}</bdi>${this.X.late(x) ? `<br><strong>${drEsc(this.t("dl_overdue"))}</strong>` : ""}`,
      x.done ? drEsc(this.t("dl_done_on", { date: x.done })) : mine ? this.btn(`done:${x.id}`, "pl_mark_done") : ""];
  }

  /** The room inside an open deal: notes, tasks, meetings and emails. */
  room(d: Deal): string {
    const v = this.X.view(d.id, this.who); if (!v) return "";
    const others = this.team(d).filter(([id]) => id !== this.who), open = v.tasks.filter((x) => !x.done), cs = this.P.deals.crm.contactsAt(d.account);
    const notes = v.notes.map((n) => `<li class="crl-row"><span>${n.back ? `<em>${drEsc(this.t("bu_run_withdrawn"))}</em>` : drEsc(n.text)}${n.mentions.length ? `<br><span class="note">${drEsc(`${this.t("fb_col_mentions")}: ${n.mentions.map((m) => this.name(m)).join(", ")}`)}</span>` : ""}</span><span class="note">${drEsc(this.name(n.by))} · ${this.when(n.at)}${n.by === this.who && !n.back ? ` ${this.btn(`back:${n.id}`, "acl_unmatch", "link")}` : ""}</span></li>`).join("");
    const items = v.items.map((x: DrItem) => [`${drEsc(x.subject)}<br><span class="note">${drEsc(this.t(x.kind === "email" ? "of_field_email" : "dr_meeting"))}${x.cancelled ? ` · ${drEsc(this.t("so_o_cancelled"))}` : ""}</span>`, this.when(x.at), drEsc(this.contacts(x.contacts)), x.via.includes(this.who) ? this.btn(`takeout:${x.id}`, "gl_remove", "link") : drEsc(this.name(x.via[0]!))]);
    return `<h2>${drEsc(this.t("dr_room"))}</h2>${this.notice()}<p class="note">${drEsc(this.t("dr_room_rule"))}</p>
      <h3>${drEsc(this.t("sd_vf_notes"))}</h3>${notes ? `<ul class="rows">${notes}</ul>` : `<p class="note">${drEsc(this.t("so_none"))}</p>`}
      <section class="of-form"><label class="of-field" for="drNote"><span>${drEsc(this.t("acl_f_note"))}</span><textarea id="drNote" class="of-note" rows="3" data-draft data-in="of:dr:f:note" autocomplete="off" placeholder="${drEsc(this.t("of_grid_eg", { x: this.t("dr_hint_note") }))}">${drEsc(this.f["note"] ?? "")}</textarea></label>
        ${others.length ? this.ticks("dr_f_mention", "drm", others) : ""}${this.acts([this.btn("note", "dr_add_note", "primary")])}</section>
      <h3>${drEsc(this.t("dr_tasks"))}</h3>${v.tasks.length ? this.table(["ag_case_task", "gl_f_owner", "iv_col_due", "of_col_state"], v.tasks.map((x) => this.taskRow(x, ""))) : `<p class="note">${drEsc(this.t("so_none"))}</p>`}
      <section class="of-form">${this.grid(d).html(this.c.t, drEsc, "of:dr:grid")}${this.acts([this.btn("tasks", "crl_check_add", "primary")])}</section>
      ${open.length && others.length ? `<section class="of-form"><div class="acl-form">${this.select("drGT", "gtask", "ag_case_task", open.map((x) => [x.id, x.text] as [string, string]))}${this.select("drGW", "gwho", "pl_f_person", this.team(d))}</div>${this.acts([this.btn("give", "cc_transfer")])}</section>` : ""}
      <h3>${drEsc(this.t("dr_items"))}</h3>${items.length ? this.table(["of_col_what", "gl_col_when", "pt_col_with", "of_col_action"], items) : `<p class="note">${drEsc(this.t("so_none"))}</p>`}
      <section class="of-form"><h4>${drEsc(this.t("dr_plan"))}</h4><div class="acl-form">${this.field("drMT", "mtitle", "ct_f_title", "dr_hint_meeting")}${this.field("drMD", "mday", "of_col_date", "of_hint_date", "numeric")}${this.field("drMH", "mtime", "dr_f_time", "dr_hint_time", "numeric")}${this.field("drMM", "mmin", "dr_f_minutes", "so_hint_terms", "numeric")}</div>
        ${cs.length ? this.ticks("pt_col_with", "drc", cs.map((c) => [c.id, c.name] as [string, string])) : ""}<p class="note">${drEsc(this.t("dr_plan_rule"))}</p>${this.acts([this.btn("plan", "dr_plan", "primary")])}</section>
      ${others.filter(([id]) => id !== d.owner).length ? `<section class="of-form"><div class="acl-form">${this.select("drOut", "outwho", "pl_f_person", others.filter(([id]) => id !== d.owner))}</div>${this.acts([this.btn("out", "dr_leave_team")])}</section>` : ""}
      ${this.acts([this.btn("go:crm_mywork", "of_page_crm_mywork")])}`;
  }

  /** My deal work: messages, tasks, connections and what waits for the person's choice. */
  draw(page: string): string {
    const X = this.X, who = this.who, dealName = (id: string): string => this.P.deals.byId(id)?.name ?? "";
    const top = `<h1>${drEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${drEsc(this.t("dr_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="drWho"><span>${drEsc(this.t("acl_working_as"))}</span><select id="drWho" data-in="of:dr:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === who ? " selected" : ""}>${drEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${this.notice()}`;
    const al = X.alertsFor(who).map((a) => [`${drEsc(this.t(a.message === "deal_mention" ? "dr_mentioned" : "dr_task_given"))}<br><span class="note">${this.when(a.at)}</span>`, `<button class="link" data-act="of:dr:open:${drEsc(a.id)}">${drEsc(dealName(a.deal))}</button>`, a.read ? drEsc(this.t("dr_read")) : `<strong>${drEsc(this.t("dr_new"))}</strong>`]);
    const tasks = X.mine(who).map((x) => this.taskRow(x, dealName(x.deal)));
    const conn = (["calendar", "email"] as const).map((s) => {
      const c = X.conn(who, s), st = c?.state ?? "none", a: string[] = [];
      if (st === "asked" && this.sampleOn) a.push(this.btn(`yes:${c!.id}`, "dr_sample_yes"));
      if (st === "none" || st === "ended" || st === "refused") a.push(this.btn(`ask:${s}`, "dr_connect", "primary")); else a.push(this.btn(`end:${s}`, "dr_end", "link"));
      return [drEsc(this.t(s === "email" ? "of_field_email" : "dr_calendar")), drEsc(this.t(DR_STATE[st]!)), X.available() ? `<span class="acl-acts">${a.join("")}</span>` : ""];
    });
    const links = `<h2>${drEsc(this.t("dr_connections"))}</h2><p class="note">${drEsc(this.t("dr_consent_rule"))}</p>${this.table(["of_col_what", "of_col_state", "of_col_action"], conn)}`;
    if (!this.P.deals.deals.length) return `${top}<div class="of-empty"><p>${drEsc(this.t("dr_empty"))}</p>${this.acts([this.btn("sample", "bu_load_sample", "primary"), this.btn("go:crm_deals", "of_page_crm_deals")])}</div>${X.available() ? links : ""}`;
    const last = X.pulls.filter((p) => p.who === who).at(-1), live = (["calendar", "email"] as const).some((s) => X.conn(who, s)?.state === "live");
    const wait = X.waiting.filter((w) => w.who === who).map((w) => `<section class="of-form"><p><strong>${drEsc(w.raw.subject)}</strong><br><span class="note">${drEsc(this.contacts(w.contacts))} · ${this.when(w.raw.at)}</span></p><p class="note">${drEsc(this.t("dr_choose"))}</p>${this.acts([...w.deals.map((d) => `<button class="secondary" data-act="of:dr:choose:${drEsc(w.id)}:${drEsc(d)}">${drEsc(dealName(d))}</button>`), `<button class="link" data-act="of:dr:choose:${drEsc(w.id)}:">${drEsc(this.t("dr_leave_out"))}</button>`])}</section>`).join("");
    return `${top}<h2>${drEsc(this.t("dr_messages"))}</h2>${al.length ? this.table(["of_col_what", "pl_f_deal", "of_col_state"], al) : `<p class="note">${drEsc(this.t("so_none"))}</p>`}
      <h2>${drEsc(this.t("dr_my_tasks"))}</h2>${tasks.length ? this.table(["ag_case_task", "gl_f_owner", "iv_col_due", "of_col_state"], tasks) : `<p class="note">${drEsc(this.t("so_none"))}</p>`}
      ${links}
      ${X.available() ? "" : `<p class="note">${drEsc(this.t("dr_soon"))}</p>`}${live ? this.acts([this.btn("pull", "dr_pull", "primary")]) : ""}${last ? `<p class="note">${drEsc(this.t("dr_pulled", { joined: last.joined, already: last.already + last.updated, left: last.left }))}</p>` : ""}
      ${wait ? `<h2>${drEsc(this.t("dr_waiting"))}</h2>${wait}` : ""}
      ${this.acts([this.btn("go:crm_deals", "of_page_crm_deals"), ...(this.sampleOn ? [] : [this.btn("sample", "bu_load_sample")])])}`;
  }

  // ---- the sample: entered through the same actions, on a sandbox provider ---------------------------------------------------------
  private loadSample(): void {
    const P = this.P, me = "u-amina"; P.loadSample(); this.sampleOn = true; P.who = me;
    // Deals may be there already (another sample, or the business's own): the room is shown on one whose customer has a contact.
    const X = this.X, D = P.deals, crm = D.crm, a = D.deals.find((d) => crm.contactsAt(d.account).length) ?? D.deals[0], c = a && crm.contactsAt(a.account)[0]; if (!a || !c) return;
    const day = (n: number): string => new Date(Date.parse(`${this.c.today}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
    D.open({ name: `${crm.account(a.account)?.name ?? ""} devices`, account: a.account, pipeline: a.pipeline, amount: 9_600_000, currency: a.currency, close: a.close, owner: me }, me);
    X.note(a.id, this.t("dr_hint_note"), [me], "u-jean"); X.task(a.id, { text: this.t("pl_hint_step"), owner: me, due: day(3) }, "u-jean"); X.task(a.id, { text: this.t("dr_hint_meeting"), owner: "u-jean", due: day(5) }, me);
    X.plan(a.id, { title: this.t("dr_hint_meeting"), at: `${day(2)}T09:00Z`, minutes: 45, contacts: [c.id] }, me);
    const q = X.ask(me, "calendar", me); if (q.ok) this.sampleYes(q.id!);
    this.door.sample[`sample-${q.id}`] = [{ uid: "s1", seq: 0, subject: this.t("dr_s_call"), at: `${day(1)}T10:00Z`, minutes: 30, people: [c.email] }]; X.pull(me, me);
  }
  private sampleYes(id: string): void { this.X.answer(id, { granted: true, ref: `sample-${id}` }); }

  // ---- presses and typing ----------------------------------------------------------------------------------------------------------
  private said(r: DrRes, ok = "fw_ok_saved"): boolean { this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.t(r.why ?? "fa_why_state") }; return r.ok; }
  private saveTasks(d: Deal): void {
    const g = this.grid(d), keep: typeof g.rows = []; let n = 0, why = "";
    for (const r of g.filled()) { const x = this.X.task(d.id, { text: r["text"] ?? "", owner: r["owner"] || d.owner, due: (r["due"] ?? "").trim() }, this.who); if (x.ok) n++; else { keep.push(r); why ||= x.why ?? "fa_why_state"; } }
    this.tg.rows = keep; this.note = why ? { ok: false, text: this.t(why) } : n ? { ok: true, text: this.t("crl_added", { n }) } : { ok: false, text: this.t("fa_why_nothing") };
  }
  private planMeeting(d: Deal): void {
    const day = (this.f["mday"] ?? "").trim(), time = (this.f["mtime"] ?? "").trim(), at = /^\d{4}-\d{2}-\d{2}$/.test(day) && /^\d{2}:\d{2}$/.test(time) ? new Date(`${day}T${time}:00`) : null;
    const iso = at && !Number.isNaN(at.getTime()) ? `${at.toISOString().slice(0, 16)}Z` : "", min = /^\d{1,4}$/.test((this.f["mmin"] ?? "").trim()) ? Number(this.f["mmin"]) : 0;
    if (this.said(this.X.plan(d.id, { title: this.f["mtitle"] ?? "", at: iso, minutes: min, contacts: this.ticked("drc") }, this.who))) { for (const k of ["mtitle", "mday", "mtime", "mmin"]) delete this.f[k]; this.untick("drc"); }
  }
  act(a: string): boolean {
    if (!a.startsWith("of:dr:")) return false;
    const [, , k = "", v = "", w = ""] = a.split(":"), X = this.X, who = this.who, d = this.P.deals.deal(this.P.dealOpen);
    if (k !== "grid" && k !== "tick") this.note = null;
    if (k === "sample") { if (!this.sampleOn) this.loadSample(); }
    else if (k === "go") { this.jump = v; if (v === "crm_deals") this.P.dealOpen = 0; }
    else if (k === "open") { const al = X.alertsFor(who).find((x) => x.id === v); if (al) { X.read(v, who); this.on.clear(); this.P.dealOpen = this.P.deals.byId(al.deal)?.n ?? 0; this.jump = "crm_deals"; } }
    else if (k === "ask") this.said(X.ask(who, v as DrScope, who), "dr_ok_asked");
    else if (k === "yes") { if (this.sampleOn) this.sampleYes(v); }
    else if (k === "end") this.said(X.end(who, v as DrScope, who), "dr_ok_ended");
    else if (k === "pull") { const r = X.pull(who, who); if (!r.ok) this.said(r); }
    else if (k === "choose") this.said(X.choose(v, w, who));
    else if (k === "done") this.said(X.done(v, who));
    else if (k === "tick") { const key = `${v}:${w}`; if (!this.on.delete(key)) this.on.add(key); }
    else if (!d) return true;
    else if (k === "grid") { const n = this.tg.act(a.split(":").slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "note") { if (this.said(X.note(d.id, this.f["note"] ?? "", this.ticked("drm"), who))) { delete this.f["note"]; this.untick("drm"); } }
    else if (k === "back") this.said(X.takeBack(v, who));
    else if (k === "tasks") this.saveTasks(d);
    else if (k === "give") this.said(X.give(this.f["gtask"] ?? "", this.f["gwho"] ?? "", who));
    else if (k === "takeout") this.said(X.takeOut(v, who));
    else if (k === "plan") this.planMeeting(d);
    else if (k === "out") this.said(X.removeMember(d.id, this.f["outwho"] ?? "", who));
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:dr:")) return false;
    const rest = key.slice(6);
    if (rest === "who") this.P.input("of:pl:who", value);
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) this.tg.input(rest.slice(5), value);
    return true;
  }
}
