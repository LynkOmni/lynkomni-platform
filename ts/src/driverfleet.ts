/** LynkDriver for a whole organisation (DRIVER UPDATE, blueprint 95; catalog/driver-fleet.v1.json, `python3 tools/driver_fleet_register.py`
 *  after a change): every printer of every site in one place. A paper is printed once and by the right printer, a private one waits for its
 *  owner, nothing printed is kept, an update goes to a few devices first and goes back by itself when it does harm. The engine brings in no
 *  service: a device's own part of LynkDriver is handed in. Works without internet; whole numbers only. */
import { DRIVER_FLEET } from "./driverfleet.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const FLT = DRIVER_FLEET, FLT_HOUR = 3600;
export type FltDoc = keyof typeof FLT.documents;
export const fltDocs = (): FltDoc[] => Object.keys(FLT.documents) as FltDoc[];
export type FltState = "queued" | "sent" | "accepted" | "confirmed" | "failed";
export type FltWait = "" | "owner" | "printer" | "yes" | "look";
/** What a page costs is the business's own figure, in whole minor units for 1,000 pages; without one no cost is shown. */
export interface FltPrinter { id: string; name: string; site: string; place: string; role: string; model: string; color: boolean; works: boolean; address?: string; cost?: { mono: number; color: number; both?: { mono: number; color: number } }; note?: string; both?: boolean; hidden?: boolean; /** The random mark in the code on it, made when the code is first asked for. */ code?: string }
export interface FltAsk { key: string; by: string; team: string; site: string; place?: string; role: string; doc: FltDoc; pages: number; copies: number; color: boolean; both?: boolean; data: Uint8Array; source: string; /** The printer the person chose; another takes over only when it does not work. */ want?: string; /** The guest whose paper it is, and only then. */ guest?: string }
export type FltBy = (typeof FLT.caps.by)[number];
export type FltEvery = (typeof FLT.caps.every)[number];
export interface FltCap { kind: "team" | "person"; id: string; by: FltBy; most: number; every: FltEvery }
export type FltFor = (typeof FLT.gives)[number];
/** A printer somebody has without asking: everybody, a place, a team or one person; `first` makes it their first choice. */
export interface FltGive { printer: string; kind: FltFor; to: string; first: boolean }
export interface FltWho { id: string; team: string; place: string; site: string }
export interface FltJob { n: number; key: string; by: string; team: string; site: string; place: string; role: string; doc: FltDoc; pages: number; copies: number; color: boolean; sha: string; source: string; at: number; state: FltState; waits: FltWait; printer: string; tried: string[]; cost: number | null; both: boolean | null; helper: string; want: string; guest: string; ended: number | null; why: string; yes_by: string }
export interface FltLine { at: number; what: string; by: string; about: string }
export type FltWhy = "not_allowed" | "not_found" | "source" | "too_many" | "nothing" | "pin" | "locked" | "same_person" | "not_yours" | "wrong_state" | "changed" | "already" | "no_reason" | "self_only" | "file" | "off" | "person" | "busy" | "address";
export type FltDone<T = object> = ({ ok: true } & T) | { ok: false; why: FltWhy };
const fltNo = (why: FltWhy): { ok: false; why: FltWhy } => ({ ok: false, why });
export const fltMay = (role: string): boolean => (FLT.may_change as readonly string[]).includes(role);
const fltWhole = (n: number, least: number, most: number): boolean => Number.isSafeInteger(n) && n >= least && n <= most;
export const fltSheets = (j: { pages: number; copies: number }): number => j.pages * j.copies;
/** One rounding for the whole paper, half up. */
export function fltCost(p: FltPrinter, j: { pages: number; copies: number; color: boolean; both?: boolean | null }): number | null { const c = (j.both ?? p.both) && p.cost?.both ? p.cost.both : p.cost; return c ? Math.floor((2 * fltSheets(j) * (j.color && p.color ? c.color : c.mono) + 1000) / 2000) : null; }
/** The month, quarter or year a moment is in. */
export function fltPeriod(at: number, every: FltEvery): string { const m = fltMonth(at), y = m.slice(0, 4); return every === "year" ? y : every === "quarter" ? `${y}-Q${Math.ceil(Number(m.slice(5)) / 3)}` : m; }
export const fltMonth = (at: number): string => new Date(at * 1000).toISOString().slice(0, 7);

