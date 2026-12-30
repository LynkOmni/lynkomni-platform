/** LynkAcc's enterprise posting core (enterprise step 2a; catalog/gl.v1.json through ts/src/gl.generated.ts). One legal entity's
 *  settings and the enterprise parts of its books: its profile (jurisdiction, functional currency, fiscal year, time zone), its
 *  ledgers for each accounting principle, its dimensions and the accounts that need them, its mapping to the group chart, its
 *  master records with dated versions and a quality score, the idempotency keys already posted, statistical and memorandum
 *  journals (never in the trial balance), the journal drafts and their lifecycle, and the tamper-evident audit chain.
 *  LiveBooks (ts/src/acclive.ts) holds one GlCore and asks it before and after every posting, so there is one engine and one
 *  store of posted journals. Money is whole minor units, quantities whole thousandths, rates whole fractions; never floats. */
import { GL } from "./gl.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export const GL_DIMENSIONS: readonly string[] = GL.dimensions.kinds;
export const GL_PRINCIPLES: readonly string[] = GL.ledgers.principles;
export const GL_RATE_SOURCES: readonly string[] = GL.currency.rate_sources;
export const GL_STATES: readonly string[] = GL.lifecycle.states;
export const GL_ENTITY_KINDS: readonly string[] = GL.entity.kinds;
export const GL_MASTER_KINDS: readonly string[] = GL.master_data.kinds;
export const GL_QUALITY: readonly string[] = GL.master_data.quality_checks;
const DECIMALS = GL.decimals as unknown as Record<string, number>;

export type GlClass = "standard" | "statistical" | "memorandum";
export type GlState = "draft" | "submitted" | "approved" | "posted" | "reversed" | "corrected" | "archived";
export interface GlResult { ok: boolean; why: string | null; id: string | null }
const no = (why: string): GlResult => ({ ok: false, why, id: null });
const yes = (id: string): GlResult => ({ ok: true, why: null, id });

/** A legal entity, branch or department (catalog/gl.v1.json entity). */
export interface Entity { id: string; name: string; kind: string; jurisdiction: string; currency: string; fiscal_start: string; time_zone: string; parent: string | null }
/** A rate as a whole fraction: one unit of the transaction currency is num/den units of the functional currency. */
export interface Rate { num: number; den: number; source: string; date: string }
export interface Ledger { id: string; principle: string; leading: boolean }
export interface DimValue { code: string; name: string; closedFrom: string | null }
export interface MasterVersion { from: string; data: Record<string, string>; source: string; by: string; at: string }
export interface Master { kind: string; code: string; versions: MasterVersion[]; closedFrom: string | null }
/** A statistical or memorandum journal: kept apart from the books, never in the trial balance. */
export interface Memo { id: string; cls: "statistical" | "memorandum"; date: string; account: string; measure: string; qty: number; amount: number; dims: Record<string, string>; ref: string; by: string }
/** One link of the audit chain: what was done, by whom and when, chained to the link before. */
export interface AuditLink { n: number; action: string; ref: string; by: string; at: string; prev: string; hash: string }

/** Every currency whose amounts do not have two decimals. */
export const glOddDecimals = (): [string, number][] => Object.entries(DECIMALS).filter(([, d]) => d !== 2).sort(([a], [b]) => (a < b ? -1 : 1));
export const glDecimals = (code: string): number | null => (code in DECIMALS ? DECIMALS[code]! : null);
export const isCurrency = (code: string): boolean => glDecimals(code) !== null;
const GL_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const glDayOk = (d: string): boolean => GL_DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
export const timeZoneOk = (tz: string): boolean => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return tz.length > 0; } catch { return false; } };
export const fiscalStartOk = (s: string): boolean => /^\d{2}-\d{2}$/.test(s) && glDayOk(`2024-${s}`);

/** Converts a transaction amount in minor units to the functional currency's minor units, exactly, rounded half up
 *  (catalog/gl.v1.json currency). Big integers keep every step exact; null when a currency or the rate is not usable. */
export function convert(tx: number, from: string, to: string, rate: Rate): number | null {
  const a = glDecimals(from), b = glDecimals(to);
  if (a === null || b === null || !Number.isInteger(tx) || !Number.isInteger(rate.num) || !Number.isInteger(rate.den) || rate.num <= 0 || rate.den <= 0) return null;
  if (from === to) return tx;
  const top = BigInt(Math.abs(tx)) * BigInt(rate.num) * 10n ** BigInt(b), bottom = BigInt(rate.den) * 10n ** BigInt(a);
  const q = (top * 2n + bottom) / (2n * bottom);     // half up on the absolute value
  const v = Number(q);
  return Number.isSafeInteger(v) ? (tx < 0 ? -v : v) : null;
}

