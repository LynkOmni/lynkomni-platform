/** LynkAcc's bank feeds (enterprise step 11, Johnny's ERP-11C, requirement BNK-002; rules in catalog/gl.v1.json bank_feeds): statement
 *  lines that come in through an authorised account information provider, only while the business's consent at its bank is live.
 *  Consent is asked here and given on the bank's or the provider's own page; LynkOmni never sees a bank password and keeps only the
 *  provider's consent reference. Only the provider's answer, written by the cloud, makes a consent live, renews it or ends it. Every
 *  line joins once, whether it came by feed or by file. The provider is a door (BankFeed; ledger item bank_feeds). */
import { GL } from "./gl.generated.js";
import type { LiveBooks } from "./acclive.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { glDayOk } from "./glcore.js";

const BF = GL.bank_feeds;
export type BfState = (typeof BF.states)[number];
export interface BfRes { ok: boolean; why?: string; id?: string }
/** amount null: the provider wrote a sum that is not exactly whole minor units; a person looks at it. */
export interface BfLine { id: string; date: string; amount: number | null; ref: string; desc?: string; currency?: string | null }
/** The account information provider. It answers "pending" to a request; its real answer reaches the cloud as a signed notice. */
export interface BankFeed {
  start(requestId: string, country: string): { ok: boolean; state?: string };
  end(consentRef: string): { ok: boolean };
  /** null when the provider did not answer: then nothing counts as read. */
  lines(consentRef: string, since: string): BfLine[] | null;
}
/** SANDBOX: accepts a request, never claims a consent, and hands over only the sample lines put in it. */
export class SandboxBankFeed implements BankFeed {
  sample: Record<string, BfLine[]> = {}; ended: string[] = [];
  start(requestId: string, country: string): { ok: boolean; state?: string } { return requestId && (!country || /^[A-Z]{2}$/.test(country)) ? { ok: true, state: "pending" } : { ok: false }; }   // a sample runs before the business has said its country
  end(consentRef: string): { ok: boolean } { this.ended.push(consentRef); return { ok: !!consentRef }; }
  lines(consentRef: string, since: string): BfLine[] { return (this.sample[consentRef] ?? []).filter((l) => l.date >= since).map((l) => ({ ...l })); }
}
export interface BfConsent { id: string; acct: string; state: Exclude<BfState, "expired">; ref: string; from: string; until: string; by: string; renewing: boolean; endedBy: string | null; endedOn: string | null }
export interface BfPull { id: string; acct: string; consent: string; day: string; added: string[]; already: number; held: BfLine[]; by: string }
export interface BfLog { at: string; what: (typeof BF.log)[number]; ref: string; by: string }

export class LiveBankFeeds {
  consents: BfConsent[] = []; pulls: BfPull[] = []; log: BfLog[] = [];
  /** The provider's line id each bank line is tied to, by bank account, so a line joins once. */
  tied: Record<string, Record<string, string>> = {};
  private n = 0;
  /** `available` says whether a provider is signed in the business's country; `today` is the business's day. */
  constructor(private books: LiveBooks, private people: readonly { id: string; role: string }[], private feed: BankFeed, private today: () => string, private country: () => string, public available: () => boolean = () => true) {}
  private role = (who: string): string => this.people.find((p) => p.id === who)?.role ?? "";
  private note(what: BfLog["what"], ref: string, by: string): void { this.log.push({ at: this.today(), what, ref, by }); }
  /** The newest consent of a bank account. */
  consent(acct: string): BfConsent | null { return this.consents.filter((c) => c.acct === acct).at(-1) ?? null; }
  /** A live consent whose end day has passed is expired, without anyone writing it. */
  stateOf(c: BfConsent | null, day = this.today()): BfState | "none" { return !c ? "none" : c.state === "live" && c.until < day ? "expired" : c.state; }
  daysLeft(c: BfConsent, day = this.today()): number { return dayNumber(c.until) - dayNumber(day); }
  endsSoon(c: BfConsent, day = this.today()): boolean { return this.stateOf(c, day) === "live" && this.daysLeft(c, day) <= BF.renew_soon_days; }