/** Every printer and every paper of one organisation. The names of sites, teams and people are the organisation's own references. */
/** An address in the business's own network: four numbers from 0 to 255. */
export const fltAddress = (a: string): boolean => /^(?:\d{1,3}\.){3}\d{1,3}$/.test(a) && a.split(".").every((x) => Number(x) <= 255);
export class LiveDriverFleet {
  printers: FltPrinter[] = []; jobs: FltJob[] = []; log: FltLine[] = []; caps: FltCap[] = []; gives: FltGive[] = []; wanted: FltPrinter[] = []; private own = new Map<string, { add: string[]; drop: string[]; first: string }>(); private data = new Map<number, Uint8Array>(); private sources = new Set<string>(["lynkomni"]); private wrong = new Map<string, { n: number; until: number }>(); private n = 0;
  constructor(private now: () => number) {}
  private note(what: string, by: string, about: string): void { this.log.push({ at: this.now(), what, by, about }); }
  time(): number { return this.now(); }
  clock(now: () => number): void { this.now = now; }
  get(id: string): FltPrinter | undefined { return this.printers.find((p) => p.id === id); }
  job(n: number): FltJob | undefined { return this.jobs.find((j) => j.n === n); }
  /** Whether what is to be printed is still held here: only until it is on paper, or until its time ends. */
  holds(n: number): boolean { return this.data.has(n); }

  // ---- what the owner or a manager sets
  put(p: FltPrinter, who: string, role: string): FltDone { if (!fltMay(role)) return fltNo("not_allowed"); const i = this.printers.findIndex((x) => x.id === p.id); if (i < 0) this.printers.push({ ...p }); else this.printers[i] = { ...p }; this.note(i < 0 ? "printer_added" : "printer_changed", who, p.name); this.settle(); return { ok: true }; }
  works(id: string, yes: boolean): void { const p = this.get(id); if (!p || p.works === yes) return; p.works = yes; this.note(yes ? "printer_back" : "printer_away", "", id); if (!yes) for (const j of this.jobs) if (j.printer === id && (j.state === "sent" || j.state === "accepted")) this.away(j); this.settle(); }
  allow(source: string, yes: boolean, who: string, role: string): FltDone { if (!fltMay(role)) return fltNo("not_allowed"); if (source === "lynkomni") return fltNo("already"); if (yes) this.sources.add(source); else this.sources.delete(source); this.note(yes ? "source_allowed" : "source_stopped", who, source); return { ok: true }; }
  /** The one page limit a team had before limits grew: pages in a month. */
  limit(team: string, pages: number | null, who: string, role: string): FltDone { return this.cap({ kind: "team", id: team, by: "pages", every: "month", most: pages ?? 0 }, pages !== null, who, role); }
  /** Sets a limit, or takes it off. One of each kind for a team or a person. */
  cap(c: FltCap, on: boolean, who: string, role: string): FltDone {
    if (!fltMay(role)) return fltNo("not_allowed"); if (!c.id.trim()) return fltNo("person"); if (on && !fltWhole(c.most, 0, c.by === "money" ? 1_000_000_000_000 : 10_000_000)) return fltNo("too_many");
    const same = (x: FltCap): boolean => x.kind === c.kind && x.id === c.id && x.by === c.by; if (!on && !this.caps.some(same) && c.kind === "person") return fltNo("not_found"); this.caps = this.caps.filter((x) => !same(x)); if (on) this.caps.push({ ...c }); this.note(on ? "limit" : "limit_off", who, c.id); this.settle(); return { ok: true };
  }
  /** The printer goes. What waits for it looks for another; one that prints now is waited for. */
  drop(id: string, who: string, role: string): FltDone { if (!fltMay(role)) return fltNo("not_allowed"); const p = this.get(id); if (!p) return fltNo("not_found"); if (this.jobs.some((j) => j.printer === id && (j.state === "sent" || j.state === "accepted"))) return fltNo("busy"); this.printers = this.printers.filter((x) => x !== p); this.gives = this.gives.filter((g) => g.printer !== id); this.note("printer_removed", who, p.name); return { ok: true }; }
  /** The apps that may print, LynkOmni first, and those that asked and were refused. */
  apps(): { may: string[]; asked: string[] } { return { may: [...this.sources].sort((a, b) => Number(b === "lynkomni") - Number(a === "lynkomni") || (a < b ? -1 : 1)), asked: [...new Set(this.log.filter((l) => l.what === "source_refused").map((l) => l.about))].filter((a) => !this.sources.has(a)).sort() }; }

