/** LynkFlow's builder (enterprise step 7, Johnny's FLW-01, requirement AUT-002; rules in catalog/flows.v1.json, read through
 *  ts/src/flows.generated.ts, on the rights of catalog/enterprise.v1.json). A business builds its own automations and journeys from
 *  a trigger and steps; each version is a draft, simulated on past events (nothing written), approved by someone other than its
 *  builder (money steps also by an accountant or the owner who is a different person again), published and then never changed:
 *  an edit makes a new draft version. Runs act as the person they run for, once per event and version; every step once per key,
 *  so retries never do anything twice; chains stop at the depth limit or when they come back to themselves; a step over many
 *  records waits for a person; passing failures are retried on fixed waits, then go to dead letters. The records a step touches
 *  belong to their own services and are reached only through doors handed in (fwMemoryDoor, fwCrmDoor, fwBooksDoor). */
import { FLOW_BUILDER } from "./flows.generated.js";
import { ENTERPRISE } from "./enterprise.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { LiveCRM, ContactField } from "./crmlive.js";
import type { LiveBooks } from "./acclive.js";

const FW = FLOW_BUILDER;
export type FwRole = (typeof FW.roles)[number];
export type FwState = (typeof FW.states)[number];
export type FwTrigger = keyof typeof FW.triggers;
export type FwStepKind = keyof typeof FW.steps;
export type FwOp = (typeof FW.operators)[number];
export type FwOutcome = (typeof FW.outcomes)[number];
export interface FwStep {
  kind: FwStepKind; field?: string; op?: FwOp; value?: string | number | boolean; days?: number; query?: string;
  template?: string; title?: string; text?: string; lines?: [string, number, number][]; supplier?: string; account?: string; net?: number; emit?: string;
}
export interface FwRes { ok: boolean; why?: string; id?: string; value?: number }
export interface FwPerson { id: string; name: string; role: FwRole; business: string }
export interface FwVersion {
  n: number; trigger: FwTrigger; steps: readonly FwStep[]; state: FwState; by: string; at: number;
  simulated: string | null; approvals: { who: string; as: "approver" | "money" }[]; fp: string | null; why?: string;
}
export interface FwFlow { id: string; business: string; name: string; runAs: string; limit: number; versions: FwVersion[] }
export interface FwEvent { id: string; kind: FwTrigger; business: string; record: string; data?: Record<string, unknown>; depth?: number; chain?: string[] }
export interface FwStepLog { n: number; pc: number; step: FwStepKind; item: string; outcome: FwOutcome; why: string; key: string; at: number; attempts: number }
export interface FwRun {
  id: string; key: string; flow: string; version: number; business: string; event: FwEvent; state: "running" | "waiting" | "held" | "retrying" | "done" | "stopped" | "dead";
  pc: number; until: number; items: string[] | null; next: number; released: boolean; retry: { pc: number; item: number; attempt: number; at: number } | null; why: string; log: FwStepLog[];
}
export interface FwDead { id: string; run: string; pc: number; item: string; key: string; why: string; at: number; state: "open" | "retried" | "discarded"; reason: string }
export interface FwLog { at: number; who: string; what: (typeof FW.audit)[number]; flow: string; version: number; detail: string }
export interface FwSimReport {
  events: number; runs: number; skipped: number; actions: Record<string, number>; refused: Record<string, number>; held: number; loops: number; waits: number; records: number;
}
/** A service door: lists records for a for-each, reads a record's fields and carries out an action as the person, once per key. */
export interface FwDoor {
  business: string;
  list(query: string, record: string): string[];
  read(record: string): Record<string, unknown> | null;
  act(kind: FwStepKind, args: Record<string, unknown>, key: string, as: string): { ok: boolean; why?: string; transient?: boolean };
}