  /** Asks the provider to start a consent for one bank account. The person then consents on the bank's own page. */
  ask(acct: string, by: string): BfRes {
    if (!this.available()) return { ok: false, why: "bf_soon" };
    if (!(BF.ask_roles as readonly string[]).includes(this.role(by))) return { ok: false, why: "fa_why_role" };
    if (!this.books.banks.codes().includes(acct)) return { ok: false, why: "acl_why_account" };
    const c = this.consent(acct), st = this.stateOf(c);
    if (st === "asked" || c?.renewing) return { ok: false, why: "bf_why_waiting" };
    const id = `BFC-${1000 + ++this.n}`;
    if (!this.feed.start(id, this.country()).ok) return { ok: false, why: "bf_soon" };
    if (st === "live") { c!.renewing = true; this.note("renew_asked", c!.id, by); return { ok: true, id: c!.id }; }   // renewing early keeps the feed running
    this.consents.push({ id, acct, state: "asked", ref: "", from: "", until: "", by, renewing: false, endedBy: null, endedOn: null });
    this.note(st === "expired" ? "renew_asked" : "asked", id, by); return { ok: true, id };
  }
  /** The provider's answer, written by the cloud alone: granted with its reference and end day, or refused. */
  answer(id: string, a: { granted: boolean; ref?: string; until?: string }): BfRes {
    const c = this.consents.find((x) => x.id === id), day = this.today();
    if (!c || !(c.state === "asked" || c.renewing)) return { ok: false, why: "fa_why_state" };
    if (!a.granted) { if (c.renewing) c.renewing = false; else c.state = "refused"; this.note("refused", id, "cloud"); return { ok: true, id }; }
    if (!a.ref || !a.until || !glDayOk(a.until) || a.until <= day || dayNumber(a.until) - dayNumber(day) > BF.max_days) return { ok: false, why: "fa_why_state" };
    const again = c.renewing; c.ref = a.ref; c.until = a.until; c.renewing = false;
    if (!again) { c.state = "live"; c.from = day; }
    this.note(again ? "renewed" : "granted", id, "cloud"); return { ok: true, id };
  }
  /** The business ends the feed: nothing more comes in from this moment, and the provider is told. */
  revoke(acct: string, by: string): BfRes {
    const c = this.consent(acct), st = this.stateOf(c);
    if (!c || !(st === "live" || st === "asked" || st === "expired")) return { ok: false, why: "fa_why_state" };
    if (!(BF.end_roles as readonly string[]).includes(this.role(by))) return { ok: false, why: "fa_why_role" };
    if (c.ref) this.feed.end(c.ref);
    c.state = "revoked"; c.renewing = false; c.endedBy = by; c.endedOn = this.today(); this.note("revoked", c.id, by); return { ok: true, id: c.id };
  }
  /** The bank or the provider reports that the consent was withdrawn there (cloud only). */
  revokedAtBank(id: string): BfRes {
    const c = this.consents.find((x) => x.id === id);
    if (!c || c.state !== "live") return { ok: false, why: "fa_why_state" };
    c.state = "revoked"; c.renewing = false; c.endedBy = "bank"; c.endedOn = this.today(); this.note("revoked_at_bank", id, "cloud"); return { ok: true, id };
  }
  /** What still waits for a person: each line once, though every pull looks a few days back, and none that came in later. */
  held(): { acct: string; line: BfLine }[] {
    const out = new Map<string, { acct: string; line: BfLine }>();
    for (const p of this.pulls) { const inNow = new Set(Object.values(this.tied[p.acct] ?? {})); for (const line of p.held) if (!inNow.has(line.id)) out.set(`${p.acct}/${line.id}`, { acct: p.acct, line }); }
    return [...out.values()];
  }
  /** Brings in the lines since the last ones (a person asks, or the cloud on its schedule). Refused without a live consent. A line
   *  already in is tied to it, never added again; one dated in a reconciled period is held back and shown. */
  pull(acct: string, by: string): BfRes & { added?: number; already?: number; held?: number } {
    const c = this.consent(acct), day = this.today(), B = this.books;
    if (this.stateOf(c, day) !== "live") { this.note("pull_refused", c?.id ?? acct, by); return { ok: false, why: "bf_why_consent" }; }
    const last = this.pulls.filter((p) => p.acct === acct).at(-1), since = fromDayNumber(Math.max(dayNumber(last?.day ?? c!.from) - 7, dayNumber(day) - BF.pull_days_max));
    const tied = this.tied[acct] ??= {}, known = new Set(Object.values(tied)), was = B.bankCode, pull: BfPull = { id: `BFP-${1000 + ++this.n}`, acct, consent: c!.id, day, added: [], already: 0, held: [], by };
    const norm = (r: string): string => r.toUpperCase().split(/\s+/).filter(Boolean).join(" ");
    const lines = this.feed.lines(c!.ref, since), money = B.bankCurrency(acct); if (!lines) { this.n--; this.note("pull_refused", c!.id, by); return { ok: false, why: "bf_why_waiting" }; }
    B.useBank(acct);
    try {
      for (const l of lines) {
        if (known.has(l.id)) continue;                                       // this very line came in an earlier pull
        if (!glDayOk(l.date) || !l.amount || !Number.isSafeInteger(l.amount) || (l.currency !== undefined && l.currency !== money)) { pull.held.push(l); continue; }
        const twin = B.bank.find((x) => B.onBank(x) && !(x.id in tied) && x.date === l.date && x.amount === l.amount && norm(x.ref) === norm(l.ref));
        if (twin) { tied[twin.id] = l.id; known.add(l.id); pull.already++; continue; }   // it came by file first
        const r = B.addBankLine({ date: l.date, amount: l.amount, ref: l.ref, ...(l.desc ? { desc: l.desc } : {}), again: true });
        if (r.ok) { tied[r.id!] = l.id; known.add(l.id); pull.added.push(r.id!); } else pull.held.push(l);
      }
    } finally { B.useBank(was); }
    this.pulls.push(pull); this.note("pulled", pull.id, by);
    return { ok: true, id: pull.id, added: pull.added.length, already: pull.already, held: pull.held.length };
  }
}
