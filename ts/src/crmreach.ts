/** Reaching a customer from their page (claude/lynkomni-options-lynkcrm.md piece 4): one email to one person from the writer's own
 *  joined mailbox, only where that person said yes, with the writer's own signature; a call placed through the call partner, written
 *  down by itself with its length and never recorded; several steps as one button; and a photo of a business card read into a person
 *  that somebody checks before it is kept (the photo itself is not kept). Mailbox, calls and reading are doors to licensed partners;
 *  their answers alone move a message or a call on. */
import type { LiveCRM } from "./crmlive.js";
import { CRM_LIFECYCLES } from "./crmlive.js";
import { CD_TYPES } from "./crmday.js";
import type { LiveCrmDay } from "./crmday.js";

export const CX_LIMITS = { subject: 150, text: 5000, sign: 500, name: 40, steps: 5, buttons: 30, days: 365, many: 100, call: 86400 } as const;
export interface CxRes { ok: boolean; why?: string; id?: string }
export interface CxMail { id: string; to: string; by: string; subject: string; text: string; at: string; state: "sent" | "accepted" | "confirmed" | "failed" }
export interface CxCall { id: string; to: string; by: string; at: string; state: "sent" | "confirmed" | "failed"; seconds: number }
export type CxStep = { do: "write"; type: string; text: string } | { do: "task"; text: string; days: number } | { do: "label"; label: string } | { do: "stage"; stage: string } | { do: "follow" };
export interface CxButton { id: string; name: string; by: string; shared: boolean; steps: CxStep[] }
export interface CxCard { name: string; email: string; phone: string; title: string; company: string }
/** The partners' side: true when they took the request. What became of it comes later through mailAnswer and callAnswer. */
export interface CxDoors { mail: (m: CxMail & { email: string }) => boolean; mailboxOf: (who: string) => boolean; call: (c: CxCall & { phone: string }) => boolean; card: (bytes: Uint8Array) => CxCard | null }
const MAIL_ORDER = ["sent", "accepted", "confirmed"];

export class LiveCrmReach {
  mails: CxMail[] = []; calls: CxCall[] = []; buttons: CxButton[] = []; private signs = new Map<string, string>(); private n = 0;
  constructor(private crm: LiveCRM, private day: LiveCrmDay, private today: () => string, private doors: CxDoors) {}
  private leads = (who: string): boolean => ["owner", "manager"].includes(this.crm.people.find((p) => p.id === who)?.role ?? "");

  // ---- one email to one person -------------------------------------------------------------------------------------------------
  signature = (who: string): string => this.signs.get(who) ?? "";
  sign(text: string, who: string): CxRes { const s = text.trim(); if (s.length > CX_LIMITS.sign) return { ok: false, why: "crx_why_sign" }; if (s) this.signs.set(who, s); else this.signs.delete(who); return { ok: true }; }
  /** Why this person cannot be written to now, or null. */
  mailWhy(to: string, who: string): string | null { const c = this.crm.contact(to); return !c ? "crl_why_missing" : !c.email ? "crx_why_address" : !this.crm.mayContact(to, "email") ? "crx_why_yes" : !this.doors.mailboxOf(who) ? "crx_why_mailbox" : null; }
  mail(o: { to: string; subject: string; text: string }, who: string): CxRes {
    const why = this.mailWhy(o.to, who), subject = o.subject.trim(), body = o.text.trim(); if (why) return { ok: false, why }; if (!subject || subject.length > CX_LIMITS.subject) return { ok: false, why: "crx_why_subject" }; if (!body || body.length > CX_LIMITS.text) return { ok: false, why: "crx_why_text" };
    const s = this.signature(who), m: CxMail = { id: `M${++this.n}`, to: o.to, by: who, subject, text: s ? `${body}\n\n${s}` : body, at: this.today(), state: "sent" }; if (!this.doors.mail({ ...m, email: this.crm.contact(o.to)!.email })) return { ok: false, why: "crx_why_partner" };
    this.mails.push(m); this.day.write({ rec: o.to, type: "email", text: subject }, who); return { ok: true, id: m.id };
  }
  /** The partner's answer: a message only moves forward; confirmed and failed are its end. */
  mailAnswer(id: string, state: "accepted" | "confirmed" | "failed"): CxRes { const m = this.mails.find((x) => x.id === id); if (!m) return { ok: false, why: "crl_why_missing" }; if (["confirmed", "failed"].includes(m.state)) return { ok: true, id }; if (state === "failed" || MAIL_ORDER.indexOf(state) > MAIL_ORDER.indexOf(m.state)) m.state = state; return { ok: true, id }; }
  mailsTo = (to: string): CxMail[] => this.mails.filter((m) => m.to === to).reverse();

