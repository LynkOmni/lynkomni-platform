/** What tours, tables, appointments, classes and spaces share in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json): people, rooms and things
 *  that are free together or not at all, a number of places held and kept, a number of people inside that is never passed, and a year that agrees. */
import { bkShare } from "./booklive.js";

export interface VsUnit { id: string; kind: string; size: number; has: readonly string[]; /** Seconds nobody can use it after each visit. */ after: number; from: number; to: number }
export interface VsNeed { kind: string; n?: number; size?: number; has?: readonly string[]; /** Only these, or these first. */ only?: readonly string[]; first?: readonly string[] }
export interface VsLeg { needs: readonly VsNeed[]; from: number; to: number }
export class VsPlan {
  units = new Map<string, VsUnit>(); private busy = new Map<string, { from: number; to: number; by: string }[]>();
  add(x: Partial<VsUnit> & Pick<VsUnit, "id" | "kind">): void { this.units.set(x.id, { size: 1, has: [], after: 0, from: -Infinity, to: Infinity, ...x }); }
  isFree(id: string, from: number, to: number, but = ""): boolean { const u = this.units.get(id)!; return from >= u.from && to <= u.to && !(this.busy.get(id) ?? []).some((b) => b.by !== but && from < b.to + u.after && to + u.after > b.from); }
  /** The ones that fit, the smallest first, so that the big one stays for who needs it. */
  fits(n: VsNeed, from: number, to: number): string[] { const f = n.first ?? []; return [...this.units.values()].filter((u) => u.kind === n.kind && u.size >= (n.size ?? 1) && (n.has ?? []).every((h) => u.has.includes(h)) && (!n.only || n.only.includes(u.id)) && this.isFree(u.id, from, to)).sort((a, b) => Number(f.includes(b.id)) - Number(f.includes(a.id)) || a.size - b.size || a.has.length - b.has.length || (a.id < b.id ? -1 : 1)).map((u) => u.id); }
  /** Every leg with everything it needs, or nothing at all. */
  take(by: string, legs: readonly VsLeg[]): string[][] | null {
    const out: string[][] = [], put: [string, string][] = []; const undo = (): null => { for (const [u] of put) this.leave(by, u); return null; };
    for (const l of legs) { const all = l.needs.flatMap((n) => Array.from({ length: n.n ?? 1 }, () => this.fits(n, l.from, l.to))), order = all.map((_, i) => i).sort((a, b) => all[a]!.length - all[b]!.length), got = new Map<number, string>(), who = new Map<string, number>(); const seek = (i: number, seen: Set<string>): boolean => { for (const u of all[i]!) { if (seen.has(u)) continue; seen.add(u); const o = who.get(u); if (o === undefined || seek(o, seen)) { who.set(u, i); got.set(i, u); return true; } } return false; }; for (const i of order) if (!seek(i, new Set())) return undo(); const ids = all.map((_, i) => got.get(i)!); for (const u of ids) { (this.busy.get(u) ?? this.busy.set(u, []).get(u)!).push({ from: l.from, to: l.to, by }); put.push([u, by]); } out.push(ids); }
    return out;
  }
  leave(by: string, unit?: string): void { for (const [u, l] of this.busy) if (!unit || u === unit) this.busy.set(u, l.filter((b) => b.by !== by)); }
  uses(id: string): readonly { from: number; to: number; by: string }[] { return [...(this.busy.get(id) ?? [])].sort((a, b) => a.from - b.from); }
  clashes(): number { let n = 0; for (const [u, l] of this.busy) { const s = [...l].sort((a, b) => a.from - b.from); for (let i = 1; i < s.length; i++) if (s[i]!.from < s[i - 1]!.to + this.units.get(u)!.after) n++; } return n; }
}
/** A number of places: held for a while, kept when paid, free again when the time is over. Whoever sells, it is one number. */
export class VsPlaces { private held = new Map<string, { n: number; until: number }>(); kept = new Map<string, number>(); constructor(public most: number, private now: () => number) {} free(): number { for (const [k, h] of this.held) if (h.until <= this.now()) this.held.delete(k); return this.most - [...this.held.values()].reduce((n, h) => n + h.n, 0) - [...this.kept.values()].reduce((n, x) => n + x, 0); } hold(k: string, n: number, s = 600): boolean { if (this.held.has(k) || this.kept.has(k)) return true; if (n < 1 || this.free() < n) return false; this.held.set(k, { n, until: this.now() + s }); return true; } keep(k: string): boolean { if (this.kept.has(k)) return true; this.free(); const h = this.held.get(k); if (!h) return false; this.held.delete(k); this.kept.set(k, h.n); return true; } drop(k: string): void { this.held.delete(k); this.kept.delete(k); } }
/** People inside over time: a stay is allowed only when the number is never above the most at any moment of it. */
export class VsInside { private l: { from: number; to: number; n: number; by: string }[] = []; constructor(public most: number) {} at(t: number): number { return this.l.reduce((n, x) => n + (x.from <= t && t < x.to ? x.n : 0), 0); } peak(from: number, to: number): number { return Math.max(this.at(from), ...this.l.filter((x) => x.from > from && x.from < to).map((x) => this.at(x.from))); } add(by: string, from: number, to: number, n: number): boolean { if (this.peak(from, to) + n > this.most) return false; this.l.push({ from, to, n, by }); return true; } out(by: string, t: number): void { for (const x of this.l) if (x.by === by && x.to > t) x.to = Math.max(x.from, t); } }
/** Money to parts that add up to it, the first ones a unit more. */
export function vsParts(total: number, weights: readonly number[]): number[] { const all = weights.reduce((n, w) => n + w, 0), s = weights.map((w) => (all ? Math.floor((total * w) / all) : 0)); let left = total - s.reduce((n, x) => n + x, 0); for (let i = 0; left > 0 && i < s.length; i++) if (weights[i]) { s[i]!++; left--; } return s; }
export const vsTax = (n: number, bp: number): number => n - Math.round((n * 10000) / (10000 + bp));
/** A year by country or house: what came in is commission, tax, costs, refunds and what the business keeps. */
export class VsYear { private t = new Map<string, { n: number; paid: number; back: number; tax: number; costs: number; commission: number; keeps: number; held: number }>(); of(k: string): { n: number; paid: number; back: number; tax: number; costs: number; commission: number; keeps: number; held: number } { let x = this.t.get(k); if (!x) { x = { n: 0, paid: 0, back: 0, tax: 0, costs: 0, commission: 0, keeps: 0, held: 0 }; this.t.set(k, x); } return x; } row(k: string, r: { paid: number; back?: number; tax_bp: number; costs?: number; commission: number; held?: number }): void { const x = this.of(k), kept = r.paid - (r.back ?? 0) - (r.held ?? 0), tax = vsTax(kept, r.tax_bp), c = kept > 0 ? r.commission : 0; x.n++; x.paid += r.paid; x.back += r.back ?? 0; x.held += r.held ?? 0; x.tax += tax; x.costs += r.costs ?? 0; x.commission += c; x.keeps += kept - tax - (r.costs ?? 0) - c; } agrees(): boolean { return [...this.t.values()].every((x) => x.paid === x.back + x.held + x.tax + x.costs + x.commission + x.keeps); } differ(books: ReadonlyMap<string, number>): { k: string; by: number }[] { return [...books].map(([k, n]) => ({ k, by: this.of(k).paid - n })).filter((x) => x.by); } }
/** Stars that come from many new accounts or one device on few days: shown to a person, never taken away by itself. */
export function vsStarsLook(l: readonly { by: string; device: string; day: number; stars: number; first: boolean }[], least = 10): { look: boolean; why: string[] } { const top = (f: (x: { device: string; day: number }) => string | number): number => { const m = new Map<string | number, number>(); for (const x of l) m.set(f(x), (m.get(f(x)) ?? 0) + 1); return Math.max(0, ...m.values()); }, why = [...(top((x) => x.device) >= 5 ? ["device"] : []), ...(top((x) => x.day) >= least && top((x) => x.day) * 2 >= l.length ? ["day"] : []), ...(l.length >= least && l.filter((x) => x.first).length * 10 >= l.length * 8 ? ["new"] : [])]; return { look: why.length >= 2, why }; }
export const vsShare = bkShare;
/** Each one gets a place that suits, so that the worth of those who have one is as large as it can be (the heaviest first, moving others along when that helps). */
export function vsMatch<T extends { id: string; worth: number }>(l: readonly T[], slots: readonly string[], suits: (x: T, slot: string) => boolean): Map<string, string> { const has = new Map<string, T>(), put = (x: T, seen: Set<string>): boolean => { for (const s of slots) { if (seen.has(s) || !suits(x, s)) continue; seen.add(s); const o = has.get(s); if (!o || put(o, seen)) { has.set(s, x); return true; } } return false; }; for (const x of [...l].sort((a, b) => b.worth - a.worth || (a.id < b.id ? -1 : 1))) put(x, new Set()); return new Map([...has].map(([s, x]) => [x.id, s])); }
/** Visitors invited before the day (LynkAttend, build section 13). Rules: catalog/visits.v1.json; the Python reference is core/visits.py
 *  (contract/vectors/visits.v1.json, `python3 tools/visits_vectors.py` after a change). The kiosk never refuses anybody and never says
 *  why someone waits; names, codes and signatures never go into an event. */