/** A foreign-currency journal's functional lines: each line converted on its own; if rounding leaves debits and credits apart,
 *  one visible rounding line goes to exchange gains (4400) or losses (6700). Lines are [account, txDebit, txCredit]. */
export function fxLines(lines: readonly [string, number, number][], from: string, to: string, rate: Rate): { lines: [string, number, number][]; rounding: number } | null {
  const out: [string, number, number][] = [];
  for (const [acc, d, c] of lines) {
    const fd = convert(d, from, to, rate), fc = convert(c, from, to, rate);
    if (fd === null || fc === null) return null;
    out.push([acc, fd, fc]);
  }
  const diff = out.reduce((s, [, d, c]) => s + d - c, 0);
  if (diff > 0) out.push(["4400", 0, diff]); else if (diff < 0) out.push(["6700", -diff, 0]);
  return { lines: out, rounding: diff };
}

/** The data-quality score of a master record: each check of catalog/gl.v1.json is an equal share of 100. */
export function qualityScore(m: { code: string; data: Record<string, string>; from: string }, others: readonly string[]): { score: number; failed: string[] } {
  const share = 100 / GL_QUALITY.length, failed: string[] = [];
  const name = (m.data["name"] ?? "").trim();
  for (const q of GL_QUALITY) {
    const ok = q === "has_name" ? !!name : q === "has_code" ? !!m.code.trim() : q === "has_owner" ? !!(m.data["owner"] ?? "").trim()
      : q === "has_effective_from" ? glDayOk(m.from) : q === "no_duplicate_name" ? !others.some((o) => o.toLowerCase() === name.toLowerCase()) : true;
    if (!ok) failed.push(q);
  }
  return { score: Math.round(share * (GL_QUALITY.length - failed.length)), failed };
}

export const mayMove = (from: GlState, to: GlState): boolean => ((GL.lifecycle.moves as unknown as Record<string, readonly string[]>)[from] ?? []).includes(to);

export const linkHash = (l: Omit<AuditLink, "hash">): string => shaHex(sha256(shaUtf8([l.n, l.action, l.ref, l.by, l.at, l.prev].join("|"))));
/** Checks the audit chain: -1 when whole, else the index of the first link that was changed, removed or put out of order. */
export function verifyAudit(chain: readonly AuditLink[]): number {
  let prev = "GENESIS";
  for (let i = 0; i < chain.length; i++) {
    const l = chain[i]!;
    if (l.n !== i + 1 || l.prev !== prev || linkHash(l) !== l.hash) return i;
    prev = l.hash;
  }
  return -1;
}

/** A country's own currency and main time zone (contract/countries.v1.json through the register), or null when not known.
 *  A business's books start here; nothing about a business is ever set to a currency or time zone chosen for it elsewhere. */
export const glCountryDefaults = (code: string): { currency: string; time_zone: string } | null => {
  const v = (GL.country_money as unknown as Record<string, readonly [string, string]>)[(code || "").toUpperCase()];
  return v && isCurrency(v[0]) ? { currency: v[0], time_zone: v[1] && timeZoneOk(v[1]) ? v[1] : "UTC" } : null;
};

/** The business's own currency: its books' when it keeps books, else its country's, and only when neither is known the
 *  register's fallback. Every service that needs "the business's currency" asks here, never types a currency of its own. */
export const businessCurrency = (bookCurrency?: string | null, country?: string | null): string =>
  (bookCurrency && isCurrency(bookCurrency) ? bookCurrency : null) ?? glCountryDefaults(country ?? "")?.currency ?? GL_FALLBACK_CURRENCY;
/** Used only when neither the books nor the country is known (a page with no business yet). */
export const GL_FALLBACK_CURRENCY = "USD";

/** One legal entity's enterprise settings and records. */
export class GlCore {
  entity: Entity = { id: "E1", name: "", kind: "legal_entity", jurisdiction: "", currency: GL_FALLBACK_CURRENCY, fiscal_start: "01-01", time_zone: "UTC", parent: null };
  ledgers: Ledger[] = [{ id: "L1", principle: "ifrs", leading: true }];
  dims: Record<string, DimValue[]> = {};
  needs: Record<string, string[]> = {};
  groupMap: Record<string, string> = {};
  masters: Master[] = [];
  keys: Record<string, string> = {};
  memos: Memo[] = [];
  audit: AuditLink[] = [];
  private seq = 0;
  now: () => string = () => new Date().toISOString().slice(0, 19) + "Z";

