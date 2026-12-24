/** LynkFiles' agreement help (section 6 leader gaps; leader Docusign Intelligent Agreement Management; rules in catalog/files.v1.json
 *  agreements), on LynkFiles' own contract and signing engines (ts/src/contractlive.ts, ts/src/signlive.ts):
 *  - Review: an agreement compared with the business's own playbook and clause library, each finding with its reason, and a
 *    summary of terms read from the agreement itself. Labelled a suggestion; it changes nothing.
 *  - Search: titles, parties, clauses and obligations, finding close words too; each result says where.
 *  - Templates: the business's own text with {fields}, in versions; a document is generated only when every field has a value and
 *    keeps its template version and the fingerprint of its whole text.
 *  - Bulk send: one document and one signature request for each good row; a row with a problem keeps its reason and sends nothing.
 *  - Forms: a person fills a template's fields; sending it in generates their document and asks for their signature on that text.
 *  Nothing here signs, decides or sends outside LynkOmni: signatures go only through the signing engine. */
import { FILES } from "./files.generated.js";
import type { LiveContracts } from "./contractlive.js";
import type { SignLevel } from "./signlive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

interface AgRules {
  review: { levels: string[]; ends_soon_days: number; roles: string[] }; search: { min_word: number; max_results: number };
  templates: { max_fields: number; max_chars: number }; bulk: { max_rows: number; roles: string[] }; forms: { max_days: number };
}
export const AGR = (FILES as unknown as { agreements: AgRules }).agreements;
export interface AgRes { ok: boolean; why?: string; id?: string; missing?: string[] }
export interface Playbook { required: Record<string, string[]>; max_term_months: number; min_notice_days: number }
export interface Finding { key: string; level: "high" | "medium" | "info"; vars: Record<string, string | number> }
export interface TermSummary { n: number; title: string; account: string; kind: string; state: string; start: string; end: string; value: number; currency: string; renewal: string; notice_by: string | null; clauses: number; obligations: number }
export interface Hit { n: number; title: string; where: "title" | "party" | "clause" | "obligation"; label: string; score: number }
export interface Template { id: string; title: string; versions: { v: number; body: string }[] }
export interface GenDoc { id: string; template: string; v: number; title: string; text: string; hash: string; by: string; at: string }
export interface BatchItem { row: number; signer: string; doc: string; sign: string }
export interface Batch { id: string; template: string; at: string; by: string; items: BatchItem[]; problems: { row: number; why: string; missing: string[] }[] }
export interface AgForm { id: string; template: string; title: string; until: string; level: SignLevel; open: boolean; by: string; items: BatchItem[] }

