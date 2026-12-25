/** Own apps on a person's own device, with or without a connection (build section 11; the cloud's side is services/studio.py exchange and core/studio.py
 *  feed). The device holds only what its person may see. Work done offline shows at once, waits with its own key, and goes in once and in its order;
 *  only the cloud says it is accepted or not. A record made offline is named by its key until the cloud gives it its own id. */
import { STUDIO } from "./studio.generated.js";
import { LiveStudio, type StApp, type StClash, type StDef, type StDone, type StDoor, type StField, type StNote, type StPerson, type StRow, type StSpace, type StTable, type StVal } from "./studiolive.js";

export interface SyFeed { mark: string; full: boolean; apps: StApp[]; rows: StRow[]; gone: string[]; notes: StNote[]; clashes: StClash[]; spaces: StSpace[]; people: StPerson[]; digits: number }
export type SyArgs = Record<string, unknown>;
export interface SyItem { key: string; do: string; args: SyArgs }
export interface SyDone { key: string; again: boolean; answer: StDone & Record<string, unknown> }
export interface SyAnswer extends SyFeed { done: SyDone[] }
export type SyState = "queued" | "sent" | "failed";
/** What may be done without a connection. Building an app, choosing between two changes and spaces need everybody's records, so they need the cloud. */
export const SY_OFFLINE = ["add", "change", "move", "remove", "restore"] as const; const SY_MOST = 200;
const syCopy = <T>(x: T): T => structuredClone(x), syCalc = (f: StField): boolean => f.kind === "formula" || f.kind === "rollup";