  // ---- who has which printer
  give(g: FltGive, on: boolean, who: string, role: string): FltDone {
    if (!fltMay(role)) return fltNo("not_allowed"); const p = this.get(g.printer); if (!p) return fltNo("not_found"); if (g.kind !== "all" && !g.to.trim()) return fltNo("person"); const to = g.kind === "all" ? "" : g.to.trim(), same = (x: FltGive): boolean => x.printer === g.printer && x.kind === g.kind && x.to === to;
    if (!on && !this.gives.some(same)) return fltNo("not_found"); this.gives = this.gives.filter((x) => !same(x)); if (on) { if (g.first) this.gives = this.gives.map((x) => (x.kind === g.kind && x.to === to ? { ...x, first: false } : x)); this.gives.push({ ...g, to }); } this.note(on ? "given" : "given_back", who, p.name); return { ok: true };
  }
  private fits(g: FltGive, w: FltWho): boolean { return g.kind === "all" || (g.kind === "team" && g.to === w.team) || (g.kind === "place" && g.to === w.place) || (g.kind === "person" && g.to === w.id); }
  /** A person's printers at this site: those given to them and those they added, without those they took off. The first choice is their own, else the nearest rule's. */
  mine(w: FltWho): { p: FltPrinter; first: boolean; given: boolean }[] {
    const o = this.own.get(w.id) ?? { add: [], drop: [], first: "" }, g = this.gives.filter((x) => this.fits(x, w)), near = (x: FltGive): number => FLT.gives.indexOf(x.kind);
    const l = this.printers.filter((p) => p.site === w.site && !o.drop.includes(p.id) && (o.add.includes(p.id) || g.some((x) => x.printer === p.id))), first = l.some((p) => p.id === o.first) ? o.first : [...g].filter((x) => x.first && l.some((p) => p.id === x.printer)).sort((a, b) => near(b) - near(a))[0]?.printer ?? "";
    return l.map((p) => ({ p, first: p.id === first, given: g.some((x) => x.printer === p.id) })).sort((a, b) => Number(b.first) - Number(a.first) || (a.p.name < b.p.name ? -1 : 1));
  }
  /** Printers of this site the person may add: never a hidden one. */
  offered(w: FltWho): FltPrinter[] { const has = new Set(this.mine(w).map((x) => x.p.id)); return this.printers.filter((p) => p.site === w.site && !p.hidden && !has.has(p.id)).sort((a, b) => (a.name < b.name ? -1 : 1)); }
  add(w: FltWho, id: string): FltDone { if (!this.offered(w).some((p) => p.id === id)) return fltNo("not_found"); const o = this.keep(w.id); o.drop = o.drop.filter((x) => x !== id); o.add.push(id); return { ok: true }; }
  takeOff(w: FltWho, id: string): FltDone { if (!this.mine(w).some((x) => x.p.id === id)) return fltNo("not_found"); const o = this.keep(w.id); o.add = o.add.filter((x) => x !== id); o.drop.push(id); if (o.first === id) o.first = ""; return { ok: true }; }
  first(w: FltWho, id: string): FltDone { if (!this.mine(w).some((x) => x.p.id === id)) return fltNo("not_found"); this.keep(w.id).first = id; return { ok: true }; }
  private keep(id: string): { add: string[]; drop: string[]; first: string } { let o = this.own.get(id); if (!o) this.own.set(id, (o = { add: [], drop: [], first: "" })); return o; }