/** Rights of a base role in an area (catalog/enterprise.v1.json roles.base). */
export function fwRight(role: string, area: string, right: string): boolean {
  const base = ENTERPRISE.roles.base as unknown as Record<string, Record<string, readonly string[]>>;
  return (base[role]?.[area] ?? []).includes(right);
}
/** The fingerprint of a version as published: its trigger and steps. */
export function fwPrint(trigger: string, steps: readonly FwStep[]): string { return shaHex(sha256(shaUtf8(JSON.stringify({ trigger, steps })))); }
const fwDeep = <T>(x: T): T => { if (x && typeof x === "object") { Object.freeze(x); for (const v of Object.values(x as object)) fwDeep(v); } return x; };
const fwCmp = (a: unknown, op: FwOp, b: unknown): boolean => {
  if (op === "eq") return a === b; if (op === "ne") return a !== b;
  if (typeof a !== "number" || typeof b !== "number") return false;
  return op === "gt" ? a > b : op === "gte" ? a >= b : op === "lt" ? a < b : a <= b;
};
/** A journal's lines in whole minor units balance and carry no negative amounts. */
export function fwBalanced(lines: readonly [string, number, number][]): boolean {
  if (!lines.length) return false;
  let d = 0, c = 0;
  for (const [, dr, cr] of lines) { if (!Number.isInteger(dr) || !Number.isInteger(cr) || dr < 0 || cr < 0) return false; d += dr; c += cr; }
  return d === c && d > 0;
}

export class LiveFlow {
  people: FwPerson[] = [];
  flows: FwFlow[] = [];
  runs: FwRun[] = [];
  dead: FwDead[] = [];
  log: FwLog[] = [];
  doors: FwDoor[] = [];
  /** Keys of steps already carried out: a retry or a repeated event never does a step twice. */
  doneKeys = new Set<string>();
  now: () => number = () => 0;
  private n = 0;
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  person(id: string): FwPerson | undefined { return this.people.find((p) => p.id === id); }
  flow(id: string): FwFlow | undefined { return this.flows.find((f) => f.id === id); }
  run(id: string): FwRun | undefined { return this.runs.find((r) => r.id === id); }
  addPerson(p: FwPerson): void { this.people.push(p); }
  addDoor(d: FwDoor): void { this.doors.push(d); }
  private door(b: string): FwDoor | undefined { return this.doors.find((d) => d.business === b); }
  private note(who: string, what: FwLog["what"], flow: string, version: number, detail = ""): void { this.log.push({ at: this.now(), who, what, flow, version, detail }); }
  latest(f: FwFlow): FwVersion { return f.versions[f.versions.length - 1]!; }
  live(f: FwFlow): FwVersion | undefined { return f.versions.find((v) => v.state === "published"); }
  private may(from: FwState, to: FwState): boolean { return ((FW.moves as Record<string, readonly string[]>)[from] ?? []).includes(to); }
  private role(who: string, list: readonly string[], business: string): boolean { const p = this.person(who); return !!p && p.business === business && list.includes(p.role); }
  hasMoney = (steps: readonly FwStep[]): boolean => steps.some((s) => FW.steps[s.kind]?.money);