/** Runs one named step on an engine, the way services/studio.py do() does. */
export function syRun(x: LiveStudio, who: string, name: string, a: SyArgs): StDone & Record<string, unknown> {
  const s = (k: string): string => String(a[k] ?? ""), v = a["values"] as Record<string, StVal>;
  switch (name) {
    case "make": return x.make(who, s("name"), s("icon"), (a["plan"] as StDef | undefined) ?? { tables: [] }); case "edit": return x.edit(s("app"), who, a["plan"] as StDef); case "try_out": return x.tryOut(s("app"), who); case "send": return x.send(s("app"), who); case "back": return x.back(s("app"), who); case "approve": return x.approve(s("app"), who);
    case "add": return x.add(s("app"), s("table"), who, v); case "change": return x.change(s("record"), who, v, a["version"] as number); case "move": return x.move(s("record"), who, s("to")); case "remove": return x.remove(s("record"), who); case "restore": return x.restore(s("record"), who);
    case "settle": return x.settle(a["clash"] as number, who, a["take"] as "mine" | "theirs"); case "save_space": return x.saveSpace(who, a["space"] as StSpace); case "drop_space": return x.dropSpace(who, s("space_id")); default: return { ok: false, why: "unknown" };
  }
}
const syHeld = (x: LiveStudio, p: StPerson): string => JSON.stringify([p.role, p.teams, x.apps.flatMap((a) => { const v = x.live(a); return v ? [[a.id, v.n]] : []; })]);
/** What changed for one person since a mark: the twin of core/studio.py feed(). */
export function syFeed(x: LiveStudio, who: string, mark = ""): SyFeed {
  const p = x.person(who)!, builds = (STUDIO.builders as readonly string[]).includes(p.role), fp = syHeld(x, p), cut = mark.lastIndexOf("~"), n = mark.slice(cut + 1), full = cut < 0 || mark.slice(0, cut) !== fp || !/^\d+$/.test(n) || Number(n) > x.notes.length, start = full ? 0 : Number(n);
  const apps = x.apps.filter((a) => builds || x.opens(a, who)).map((a) => ({ ...a, versions: a.versions.filter((v) => builds || v.state === "live").map((v) => ({ ...v, tried: (v.tried ? "yes" : "") as string, def: builds ? v.def : { tables: v.def.tables.filter((t) => t.see[p.role] !== "none").map((t): StTable => ({ ...t, fields: x.shownFields(t, who) })) } })) }));
  const ids = new Map(x.rows.map((r) => [r.id, r])), since = x.notes.slice(start), todo = full ? [...ids.keys()] : since.map((y) => y.row), hit = new Set<string>(), old = new Map<string, string[]>(); for (const y of since) if (y.field && typeof y.from === "string") old.set(y.row, [...(old.get(y.row) ?? []), y.from]);
  while (todo.length) { const i = todo.pop()!, r = ids.get(i); if (!r || hit.has(i)) continue; hit.add(i); for (const f of x.tableOf(r)?.fields ?? []) { const v = r.v[f.id]; if (f.kind === "link" && typeof v === "string" && v) todo.push(v); } todo.push(...(old.get(i) ?? [])); }
  const rows: StRow[] = [], gone: string[] = [], here = new Map<string, Set<string>>();
  for (const r of x.rows) { if (!hit.has(r.id)) continue; const t = x.tableOf(r); if (!t || !x.sees(t, r, who)) { gone.push(r.id); continue; } const F = x.shownFields(t, who), keep = new Set(F.filter((f) => !syCalc(f)).map((f) => f.id)), only = <V>(o: Record<string, V>): Record<string, V> => Object.fromEntries(Object.entries(o).filter(([k]) => keep.has(k)));
    here.set(r.id, new Set(F.map((f) => f.id))); rows.push({ ...r, v: only(r.v), revs: only(r.revs), given: Object.fromEntries(F.filter(syCalc).map((f) => [f.id, x.value(r, f)])) }); }
  return { mark: `${fp}~${x.notes.length}`, full, apps, rows, gone, notes: since.filter((y) => here.get(y.row) && (!y.field || here.get(y.row)!.has(y.field))), clashes: builds ? x.clashes.filter((c) => !c.settled) : [], spaces: builds ? x.spaces : x.mySpaces(who), people: x.people, digits: x.digits };
}
/** The cloud as the sandbox and the tests have it: the same steps as services/studio.py, on one engine. */
export class SyCloud {
  private sent = new Map<string, SyDone["answer"]>(); constructor(public X: LiveStudio) {}
  private named(who: string, v: unknown): unknown {
    if (Array.isArray(v)) return v.map((x) => this.named(who, x)); if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.named(who, x)])); if (typeof v !== "string" || !v.startsWith("$")) return v; const a = this.sent.get(`${who} ${v.slice(1)}`) as { row?: StRow } | undefined; return a?.row?.id ?? v;
  }
  exchange(who: string, items: readonly SyItem[], mark: string): SyAnswer {
    const done = items.map((i): SyDone => { const k = `${who} ${i.key}`, had = this.sent.get(k); if (had) return { key: i.key, again: true, answer: syCopy(had) }; const answer = syCopy(syRun(this.X, who, i.do, this.named(who, i.args) as SyArgs)); this.sent.set(k, answer); return { key: i.key, again: false, answer: syCopy(answer) }; }); return { done, ...syCopy(syFeed(this.X, who, mark)) };
  }
}