import { screenName } from "./screenname.js";
import type { NameHow } from "./screenname.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { VISITS } from "./visits.generated.js";
import { noticeHtml } from "./errorbox.js";

export type VpDocument = (typeof VISITS.documents)[number];
export interface VpDraft { names: string[]; host: string; from: string; until: string; start: number; end: number }
export interface VpLog { in: number; out: number | null; visitor?: string }
export interface VpRules { from: string; until: string; start: number; end: number; paper: boolean; approved: string | null; refused: boolean; cancelled: boolean; log: VpLog[]; signed: { mark: string } | null }
export interface VpVisit extends VpRules { id: string; name: string; host: string; by: string; code: string }
export interface VpPaper { version: number; title: string; text: string; mark: string }
export interface VpName { id: string; name: string; reason: string; added: string }
export type VpState = "waiting" | "expected" | "inside" | "over" | "no_show" | "refused" | "cancelled";
export type VpSay = "ok" | "ask" | "inside" | "other_day" | "early" | "pause";

export function vpDayNo(d: string): number | null { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d); if (!m) return null; const x = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!); return new Date(x).toISOString().slice(0, 10) === d ? x / 86_400_000 : null; }
export function vpProblems(v: VpDraft, today: string): string[] {
  const names = v.names.map((n) => n.trim()).filter(Boolean), a = vpDayNo(v.from), z = vpDayNo(v.until), t = vpDayNo(today)!, out: string[] = [];
  if (!names.length || names.length > VISITS.names_at_once || names.some((n) => [...n].length > VISITS.name_max)) out.push("names");
  if (!v.host) out.push("host");
  if (a === null || z === null || a < t || z < a || z - a >= VISITS.longest_days || a - t > VISITS.ahead_days) out.push("days");
  if (!(v.start >= 0 && v.start < v.end && v.end <= 1439)) out.push("times");
  return out;
}
export const vpPlainName = (name: string): string => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, " ").split(/\s+/).filter(Boolean).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(" ");
export function vpOnList<R extends { name: string; added: string }>(name: string, rows: readonly R[], today: string): R | null {
  const n = vpPlainName(name), t = vpDayNo(today)!; return (n && rows.find((r) => vpPlainName(r.name) === n && t - vpDayNo(r.added)! <= VISITS.list_kept_days)) || null;
}
export function vpState(v: VpRules, today: string): VpState {
  if (v.cancelled) return "cancelled"; if (v.refused) return "refused"; if (v.log.length && v.log[v.log.length - 1]!.out === null) return "inside";
  if (v.approved === null) return today <= v.until ? "waiting" : "over"; return today <= v.until ? "expected" : v.log.length ? "over" : "no_show";
}
export function vpDoor(v: VpRules, today: string, minute: number): VpSay {
  const s = vpState(v, today); if (s === "inside") return "inside"; if (s !== "expected") return "ask"; if (today < v.from) return "other_day";
  if (minute < v.start - VISITS.early_minutes) return "early"; return minute > v.end ? "ask" : "ok";
}
export const vpPaperMark = (title: string, text: string): string => shaHex(sha256(shaUtf8(`${title}\n${text}`)));
export function vpStep(v: VpRules, paper: { mark: string } | null, doc: string, listed: boolean): "paper" | "document" | "manager" | "in" {
  if (v.paper && paper && v.signed?.mark !== paper.mark) return "paper"; if (!(VISITS.documents as readonly string[]).includes(doc)) return "document"; return doc === "none" || listed ? "manager" : "in";
}

