/** LynkCRM's customer data under purpose limits (enterprise step 11, Johnny's CRM-07B; requirements CDP-001, CDP-002, PRV-001; rules
 *  in catalog/customer-data.v1.json, read through ts/src/customerdata.generated.ts).
 *  People: records of LynkCRM, LynkGrow and forms that are likely the same person, with the evidence and how sure it is. Nothing joins
 *  by itself; an owner or a manager joins, a join only links records, and it is undone within the register's days.
 *  Purposes: what a person does is kept only for a purpose they agreed to (or that their purchase needs), for that purpose's days.
 *  Audiences: one purpose each, approved by someone other than the maker, handed only to a use with the same purpose.
 *  Countries: a country's marketing and keeping rule counts only once its legal review is recorded by someone other than its
 *  proposer; until then the safe defaults apply, and a rule only ever tightens the need to be asked.
 *  Requests and holds: see, correct, delete and move; deleting needs a second person and never touches what is under legal hold.
 *  The engine brings in only its register; the services are doors handed in (cdCrmSource, cdGrowSource, cdFormSource). */
import { CUSTOMER_DATA } from "./customerdata.generated.js";
import type { LiveCRM } from "./crmlive.js";
import type { LiveGrow } from "./growlive.js";
import type { LiveGrowth } from "./growthlive.js";

const CD = CUSTOMER_DATA;
const CD_DAY = 1440;
export type CdPurpose = keyof typeof CD.purposes;
export type CdEventKind = keyof typeof CD.events;
export type CdUse = keyof typeof CD.audience.uses;
export type CdChannel = keyof typeof CD.channels;
export type CdLeft = (typeof CD.left_out)[number];
export type CdLevel = keyof typeof CD.match.levels;
export type CdEvidence = keyof typeof CD.match.evidence;
export type CdKind = (typeof CD.requests.kinds)[number];
export type CdReqState = (typeof CD.requests.states)[number];
export type CdAudState = (typeof CD.audience.states)[number];
export type CdLogKind = (typeof CD.log)[number];
export interface CdRes { ok: boolean; why?: string; id?: string; value?: number }
export interface CdPerson { id: string; role: string }
/** A record as its own service keeps it, read when it is needed and never copied here. */
export interface CdRecord { key: string; name: string; email: string; phone: string; org: string; country: string; /** The person has the app, so an in-app message can reach them. */ app?: boolean }
/** A person's consent for a channel in one service: the times in minutes on this engine's clock. */
export interface CdConsent { channel: string; given: boolean; at: number }
export interface CdSource {
  id: string;
  records(): readonly CdRecord[];
  /** The record a key now stands for (a record merged inside its own service points to the one kept); null when it is gone. */
  resolve(key: string): string | null;
  consents(key: string): readonly CdConsent[];
  /** A stop that always wins (do not contact, unsubscribed, a bounce or a complaint). */
  stopped(key: string, channel: CdChannel): boolean;
  /** Everything the service keeps on the person, for their own copy. */
  copy(key: string): Record<string, unknown>;
  correct(key: string, field: string, value: string, who: string): boolean;
  /** Removes the person's details for good; what the law requires to stay is named (never silently). */
  erase(key: string, who: string): readonly string[];
}
export interface CdRef { source: string; key: string }
export interface CdProfile { id: string; links: CdRef[] }
export interface CdMatch { a: CdRef; b: CdRef; score: number; level: CdLevel; evidence: CdEvidence[] }
export interface CdJoin { n: number; at: number; who: string; a: CdRef; b: CdRef; score: number; reason: string; undone: boolean; before: CdProfile[]; after: string }
export interface CdEvent { id: string; ref: CdRef; kind: CdEventKind; purpose: CdPurpose; about: string; at: number; until: number }
export interface CdPermission { ref: CdRef; purpose: CdPurpose; given: boolean; at: number; how: string }
export interface CdCondition { kind: CdEventKind; min: number; days: number }
export interface CdAudience { id: string; name: string; purpose: CdPurpose; conditions: CdCondition[]; maker: string; approver: string; state: CdAudState }
export interface CdActivation { id: string; audience: string; use: CdUse; channel: CdChannel; at: number; who: string; matched: number; handed: number; left: Partial<Record<CdLeft, number>>; ref: string; /** Record references only, so a person's copy can say what they were part of. */ people: string[] }
export interface CdCountry { country: string; channels_off: string[]; keep_days: number | null; request_days: number; source: string; by: string; at: number; state: (typeof CD.country.states)[number]; reviewer: string; review: string; until: number }
export interface CdHold { id: string; ref: CdRef; reason: string; by: string; at: number; lifted: string }
export interface CdRequest { id: string; ref: CdRef; kind: CdKind; at: number; due: number; state: CdReqState; by: string; how: string; asker: string; changes: Record<string, string>; answer: Record<string, unknown> | null; kept: string[]; closed: number; why: string }
export interface CdLog { at: number; who: string; kind: CdLogKind; ref: string; why: string }
/** Where an audience is handed: LynkGrow's own segment (which checks consent, stops and caps again on every send). */
export interface CdHandover { hand(name: string, refs: readonly CdRef[], who: string): CdRes }

