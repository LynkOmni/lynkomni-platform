/** One payment run across several companies of a group (enterprise step 10; catalog/requirements.v1.json AP-005; rules in
 *  catalog/p2p.v1.json group_run; Johnny's task ERP-02C). LynkAcc's engine on each company's own LiveAP (ts/src/aplive.ts): a group run
 *  holds one ordinary payment run per company, so every check, approval, bank file, answer and remittance is that company's own and
 *  is worked only once, there. This part adds what only a group has: which bank account belongs to which company (one each, kept by
 *  an owner or manager and approved by a second person), the same supplier bill entered in two companies (held in both until a person
 *  who entered neither says which one owes it), totals by currency (never converted) and one view of where each company stands. A
 *  person acts in a company only with the role they have there. */
import { P2P } from "./p2p.generated.js";
import { LiveAP } from "./aplive.js";
import type { ApRes, PayRunX } from "./aplive.js";
import { bankKey, bankProblem } from "./suplive.js";
import type { SupBank } from "./suplive.js";
import type { LiveBooks } from "./acclive.js";

export interface GpCompany { code: string; name: string; readonly currency: string; books: LiveBooks; ap: LiveAP; bank: SupBank | null }
export interface GpBankChange { id: string; code: string; bank: SupBank; by: string; at: string; state: "waiting" | "approved" | "refused"; decidedBy: string; why: string }
export type GpPartState = "prepared" | "approved" | "sent" | "done" | "withdrawn";
export interface GpPart { code: string; run: string; why: string }
export interface GpRun { id: string; dueBy: string; by: string; at: string; parts: GpPart[]; left: { code: string; why: string }[] }
export interface GpTwin { key: string; supplierBank: string; number: string; total: number; currency: string; bills: { code: string; bill: string; supplier: string; number: string; by: string }[]; owner: string; reason: string; decidedBy: string }
export interface GpLog { at: string; who: string; what: "company" | "bank_asked" | "bank_approved" | "bank_refused" | "prepared" | "approved" | "sent" | "withdrawn" | "twin" | "refused"; ref: string; why: string }

const GP_CODE = new RegExp(P2P.group_run.code);

export class LiveGroupPay {
  companies: GpCompany[] = []; changes: GpBankChange[] = []; runs: GpRun[] = []; log: GpLog[] = [];
  private owners = new Map<string, { code: string; reason: string; by: string }>();   // which company owes a bill entered in two
  private n = 0;
  constructor(private today: () => string) {}
  company = (code: string): GpCompany | undefined => this.companies.find((c) => c.code === code);
  run = (id: string): GpRun | undefined => this.runs.find((r) => r.id === id);
  roleIn = (code: string, who: string): string => this.company(code)?.ap.people.find((p) => p.id === who)?.role ?? "";
  private may = (code: string, who: string, roles: readonly string[]): boolean => roles.includes(this.roleIn(code, who));
  private note(who: string, what: GpLog["what"], ref: string, why = ""): void { this.log.push({ at: this.today(), who, what, ref, why }); }
  private no(who: string, ref: string, why: string): ApRes { this.note(who, "refused", ref, why); return { ok: false, why }; }