  // ---- a paper
  /** The printer for a paper: the same site and the role it asks for, first where the person is, never one it already left in the middle. */
  best(j: { site: string; place: string; role: string; color: boolean; tried: readonly string[] }): FltPrinter | null {
    const l = this.printers.filter((p) => p.works && p.site === j.site && p.role === j.role && !j.tried.includes(p.id)), busy = (p: FltPrinter): number => this.jobs.filter((x) => x.printer === p.id && (x.state === "sent" || x.state === "accepted")).length;
    return l.sort((a, b) => Number(b.place === j.place) - Number(a.place === j.place) || Number(b.color === j.color) - Number(a.color === j.color) || busy(a) - busy(b) || (a.id < b.id ? -1 : 1))[0] ?? null;
  }
  used(team: string, month = fltMonth(this.now())): number { return this.jobs.filter((j) => j.team === team && FLT.documents[j.doc].limited && j.state === "confirmed" && fltMonth(j.ended!) === month).reduce((a, j) => a + fltSheets(j), 0) + this.jobs.filter((j) => j.team === team && FLT.documents[j.doc].limited && (j.state === "sent" || j.state === "accepted")).reduce((a, j) => a + fltSheets(j), 0); }
  /** What a limit has used up in the period of today, papers on their way included. */
  spent(c: FltCap): number {
    const now = fltPeriod(this.now(), c.every), l = this.jobs.filter((j) => (c.kind === "team" ? j.team : j.by) === c.id && FLT.documents[j.doc].limited && ((j.state === "confirmed" && fltPeriod(j.ended!, c.every) === now) || j.state === "sent" || j.state === "accepted"));
    return l.reduce((a, j) => a + (c.by === "money" ? j.cost ?? 0 : fltSheets(j)), 0);
  }
  /** The limits of one person: their own, and their team's when enough people print there for its figures to be shown. */
  left(w: FltWho): { cap: FltCap; used: number; left: number }[] {
    const many = (t: string): boolean => new Set(this.jobs.filter((j) => j.team === t && j.state === "confirmed" && fltMonth(j.ended!) === fltMonth(this.now())).map((j) => j.by)).size >= FLT.report_people_from;
    return this.caps.filter((c) => (c.kind === "person" ? c.id === w.id : c.id === w.team && (c.by === "paper" || many(c.id)))).map((cap) => { const used = cap.by === "paper" ? 0 : this.spent(cap); return { cap, used, left: Math.max(0, cap.most - used) }; });
  }
  private over(j: FltJob, p: FltPrinter | null): boolean {
    if (!FLT.documents[j.doc].limited || j.yes_by) return false; return this.caps.some((c) => (c.kind === "team" ? j.team : j.by) === c.id && (c.by === "paper" ? fltSheets(j) > c.most : this.spent(c) + (c.by === "money" ? (p && fltCost(p, j)) ?? 0 : fltSheets(j)) > c.most));
  }
  print(a: FltAsk): FltDone<{ job: FltJob }> {
    if (!this.sources.has(a.source)) { this.note("source_refused", a.by, a.source); return fltNo("source"); }
    const sha = shaHex(sha256(a.data)), was = this.jobs.find((j) => j.key === a.key && j.source === a.source); if (was) return was.sha === sha && was.by === a.by ? { ok: true, job: was } : fltNo("changed");
    if (!(a.doc in FLT.documents) || !a.data.length) return fltNo("nothing"); if (!fltWhole(a.pages, 1, FLT.pages_max) || !fltWhole(a.copies, 1, FLT.copies_max)) return fltNo("too_many");
    const j: FltJob = { n: ++this.n, key: a.key, by: a.by, team: a.team, site: a.site, place: a.place ?? "", role: a.role, doc: a.doc, pages: a.pages, copies: a.copies, color: a.color, sha, source: a.source, at: this.now(), state: "queued", waits: FLT.documents[a.doc].private ? "owner" : "", printer: "", tried: [], cost: null, both: a.both ?? null, helper: "", want: a.want ?? "", guest: a.guest ?? "", ended: null, why: "", yes_by: "" };
    this.jobs.push(j); this.data.set(j.n, a.data); this.go(j); return { ok: true, job: j };
  }
  /** On to the printer when nothing holds it back; a limit is asked before a printer is looked for. */
  private go(j: FltJob, at?: string): void {
    if (j.state !== "queued" || j.waits === "owner") return; const p = (at ? this.get(at) : this.liked(j) ?? this.best(j)) ?? null; if (this.over(j, p)) { j.waits = "yes"; return; }
    if (!p || !p.works) { j.waits = "printer"; return; } j.waits = ""; j.printer = p.id; j.state = "sent"; j.both ??= p.both ?? false; j.cost = fltCost(p, j);
  }
  /** The person's own first choice, when it works and can do this paper. */
  private liked(j: FltJob): FltPrinter | null { const c = this.get(j.want); if (c && c.works && !j.tried.includes(c.id)) return c; const f = this.mine({ id: j.by, team: j.team, place: j.place, site: j.site }).find((x) => x.first)?.p; return f && f.works && f.role === j.role && (!j.color || f.color) && !j.tried.includes(f.id) ? f : null; }
  private settle(): void { for (const j of this.jobs) if (j.state === "queued" && (j.waits === "printer" || j.waits === "")) this.go(j); }
  /** Its owner stands at a printer and types their own PIN: everything of theirs that waits comes out there, at any site. */
  release(who: string, pinOk: boolean, printer: string, only?: readonly number[]): FltDone<{ jobs: FltJob[] }> {
    const w = this.wrong.get(who) ?? { n: 0, until: 0 }, now = this.now(); if (w.until > now) return fltNo("locked");
    if (!pinOk) { w.n++; if (w.n >= FLT.pin.wrong) { w.n = 0; w.until = now + FLT.pin.lock_minutes * 60; this.note("pin_locked", who, printer); } this.wrong.set(who, w); return fltNo("pin"); }
    this.wrong.delete(who); const p = this.get(printer); if (!p) return fltNo("not_found"); if (!p.works) return fltNo("wrong_state");
    const l = this.jobs.filter((j) => (j.by === who || j.helper === who) && j.state === "queued" && j.waits === "owner" && (!only || only.includes(j.n)) && j.at + FLT.hold_hours * FLT_HOUR > now); if (!l.length) return fltNo("nothing");
    for (const j of l) { j.waits = ""; this.go(j, printer); this.note("released", who, String(j.n)); } return { ok: true, jobs: l };
  }
  /** Its owner lets one colleague fetch this paper, or nobody again. Pay, health and ID papers are fetched only by their owner. */
  help(n: number, to: string, who: string): FltDone { const j = this.job(n), h = to.trim().replace(/^@/, "").toLowerCase(); if (!j) return fltNo("not_found"); if (j.by !== who) return fltNo("not_yours"); if (j.state !== "queued" || j.waits !== "owner") return fltNo("wrong_state"); if (h && (FLT.self_only as readonly string[]).includes(j.doc)) return fltNo("self_only"); if (h === who || (h && !/^(?!\.)(?!.*\.\.)[a-z0-9._]{3,30}(?<!\.)$/.test(h))) return fltNo("person"); j.helper = h; this.note(h ? "helper" : "helper_off", who, h || String(n)); return { ok: true }; }
  /** Over the page limit: somebody else, an owner or a manager, says yes to this one paper. */
  say(n: number, yes: boolean, who: string, role: string): FltDone { const j = this.job(n); if (!j) return fltNo("not_found"); if (!fltMay(role)) return fltNo("not_allowed"); if (j.by === who) return fltNo("same_person"); if (j.waits !== "yes") return fltNo("wrong_state"); if (yes) { j.yes_by = who; j.waits = ""; this.go(j); } else this.end(j, "failed", "refused"); this.note(yes ? "yes" : "no", who, String(n)); return { ok: true }; }
  cancel(n: number, who: string, role: string): FltDone { const j = this.job(n); if (!j) return fltNo("not_found"); if (j.by !== who && !fltMay(role)) return fltNo("not_yours"); if (j.state !== "queued") return fltNo("wrong_state"); this.end(j, "failed", "cancelled"); this.note("cancelled", who, String(n)); return { ok: true }; }
  private end(j: FltJob, state: "confirmed" | "failed", why = ""): void { j.state = state; j.waits = ""; j.why = why; j.ended = this.now(); if (state === "failed") j.cost = null; this.data.delete(j.n); }

