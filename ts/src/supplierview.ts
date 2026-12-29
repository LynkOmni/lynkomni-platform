/** LynkStock's supplier portal on the business side (enterprise step 7, Johnny's STK-01B; catalog/sourcing.v1.json portal): the
 *  suppliers' people with their roles, what suppliers sent for checking (evidence and certificates, accepted into the sourcing engine
 *  by an owner or a manager, or turned down with a reason), the release orders suppliers confirmed (late ones first) and the log of
 *  every view and action, refusals included; and "As your supplier sees it", the very page the supplier has in its own account
 *  (ts/src/supplierpage.ts). Pages are drawn only here, on the supplier portal engine (ts/src/supportal.ts) over LynkStock's sourcing
 *  engine, handed in, so what a supplier sees is what LynkStock holds. Words live in web/office (prefix sa_) and web/portal (su_).
 *  The host binds data-act (of:sa:...) and data-in (of:sa:...). */
import { glCountryDefaults } from "./glcore.js";
import { LiveSupplierPortal } from "./supportal.js";
import type { SuRole, SuView } from "./supportal.js";
import { LiveSupplierAccount, acAddMinutes } from "./supacclive.js";
import type { AcSupplierView } from "./supacclive.js";
import { SkSupplierPart } from "./supacctpart.js";
import type { CertKind, LiveSourcing, RegCheck, SrcDetail } from "./sourcelive.js";
import { suSentWhat, suSupplierHtml } from "./supplierpage.js";
import { frSupplierAct, frSupplierHtml } from "./fairpage.js";
import type { FrView } from "./fairview.js";
import { LiveFinder } from "./supfind.js";
import { fiStateWord, fiSupplierHtml } from "./supfindpage.js";
import { SOURCING } from "./sourcing.generated.js";
import { noticeHtml } from "./errorbox.js";
import { dayNumber, fromDayNumber } from "./books.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface SaCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; src: () => LiveSourcing; sampleSourcing: () => void; fair?: () => FrView; business?: () => string }
export const SA_PAGES = ["st_portal", "st_portal_supplier", "st_find"] as const;
const saEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The business's own people on these pages (the same team as LynkStock's other pages); a person's name is never translated. */
const SA_STAFF: readonly { id: string; name: string }[] = [{ id: "u-owner", name: "of_role_owner" }, { id: "u-jean", name: "of_sample_staff_2" }, { id: "u-amina", name: "of_sample_staff_1" }];
/** The sample supplier accounts (sample names, never translated). */
const SA_ACCOUNTS: Record<string, string> = { "acct-carl": "Carl", "acct-dana": "Dana", "acct-lena": "Lena" };
/** Whole minor units from typed money (two decimals at most). */
const saMinor = (s: string): number => { const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s.trim()); return m ? Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")) : NaN; };

