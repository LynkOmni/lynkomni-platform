/** The staff desk of LynkFAQ (build section 12; leaders register faq: team_publishing, verification, content_gaps), a part of LynkOmni's Control
 *  Center (staff.lynkomni.com/control-center). The articles and who may do what are ts/src/helplive.ts; this adds what a team needs around them:
 *  every move written down with who, when and which version, sending back with a reason, one person who looks after each article, the articles
 *  whose review day has come or is near, the ones that do not help, and the searches nobody answered yet. Rules: catalog/help.v1.json desk. */
import { HELP_RULES } from "./help.generated.js";
import { LiveHelp, hlpFacts, hlpTypedMoney } from "./helplive.js";
import type { HlpAudience, HlpKind, HlpReader, HlpRes, HlpRole, HlpText } from "./helplive.js";

export type HdDid = "written" | "submitted" | "sent_back" | "approved" | "published" | "still_right" | "retired" | "given";
export interface HdMove { at: number; who: string; did: HdDid; version: number; note: string; /** The person it was given to. */ to: string }
export interface HdDue { id: string; due: string; days: number; by: string }
export type HdWait = "back" | "due" | "approve" | "publish";
export interface HdDraft extends HlpText { id: string; kind: HlpKind; service: string; audience: HlpAudience }
const hdDay = (at: number): string => new Date(at).toISOString().slice(0, 10);
const hdDays = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
/** What stands in the way of publishing, seen while writing: money typed by hand, facts nobody knows. */
export function hdProblems(x: HlpText, facts: Readonly<Record<string, string>>): { typed: boolean; unknown: string[] } {
  return { typed: [x.title, x.summary, ...x.body].some(hlpTypedMoney), unknown: hlpFacts(x).filter((f) => !(f in facts)) };
}
/** Paragraphs are parted by an empty line. */
export const hdBody = (text: string): string[] => text.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter((p) => p !== "");

export class HelpDesk {
  readonly help: LiveHelp;
  readonly moves = new Map<string, HdMove[]>();
  private readonly keeper = new Map<string, string>();
  private readonly taken = new Map<string, string>();                                   // lang|words -> who takes it on
  /** staff: who holds which staff role (help_writer, help_editor, claims_reviewer); anyone else only reads. */
  constructor(readonly staff: Readonly<Record<string, string>>, readonly facts: Readonly<Record<string, string>>) {
    const roles = HELP_RULES.desk.staff as Readonly<Record<string, string>>, mine: Record<string, HlpRole> = {};
    for (const [who, r] of Object.entries(staff)) if (r in roles) mine[who] = roles[r] as HlpRole;
    this.help = new LiveHelp(mine, facts);
  }
  can(who: string, right: string): boolean { return this.help.can(who, right); }
  private wrote(id: string, who: string, did: HdDid, at: number, note = "", to = ""): void { const xs = this.moves.get(id) ?? []; xs.push({ at, who, did, version: this.help.get(id)?.version ?? 1, note, to }); this.moves.set(id, xs); }
  private kept(r: HlpRes, id: string, who: string, did: HdDid, at: number, note = "", to = ""): HlpRes { if (r.ok) this.wrote(id, who, did, at, note, to); return r; }

  write(who: string, x: HdDraft, at: number): HlpRes {
    const old = this.help.get(x.id), same = old && old.state !== "published" && old.state !== "retired" ? old.version : 0, r = this.help.write(who, x);
    if (!r.ok) return r;
    // changing what no reader has seen yet is the same version; only a new draft of a published article is the next one
    if (same) this.help.get(x.id)!.version = same;
    if (!this.keeper.has(x.id)) this.keeper.set(x.id, who);
    return this.kept(r, x.id, who, "written", at);
  }
  submit(who: string, id: string, at: number): HlpRes { return this.kept(this.help.submit(who, id), id, who, "submitted", at); }
  /** Back to the writer with a reason, by whoever may approve and did not write it. The approvals so far fall away with it. */
  sendBack(who: string, id: string, note: string, at: number): HlpRes {
    if (!this.can(who, "approve")) return { ok: false, why: "role" };
    const a = this.help.get(id); if (!a) return { ok: false, why: "missing" };
    if (a.state !== "in_review" && a.state !== "approved") return { ok: false, why: "move" };
    if (this.wroteIt(who, id)) return { ok: false, why: "own" };
    if (note.trim() === "") return { ok: false, why: "note" };
    a.state = "draft"; a.approvals = [];
    return this.kept({ ok: true, id }, id, who, "sent_back", at, note.trim());
  }
  /** Whoever wrote any part of this version never approves it, also when someone else changed it after them. */
  wroteIt(who: string, id: string): boolean { const v = this.help.get(id)?.version; return (this.moves.get(id) ?? []).some((m) => m.did === "written" && m.version === v && m.who === who); }
  approve(who: string, id: string, at: number): HlpRes { if (this.wroteIt(who, id)) return { ok: false, why: "own" }; return this.kept(this.help.approve(who, id), id, who, "approved", at); }
  publish(who: string, id: string, at: number, from = "", end = ""): HlpRes { return this.kept(this.help.publish(who, id, hdDay(at), from, end), id, who, "published", at, from); }
  stillRight(who: string, id: string, at: number): HlpRes { return this.kept(this.help.confirm(who, id, hdDay(at)), id, who, "still_right", at); }
  retire(who: string, id: string, at: number): HlpRes { return this.kept(this.help.retire(who, id), id, who, "retired", at); }