  // ---- what the printer says; a repeat changes nothing
  answer(n: number, what: "accepted" | "confirmed" | "refused", pages?: number): void {
    const j = this.job(n); if (!j || (j.state !== "sent" && j.state !== "accepted") || j.waits === "look") return; if (what === "confirmed" && pages && fltWhole(pages, 1, FLT.pages_max)) { j.pages = pages; const p = this.get(j.printer); if (p) j.cost = fltCost(p, j); }                // the printer counted the pages itself
    if (what === "accepted") j.state = "accepted"; else if (what === "confirmed") this.end(j, "confirmed"); else { j.tried.push(j.printer); this.back(j); } this.settle();
  }
  private back(j: FltJob): void { j.printer = ""; j.cost = null; j.state = "queued"; j.waits = ""; this.go(j); }
  /** The printer went away. What it had not begun goes to another by itself; what it had begun is looked at by a person when it may be printed only once. */
  private away(j: FltJob): void { if (j.state === "accepted" && FLT.documents[j.doc].once) { j.waits = "look"; return; } j.tried.push(j.printer); if (FLT.documents[j.doc].private) { j.printer = ""; j.cost = null; j.state = "queued"; j.waits = "owner"; } else this.back(j); }
  /** Somebody looked: it came out whole, or it did not. */
  looked(n: number, came: boolean, who: string): FltDone { const j = this.job(n); if (!j) return fltNo("not_found"); if (j.waits !== "look") return fltNo("wrong_state"); if (FLT.documents[j.doc].private && j.by !== who) return fltNo("not_yours"); if (came) this.end(j, "confirmed"); else { j.tried.push(j.printer); if (FLT.documents[j.doc].private) { j.printer = ""; j.state = "queued"; j.waits = "owner"; } else this.back(j); } this.note(came ? "came_out" : "again", who, String(n)); return { ok: true }; }
  /** What nobody fetched in time is deleted, and counted as paper saved. */
  tick(): number { let k = 0; for (const j of this.jobs) if (j.state === "queued" && j.waits === "owner" && j.at + FLT.hold_hours * FLT_HOUR <= this.now()) { this.end(j, "failed", "not_fetched"); k++; } const old = this.now() - FLT.log_days * 24 * FLT_HOUR; if (this.log[0] && this.log[0].at <= old) this.log = this.log.filter((l) => l.at > old); return k; }