export interface VpPort {
  now: () => number; tz: () => string; id: () => string; digits: (n: number) => string;
  people: () => { id: string; name: string }[];
  /** The sign-in itself stays LynkAttend's: it writes the event, tells the host and keeps the fire list. Gives the visitor's own id. */
  signIn: (v: VpVisit, doc: VpDocument, waits: boolean) => string;
  emit: (type: string, payload: Record<string, unknown>) => void;
}
export class LiveVisits {
  visits: VpVisit[] = []; list: VpName[] = []; paper: VpPaper | null = null; note: string[] = []; shown: { id: string; code: string }[] = [];
  form = { open: false, names: "", host: "", from: "", until: "", start: "09:00", end: "17:00", paper: false }; pform = { title: "", text: "" }; nform = { name: "", reason: "" };
  /** The kiosk's own steps; forgotten when the visitor leaves it. */
  kiosk: { step: "code" | "paper" | "doc" | "done"; typed: string; say: VpSay | ""; visit: string; sign: string; agree: boolean; waits: boolean } = LiveVisits.fresh();
  private wrong = 0; private until = 0;
  constructor(private p: VpPort) {}
  static fresh(): LiveVisits["kiosk"] { return { step: "code", typed: "", say: "", visit: "", sign: "", agree: false, waits: false }; }
  today(): string { return new Intl.DateTimeFormat("en-CA", { timeZone: this.p.tz(), year: "numeric", month: "2-digit", day: "2-digit" }).format(this.p.now()); }
  private minute(): number { const x = new Intl.DateTimeFormat("en-GB", { timeZone: this.p.tz(), hour: "2-digit", minute: "2-digit", hour12: false }).format(this.p.now()).split(":").map(Number); return (x[0]! % 24) * 60 + x[1]!; }
  private get(id: string): VpVisit { const v = this.visits.find((x) => x.id === id); if (!v) throw new Error("there is no such visit"); return v; }
  private newCode(): string { for (;;) { const c = this.p.digits(VISITS.code_digits); if (!this.visits.some((v) => v.code === c)) return c; } }
  private said(v: VpVisit, state: string): void { this.p.emit("VisitPlanned", { visit_id: v.id, state, host_id: v.host }); }