  // ---- building ------------------------------------------------------------------------------------------------------------------
  /** Checks a version's steps before it is saved: known kinds, complete conditions, waits within the limit, balanced journals. */
  stepsProblem(trigger: string, steps: readonly FwStep[]): string | null {
    if (!(trigger in FW.triggers)) return "trigger";
    if (!steps.length || steps.length > FW.limits.max_steps) return "steps";
    let each = 0;
    for (const s of steps) {
      if (!(s.kind in FW.steps)) return "step";
      if (s.kind === "condition" && (!s.field || !s.op || !(FW.operators as readonly string[]).includes(s.op) || s.value === undefined)) return "condition";
      if (s.kind === "wait" && (!Number.isInteger(s.days) || s.days! < 1 || s.days! > FW.limits.max_wait_days)) return "wait";
      if (s.kind === "for_each" && (!s.query || ++each > 1)) return "for_each";
      if (s.kind === "draft_journal" && !fwBalanced(s.lines ?? [])) return "accounting";
      if (s.kind === "draft_bill" && (!s.supplier || !s.account || !Number.isInteger(s.net) || s.net! <= 0)) return "accounting";
      if (s.kind === "send_message" && !s.template) return "template";
      if (s.kind === "update_field" && (!s.field || s.value === undefined)) return "field";
      if (s.kind === "emit_event" && !s.emit) return "emit";
    }
    return null;
  }
  /** An owner or manager builds a flow; it runs as its builder unless the owner names another person of the business. */
  create(by: string, o: { name: string; trigger: FwTrigger; steps: FwStep[]; runAs?: string; limit?: number }): FwRes {
    const p = this.person(by);
    if (!p || !(FW.builders as readonly string[]).includes(p.role)) return { ok: false, why: "role" };
    if (!o.name.trim()) return { ok: false, why: "name" };
    const runAs = o.runAs ?? by, ra = this.person(runAs);
    if (!ra || ra.business !== p.business) return { ok: false, why: "person" };
    if (runAs !== by && p.role !== "owner") return { ok: false, why: "role" };
    const bad = this.stepsProblem(o.trigger, o.steps); if (bad) return { ok: false, why: bad };
    const id = this.id("flow");
    this.flows.push({ id, business: p.business, name: o.name.trim(), runAs, limit: Math.min(o.limit ?? FW.limits.max_runs_per_day, FW.limits.max_runs_per_day),
      versions: [{ n: 1, trigger: o.trigger, steps: o.steps.map((s) => ({ ...s })), state: "draft", by, at: this.now(), simulated: null, approvals: [], fp: null }] });
    this.note(by, "created", id, 1);
    return { ok: true, id };
  }
  /** Only a draft changes; a published version never does. */
  edit(by: string, flowId: string, steps: FwStep[]): FwRes {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    if (!this.role(by, FW.builders, f.business)) return { ok: false, why: "role" };
    const v = this.latest(f);
    if (v.state !== "draft") return { ok: false, why: "published" };
    const bad = this.stepsProblem(v.trigger, steps); if (bad) return { ok: false, why: bad };
    v.steps = steps.map((s) => ({ ...s })); v.simulated = null; v.approvals = []; v.by = by;
    this.note(by, "edited", f.id, v.n);
    return { ok: true };
  }
  /** A new draft version from the latest one; the published version keeps running until the new one is published. */
  newVersion(by: string, flowId: string): FwRes {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    if (!this.role(by, FW.builders, f.business)) return { ok: false, why: "role" };
    const last = this.latest(f);
    if (["draft", "in_review", "approved"].includes(last.state)) return { ok: false, why: "draft_open" };
    if (last.state === "retired" && !f.versions.some((v) => v.state !== "retired")) return { ok: false, why: "retired" };
    const n = last.n + 1;
    f.versions.push({ n, trigger: last.trigger, steps: last.steps.map((s) => ({ ...s, ...(s.lines ? { lines: s.lines.map((l) => [...l] as [string, number, number]) } : {}) })), state: "draft", by, at: this.now(), simulated: null, approvals: [], fp: null });
    this.note(by, "edited", f.id, n, "new version");
    return { ok: true, value: n };
  }