  // ---- how much, how dear
  /** A month by team. A team with fewer people than the smallest group shows no figures of its own, and the next smallest hides with it when only one would. */
  report(month: string): { teams: { team: string; people: number; sheets: number | null; cost: number | null }[]; sheets: number; cost: number | null; saved: number; every_cost_known: boolean } {
    const done = this.jobs.filter((j) => j.state === "confirmed" && fltMonth(j.ended!) === month), sum = (l: FltJob[]): number => l.reduce((a, j) => a + fltSheets(j), 0), money = (l: FltJob[]): number | null => (l.some((j) => j.cost !== null) ? l.reduce((a, j) => a + (j.cost ?? 0), 0) : null);
    const teams = [...new Set(done.map((j) => j.team))].sort().map((team) => { const l = done.filter((j) => j.team === team); return { team, people: new Set(l.map((j) => j.by)).size, sheets: sum(l) as number | null, cost: money(l) }; }), small = teams.filter((x) => x.people < FLT.report_people_from), rest = teams.filter((x) => !small.includes(x)).sort((a, b) => a.people - b.people);
    if (small.length === 1 && rest[0]) small.push(rest[0]); for (const x of small) x.sheets = x.cost = null;
    return { teams, sheets: sum(done), cost: money(done), saved: sum(this.jobs.filter((j) => j.why === "not_fetched" && fltMonth(j.ended!) === month)), every_cost_known: done.every((j) => j.cost !== null) };
  }

