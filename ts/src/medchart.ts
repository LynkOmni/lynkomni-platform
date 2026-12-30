/** What a clinic writes about a person beside the visit (MED, section 121; catalog/health.v1.json chart): details, all signs with their
 *  course over time, the note in parts with ready sentences, letters, and a yes to a treatment.
 *  Details (phone, address, numbers, the person to call) never enter the record's log: they stand beside it like a name, under the person's
 *  own key in the cloud. What a sign may be, and the codes of illnesses, are handed in. A sick note never says why. */
import { HEALTH_REG } from "./health.generated.js";
import type { LiveMed, MedOp, MedR } from "./medcare.js";
import { medValueRead, medValueText } from "./medlab.js";

const CHART = HEALTH_REG.chart;
export type MedDetailField = (typeof CHART.details)[number];
export type MedSignId = (typeof CHART.signs)[number]["id"];
export type MedNotePart = (typeof CHART.note_parts)[number];
export type MedDetails = Partial<Record<MedDetailField, { v: string; at: number }>>;
export type MedSignLimits = Readonly<Record<string, { low: number; high: number }>>;
export const MED_SIGNS = CHART.signs, MED_NOTE_PARTS = CHART.note_parts, MED_SEXES = CHART.sexes;
const chNo = (why: string): { ok: false; why: string } => ({ ok: false, why });
const chTidy = (s: string): string => s.split(/\s+/).filter(Boolean).join(" ").slice(0, CHART.longest);

// ---- details, beside the record
export interface MedDetailsDoor { handDetails(by: string, p: string, details: MedDetails): Promise<void>; details(by: string): Promise<Record<string, MedDetails>> }
export interface MedDetailsKept { all: Record<string, MedDetails>; wait: { by: string; p: string; d: MedDetails }[] }
/** A tablet keeps them for days without internet and hands them on once the cloud has the person. The newest of each detail counts. */
export class LiveMedDetails {
  private busy = false;
  constructor(private readonly M: LiveMed, private readonly door: MedDetailsDoor, private readonly there: (id: string) => boolean, private readonly now: () => number, private readonly k: MedDetailsKept = { all: {}, wait: [] }) {}
  /** What a restart needs; on a real device it stands in its encrypted database. */
  keep(): MedDetailsKept { return this.k; }
  private static newer(into: MedDetails, d: MedDetails): void { for (const f of CHART.details) { const x = d[f]; if (x && (into[f]?.at ?? -1) <= x.at) into[f] = x; } }
  private whole(p: string): MedDetails { const out: MedDetails = {}, me = this.M.id(p); for (const [q, d] of Object.entries(this.k.all)) if (this.M.id(q) === me) LiveMedDetails.newer(out, d); return out; }
  of(p: string): Record<MedDetailField, string> { const d = this.whole(p); return Object.fromEntries(CHART.details.map((f) => [f, d[f]?.v ?? ""])) as Record<MedDetailField, string>; }
  may(by: string): boolean { return this.M.can(by, "field"); }
  /** Only what really changed is written. */
  set(by: string, p: string, x: Partial<Record<MedDetailField, string>>): MedR<{ changed: number }> {
    if (!this.may(by)) return chNo("role"); if (!this.M.patients().includes(this.M.id(p))) return chNo("unknown");
    const old = this.whole(p), d: MedDetails = {}; let n = 0;
    for (const f of CHART.details) { const v = x[f]; if (v === undefined || chTidy(v) === (old[f]?.v ?? "")) continue; d[f] = { v: chTidy(v), at: Math.max(this.now(), (old[f]?.at ?? 0) + 1) }; n++; }
    if (n) { LiveMedDetails.newer((this.k.all[p] ??= {}), d); this.k.wait.push({ by, p, d }); }
    return { ok: true, changed: n };
  }
  waits(p?: string): boolean { return this.k.wait.some((x) => p === undefined || this.M.id(x.p) === this.M.id(p)); }
  async round(by: string): Promise<boolean> {
    if (this.busy || !by) return false; this.busy = true;
    try {
      for (const x of [...this.k.wait]) { const o = this.M.of(x.p, "patient")[0]; if (!o || !this.there(o.id)) continue; await this.door.handDetails(x.by, x.p, x.d); this.k.wait = this.k.wait.filter((y) => y !== x); }
      if (this.may(by)) for (const [p, d] of Object.entries(await this.door.details(by))) LiveMedDetails.newer((this.k.all[p] ??= {}), d);
      return true;
    } catch { return false; } finally { this.busy = false; }
  }
  /** Somebody found by a phone number or by one of their numbers, typed with or without spaces. */
  find(typed: string): string[] {
    const plain = (s: string): string => s.normalize("NFKC").toUpperCase().replace(/[^\p{L}\p{N}]/gu, ""), q = plain(typed); if (q.length < 4) return [];
    return this.M.patients().filter((p) => { const d = this.of(p); return plain(d.own_no) === q || plain(d.id_no) === q || (/^\d{6,}$/.test(q) && plain(d.phone).endsWith(q.replace(/^0+/, ""))); });
  }
  /** Other people here with the same own number or ID number. Never a phone: a family shares one. It is only a question to a person. */
  same(p: string): string[] { const d = this.of(p), me = this.M.id(p); return this.M.patients().filter((q) => { if (this.M.id(q) === me) return false; const e = this.of(q); return (!!d.own_no && d.own_no === e.own_no) || (!!d.id_no && d.id_no === e.id_no); }); }
}