  // ---- the entity, its ledgers and the group chart (ORG-001, ORG-002, GL-001) ----------------------------------------------
  /** Books not yet set up start in their country: its code, its own currency and its main time zone. Only while the profile
   *  was never saved (no jurisdiction yet); the owner still confirms or changes them on the company profile. */
  startIn(country: string): boolean {
    const d = glCountryDefaults(country), code = (country || "").toUpperCase();
    if (!d || (this.entity.jurisdiction && !this.started) || this.entity.jurisdiction === code) return false;
    this.entity = { ...this.entity, jurisdiction: code, currency: d.currency, time_zone: d.time_zone }; this.started = true;
    return true;
  }
  /** True while the profile only holds the country's starting values (never saved by a person). */
  private started = false;
  get startedOnly(): boolean { return this.started; }
  setEntity(e: Partial<Entity>, by: string): GlResult {
    const next: Entity = { ...this.entity, ...e };
    if (!next.name.trim()) return no("gl_why_name");
    if (!GL_ENTITY_KINDS.includes(next.kind)) return no("gl_why_kind");
    if (!/^[A-Z]{2}$/.test(next.jurisdiction)) return no("gl_why_jurisdiction");
    if (!isCurrency(next.currency)) return no("gl_why_currency");
    if (!fiscalStartOk(next.fiscal_start)) return no("gl_why_fiscal");
    if (!timeZoneOk(next.time_zone)) return no("gl_why_time_zone");
    this.entity = next; this.started = false;
    this.link("entity", next.id, by);
    return yes(next.id);
  }
  addLedger(principle: string, by: string): GlResult {
    if (!GL_PRINCIPLES.includes(principle)) return no("gl_why_principle");
    if (this.ledgers.some((l) => l.principle === principle)) return no("gl_why_twice");
    const id = `L${this.ledgers.length + 1}`;
    this.ledgers.push({ id, principle, leading: false });
    this.link("ledger", id, by);
    return yes(id);
  }
  /** The ledgers a journal reaches: every ledger when it names none. */
  ledgersFor(named: readonly string[] | undefined): string[] | null {
    if (!named || !named.length) return this.ledgers.map((l) => l.id);
    return named.every((n) => this.ledgers.some((l) => l.id === n)) ? [...named] : null;
  }
  mapToGroup(account: string, groupAccount: string, by: string): GlResult {
    if (!account.trim() || !groupAccount.trim()) return no("gl_why_account");
    this.groupMap[account] = groupAccount.trim();
    this.link("group_map", account, by);
    return yes(account);
  }
  /** Accounts used in the books that have no group account yet: the group cannot consolidate them. */
  unmapped(used: readonly string[]): string[] { return [...new Set(used)].filter((a) => !(a in this.groupMap)).sort(); }

  // ---- dimensions (GL-003, GL-013) -------------------------------------------------------------------------------------------
  addDimValue(kind: string, code: string, name: string, by: string): GlResult {
    if (!GL_DIMENSIONS.includes(kind)) return no("gl_why_dimension");
    const c = code.trim(), n = name.trim();
    if (!c || !n) return no("gl_why_name");
    const list = (this.dims[kind] ??= []);
    if (list.some((v) => v.code.toLowerCase() === c.toLowerCase())) return no("gl_why_twice");
    list.push({ code: c, name: n, closedFrom: null });
    this.link("dimension", `${kind}:${c}`, by);
    return yes(c);
  }
  closeDimValue(kind: string, code: string, from: string, by: string): GlResult {
    const v = this.dims[kind]?.find((x) => x.code === code);
    if (!v || !glDayOk(from)) return no("gl_why_state");
    v.closedFrom = from; this.link("dimension_closed", `${kind}:${code}`, by);
    return yes(code);
  }
  require(account: string, kinds: readonly string[], by: string): GlResult {
    if (kinds.some((k) => !GL_DIMENSIONS.includes(k))) return no("gl_why_dimension");
    this.needs[account] = [...new Set(kinds)];
    this.link("dimension_rule", account, by);
    return yes(account);
  }
  /** Why a line's dimensions cannot post on a date, or null: every needed kind has an open value that exists. */
  dimsProblem(account: string, dims: Record<string, string> | undefined, date: string): string | null {
    const d = dims ?? {};
    for (const k of this.needs[account] ?? []) if (!(d[k] ?? "").trim()) return "gl_why_needs_dimension";
    for (const [k, v] of Object.entries(d)) {
      if (!v) continue;
      const val = this.dims[k]?.find((x) => x.code === v);
      if (!val) return "gl_why_dimension_value";
      if (val.closedFrom && date >= val.closedFrom) return "gl_why_dimension_closed";
    }
    return null;
  }