const cdNorm = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}@. ]/gu, " ").replace(/\s+/g, " ").trim();
const cdDigits = (s: string): string => s.replace(/\D/g, "");
const cdKey = (r: CdRef): string => `${r.source}:${r.key}`;
const cdPair = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** An email that is one person's: a shared mailbox (info@, sales@) says nothing about who somebody is. */
export const cdOwnEmail = (email: string): string => { const e = email.trim().toLowerCase(), box = e.split("@")[0] ?? ""; return e.includes("@") && !(CD.match.shared_mailboxes as readonly string[]).includes(box) ? e : ""; };
/** A country's code and the numbers of days are whole; a contact detail is never kept in what an event is about. */
const cdDetail = (s: string): boolean => /@/.test(s) || /\d(?:[\s().-]?\d){6,}/.test(s);

/** How alike two records are: the evidence and the whole-number score (0 to 100). */
export function cdScore(a: CdRecord, b: CdRecord): { score: number; evidence: CdEvidence[] } {
  const W = CD.match.evidence, ev: CdEvidence[] = [], ea = cdOwnEmail(a.email), pa = cdDigits(a.phone), pb = cdDigits(b.phone), na = cdNorm(a.name), nb = cdNorm(b.name), oa = cdNorm(a.org);
  if (ea && ea === cdOwnEmail(b.email)) ev.push("email");
  if (pa.length >= CD.match.phone_min_digits && pa === pb) ev.push("phone");
  if (na && na === nb) ev.push("name"); else if (na && nb && !na.split(" ").some((w) => w.length > 1 && nb.split(" ").includes(w))) ev.push("other_name");
  if (oa && oa === cdNorm(b.org)) ev.push("organisation");
  if (a.country && b.country && a.country !== b.country) ev.push("other_country");
  return { score: Math.max(0, Math.min(100, ev.reduce((s, e) => s + W[e], 0))), evidence: ev };
}
export const cdLevel = (score: number): CdLevel | null => (Object.keys(CD.match.levels) as CdLevel[]).find((l) => score >= CD.match.levels[l]) ?? null;

export class LiveCustomerData {
  profiles: CdProfile[] = []; joins: CdJoin[] = []; notSame = new Set<string>(); events: CdEvent[] = []; permissions: CdPermission[] = []; refused: Partial<Record<CdEventKind, number>> = {};
  audiences: CdAudience[] = []; activations: CdActivation[] = []; countries: CdCountry[] = []; holds: CdHold[] = []; requests: CdRequest[] = []; log: CdLog[] = [];
  private n = 0;
  constructor(public people: readonly CdPerson[], public sources: readonly CdSource[], public now: () => number, public handover: CdHandover | null = null) {}
  private id(p: string): string { this.n++; return `${p}${this.n}`; }
  private role(who: string): string { return this.people.find((p) => p.id === who)?.role ?? ""; }
  private works(who: string): boolean { const r = this.role(who); return !!r && r !== "auditor"; }
  decides = (who: string): boolean => (CD.decide as readonly string[]).includes(this.role(who));
  private note(who: string, kind: CdLogKind, ref: string, why = ""): void { this.log.push({ at: this.now(), who, kind, ref, why }); }
  private src(id: string): CdSource | undefined { return this.sources.find((s) => s.id === id); }
  /** The reference as it stands now: a record merged inside its own service is followed to the one kept. */
  at(ref: CdRef): CdRef | null { const k = this.src(ref.source)?.resolve(ref.key); return k ? { source: ref.source, key: k } : null; }
  record(ref: CdRef): CdRecord | null { const r = this.at(ref); return r ? this.src(r.source)!.records().find((x) => x.key === r.key) ?? null : null; }

  /** The first record kept under this email or phone number, in any service. */
  find(text: string): CdRef | null {
    const e = text.trim().toLowerCase(), d = cdDigits(text); if (!e) return null;
    for (const s of this.sources) for (const r of s.records()) if ((e.includes("@") && r.email.toLowerCase() === e) || (!e.includes("@") && d.length >= CD.match.phone_min_digits && cdDigits(r.phone) === d)) return { source: s.id, key: r.key };
    return null;
  }