// ---- signs
/** What was typed, in the sign's smallest whole unit; what cannot be is refused with its box. Upper and lower blood pressure go together. */
export function medSignsRead(typed: Readonly<Partial<Record<MedSignId, string>>>, limits: MedSignLimits = {}): { ok: true; s: Record<string, number> } | { ok: false; why: "not_possible" | "both"; at: MedSignId } {
  const s: Record<string, number> = {};
  for (const x of CHART.signs) { const raw = (typed[x.id] ?? "").trim(); if (!raw) continue; const v = medValueRead(raw, x.places), l = limits[x.id]; if (v === null || (l && (v < l.low || v > l.high))) return { ok: false, why: "not_possible", at: x.id }; s[x.id] = v; }
  if ((s["upper"] === undefined) !== (s["lower"] === undefined)) return { ok: false, why: "both", at: s["upper"] === undefined ? "upper" : "lower" };
  if (s["upper"] !== undefined && s["lower"]! >= s["upper"]) return { ok: false, why: "not_possible", at: "lower" };
  return { ok: true, s };
}
export const medSignText = (id: string, v: number, dot = "."): string => { const x = CHART.signs.find((y) => y.id === id); return x ? `${medValueText(v, x.places, dot)}${x.unit ? ` ${x.unit}` : ""}` : String(v); };
/** One sign over time, the oldest first. */
export const medSignLine = (M: LiveMed, p: string, id: MedSignId): { at: number; v: number; by: string }[] => M.of(p, "signs").flatMap((o) => { const v = (o.d["s"] as Record<string, unknown> | undefined)?.[id]; return typeof v === "number" ? [{ at: o.at, v, by: o.by }] : []; });
/** Where the points of a small line stand, in a picture of `w` by `h`. Nothing is said about what is usual: nobody handed that in. */
export function medLinePoints(l: readonly number[], w: number, h: number, pad: number, rtl = false): { x: number; y: number }[] {
  const lo = Math.min(...l), hi = Math.max(...l), n = l.length;
  return l.map((v, i) => { const x = n < 2 ? Math.round(w / 2) : Math.round(pad + i * (w - 2 * pad) / (n - 1)); return { x: rtl ? w - x : x, y: hi === lo ? Math.round(h / 2) : Math.round(h - pad - (v - lo) * (h - 2 * pad) / (hi - lo)) }; });
}

// ---- the note in parts, and ready sentences of this place
export function medNoteParts(M: LiveMed, by: string, p: string, parts: Partial<Record<MedNotePart, string>>): MedR<{ id: string }> {
  const x = Object.fromEntries(CHART.note_parts.flatMap((k) => { const v = (parts[k] ?? "").trim(); return v ? [[k, v]] : []; }));
  return Object.keys(x).length ? M.note(by, p, Object.values(x).join("\n"), { parts: x }) : chNo("empty");
}
export function medReady(M: LiveMed, part: MedNotePart): { id: string; text: string }[] { const off = new Set(M.of("", "ready_off").map((o) => String(o.d["id"]))); return M.of("", "ready").filter((o) => o.d["part"] === part && !off.has(o.id)).map((o) => ({ id: o.id, text: String(o.d["text"]) })); }
/** A sentence for everybody here. One that names somebody known here is refused: it would stand in the next person's note. */
export function medReadyAdd(M: LiveMed, by: string, part: MedNotePart, text: string, names: readonly string[] = []): MedR<{ id: string }> {
  if (!M.can(by, "note")) return chNo("role"); const w = chTidy(text); if (!w) return chNo("empty");
  const words = new Set(w.toLowerCase().split(/[^\p{L}\p{M}]+/u)); if (names.some((n) => n.toLowerCase().split(/\s+/).some((x) => x.length > 2 && words.has(x)))) return chNo("name");
  const l = medReady(M, part), old = l.find((x) => x.text === w); if (old) return { ok: true, id: old.id }; if (l.length >= CHART.most_ready) return chNo("full");
  return { ok: true, id: M.put(by, "", "ready", { part, text: w }).id };
}
export function medReadyOff(M: LiveMed, by: string, id: string): MedR { if (!M.can(by, "note")) return chNo("role"); if (!CHART.note_parts.some((k) => medReady(M, k).some((x) => x.id === id))) return chNo("unknown"); M.put(by, "", "ready_off", { id }); return { ok: true }; }

