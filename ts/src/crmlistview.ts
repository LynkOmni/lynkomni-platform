/** LynkCRM's page Lists (claude/lynkomni-options-lynkcrm.md piece 2), drawn only here on ts/src/crmlists.ts: companies, people and
 *  deals as a table or a board that a person arranges, kept lists that fill themselves, many records changed at once and taken back,
 *  all work of one person given to another, and records taken off the lists and brought back. Acts are of:clv:…; every change goes
 *  through the engine that keeps the record. */
import { CL_BARE, CL_LIMITS, CL_OPS, LiveCrmLists } from "./crmlists.js";
import type { ClField, ClRow, ClShape, ClSource, ClWhen } from "./crmlists.js";
import { CRM_CHANNELS, CRM_KINDS, CRM_LIFECYCLES } from "./crmlive.js";
import type { AccountField, ContactField, LiveCRM } from "./crmlive.js";
import type { LiveCrmDay } from "./crmday.js";
import { STAGES } from "./deallive.js";
import type { Deal, LiveDeals } from "./deallive.js";
import type { LiveLeads } from "./leadlive.js";
import { digitsOf, majorText } from "./pipeview.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";

type ClT = (k: string, v?: Record<string, string | number>) => string;
export interface ClvCtx {
  t: ClT; today: () => string; crm: () => LiveCRM; day: () => LiveCrmDay; deals: () => LiveDeals; leads: () => LiveLeads; who: () => string; people: () => string; staff: () => [string, string][]; currency: () => string;
  openAccount: (id: string) => void; openPerson: (id: string) => void; openDeal: (id: string) => void; sample: () => void; inUse: (id: string) => boolean;
}
export const CLV_PAGES = ["crm_lists"] as const;
const clvEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CLV_OP: Record<string, string> = { has: "crw_op_has", is: "fw_op_eq", not: "fw_op_ne", empty: "crw_op_empty", filled: "crw_op_filled", more: "fw_op_gt", less: "fw_op_lt", before: "cs_col_before", after: "cs_col_after", last: "crw_op_last", next: "crw_op_next" };
const CLV_SRC: Record<string, string> = { companies: "acl_companies", people: "of_people", deals: "of_page_crm_deals" };

export class ClvView {
  X: LiveCrmLists; private s: ClShape; private view = 0; private chosen = new Set<string>(); private f: Record<string, string> = {}; private note: { ok: boolean; text: string } | null = null; private jump: string | null = null;
  constructor(private c: ClvCtx) { this.X = new LiveCrmLists(c.crm(), c.today, () => this.sources()); this.s = { source: "companies", cols: ["name", "life", "country", "owner", "next"], sort: "name", up: true, any: false, when: [], words: "", board: "" }; }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private person = (id: string): string => this.c.staff().find(([k]) => k === id)?.[1] ?? id;