  // ---- people: likely the same, joined by a person, undone ------------------------------------------------------------------------
  profileOf(ref: CdRef): CdProfile | null {
    const now = this.at(ref) ?? ref, k = cdKey(now);
    return this.profiles.find((p) => p.links.some((l) => cdKey(this.at(l) ?? l) === k)) ?? null;
  }
  /** Every record joined with this one, itself included, as they stand now. */
  group(ref: CdRef): CdRef[] {
    const p = this.profileOf(ref), out = new Map<string, CdRef>();
    for (const l of p ? p.links : [ref]) { const x = this.at(l); if (x) out.set(cdKey(x), x); }
    return [...out.values()];
  }
  private held(ref: CdRef): boolean { const g = new Set(this.group(ref).map(cdKey)); return this.holds.some((h) => !h.lifted && g.has(cdKey(this.at(h.ref) ?? h.ref))); }
  /** Pairs of records in different services that are likely the same person, surest first; joined, held and refused pairs left out. */
  matches(): CdMatch[] {
    const rows: { ref: CdRef; r: CdRecord }[] = [], by = new Map<string, number[]>(), seen = new Set<string>(), out: CdMatch[] = [];
    for (const s of this.sources) for (const r of s.records()) {
      const i = rows.push({ ref: { source: s.id, key: r.key }, r }) - 1, ph = cdDigits(r.phone), e = cdOwnEmail(r.email), nm = cdNorm(r.name);
      for (const k of [e && `e${e}`, ph.length >= CD.match.phone_min_digits && `p${ph}`, nm && r.org && `n${nm}|${cdNorm(r.org)}`]) if (k) { const l = by.get(k); if (l) l.push(i); else by.set(k, [i]); }
    }
    const inProfile = new Map<string, string>(); for (const p of this.profiles) for (const l of p.links) inProfile.set(cdKey(this.at(l) ?? l), p.id);
    for (const list of by.values()) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
      const a = rows[list[x]!]!, b = rows[list[y]!]!, ka = cdKey(a.ref), kb = cdKey(b.ref), pk = cdPair(ka, kb);
      if (a.ref.source === b.ref.source || seen.has(pk)) continue; seen.add(pk);
      if (this.notSame.has(pk) || (inProfile.has(ka) && inProfile.get(ka) === inProfile.get(kb))) continue;
      const { score, evidence } = cdScore(a.r, b.r), level = cdLevel(score);
      if (level) out.push({ a: a.ref, b: b.ref, score, level, evidence });
    }
    return out.sort((p, q) => q.score - p.score || cdKey(p.a).localeCompare(cdKey(q.a)) || cdKey(p.b).localeCompare(cdKey(q.b)));
  }
  /** Why two records may not be joined, or null. */
  joinProblem(a: CdRef, b: CdRef, reason: string, who: string): string | null {
    if (!this.decides(who)) return "so_why_role";
    const ra = this.record(a), rb = this.record(b); if (!ra || !rb) return "crl_why_missing";
    const all = [...this.group(a), ...this.group(b)], keys = new Set(all.map(cdKey));
    if (a.source === b.source || new Set([...keys].map((k) => k.split(":")[0])).size !== keys.size) return "cd_why_same_service";
    if (this.held(a) || this.held(b)) return "cd_why_held";
    if (cdScore(ra, rb).score < CD.match.levels[CD.match.reason_below] && !reason.trim()) return "ct_why_reason";
    return null;
  }
  join(a: CdRef, b: CdRef, who: string, reason = ""): CdRes {
    if (this.profileOf(a) && this.profileOf(a) === this.profileOf(b)) return { ok: false, why: "fa_why_state" };
    const why = this.joinProblem(a, b, reason, who); if (why) return { ok: false, why };
    const pa = this.profileOf(a), pb = this.profileOf(b), before = [pa, pb].filter((p): p is CdProfile => !!p).map((p) => ({ id: p.id, links: p.links.map((l) => ({ ...l })) }));
    const links = [...(pa?.links ?? [this.at(a)!]), ...(pb?.links ?? [this.at(b)!])].map((l) => ({ ...l })), id = this.id("P");
    this.profiles = this.profiles.filter((p) => p !== pa && p !== pb); this.profiles.push({ id, links });
    const n = this.joins.length + 1; this.joins.push({ n, at: this.now(), who, a: { ...a }, b: { ...b }, score: cdScore(this.record(a)!, this.record(b)!).score, reason: reason.trim(), undone: false, before, after: id });
    this.note(who, "joined", `${cdKey(a)}+${cdKey(b)}`, reason.trim());
    return { ok: true, id };
  }
  undoOpen = (j: CdJoin): boolean => !j.undone && this.now() - j.at <= CD.undo_days * CD_DAY && this.profiles.some((p) => p.id === j.after);
  /** Every record goes back exactly as it was before the join; a later join on the same person is undone first. */
  undo(n: number, who: string): CdRes {
    if (!this.decides(who)) return { ok: false, why: "so_why_role" };
    const j = this.joins.find((x) => x.n === n); if (!j || j.undone) return { ok: false, why: "fa_why_state" };
    if (this.now() - j.at > CD.undo_days * CD_DAY) return { ok: false, why: "crl_why_undo_late" };
    const p = this.profiles.find((x) => x.id === j.after); if (!p) return { ok: false, why: "cd_why_later_join" };
    if (this.held(j.a)) return { ok: false, why: "cd_why_held" };
    this.profiles = [...this.profiles.filter((x) => x !== p), ...j.before.map((x) => ({ id: x.id, links: x.links.map((l) => ({ ...l })) }))];
    j.undone = true; this.note(who, "undone", `${cdKey(j.a)}+${cdKey(j.b)}`);
    return { ok: true };
  }
  /** A pair a person says is not the same never comes back. */
  notTheSame(a: CdRef, b: CdRef, who: string): CdRes {
    if (!this.decides(who)) return { ok: false, why: "so_why_role" };
    this.notSame.add(cdPair(cdKey(a), cdKey(b))); this.note(who, "not_same", `${cdKey(a)}+${cdKey(b)}`); return { ok: true };
  }

  // ---- purposes: permission, events, keeping times ---------------------------------------------------------------------------------
  /** The person's own yes or no for a purpose, with where it was given. A no removes what was collected for it at once. */
  permit(ref: CdRef, purpose: CdPurpose, given: boolean, how: string): CdRes {
    const r = this.at(ref); if (!r || !(purpose in CD.purposes)) return { ok: false, why: "crl_why_missing" };
    if (CD.purposes[purpose].basis !== "asked") return { ok: false, why: "cd_why_contract" };
    if (!how.trim()) return { ok: false, why: "cd_why_how" };
    this.permissions.push({ ref: r, purpose, given, at: this.now(), how: how.trim() });
    this.note("person", given ? "permission" : "withdrawn", cdKey(r), purpose);
    if (!given && !this.held(r)) { const g = new Set(this.group(r).map(cdKey)); this.events = this.events.filter((e) => e.purpose !== purpose || !g.has(cdKey(this.at(e.ref) ?? e.ref))); }
    return { ok: true };
  }
  /** Across joined records the latest answer counts, and a no given at the same time as a yes wins. */
  permitted(ref: CdRef, purpose: CdPurpose): boolean {
    if (CD.purposes[purpose].basis === "contract") return true;
    const g = new Set(this.group(ref).map(cdKey)); let last: CdPermission | null = null;
    for (const p of this.permissions) if (p.purpose === purpose && g.has(cdKey(this.at(p.ref) ?? p.ref)) && (!last || p.at > last.at || (p.at === last.at && !p.given))) last = p;
    return !!last?.given;
  }
  private countryOf(ref: CdRef): string[] { return [...new Set(this.group(ref).map((x) => this.record(x)?.country ?? "").filter(Boolean))]; }
  /** Something a person did, kept only when its purpose allows it; otherwise refused and only counted. */
  collect(ref: CdRef, kind: CdEventKind, about = ""): CdRes {
    const r = this.at(ref); if (!r || !this.record(r) || !(kind in CD.events)) return { ok: false, why: "crl_why_missing" };
    const no = (why: string): CdRes => { this.refused[kind] = (this.refused[kind] ?? 0) + 1; return { ok: false, why }; };
    if (about.length > CD.about_max || cdDetail(about)) return no("cd_why_about");
    const purpose = CD.events[kind] as CdPurpose; if (!this.permitted(r, purpose)) return no("cd_why_permission");
    const at = this.now(), days = Math.min(CD.purposes[purpose].keep_days, ...this.countryOf(r).map((c) => this.ruleFor(c).keep_days ?? Infinity)), id = this.id("E");
    this.events.push({ id, ref: r, kind, purpose, about: about.trim(), at, until: at + days * CD_DAY }); return { ok: true, id };
  }
  /** What a person did for one purpose, across their joined records. */
  history(ref: CdRef, purpose: CdPurpose): CdEvent[] { const g = new Set(this.group(ref).map(cdKey)); return this.events.filter((e) => e.purpose === purpose && g.has(cdKey(this.at(e.ref) ?? e.ref))); }
  /** The daily clean-up: events past their purpose's (or a reviewed country's stricter) days go, unless held; returns how many. */
  tick(): number {
    const now = this.now(), keep = this.events.filter((e) => {
      const days = Math.min(...this.countryOf(e.ref).map((c) => this.ruleFor(c).keep_days ?? Infinity), Infinity);
      return this.held(e.ref) || Math.min(e.until, days === Infinity ? e.until : e.at + days * CD_DAY) > now;
    }), gone = this.events.length - keep.length;
    this.events = keep; if (gone) this.note("system", "expired", String(gone)); return gone;
  }

  // ---- audiences: one purpose, a second person, handed only to the same purpose ------------------------------------------------------
  audience = (id: string): CdAudience | undefined => this.audiences.find((a) => a.id === id);
  addAudience(o: { name: string; purpose: CdPurpose; conditions: CdCondition[] }, who: string): CdRes {
    if (!this.works(who)) return { ok: false, why: "so_why_role" };
    if (!o.name.trim()) return { ok: false, why: "crl_why_name" };
    if (!(o.purpose in CD.purposes) || !o.conditions.length) return { ok: false, why: "cd_why_condition" };
    for (const c of o.conditions) {
      if (!(c.kind in CD.events) || !Number.isInteger(c.min) || c.min < 1 || c.min > CD.audience.min_max || !Number.isInteger(c.days) || c.days < 1 || c.days > CD.audience.days_max) return { ok: false, why: "cd_why_condition" };
      if (CD.events[c.kind] !== o.purpose) return { ok: false, why: "cd_why_purpose" };
    }
    const id = this.id("A"); this.audiences.push({ id, name: o.name.trim(), purpose: o.purpose, conditions: o.conditions.map((c) => ({ ...c })), maker: who, approver: "", state: "draft" });
    this.note(who, "audience_made", id, o.purpose); return { ok: true, id };
  }
  move(id: string, to: CdAudState, who: string, reason = ""): CdRes {
    const a = this.audience(id); if (!a || !(CD.audience.moves[a.state] as readonly string[]).includes(to)) return { ok: false, why: "fa_why_state" };
    if (to === "approved" || (a.state === "in_review" && to === "draft")) {
      if (!this.decides(who)) return { ok: false, why: "so_why_role" };
      if (a.maker === who && to === "approved") return { ok: false, why: "so_why_own" };
      if (to === "draft" && !reason.trim()) return { ok: false, why: "ct_why_reason" };
    } else if (!this.works(who) || (to === "ended" && a.maker !== who && !this.decides(who))) return { ok: false, why: "so_why_role" };
    const kind: CdLogKind = to === "approved" ? "audience_approved" : to === "ended" ? "audience_ended" : to === "draft" ? "audience_back" : "audience_sent";
    a.state = to; if (to === "approved") a.approver = who; this.note(who, kind, id, reason.trim()); return { ok: true, id };
  }
  /** Every person once (joined records count as one), by their record in LynkGrow when they have one, else their first. */
  persons(): CdRef[] {
    const seen = new Set<string>(), out: CdRef[] = [];
    for (const s of this.sources) for (const r of s.records()) {
      const ref = { source: s.id, key: r.key }, k = cdKey(ref); if (seen.has(k)) continue;
      for (const x of this.group(ref)) seen.add(cdKey(x)); seen.add(k); out.push(ref);
    }
    return out;
  }
  members(id: string): CdRef[] {
    const a = this.audience(id); if (!a) return [];
    const now = this.now(), count = new Map<string, number[]>(), root = (r: CdRef): string => this.profileOf(r)?.id ?? cdKey(this.at(r) ?? r);
    for (const e of this.events) if (e.purpose === a.purpose) a.conditions.forEach((c, i) => { if (e.kind === c.kind && e.at > now - c.days * CD_DAY) { const k = root(e.ref), l = count.get(k) ?? a.conditions.map(() => 0); l[i]!++; count.set(k, l); } });
    return this.persons().filter((p) => { const l = count.get(root(p)); return !!l && a.conditions.every((c, i) => l[i]! >= c.min); });
  }
  /** Consent for a channel across joined records: the latest answer counts, and a no at the same time wins. */
  mayReach(ref: CdRef, channel: CdChannel): boolean {
    const word = CD.channels[channel]; let last: CdConsent | null = null;
    for (const x of this.group(ref)) for (const c of this.src(x.source)!.consents(x.key)) if (c.channel === word && (!last || c.at > last.at || (c.at === last.at && !c.given))) last = c;
    return !!last?.given;
  }
  /** Why a person is left out of this use now (the register's order), or null. */
  leftOut(ref: CdRef, purpose: CdPurpose, channel: CdChannel): CdLeft | null {
    const g = this.group(ref), marketing = CD.purposes[purpose].marketing;
    if (this.held(ref)) return "held";
    if (marketing && this.countryOf(ref).some((c) => this.ruleFor(c).channels_off.includes(channel))) return "country";
    if (!this.permitted(ref, purpose)) return "no_permission";
    if (g.some((x) => this.src(x.source)!.stopped(x.key, channel))) return "stopped";
    if (marketing && !this.mayReach(ref, channel)) return "no_consent";
    if (!g.some((x) => { const r = this.record(x); return channel === "email" ? !!r?.email : channel === "text" ? !!r?.phone : !!r?.app; })) return "no_address";
    return null;
  }
  preview(id: string, channel: CdChannel): { matched: number; ready: CdRef[]; left: Partial<Record<CdLeft, number>> } {
    const a = this.audience(id), all = this.members(id), left: Partial<Record<CdLeft, number>> = {}, ready: CdRef[] = [];
    if (a) for (const p of all) { const w = this.leftOut(p, a.purpose, channel); if (w) left[w] = (left[w] ?? 0) + 1; else ready.push(p); }
    return { matched: all.length, ready, left };
  }
  /** Hands the people who may be reached now to a use with the audience's own purpose; every other use is refused and logged. */
  activate(id: string, use: CdUse, channel: CdChannel, who: string): CdRes {
    const a = this.audience(id), no = (why: string): CdRes => { this.note(who, "activation_refused", id, why); return { ok: false, why }; };
    if (!a) return { ok: false, why: "crl_why_missing" };
    if (!this.decides(who)) return no("so_why_role");
    if (a.state !== "approved") return no("gr_why_not_approved");
    if (CD.audience.uses[use] !== a.purpose) return no("cd_why_purpose");
    const p = this.preview(id, channel); if (!p.ready.length) return no("cd_why_nobody");
    let ref = ""; if (this.handover) { const r = this.handover.hand(a.name, p.ready.flatMap((x) => this.group(x)), who); if (!r.ok) return no(r.why ?? "fa_why_state"); ref = r.id ?? ""; }
    const act: CdActivation = { id: this.id("U"), audience: id, use, channel, at: this.now(), who, matched: p.matched, handed: p.ready.length, left: p.left, ref, people: p.ready.flatMap((x) => this.group(x).map(cdKey)) };
    this.activations.push(act); this.note(who, "activated", id, use); return { ok: true, id: act.id, value: act.handed };
  }

  // ---- countries: a rule counts only after its legal review --------------------------------------------------------------------------
  /** What applies in a country now: its reviewed rule (while the review is still good), else the safe defaults. */
  ruleFor(country: string): { channels_off: readonly string[]; keep_days: number | null; request_days: number; reviewed: boolean } {
    const r = this.countries.find((c) => c.country === country && c.state === "reviewed" && c.until > this.now()), d = CD.country.defaults;
    return r ? { channels_off: r.channels_off, keep_days: r.keep_days, request_days: r.request_days, reviewed: true } : { channels_off: d.channels_off, keep_days: d.keep_days, request_days: d.request_days, reviewed: false };
  }
  propose(o: { country: string; channels_off: string[]; keep_days: number | null; request_days: number; source: string }, who: string): CdRes {
    if (!this.works(who)) return { ok: false, why: "so_why_role" };
    if (!/^[A-Z]{2}$/.test(o.country)) return { ok: false, why: "crl_why_country" };
    if (!o.source.trim()) return { ok: false, why: "cd_why_source" };
    if (o.channels_off.some((c) => !(c in CD.channels)) || !Number.isInteger(o.request_days) || o.request_days < 1 || o.request_days > CD.country.request_days_max || (o.keep_days !== null && (!Number.isInteger(o.keep_days) || o.keep_days < 1))) return { ok: false, why: "cd_why_days" };
    this.countries = this.countries.filter((c) => c.country !== o.country || c.state !== "proposed");
    this.countries.push({ ...o, channels_off: [...o.channels_off], source: o.source.trim(), by: who, at: this.now(), state: "proposed", reviewer: "", review: "", until: 0 });
    this.note(who, "country_proposed", o.country); return { ok: true, id: o.country };
  }
  /** An owner or manager who did not propose the rule records the lawyer's review with its reference; it holds for a year. */
  review(country: string, lawyer: string, reference: string, who: string): CdRes {
    const c = this.countries.find((x) => x.country === country && x.state === "proposed"); if (!c) return { ok: false, why: "crl_why_missing" };
    if (!this.decides(who)) return { ok: false, why: "so_why_role" };
    if (c.by === who) return { ok: false, why: "so_why_own" };
    if (!lawyer.trim() || !reference.trim()) return { ok: false, why: "cd_why_review" };
    for (const x of this.countries) if (x.country === country && x.state === "reviewed") x.state = "ended";
    c.state = "reviewed"; c.reviewer = lawyer.trim(); c.review = reference.trim(); c.until = this.now() + CD.country.review_years * 365 * CD_DAY;
    this.note(who, "country_reviewed", country, c.review); return { ok: true, id: country };
  }

  // ---- legal holds ---------------------------------------------------------------------------------------------------------------------
  hold(ref: CdRef, reason: string, who: string): CdRes {
    if (!this.decides(who)) return { ok: false, why: "so_why_role" };
    const r = this.at(ref); if (!r || !this.record(r)) return { ok: false, why: "crl_why_missing" };
    if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    const id = this.id("H"); this.holds.push({ id, ref: r, reason: reason.trim(), by: who, at: this.now(), lifted: "" }); this.note(who, "held", cdKey(r)); return { ok: true, id };
  }
  /** Lifting needs a reason; what a person had already withdrawn goes at once. */
  lift(id: string, reason: string, who: string): CdRes {
    const h = this.holds.find((x) => x.id === id && !x.lifted); if (!h) return { ok: false, why: "fa_why_state" };
    if (!this.decides(who)) return { ok: false, why: "so_why_role" };
    if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    h.lifted = reason.trim(); this.note(who, "hold_lifted", cdKey(h.ref));
    if (!this.held(h.ref)) { const g = new Set(this.group(h.ref).map(cdKey)); this.events = this.events.filter((e) => !g.has(cdKey(this.at(e.ref) ?? e.ref)) || this.permitted(e.ref, e.purpose)); }
    return { ok: true };
  }
  isHeld = (ref: CdRef): boolean => this.held(ref);

  // ---- a person's own requests -----------------------------------------------------------------------------------------------------------
  request = (id: string): CdRequest | undefined => this.requests.find((r) => r.id === id);
  late = (r: CdRequest): boolean => r.state !== "done" && r.state !== "refused" && this.now() > r.due;
  ask(ref: CdRef, kind: CdKind, who: string, changes: Record<string, string> = {}): CdRes {
    if (!this.works(who)) return { ok: false, why: "so_why_role" };
    const r = this.at(ref); if (!r || !this.record(r)) return { ok: false, why: "crl_why_missing" };
    const ch = Object.fromEntries(Object.entries(changes).filter(([k, v]) => (CD.requests.correct_fields as readonly string[]).includes(k) && v.trim()));
    if (kind === "correct" && !Object.keys(ch).length) return { ok: false, why: "cd_why_change" };
    if (this.requests.some((x) => x.kind === kind && x.state !== "done" && x.state !== "refused" && cdKey(this.at(x.ref) ?? x.ref) === cdKey(r))) return { ok: false, why: "fa_why_state" };
    const days = Math.min(...this.countryOf(r).map((c) => this.ruleFor(c).request_days), ...(this.countryOf(r).length ? [] : [CD.country.defaults.request_days])), id = this.id("R"), at = this.now();
    this.requests.push({ id, ref: r, kind, at, due: at + days * CD_DAY, state: "open", by: who, how: "", asker: "", changes: ch, answer: null, kept: [], closed: 0, why: "" });
    this.note(who, "request_opened", id, kind); return { ok: true, id };
  }
  /** The person is recognised first (a code to the address on file, or a document seen): how, never the code or the document. */
  recognise(id: string, how: string, who: string): CdRes {
    const r = this.request(id); if (!r || r.state !== "open") return { ok: false, why: "fa_why_state" };
    if (!this.works(who)) return { ok: false, why: "so_why_role" };
    if (!how.trim() || /\d{4,}/.test(how)) return { ok: false, why: "cd_why_how" };
    r.state = "recognised"; r.how = how.trim(); this.note(who, "request_recognised", id); return { ok: true };
  }
  refuse(id: string, reason: string, who: string): CdRes {
    const r = this.request(id); if (!r || !(CD.requests.moves[r.state] as readonly string[]).includes("refused")) return { ok: false, why: "fa_why_state" };
    if (!this.decides(who)) return { ok: false, why: "so_why_role" };
    if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    r.state = "refused"; r.why = reason.trim(); r.closed = this.now(); this.note(who, "request_refused", id); return { ok: true };
  }
  /** Answers a request. Deleting is asked for by one person and done by another; it stops while the person is under legal hold. */
  fulfil(id: string, who: string): CdRes {
    const r = this.request(id); if (!r || (r.state !== "recognised" && r.state !== "waiting_second")) return { ok: false, why: r?.state === "open" ? "cd_why_recognise" : "fa_why_state" };
    if (!this.works(who)) return { ok: false, why: "so_why_role" };
    const g = this.group(r.ref);
    if (r.kind === "delete" && this.held(r.ref)) return { ok: false, why: "cd_why_held" };
    if ((CD.requests.second_person as readonly string[]).includes(r.kind)) {
      if (r.state === "recognised") { r.state = "waiting_second"; r.asker = who; this.note(who, "request_waiting", id); return { ok: true, id }; }
      if (!this.decides(who)) return { ok: false, why: "so_why_role" };
      if (r.asker === who) return { ok: false, why: "so_why_own" };
    }
    if (r.kind === "see" || r.kind === "move") r.answer = this.copyOf(r.ref);
    else if (r.kind === "correct") { if (this.held(r.ref)) return { ok: false, why: "cd_why_held" }; for (const x of g) for (const [f, v] of Object.entries(r.changes)) if (!this.src(x.source)!.correct(x.key, f, v, who)) return { ok: false, why: "cd_why_change" }; }
    else {
      const keys = new Set(g.map(cdKey)), kept = new Set<string>(), mine = (x: CdRef): boolean => keys.has(cdKey(this.at(x) ?? x)), gone = { events: this.events.filter((e) => !mine(e.ref)), perms: this.permissions.filter((p) => !mine(p.ref)), profile: this.profileOf(r.ref) };
      this.events = gone.events; this.permissions = gone.perms; this.profiles = this.profiles.filter((p) => p !== gone.profile);
      for (const a of this.activations) a.people = a.people.filter((k) => !keys.has(k));
      for (const o of this.requests) if (o !== r && mine(o.ref)) { o.answer = null; o.changes = {}; }
      for (const x of g) for (const k of this.src(x.source)!.erase(x.key, who)) kept.add(k);
      r.kept = [...kept].sort();
    }
    r.changes = {}; r.state = "done"; r.closed = this.now(); this.note(who, "request_done", id, r.kind); return { ok: true, id };
  }
  /** The person's own copy: every joined record as its service keeps it, what was collected and every answer they gave. */
  copyOf(ref: CdRef): Record<string, unknown> {
    const g = this.group(ref), keys = new Set(g.map(cdKey)), mine = (x: CdRef): boolean => keys.has(cdKey(this.at(x) ?? x));
    return { records: g.map((x) => ({ service: x.source, ...this.src(x.source)!.copy(x.key) })), events: this.events.filter((e) => mine(e.ref)).map((e) => ({ kind: e.kind, purpose: e.purpose, about: e.about, at: e.at, until: e.until })),
      permissions: this.permissions.filter((p) => mine(p.ref)).map((p) => ({ purpose: p.purpose, given: p.given, at: p.at, how: p.how })), used_for: this.activations.filter((a) => a.people.some((k) => keys.has(k))).map((a) => ({ use: a.use, channel: a.channel, at: a.at })) };
  }
}