  // ---- simulation (nothing written) ------------------------------------------------------------------------------------------
  /** Runs the latest version on past events with the same checks, writing and sending nothing. */
  simulate(by: string, flowId: string, events: readonly FwEvent[]): FwRes & { report?: FwSimReport } {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    if (!this.role(by, [...FW.builders, "accountant", "auditor"], f.business)) return { ok: false, why: "role" };
    const v = this.latest(f), door = this.door(f.business), as = this.person(f.runAs)!;
    const r: FwSimReport = { events: 0, runs: 0, skipped: 0, actions: {}, refused: {}, held: 0, loops: 0, waits: 0, records: 0 };
    const touched = new Set<string>();
    for (const e of events) {
      if (e.business !== f.business || e.kind !== v.trigger) continue;
      r.events += 1; r.runs += 1;
      let items: string[] | null = null;
      for (const s of v.steps) {
        const meta = FW.steps[s.kind];
        if (s.kind === "condition") {
          const rec = { ...(door?.read(e.record) ?? {}), ...(e.data ?? {}) };
          if (!fwCmp(rec[s.field!], s.op!, s.value)) { r.skipped += 1; break; }
          continue;
        }
        if (s.kind === "wait") { r.waits += 1; continue; }
        if (s.kind === "for_each") { items = door?.list(s.query!, e.record) ?? []; if (items.length > FW.limits.fan_out_max) { r.held += 1; break; } continue; }
        for (const t of items ?? [e.record]) {
          const why = this.actionProblem(s, as, t, door);
          if (why) { r.refused[why] = (r.refused[why] ?? 0) + 1; continue; }
          if (s.kind === "emit_event" && this.wouldLoop(f, s.emit!)) { r.loops += 1; continue; }
          r.actions[s.kind] = (r.actions[s.kind] ?? 0) + 1; if (meta.kind === "action") touched.add(t);
        }
      }
    }
    r.records = touched.size;
    v.simulated = fwPrint(v.trigger, v.steps);
    this.note(by, "simulated", f.id, v.n, `${r.runs} runs`);
    return { ok: true, report: r };
  }
  /** Whether an emitted event would come back to this flow, directly or through other published flows, within the depth limit. */
  private wouldLoop(f: FwFlow, kind: string): boolean {
    const accepts = (v: FwVersion | undefined, k: string): boolean => !!v && v.trigger === "flow_event"
      && v.steps.filter((s) => s.kind === "condition" && s.field === "kind").every((s) => fwCmp(k, s.op!, s.value));
    let kinds = new Set([kind]);
    const seen = new Set<string>();
    for (let d = 0; d <= FW.limits.max_depth && kinds.size; d++) {
      const next = new Set<string>();
      for (const k of kinds) {
        if (accepts(this.latest(f), k)) return true;
        for (const y of this.flows) {
          const vy = this.live(y);
          if (y === f || y.business !== f.business || seen.has(y.id) || !accepts(vy, k)) continue;
          seen.add(y.id);
          for (const s of vy!.steps) if (s.kind === "emit_event") next.add(s.emit!);
        }
      }
      kinds = next;
    }
    return false;
  }
  /** The checks an action passes, the same in simulation and in a run: rights, consent, accounting. */
  private actionProblem(s: FwStep, as: FwPerson, target: string, door: FwDoor | undefined): string | null {
    const meta = FW.steps[s.kind];
    if (meta.area && meta.right && !fwRight(as.role, meta.area, meta.right)) return "rights";
    if (s.kind === "send_message") { const rec = door?.read(target); if (!rec) return "missing"; if (rec["consent"] !== true) return "consent"; }
    if (s.kind === "update_field" && !door?.read(target)) return "missing";
    if (s.kind === "draft_journal" && !fwBalanced(s.lines ?? [])) return "accounting";
    return null;
  }