  // ---- the three lists -------------------------------------------------------------------------------------------------------------
  private sources(): ClSource[] {
    const C = this.c.crm(), D = this.c.day(), staff = (): [string, string][] => this.c.staff(), words = (list: readonly string[], pre: string) => (): [string, string][] => list.map((x) => [x, this.t(`${pre}${x}`)]);
    const last = (id: string): string => D.about([id]).reduce((m, e) => (e.day > m ? e.day : m), ""), next = (id: string): string => D.open({ recs: [id] })[0]?.due ?? "", labels = (id: string): string => D.labelsOf(id).join(", ");
    const setLabels = (id: string, v: string, who: string): { ok: boolean; why?: string } => D.setLabels(id, v.split(/[,،、，]/), who), text = (id: string, label: string, change = false): ClField => ({ id, label, type: "text", change }), day = (id: string, label: string): ClField => ({ id, label, type: "day" });
    const owner: ClField = { id: "owner", label: "crw_owner", type: "choice", options: staff, change: true }, tags: ClField = { id: "labels", label: "tc_pk_labels", type: "text", change: true, list: true }, ends = [day("last", "crw_last"), day("next", "crw_next"), day("added", "crw_added"), day("changed", "crw_changed")];
    const DL = this.c.deals(), money = (r: ClRow): string => majorText(Number(r.v["amount"]), String(r.v["cur"]));
    const since = (d: Deal): string => d.history.filter((h) => ["opened", "stage"].includes(h.kind)).at(-1)?.at ?? d.history[0]?.at ?? this.c.today();
    return [
      { id: "companies", start: ["name", "life", "country", "owner", "next"], fields: [text("name", "crl_f_name"), { id: "kind", label: "crl_f_kind", type: "choice", options: words(CRM_KINDS, "crl_kind_") }, { id: "life", label: "crl_f_lifecycle", type: "choice", options: words(CRM_LIFECYCLES, "crl_life_"), change: true }, text("country", "crl_f_country", true), text("territory", "crl_f_territory", true), text("industry", "crl_f_industry", true), text("address", "crl_f_address"), { id: "people", label: "of_people", type: "number" }, owner, tags, ...ends],
        rows: () => C.liveAccounts().map((a) => ({ id: a.id, name: a.name, v: { name: a.name, kind: a.kind, life: a.lifecycle, country: a.country, territory: a.territory, industry: a.industry, address: a.address, people: C.contactsAt(a.id).length, owner: a.owner, labels: labels(a.id), last: last(a.id), next: next(a.id), added: a.created, changed: a.updated } })),
        set: (id, k, v, who) => (k === "owner" ? C.setOwner(id, v, who) : k === "labels" ? setLabels(id, v, who) : C.editAccount(id, (k === "life" ? "lifecycle" : k) as AccountField, k === "country" ? v.toUpperCase() : v, who)) },
      { id: "people", start: ["name", "company", "title", "mail", "next"], fields: [text("name", "crl_f_name"), text("company", "crl_f_account"), text("title", "crl_f_title", true), text("email", "crl_f_email"), text("phone", "crl_f_phone"), { id: "channel", label: "crd_best", type: "choice", options: () => CRM_CHANNELS.map((x) => [x, this.t(`crd_ch_${x}`)]), change: true }, { id: "mail", label: "crw_mail", type: "choice", options: () => [["yes", this.t("crd_said_yes")], ["no", this.t("crd_no_yes")]] }, tags, ...ends],
        rows: () => C.liveContacts().map((p) => ({ id: p.id, name: p.name, v: { name: p.name, company: p.accounts.map((x) => C.account(x.account)?.name ?? "").filter(Boolean).join(", "), title: p.title, email: p.email, phone: p.phone, channel: p.channel, mail: this.mayMail(p.consents) ? "yes" : "no", labels: labels(p.id), last: last(p.id), next: next(p.id), added: p.created, changed: p.updated } })),
        set: (id, k, v, who) => (k === "labels" ? setLabels(id, v, who) : C.editContact(id, k as ContactField, v, who)) },
      { id: "deals", start: ["name", "company", "stage", "amount", "close", "owner"], fields: [text("name", "pl_f_deal"), text("company", "crl_f_account"), { id: "pipe", label: "pl_f_pipeline", type: "choice", options: () => DL.pipelines.map((p) => [p.id, p.name]) }, { id: "stage", label: "of_col_stage", type: "choice", options: words(STAGES, "of_stage_") }, { id: "amount", label: "of_col_amount", type: "number", parse: (x) => parseAmount(x, digitsOf(this.c.currency())), show: money }, text("cur", "gl_f_currency"), day("close", "pl_f_close"), day("since", "crw_since"), day("next", "crw_next"), owner, tags],
        rows: (who) => DL.visible(who).map((d) => ({ id: d.id, name: d.name, v: { name: d.name, company: C.account(d.account)?.name ?? "", pipe: d.pipeline, stage: d.stage, amount: d.amount, cur: d.currency, close: d.close, since: since(d), next: next(d.id), owner: d.owner, labels: labels(d.id) } })),
        set: (id, k, v, who) => (k === "labels" ? setLabels(id, v, who) : DL.change(DL.byId(id)?.n ?? 0, { owner: v }, who)) },
    ];
  }
  private mayMail(L: readonly { channel: string; withdrawn?: boolean }[]): boolean { const x = L.filter((y) => y.channel === "email").at(-1); return !!x && !x.withdrawn; }