  // ---- companies and the account each one pays from -------------------------------------------------------------------------------
  /** Joins a company with its own books. Its code goes into its run numbers from now on. */
  join(o: { code: string; name: string; books: LiveBooks; ap: LiveAP }, by: string): ApRes {
    const code = o.code.trim().toUpperCase();
    if (!GP_CODE.test(code)) return this.no(by, code, "gp_why_code");
    if (!o.name.trim()) return this.no(by, code, "gp_why_code");
    if (this.companies.some((c) => c.code === code || c.books === o.books || c.ap === o.ap)) return this.no(by, code, "gp_why_code");
    if (!o.ap.people.some((p) => p.id === by && (P2P.group_run.keepers as readonly string[]).includes(p.role))) return this.no(by, code, "gp_why_keeper");
    o.ap.code = code;
    const c: GpCompany = { code, name: o.name.trim(), get currency() { return this.books.gl.entity.currency; }, books: o.books, ap: o.ap, bank: null };
    this.companies.push(c);
    // these hold for every run of the company, its own page's too: a twin bill is never paid, and only its own account pays
    o.ap.holdOut = (bill) => this.holds(code, bill);
    o.ap.own = () => (c.bank && !this.bankWaiting(code) ? { name: c.name, currency: c.currency, ...(c.bank.iban ? { iban: c.bank.iban } : { account: c.bank.account ?? "", bankCode: c.bank.bankCode ?? "" }) } : null);
    o.ap.notOurs = (d) => (c.bank && !this.bankWaiting(code) && d.currency === c.currency && bankKey({ holder: d.name, ...(d.iban ? { iban: d.iban } : { account: d.account ?? "", bankCode: d.bankCode ?? "" }) }) === bankKey(c.bank) ? null : "gp_why_not_own_account");
    this.note(by, "company", code);
    return { ok: true, id: code };
  }
  /** Asks for the account a company pays from. It counts only once a second person approves it, and one account is never two companies'. */
  askBank(code: string, bank: SupBank, by: string): ApRes {
    const c = this.company(code);
    if (!c) return this.no(by, code, "acl_why_state");
    if (!this.may(code, by, P2P.group_run.keepers)) return this.no(by, code, "gp_why_keeper");
    const bad = bankProblem(bank) ?? this.shared(code, bank);
    if (bad) return this.no(by, code, bad);
    if (this.changes.some((x) => x.code === code && x.state === "waiting")) return this.no(by, code, "acl_why_waiting_already");
    this.n++;
    const id = `GB-${1000 + this.n}`;
    this.changes.push({ id, code, bank: { ...bank, holder: bank.holder.trim() }, by, at: this.today(), state: "waiting", decidedBy: "", why: "" });
    this.note(by, "bank_asked", code);
    return { ok: true, id };
  }
  private shared(code: string, bank: SupBank): string | null {
    const k = bankKey(bank);
    return this.companies.some((c) => c.code !== code && c.bank && bankKey(c.bank) === k) || this.changes.some((x) => x.code !== code && x.state === "waiting" && bankKey(x.bank) === k) ? "gp_why_account_shared" : null;
  }
  decideBank(id: string, yes: boolean, who: string, why = ""): ApRes {
    const x = this.changes.find((c) => c.id === id && c.state === "waiting");
    if (!x) return this.no(who, id, "acl_why_state");
    if (who === x.by) return this.no(who, x.code, "so_why_own");
    if (!this.may(x.code, who, P2P.group_run.keepers)) return this.no(who, x.code, "gp_why_keeper");
    if (!yes && !why.trim()) return this.no(who, x.code, "so_why_reason");
    const bad = yes ? this.shared(x.code, x.bank) : null;
    if (bad) return this.no(who, x.code, bad);
    x.state = yes ? "approved" : "refused"; x.decidedBy = who; x.why = why.trim();
    if (yes) this.company(x.code)!.bank = x.bank;
    this.note(who, yes ? "bank_approved" : "bank_refused", x.code, x.why);
    return { ok: true, id };
  }
  /** Nothing is paid from a company's old account while a change to it waits. */
  bankWaiting = (code: string): boolean => this.changes.some((x) => x.code === code && x.state === "waiting");