  invite(d: VpDraft & { paper: boolean }, who: { id: string; boss: boolean }): string[] {
    const why = vpProblems(d, this.today()); if (why.length) return why; this.shown = [];
    for (const n of d.names.map((x) => x.trim()).filter(Boolean)) {
      const v: VpVisit = { id: this.p.id(), name: n, host: d.host, by: who.id, code: this.newCode(), from: d.from, until: d.until, start: d.start, end: d.end, paper: d.paper && this.paper !== null, approved: who.boss ? who.id : null, refused: false, cancelled: false, log: [], signed: null };
      this.visits.push(v); this.shown.push({ id: v.id, code: v.code }); this.said(v, who.boss ? "expected" : "waiting");
    }
    return [];
  }
  decide(id: string, yes: boolean, boss: string): void { const v = this.get(id); if (vpState(v, this.today()) !== "waiting") return; if (yes) v.approved = boss; else v.refused = true; this.said(v, yes ? "expected" : "refused"); }
  cancel(id: string): void { const v = this.get(id), s = vpState(v, this.today()); if (s !== "waiting" && s !== "expected") return; v.cancelled = true; this.said(v, "cancelled"); }
  again(id: string): void { const v = this.get(id); v.code = this.newCode(); this.shown = [{ id, code: v.code }]; }
  setPaper(title: string, text: string): boolean {
    title = title.trim(); text = text.trim(); if (!title || !text || [...title].length > VISITS.paper.title_max || [...text].length > VISITS.paper.text_max) return false;
    const mark = vpPaperMark(title, text); if (this.paper?.mark !== mark) this.paper = { version: (this.paper?.version ?? 0) + 1, title, text, mark }; return true;
  }
  checkName(name: string, reason: string): boolean { if (!vpPlainName(name) || !reason.trim() || [...reason].length > VISITS.reason_max || [...name].length > VISITS.name_max) return false; this.list.push({ id: this.p.id(), name: name.trim(), reason: reason.trim(), added: this.today() }); return true; }