  // ---- approval and publishing -------------------------------------------------------------------------------------------------
  submit(by: string, flowId: string): FwRes {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    if (!this.role(by, FW.builders, f.business)) return { ok: false, why: "role" };
    const v = this.latest(f);
    if (!this.may(v.state, "in_review")) return { ok: false, why: "state" };
    if (v.simulated !== fwPrint(v.trigger, v.steps)) return { ok: false, why: "simulate" };
    v.state = "in_review"; v.approvals = [];
    this.note(by, "submitted", f.id, v.n);
    return { ok: true };
  }
  /** Approval by someone other than the builder; a version with money steps also needs an accountant or the owner, a third person. */
  approve(by: string, flowId: string): FwRes {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    const v = this.latest(f), p = this.person(by);
    if (v.state !== "in_review") return { ok: false, why: "state" };
    if (!p || p.business !== f.business) return { ok: false, why: "role" };
    if (by === v.by) return { ok: false, why: "own" };
    if (v.approvals.some((a) => a.who === by)) return { ok: false, why: "twice" };
    const money = this.hasMoney(v.steps), haveA = v.approvals.some((a) => a.as === "approver"), haveM = v.approvals.some((a) => a.as === "money");
    const canA = (FW.approvers as readonly string[]).includes(p.role), canM = (FW.money_approvers as readonly string[]).includes(p.role);
    const as: "approver" | "money" | null = !haveA && canA ? "approver" : money && !haveM && canM ? "money" : null;
    if (!as) return { ok: false, why: "role" };
    v.approvals.push({ who: by, as });
    if (v.approvals.some((a) => a.as === "approver") && (!money || v.approvals.some((a) => a.as === "money"))) v.state = "approved";
    this.note(by, "approved", f.id, v.n, as);
    return { ok: true };
  }
  sendBack(by: string, flowId: string, reason: string): FwRes {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    const v = this.latest(f);
    if (!["in_review", "approved"].includes(v.state)) return { ok: false, why: "state" };
    if (!this.role(by, [...FW.approvers, ...FW.money_approvers], f.business) || by === v.by) return { ok: false, why: "role" };
    if (!reason.trim()) return { ok: false, why: "reason" };
    v.state = "draft"; v.approvals = []; v.simulated = null;
    this.note(by, "sent_back", f.id, v.n, reason.trim());
    return { ok: true };
  }
  /** Publishing freezes the version and keeps its fingerprint; the version it replaces is superseded (its waiting runs finish on it). */
  publish(by: string, flowId: string): FwRes {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    if (!this.role(by, FW.builders, f.business)) return { ok: false, why: "role" };
    const v = this.latest(f);
    if (v.state !== "approved") return { ok: false, why: "state" };
    for (const o of f.versions) if (o !== v && (o.state === "published" || o.state === "paused")) { o.state = "superseded"; this.note(by, "superseded", f.id, o.n); }
    v.fp = fwPrint(v.trigger, v.steps); fwDeep(v.steps); v.state = "published"; v.at = this.now();
    this.note(by, "published", f.id, v.n);
    return { ok: true };
  }
  /** Every published, paused or superseded version still matches the fingerprint it was published with. */
  verify(flowId: string): boolean {
    const f = this.flow(flowId); if (!f) return false;
    return f.versions.every((v) => !v.fp || v.fp === fwPrint(v.trigger, v.steps));
  }
  pause(by: string, flowId: string): FwRes {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    if (!this.role(by, FW.builders, f.business)) return { ok: false, why: "role" };
    const v = this.live(f); if (!v) return { ok: false, why: "state" };
    v.state = "paused"; this.note(by, "paused", f.id, v.n); return { ok: true };
  }
  resume(by: string, flowId: string): FwRes {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    if (!this.role(by, FW.builders, f.business)) return { ok: false, why: "role" };
    const v = f.versions.find((x) => x.state === "paused"); if (!v) return { ok: false, why: "state" };
    v.state = "published"; this.note(by, "resumed", f.id, v.n);
    for (const r of this.runs) if (r.flow === f.id && r.version === v.n && r.state === "waiting" && r.until <= this.now()) this.advance(r);
    return { ok: true };
  }
  /** Retiring needs a reason; runs still waiting stop; nothing in the history is deleted. */
  retire(by: string, flowId: string, reason: string): FwRes {
    const f = this.flow(flowId); if (!f) return { ok: false, why: "flow" };
    if (!this.role(by, FW.builders, f.business)) return { ok: false, why: "role" };
    if (!reason.trim()) return { ok: false, why: "reason" };
    let n = 0;
    for (const v of f.versions) if (v.state !== "retired" && this.may(v.state, "retired")) { v.state = "retired"; v.why = reason.trim(); n += 1; }
    if (!n) return { ok: false, why: "state" };
    for (const r of this.runs) if (r.flow === f.id && ["waiting", "held", "retrying", "running"].includes(r.state)) { r.state = "stopped"; r.why = "retired"; }
    this.note(by, "retired", f.id, this.latest(f).n, reason.trim());
    return { ok: true, value: n };
  }