const agAddDays = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const agDayOk = (d: string): boolean => { const x = /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(`${d}T00:00:00Z`) : NaN; return !Number.isNaN(x) && new Date(x).toISOString().slice(0, 10) === d; };
/** A money amount as people write it in a letter: whole minor units with the currency's own decimals, 120000000 USD is 1,200,000.00 USD. */
export function agMoney(minor: number, currency: string): string {
  let digits = 2; try { digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { /* an unknown code keeps two decimals */ }
  const s = String(Math.abs(minor)).padStart(digits + 1, "0"), whole = s.slice(0, s.length - digits).replace(/\B(?=(\d{3})+$)/g, ",");
  return `${minor < 0 ? "-" : ""}${whole}${digits ? `.${s.slice(-digits)}` : ""} ${currency}`;
}
const agClean = (s: string): string => Array.from(s ?? "").map((c) => (/[\p{L}\p{N}]/u.test(c) ? c.toLowerCase() : " ")).join("");
/** The words of a text that carry meaning (min_word letters or more). */
export const agWords = (s: string): string[] => agClean(s).split(/\s+/).filter((w) => Array.from(w).length >= AGR.search.min_word);
/** How close two words are: the same (3), one begins with the other, as "renew" and "renewal" (2), or the same first four letters (1). */
export function agClose(a: string, b: string): number {
  if (a === b) return 3;
  if (a.startsWith(b) || b.startsWith(a)) return 2;
  const x = Array.from(a), y = Array.from(b);
  return x.length >= 4 && y.length >= 4 && x.slice(0, 4).join("") === y.slice(0, 4).join("") ? 1 : 0;
}
/** The score of a text for a question: for each asked word, its closest word in the text; nothing when no asked word is found. */
export function agScore(question: readonly string[], text: string): number {
  const words = agWords(text); let total = 0;
  for (const q of question) { let best = 0; for (const w of words) { const c = agClose(q, w); if (c > best) best = c; if (best === 3) break; } total += best; }
  return total;
}
/** Anything in curly brackets that is not a field name, such as {Customer} or {start day}: it would reach the signer unfilled. */
export const agBadFields = (body: string): string[] => [...new Set((body.match(/\{[^{}]*\}|[{}]/g) ?? []).filter((x) => !/^\{[a-z][a-z0-9_]*\}$/.test(x)))];
/** The named fields of a template, in the order first met: {customer}, {start_day}. */
export function agFields(body: string): string[] { const out: string[] = []; for (const m of body.matchAll(/\{([a-z][a-z0-9_]*)\}/g)) if (!out.includes(m[1]!)) out.push(m[1]!); return out; }

export class LiveAgreements {
  playbook: Playbook = { required: {}, max_term_months: 0, min_notice_days: 0 };
  templates: Template[] = []; docs: GenDoc[] = []; batches: Batch[] = []; forms: AgForm[] = [];
  private seq = 0;
  constructor(public K: LiveContracts) {}
  private role(who: string): string { return this.K.people.find((p) => p.id === who)?.role ?? ""; }
  private nid(p: string): string { this.seq += 1; return `${p}-${this.seq}`; }
  template(id: string): Template | undefined { return this.templates.find((t) => t.id === id); }
  doc(id: string): GenDoc | undefined { return this.docs.find((d) => d.id === id); }

  // ---- review ------------------------------------------------------------------------------------------------------------------
  /** The business's own playbook: only an owner or manager sets it. A limit of 0 is not checked. */
  setPlaybook(p: Playbook, who: string): AgRes {
    if (!AGR.review.roles.includes(this.role(who))) return { ok: false, why: "agr_why_role" };
    if (!Number.isInteger(p.max_term_months) || p.max_term_months < 0 || !Number.isInteger(p.min_notice_days) || p.min_notice_days < 0) return { ok: false, why: "agr_why_number" };
    for (const ids of Object.values(p.required)) if (!ids.every((id) => this.K.clauses.some((c) => c.id === id))) return { ok: false, why: "agr_why_clause" };
    this.playbook = { required: Object.fromEntries(Object.entries(p.required).map(([k, v]) => [k, [...v]])), max_term_months: p.max_term_months, min_notice_days: p.min_notice_days };
    return { ok: true };
  }
  /** What the review found, most serious first. Read from the agreement's current version; nothing is changed. */
  review(n: number): Finding[] {
    const c = this.K.contract(n); if (!c) return [];
    const v = this.K.current(c), t = (c.kind === "master" ? this.K.inForce(n) : null) ?? v.terms, out: Finding[] = [];
    for (const id of this.playbook.required[c.kind] ?? []) if (!v.clauses.some((x) => x.id === id)) out.push({ key: "agr_f_missing_clause", level: "high", vars: { clause: this.K.clauses.find((x) => x.id === id)?.title ?? id } });
    for (const x of v.clauses) { const lib = this.K.clauses.find((l) => l.id === x.id); if (lib && lib.versions.at(-1)!.v > x.v) out.push({ key: "agr_f_old_clause", level: "medium", vars: { clause: x.title, v: x.v, latest: lib.versions.at(-1)!.v } }); }
    if (this.playbook.max_term_months > 0 && t.term_months > this.playbook.max_term_months) out.push({ key: "agr_f_long_term", level: "medium", vars: { n: t.term_months, max: this.playbook.max_term_months } });
    if (this.playbook.min_notice_days > 0 && t.notice_days < this.playbook.min_notice_days) out.push({ key: "agr_f_short_notice", level: "high", vars: { n: t.notice_days, min: this.playbook.min_notice_days } });
    if (t.renewal === "auto") out.push({ key: "agr_f_auto_renewal", level: "info", vars: { day: agAddDays(t.end, -t.notice_days) } });
    if (c.state === "active" && !c.obligations.length) out.push({ key: "agr_f_no_obligations", level: "info", vars: {} });
    const today = this.K.today();
    if (c.state === "active" && t.end >= today && t.end <= agAddDays(today, AGR.review.ends_soon_days)) out.push({ key: "agr_f_ends_soon", level: "medium", vars: { day: t.end } });
    const rank = { high: 0, medium: 1, info: 2 } as const;
    return out.sort((a, b) => rank[a.level] - rank[b.level]);
  }
  /** The terms as the agreement itself states them (the terms in force once signed, else the current draft). */
  summary(n: number): TermSummary | null {
    const c = this.K.contract(n); if (!c) return null;
    const v = this.K.current(c), t = this.K.inForce(n) ?? v.terms;
    return { n: c.n, title: c.title, account: c.account, kind: c.kind, state: c.state, start: t.start, end: t.end, value: t.value, currency: t.currency, renewal: t.renewal,
      notice_by: agAddDays(t.end, -t.notice_days), clauses: v.clauses.length, obligations: c.obligations.length };
  }

  // ---- search ------------------------------------------------------------------------------------------------------------------
  /** Agreements whose title, party, clauses or obligations carry the asked words or close ones, best first; each with where. */
  search(text: string): Hit[] {
    const q = [...new Set(agWords(text))]; if (!q.length) return [];
    const hits: Hit[] = [];
    for (const c of this.K.contracts) {
      const v = this.K.current(c);
      const parts: [Hit["where"], string, string][] = [["title", c.title, c.title], ["party", c.account, c.account],
        ...v.clauses.map((x) => ["clause", x.title, `${x.title} ${x.text}`] as [Hit["where"], string, string]), ...c.obligations.map((o) => ["obligation", o.text, o.text] as [Hit["where"], string, string])];
      let best: Hit | null = null;
      for (const [where, label, body] of parts) { const s = agScore(q, body); if (s > 0 && (!best || s > best.score)) best = { n: c.n, title: c.title, where, label, score: s }; }
      if (best) hits.push(best);
    }
    return hits.sort((a, b) => b.score - a.score || a.n - b.n).slice(0, AGR.search.max_results);
  }

  // ---- templates and generated documents ---------------------------------------------------------------------------------------------
  saveTemplate(id: string, title: string, body: string, who: string): AgRes {
    if (!this.role(who)) return { ok: false, why: "agr_why_role" };
    if (!/^[a-z][a-z0-9_-]{1,39}$/.test(id) || !title.trim()) return { ok: false, why: "agr_why_template" };
    const text = body.trim();
    if (!text || Array.from(text).length > AGR.templates.max_chars) return { ok: false, why: "agr_why_body" };
    const bad = agBadFields(text); if (bad.length) return { ok: false, why: "agr_why_field_name", missing: bad };
    if (agFields(text).length > AGR.templates.max_fields) return { ok: false, why: "agr_why_fields" };
    const t = this.template(id);
    if (!t) { this.templates.push({ id, title: title.trim(), versions: [{ v: 1, body: text }] }); return { ok: true, id }; }
    if (t.versions.at(-1)!.body !== text) t.versions.push({ v: t.versions.length + 1, body: text });
    t.title = title.trim(); return { ok: true, id };
  }
  /** Values a template may take from an agreement's own terms. */
  dataFrom(n: number): Record<string, string> {
    const s = this.summary(n); if (!s) return {};
    return { title: s.title, customer: s.account, start_day: s.start, end_day: s.end, notice_day: s.notice_by ?? "", currency: s.currency, value: agMoney(s.value, s.currency), value_minor: String(s.value) };
  }
  private fill(t: Template, data: Record<string, string>): { text: string; missing: string[] } {
    const body = t.versions.at(-1)!.body, missing = agFields(body).filter((f) => !(data[f] ?? "").trim());
    return { missing, text: missing.length ? "" : body.replace(/\{([a-z][a-z0-9_]*)\}/g, (_, f: string) => data[f]!.trim()) };
  }
  /** One document from a template: refused while any field has no value, so no document ever carries an empty field. */
  generate(templateId: string, data: Record<string, string>, who: string): AgRes {
    const t = this.template(templateId); if (!t) return { ok: false, why: "agr_why_template" };
    if (!this.role(who)) return { ok: false, why: "agr_why_role" };
    const f = this.fill(t, data); if (f.missing.length) return { ok: false, why: "agr_why_missing", missing: f.missing };
    const v = t.versions.at(-1)!.v, id = this.nid("GD");
    this.docs.push({ id, template: t.id, v, title: t.title, text: f.text, hash: shaHex(sha256(shaUtf8(JSON.stringify([t.id, v, f.text])))), by: who, at: this.K.today() });
    return { ok: true, id };
  }
  private ask(docId: string, signer: string, level: SignLevel, who: string): AgRes {
    const d = this.doc(docId)!;
    const r = this.K.signer.request({ doc: `doc:${d.id}`, version: d.v, hash: d.hash, signers: [signer], level, by: who });
    return r.ok ? { ok: true, id: r.id! } : { ok: false, why: r.why ?? "sg_why_signers" };
  }

  // ---- bulk send ---------------------------------------------------------------------------------------------------------------------
  /** One document and one signature request for each good row; a row with a problem keeps its reason and nothing is sent for it. */
  bulk(templateId: string, rows: readonly { signer: string; data: Record<string, string> }[], level: SignLevel, who: string): AgRes & { sent?: number } {
    const t = this.template(templateId); if (!t) return { ok: false, why: "agr_why_template" };
    if (!AGR.bulk.roles.includes(this.role(who))) return { ok: false, why: "agr_why_role" };
    if (!rows.length || rows.length > AGR.bulk.max_rows) return { ok: false, why: "agr_why_rows" };
    const b: Batch = { id: this.nid("BS"), template: t.id, at: this.K.today(), by: who, items: [], problems: [] }, seen = new Set<string>();
    rows.forEach((row, i) => {
      const signer = row.signer.trim(), key = signer.toLowerCase();
      if (!signer) { b.problems.push({ row: i + 1, why: "agr_why_signer", missing: [] }); return; }
      if (seen.has(key)) { b.problems.push({ row: i + 1, why: "agr_why_twice", missing: [] }); return; }
      const f = this.fill(t, row.data);
      if (f.missing.length) { b.problems.push({ row: i + 1, why: "agr_why_missing", missing: f.missing }); return; }
      const g = this.generate(t.id, row.data, who), s = this.ask(g.id!, signer, level, who);
      if (!s.ok) { this.docs = this.docs.filter((d) => d.id !== g.id); b.problems.push({ row: i + 1, why: s.why ?? "sg_why_signers", missing: [] }); return; }
      seen.add(key); b.items.push({ row: i + 1, signer, doc: g.id!, sign: s.id! });
    });
    this.batches.push(b);
    return { ok: true, id: b.id, sent: b.items.length };
  }
  /** How many of a batch's or form's requests are in each signing state. */
  tally(items: readonly BatchItem[]): Record<string, number> {
    const out: Record<string, number> = {};
    for (const it of items) { const r = this.K.signer.req(it.sign); const s = r ? this.K.signer.state(r) : "cancelled"; out[s] = (out[s] ?? 0) + 1; }
    return out;
  }

  // ---- forms ---------------------------------------------------------------------------------------------------------------------------
  openForm(templateId: string, o: { title: string; until: string; level: SignLevel }, who: string): AgRes {
    const t = this.template(templateId); if (!t) return { ok: false, why: "agr_why_template" };
    if (!AGR.bulk.roles.includes(this.role(who))) return { ok: false, why: "agr_why_role" };
    const today = this.K.today();
    if (!FILES.signing.levels[o.level as keyof typeof FILES.signing.levels]) return { ok: false, why: "sg_why_level" };
    if (!o.title.trim()) return { ok: false, why: "agr_why_template" };
    if (!agDayOk(o.until) || o.until < today || o.until > agAddDays(today, AGR.forms.max_days)) return { ok: false, why: "agr_why_until" };
    const id = this.nid("FM"); this.forms.push({ id, template: t.id, title: o.title.trim(), until: o.until, level: o.level, open: true, by: who, items: [] });
    return { ok: true, id };
  }
  formOpen(f: AgForm): boolean { return f.open && this.K.today() <= f.until; }
  /** A person sends the form in: their document is generated and their signature asked for on exactly that text. */
  submit(formId: string, signer: string, data: Record<string, string>): AgRes {
    const f = this.forms.find((x) => x.id === formId); if (!f) return { ok: false, why: "agr_why_form" };
    if (!this.formOpen(f)) return { ok: false, why: "agr_why_closed" };
    const who = signer.trim(); if (!who) return { ok: false, why: "agr_why_signer" };
    if (f.items.some((i) => i.signer.toLowerCase() === who.toLowerCase())) return { ok: false, why: "agr_why_twice" };
    const t = this.template(f.template)!, filled = this.fill(t, data);
    if (filled.missing.length) return { ok: false, why: "agr_why_missing", missing: filled.missing };
    const g = this.generate(t.id, data, f.by), s = this.ask(g.id!, who, f.level, f.by);
    if (!s.ok) { this.docs = this.docs.filter((d) => d.id !== g.id); return s; }
    f.items.push({ row: f.items.length + 1, signer: who, doc: g.id!, sign: s.id! });
    return { ok: true, id: g.id! };
  }
  closeForm(id: string, who: string): AgRes {
    const f = this.forms.find((x) => x.id === id); if (!f || !f.open) return { ok: false, why: "agr_why_form" };
    if (!AGR.bulk.roles.includes(this.role(who))) return { ok: false, why: "agr_why_role" };
    f.open = false; return { ok: true };
  }
  /** The signer's side for a generated document (the same two steps as any signature: open the exact text, then sign it). */
  signAs(item: BatchItem): AgRes {
    const d = this.doc(item.doc); if (!d) return { ok: false, why: "agr_why_form" };
    const a = this.K.signer.see(item.sign, item.signer, d.hash); if (!a.ok) return { ok: false, why: a.why ?? "sg_why_not_yours" };
    const b = this.K.signer.sign(item.sign, item.signer, d.hash); return b.ok ? { ok: true } : { ok: false, why: b.why ?? "sg_why_not_yours" };
  }
}