  // ---- drawing ---------------------------------------------------------------------------------------------------------------------
  private btn(act: string, word: string, cls = "secondary", v?: Record<string, string | number>, of = ""): string { return `<button class="${cls}" data-act="of:clv:${clvEsc(act)}"${of ? ` aria-label="${clvEsc(`${this.t(word, v)}: ${of}`)}"` : ""}>${clvEsc(this.t(word, v))}</button>`; }
  private select(id: string, key: string, label: string, opts: readonly (readonly [string, string])[], now: string): string { return `<label class="of-field" for="clv_${id}"><span>${clvEsc(this.t(label))}</span><select id="clv_${id}" data-in="of:clv:${key}">${opts.map(([v, w]) => `<option value="${clvEsc(v)}"${v === now ? " selected" : ""}>${clvEsc(w)}</option>`).join("")}</select></label>`; }
  private box(id: string, key: string, label: string, hint: string, now: string, type = "text"): string { return `<label class="of-field" for="clv_${id}"><span>${clvEsc(this.t(label))}</span><input id="clv_${id}" type="${type}" data-in="of:clv:${key}" autocomplete="off" value="${clvEsc(now)}" placeholder="${clvEsc(type === "date" ? hint : this.t("of_grid_eg", { x: hint }))}"></label>`; }
  /** A box for a value of this field: a choice, a day from the calendar, a number of days, a number or words. */
  private value(id: string, key: string, label: string, f: ClField, op: string, now: string): string {
    if (f.options) return this.select(id, key, label, [["", this.t("gl_none")], ...f.options()], now); if (f.type === "day" && !["last", "next"].includes(op)) return this.box(id, key, label, this.t("of_hint_date"), now, "date");
    return this.box(id, key, label, f.type === "day" ? "30" : f.type === "number" ? "500" : f.id === "country" ? "KE" : f.list ? this.t("crd_eg_labels") : this.t("crl_hint_company"), now);
  }
  private cell(f: ClField, r: ClRow): string { const v = r.v[f.id] ?? ""; return v === "" ? "–" : f.show ? f.show(r) : f.options ? f.options().find(([o]) => o === v)?.[1] ?? String(v) : String(v); }
  draw(_page: string): string {
    const top = `<h1>${clvEsc(this.t("of_page_crm_lists"))}</h1>${this.c.people()}${this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : ""}`;
    if (!this.c.crm().liveAccounts().length && !this.c.crm().liveContacts().length) return `${top}<div class="of-empty"><p>${clvEsc(this.t("crl_empty"))}</p><div class="acl-acts">${this.btn("first", "crl_add_accounts", "primary")}${this.btn("sample", "crl_load_sample")}</div></div>`;
    const who = this.c.who(), s = this.s, src = this.X.source(s.source)!, L = this.X.rows(s, who), V = this.X.viewsFor(who), mine = V.find((v) => v.id === this.view), n = L.filter((r) => this.chosen.has(r.id)).length;
    const cols = s.cols.map((k) => src.fields.find((f) => f.id === k)!), when = s.when.map((w, i) => { const f = src.fields.find((x) => x.id === w.field) ?? src.fields[0]!; return `<div class="ivc-grid clv-when">${this.select(`wf${i}`, `wf:${i}`, "sd_col_field", src.fields.map((x) => [x.id, this.t(x.label)]), f.id)}${this.select(`wo${i}`, `wo:${i}`, "ln_compare", CL_OPS[f.type].map((o) => [o, this.t(CLV_OP[o]!)]), w.op)}${(CL_BARE as readonly string[]).includes(w.op) ? "" : this.value(`wv${i}`, `wv:${i}`, "of_col_value", f, w.op, w.value)}${this.btn(`unwhen:${i}`, "of_grid_remove_short", "link", undefined, this.t(f.label))}</div>`; }).join("");
    return `${top}<p class="note">${clvEsc(this.t("crw_how"))}</p>
      <div class="pk-chips" role="group" aria-label="${clvEsc(this.t("of_page_crm_lists"))}">${this.X.viewsFor(who) && Object.keys(CLV_SRC).map((k) => `<button class="pk-chip" aria-pressed="${s.source === k}" data-act="of:clv:src:${k}">${clvEsc(this.t(CLV_SRC[k]!))}</button>`).join("")}</div>
      <section class="of-form ivc-grid" aria-label="${clvEsc(this.t("gl_saved_views"))}">${V.length ? this.select("view", "view", "gl_saved_views", [["0", this.t("gl_none")], ...V.map((v) => [String(v.id), v.shared ? `${v.name} · ${this.t("sd_aud_public")}` : v.name] as [string, string])], String(this.view)) : ""}<label class="of-field" for="clv_words"><span>${clvEsc(this.t("tc_find"))}</span><input id="clv_words" type="search" data-recents="crm-lists" data-in="of:clv:words" value="${clvEsc(s.words)}" placeholder="${clvEsc(this.t("of_grid_eg", { x: this.t("crl_hint_company") }))}"></label></section>
      <details class="of-form"${this.f["o_when"] || s.when.length ? " open" : ""}><summary>${clvEsc(this.t("crw_filters"))}${s.when.length ? ` (${s.when.length})` : ""}</summary>${when}${s.when.length > 1 ? this.select("any", "any", "crw_filters", [["0", this.t("crw_all")], ["1", this.t("crw_any")]], s.any ? "1" : "0") : ""}<div class="acl-acts">${this.btn("when", "crw_add")}</div></details>
      <details class="of-form"${this.f["o_cols"] ? " open" : ""}><summary>${clvEsc(this.t("crw_cols"))}</summary><div class="ivd-ticks">${src.fields.map((f) => `<label class="of-check"><input type="checkbox" data-act="of:clv:col:${f.id}"${s.cols.includes(f.id) ? " checked" : ""}><span>${clvEsc(this.t(f.label))}</span></label>`).join("")}</div>
        <ul class="rows">${cols.map((f, i) => `<li><span>${clvEsc(this.t(f.label))}</span>${i ? this.btn(`left:${f.id}`, "crw_sooner", "link", undefined, this.t(f.label)) : ""}</li>`).join("")}</ul>${this.select("board", "board", "crw_board", [["", this.t("gl_none")], ...src.fields.filter((f) => f.type === "choice").map((f) => [f.id, this.t(f.label)] as [string, string])], s.board)}</details>
      <details class="of-form"${this.f["o_keep"] ? " open" : ""}><summary>${clvEsc(this.t("gl_save_view"))}</summary>${this.box("name", "f:name", "gl_f_name", this.t("crw_eg_name"), this.f["name"] ?? mine?.name ?? "")}<label class="of-check"><input type="checkbox" data-act="of:clv:shared"${this.shared(mine?.shared) ? " checked" : ""}><span>${clvEsc(this.t("crw_shared"))}</span></label><div class="acl-acts">${this.btn("keep", mine ? "bu_change" : "acl_save", "primary")}${mine ? this.btn("keepnew", "crw_keep_new") + this.btn("dropview", "of_grid_remove_short", "link", undefined, mine.name) : ""}</div></details>
      ${L.length ? (s.board ? this.board(src, L) : this.table(cols, L)) : `<p class="note">${clvEsc(this.t("crw_nothing"))}</p>`}${this.many(src, n)}${this.others()}`;
  }
  private shared(now = false): boolean { return this.f["shared"] === undefined ? now : this.f["shared"] === "1"; }
  private nameCell(r: ClRow): string { return `<label class="of-check"><input type="checkbox" data-act="of:clv:tick:${clvEsc(r.id)}"${this.chosen.has(r.id) ? " checked" : ""} aria-label="${clvEsc(`${this.t("rd_choose")}: ${r.name}`)}"></label><button class="link" data-act="of:clv:open:${clvEsc(r.id)}"><bdi>${clvEsc(r.name)}</bdi></button>`; }
  private table(cols: ClField[], L: ClRow[]): string {
    const s = this.s, rest = cols.filter((f) => f.id !== "name"), head = (f: ClField): string => `<th scope="col" aria-sort="${s.sort === f.id ? (s.up ? "ascending" : "descending") : "none"}"${f.type === "number" ? ' class="of-num"' : ""}><button class="link" data-act="of:clv:sort:${f.id}">${clvEsc(this.t(f.label))}${s.sort === f.id ? ` <span aria-hidden="true">${s.up ? "↑" : "↓"}</span>` : ""}</button></th>`;
    const first = this.X.source(s.source)!.fields[0]!; return `<table class="of-table of-stack clv-table"><thead><tr>${head(first)}${rest.map(head).join("")}</tr></thead><tbody>${L.map((r) => `<tr><td data-label="${clvEsc(this.t(first.label))}"><div class="clv-name">${this.nameCell(r)}</div></td>${rest.map((f) => `<td data-label="${clvEsc(this.t(f.label))}"${f.type === "number" ? ' class="of-num"' : ""}><bdi>${clvEsc(this.cell(f, r))}</bdi></td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  private board(src: ClSource, L: ClRow[]): string {
    const f = src.fields.find((x) => x.id === this.s.board)!, rest = this.s.cols.filter((k) => k !== "name" && k !== f.id).map((k) => src.fields.find((x) => x.id === k)!);
    return `<div class="of-board">${f.options!().map(([v, w]) => { const G = L.filter((r) => r.v[f.id] === v); return `<section class="of-col"><h2>${clvEsc(w)} (${G.length})</h2>${G.map((r) => `<div class="card"><div class="clv-name">${this.nameCell(r)}</div>${rest.map((x) => (r.v[x.id] ?? "") === "" ? "" : `<span class="note">${clvEsc(this.t(x.label))}: <bdi>${clvEsc(this.cell(x, r))}</bdi></span>`).join("")}</div>`).join("")}</section>`; }).join("")}</div>`;
  }
  private many(src: ClSource, n: number): string {
    const F = src.fields.filter((f) => f.change), f = F.find((x) => x.id === this.f["m_field"]) ?? F[0]!, last = this.X.last(this.c.who()), P = this.c.staff();
    return `<h2>${clvEsc(this.t("crw_many"))}</h2><section class="of-form" aria-label="${clvEsc(this.t("crw_many"))}"><p class="note" role="status">${clvEsc(this.t("dp_chosen", { n }))}</p><div class="acl-acts">${this.btn("all", "acl_choose_all")}${n ? this.btn("none", "sc_scr_clear", "link") : ""}</div>
      <div class="ivc-grid">${this.select("mf", "f:m_field", "sd_col_field", F.map((x) => [x.id, this.t(x.label)]), f.id)}${this.value("mv", "f:m_value", f.list ? "crw_put_on" : "sc_f_new_value", f, "", this.f["m_value"] ?? "")}</div><div class="acl-acts">${this.btn("many", "bu_change", "primary")}${last ? this.btn(`undo:${last.n}`, "of_undo") : ""}</div>
      <div class="ivc-grid">${this.box("mt", "f:m_task", "crd_add_task", this.t("crd_eg_task"), this.f["m_task"] ?? "")}${this.box("md", "f:m_due", "of_col_date", this.t("of_hint_date"), this.f["m_due"] ?? this.c.today(), "date")}${this.select("mo", "f:m_owner", "crw_owner", P, this.f["m_owner"] ?? this.c.who())}</div><div class="acl-acts">${this.btn("tasks", "crd_add_task")}${this.s.source === "deals" ? "" : this.btn("off", "crw_off", "link")}</div></section>`;
  }
  private others(): string {
    const P = this.c.staff(), C = this.c.crm(), off = C.takenOff();
    return `<details class="of-form"${this.f["o_hand"] ? " open" : ""}><summary>${clvEsc(this.t("crw_hand"))}</summary><div class="ivc-grid">${this.select("hf", "f:h_from", "acl_f_from", P, this.f["h_from"] ?? this.c.who())}${this.select("ht", "f:h_to", "acl_f_to", P, this.f["h_to"] ?? P[0]![0])}</div><div class="acl-acts">${this.btn("hand", "crw_hand_go", "primary")}</div></details>
      ${off.length ? `<h2>${clvEsc(this.t("crw_off_list"))}</h2><ul class="rows">${off.map((x) => `<li><span><bdi>${clvEsc(x.name)}</bdi></span>${this.btn(`back:${x.id}`, "crw_back", "link", undefined, x.name)}</li>`).join("")}</ul>` : ""}`;
  }

  // ---- acting ----------------------------------------------------------------------------------------------------------------------
  private say(ok: boolean, word: string, v?: Record<string, string | number>): void { this.note = { ok, text: this.t(word, v) }; }
  /** Everything one person looks after goes to another: companies, deals, leads and open tasks. */
  private hand(from: string, to: string, who: string): void {
    const C = this.c.crm(), t = this.c.day().giveAll(from, to, who); if (!t.ok) return this.say(false, t.why!); const D = this.c.deals(), L = this.c.leads();
    const a = C.liveAccounts().filter((x) => x.owner === from && C.setOwner(x.id, to, who).ok).length, d = D.visible(who).filter((x) => x.owner === from && !["won", "lost"].includes(x.stage) && D.change(x.n, { owner: to }, who).ok).length, l = L.leads.filter((x) => x.owner === from && L.reassign(x.n, to, who).ok).length;
    this.say(true, "crw_ok_hand", { a, d, l, t: t.id ?? 0 });
  }
  act(a: string): boolean {
    if (!a.startsWith("of:clv:")) return false; const [, , k = "", v = ""] = a.split(":"), s = this.s, who = this.c.who(), X = this.X; this.note = null; const src = X.source(s.source)!, picked = (): string[] => X.rows(s, who).filter((r) => this.chosen.has(r.id)).map((r) => r.id);
    if (k === "src") { this.s = X.fresh(v); this.view = 0; this.chosen.clear(); this.f = {}; }
    else if (k === "sample") this.c.sample(); else if (k === "first") this.jump = "crm_orgs";
    else if (k === "open") { if (s.source === "deals") { this.c.openDeal(v); this.jump = "crm_deals"; } else if (s.source === "people") { this.c.openPerson(v); this.jump = "crm_person"; } else { this.c.openAccount(v); this.jump = "crm_list"; } }
    else if (k === "sort") { if (s.sort === v) s.up = !s.up; else { s.sort = v; s.up = true; } }
    else if (k === "when") { this.f["o_when"] = "1"; if (s.when.length >= CL_LIMITS.when) this.say(false, "crw_why_many_when"); else { const f = src.fields.find((x) => !s.when.some((w) => w.field === x.id)) ?? src.fields[0]!; s.when.push({ field: f.id, op: CL_OPS[f.type][0]!, value: "" }); } }
    else if (k === "unwhen") s.when.splice(Number(v), 1);
    else if (k === "col") { this.f["o_cols"] = "1"; if (s.cols.includes(v)) { if (s.cols.length > 1) s.cols = s.cols.filter((x) => x !== v); else this.say(false, "crw_why_cols"); } else s.cols.push(v); }
    else if (k === "left") { this.f["o_cols"] = "1"; const i = s.cols.indexOf(v); if (i > 0) [s.cols[i - 1], s.cols[i]] = [s.cols[i]!, s.cols[i - 1]!]; }
    else if (k === "shared") { this.f["o_keep"] = "1"; this.f["shared"] = this.shared(X.views.find((x) => x.id === this.view)?.shared) ? "0" : "1"; }
    else if (k === "keep" || k === "keepnew") {
      this.f["o_keep"] = "1"; const old = X.views.find((x) => x.id === this.view), r = X.keep({ ...(k === "keep" && old ? { id: old.id } : {}), name: this.f["name"] ?? old?.name ?? "", shared: this.shared(old?.shared), shape: s }, who);
      if (r.ok) { this.view = r.id!; for (const x of ["name", "shared", "o_keep"]) delete this.f[x]; this.say(true, "gl_ok_view"); } else this.say(false, r.why!);
    }
    else if (k === "dropview") { const r = X.drop(this.view, who); if (r.ok) { this.view = 0; this.say(true, "gl_ok_removed"); } else this.say(false, r.why!); }
    else if (k === "tick") { if (!this.chosen.delete(v)) this.chosen.add(v); }
    else if (k === "all") for (const r of X.rows(s, who)) this.chosen.add(r.id); else if (k === "none") this.chosen.clear();
    else if (k === "many") {
      const F = src.fields.filter((f) => f.change), r = X.many(s.source, picked(), this.f["m_field"] ?? F[0]!.id, this.f["m_value"] ?? "", who);
      if (r.done || r.ok) { this.note = { ok: true, text: `${this.t("crw_ok_many", { n: r.done, m: r.refused.length })}${r.refused.length ? ` ${r.refused.slice(0, 5).map((x) => `${x.name}: ${this.t(x.why)}`).join(" ")}` : ""}` }; delete this.f["m_value"]; } else this.say(false, r.why!);
    }
    else if (k === "undo") { const r = X.undo(Number(v), who); if (r.ok) this.say(true, "crw_ok_undo", { n: r.done, m: r.left }); else this.say(false, r.why!); }
    else if (k === "tasks") {
      const ids = picked(), T = this.c.day(); let done = 0, why = ids.length ? "" : "crw_why_none"; for (const id of ids) { const r = T.addTask({ rec: id, text: this.f["m_task"] ?? "", due: this.f["m_due"] ?? this.c.today(), owner: this.f["m_owner"] ?? who }, who); if (r.ok) done++; else { why = r.why!; break; } }
      if (done && !why) { this.say(true, "crw_ok_many", { n: done, m: 0 }); delete this.f["m_task"]; } else this.say(false, why);
    }
    else if (k === "off") {
      const C = this.c.crm(); let done = 0; const no: string[] = []; for (const id of picked()) { const x = C.account(id) ?? C.contact(id), r = C.takeOff(id, who, this.c.inUse); if (r.ok) { done++; this.chosen.delete(id); } else no.push(`${x?.name}: ${this.t(r.why!)}`); }
      if (!done && !no.length) this.say(false, "crw_why_none"); else this.note = { ok: done > 0, text: `${this.t("crw_ok_many", { n: done, m: no.length })}${no.length ? ` ${no.slice(0, 5).join(" ")}` : ""}` };
    }
    else if (k === "back") { const r = this.c.crm().bringBack(v, who); if (r.ok) this.say(true, "acl_ok_kept"); else this.say(false, r.why!); }
    else if (k === "hand") { this.f["o_hand"] = "1"; this.hand(this.f["h_from"] ?? who, this.f["h_to"] ?? this.c.staff()[0]![0], who); }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:clv:")) return false; const [, , k = "", v = ""] = key.split(":"), s = this.s, src = this.X.source(s.source)!, w: ClWhen | undefined = s.when[Number(v)];
    if (k === "words") s.words = value; else if (k === "any") s.any = value === "1"; else if (k === "board") { s.board = value; this.f["o_cols"] = "1"; }
    else if (k === "view") { const x = this.X.viewsFor(this.c.who()).find((y) => String(y.id) === value); this.view = x?.id ?? 0; this.s = x ? structuredClone(x.shape) : this.X.fresh(s.source); this.chosen.clear(); this.f = {}; this.note = null; }
    else if (k === "wf" && w) { w.field = value; w.op = CL_OPS[src.fields.find((f) => f.id === value)!.type][0]!; w.value = ""; } else if (k === "wo" && w) { w.op = value; if (!CL_BARE.includes(value as "empty") && ["last", "next"].includes(value) !== /^\d{1,4}$/.test(w.value)) w.value = ""; } else if (k === "wv" && w) w.value = value;
    else if (k === "f") { this.f[v] = value; if (v === "m_field") delete this.f["m_value"]; } return true;
  }
}