  // ---- running -------------------------------------------------------------------------------------------------------------------
  /** An event from a service: every published flow of the business on that trigger runs once per event and version. */
  emit(e: FwEvent): FwRes & { runs?: string[] } {
    const out: string[] = [], depth = e.depth ?? 0, chain = e.chain ?? [];
    for (const f of this.flows) {
      if (f.business !== e.business) continue;
      const v = f.versions.find((x) => x.state === "published" && x.trigger === e.kind);
      if (!v) continue;
      const key = `${f.id}@${v.n}:${e.id}`;
      if (this.runs.some((r) => r.key === key)) continue;
      const r: FwRun = { id: this.id("run"), key, flow: f.id, version: v.n, business: f.business, event: { ...e, depth, chain }, state: "running", pc: 0, until: 0, items: null, next: 0, released: false, retry: null, why: "", log: [] };
      this.runs.push(r); out.push(r.id);
      const day = Math.floor(this.now() / 1440);
      if (this.runs.filter((x) => x.flow === f.id && x.state !== "stopped" && Math.floor(this.at(x) / 1440) === day).length > f.limit) { this.stop(r, "limit"); continue; }
      this.note(f.runAs, "run", f.id, v.n, e.kind);
      this.advance(r);
    }
    return { ok: true, runs: out };
  }
  private at(r: FwRun): number { return r.log[0]?.at ?? this.now(); }
  private stop(r: FwRun, why: string): void { r.state = "stopped"; r.why = why; this.note("", "stopped", r.flow, r.version, why); }
  private version(r: FwRun): FwVersion { return this.flow(r.flow)!.versions.find((v) => v.n === r.version)!; }
  private push(r: FwRun, s: FwStep, item: string, outcome: FwOutcome, why = "", key = "", attempts = 0): void {
    r.log.push({ n: r.log.length + 1, pc: r.pc, step: s.kind, item, outcome, why, key, at: this.now(), attempts });
  }
  /** Moves a run on until it waits, is held, retries, ends or stops. */
  private advance(r: FwRun): void {
    const f = this.flow(r.flow)!, v = this.version(r), door = this.door(f.business), as = this.person(f.runAs)!;
    r.state = "running";
    while (r.pc < v.steps.length) {
      if (v.state === "paused") { r.state = "waiting"; return; }
      if (v.state === "retired") { this.stop(r, "retired"); return; }
      const s = v.steps[r.pc]!;
      if (s.kind === "condition") {
        const rec = { ...(door?.read(r.event.record) ?? {}), ...(r.event.data ?? {}) };
        if (!fwCmp(rec[s.field!], s.op!, s.value)) { this.push(r, s, "", "skipped", "condition"); r.state = "done"; return; }
        this.push(r, s, "", "done"); r.pc += 1; continue;
      }
      if (s.kind === "wait") {
        if (r.until === 0) { r.until = this.now() + s.days! * 1440; r.state = "waiting"; this.push(r, s, "", "waiting"); return; }
        if (this.now() < r.until) { r.state = "waiting"; return; }
        r.until = 0; r.pc += 1; continue;
      }
      if (s.kind === "for_each") {
        const items = door?.list(s.query!, r.event.record) ?? [];
        if (items.length > FW.limits.fan_out_max && !r.released) { r.state = "held"; r.why = "fan_out"; this.push(r, s, String(items.length), "held", "fan_out"); this.note("", "held", f.id, v.n, String(items.length)); return; }
        r.items = items; r.next = 0; this.push(r, s, String(items.length), "done"); r.pc += 1; continue;
      }
      // a chain that came back to this flow, or went past the depth limit, stops before it acts
      if ((r.event.chain ?? []).includes(r.flow)) { this.stop(r, "loop"); return; }
      if ((r.event.depth ?? 0) > FW.limits.max_depth) { this.stop(r, "depth"); return; }
      const targets = r.items ?? [r.event.record];
      while (r.next < targets.length) {
        const t = targets[r.next]!, key = `${r.key}#${r.pc}#${t}`;
        if (this.doneKeys.has(key)) { r.next += 1; continue; }
        const res = this.attempt(r, s, t, key, as, door, 0);
        if (res === "retrying") return;
        r.next += 1;
        if (res === "dead" && !r.items) { r.state = "dead"; return; }
      }
      r.next = 0; r.pc += 1;
    }
    r.state = "done";
  }
  /** Carries out one action for one record (checks first); nothing is written here when it fails. */
  private execOnce(r: FwRun, s: FwStep, t: string, key: string, as: FwPerson, door: FwDoor | undefined): { ok: boolean; why?: string; transient?: boolean } {
    const why = this.actionProblem(s, as, t, door);
    if (why) return { ok: false, why };
    if (s.kind === "emit_event") {
      this.doneKeys.add(key);
      this.emit({ id: key, kind: "flow_event", business: r.business, record: t, data: { kind: s.emit }, depth: (r.event.depth ?? 0) + 1, chain: [...(r.event.chain ?? []), r.flow] });
      return { ok: true };
    }
    if (s.kind === "notify_owner") return { ok: true };
    if (!door) return { ok: false, why: "missing" };
    const got = door.act(s.kind, { ...s, record: t, event: r.event.id }, key, as.id);
    return got.ok ? { ok: true } : { ok: false, why: got.transient ? got.why ?? "passing" : (FW.lasting as readonly string[]).includes(got.why ?? "") ? got.why! : "accounting", ...(got.transient ? { transient: true } : {}) };
  }
  /** One try of an action for one record; done, retrying (a passing failure) or dead (lasting, or retries used up). */
  private attempt(r: FwRun, s: FwStep, t: string, key: string, as: FwPerson, door: FwDoor | undefined, tries: number): "done" | "retrying" | "dead" {
    const got = this.execOnce(r, s, t, key, as, door);
    if (got.ok) { this.doneKeys.add(key); this.push(r, s, t, "done", "", key, tries + 1); return "done"; }
    if (got.transient && tries < FW.retry.waits_minutes.length) {
      r.state = "retrying"; r.retry = { pc: r.pc, item: r.next, attempt: tries + 1, at: this.now() + FW.retry.waits_minutes[tries]! };
      this.push(r, s, t, "retrying", "passing", key, tries + 1); this.note("", "retry", r.flow, r.version, String(tries + 1));
      return "retrying";
    }
    this.toDead(r, s, t, key, got.transient ? "retries" : got.why!, tries + 1);
    return "dead";
  }
  private toDead(r: FwRun, s: FwStep, t: string, key: string, why: string, tries: number): void {
    this.dead.push({ id: this.id("dead"), run: r.id, pc: r.pc, item: t, key, why, at: this.now(), state: "open", reason: "" });
    this.push(r, s, t, "dead", why, key, tries);
    this.note("", "dead", r.flow, r.version, why);
  }
  /** The clock moves on: waits that are due go on, retries that are due are tried again with the same key. */
  tick(): number {
    let moved = 0;
    for (const r of [...this.runs]) {
      if (r.state === "waiting" && r.until <= this.now() && this.version(r).state !== "paused") { moved += 1; this.advance(r); }
      else if (r.state === "retrying" && r.retry && r.retry.at <= this.now()) {
        moved += 1;
        const f = this.flow(r.flow)!, v = this.version(r), s = v.steps[r.retry.pc]!, targets = r.items ?? [r.event.record], t = targets[r.retry.item]!, key = `${r.key}#${r.retry.pc}#${t}`;
        if (v.state === "retired") { this.stop(r, "retired"); continue; }
        const tries = r.retry.attempt; r.retry = null; r.state = "running";
        const res = this.attempt(r, s, t, key, this.person(f.runAs)!, this.door(f.business), tries);
        if (res === "retrying") continue;
        if (res === "dead" && !r.items) { r.state = "dead"; continue; }
        r.next += 1; this.advance(r);
      }
    }
    return moved;
  }
  /** A person lets a run over many records go on. */
  release(by: string, runId: string): FwRes {
    const r = this.run(runId); if (!r || r.state !== "held") return { ok: false, why: "state" };
    if (!this.role(by, FW.approvers, r.business)) return { ok: false, why: "role" };
    r.released = true; this.note(by, "released", r.flow, r.version); this.advance(r);
    return { ok: true };
  }
  /** A person tries a dead step again with its own key (never done twice), or discards it with a reason. */
  retryDead(by: string, deadId: string): FwRes {
    const d = this.dead.find((x) => x.id === deadId); if (!d || d.state !== "open") return { ok: false, why: "state" };
    const r = this.run(d.run)!, f = this.flow(r.flow)!, v = this.version(r);
    if (!this.role(by, FW.builders, f.business)) return { ok: false, why: "role" };
    if (v.state === "retired") return { ok: false, why: "retired" };
    const s = v.steps[d.pc]!;
    if (!this.doneKeys.has(d.key)) {
      const got = this.execOnce(r, s, d.item, d.key, this.person(f.runAs)!, this.door(f.business));
      if (!got.ok) { d.why = got.transient ? "retries" : got.why!; return { ok: false, why: d.why }; }
      this.doneKeys.add(d.key);
    }
    r.log.push({ n: r.log.length + 1, pc: d.pc, step: s.kind, item: d.item, outcome: "done", why: "", key: d.key, at: this.now(), attempts: 1 });
    d.state = "retried"; this.note(by, "dead_retried", f.id, r.version);
    if (r.state === "dead") { r.pc = d.pc + 1; r.next = 0; this.advance(r); }
    return { ok: true };
  }
  discardDead(by: string, deadId: string, reason: string): FwRes {
    const d = this.dead.find((x) => x.id === deadId); if (!d || d.state !== "open") return { ok: false, why: "state" };
    const r = this.run(d.run)!, f = this.flow(r.flow)!;
    if (!this.role(by, FW.builders, f.business)) return { ok: false, why: "role" };
    if (!reason.trim()) return { ok: false, why: "reason" };
    d.state = "discarded"; d.reason = reason.trim(); this.note(by, "dead_discarded", f.id, r.version, reason.trim());
    return { ok: true };
  }
}