  // ---- a call --------------------------------------------------------------------------------------------------------------------
  /** A person who took back their yes to calls is not called; one who never said either way may be. */
  callWhy(to: string): string | null { const c = this.crm.contact(to), last = c?.consents.filter((x) => x.channel === "phone").at(-1); return !c ? "crl_why_missing" : !c.phone ? "crx_why_number" : last?.withdrawn ? "crx_why_no_calls" : null; }
  call(to: string, who: string): CxRes {
    const why = this.callWhy(to); if (why) return { ok: false, why }; if (this.calls.some((c) => c.by === who && c.state === "sent")) return { ok: false, why: "crx_why_ringing" };
    const c: CxCall = { id: `C${++this.n}`, to, by: who, at: this.today(), state: "sent", seconds: 0 }; if (!this.doors.call({ ...c, phone: this.crm.contact(to)!.phone })) return { ok: false, why: "crx_why_partner" }; this.calls.push(c); return { ok: true, id: c.id };
  }
  /** The call partner says how it ended; it is written down once, with the words given for its length or for nobody answering. */
  callAnswer(id: string, seconds: number | null, words: string): CxRes {
    const c = this.calls.find((x) => x.id === id); if (!c || (seconds !== null && (!Number.isSafeInteger(seconds) || seconds < 0 || seconds > CX_LIMITS.call))) return { ok: false, why: "crl_why_missing" }; if (c.state !== "sent") return { ok: true, id };
    c.state = seconds === null ? "failed" : "confirmed"; c.seconds = seconds ?? 0; this.day.write({ rec: c.to, type: "call", text: words }, c.by); return { ok: true, id };
  }
  ringing = (who: string): CxCall | undefined => this.calls.find((c) => c.by === who && c.state === "sent");