  /** Who looks after an article: its first writer, until an editor names another writer or editor. */
  keeperOf(id: string): string { return this.keeper.get(id) ?? this.help.get(id)?.writer ?? ""; }
  give(who: string, id: string, to: string, at: number): HlpRes {
    if (!this.can(who, "publish")) return { ok: false, why: "role" };
    if (!this.help.get(id)) return { ok: false, why: "missing" };
    if (!this.can(to, "write")) return { ok: false, why: "person" };
    this.keeper.set(id, to); return this.kept({ ok: true, id }, id, who, "given", at, "", to);
  }
  /** Whose yes is still missing before it can be published. */
  missing(id: string): HlpRole[] {
    const a = this.help.get(id); if (!a || a.state !== "in_review") return [];
    const have = a.approvals.map((w) => (HELP_RULES.desk.staff as Readonly<Record<string, string>>)[this.staff[w] ?? ""]);
    return (HELP_RULES.two_people.kinds as readonly string[]).includes(a.kind) ? (["editor", "claims_reviewer"] as const).filter((r) => !have.includes(r)) : ["editor"];
  }

  /** Published articles whose review day has passed (days above 0) or comes within soon_days (0 and below), the longest overdue first. */
  due(at: number): HdDue[] {
    const today = hdDay(at), soon = HELP_RULES.desk.soon_days;
    return this.help.reviewDue(hdDay(at + (soon + 1) * 864e5)).map((x) => ({ ...x, days: hdDays(x.due, today), by: this.keeperOf(x.id) }));
  }
  overdue(id: string, at: number): number { return Math.max(0, this.due(at).find((x) => x.id === id)?.days ?? 0); }
  /** What waits for this person, the most pressing first: sent back to them, overdue in their care, waiting for their yes, ready to publish. */
  waits(who: string, at: number): { id: string; why: HdWait }[] {
    const out: { id: string; why: HdWait }[] = [], role = (HELP_RULES.desk.staff as Readonly<Record<string, string>>)[this.staff[who] ?? ""];
    for (const a of this.help.articles) if (a.state === "draft" && a.writer === who && this.moves.get(a.id)?.at(-1)?.did === "sent_back") out.push({ id: a.id, why: "back" });
    for (const x of this.due(at)) if (x.days > 0 && x.by === who) out.push({ id: x.id, why: "due" });
    for (const a of this.help.articles) if (a.state === "in_review" && !this.wroteIt(who, a.id) && role !== undefined && (this.missing(a.id) as string[]).includes(role)) out.push({ id: a.id, why: "approve" });
    if (this.can(who, "publish")) for (const a of this.help.articles) if (a.state === "approved") out.push({ id: a.id, why: "publish" });
    return out;
  }
  /** Articles many people call not helpful: from 5 answers up, the largest share first. The share is in hundredths of a percent, rounded down. */
  notHelping(): { id: string; n: number; no: number; bp: number; reason: string }[] {
    const out: { id: string; n: number; no: number; bp: number; reason: string }[] = [];
    for (const a of this.help.articles) {
      const x = this.help.totals(a.id); if (!x) continue;
      const n = x.yes + x.no, bp = Math.floor((x.no * 10_000) / n); if (bp < HELP_RULES.desk.not_helping_bp) continue;
      out.push({ id: a.id, n, no: x.no, bp, reason: Object.entries(x.reasons).sort(([p, i], [q, j]) => j - i || (p < q ? -1 : 1))[0]?.[0] ?? "" });
    }
    return out.sort((x, y) => y.bp - x.bp || y.n - x.n || (x.id < y.id ? -1 : 1));
  }
  /** Searches that found nothing, from 5 up, without the ones an article answers by now. */
  gaps(lang: string, at: number): { words: string; n: number; by: string }[] {
    const anyone: HlpReader = { account: "", signedIn: false, businessStaff: false, partner: false, staff: false };
    return this.help.gaps(lang).filter((g) => !this.help.covers(anyone, g.words, hdDay(at))).map((g) => ({ ...g, by: this.taken.get(`${lang}|${g.words}`) ?? "" }));
  }
  /** One person takes a missing answer on; taking it again by the same person gives it back. */
  take(who: string, lang: string, words: string): HlpRes {
    if (!this.can(who, "write")) return { ok: false, why: "role" };
    if (!this.help.gaps(lang).some((g) => g.words === words)) return { ok: false, why: "missing" };
    const k = `${lang}|${words}`, by = this.taken.get(k);
    if (by && by !== who) return { ok: false, why: "taken" };
    if (by) this.taken.delete(k); else this.taken.set(k, who);
    return { ok: true };
  }
  /** An address for a new article from its title: letters a to z and numbers; a title in another script gets the next free number. */
  newId(title: string): string {
    const base = title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^[^a-z]+|_+$/g, "").slice(0, 40).replace(/_+$/, "") || "article";
    let id = base; for (let n = 2; this.help.get(id); n++) id = `${base}_${n}`; return id;
  }
}