// ---- the services as doors ------------------------------------------------------------------------------------------------------------
const cdMinutes = (day: string): number => Math.round(Date.parse(`${day.slice(0, 10)}T00:00:00Z`) / 60000);
/** LynkCRM's contacts. Its consents carry a day: a yes counts from that day's start, a no from its end (the stricter reading). */
export const cdCrmSource = (crm: LiveCRM, mustKeep: (contact: string) => readonly string[] = () => []): CdSource => {
  const c = (key: string) => crm.contact(key);
  return {
    id: "crm",
    records: () => crm.liveContacts().map((x) => ({ key: x.id, name: x.name, email: x.email, phone: x.phone, org: crm.account(x.accounts[0]?.account ?? "")?.name ?? "", country: crm.account(x.accounts[0]?.account ?? "")?.country ?? "" })),
    resolve: (key) => { let k = key; for (let i = 0; i < 50; i++) { const r = crm.contacts.find((x) => x.id === k); if (!r) return null; if (!r.gone) return k; k = r.gone; } return null; },
    consents: (key) => (c(key)?.consents ?? []).map((x) => ({ channel: x.channel, given: !x.withdrawn && x.basis === "asked", at: cdMinutes(x.at) + (x.withdrawn ? CD_DAY - 1 : 0) })),
    stopped: () => false,
    copy: (key) => { const x = c(key)!; return { name: x.name, email: x.email, phone: x.phone, title: x.title, language: x.lang, time_zone: x.tz, organisations: x.accounts.map((a) => crm.account(a.account)?.name ?? "").filter(Boolean), consents: x.consents.map((k) => ({ ...k })), created: x.created }; },
    correct: (key, field, value, who) => crm.editContact(key, field as "name" | "email" | "phone", value, who).ok,
    erase: (key, who) => { const kept = mustKeep(key); crm.eraseContact(key, who); return kept; },
  };
};
/** LynkGrow's audience; `base` is the minute on this engine's clock when LynkGrow's own clock started. */
export const cdGrowSource = (grow: LiveGrow, base = 0): CdSource => ({
  id: "grow",
  records: () => [...grow.contacts.values()].map((x) => ({ key: x.key, name: x.name, email: x.email, phone: x.phone, org: "", country: x.country, app: x.app })),
  resolve: (key) => (grow.contacts.has(key) ? key : null),
  consents: (key) => Object.entries(grow.contacts.get(key)?.consents ?? {}).flatMap(([channel, l]) => l.map((x) => ({ channel, given: x.given && x.basis === "asked", at: x.at + base }))),
  stopped: (key, channel) => { const w = grow.why(key, channel); return !!w && w !== "no_consent" && w !== "no_address" && w !== "cap"; },
  copy: (key) => { const x = grow.contacts.get(key)!; return { name: x.name, email: x.email, phone: x.phone, country: x.country, language: x.language, source: x.source, consents: structuredClone(x.consents), events: x.events.map((e) => ({ kind: e.kind, at: e.at + base })), messages: grow.sends.filter((s) => s.key === key && !s.test).length }; },
  correct: (key, field, value) => { const x = grow.contacts.get(key); if (!x) return false; (x as unknown as Record<string, string>)[field] = value.trim(); return true; },
  erase: (key) => { grow.erase(key); return []; },
});
/** People who filled in LynkGrow's forms: everything one email (or phone) sent is one record. */
export const cdFormSource = (forms: LiveGrowth, base = 0): CdSource => {
  const who = (s: { id: string; email: string; values: Record<string, string> }): string => s.email || cdDigits(s.values["phone"] ?? "") || s.id;
  const live = () => forms.subs.filter((s) => !s.erased), one = (key: string) => { const s = live().find((x) => x.id === key); return s ? live().filter((x) => who(x) === who(s)) : []; };
  const val = (l: ReturnType<typeof live>, k: string): string => l.map((s) => s.values[k] ?? "").filter(Boolean).at(-1) ?? "";
  return {
    id: "forms",
    records: () => { const seen = new Map<string, ReturnType<typeof live>>(); for (const s of live()) { const w = who(s), l = seen.get(w); if (l) l.push(s); else seen.set(w, [s]); }
      return [...seen.values()].map((l) => ({ key: l[0]!.id, name: val(l, "name"), email: l[0]!.email, phone: val(l, "phone"), org: val(l, "company"), country: val(l, "country") })); },
    resolve: (key) => one(key)[0]?.id ?? null,
    consents: (key) => one(key).flatMap((s) => s.consents.map((c) => ({ channel: c.channel, given: c.state === "given", at: (c.ended ?? c.confirmed ?? c.at) + base }))),
    stopped: () => false,
    copy: (key) => ({ answers: one(key).map((s) => ({ ...s.values, at: s.at + base, consents: s.consents.map((c) => ({ channel: c.channel, state: c.state, at: c.at + base })) })) }),
    correct: (key, field, value) => { const l = one(key); for (const s of l) { s.values[field] = value.trim(); if (field === "email") s.email = value.trim().toLowerCase(); } return !!l.length; },
    erase: (key) => { for (const s of one(key)) forms.eraseSub(s.id); return []; },
  };
};
/** Hands an audience to LynkGrow as a segment of its own; LynkGrow checks consent, stops and caps again on every send. */
export const cdGrowHandover = (grow: LiveGrow, as: (who: string) => string = (w) => w): CdHandover => ({
  hand: (name, refs, who) => {
    const keys = refs.filter((r) => r.source === "grow").map((r) => r.key); if (!keys.length) return { ok: false, why: "cd_why_nobody" };
    const r = grow.addSegment(name, "static", { keys }, as(who)); return r.ok ? { ok: true, id: r.id!, value: keys.length } : { ok: false, why: "so_why_role" };
  },
});