  /** A code at the kiosk. A wrong one and one that opens nothing now say the same, so nobody learns who is expected. */
  enter(code: string): void {
    const k = this.kiosk, t = this.p.now(); if (t < this.until) { k.say = "pause"; k.typed = ""; return; }
    const v = this.visits.find((x) => x.code === code); k.typed = "";
    if (!v) { this.wrong += 1; const stop = this.wrong >= VISITS.wrong_tries; if (stop) { this.wrong = 0; this.until = t + VISITS.pause_seconds * 1000; } k.say = stop ? "pause" : "ask"; return; }
    this.wrong = 0; k.say = vpDoor(v, this.today(), this.minute()); k.visit = k.say === "ask" ? "" : v.id;
    if (k.say === "ok") k.step = vpStep(v, this.paper, "official", false) === "paper" ? "paper" : "doc";
  }
  sign(): boolean {
    const k = this.kiosk, v = this.get(k.visit); if (!this.paper || !k.agree || !k.sign.trim() || [...k.sign].length > VISITS.name_max) return false;
    v.signed = { mark: this.paper.mark }; this.p.emit("VisitorPaperSigned", { visit_id: v.id, mark: this.paper.mark }); k.step = "doc"; k.sign = ""; return true;
  }
  arrive(doc: VpDocument): void {
    const k = this.kiosk, v = this.get(k.visit), s = vpStep(v, this.paper, doc, vpOnList(v.name, this.list, this.today()) !== null); if (s === "paper" || s === "document") return;
    v.log.push({ in: this.p.now(), out: null, visitor: this.p.signIn(v, doc, s === "manager") }); k.waits = s === "manager"; k.step = "done";
  }
  /** LynkAttend says a visitor left, or was not let in. */
  left(visitor: string): void { for (const v of this.visits) for (const l of v.log) if (l.visitor === visitor && l.out === null) l.out = this.p.now(); }
}