  // ---- several steps as one button -----------------------------------------------------------------------------------------------
  buttonsFor = (who: string): CxButton[] => this.buttons.filter((b) => b.shared || b.by === who).sort((a, b) => a.name.localeCompare(b.name));
  private stepWhy(s: CxStep): string | null {
    if (s.do === "write") return !s.text.trim() || s.text.length > 2000 ? "crd_why_text" : ![...CD_TYPES as readonly string[], ...this.day.kinds].includes(s.type) ? "crd_why_type" : null;
    if (s.do === "task") return !s.text.trim() || s.text.length > 2000 ? "crd_why_text" : !Number.isSafeInteger(s.days) || s.days < 0 || s.days > CX_LIMITS.days ? "crx_why_days" : null;
    return s.do === "label" ? (!s.label.trim() || s.label.length > 40 ? "crd_why_labels" : null) : s.do === "stage" ? ((CRM_LIFECYCLES as readonly string[]).includes(s.stage) ? null : "crl_why_lifecycle") : null;
  }
  setButton(o: { id?: string; name: string; shared: boolean; steps: CxStep[] }, who: string): CxRes {
    const old = o.id ? this.buttons.find((b) => b.id === o.id) : undefined, name = o.name.trim(); if (o.id && (!old || (old.by !== who && !(old.shared && this.leads(who))))) return { ok: false, why: "crw_why_view" };
    if (!name || name.length > CX_LIMITS.name) return { ok: false, why: "crx_why_name" }; if (!o.steps.length || o.steps.length > CX_LIMITS.steps) return { ok: false, why: "crx_why_steps" }; for (const s of o.steps) { const y = this.stepWhy(s); if (y) return { ok: false, why: y }; }
    if (!old && this.buttons.length >= CX_LIMITS.buttons) return { ok: false, why: "crx_why_buttons" }; const steps = structuredClone(o.steps); if (old) { Object.assign(old, { name, shared: o.shared, steps }); return { ok: true, id: old.id }; } const id = `B${++this.n}`; this.buttons.push({ id, name, by: who, shared: o.shared, steps }); return { ok: true, id };
  }
  dropButton(id: string, who: string): CxRes { const b = this.buttons.find((x) => x.id === id); if (!b || (b.by !== who && !(b.shared && this.leads(who)))) return { ok: false, why: "crw_why_view" }; this.buttons = this.buttons.filter((x) => x !== b); return { ok: true }; }
  /** Press a button for one or many customers. Each step goes through the rules of its own part; a customer whose step is refused is
   *  named, and a stage step leaves a person (who has none) as they are. */
  press(id: string, recs: readonly string[], who: string): CxRes & { done: number; refused: { rec: string; why: string }[] } {
    const b = this.buttonsFor(who).find((x) => x.id === id), refused: { rec: string; why: string }[] = []; let done = 0; if (!b || !recs.length || recs.length > CX_LIMITS.many) return { ok: false, why: !b ? "crw_why_view" : recs.length ? "crx_why_many" : "crw_why_none", done, refused };
    for (const rec of recs) {
      let why = this.crm.account(rec) || this.crm.contact(rec) ? "" : "crl_why_missing";
      for (const s of b.steps) { if (why) break; const r = s.do === "write" ? this.day.write({ rec, type: s.type, text: s.text }, who) : s.do === "task" ? this.day.addTask({ rec, text: s.text, due: this.after(s.days), owner: who }, who) : s.do === "label" ? this.day.setLabels(rec, [...this.day.labelsOf(rec), s.label], who) : s.do === "follow" ? (this.day.following(rec, who) ? { ok: true } : this.day.follow(rec, who)) : this.crm.account(rec) ? this.crm.editAccount(rec, "lifecycle", s.stage, who) : { ok: true }; if (!r.ok) why = r.why ?? "crl_why_missing"; }
      if (why) refused.push({ rec, why }); else done++;
    }
    return { ok: done > 0, ...(done ? {} : { why: refused[0]!.why }), done, refused };
  }
  private after(days: number): string { return new Date(Date.parse(`${this.today()}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10); }

  // ---- a business card -----------------------------------------------------------------------------------------------------------
  /** What the reading partner found; nothing is kept until somebody checked it. */
  read(bytes: Uint8Array): CxRes & { card?: CxCard } { if (!bytes.length || bytes.length > 10_485_760) return { ok: false, why: "ivd_why_file" }; const card = this.doors.card(bytes); return card ? { ok: true, card } : { ok: false, why: "crx_why_card" }; }
  /** The checked card becomes a person, joined to the company of that name, which is added when it is new. Somebody already there with
   *  this email or phone is not added twice. */
  keepCard(card: CxCard, who: string): CxRes {
    const had = this.crm.contactFor(card.email, card.phone); if (had) return { ok: false, why: "crx_why_known", id: had.id }; const name = card.company.trim(); let account = name ? this.crm.liveAccounts().find((a) => a.name.toLowerCase() === name.toLowerCase())?.id : undefined, made = "";
    if (name && !account) { const r = this.crm.addAccount({ name }, who); if (!r.ok) return { ok: false, why: r.why ?? "crl_why_name" }; account = made = r.id!; }
    const r = this.crm.addContact({ name: card.name, email: card.email, phone: card.phone, title: card.title, accounts: account ? [{ account, role: "" }] : [] }, who); if (!r.ok && made) this.crm.accounts = this.crm.accounts.filter((a) => a.id !== made); return r.ok ? { ok: true, id: r.id! } : { ok: false, why: r.why ?? "crl_why_missing" };
  }
}