  // ---- the same supplier bill in two companies ----------------------------------------------------------------------------------
  /** Bills with the same number (in any spelling), total and currency, from suppliers paid into the same account, in more than one company. */
  twins(): GpTwin[] {
    const by = new Map<string, GpTwin>();
    for (const c of this.companies) for (const m of c.ap.meta) {
      const b = c.ap.bill(m.id), s = c.ap.sups.find(m.supplier), k = bankKey(s?.bank ?? null);
      if (!b || !k || ["void", "rejected"].includes(b.state)) continue;
      const total = b.net + b.tax, key = [k, m.norm, total, m.currency].join("|");
      const t = by.get(key) ?? { key, supplierBank: k, number: b.number, total, currency: m.currency, bills: [], owner: "", reason: "", decidedBy: "" };
      t.bills.push({ code: c.code, bill: m.id, supplier: m.supplier, number: b.number, by: b.by }); by.set(key, t);
    }
    return [...by.values()].filter((t) => new Set(t.bills.map((x) => x.code)).size > 1).map((t) => { const o = this.owners.get(t.key); return o ? { ...t, owner: o.code, reason: o.reason, decidedBy: o.by } : t; });
  }
  private holds(code: string, bill: string): string | null {
    const t = this.twins().find((x) => x.bills.some((b) => b.code === code && b.bill === bill));
    return !t ? null : !t.owner ? "gp_why_twin_open" : t.owner !== code ? "gp_why_twin_other" : null;
  }
  /** Says which company owes a bill entered in two: an owner or manager in every company concerned who entered none of them. */
  settleTwin(key: string, code: string, reason: string, who: string): ApRes {
    const t = this.twins().find((x) => x.key === key);
    if (!t || !t.bills.some((b) => b.code === code)) return this.no(who, code, "acl_why_state");
    if (t.bills.some((b) => b.by === who)) return this.no(who, t.number, "acl_why_own");
    if (!t.bills.every((b) => this.may(b.code, who, P2P.group_run.keepers))) return this.no(who, t.number, "gp_why_keeper");
    if (!reason.trim()) return this.no(who, t.number, "so_why_reason");
    this.owners.set(key, { code, reason: reason.trim(), by: who });
    this.note(who, "twin", `${t.number} ${code}`, reason.trim());
    return { ok: true, id: key };
  }