export class SaView {
  who = "u-owner"; supplier = ""; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  f: Record<string, string> = {}; sf: Record<string, string> = {};
  private E: LiveSupplierPortal | null = null; private S: LiveSourcing | null = null; private AC: LiveSupplierAccount | null = null;
  /** Minutes the labelled sample moved its own clock on, so a sample auction can be tried from start to end. */
  shift = 0;
  private part = new SkSupplierPart();
  private FD: LiveFinder | null = null; private fdOf: LiveSupplierPortal | null = null;
  /** The supplier finder over the same portal: who may write and answer is the portal's own rule. */
  get D(): LiveFinder { const X = this.X; if (!this.FD || this.fdOf !== X) { this.FD = new LiveFinder(X, () => this.c.today); this.fdOf = X; } return this.FD; }
  private get me(): string { return this.c.business?.() || this.t("of_sample_business"); }
  /** A change of a supplier's own details waits for the shared step-up card (payout_change): the host shows it and calls passed(). */
  pending: (() => void) | null = null;
  passed(): void { const go = this.pending; this.pending = null; go?.(); }
  constructor(private c: SaCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  /** The portal over LynkStock's sourcing engine as it is now (a new portal only when the engine itself was replaced). */
  get X(): LiveSupplierPortal { const S = this.c.src(); if (!this.E || this.S !== S) { this.E = new LiveSupplierPortal(S); this.S = S; } return this.E; }
  now = (): string => acAddMinutes(`${this.c.today}T${new Date().toISOString().slice(11, 16)}`, this.shift);
  /** The supplier account (catalogues, ship notices, invoices, auctions) over the same portal and sourcing engine. */
  get A(): LiveSupplierAccount { const X = this.X; if (!this.AC || this.AC.portal !== X) { this.AC = new LiveSupplierAccount(X.src, X, this.now); this.shift = 0; } return this.AC; }
  /** Loads the suppliers' sample once, for the pages that build on it. */
  sample(): void { if (!this.X.people.length) this.loadSample(); }
  /** A file a supplier chose on the preview (its catalogue). */
  async fileIn(key: string, bytes: Uint8Array, name: string): Promise<boolean> { if (!key.startsWith("of:sa:s:catfile:")) return false; const me = this.X.person(this.supplier); this.note = null; if (me) this.part.note = await this.part.file(this.A, key.slice(16), bytes, name, this.cur(me.reg)); return true; }
  private cur(reg: string): string { return this.c.src().reg(reg)?.currency ?? ""; }
  title(page: string): string { return this.t(`of_page_${page}`); }
  reset(): void { this.note = null; }
  private say(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean {
    this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why && /^(su|sr|sp|so|acl)_/.test(r.why) ? r.why : "su_why_state") }; return r.ok;
  }
  private top(page: string, rule: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = `<label class="of-field acl-who" for="saWho"><span>${saEsc(this.t("acl_working_as"))}</span><select id="saWho" data-in="of:sa:who">${SA_STAFF.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${saEsc(this.t(p.name))}</option>`).join("")}</select></label>`;
    return `<h1>${saEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${saEsc(this.t("sa_sample_on"))}</span></p>` : ""}${page === "st_portal" ? who : ""}${n}<p class="note">${saEsc(this.t(rule))}</p>`;   // the note stays under the title, whichever part of the page made it
  }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}"${act === "invite" || act === "find:send" ? " data-send" : ""} data-act="of:sa:${saEsc(act)}">${saEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, eg: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${saEsc(this.t(label))}</span><input id="${id}"${/^(acct|fwhat|fqty|fday)$/.test(key) ? " data-must" : ""} data-in="of:sa:f:${key}" inputmode="${mode}" autocomplete="off" value="${saEsc(this.f[key] ?? "")}" placeholder="${saEsc(this.t("su_eg", { x: eg }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${saEsc(this.t(label))}</span><select id="${id}" data-in="of:sa:f:${key}">${opts.map(([a, b]) => `<option value="${saEsc(a)}"${a === v ? " selected" : ""}>${saEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${saEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${saEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${saEsc(this.t(title))}</h2>${rule ? `<p class="note">${saEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${saEsc(this.t("su_none"))}</p>`; }
  private rname(id: string): string { return this.c.src().reg(id)?.name ?? id; }
  private acct(a: string): string { return SA_ACCOUNTS[a] ?? a; }
  private whoName(id: string): string {
    const s = SA_STAFF.find((p) => p.id === id); if (s) return this.t(s.name);
    if (id.startsWith("portal:")) return this.acct(id.slice(7));
    const p = this.X.person(id); return p ? this.acct(p.account) : id;
  }

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    const S = this.c.src();
    if (!S.regs.length) return `${this.top(page, `sa_rule_${page}`)}<div class="of-empty"><p>${saEsc(this.t("sa_no_suppliers"))}</p><p class="note">${saEsc(this.t("sa_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
    if (page === "st_find") return this.findPage();
    return page === "st_portal_supplier" ? this.supplierPage() : this.adminPage();
  }
  private adminPage(): string {
    const X = this.X, S = this.c.src();
    const people = X.people.map((p) => [`<strong>${saEsc(this.acct(p.account))}</strong>`, saEsc(this.rname(p.reg)), saEsc(this.t(`su_role_${p.role}`)), saEsc(this.t(`su_ps_${p.state}`)),
      p.state === "removed" ? "" : `<span class="acl-acts">${p.state === "invited" ? this.btn(`join:${p.id}`, "sa_join_sample") : ""}${this.btn(`remove:${p.id}`, "sa_remove")}</span>`]);
    const regs = S.regs.filter((r) => r.state !== "rejected").map((r) => [r.id, r.name] as [string, string]);
    const roles = (Object.keys(SOURCING.portal.roles) as SuRole[]).map((r) => [r, this.t(`su_role_${r}`)] as [string, string]);
    const invite = `<div data-form><div class="acl-form">${this.field("saAcct", "acct", "su_f_account", "carl@contoso.example")}${this.select("saReg", "reg", "sa_f_supplier", regs)}${this.select("saRole", "role", "su_f_role", roles)}</div><div class="acl-acts">${this.btn("invite", "su_invite", "primary")}</div></div>`;
    const waiting = X.waiting().map((s) => [saEsc(s.day), saEsc(this.rname(s.reg)), `<bdi>${saEsc(suSentWhat(this.t, s))}${s.cert ? saEsc(` · ${this.t("su_expires_on", { day: s.cert.expires })}`) : ""}</bdi>${s.detail ? `<br><span class="note"><bdi>${saEsc(s.detail.from || this.t("su_no_bank"))}</bdi>${s.detail.field === "bank" ? `<br>${saEsc(this.t("sa_call_first"))}` : ""}</span>` : ""}`, `<span dir="ltr">${saEsc(s.ref)}</span>`,
      `<span class="acl-acts">${this.btn(`accept:${s.id}`, "sa_accept", "primary")}${this.btn(`turndown:${s.id}`, "sa_turn_down")}</span>`]);
    const why = waiting.length ? `<div class="acl-form">${this.field("saWhy", "why", "sa_f_why", this.t("sa_hint_why"))}</div>` : "";
    const conf = X.confirmations().map((c) => [`<span dir="ltr">${saEsc(c.release)}</span>`, saEsc(this.rname(c.reg)), saEsc(c.shipBy), saEsc(S.releases.find((r) => r.id === c.release)?.due ?? ""), `<strong>${saEsc(this.t(c.late ? "su_late" : "sa_on_time"))}</strong>`]);
    const log = [...X.log].reverse().slice(0, 20).map((l) => [saEsc(l.day), saEsc(this.whoName(l.person)), saEsc(l.reg ? this.rname(l.reg) : ""), saEsc(this.t(l.what === "detail" ? "su_det_title" : l.what === "profile" ? "su_find_title" : l.what === "answer" ? "fr_answer" : `sa_did_${l.what}`)), `<span dir="ltr">${saEsc(this.acct(l.ref))}</span>`, `<strong>${saEsc(this.t(l.ok ? "sa_allowed" : "sa_refused"))}</strong>`]);
    return `${this.top("st_portal", "sa_rule_st_portal")}
      ${this.section("sa_people", (people.length ? this.table(["su_col_account", "sa_col_supplier", "su_col_role", "su_col_state", "sa_col_action"], people) : this.none()) + invite, "sa_people_rule")}
      ${this.section("sa_waiting", (waiting.length ? this.table(["su_col_day", "sa_col_supplier", "su_col_what", "sa_col_ref", "sa_col_action"], waiting) : this.none()) + why, "sa_waiting_rule")}
      ${this.section("sa_confirmed", conf.length ? this.table(["su_col_no", "sa_col_supplier", "sa_col_ship_by", "su_col_due", "su_col_state"], conf) : this.none(), "sa_confirmed_rule")}
      ${this.section("sa_log", log.length ? this.table(["su_col_day", "sa_col_who", "sa_col_supplier", "sa_col_did", "sa_col_ref", "sa_col_result"], log) : this.none(), "sa_log_rule")}`;
  }
  private supplierPage(): string {
    const X = this.X, act = X.people.filter((p) => p.state === "active");
    const pick = `<div class="acl-form"><label class="of-field acl-who" for="saSup"><span>${saEsc(this.t("sa_as_supplier"))}</span><select id="saSup" data-in="of:sa:supplier">${act.length ? act.map((p) => `<option value="${saEsc(p.id)}"${p.id === this.supplier ? " selected" : ""}>${saEsc(`${this.acct(p.account)} · ${this.rname(p.reg)} · ${this.t(`su_role_${p.role}`)}`)}</option>`).join("") : `<option value="">${saEsc(this.t("sa_nobody_yet"))}</option>`}</select></label></div>`;
    const me = X.person(this.supplier)?.state === "active" ? X.person(this.supplier)! : act[0];
    if (!me) return `${this.top("st_portal_supplier", "sa_rule_st_portal_supplier")}${pick}${this.none()}`;
    this.supplier = me.id;
    const v = X.view(me.id, me.reg);
    return `${this.top("st_portal_supplier", "sa_rule_st_portal_supplier")}${pick}<div class="of-col">${suSupplierHtml("invitations" in v ? (v as SuView) : null, { t: this.t, money: (n) => this.c.money(n), icon: this.c.icon, prefix: "of:sa:s:", role: me.role }, this.sf)}${this.c.fair ? frSupplierHtml(this.c.fair().fair.forSupplier(me.reg), { t: this.t, money: (n) => this.c.money(n), icon: this.c.icon, prefix: "of:sa:s:", role: me.role }, this.c.fair().sf) : ""}${fiSupplierHtml(this.D.forSupplier(me.id, me.reg), { t: this.t, money: (n) => this.c.money(n), icon: this.c.icon, prefix: "of:sa:s:", role: me.role }, this.sf)}${this.partHtml(me.id, me.reg, me.role)}</div>`;
  }

  private findPage(): string {
    const D = this.D, t = this.t, f = this.f, found = D.find(f["fw"] ?? "", f["fc"] ?? "");
    const search = `<div class="acl-form">${this.field("saFw", "fw", "cw_f_need", t("su_find_items_eg"))}${this.field("saFc", "fc", "bu_f_country", "GB")}</div><div class="acl-acts">${this.btn("find:go", "sk_find_go", "primary")}</div>`;
    const cards = found.map((p) => `<div class="of-form"><h3>${saEsc(p.name)}</h3><p>${saEsc(p.about)}</p><p class="note">${saEsc(p.items.join(", "))} · <bdi>${saEsc(p.countries.join(", "))}</bdi></p>${f["fr"] === p.reg
      ? `<div data-form><div class="acl-form">${this.field("saFwhat", "fwhat", "cw_f_need", t("su_find_items_eg"))}${this.field("saFqty", "fqty", "su_col_qty", "500")}${this.field("saFday", "fday", "sk_f_needed", fromDayNumber(dayNumber(this.c.today) + 21), "numeric")}</div><div class="acl-acts">${this.btn("find:send", "su_send", "primary")}</div></div>`
      : `<div class="acl-acts">${this.btn(`find:ask:${p.reg}`, "sa_ask_price")}${this.btn(`find:report:${p.reg}`, "mk_report")}</div>`}</div>`).join("");
    const asked = D.asked(this.me).map((a) => [saEsc(a.day), saEsc(this.rname(a.reg)), saEsc(`${a.what} · ${a.qty}`), `<bdi>${saEsc(a.needed)}</bdi>`, `<strong>${saEsc(fiStateWord(t, a.state, a.answer))}</strong>`]);
    return `${this.top("st_find", "sa_rule_st_find")}<section class="of-form">${search}</section>${cards || `<p class="note">${saEsc(t("of_no_match"))}</p>`}
      ${this.section("sa_asked", asked.length ? this.table(["su_col_day", "sa_col_supplier", "su_col_what", "sk_f_needed", "su_col_state"], asked) : this.none())}`;
  }
  private findAct(p: string[]): boolean {
    const [k = "", v = ""] = p, D = this.D, f = this.f;
    if (k === "ask") { f["fr"] = v; f["fwhat"] = f["fw"] ?? ""; }
    else if (k === "send") { if (this.say(D.ask(this.me, f["fr"] ?? "", { what: f["fwhat"] ?? "", qty: f["fqty"] ?? "", needed: (f["fday"] ?? "").trim() }), "sa_ok_asked")) for (const x of ["fr", "fwhat", "fqty", "fday"]) delete f[x]; }
    else if (k === "report") this.say(D.report(this.who, v), "sa_ok_reported");
    else return k === "go";
    return true;
  }
  /** The supplier's side of the finder, on the preview. */
  private supplierFind(p: string[], person: string, reg: string): boolean {
    const [k = "", v = ""] = p, D = this.D, b = this.sf, was = D.forSupplier(person, reg)?.profile;
    if (k === "show") this.say(D.show(person, reg, { about: b["findabout"] ?? was?.about ?? "", items: b["finditems"] ?? was?.items.join(", ") ?? "", countries: b["findcountries"] ?? was?.countries.join(", ") ?? "" }), "su_find_on");
    else if (k === "hide") this.say(D.hide(person, reg), "su_find_off");
    else if (k === "answer") { if (this.say(D.answer(person, v, b[`findans:${v}`] ?? ""), "sa_ok_answered")) delete b[`findans:${v}`]; }
    else if (k === "no") this.say(D.answer(person, v, null), "sa_ok_answered");
    else return false;
    return true;
  }

  private partHtml(person: string, reg: string, role: SuRole): string {
    const v = this.A.viewFor(person, reg);
    return "auctions" in v ? this.part.html(v as AcSupplierView, { t: this.t, money: (n) => this.c.money(n), icon: this.c.icon, prefix: "of:sa:s:", role }, this.cur(reg)) : "";
  }

  // ---- the sample: LynkStock's sourcing sample with its suppliers' people, and a supplier that registers itself ----------------------
  private loadSample(): void {
    this.c.sampleSourcing();
    const S = this.c.src(), X = this.X, today = this.c.today, ahead = (n: number): string => fromDayNumber(dayNumber(today) + n);
    const s1 = S.regs.find((r) => r.state === "approved" && S.agreements.some((a) => a.reg === r.id && a.event)), s2 = S.regs.find((r) => r.state === "approved" && r.id !== s1?.id);
    if (s1) { const carl = X.invite("u-owner", "acct-carl", s1.id, "supplier_admin").id; if (carl) X.join(carl, "acct-carl"); this.supplier = carl ?? ""; }
    if (s2) X.invite("u-owner", "acct-dana", s2.id, "bidder");
    // A supplier registers itself and sends its documents; they wait for the business.
    const lena = X.signUp("acct-lena", { name: this.t("sa_sample_walkup"), legal_name: `${this.t("sa_sample_walkup")} Ltd`, tax_id: "GB1000071", country: "GB", currency: glCountryDefaults("GB")?.currency ?? "", terms: 30, bank: { iban: "GB33 BUKB 2020 1555 5555 55", holder: `${this.t("sa_sample_walkup")} Ltd` }, categories: [] }).id;
    const reg = lena ? X.supplierOf(lena) : null;
    if (lena && reg) {
      X.sendEvidence(lena, reg, "tax_registration", "LODOC-2001-0001-1002"); X.sendEvidence(lena, reg, "bank_letter", "LODOC-2001-0001-2000");
      X.sendCertificate(lena, reg, { kind: "quality", number: "ISO-9001-2041", expires: ahead(500) }, "LODOC-2001-0001-3008");
    }
    // A new release order on the awarded agreement, confirmed by its supplier two days after its due day.
    const ag = s1 ? S.agreements.find((a) => a.reg === s1.id && S.inForce(a)) : undefined;
    if (ag && s1 && this.supplier) { const r = S.release(ag.id, [{ sku: ag.lines[0]!.sku, qty: 20_000 }], ahead(7), "u-amina"); if (r.ok) X.confirmRelease(this.supplier, s1.id, r.id!, ahead(9)); }
    // Two suppliers let buyers find them; one question waits for the supplier's answer.
    const D = this.D, near = this.t("su_find_items_eg");
    if (lena && reg) { D.show(lena, reg, { about: this.t("su_find_about_eg"), items: near, countries: "GB, FR" }); D.ask(this.me, reg, { what: near.split(/[,،、，]/)[0]!, qty: "500", needed: ahead(21) }); }
    if (s1 && this.supplier) { D.show(this.supplier, s1.id, { about: this.t("su_find_about_eg"), items: near, countries: "GB, DE" }); D.ask(this.me, s1.id, { what: near.split(/[,،、，]/)[0]!, qty: "200", needed: ahead(14) }); }
    this.sampleOn = true;
  }

  // ---- actions -----------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:sa:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, f = this.f;
    this.note = null;
    if (k === "sample") { if (!X.people.length) this.loadSample(); }
    else if (k === "invite") { if (this.say(X.invite(this.who, (f["acct"] ?? "").trim(), f["reg"] || (this.c.src().regs.find((r) => r.state !== "rejected")?.id ?? ""), (f["role"] || "bidder") as SuRole), "sa_ok_invited")) f["acct"] = ""; }
    else if (k === "join") { const p = X.person(v); this.say(p ? X.join(v, p.account) : { ok: false }, "sa_ok_joined"); }
    else if (k === "remove") this.say(X.setRole(this.who, v, "removed"), "sa_ok_removed");
    else if (k === "accept") this.say(X.decide(this.who, v, true), "sa_ok_accepted");
    else if (k === "turndown") { if (this.say(X.decide(this.who, v, false, f["why"] ?? ""), "sa_ok_turned_down")) f["why"] = ""; }
    else if (k === "find") return this.findAct(parts.slice(3));
    else if (k === "s") return this.supplierAct(parts.slice(3));
    else return false;
    return true;
  }
  /** What the supplier does on the preview, through the portal engine exactly as on its own account. */
  private supplierAct(p: string[]): boolean {
    const [k = "", v = ""] = p, X = this.X, me = X.person(this.supplier), b = this.sf;
    if (!me) return false;
    if (k === "evidence") { if (this.say(X.sendEvidence(me.id, me.reg, (b["check"] || "tax_registration") as RegCheck, b["ref"] ?? ""), "su_ok_sent")) b["ref"] = ""; }
    else if (k === "cert") { if (this.say(X.sendCertificate(me.id, me.reg, { kind: (b["ckind"] || "quality") as CertKind, number: b["cnum"] ?? "", expires: (b["cexp"] ?? "").trim() }, b["cref"] ?? ""), "su_ok_sent")) { b["cnum"] = ""; b["cexp"] = ""; b["cref"] = ""; } }
    else if (k === "detail") {
      const fd = (b["dfield"] || "bank") as SrcDetail, s = (x: string): string => (b[x] ?? "").trim();
      const val = fd === "bank" ? { holder: s("dholder"), ...(s("diban") ? { iban: s("diban") } : { account: s("dacc"), ...(s("dcode") ? { bankCode: s("dcode") } : {}) }) } : s("dval");
      const go = (stepped: boolean): void => { const r = X.sendDetail(me.id, me.reg, fd, val, s("dref"), stepped); if (r.why === "step_up") { this.pending = () => go(true); return; } if (this.say(r, "su_ok_sent")) for (const x of ["dholder", "diban", "dacc", "dcode", "dref", "dval"]) delete b[x]; };
      go(false);
    } else if (k === "bid") {
      const e = this.c.src().event(v), prices = (e?.lines ?? []).map((_, i) => saMinor(b[`bid:${v}:${i}`] ?? ""));
      if (prices.some((x) => Number.isNaN(x))) this.say({ ok: false, why: "sr_why_bid_lines" }, "su_ok_bid");
      else this.say(X.bid(me.id, me.reg, v, prices, b[`bidnote:${v}`] ?? ""), "su_ok_bid");
    } else if (k === "confirm") this.say(X.confirmRelease(me.id, me.reg, v, (b[`ship:${v}`] ?? "").trim()), "su_ok_confirmed");
    else if (k === "invite") { if (this.say(X.invite(me.id, (b["acct"] ?? "").trim(), me.reg, (b["role"] || "bidder") as SuRole), "sa_ok_invited")) b["acct"] = ""; }
    else if (k === "find") return this.supplierFind(p.slice(1), me.id, me.reg);
    else if (k === "fr" && this.c.fair) {
      const F = this.c.fair(), may = X.allowed(me.id, me.reg, "documents", "evidence", v), r = may.ok ? frSupplierAct(F.fair, me.reg, me.id, p.slice(1), F.sf) : { ...may, word: "" }; if (!r) return false;
      this.note = r.ok ? { ok: true, text: this.t(r.word) } : { ok: false, text: this.t(r.why ?? "su_why_state") };
    }
    else { const r = this.part.act(p, this.A, me.id, me.reg, this.cur(me.reg)); if (!r) return false; this.note = r.text ? { ok: r.ok, text: this.t(r.text, r.vars) } : null; }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:sa:")) return false;
    const k = key.slice(6);
    if (k === "who") { this.who = value; this.note = null; return true; }
    if (k === "supplier") { this.supplier = value; this.note = null; return true; }
    if (k.startsWith("s:fr:f:") && this.c.fair) { this.c.fair().sf[k.slice(7)] = value; return k.startsWith("s:fr:f:a:"); }
    if (k.startsWith("s:sk:")) return this.part.input(k.slice(5), value);
    if (k.startsWith("s:f:")) { this.sf[k.slice(4)] = value; return ["s:f:check", "s:f:dfield", "s:f:ckind", "s:f:role"].includes(k); }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return k === "f:reg" || k === "f:role"; }
    return false;
  }
}