type VpT = (k: string, vars?: Record<string, string | number>) => string;
export interface VpLook { t: VpT; icon: (id: string) => string; day: (d: string) => string; time: (minutes: number) => string; boss: boolean; /** what a shared screen shows of a name */ names?: NameHow }
const vpE = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const vpMin = (s: string): number => { const m = /^(\d\d):(\d\d)$/.exec(s); return m ? +m[1]! * 60 + +m[2]! : -1; };
const vpWhen = (v: VpRules, L: VpLook): string => `${L.day(v.from)}${v.until === v.from ? "" : ` – ${L.day(v.until)}`}, ${L.time(v.start)} – ${L.time(v.end)}`;
const VP_WORD: Record<VpState, string> = { waiting: "vp_waiting", expected: "vp_is_expected", inside: "ppl_at_vstate_inside", over: "ppl_at_vstate_left", no_show: "ppl_missed", refused: "ppl_at_vstate_refused", cancelled: "vp_cancelled" };
const vpBtn = (act: string, text: string, cls = "ghost small", attrs = ""): string => `<button type="button" class="${cls}" data-act="${act}" ${attrs}>${vpE(text)}</button>`;
const vpField = (id: string, label: string, input: string): string => `<label class="fld" for="${id}"><span>${vpE(label)}</span>${input}</label>`;
/** The business's side: who is expected, the invitation, the paper, and for managers the names to check. Acts and fields start with vp:. */
export function vpManageHtml(s: LiveVisits, people: { id: string; name: string }[], L: VpLook): string {
  const { t } = L, f = s.form, today = s.today(), host = (id: string): string => people.find((p) => p.id === id)?.name ?? "", FIELD: Record<string, string> = { names: "vp-names", host: "vp-host", days: "vp-until", times: "vp-end" }, NAME: Record<string, string> = { names: "vp_names", host: "ppl_at_host", days: "vp_last", times: "vp_to" };
  const say = (w: string): string => (s.note.includes(w) ? noticeHtml(t, { level: "error", field: FIELD[w]!, text: t(NAME[w]!), how: t(`vp_e_${w}`, { n: w === "names" ? VISITS.names_at_once : VISITS.longest_days }) }) : "");
  const rows = s.visits.filter((v) => { const x = vpState(v, today); return x !== "over" && x !== "cancelled"; }).map((v) => { const st = vpState(v, today), c = s.shown.find((x) => x.id === v.id); return `<li class="vp-item"><p><strong dir="auto">${vpE(v.name)}</strong> <span class="tag">${vpE(t(VP_WORD[st]))}</span></p><p class="sub">${vpE(t("ppl_at_visiting", { name: host(v.host) }))} · ${vpE(vpWhen(v, L))}</p>${c ? `<p class="vp-code" role="status">${vpE(t("vp_code", { name: v.name, code: c.code }))}</p>` : ""}
    <div class="vp-acts">${st === "waiting" && L.boss ? vpBtn(`vp:yes:${v.id}`, t("vp_approve")) + vpBtn(`vp:no:${v.id}`, t("ppl_at_refuse")) : ""}${st === "expected" ? vpBtn(`vp:code:${v.id}`, t("vp_new_code")) : ""}${st === "waiting" || st === "expected" ? vpBtn(`vp:cancel:${v.id}`, t("vp_cancel")) : ""}</div></li>`; }).join("");
  const form = f.open ? `<div class="vp-form">${vpField("vp-names", t("vp_names"), `<textarea id="vp-names" aria-label="${vpE(t("vp_names"))}" rows="3" data-in="vp:names" data-draft="vp:names" placeholder="${vpE(t("hint_name"))}">${vpE(f.names)}</textarea>`)}${say("names")}
      ${vpField("vp-host", t("ppl_at_host"), `<select id="vp-host" data-in="vp:host"><option value="">${vpE(t("ppl_at_host"))}</option>${people.map((p) => `<option value="${p.id}"${f.host === p.id ? " selected" : ""}>${vpE(p.name)}</option>`).join("")}</select>`)}${say("host")}
      <div class="vp-two">${vpField("vp-from", t("vp_first"), `<input id="vp-from" aria-label="${vpE(t("vp_first"))}" type="date" placeholder="${vpE(L.day(today))}" data-in="vp:from" value="${vpE(f.from)}">`)}${vpField("vp-until", t("vp_last"), `<input id="vp-until" aria-label="${vpE(t("vp_last"))}" type="date" placeholder="${vpE(L.day(today))}" data-in="vp:until" value="${vpE(f.until)}">`)}</div>${say("days")}
      <div class="vp-two">${vpField("vp-start", t("vp_from"), `<input id="vp-start" aria-label="${vpE(t("vp_from"))}" type="time" placeholder="09:00" data-in="vp:start" value="${vpE(f.start)}">`)}${vpField("vp-end", t("vp_to"), `<input id="vp-end" aria-label="${vpE(t("vp_to"))}" type="time" placeholder="17:00" data-in="vp:end" value="${vpE(f.end)}">`)}</div>${say("times")}
      ${s.paper ? vpBtn("vp:paper", t("vp_need"), "ghost small", `aria-pressed="${f.paper}"`) : ""}${vpBtn("vp:save", t("vp_invite"), "primary", "data-saves")}</div>` : vpBtn("vp:open", `+ ${t("vp_invite")}`, "ghost");
  const card = (item: string, title: string, body: string): string => `<section class="card ph-card vp-card" data-item="${item}"><h2>${vpE(title)}</h2>${body}</section>`, none = `<p class="sub">${vpE(t("ppl_at_no_visitors"))}</p>`;
  const P = s.pform, N = s.nform;
  return card("visits_expected", t("vp_expected"), `${rows ? `<ul class="vp-list">${rows}</ul>` : none}${form}`) + (L.boss ? card("visits_paper", t("vp_paper"), `${vpField("vp-pt", t("vp_f_title"), `<input id="vp-pt" aria-label="${vpE(t("vp_f_title"))}" type="text" data-in="vp:ptitle" placeholder="${vpE(t("vp_paper"))}" value="${vpE(P.title)}">`)}${vpField("vp-px", t("vp_f_text"), `<textarea id="vp-px" aria-label="${vpE(t("vp_f_text"))}" rows="5" data-in="vp:ptext" data-draft="vp:ptext" placeholder="${vpE(t("vp_k_agree"))}">${vpE(P.text)}</textarea>`)}${vpBtn("vp:psave", t("ppl_sv_save"), "primary", "data-saves")}`)
    + card("visits_check", t("vp_list"), `<p class="sub">${vpE(t("vp_list_help"))}</p>${s.list.length ? `<ul class="vp-list">${s.list.map((x) => `<li class="vp-item"><p><strong dir="auto">${vpE(x.name)}</strong></p><p class="sub" dir="auto">${vpE(x.reason)}</p><div class="vp-acts">${vpBtn(`vp:forget:${x.id}`, t("ppl_sv_remove"))}</div></li>`).join("")}</ul>` : ""}<div class="vp-two">${vpField("vp-nn", t("ppl_at_name"), `<input id="vp-nn" aria-label="${vpE(t("ppl_at_name"))}" type="text" autocomplete="off" data-in="vp:nname" placeholder="${vpE(t("hint_name"))}" value="${vpE(N.name)}">`)}${vpField("vp-nr", t("vp_reason"), `<input id="vp-nr" aria-label="${vpE(t("vp_reason"))}" type="text" autocomplete="off" data-in="vp:nreason" placeholder="${vpE(t("vp_reason"))}" value="${vpE(N.reason)}">`)}</div>${vpBtn("vp:nadd", t("vp_add"), "ghost", "data-saves")}`) : "");
}
/** The kiosk: the code, the paper, the document, then welcome or please wait. */
export function vpKioskHtml(s: LiveVisits, people: { id: string; name: string }[], L: VpLook): string {
  const { t } = L, k = s.kiosk, v = s.visits.find((x) => x.id === k.visit);
  if (k.step === "code") {
    const why = !k.say || k.say === "ok" ? "" : k.say === "pause" ? t("ppl_door_paused") : (k.say === "early" || k.say === "other_day") && v ? t("vp_k_when", { when: vpWhen(v, L) }) : t("vp_k_no");
    return `<div class="vp-kiosk"><h3>${vpE(t("vp_k_type"))}</h3><p class="vp-dots" dir="ltr" role="status" aria-label="${k.typed.length}">${Array.from({ length: VISITS.code_digits }, (_, i) => `<span>${vpE(k.typed[i] ?? "")}</span>`).join("")}</p>${why ? `<p class="notice" role="status">${vpE(why)}</p>` : ""}
      <div class="ph-keys" dir="ltr">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-act="vp:d:${n}">${n}</button>`).join("")}<button type="button" data-act="vp:back" aria-label="${vpE(t("ppl_at_delete_key"))}">${L.icon("ui-arrow-left")}</button><button type="button" data-act="vp:d:0">0</button><span></span></div></div>`;
  }
  if (k.step === "paper" && s.paper) return `<div class="vp-kiosk"><h3 dir="auto">${vpE(s.paper.title)}</h3><div class="vp-text" dir="auto" tabindex="0">${vpE(s.paper.text)}</div>
      <button type="button" class="ghost vp-agree" data-act="vp:agree" aria-pressed="${k.agree}">${k.agree ? L.icon("ui-check") : ""}<span>${vpE(t("vp_k_agree"))}</span></button>${vpField("vp-sign", t("vp_k_sign"), `<input id="vp-sign" aria-label="${vpE(t("vp_k_sign"))}" type="text" autocomplete="off" data-in="vp:sign" placeholder="${vpE(t("hint_name"))}" value="${vpE(k.sign)}">`)}${vpBtn("vp:signed", t("vp_sign"), "primary")}</div>`;
  if (k.step === "doc") return `<div class="vp-kiosk"><h3>${vpE(t("vp_k_id"))}</h3>${VISITS.documents.map((d) => vpBtn(`vp:doc:${d}`, t(`ppl_at_doc_${d}`), "kchoice")).join("")}</div>`;
  return `<div class="vp-kiosk" role="status"><span class="bigcheck">${L.icon(k.waits ? "ui-clock" : "ui-check")}</span><h3>${vpE(k.waits ? t("vp_k_hold") : t("vp_k_done", { host: screenName(people.find((p) => p.id === v?.host) ?? { name: "" }, L.names) }))}</h3>${vpBtn("go:home", t("ppl_at_done"), "primary")}</div>`;
}
export function vpAct(a: string, s: LiveVisits, who: { id: string; boss: boolean }): boolean {
  const [x, what = "", id = ""] = a.split(":"); if (x !== "vp") return false; const k = s.kiosk, f = s.form;
  if (what === "d") { if (k.typed.length < VISITS.code_digits) k.typed += id; if (k.typed.length === VISITS.code_digits) s.enter(k.typed); else k.say = ""; }
  else if (what === "back") k.typed = k.typed.slice(0, -1); else if (what === "agree") k.agree = !k.agree; else if (what === "signed") s.sign(); else if (what === "doc") s.arrive(id as VpDocument);
  else if (what === "open") Object.assign(f, { open: true, names: "", host: "", from: s.today(), until: s.today(), paper: s.paper !== null }); else if (what === "paper") f.paper = !f.paper;
  else if (what === "save") { s.note = s.invite({ names: f.names.split("\n"), host: f.host, from: f.from, until: f.until, start: vpMin(f.start), end: vpMin(f.end), paper: f.paper }, who); if (!s.note.length) f.open = false; }
  else if (what === "code") s.again(id); else if (what === "cancel") s.cancel(id); else if (!who.boss) return true;
  else if (what === "yes" || what === "no") s.decide(id, what === "yes", who.id); else if (what === "psave") s.setPaper(s.pform.title, s.pform.text); else if (what === "nadd") { if (s.checkName(s.nform.name, s.nform.reason)) s.nform = { name: "", reason: "" }; } else if (what === "forget") s.list = s.list.filter((n) => n.id !== id);
  return true;
}
/** What is typed. True: it was ours. */
export function vpInput(key: string, value: string, s: LiveVisits): boolean {
  if (!key.startsWith("vp:")) return false; const x = key.slice(3), f = s.form;
  if (x === "names" || x === "host" || x === "from" || x === "until" || x === "start" || x === "end") f[x] = value; else if (x === "ptitle") s.pform.title = value; else if (x === "ptext") s.pform.text = value; else if (x === "nname") s.nform.name = value; else if (x === "nreason") s.nform.reason = value; else if (x === "sign") s.kiosk.sign = value;
  return true;
}