  // ---- the run ------------------------------------------------------------------------------------------------------------------
  /** One group run: an ordinary payment run in each chosen company. A company that cannot take part is left out with its reason. */
  propose(dueBy: string, codes: readonly string[], by: string): ApRes {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueBy)) return this.no(by, "", "acl_why_date");
    const parts: GpPart[] = [], left: GpRun["left"] = [];
    for (const code of [...new Set(codes)]) {
      const c = this.company(code);
      if (!c) { left.push({ code, why: "acl_why_state" }); continue; }
      const why = !this.may(code, by, P2P.group_run.preparers) ? "gp_why_no_role" : this.bankWaiting(code) ? "gp_why_bank_waiting" : !c.bank ? "gp_why_no_bank" : null;
      if (why) { left.push({ code, why }); continue; }
      const r = c.ap.propose(dueBy, by);
      if (r.ok) parts.push({ code, run: r.id!, why: "" }); else left.push({ code, why: r.why ?? "acl_why_state" });
    }
    if (!parts.length) return this.no(by, "", left[0]?.why ?? "acl_why_nothing_due");
    this.n++;
    const id = `GPR-${1000 + this.n}`;
    this.runs.push({ id, dueBy, by, at: this.today(), parts, left });
    this.note(by, "prepared", id);
    return { ok: true, id };
  }
  part(id: string, code: string): PayRunX | undefined { const p = this.run(id)?.parts.find((x) => x.code === code); return p ? this.company(code)?.ap.run(p.run) : undefined; }
  /** Approves one company's part, with the role the person has in that company and never by the person who prepared it. */
  approve(id: string, code: string, who: string): ApRes {
    const p = this.part(id, code);
    if (!p) return this.no(who, id, "acl_why_state");
    const r = this.company(code)!.ap.approveRun(p.id, who);
    if (!r.ok) return this.no(who, `${id} ${code}`, r.why ?? "acl_why_state");
    this.note(who, "approved", `${id} ${code}`);
    return r;
  }
  /** Takes one company out of a run that it has not sent, with a reason; the others go on. */
  withdraw(id: string, code: string, reason: string, who: string): ApRes {
    const p = this.part(id, code);
    if (!p) return this.no(who, id, "acl_why_state");
    const r = this.company(code)!.ap.withdraw(p.id, who, reason);
    if (!r.ok) return this.no(who, `${id} ${code}`, r.why ?? "acl_why_state");
    this.note(who, "withdrawn", `${id} ${code}`, reason.trim());
    return r;
  }
  /** Sends every approved part, each as its own bank file from its own company's account. A part still waiting stays; a part the
   *  partner refuses keeps its reason and can be sent again. */
  send(id: string, who: string): ApRes & { sent: string[]; waiting: string[] } {
    const g = this.run(id), sent: string[] = [], waiting: string[] = [];
    if (!g) return { ...this.no(who, id, "acl_why_state"), sent, waiting };
    let why = "";
    for (const p of g.parts) {
      const c = this.company(p.code)!, r = c.ap.run(p.run)!;
      if (r.state === "prepared") { waiting.push(p.code); continue; }
      if (r.state !== "approved") continue;
      const bad = !this.may(p.code, who, P2P.group_run.preparers) ? "gp_why_no_role" : this.bankWaiting(p.code) ? "gp_why_bank_waiting" : !c.bank ? "gp_why_no_bank" : null;
      if (bad) { p.why = bad; why ||= bad; continue; }
      const s = c.ap.send(r.id, c.ap.own()!);
      p.why = s.ok ? "" : s.why ?? "ap_why_partner";
      if (s.ok) sent.push(p.code); else why ||= p.why;
    }
    if (!sent.length) return { ...this.no(who, id, why || (waiting.length ? "ap_why_not_approved" : "acl_why_state")), sent, waiting };
    this.note(who, "sent", `${id} ${sent.join(" ")}`);
    return { ok: true, id, sent, waiting };
  }
  /** The payment partner's answer for one payment of one company (written by the cloud). A reference of another company is refused. */
  answer(id: string, code: string, e2e: string, state: "accepted" | "confirmed" | "failed", reason = ""): ApRes {
    const p = this.part(id, code);
    return p ? this.company(code)!.ap.answer(p.id, e2e, state, reason) : { ok: false, why: "acl_why_state" };
  }
  partState(r: PayRunX): GpPartState { return r.state === "prepared" || r.state === "approved" || r.state === "withdrawn" ? r.state : r.state === "confirmed" || r.state === "failed" ? "done" : "sent"; }
  /** Where the whole run stands: the least far of the parts still in it. */
  state(id: string): GpPartState {
    const g = this.run(id), live = (g?.parts ?? []).map((p) => this.partState(this.part(id, p.code)!)).filter((s) => s !== "withdrawn");
    return (["prepared", "approved", "sent", "done"] as const).find((s) => live.includes(s)) ?? "withdrawn";
  }
  /** What the run pays, by currency: asked for, and paid on the partner's confirmation. Never converted, never added across currencies. */
  totals(id: string): { currency: string; total: number; paid: number; payments: number }[] {
    const out = new Map<string, { currency: string; total: number; paid: number; payments: number }>();
    for (const p of this.run(id)?.parts ?? []) {
      const r = this.part(id, p.code)!, cur = this.company(p.code)!.currency;
      if (r.state === "withdrawn") continue;
      const t = out.get(cur) ?? { currency: cur, total: 0, paid: 0, payments: 0 };
      t.total += r.total; t.payments += r.items.length; t.paid += r.items.filter((x) => x.state === "confirmed").reduce((s, x) => s + x.amount, 0); out.set(cur, t);
    }
    return [...out.values()].sort((a, b) => (a.currency < b.currency ? -1 : 1));
  }
  /** Each company's payables against its own books: what the supplier list says is owed, the suppliers account, and whether they agree. */
  agree(): { code: string; name: string; currency: string; list: number; control: number; agrees: boolean; suspense: number }[] {
    return this.companies.map((c) => { const k = c.books.controls(); return { code: c.code, name: c.name, currency: c.currency, list: k.payables_list, control: k.payables_control, agrees: k.payables_agree, suspense: k.suspense }; });
  }
}