  // ---- one site like another, and moving in
  /** Everything of one site for another: names, places, roles, models and page costs, never an address or a serial number. */
  copySite(from: string, to: string, who: string, role: string): FltDone<{ wanted: FltPrinter[] }> {
    if (!fltMay(role)) return fltNo("not_allowed"); if (this.printers.some((p) => p.site === to)) return fltNo("already"); const l = this.printers.filter((p) => p.site === from); if (!l.length) return fltNo("not_found");
    this.note("site_copied", who, `${from} ${to}`); this.wanted = l.map(({ address: _a, ...p }) => ({ ...p, id: "", site: to, works: false })); return { ok: true, wanted: this.wanted };
  }
  /** A wanted printer of the new site is there: with its address it takes its place. */
  arrived(i: number, address: string, who: string, role: string): FltDone { const w = this.wanted[i]; if (!w) return fltNo("not_found"); const r = this.byAddress({ ...w, address }, who, role); if (r.ok) this.wanted.splice(i, 1); return r; }
  /** One printer written by hand: its name, its address and where it stands. */
  byAddress(p: Omit<FltPrinter, "id" | "works">, who: string, role: string): FltDone {
    if (!fltMay(role)) return fltNo("not_allowed"); const a = (p.address ?? "").trim(), name = p.name.trim(); if (!name || [...name].length > FLT.printer.name_max) return fltNo("nothing"); if (!fltAddress(a)) return fltNo("address"); if (this.printers.some((x) => x.site === p.site && x.address === a)) return fltNo("already");
    return this.put({ ...p, id: `ip:${p.site}:${a}`, name, address: a, works: true }, who, role);
  }
  /** The devices found at the new site take the wanted places: the same model first, else the same kind of role by the person's own choice. */
  static match(wanted: readonly FltPrinter[], found: readonly { id: string; model: string }[]): { ready: FltPrinter[]; open: FltPrinter[]; spare: string[] } {
    const left = [...found], ready: FltPrinter[] = [], open: FltPrinter[] = []; for (const w of wanted) { const i = left.findIndex((f) => f.model === w.model); if (i < 0) { open.push(w); continue; } ready.push({ ...w, id: left[i]!.id, works: true }); left.splice(i, 1); } return { ready, open, spare: left.map((f) => f.id) };
  }
  /** A list from the old print server. Nothing joins while a row has a problem; a second reading of the same list adds nothing. */
  moveIn(rows: readonly Record<string, string>[], who: string, role: string): FltDone<{ added: number; there: number }> | { ok: false; why: "rows"; rows: { row: number; what: "missing" | "twice" | "address" }[] } {
    if (!fltMay(role)) return fltNo("not_allowed"); if (!rows.length || rows.length > FLT.move_in.rows_max) return fltNo("too_many"); const bad: { row: number; what: "missing" | "twice" | "address" }[] = [], seen = new Set<string>();
    rows.forEach((r, i) => { const a = (r["address"] ?? "").trim(); if (FLT.move_in.columns.some((c) => !(r[c] ?? "").trim())) bad.push({ row: i + 1, what: "missing" }); else if (!fltAddress(a)) bad.push({ row: i + 1, what: "address" }); else if (seen.has(a)) bad.push({ row: i + 1, what: "twice" }); seen.add(a); });
    if (bad.length) return { ok: false, why: "rows", rows: bad }; let added = 0, there = 0;
    for (const r of rows) { const address = r["address"]!.trim(); if (this.printers.some((p) => p.address === address && p.site === r["site"]!.trim())) { there++; continue; } this.printers.push({ id: `ip:${r["site"]!.trim()}:${address}`, name: r["name"]!.trim(), site: r["site"]!.trim(), place: "other", role: r["role"]!.trim(), model: r["model"]!.trim(), color: false, works: true, address }); added++; }
    this.note("moved_in", who, String(added)); this.settle(); return { ok: true, added, there };
  }
}

