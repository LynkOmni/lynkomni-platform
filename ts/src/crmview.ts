/** LynkCRM's working screens (owner rule 2026-12-02; task CRM-01): every page reads the business's own customer master
 *  (ts/src/crmlive.ts LiveCRM). Accounts and contacts are typed or pasted several at once, merged only after a preview, undone
 *  within the register's days, and every change is on the timeline with who made it. The customer page shows what the customer
 *  owes from LynkAcc's books (the two hubs serve each other), with where the figure comes from. The master starts empty with a
 *  designed first step; "Load a sample group" enters invented companies through the same actions, labelled Sample. Words live in
 *  web/office (prefixes crl_ and of_). Pages return HTML; the host binds data-act (of:crm:...) and data-in (of:crm:...). */
import type { C360Facet } from "./c360.js";
import { LiveCRM, CRM_KINDS, CRM_LIFECYCLES, UNDO_DAYS } from "./crmlive.js";
import type { Account, Contact, CrmEvent, Preview } from "./crmlive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { deliverOutput, outputsHtml, OUTPUT_KINDS } from "./outputs.js";
import type { DocSection, OutDoc, OutputKind } from "./outputs.js";
import { listToolbarHtml } from "./pagekit.js";
import type { SalesStatus } from "./saleslive.js";

type Tf = (key: string, vars?: Record<string, string | number>) => string;
export interface CrmCtx {
  t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string;
  /** The page's own country code: the example in the country column (no country is written in code). */
  country?: () => string;
  /** What a customer owes in LynkAcc's books, by the name they are kept under there; null when LynkAcc is not in use. */
  owedBy?: (name: string) => number | null;
  /** A customer's quotes, orders and invoices as frozen copies from LynkInv (INT-001: shown here, never changed here). */
  sales?: (name: string) => SalesStatus;
  /** The own fields a company holds (ts/src/shapelive.ts), read from the settings that are live. */
  ownFields?: (account: string) => [string, string][];
  /** The daily work with a customer (ts/src/crmdayview.ts): what was said, what comes next, files, labels; and changing the company. */
  /** The photo of a business card (ts/src/crmreachview.ts). */
  card?: () => string;
  daily?: (rec: string, recs: readonly string[]) => string; change?: (id: string) => string; dayNote?: () => string;
  /** Customer 360 (C360-003): each part a frozen copy from the service that owns it, with where it came from and when. */
  facets?: (customer: { name: string; emails: readonly string[] }) => C360Facet[];
}
export const CRM_PAGES = ["crm_list", "crm_orgs", "crm_contacts", "crm_duplicates", "crm_history"] as const;
const crlEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FIELD_WORD: Record<string, string> = { name: "crl_f_name", kind: "crl_f_kind", country: "crl_f_country", address: "crl_f_address", tz: "crl_f_tz", territory: "crl_f_territory", industry: "crl_f_industry",
  lifecycle: "crl_f_lifecycle", plan: "crl_f_plan", parent: "crl_f_parent", owner: "crw_owner", email: "crl_f_email", phone: "crl_f_phone", title: "crl_f_title", channel: "crl_f_channel", lang: "crl_f_lang" };

/** Lines other LynkCRM engines write on a customer's timeline (deals, their room and converted leads), said with the words those
 *  pages already use. The deal's own details stay with its team. */
const DEAL_LINE: Record<string, string[]> = { deal_renamed: ["crl_f_name"], deal_amount: ["of_col_amount"], deal_handed: ["crw_owner"], deal_opened: ["pl_open_deal"], deal_team: ["pl_team"], deal_team_out: ["pl_team"], deal_committee: ["pl_committee"], deal_plan: ["pl_plan"], deal_plan_done: ["pl_plan", "of_done"], deal_document: ["pl_docs"],
  deal_answered: ["pl_gate"], deal_stage: ["of_col_stage"], deal_slipped: ["pl_close_date"], deal_close: ["pl_close_date"], deal_competitor: ["pl_competitors"], deal_meeting: ["dr_meeting"], deal_email: ["of_field_email"],
  lead_source: ["pl_col_lead", "pl_f_source"], lead_activity: ["pl_col_lead", "pt_col_activity"], converted_from_lead: ["pl_col_lead", "ld_st_converted"] };