// ---- papers
export interface MedLetterOut { id: string; what: "sick" | "letter" | "was_here"; by: string; at: number; from: string; until: string; to: string; text: string; off: boolean }
const chDay = (d: string): boolean => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d); if (!m) return false; const x = new Date(`${d}T00:00:00Z`); return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === d; };
/** From one day until another, both included. It holds no illness and no reason, so nobody at work reads one. */
export function medSick(M: LiveMed, by: string, p: string, from: string, until: string): MedR<{ id: string }> { if (!M.can(by, "letter")) return chNo("role"); if (!chDay(from)) return chNo("from"); if (!chDay(until)) return chNo("until"); if (until < from) return chNo("order"); return { ok: true, id: M.put(by, p, "letter", { what: "sick", from, until }).id }; }
export function medLetter(M: LiveMed, by: string, p: string, to: string, text: string): MedR<{ id: string }> { if (!M.can(by, "letter")) return chNo("role"); if (!to.trim()) return chNo("to"); if (!text.trim()) return chNo("text"); return { ok: true, id: M.put(by, p, "letter", { what: "letter", to: to.trim(), text: text.trim() }).id }; }
/** Only for somebody who really came: the day is the day of their last arrival here. */
export function medWasHere(M: LiveMed, by: string, p: string): MedR<{ id: string }> { if (!M.can(by, "register")) return chNo("role"); const a = M.of(p, "arrived").at(-1); if (!a) return chNo("never_here"); return { ok: true, id: M.put(by, p, "was_here", { on: a.at }).id }; }
export function medLetterOff(M: LiveMed, by: string, id: string): MedR { if (!M.can(by, "letter")) return chNo("role"); const o = M.log.all().find((x) => x.id === id && x.kind === "letter"); if (!o || M.of(o.p, "letter_off").some((x) => x.d["id"] === id)) return chNo("unknown"); M.put(by, o.p, "letter_off", { id }); return { ok: true }; }
export function medLetters(M: LiveMed, p: string): MedLetterOut[] {
  const off = new Set(M.of(p, "letter_off").map((o) => String(o.d["id"]))), w = (o: MedOp, k: string): string => String(o.d[k] ?? "");
  return M.of(p).filter((o) => o.kind === "letter" || o.kind === "was_here").map((o) => ({ id: o.id, what: o.kind === "was_here" ? "was_here" as const : w(o, "what") as "sick" | "letter", by: o.by, at: Number(o.d["on"] ?? o.at), from: w(o, "from"), until: w(o, "until"), to: w(o, "to"), text: w(o, "text"), off: off.has(o.id) })).reverse();
}

// ---- a yes to a treatment
export interface MedYes { what: string; yes: boolean; who: "person" | "guardian"; paper: boolean; by: string; at: number }
/** Who explained it writes down what the person, or a child's parent or guardian, decided. The newest word on the same treatment counts, so a
 *  yes can always be taken back. Emergency care never waits for it. */
export function medSaid(M: LiveMed, by: string, p: string, x: { what: string; yes: boolean; who: "person" | "guardian"; paper: boolean; explained: boolean }): MedR { if (!M.can(by, "note")) return chNo("role"); if (!chTidy(x.what)) return chNo("what"); if (x.yes && !x.explained) return chNo("explained"); M.put(by, p, "consent", { what: chTidy(x.what), yes: x.yes, who: x.who, paper: x.paper }); return { ok: true }; }
export function medSaidNow(M: LiveMed, p: string): MedYes[] { const m = new Map<string, MedYes>(); for (const o of M.of(p, "consent")) { const what = String(o.d["what"]), k = what.toLowerCase(); m.delete(k); m.set(k, { what, yes: o.d["yes"] === true, who: o.d["who"] === "guardian" ? "guardian" : "person", paper: o.d["paper"] === true, by: o.by, at: o.at }); } return [...m.values()].reverse(); }