// ---- updates: a few first, then more, and back by themselves
export interface FltUnit { id: string; version: string; busy: string; open: boolean; battery: number | null; charging: boolean; metered: boolean }
export interface FltRollout { version: string; kind: "normal" | "required" | "security"; ring: number; since: number; state: "going" | "done" | "stopped"; answers: Record<string, boolean>; was: Record<string, string> }
/** Always the same place for a device in one update and another place in the next, so it is never the same shop that goes first. */
export const fltPlace = (id: string, version: string): string => shaHex(sha256(shaUtf8(`${version}|${id}`)));
export function fltRings(ids: readonly string[], version: string): string[][] { const l = [...ids].sort((a, b) => (fltPlace(a, version) < fltPlace(b, version) ? -1 : 1)); let from = 0; return FLT.updates.rings_percent.map((p) => { const to = Math.max(from, Math.ceil((l.length * p) / 100)), r = l.slice(from, to); from = to; return r; }); }
/** Whether a device takes an update now: never in the middle of work, not while the shop is open unless it is about safety, not on a weak battery or a costly line. */
export function fltTakes(u: FltUnit, kind: FltRollout["kind"]): { now: boolean; why: "" | "busy" | "open" | "battery" | "metered" } { if ((FLT.updates.never_during as readonly string[]).includes(u.busy)) return { now: false, why: "busy" }; if (u.battery !== null && !u.charging && u.battery < FLT.updates.battery_from_percent) return { now: false, why: "battery" }; if (u.metered && !(FLT.pieces.metered_kinds as readonly string[]).includes(kind)) return { now: false, why: "metered" }; return u.open && kind !== "security" ? { now: false, why: "open" } : { now: true, why: "" }; }
export class FltUpdates {
  units: FltUnit[] = []; roll: FltRollout | null = null; bad = new Set<string>();
  constructor(private now: () => number) {}
  start(version: string, kind: FltRollout["kind"], sealed: boolean, who: string): FltDone { if (!sealed || !who) return fltNo("not_allowed"); if (this.roll?.state === "going") return fltNo("already"); if (this.bad.has(version)) return fltNo("changed"); this.roll = { version, kind, ring: 0, since: this.now(), state: "going", answers: {}, was: {} }; return { ok: true }; }
  rings(): string[][] { return this.roll ? fltRings(this.units.map((u) => u.id), this.roll.version) : []; }
  /** The devices that take it now, in the rings that are open. */
  due(): FltUnit[] { const r = this.roll; if (!r || r.state !== "going") return []; const open = new Set(this.rings().slice(0, r.ring + 1).flat()); return this.units.filter((u) => open.has(u.id) && !(u.id in r.answers) && u.version !== r.version && fltTakes(u, r.kind).now); }
  /** A device says how it went; one that failed is back on its own old version at once. */
  told(id: string, well: boolean): void { const r = this.roll, u = this.units.find((x) => x.id === id); if (!r || !u || r.state !== "going" || id in r.answers) return; r.answers[id] = well; r.was[id] = u.version; if (well) u.version = r.version; this.step(); }
  /** On to the next ring only after its time and enough good answers; too many bad ones stop it and every device goes back. */
  step(): void {
    const r = this.roll; if (!r || r.state !== "going") return; const all = Object.values(r.answers), bad = all.filter((x) => !x).length, reached = this.rings().slice(0, r.ring + 1).flat();
    if (bad && bad * 100 >= FLT.updates.stop_from_percent * Math.max(1, reached.length)) { r.state = "stopped"; this.bad.add(r.version); for (const [id, v] of Object.entries(r.was)) { const u = this.units.find((x) => x.id === id); if (u) u.version = v; } return; }
    const here = reached.filter((id) => id in r.answers).length; if (here * 100 < FLT.updates.least_answers_percent * reached.length) return;
    if (r.ring === FLT.updates.rings_percent.length - 1) { if (here === reached.length) r.state = "done"; return; } if (this.now() - r.since >= FLT.updates.wait_hours[r.kind] * FLT_HOUR) { r.ring++; r.since = this.now(); this.step(); }
  }
}

// ---- a pack over a weak line or from the device beside it
export interface FltPack { version: string; bytes: number; pieces: string[]; whole: string }
export function fltPack(version: string, data: Uint8Array): FltPack { const pieces: string[] = []; for (let i = 0; i < data.length; i += FLT.pieces.bytes) pieces.push(shaHex(sha256(data.subarray(i, i + FLT.pieces.bytes)))); return { version, bytes: data.length, pieces, whole: shaHex(sha256(data)) }; }
/** A download that goes on where it stopped, takes only what changed since the old pack, and trusts nobody: every piece and the whole must fit the sealed list. */
export class FltFetch {
  private have = new Map<number, Uint8Array>(); refused = 0;
  constructor(public pack: FltPack, old?: Uint8Array) { if (old) { const by = new Map<string, Uint8Array>(); for (let i = 0; i < old.length; i += FLT.pieces.bytes) { const s = old.slice(i, i + FLT.pieces.bytes); by.set(shaHex(sha256(s)), s); } pack.pieces.forEach((h, i) => { const s = by.get(h); if (s) this.have.set(i, s); }); } }
  missing(): number[] { return this.pack.pieces.map((_, i) => i).filter((i) => !this.have.has(i)); }
  /** A piece from anywhere: LynkOmni, or a device in the same shop. */
  take(i: number, data: Uint8Array): boolean { if (this.pack.pieces[i] !== shaHex(sha256(data))) { this.refused++; return false; } this.have.set(i, data); return true; }
  whole(): Uint8Array | null { if (this.missing().length) return null; const out = new Uint8Array(this.pack.bytes); let at = 0; for (let i = 0; i < this.pack.pieces.length; i++) { const s = this.have.get(i)!; if (at + s.length > out.length) return null; out.set(s, at); at += s.length; } return at === this.pack.bytes && shaHex(sha256(out)) === this.pack.whole ? out : null; }
}