export class CrmView {
  crm: LiveCRM; who = "u-owner"; open = ""; query = ""; sampleOn = false; note: { ok: boolean; text: string } | null = null; jump: string | null = null;
  ga = new DataGrid("ga", [], 0); gc = new DataGrid("gc", [], 0); gaWhy: (string | null)[] = []; gcWhy: (string | null)[] = [];
  review: { kind: "account" | "contact"; ids: string[] } | null = null; picks: Record<string, string> = {};
  constructor(private c: CrmCtx) { this.crm = new LiveCRM(ACC_PEOPLE, () => this.c.today); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }

  // ---- small parts -----------------------------------------------------------------------------------------------------------
  private personName(id: string): string { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
  people(): string {
    return `<label class="of-field acl-who" for="crlWho"><span>${crlEsc(this.t("acl_working_as"))}</span><select id="crlWho" data-in="of:crm:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${crlEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
  }
  private noteHtml(): string {
    if (!this.note) return "";
    return this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") });
  }
  private sampleLine(): string { return this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${crlEsc(this.t("crl_sample_on"))}</span></p>` : ""; }
  private top(page: string): string { return `<h1>${crlEsc(this.t(`of_page_${page}`))}</h1>${this.sampleLine()}${this.people()}${this.noteHtml()}`; }
  private emptyFirst(): string {
    return `<div class="of-empty"><p>${crlEsc(this.t("crl_empty"))}</p><p class="note">${crlEsc(this.t("crl_first"))}</p>
      <div class="acl-acts"><button class="primary" data-act="of:crm:go:crm_orgs">${crlEsc(this.t("crl_add_accounts"))}</button><button class="secondary" data-act="of:crm:sample">${crlEsc(this.t("crl_load_sample"))}</button></div></div>`;
  }
  private kindWord = (a: Account): string => this.t(`crl_kind_${a.kind}`);
  private accountRow(a: Account, depth = 0): string {
    const n = this.crm.contactsAt(a.id).length, parent = a.parent ? this.crm.account(a.parent)?.name ?? "" : "";
    return `<li class="crl-row" style="padding-inline-start:${depth * 1.25}rem"><button class="link" data-act="of:crm:open:${crlEsc(a.id)}">${crlEsc(a.name)}</button>
      <span class="note">${crlEsc([this.kindWord(a), a.country, a.territory, parent ? this.t("crl_part_of", { name: parent }) : "", this.t("crl_n_contacts", { n })].filter(Boolean).join(" · "))}</span></li>`;
  }
  private person = (c: Contact): string => (this.c.daily ? `<button class="link" data-act="of:crd:to:${crlEsc(c.id)}">${crlEsc(c.name)}</button>` : `<strong>${crlEsc(c.name)}</strong>`);
  private outRow(page: string): string { return outputsHtml((k) => this.t(k), crlEsc, `of:crm:out:${page}`); }

  // ---- pages -----------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    if (this.open) { const a = this.crm.account(this.open); if (a) return this.account360(a); this.open = ""; }
    switch (page) {
      case "crm_list": return this.overview();
      case "crm_orgs": return this.accounts();
      case "crm_contacts": return this.contacts();
      case "crm_duplicates": return this.duplicates();
      case "crm_history": return this.history();
      default: return "";
    }
  }
  private overview(): string {
    const accounts = this.crm.liveAccounts();
    if (!accounts.length && !this.crm.liveContacts().length) return `${this.top("crm_list")}${this.emptyFirst()}`;
    const waiting = this.crm.queue().length, q = this.query.trim().toLowerCase();
    const shown = accounts.filter((a) => !q || `${a.name} ${a.country} ${a.territory} ${a.industry}`.toLowerCase().includes(q)).sort((x, y) => x.name.localeCompare(y.name));
    const card = (k: string, n: number, go: string): string => `<button class="acl-card" data-act="of:crm:go:${go}"><span>${crlEsc(this.t(k))}</span><strong class="of-num">${crlEsc(String(n))}</strong></button>`;
    const stats = `<div class="acl-cards">${card("crl_accounts", accounts.length, "crm_orgs")}${card("crl_contacts", this.crm.liveContacts().length, "crm_contacts")}${card("of_page_crm_duplicates", waiting, "crm_duplicates")}</div>
      ${waiting ? `<p class="note">${crlEsc(this.t("crl_n_waiting", { n: waiting }))} <button class="link" data-act="of:crm:go:crm_duplicates">${crlEsc(this.t("crl_check_now"))}</button></p>` : ""}`;
    const toolbar = listToolbarHtml(this.t, { query: this.query, hint: this.t("of_hint_customer"), chips: [], act: "of:crm:filter", inputId: "ofSearch" });
    const list = shown.length ? `<ul class="rows">${shown.map((a) => this.accountRow(a)).join("")}</ul>` : `<div class="of-empty"><p>${crlEsc(this.t("of_no_match"))}</p></div>`;
    return `${this.top("crm_list")}${stats}${toolbar}${list}${this.outRow("crm_list")}`;
  }
  private gaCols(): GridCol[] {
    return [{ key: "name", label: "crl_f_name", kind: "text", hint: "crl_hint_company" }, { key: "parent", label: "crl_f_parent", kind: "text", hint: "crl_hint_group" },
      { key: "country", label: "crl_f_country", kind: "text", format: "country", example: this.c.country?.() ?? "" }, { key: "address", label: "crl_f_address", kind: "text", hint: "crl_hint_address" }, { key: "territory", label: "crl_f_territory", kind: "text", hint: "crl_hint_territory" },
      { key: "industry", label: "crl_f_industry", kind: "text", hint: "crl_hint_industry" }];
  }
  private gcCols(): GridCol[] {
    return [{ key: "name", label: "crl_f_name", kind: "text", hint: "crl_hint_person" }, { key: "email", label: "crl_f_email", kind: "text", format: "email" },
      { key: "phone", label: "crl_f_phone", kind: "text", format: "phone" }, { key: "title", label: "crl_f_title", kind: "text", hint: "crl_hint_title" },
      { key: "account", label: "crl_f_account", kind: "text", hint: "crl_hint_company" }, { key: "role", label: "crl_f_role", kind: "text", hint: "crl_hint_role" }];
  }
  private gridOf(id: "ga" | "gc"): DataGrid {
    const old = this[id], cols = id === "ga" ? this.gaCols() : this.gcCols(), g = new DataGrid(id, cols, 0);
    g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, ""])), Object.fromEntries(cols.map((c) => [c.key, ""]))];
    (g as unknown as { pasted: string }).pasted = (old as unknown as { pasted: string }).pasted ?? "";
    this[id] = g; return g;
  }
  private accounts(): string {
    const tree = this.crm.tree();
    const group = tree.length ? `<h2>${crlEsc(this.t("crl_group"))}</h2><ul class="rows">${tree.map((x) => this.accountRow(x.a, x.depth)).join("")}</ul>${this.outRow("crm_orgs")}` : "";
    return `${this.top("crm_orgs")}<h2>${crlEsc(this.t("crl_add_accounts"))}</h2><p class="note">${crlEsc(this.t("crl_add_accounts_how"))}</p>
      ${this.gridOf("ga").html(this.c.t, crlEsc, "of:crm:grid", this.gaWhy)}
      <div class="acl-acts"><button class="primary" data-act="of:crm:saveaccounts">${crlEsc(this.t("crl_check_add"))}</button>${tree.length ? "" : `<button class="secondary" data-act="of:crm:sample">${crlEsc(this.t("crl_load_sample"))}</button>`}</div>${group}`;
  }
  private contacts(): string {
    const all = this.crm.liveContacts(), q = this.query.trim().toLowerCase();
    const shown = all.filter((c) => !q || `${c.name} ${c.title}`.toLowerCase().includes(q)).sort((x, y) => x.name.localeCompare(y.name));
    const where = (c: Contact): string => c.accounts.map((x) => this.crm.account(x.account)?.name ?? "").filter(Boolean).join(", ");
    const list = all.length ? `${listToolbarHtml(this.t, { query: this.query, hint: this.t("crl_hint_person"), chips: [], act: "of:crm:filter", inputId: "ofSearch" })}
      <ul class="rows">${shown.map((c) => `<li class="crl-row"><span>${this.person(c)}${c.title ? ` · ${crlEsc(c.title)}` : ""}</span><span class="note">${crlEsc(where(c))}</span></li>`).join("")}</ul>
      <p class="note">${crlEsc(this.t("of_contacts_private"))}</p>${this.outRow("crm_contacts")}` : "";
    return `${this.top("crm_contacts")}<h2>${crlEsc(this.t("crl_add_contacts"))}</h2><p class="note">${crlEsc(this.t("crl_add_contacts_how"))}</p>
      ${this.gridOf("gc").html(this.c.t, crlEsc, "of:crm:grid", this.gcWhy)}
      <div class="acl-acts"><button class="primary" data-act="of:crm:savecontacts">${crlEsc(this.t("crl_check_add"))}</button></div>${this.c.card?.() ?? ""}${list}`;
  }
  private account360(a: Account): string {
    const owed = this.c.owedBy ? this.c.owedBy(a.name) : null;
    const money = owed === null ? `<p class="note">${crlEsc(this.t("crl_owed_off"))}</p>`
      : owed > 0 ? `<p><strong>${crlEsc(this.c.money(owed))}</strong></p><p class="note">${crlEsc(this.t("crl_owed_from", { date: this.c.today }))}</p>`
      : `<p class="note">${crlEsc(this.t("crl_owed_none"))}</p>`;
    const subs = this.crm.children(a.id), team = a.team.map((p) => this.personName(p)).join(", "), parent = a.parent ? this.crm.account(a.parent) : undefined;
    const facts: [string, string][] = [["crl_f_kind", this.kindWord(a)], ["crl_f_lifecycle", this.t(`crl_life_${a.lifecycle}`)], ["crl_f_country", a.country], ["crl_f_address", a.address], ["crl_f_territory", a.territory], ["crl_f_industry", a.industry], ["crl_team", team]];
    const contacts = this.crm.contactsAt(a.id);
    return `<p><button class="link" data-act="of:crm:back">${crlEsc(this.t("of_back_to_list"))}</button></p><h1>${crlEsc(a.name)}</h1>${this.sampleLine()}${this.noteHtml()}${this.c.dayNote?.() ?? ""}
      <p class="note">${crlEsc(a.id)}${parent ? ` · ${crlEsc(this.t("crl_part_of", { name: parent.name }))}` : ""}</p>
      <table class="of-table"><tbody>${facts.filter(([, v]) => v).map(([k, v]) => `<tr><th scope="row">${crlEsc(this.t(k))}</th><td>${crlEsc(v)}</td></tr>`).join("")}${(this.c.ownFields?.(a.id) ?? []).map(([k, v]) => `<tr><th scope="row">${crlEsc(k)}</th><td>${crlEsc(v)}</td></tr>`).join("")}</tbody></table>
      ${this.c.change?.(a.id) ?? ""}${this.c.daily?.(a.id, [a.id, ...contacts.map((c) => c.id)]) ?? ""}
      <h2>${crlEsc(this.t("crl_owed"))}</h2>${money}<div class="acl-acts"><button class="secondary" data-act="of:crm:toacc">${crlEsc(this.t("crl_open_acc"))}</button></div>
      <h2>${crlEsc(this.t("crl_contacts"))}</h2>${contacts.length ? `<ul class="rows">${contacts.map((c) => `<li class="crl-row"><span>${this.person(c)}${c.title ? ` · ${crlEsc(c.title)}` : ""}${c.tz ? ` · ${crlEsc(c.tz)}` : ""}</span><span class="note">${crlEsc(this.t(this.crm.mayContact(c.id, "email") ? "crl_may_email" : "crl_no_consent"))}</span></li>`).join("")}</ul>` : `<p class="note">${crlEsc(this.t("crl_no_contacts"))}</p>`}
      ${this.salesHtml(a.name)}
      ${this.facetsHtml(a.name, contacts.map((c) => c.email).filter(Boolean))}
      ${subs.length ? `<h2>${crlEsc(this.t("crl_subs"))}</h2><ul class="rows">${subs.map((s) => this.accountRow(s)).join("")}</ul>` : ""}
      <h2>${crlEsc(this.t("crl_timeline"))}</h2>${this.trail(this.crm.timeline(a.id))}`;
  }
  /** The whole picture: each part with the service it came from and when it was read; shown here, changed only there. */
  private facetsHtml(name: string, emails: string[]): string {
    if (!this.c.facets) return "";
    const f = this.c.facets({ name, emails });
    if (!f.length) return `<h2>${crlEsc(this.t("c3_title"))}</h2><p class="note">${crlEsc(this.t("c3_how"))}</p><p class="note">${crlEsc(this.t("c3_none"))}</p>`;
    const card = (x: C360Facet): string => `<section class="of-card c3-card"><h3>${crlEsc(this.t(`c3_area_${x.area}`))}</h3>
      <table class="of-table"><tbody>${x.lines.map((l) => `<tr><th scope="row">${crlEsc(this.t(l.label))}</th><td>${crlEsc(l.words ? (l.words.map((w) => this.t(w)).join(", ") || this.t("c3_none")) : l.value === "" ? this.t("c3_none") : String(l.value))}</td></tr>`).join("")}</tbody></table>
      <p class="note">${crlEsc(this.t("c3_from", { from: this.t(`c3_src_${x.from}`), at: x.at }))}</p></section>`;
    return `<h2>${crlEsc(this.t("c3_title"))}</h2><p class="note">${crlEsc(this.t("c3_how"))}</p><div class="c3-grid">${f.map(card).join("")}</div>`;
  }
  /** Quotes, orders and invoices from LynkInv, read as copies with the day they were read; changing them happens in LynkInv. */
  private salesHtml(name: string): string {
    if (!this.c.sales) return "";
    const st = this.c.sales(name), rows: string[] = [
      ...st.quotes.map((q) => `<li class="crl-row"><span><strong>${crlEsc(q.no)}</strong> · ${crlEsc(this.t(`so_q_${q.state}`))}${q.signature ? ` · ${crlEsc(this.t(`sg_s_${q.signature}`))}` : ""}</span><span class="note">${crlEsc(this.c.money(q.net))}</span></li>`),
      ...st.orders.map((o) => `<li class="crl-row"><span><strong>${crlEsc(o.no)}</strong> · ${crlEsc(this.t(`so_o_${o.state}`))}</span></li>`),
      ...st.invoices.map((i) => `<li class="crl-row"><span><strong>${crlEsc(i.no)}</strong> · ${crlEsc(this.t("crl_inv_open", { amount: this.c.money(i.open), due: i.due }))}</span><span class="note">${crlEsc(this.c.money(i.total))}</span></li>`)];
    return `<h2>${crlEsc(this.t("crl_sales"))}</h2>${rows.length ? `<ul class="rows">${rows.join("")}</ul><p class="note">${crlEsc(this.t("crl_sales_from", { date: this.c.today }))}</p><div class="acl-acts"><button class="secondary" data-act="of:crm:toinv">${crlEsc(this.t("crl_open_inv"))}</button></div>` : `<p class="note">${crlEsc(this.t("crl_sales_none"))}</p>`}`;
  }
  /** A stored value as people read it: kinds, stages and channels are codes with their own words; everything else is as typed. */
  private valueWord(field: string, v: string): string {
    if (field === "kind" && (CRM_KINDS as readonly string[]).includes(v)) return this.t(`crl_kind_${v}`);
    if (field === "lifecycle" && (CRM_LIFECYCLES as readonly string[]).includes(v)) return this.t(`crl_life_${v}`);
    if (field === "channel") return v === "phone" ? this.t("crl_f_phone") : ["email", "chat", "post"].includes(v) ? this.t(`crl_ch_${v}`) : v;
    if (field === "parent") return this.crm.accounts.find((a) => a.id === v)?.name ?? v;
    return v;
  }
  private evText(e: CrmEvent): string {
    const consent = e.kind === "consent_given" || e.kind === "consent_withdrawn";   // a consent line names a channel, never a field
    const field = !e.field ? "" : consent ? (["email", "sms", "chat", "push", "calls", "post"].includes(e.field) ? this.t(`crl_ch_${e.field}`) : e.field) : this.t(FIELD_WORD[e.field] ?? "crl_f_name");
    switch (e.kind) {
      case "edited": return this.t("crl_ev_edited", { field, from: e.from ? this.valueWord(e.field ?? "", e.from) : this.t("crl_blank"), to: e.to ? this.valueWord(e.field ?? "", e.to) : this.t("crl_blank") });
      case "merged": return this.t("crl_ev_merged", { n: (e.to ?? "").split(",").filter(Boolean).length });
      case "past_activity": return this.t("crl_ev_past_activity", { date: e.from ?? "", what: e.to ?? "" });
      case "imported": return this.t("crl_ev_imported", { n: e.to ?? "0" });
      case "consent_given": case "consent_withdrawn": return this.t(`crl_ev_${e.kind}`, { field });
      default: return DEAL_LINE[e.kind] ? this.t("dr_ev_deal", { what: DEAL_LINE[e.kind]!.map((w) => this.t(w)).join(", ") }) : this.t(`crl_ev_${e.kind}`);
    }
  }
  private trail(events: readonly CrmEvent[]): string {
    if (!events.length) return `<p class="note">${crlEsc(this.t("crl_history_none"))}</p>`;
    return `<ul class="rows acl-trail">${events.map((e) => `<li><span>${crlEsc(this.evText(e))}</span><span class="note">${crlEsc(`${this.personName(e.who)} · ${e.at}`)}</span></li>`).join("")}</ul>`;
  }
  private duplicates(): string {
    const queue = this.crm.queue();
    const why = (k: "account" | "contact"): string => this.t(k === "account" ? "crl_dupe_why_account" : "crl_dupe_why_contact");
    const nameOf = (k: "account" | "contact", id: string): string => (k === "account" ? this.crm.account(id)?.name : this.crm.contact(id)?.name) ?? id;
    const list = queue.length ? `<ul class="rows">${queue.map((g) => `<li class="crl-row"><span><strong>${crlEsc(g.ids.map((i) => nameOf(g.kind, i)).join(" · "))}</strong></span><span class="note">${crlEsc(why(g.kind))}</span>
      <span class="acl-acts"><button class="secondary" data-act="of:crm:review:${g.kind}:${g.ids.join("+")}">${crlEsc(this.t("crl_preview"))}</button><button class="link" data-act="of:crm:notsame:${g.ids.join("+")}">${crlEsc(this.t("crl_not_same"))}</button></span></li>`).join("")}</ul>`
      : `<div class="of-empty"><p>${crlEsc(this.t("crl_dupes_none"))}</p></div>`;
    const merges = this.crm.merges.slice().reverse();
    const done = merges.length ? `<h2>${crlEsc(this.t("crl_merges"))}</h2><ul class="rows acl-trail">${merges.map((m) => `<li><span>${crlEsc(this.t(m.undone ? "crl_merge_undone_line" : "crl_merge_line", { who: this.personName(m.who), n: m.gone.length + 1, name: nameOf(m.kind, m.keep), date: m.at }))}</span>${this.crm.undoOpen(m) ? `<button class="secondary" data-act="of:crm:undo:${m.n}">${crlEsc(this.t("crl_undo"))}</button>` : ""}</li>`).join("")}</ul>` : "";
    const review = this.review ? this.previewHtml(this.crm.preview(this.review.kind, this.review.ids, this.picks)) : "";
    return `${this.top("crm_duplicates")}<p class="note">${crlEsc(this.t("crl_dupes_how", { days: this.days() }))}</p>${review}${list}${done}`;
  }
  private days(): number { return UNDO_DAYS; }
  private previewHtml(p: Preview | null): string {
    if (!p) { this.review = null; return ""; }
    const label = (id: string): string => (p.kind === "account" ? this.crm.account(id)?.name : this.crm.contact(id)?.name) ?? id;
    const rows = p.rows.filter((r) => r.values.some((v) => v.value)).map((r) => {
      const choices = r.why === "same" ? `<span>${crlEsc(this.valueWord(r.field, r.chosen))}</span>` : `<span class="pk-chips" role="group" aria-label="${crlEsc(this.t(FIELD_WORD[r.field] ?? "crl_f_name"))}">${[...new Set(r.values.map((v) => v.value).filter(Boolean))].map((v, i) => `<button class="pk-chip" aria-pressed="${v === r.chosen}" data-act="of:crm:pick:${r.field}:${i}">${crlEsc(this.valueWord(r.field, v))}</button>`).join("")}</span>`;
      return `<tr><th scope="row">${crlEsc(this.t(FIELD_WORD[r.field] ?? "crl_f_name"))}</th><td>${choices}</td><td>${crlEsc(this.t(`crl_${r.why}`))}</td></tr>`;
    }).join("");
    return `<section class="of-form" aria-label="${crlEsc(this.t("crl_preview"))}"><h2>${crlEsc(this.t("crl_preview"))}</h2>
      <p>${crlEsc(this.t("crl_keep", { name: label(p.keep), id: p.keep }))}</p>
      <div class="dg-wrap"><table class="of-table"><thead><tr><th>${crlEsc(this.t("of_col_field"))}</th><th>${crlEsc(this.t("of_col_value"))}</th><th>${crlEsc(this.t("crl_col_why"))}</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="note">${crlEsc(this.t("crl_moves", { contacts: p.moves.contacts, children: p.moves.children, reports: p.moves.reports }))}</p>
      <div class="acl-acts"><button class="primary" data-act="of:crm:merge">${crlEsc(this.t("crl_merge"))}</button><button class="secondary" data-act="of:crm:cancel">${crlEsc(this.t("crl_cancel"))}</button></div></section>`;
  }
  private history(): string {
    const all = this.crm.log.slice().sort((a, b) => b.n - a.n).slice(0, 200);
    const named = (e: CrmEvent): string => (e.rec ? this.crm.accounts.find((a) => a.id === e.rec)?.name ?? this.crm.contacts.find((c) => c.id === e.rec)?.name ?? "" : "");
    const rows = all.length ? `<ul class="rows acl-trail">${all.map((e) => `<li><span>${crlEsc([named(e), this.evText(e)].filter(Boolean).join(": "))}</span><span class="note">${crlEsc(`${this.personName(e.who)} · ${e.at}`)}</span></li>`).join("")}</ul>${this.outRow("crm_history")}` : `<p class="note">${crlEsc(this.t("crl_history_none"))}</p>`;
    return `${this.top("crm_history")}<p class="note">${crlEsc(this.t("crl_history_how"))}</p>${rows}`;
  }

  // ---- files, print and PDF from the same records the page shows -----------------------------------------------------------
  docFor(page: string): OutDoc {
    const sections: DocSection[] = [];
    if (page === "crm_contacts") {
      sections.push({ heading: this.t("crl_contacts"), table: { head: [this.t("crl_f_name"), this.t("crl_f_title"), this.t("crl_f_account")],
        rows: this.crm.liveContacts().map((c) => [c.name, c.title, c.accounts.map((x) => this.crm.account(x.account)?.name ?? "").join(", ")]) } });
    } else if (page === "crm_history") {
      sections.push({ heading: this.t("crl_timeline"), table: { head: [this.t("of_col_date"), this.t("of_col_who"), this.t("of_col_what")], rows: this.crm.log.slice().reverse().map((e) => [e.at, this.personName(e.who), this.evText(e)]) } });
    } else {
      sections.push({ heading: this.t("crl_accounts"), table: { head: [this.t("crl_f_name"), this.t("crl_f_kind"), this.t("crl_f_parent"), this.t("crl_f_country"), this.t("crl_f_territory")],
        rows: this.crm.tree().map(({ a }) => [a.name, this.kindWord(a), a.parent ? this.crm.account(a.parent)?.name ?? "" : "", a.country, a.territory]) } });
    }
    const root = typeof document !== "undefined" ? document.documentElement : null;
    return { title: this.t(`of_page_${page}`), about: [this.t("crl_n_accounts", { n: this.crm.liveAccounts().length }), this.t("of_out_made", { date: this.c.today })], sections, lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${this.t(`of_page_${page}`)} ${this.c.today}` };
  }

  // ---- acting ----------------------------------------------------------------------------------------------------------------
  private saveGrid(id: "ga" | "gc"): void {
    const g = this.gridOf(id), rows = g.filled();
    if (!rows.length) { this.note = { ok: false, text: this.t("crl_why_name") }; return; }
    const r = id === "ga" ? this.crm.importAccounts(rows, this.who, false) : this.crm.importContacts(rows, this.who, false);
    const bad = new Set(r.problems.map((p) => p.row - 1)), why = r.problems.map((p) => p.why);
    g.rows = rows.filter((_, i) => bad.has(i));
    if (!g.rows.length) g.reset(2);
    if (id === "ga") this.gaWhy = why; else this.gcWhy = why;
    this.note = why.length ? { ok: false, text: `${r.good ? `${this.t("crl_added", { n: r.good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("crl_added", { n: r.good }) };
  }
  /** Handles "of:crm:..." acts; returns false for anything else. */
  act(a: string): boolean {
    if (!a.startsWith("of:crm:")) return false;
    const [, , k = "", v = "", w = ""] = a.split(":");
    if (k !== "grid") this.note = null;
    if (k === "sample") { if (!this.crm.liveAccounts().length) { this.crm.loadSample(this.who); this.sampleOn = true; } this.jump = "crm_list"; }
    else if (k === "go") this.jump = v;
    else if (k === "open") { this.open = v; this.review = null; }
    else if (k === "back") this.open = "";
    else if (k === "toacc") this.jump = "acc_reconcile";
    else if (k === "toinv") this.jump = "so_orders";
    else if (k === "grid") { const g = this.gridOf(v === "gc" ? "gc" : "ga"), n = g.act(a.split(":").slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "saveaccounts") this.saveGrid("ga");
    else if (k === "savecontacts") this.saveGrid("gc");
    else if (k === "review" && (v === "account" || v === "contact")) { this.review = { kind: v, ids: w.split("+") }; this.picks = {}; }
    else if (k === "pick" && this.review) {
      const p = this.crm.preview(this.review.kind, this.review.ids), row = p?.rows.find((r) => r.field === v);
      const vals = row ? [...new Set(row.values.map((x) => x.value).filter(Boolean))] : [], val = vals[Number(w)];
      if (val !== undefined) this.picks[v] = val;
    }
    else if (k === "cancel") { this.review = null; this.picks = {}; }
    else if (k === "merge" && this.review) {
      const r = this.crm.merge(this.review.kind, this.review.ids, this.who, this.picks);
      this.note = r.ok ? { ok: true, text: this.t("crl_merged", { days: this.days() }) } : { ok: false, text: this.t(r.why ?? "crl_why_missing") };
      if (r.ok) { this.review = null; this.picks = {}; }
    }
    else if (k === "undo") { const r = this.crm.undo(Number(v), this.who); this.note = r.ok ? { ok: true, text: this.t("crl_undone") } : { ok: false, text: this.t(r.why ?? "crl_why_missing") }; }
    else if (k === "notsame") { this.crm.markNotSame(v.split("+"), this.who); if (this.review && this.review.ids.join("+") === v) this.review = null; this.note = { ok: true, text: this.t("crl_kept_apart") }; }
    else if (k === "filter") this.query = "";
    else if (k === "out") { const kind = w as OutputKind; if ((OUTPUT_KINDS as readonly string[]).includes(kind)) deliverOutput(this.docFor(v), kind); }
    return true;
  }
  /** Typing in a LynkCRM field; returns true when it was one. */
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:crm:")) return false;
    const rest = key.slice("of:crm:".length);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; return true; }
    if (rest.startsWith("grid:")) { const g = rest.startsWith("grid:gc:") ? this.gridOf("gc") : this.gridOf("ga"); g.input(rest.slice(5), value); return true; }
    return true;
  }
  /** Kinds and stages for screens that list them. */
  static readonly kinds = CRM_KINDS; static readonly lifecycles = CRM_LIFECYCLES;
}