// ---- doors -----------------------------------------------------------------------------------------------------------------------
/** A door on records kept in memory: lists, fields, and actions carried out once per key; failures can be scripted for tests. */
export function fwMemoryDoor(business: string, records: Record<string, Record<string, unknown>>, lists: Record<string, string[]> = {}): FwDoor & { done: { kind: string; key: string; as: string; record: string }[]; calls: number; fail: Record<string, number>; refuse: Record<string, string> } {
  const done: { kind: string; key: string; as: string; record: string }[] = [];
  const door = {
    business, done, calls: 0, fail: {} as Record<string, number>, refuse: {} as Record<string, string>,
    list: (q: string) => lists[q] ?? [],
    read: (id: string) => records[id] ?? null,
    act: (kind: FwStepKind, args: Record<string, unknown>, key: string, as: string) => {
      door.calls += 1;
      if (door.refuse[kind]) return { ok: false, why: door.refuse[kind] };
      if ((door.fail[kind] ?? 0) > 0) { door.fail[kind]! -= 1; return { ok: false, why: "busy", transient: true }; }
      if (!done.some((d) => d.key === key)) {
        done.push({ kind, key, as, record: String(args["record"]) });
        if (kind === "update_field" && records[String(args["record"])]) records[String(args["record"])]![String(args["field"])] = args["value"];
      }
      return { ok: true };
    },
  };
  return door;
}
/** LynkCRM as a door: contact fields change through LiveCRM as the person; messages are only queued here, never sent. */
export function fwCrmDoor(business: string, crm: LiveCRM, extra: Record<string, Record<string, unknown>> = {}): FwDoor & { queued: { template: string; to: string; key: string }[] } {
  const queued: { template: string; to: string; key: string }[] = [];
  return {
    business, queued,
    list: () => crm.contacts.filter((c) => !c.gone).map((c) => c.id),
    read: (id) => { const c = crm.contacts.find((x) => x.id === id && !x.gone); return c ? { title: c.title, consent: c.consents.some((k) => !k.withdrawn), ...(extra[id] ?? {}) } : extra[id] ?? null; },
    act: (kind, args, key, as) => {
      if (kind === "update_field") { const r = crm.editContact(String(args["record"]), args["field"] as ContactField, String(args["value"] ?? ""), as); return r.ok ? { ok: true } : { ok: false, why: "missing" }; }
      if (kind === "send_message") { if (!queued.some((q) => q.key === key)) queued.push({ template: String(args["template"]), to: String(args["record"]), key }); return { ok: true }; }
      if (kind === "create_task") return { ok: true };
      return { ok: false, why: "missing" };
    },
  };
}
/** LynkAcc as a door: a money step only writes a draft journal through LiveBooks, keyed once; a person approves it there. */
export function fwBooksDoor(business: string, books: LiveBooks, date: () => string): FwDoor & { drafts: Map<string, string> } {
  const drafts = new Map<string, string>();
  return {
    business, drafts,
    list: () => [], read: () => ({}),
    act: (kind, args, key, as) => {
      if (kind !== "draft_journal") return { ok: false, why: "missing" };
      if (drafts.has(key)) return { ok: true };
      const r = books.draftJournal({ date: date(), lines: args["lines"] as [string, number, number][], ref: String(args["event"]), by: as, key, src: "flow" });
      if (!r.ok) return { ok: false, why: "accounting" };
      drafts.set(key, r.id!); return { ok: true };
    },
  };
}
