/** LynkCRM's working customer master (owner rule 2026-12-02, catalog/requirements.v1.json C360-001, C360-002, C360-004, MDM-001,
 *  MDM-004; task CRM-01). Accounts with parents, subsidiaries and branches; contacts tied to one or more accounts; every change kept
 *  as a timeline line with who and when; likely duplicates found by the register's rule (crm.ts duplicates for people, name and
 *  country for organisations); a merge is previewed field by field, keeps the oldest record, takes the newest value of each field
 *  unless the person picks another, moves every link, and can be undone for the register's undo_days. Pairs a person marked
 *  "Not the same" never come back to the queue. Only an owner or manager merges or undoes. Nothing here is a typed figure: every
 *  count comes from records entered or imported. Public ids are LOCST- customer references (ts/src/ids.ts format). */
import { duplicates, normalise, consentOk } from "./crm.js";
import { CRM } from "./crm.generated.js";
import { format, luhnDigit } from "./idformat.js";
import { randomBelow } from "./emulator.js";

/** A random public id of a LynkCRM record type from the id registry (LOCST-, LOLEAD-, LODEAL-): random digits with the check
 *  digit, never sequential and never reused; a clash with one already given is drawn again. */
export function crmPublicId(code: "CST" | "LEAD" | "DEAL", used: Set<string>): string {
  for (;;) {
    const p11 = String(randomBelow(100000)).padStart(5, "0") + String(randomBelow(1000000)).padStart(6, "0");
    const id = format(code, p11 + luhnDigit(p11));
    if (!used.has(id)) { used.add(id); return id; }
  }
}
export const UNDO_DAYS = (CRM as unknown as { duplicates: { undo_days: number } }).duplicates.undo_days;

export type CrmRole = "owner" | "manager" | "staff";
export interface CrmPerson { id: string; role: CrmRole | string }
export const CRM_KINDS = ["company", "subsidiary", "branch"] as const;
export const CRM_LIFECYCLES = ["prospect", "customer", "partner", "former"] as const;
export const CRM_CHANNELS = ["email", "phone", "chat", "post"] as const;
export const ACCOUNT_FIELDS = ["name", "kind", "country", "address", "territory", "industry", "lifecycle", "plan"] as const;
export const CONTACT_FIELDS = ["name", "email", "phone", "title", "channel", "lang", "tz"] as const;
export type AccountField = typeof ACCOUNT_FIELDS[number];
export type ContactField = typeof CONTACT_FIELDS[number];

export interface Account {
  id: string; name: string; parent: string | null; kind: typeof CRM_KINDS[number]; country: string; address: string; territory: string; industry: string;
  lifecycle: typeof CRM_LIFECYCLES[number]; owner: string; team: string[]; plan: string; created: string; updated: string; gone?: string;
}
export interface Affiliation { account: string; role: string }
export interface Consent { channel: string; basis: string; withdrawn?: boolean; at: string }
export interface Contact {
  id: string; name: string; email: string; phone: string; title: string; reports_to: string | null; accounts: Affiliation[];
  channel: typeof CRM_CHANNELS[number]; lang: string; tz: string; consents: Consent[]; created: string; updated: string; gone?: string;
}
/** One line of the timeline and audit trail. */
export interface CrmEvent { n: number; at: string; who: string; kind: string; rec: string; field?: string; from?: string; to?: string }
export interface MergeRecord {
  n: number; kind: "account" | "contact"; keep: string; gone: string[]; at: string; who: string; undone: boolean;
  before: { accounts: Account[]; contacts: Contact[] };
  /** A person in this merge was deleted at their own request: their details are gone from here too, so it cannot be undone. */
  erased?: boolean;
}
export interface PreviewRow { field: string; values: { id: string; value: string }[]; chosen: string; why: "newest" | "picked" | "same" }
export interface Preview { kind: "account" | "contact"; keep: string; gone: string[]; rows: PreviewRow[]; moves: { contacts: number; children: number; reports: number } }
export interface Result { ok: boolean; id?: string; why?: string }
export interface ImportReport { good: number; problems: { row: number; why: string }[] }