  // ---- master records (MDM-003, MDM-005) --------------------------------------------------------------------------------------
  setMaster(kind: string, code: string, data: Record<string, string>, o: { from: string; source: string; by: string }): GlResult {
    if (!GL_MASTER_KINDS.includes(kind)) return no("gl_why_kind");
    if (!code.trim() || !glDayOk(o.from)) return no("gl_why_date");
    let m = this.masters.find((x) => x.kind === kind && x.code === code);
    if (!m) { m = { kind, code, versions: [], closedFrom: null }; this.masters.push(m); }
    const last = m.versions[m.versions.length - 1];
    if (last && o.from < last.from) return no("gl_why_back_dated");
    m.versions.push({ from: o.from, data: { ...data }, source: o.source, by: o.by, at: this.now() });
    this.link("master", `${kind}:${code}`, o.by);
    return yes(code);
  }
  /** The version of a master record in force on a day. */
  masterOn(kind: string, code: string, day: string): MasterVersion | null {
    const m = this.masters.find((x) => x.kind === kind && x.code === code);
    if (!m || (m.closedFrom && day >= m.closedFrom)) return null;
    return [...m.versions].reverse().find((v) => v.from <= day) ?? null;
  }
  quality(kind: string, code: string): { score: number; failed: string[] } {
    const m = this.masters.find((x) => x.kind === kind && x.code === code), v = m?.versions[m.versions.length - 1];
    if (!m || !v) return { score: 0, failed: [...GL_QUALITY] };
    const others = this.masters.filter((x) => x.kind === kind && x !== m).map((x) => x.versions[x.versions.length - 1]?.data["name"] ?? "");
    return qualityScore({ code, data: v.data, from: v.from }, others);
  }
  /** A record something refers to is never deleted, only closed from a date. */
  deleteMaster(kind: string, code: string, referenced: boolean, by: string): GlResult {
    const i = this.masters.findIndex((x) => x.kind === kind && x.code === code);
    if (i < 0) return no("gl_why_state");
    if (referenced) return no("gl_why_in_use");
    this.masters.splice(i, 1); this.link("master_deleted", `${kind}:${code}`, by);
    return yes(code);
  }
  closeMaster(kind: string, code: string, from: string, by: string): GlResult {
    const m = this.masters.find((x) => x.kind === kind && x.code === code);
    if (!m || !glDayOk(from)) return no("gl_why_state");
    m.closedFrom = from; this.link("master_closed", `${kind}:${code}`, by);
    return yes(code);
  }

  // ---- statistical and memorandum journals (GL-009) ----------------------------------------------------------------------------
  recordMemo(o: { cls: "statistical" | "memorandum"; date: string; account: string; measure: string; qty: number; amount: number; dims?: Record<string, string>; ref: string; by: string }): GlResult {
    if (!glDayOk(o.date)) return no("gl_why_date");
    if (!Number.isInteger(o.qty) || !Number.isInteger(o.amount)) return no("gl_why_whole");
    if (o.cls === "statistical" && (o.amount !== 0 || o.qty === 0 || !o.measure.trim())) return no("gl_why_statistical");
    if (o.cls === "memorandum" && o.amount === 0) return no("gl_why_memorandum");
    const bad = this.dimsProblem(o.account, o.dims, o.date);
    if (bad) return no(bad);
    const id = `m${++this.seq}`;
    this.memos.push({ id, cls: o.cls, date: o.date, account: o.account, measure: o.measure.trim(), qty: o.qty, amount: o.amount, dims: { ...(o.dims ?? {}) }, ref: o.ref, by: o.by });
    this.link(o.cls, id, o.by);
    return yes(id);
  }

  // ---- idempotency (GL-006) and the audit chain (AUD-001) -----------------------------------------------------------------
  /** The journal already posted under a key, or null. */
  posted = (key: string | undefined): string | null => (key ? this.keys[key] ?? null : null);
  remember(key: string | undefined, entryId: string): void { if (key) this.keys[key] = entryId; }
  link(action: string, ref: string, by: string): AuditLink {
    const prev = this.audit[this.audit.length - 1]?.hash ?? "GENESIS";
    const base = { n: this.audit.length + 1, action, ref, by, at: this.now(), prev };
    const l: AuditLink = { ...base, hash: linkHash(base) };
    this.audit.push(l);
    return l;
  }
  verify = (): number => verifyAudit(this.audit);

  /** The business date of a moment in the entity's own time zone (DAT-001: UTC kept, business date beside it). */
  businessDate(utc: string): string {
    const d = new Date(utc);
    if (Number.isNaN(d.getTime())) return "";
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: this.entity.time_zone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
    const g = (t: string): string => p.find((x) => x.type === t)?.value ?? "";
    return `${g("year")}-${g("month")}-${g("day")}`;
  }

  toJSON(): unknown { return { entity: this.entity, ledgers: this.ledgers, dims: this.dims, needs: this.needs, groupMap: this.groupMap, masters: this.masters, keys: this.keys, memos: this.memos, audit: this.audit, seq: this.seq }; }
  load(d: Record<string, unknown>): void {
    const self = this as unknown as Record<string, unknown>;
    for (const k of ["entity", "ledgers", "dims", "needs", "groupMap", "masters", "keys", "memos", "audit", "seq"]) if (d[k] !== undefined) self[k] = d[k];
  }
}