export class StDevice {
  X: LiveStudio; waiting: (SyItem & { state: "queued" | "sent"; at: number })[] = []; refused: { key: string; do: string; row: string; name: string; why: string; field: string }[] = [];
  private base = { apps: [] as StApp[], rows: new Map<string, StRow>(), notes: [] as StNote[], clashes: [] as StClash[], spaces: [] as StSpace[] }; private mark = ""; private ids = new Map<string, string>(); private n = 0;
  /** `key` gives a new key nobody else uses; the clock is the engine's. */
  constructor(public who: string, door: StDoor, private key: () => string) { this.X = new LiveStudio(door); }
  get known(): boolean { return this.mark !== ""; }
  idOf(id: string): string { return this.ids.get(id) ?? id; }
  /** What a person sees beside a record: waiting on the device, on its way, or nothing once the cloud has it. */
  stateOf(id: string): SyState | "" { const l = this.waiting.filter((w) => w.key === id || this.idOf(String(w.args["record"] ?? "")) === id); return l.some((w) => w.state === "queued") ? "queued" : l.length ? "sent" : ""; }
  private real(v: unknown): unknown { return Array.isArray(v) ? v.map((x) => this.real(x)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.real(x)])) : typeof v === "string" ? this.idOf(v) : v; }
  private apply(w: { key: string; do: string; args: SyArgs }): StDone & Record<string, unknown> { this.X.newId = () => w.key; const a = this.real(w.args) as SyArgs; return syRun(this.X, this.who, w.do, a); }
  /** One thing the person does without waiting for the cloud. Refused here for the same reasons as there, before anything waits. */
  do(name: (typeof SY_OFFLINE)[number], args: SyArgs): StDone & Record<string, unknown> {
    const key = this.key(), a = syCopy(args), id = String(a["record"] ?? ""); if (name === "change") { const b = this.base.rows.get(this.idOf(id)); a["version"] = Math.min(a["version"] as number, b?.rev ?? 1); }
    const r = this.apply({ key, do: name, args: name === "change" ? { ...a, version: args["version"] } : a }); if (r.ok) this.waiting.push({ key, do: name, args: a, state: "queued", at: ++this.n }); return r;
  }
  /** What goes to the cloud now: the waiting work in its order, a record made here named by its key. */
  out(): { items: SyItem[]; mark: string } {
    const mine = new Set(this.waiting.filter((w) => w.do === "add").map((w) => w.key)), say = (v: unknown): unknown => (Array.isArray(v) ? v.map(say) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, say(x)])) : typeof v === "string" ? (mine.has(v) ? `$${v}` : this.idOf(v)) : v);
    const l = this.waiting.slice(0, SY_MOST); for (const w of l) w.state = "sent"; return { items: l.map((w) => ({ key: w.key, do: w.do, args: say(w.args) as SyArgs })), mark: this.mark };
  }
  /** No answer came: everything waits again, and sending it once more does nothing twice. */
  lost(): void { for (const w of this.waiting) w.state = "queued"; }
  got(a: SyAnswer): void {
    for (const d of a.done) {
      const at = this.waiting.findIndex((w) => w.key === d.key); if (at < 0) continue; const w = this.waiting[at]!, r = d.answer as { ok: boolean; why?: string; row?: StRow; bad?: { field: string; why: string }[] }; if (r.ok && r.row) this.ids.set(w.key, r.row.id);
      if (!r.ok) { const row = this.X.rows.find((x) => x.id === (w.do === "add" ? w.key : this.idOf(String(w.args["record"])))); this.refused.push({ key: w.key, do: w.do, row: row && w.do !== "add" ? row.id : "", name: row ? this.X.nameOf(row, this.who) : "", why: r.bad?.[0]?.why ?? r.why ?? "unknown", field: r.bad?.[0]?.field ?? "" }); }
      this.waiting.splice(at, 1);
    }
    const b = this.base; if (a.full) { b.rows.clear(); b.notes = []; } for (const id of a.gone) b.rows.delete(id); for (const r of a.rows) b.rows.set(r.id, r); b.notes.push(...a.notes); b.apps = a.apps; b.clashes = a.clashes; b.spaces = a.spaces; this.mark = a.mark; this.X.people = syCopy(a.people); this.X.digits = a.digits; this.draw();
  }
  /** What the cloud has, with the waiting work on top. */
  private draw(): void { const X = this.X, b = this.base; X.apps = syCopy(b.apps); X.rows = [...b.rows.values()].map(syCopy); X.notes = b.notes.slice(); X.clashes = syCopy(b.clashes); X.spaces = syCopy(b.spaces); X.touch(); for (const w of this.waiting) this.apply(w); }
  forget(key: string): void { this.refused = this.refused.filter((r) => r.key !== key); }
  /** Everything the device holds, for its encrypted store, and back again after a restart. */
  save(): string { return JSON.stringify({ base: { ...this.base, rows: [...this.base.rows.values()] }, mark: this.mark, ids: [...this.ids], waiting: this.waiting, refused: this.refused, people: this.X.people, digits: this.X.digits }); }
  load(text: string): void { const x = JSON.parse(text) as { base: { apps: StApp[]; rows: StRow[]; notes: StNote[]; clashes: StClash[]; spaces: StSpace[] }; mark: string; ids: [string, string][]; waiting: StDevice["waiting"]; refused: StDevice["refused"]; people: StPerson[]; digits: number }; this.base = { ...x.base, rows: new Map(x.base.rows.map((r) => [r.id, r])) }; this.mark = x.mark; this.ids = new Map(x.ids); this.waiting = x.waiting; this.refused = x.refused; this.X.people = x.people; this.X.digits = x.digits; this.lost(); this.draw(); }
}