const PENDING = "(joins with this file)";
/** A time zone name the device knows (the IANA names every browser and server share). */
export function tzOk(tz: string): boolean { try { new Intl.DateTimeFormat("en", { timeZone: tz.trim() }); return true; } catch { return false; } }
const twoLetters = /^[A-Z]{2}$/;
const emailLike = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digits = (s: string): string => s.replace(/\D/g, "");
const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** An organisation's name as compared for duplicates: one case, no punctuation, no company endings. */
export const orgKey = (name: string): string => normalise(name).replace(/[^\p{L}\p{N} ]/gu, "").replace(/\b(ltd|limited|inc|llc|plc|sa|gmbh|co)\b/gu, "").replace(/\s+/g, " ").trim();
const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export class LiveCRM {
  accounts: Account[] = []; contacts: Contact[] = []; log: CrmEvent[] = []; merges: MergeRecord[] = []; notSame = new Set<string>();
  private used = new Set<string>(); private eventN = 0;
  constructor(public people: readonly CrmPerson[], public today: () => string) {}

  // ---- ids, people, the trail ----------------------------------------------------------------------------------------------
  /** A random LOCST- customer reference (the id standard: random, check digit, never reused); a clash is drawn again. */
  private nextId(): string { return crmPublicId("CST", this.used); }
  private role(who: string): string | null { return this.people.find((p) => p.id === who)?.role ?? null; }
  private mayMerge(who: string): boolean { const r = this.role(who); return r === "owner" || r === "manager"; }
  private note(who: string, kind: string, rec: string, extra: Partial<CrmEvent> = {}): void {
    this.eventN++; this.log.push({ n: this.eventN, at: this.today(), who, kind, rec, ...extra });
  }
  /** A line on the trail from another LynkCRM engine (leads, deals): same numbering, who and when. */
  record(who: string, kind: string, rec: string, extra: Partial<CrmEvent> = {}): void { this.note(who, kind, rec, extra); }
  /** The live account kept under this name in this country (punctuation and company endings such as Ltd or Inc ignored). */
  accountNamed(name: string, country: string): Account | undefined { const k = orgKey(name); return this.liveAccounts().find((a) => orgKey(a.name) === k && a.country === country); }
  /** The live contact with this email (any case) or these phone digits. */
  contactFor(email: string, phone: string): Contact | undefined {
    const e = normalise(email), p = digits(phone);
    return this.liveContacts().find((c) => (e && normalise(c.email) === e) || (p.length >= 6 && digits(c.phone) === p));
  }
  account = (id: string): Account | undefined => this.accounts.find((a) => a.id === id && !a.gone);
  contact = (id: string): Contact | undefined => this.contacts.find((c) => c.id === id && !c.gone);
  liveAccounts = (): Account[] => this.accounts.filter((a) => !a.gone);
  liveContacts = (): Contact[] => this.contacts.filter((c) => !c.gone);

  // ---- accounts --------------------------------------------------------------------------------------------------------------
  private accountProblem(o: Partial<Account>, self: string | null = null): string | null {
    if (!(o.name ?? "").trim()) return "crl_why_name";
    if (o.country !== undefined && o.country !== "" && !twoLetters.test(o.country)) return "crl_why_country";
    if (o.parent) {
      if (!this.account(o.parent)) return "crl_why_parent";
      if (self && (o.parent === self || this.ancestors(o.parent).includes(self))) return "crl_why_circle";
    }
    if (o.kind && !(CRM_KINDS as readonly string[]).includes(o.kind)) return "crl_why_kind";
    if (o.lifecycle && !(CRM_LIFECYCLES as readonly string[]).includes(o.lifecycle)) return "crl_why_lifecycle";
    return null;
  }
  addAccount(o: Partial<Account>, who: string): Result {
    const why = this.accountProblem(o);
    if (why) return { ok: false, why };
    const now = this.today(), id = this.nextId();
    this.accounts.push({ id, name: o.name!.trim(), parent: o.parent || null, kind: o.kind ?? (o.parent ? "subsidiary" : "company"), country: o.country ?? "", address: (o.address ?? "").trim(),
      territory: o.territory ?? "", industry: o.industry ?? "", lifecycle: o.lifecycle ?? "prospect", owner: o.owner ?? who, team: o.team ?? [who], plan: o.plan ?? "",
      created: o.created ?? now, updated: o.updated ?? o.created ?? now });
    this.note(who, "created", id);
    return { ok: true, id };
  }
  editAccount(id: string, field: AccountField | "parent", value: string, who: string): Result {
    const a = this.account(id);
    if (!a) return { ok: false, why: "crl_why_missing" };
    const next = { ...a, [field]: field === "parent" ? (value || null) : value.trim() } as Account;
    const why = this.accountProblem(next, id);
    if (why) return { ok: false, why };
    const from = String(a[field] ?? ""), to = String(next[field] ?? "");
    if (from === to) return { ok: true, id };
    Object.assign(a, next, { updated: this.today() });
    this.note(who, "edited", id, { field, from, to });
    return { ok: true, id };
  }
  addTeam(id: string, person: string, who: string): Result {
    const a = this.account(id);
    if (!a || !this.people.some((p) => p.id === person)) return { ok: false, why: "crl_why_missing" };
    if (!a.team.includes(person)) { a.team.push(person); a.updated = this.today(); this.note(who, "team_added", id, { to: person }); }
    return { ok: true, id };
  }
  /** Who looks after a company; the person joins its team. */
  setOwner(id: string, person: string, who: string): Result {
    const a = this.account(id); if (!a || !this.people.some((p) => p.id === person)) return { ok: false, why: "crl_why_missing" };
    if (a.owner !== person) { const from = a.owner; a.owner = person; if (!a.team.includes(person)) a.team.push(person); a.updated = this.today(); this.note(who, "edited", id, { field: "owner", from, to: person }); }
    return { ok: true, id };
  }
  /** Takes a record off every list, by the owner or a manager; it can be brought back whole. A company other companies or people still
   *  belong to stays, and so does one the other services say is in use. */
  takeOff(id: string, who: string, inUse: (id: string) => boolean = () => false): Result {
    const x = this.account(id) ?? this.contact(id); if (!x) return { ok: false, why: "crl_why_missing" }; if (!this.mayMerge(who)) return { ok: false, why: "crd_why_role" };
    if (this.children(id).length || this.contactsAt(id).length || inUse(id)) return { ok: false, why: "crw_why_in_use" }; x.gone = "off"; x.updated = this.today(); this.note(who, "taken_off", id); return { ok: true, id };
  }
  takenOff = (): (Account | Contact)[] => [...this.accounts, ...this.contacts].filter((x) => x.gone === "off");
  bringBack(id: string, who: string): Result { const x = this.takenOff().find((y) => y.id === id); if (!x) return { ok: false, why: "crl_why_missing" }; if (!this.mayMerge(who)) return { ok: false, why: "crd_why_role" }; delete x.gone; x.updated = this.today(); this.note(who, "brought_back", id); return { ok: true, id }; }
  ancestors(id: string): string[] {
    const out: string[] = []; let cur = this.account(id)?.parent ?? null;
    while (cur && !out.includes(cur)) { out.push(cur); cur = this.account(cur)?.parent ?? null; }
    return out;
  }
  children = (id: string): Account[] => this.liveAccounts().filter((a) => a.parent === id);
  /** The whole group under a top account, depth first, with each account's depth. */
  tree(): { a: Account; depth: number }[] {
    const out: { a: Account; depth: number }[] = [], seen = new Set<string>();
    const walk = (a: Account, d: number): void => { if (seen.has(a.id)) return; seen.add(a.id); out.push({ a, depth: d }); for (const c of this.children(a.id).sort((x, y) => x.name.localeCompare(y.name))) walk(c, d + 1); };
    for (const top of this.liveAccounts().filter((a) => !a.parent || !this.account(a.parent)).sort((x, y) => x.name.localeCompare(y.name))) walk(top, 0);
    return out;
  }
  contactsAt = (account: string): Contact[] => this.liveContacts().filter((c) => c.accounts.some((x) => x.account === account));

  // ---- contacts --------------------------------------------------------------------------------------------------------------
  private contactProblem(o: Partial<Contact>): string | null {
    if (!(o.name ?? "").trim()) return "crl_why_name";
    if (o.email && !emailLike.test(o.email.trim())) return "crl_why_email";
    if (o.phone && digits(o.phone).length < 6) return "crl_why_phone";
    if ((o.accounts ?? []).some((x) => !this.account(x.account))) return "crl_why_account";
    if (o.reports_to && !this.contact(o.reports_to)) return "crl_why_reports";
    if (o.channel && !(CRM_CHANNELS as readonly string[]).includes(o.channel)) return "crl_why_channel";
    if (o.tz && !tzOk(o.tz)) return "crl_why_tz";
    return null;
  }
  addContact(o: Partial<Contact>, who: string): Result {
    const why = this.contactProblem(o);
    if (why) return { ok: false, why };
    const now = this.today(), id = this.nextId();
    this.contacts.push({ id, name: o.name!.trim(), email: (o.email ?? "").trim(), phone: (o.phone ?? "").trim(), title: o.title ?? "", reports_to: o.reports_to ?? null,
      accounts: o.accounts ?? [], channel: o.channel ?? "email", lang: o.lang ?? "", tz: (o.tz ?? "").trim(), consents: o.consents ?? [], created: o.created ?? now, updated: o.updated ?? o.created ?? now });
    this.note(who, "created", id);
    return { ok: true, id };
  }
  editContact(id: string, field: ContactField, value: string, who: string): Result {
    const c = this.contact(id);
    if (!c) return { ok: false, why: "crl_why_missing" };
    const next = { ...c, [field]: value.trim() } as Contact, why = this.contactProblem(next);
    if (why) return { ok: false, why };
    if (c[field] === next[field]) return { ok: true, id };
    const from = String(c[field]); Object.assign(c, next, { updated: this.today() });
    this.note(who, "edited", id, { field, from, to: String(next[field]) });
    return { ok: true, id };
  }
  link(contact: string, account: string, role: string, who: string): Result {
    const c = this.contact(contact);
    if (!c || !this.account(account)) return { ok: false, why: "crl_why_account" };
    if (!c.accounts.some((x) => x.account === account)) { c.accounts.push({ account, role: role.trim() }); c.updated = this.today(); this.note(who, "linked", contact, { to: account }); }
    return { ok: true, id: contact };
  }
  consent(contact: string, channel: string, given: boolean, who: string): Result {
    const c = this.contact(contact);
    if (!c) return { ok: false, why: "crl_why_missing" };
    c.consents.push({ channel, basis: "asked", ...(given ? {} : { withdrawn: true }), at: this.today() });
    this.note(who, given ? "consent_given" : "consent_withdrawn", contact, { field: channel });
    return { ok: true, id: contact };
  }
  /** Deletes a person at their own request (catalog/customer-data.v1.json): their details leave the record, every record merged into it,
   *  the change history and the copies kept for undoing a merge. The lines of what happened stay, without the person's details. */
  eraseContact(id: string, who: string): Result {
    if (!this.contacts.some((c) => c.id === id && (!c.gone || c.gone === "off"))) return { ok: false, why: "crl_why_missing" };
    const all = new Set([id]); for (let grew = true; grew;) { grew = false; for (const c of this.contacts) if (c.gone && all.has(c.gone) && !all.has(c.id)) { all.add(c.id); grew = true; } }
    for (const c of this.contacts) {
      if (all.has(c.id)) Object.assign(c, { name: "", email: "", phone: "", title: "", lang: "", tz: "", reports_to: null, accounts: [], consents: [], gone: "erased" });
      else if (c.reports_to && all.has(c.reports_to)) c.reports_to = null;
    }
    for (const e of this.log) if (all.has(e.rec) && (CONTACT_FIELDS as readonly string[]).includes(e.field ?? "") && e.kind === "edited") { delete e.from; delete e.to; }
    for (const m of this.merges) {
      if (m.kind === "contact" && (all.has(m.keep) || m.gone.some((g) => all.has(g)))) { m.before = { accounts: [], contacts: [] }; m.erased = true; }
      else m.before.contacts = m.before.contacts.filter((c) => !all.has(c.id)).map((c) => (c.reports_to && all.has(c.reports_to) ? { ...c, reports_to: null } : c));
    }
    this.note(who, "erased", id);
    return { ok: true, id };
  }
  mayContact = (contact: string, channel: string, marketing = false): boolean => consentOk(this.contact(contact)?.consents ?? [], channel, marketing);

  // ---- duplicates and the review queue --------------------------------------------------------------------------------------
  private contactGroups(): string[][] {
    const orgOf = (c: Contact): string => this.account(c.accounts[0]?.account ?? "")?.name ?? "";
    return duplicates(this.liveContacts().map((c) => ({ id: c.id, email: c.email || undefined, phone_fp: digits(c.phone) || undefined, name: c.name, org: orgOf(c), created: c.created })));
  }
  private accountGroups(): string[][] {
    const by = new Map<string, string[]>();
    for (const a of this.liveAccounts()) {
      const k = orgKey(a.name) + "|" + a.country;
      by.set(k, [...(by.get(k) ?? []), a.id]);
    }
    return [...by.values()].filter((g) => g.length > 1);
  }
  /** Groups still waiting for a person: likely the same, not yet merged, not marked Not the same. */
  queue(): { kind: "account" | "contact"; ids: string[] }[] {
    const keep = (g: string[]): string[] => g.filter((id, i) => g.some((o, j) => j !== i && !this.notSame.has(pairKey(id, o))));
    return [...this.accountGroups().map((g) => ({ kind: "account" as const, ids: keep(g) })), ...this.contactGroups().map((g) => ({ kind: "contact" as const, ids: keep(g) }))]
      .filter((g) => g.ids.length > 1);
  }
  markNotSame(ids: readonly string[], who: string): void {
    for (const a of ids) for (const b of ids) if (a < b) this.notSame.add(pairKey(a, b));
    for (const id of ids) this.note(who, "not_same", id);
  }
  /** What a merge would do, before anything changes: the oldest record is kept; each field takes the newest value unless picked. */
  preview(kind: "account" | "contact", ids: readonly string[], picks: Record<string, string> = {}): Preview | null {
    const recs = (kind === "account" ? ids.map((i) => this.account(i)) : ids.map((i) => this.contact(i))).filter(Boolean) as (Account | Contact)[];
    if (recs.length < 2) return null;
    const at = (r: Account | Contact): number => (kind === "account" ? this.accounts.indexOf(r as Account) : this.contacts.indexOf(r as Contact));   // order of entry breaks ties on the same day
    const oldest = [...recs].sort((a, b) => a.created.localeCompare(b.created) || at(a) - at(b))[0]!;
    const newest = [...recs].sort((a, b) => b.updated.localeCompare(a.updated) || at(b) - at(a));
    const fields = (kind === "account" ? ACCOUNT_FIELDS : CONTACT_FIELDS) as readonly string[];
    const rows: PreviewRow[] = fields.map((field) => {
      const values = recs.map((r) => ({ id: r.id, value: String((r as unknown as Record<string, unknown>)[field] ?? "") }));
      const distinct = new Set(values.map((v) => v.value).filter((v) => v !== ""));
      const picked = picks[field], pickedOk = picked !== undefined && values.some((v) => v.value === picked);
      const newestVal = newest.map((r) => String((r as unknown as Record<string, unknown>)[field] ?? "")).find((v) => v !== "") ?? "";
      return { field, values, chosen: pickedOk ? picked! : newestVal, why: distinct.size <= 1 ? "same" : pickedOk ? "picked" : "newest" };
    });
    const gone = recs.filter((r) => r.id !== oldest.id).map((r) => r.id);
    const moves = kind === "account"
      ? { contacts: this.liveContacts().filter((c) => c.accounts.some((x) => gone.includes(x.account))).length, children: this.liveAccounts().filter((a) => a.parent && gone.includes(a.parent)).length, reports: 0 }
      : { contacts: 0, children: 0, reports: this.liveContacts().filter((c) => c.reports_to && gone.includes(c.reports_to)).length };
    return { kind, keep: oldest.id, gone, rows, moves };
  }
  merge(kind: "account" | "contact", ids: readonly string[], who: string, picks: Record<string, string> = {}): Result {
    if (!this.mayMerge(who)) return { ok: false, why: "crl_why_merge_role" };
    const p = this.preview(kind, ids, picks);
    if (!p) return { ok: false, why: "crl_why_missing" };
    const all = [p.keep, ...p.gone];
    const before = { accounts: this.accounts.filter((a) => all.includes(a.id) || (a.parent !== null && all.includes(a.parent))).map((a) => structuredClone(a)),
      contacts: this.contacts.filter((c) => all.includes(c.id) || c.accounts.some((x) => all.includes(x.account)) || (c.reports_to !== null && all.includes(c.reports_to))).map((c) => structuredClone(c)) };
    const now = this.today();
    if (kind === "account") {
      const keep = this.account(p.keep)!;
      for (const r of p.rows) (keep as unknown as Record<string, unknown>)[r.field] = r.chosen;
      for (const g of p.gone) {
        const ga = this.account(g)!;
        for (const t of ga.team) if (!keep.team.includes(t)) keep.team.push(t);
        for (const c of this.liveContacts()) c.accounts = c.accounts.map((x) => (x.account === g ? { ...x, account: keep.id } : x)).filter((x, i, arr) => arr.findIndex((y) => y.account === x.account) === i);
        for (const a of this.liveAccounts()) if (a.parent === g) a.parent = keep.id;
        if (keep.parent === g) keep.parent = ga.parent;
        ga.gone = keep.id;
      }
      keep.updated = now;
    } else {
      const keep = this.contact(p.keep)!;
      for (const r of p.rows) (keep as unknown as Record<string, unknown>)[r.field] = r.chosen;
      for (const g of p.gone) {
        const gc = this.contact(g)!;
        for (const x of gc.accounts) if (!keep.accounts.some((y) => y.account === x.account)) keep.accounts.push(x);
        keep.consents = [...keep.consents, ...gc.consents].sort((a, b) => a.at.localeCompare(b.at));
        for (const c of this.liveContacts()) if (c.reports_to === g) c.reports_to = keep.id;
        gc.gone = keep.id;
      }
      keep.updated = now;
    }
    this.eventN++;
    this.merges.push({ n: this.eventN, kind, keep: p.keep, gone: p.gone, at: now, who, undone: false, before });
    this.note(who, "merged", p.keep, { to: p.gone.join(",") });
    for (const g of p.gone) this.note(who, "merged_into", g, { to: p.keep });
    return { ok: true, id: p.keep };
  }
  /** Undo a merge within the register's undo window: every record it touched goes back exactly as it was. */
  undo(n: number, who: string): Result {
    if (!this.mayMerge(who)) return { ok: false, why: "crl_why_merge_role" };
    const m = this.merges.find((x) => x.n === n && !x.undone);
    if (!m || m.erased) return { ok: false, why: "crl_why_missing" };
    if (daysBetween(m.at, this.today()) > UNDO_DAYS) return { ok: false, why: "crl_why_undo_late" };
    for (const a of m.before.accounts) { const i = this.accounts.findIndex((x) => x.id === a.id); if (i >= 0) this.accounts[i] = structuredClone(a); }
    for (const c of m.before.contacts) { const i = this.contacts.findIndex((x) => x.id === c.id); if (i >= 0) this.contacts[i] = structuredClone(c); }
    m.undone = true;
    this.note(who, "unmerged", m.keep, { to: m.gone.join(",") });
    return { ok: true, id: m.keep };
  }
  undoOpen = (m: MergeRecord): boolean => !m.undone && !m.erased && daysBetween(m.at, this.today()) <= UNDO_DAYS;

  /** The record's timeline, newest first: its own lines and those of records merged into it. */
  timeline(id: string): CrmEvent[] {
    const into = new Set([id, ...this.accounts.filter((a) => a.gone === id).map((a) => a.id), ...this.contacts.filter((c) => c.gone === id).map((c) => c.id)]);
    return this.log.filter((e) => into.has(e.rec)).sort((a, b) => b.n - a.n);
  }

  // ---- records from an earlier system (enterprise step 11, MIG-002) --------------------------------------------------------------
  /** What was done before LynkCRM, kept with its own date: an activity on a contact, or a campaign already sent. */
  past: { id: string; kind: "activity" | "campaign"; contact: string | null; at: string; text: string; n: number }[] = [];
  bringPast(o: { kind: "activity" | "campaign"; contact: string | null; at: string; text: string; n?: number }, who: string): Result {
    if (o.contact && !this.contact(o.contact)) return { ok: false, why: "crl_why_missing" };
    if (!o.text.trim()) return { ok: false, why: "crl_why_name" };
    const id = `past-${this.past.length + 1}`; this.past.push({ id, kind: o.kind, contact: o.contact, at: o.at, text: o.text.trim(), n: o.n ?? 0 });
    if (o.contact) this.note(who, "past_activity", o.contact, { to: o.text.trim(), from: o.at });
    return { ok: true, id };
  }
  /** A yes or no given earlier keeps its own day; the newest answer on a channel is the one that counts, and a no is never lost. */
  bringConsent(contact: string, channel: string, given: boolean, at: string, who: string): Result {
    const c = this.contact(contact); if (!c) return { ok: false, why: "crl_why_missing" };
    if (!(CRM_CHANNELS as readonly string[]).includes(channel)) return { ok: false, why: "crl_why_channel" };
    c.consents.push({ channel, basis: "asked", ...(given ? {} : { withdrawn: true }), at }); c.consents.sort((a, b) => a.at.localeCompare(b.at) || Number(!!a.withdrawn) - Number(!!b.withdrawn));
    this.note(who, given ? "consent_given" : "consent_withdrawn", contact, { field: channel }); return { ok: true, id: contact };
  }
  // ---- bringing many in at once ----------------------------------------------------------------------------------------------
  /** Checks every row first; nothing joins on a dry run, and on a real run only the good rows join, each problem kept with its row. */
  importAccounts(rows: readonly Record<string, string>[], who: string, dry: boolean): ImportReport {
    const problems: { row: number; why: string }[] = []; let good = 0;
    const byName = new Map(this.liveAccounts().map((a) => [normalise(a.name), a.id]));
    rows.forEach((r, i) => {
      const parentName = (r["parent"] ?? "").trim(), parent = parentName ? byName.get(normalise(parentName)) ?? null : null;
      if (parentName && !parent) { problems.push({ row: i + 1, why: "crl_why_parent" }); return; }
      const o: Partial<Account> = { name: r["name"] ?? "", parent, country: (r["country"] ?? "").trim().toUpperCase(), address: r["address"] ?? "", territory: r["territory"] ?? "", industry: r["industry"] ?? "",
        ...(r["kind"] ? { kind: r["kind"] as Account["kind"] } : {}), ...(r["lifecycle"] ? { lifecycle: r["lifecycle"] as Account["lifecycle"] } : {}) };
      const why = this.accountProblem(o.parent === PENDING ? { ...o, parent: null } : o);
      if (why) { problems.push({ row: i + 1, why }); return; }
      good++;
      if (dry) byName.set(normalise(o.name!), PENDING);                         // a later row may name this one as its parent
      else { const res = this.addAccount(o, who); if (res.ok && res.id) byName.set(normalise(o.name!), res.id); }
    });
    if (!dry && good) this.note(who, "imported", "", { to: String(good) });
    return { good, problems };
  }
  importContacts(rows: readonly Record<string, string>[], who: string, dry: boolean): ImportReport {
    const problems: { row: number; why: string }[] = []; let good = 0;
    const byName = new Map(this.liveAccounts().map((a) => [normalise(a.name), a.id]));
    rows.forEach((r, i) => {
      const accName = (r["account"] ?? "").trim(), acc = accName ? byName.get(normalise(accName)) : undefined;
      if (accName && !acc) { problems.push({ row: i + 1, why: "crl_why_account" }); return; }
      const o: Partial<Contact> = { name: r["name"] ?? "", email: r["email"] ?? "", phone: r["phone"] ?? "", title: r["title"] ?? "",
        accounts: acc ? [{ account: acc, role: r["role"] ?? "" }] : [], ...(r["channel"] ? { channel: r["channel"] as Contact["channel"] } : {}), lang: r["lang"] ?? "", tz: r["tz"] ?? "" };
      const why = this.contactProblem(o);
      if (why) { problems.push({ row: i + 1, why }); return; }
      good++;
      if (!dry) this.addContact(o, who);
    });
    if (!dry && good) this.note(who, "imported", "", { to: String(good) });
    return { good, problems };
  }

  // ---- a sample group, entered through the same actions ----------------------------------------------------------------------
  /** A parent with 12 subsidiaries and branches, contacts at them, and planted likely duplicates (labelled Sample on screen). */
  loadSample(who: string): void {
    const day = (n: number): string => { const d = new Date(Date.parse(this.today()) - n * 864e5); return d.toISOString().slice(0, 10); };
    const P = (o: Partial<Account>, age: number): string => { const r = this.addAccount({ ...o, created: day(age), updated: day(age) }, who); return r.ok ? r.id! : ""; };
    const top = P({ name: "Halden Group", country: "US", address: "1 Harbour Way, Seattle", territory: "Americas", industry: "Technology", lifecycle: "customer" }, 400);
    const subs: [string, string, string][] = [["Halden Cloud", "US", "Americas"], ["Halden Devices", "IE", "EMEA"], ["Halden Logistics", "DE", "EMEA"],
      ["Halden Software", "IN", "APAC"], ["Halden Services", "JP", "APAC"], ["Halden Retail", "GB", "EMEA"], ["Halden Labs", "CA", "Americas"],
      ["Halden Finance", "SG", "APAC"], ["Halden Africa", "RW", "EMEA"], ["Halden Brasil", "BR", "Americas"], ["Halden France", "FR", "EMEA"], ["Halden Mexico", "MX", "Americas"]];
    const ids = subs.map(([name, country, territory], i) => P({ name, parent: top, kind: "subsidiary", country, territory, industry: "Technology", lifecycle: "customer", ...(name === "Halden Logistics" ? { address: "8 Hafenstrasse, Hamburg" } : {}) }, 380 - i));
    P({ name: "Halden Logistics Ltd.", country: "DE", address: "22 Speicherweg, Hamburg", territory: "EMEA", industry: "Transport", lifecycle: "customer" }, 30);   // planted: the same company typed again, at a newer address
    P({ name: "Halden Devices Dublin", parent: ids[1]!, kind: "branch", country: "IE", territory: "EMEA", lifecycle: "customer" }, 200);
    const C = (o: Partial<Contact>, age: number): string => { const r = this.addContact({ ...o, created: day(age), updated: day(age) }, who); return r.ok ? r.id! : ""; };
    const cfo = C({ name: "Maya Lindqvist", email: "maya.lindqvist@halden.example", phone: "+1 425 555 0101", title: "Chief Financial Officer", accounts: [{ account: top, role: "decision_maker" }], lang: "en", tz: "America/Los_Angeles" }, 390);
    C({ name: "Arjun Mehta", email: "arjun.mehta@halden.example", phone: "+91 80 5550 2020", title: "Head of Procurement", reports_to: cfo, accounts: [{ account: ids[3]!, role: "buyer" }], lang: "en", tz: "Asia/Kolkata" }, 300);
    C({ name: "Sophie Laurent", email: "sophie.laurent@halden.example", phone: "+33 1 55 50 30 30", title: "IT Director", accounts: [{ account: ids[10]!, role: "user" }], lang: "fr", tz: "Europe/Paris" }, 250);
    C({ name: "Kenji Sato", email: "kenji.sato@halden.example", phone: "+81 3 5550 4040", title: "Operations Lead", accounts: [{ account: ids[4]!, role: "user" }], lang: "ja", tz: "Asia/Tokyo" }, 220);
    C({ name: "Maya Lindqvist", email: "MAYA.LINDQVIST@halden.example", title: "CFO", accounts: [{ account: top, role: "decision_maker" }], lang: "en" }, 20);   // planted: same email, other case
    C({ name: "A. Mehta", phone: "+91 80 5550 2020", title: "Procurement", accounts: [{ account: ids[3]!, role: "buyer" }], lang: "en" }, 10);                    // planted: same phone
    C({ name: "Sophie Laurent", email: "s.laurent@other.example", title: "Consultant", accounts: [{ account: ids[6]!, role: "advisor" }], lang: "fr" }, 5);           // same name, other company: not the same
    this.consent(cfo, "email", true, who);
  }
}
