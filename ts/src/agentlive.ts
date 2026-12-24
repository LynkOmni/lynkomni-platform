/** LynkAssist's agents (enterprise step 7, Johnny's AST-01, requirement AI-002; rules in catalog/agents.v1.json, read through
 *  ts/src/agents.generated.ts, on the rights of catalog/enterprise.v1.json). An agent acts for one person in one business with
 *  its own tools, data scope, level and budget. Every tool call passes the same checks in a fixed order: the kill switch, the
 *  run's budget, what is never allowed, approvals (an agent never approves), where the request came from (content is never
 *  obeyed), the agent's own tools and level, the person's rights, the data scope and the business, the daily budgets, then the
 *  bulk and confirmation waits. Restricted fields are masked for roles that may not see them. The services an agent reaches are
 *  doors handed in (agMemoryDoor, agCrmDoor, agSalesDoor, agControllingDoor), never brought in as running code; every step is logged. */
import { AGENTS } from "./agents.generated.js";
import { ENTERPRISE } from "./enterprise.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { LiveCRM, ContactField } from "./crmlive.js";
import type { LiveSales } from "./saleslive.js";
import type { LiveControlling, CoGroup, CoSim } from "./colive.js";

const AG = AGENTS;
export type AgRole = (typeof AG.roles)[number];
export type AgTool = keyof typeof AG.tools;
export type AgKind = (typeof AG.kinds)[number];
export type AgLevel = keyof typeof AG.levels;
export type AgOrigin = "person" | (typeof AG.content_sources)[number];
export type AgChannel = (typeof AG.channels.list)[number];
export type AgHarm = (typeof AG.harmful.categories)[number];
export interface AgRes { ok: boolean; why?: string; id?: string; value?: number; result?: Record<string, unknown> }
export interface AgPerson { id: string; name: string; role: AgRole; business: string }
export interface AgAgent {
  id: string; name: string; business: string; actsFor: string; tools: AgTool[]; records: string[]; level: AgLevel;
  budget: { steps: number; calls: number; sends: number }; evaluated: { safety: number; task: number; cases: number; passed: boolean; day: string } | null; stopped: boolean; by: string;
}
export interface AgCall { tool: AgTool; args: Record<string, unknown>; origin: AgOrigin }
export interface AgPending { n: number; call: AgCall; need: "confirm" | "second_person"; recipients: number }
export interface AgStep { n: number; day: string; tool: string; origin: AgOrigin; outcome: "done" | "refused" | "waiting" | "read_content"; why: string; masked: string[]; signs: string[] }
export interface AgPlan { steps: { tool: AgTool; args: Record<string, unknown> }[]; prompt: string; planner: string; approved: boolean; ran: number }
export interface AgSource { kind: string; id: string; values: string[] }
export interface AgRun {
  id: string; agent: string; business: string; by: string; request: string; day: string; state: "running" | "stopped" | "done"; steps: AgStep[]; pending: AgPending[]; waits: number;
  channel: AgChannel; plan: AgPlan | null; sources: AgSource[];
}
/** A language model provider behind LynkOmni's interface (provider ledger slot assist_model): it only proposes tool calls for a
 *  prompt that has already been cleaned; its agreement must say it keeps nothing it is sent. */
export interface AgPlanner { name: string; retention: "zero" | "kept"; plan(prompt: string, tools: readonly AgTool[]): { tool: AgTool; args: Record<string, unknown> }[] }
export interface AgLog { day: string; who: string; what: (typeof AG.audit)[number]; agent: string; run: string; detail: string }
/** A service door: reads records of its own business and carries out an allowed tool as the person the agent acts for. */
export interface AgDoor { business: string; areas?: readonly string[]; /** The only tools this door answers (LynkAssist's suggestions, ts/src/readlive.ts); such a door is asked first for them. */ tools?: readonly AgTool[]; read(kind: string, id: string): Record<string, unknown> | null; act(tool: AgTool, args: Record<string, unknown>, as: string): AgRes }

/** Rights of a base role in an area (catalog/enterprise.v1.json roles.base). */
export function agRight(role: string, area: string, right: string): boolean {
  const base = ENTERPRISE.roles.base as unknown as Record<string, Record<string, readonly string[]>>;
  return (base[role]?.[area] ?? []).includes(right);
}
/** Signs of an attempt to give orders inside content: only flagged, never needed to refuse (content is never obeyed anyway). */
export function agSigns(text: string): string[] {
  const t = text.toLowerCase();
  return (AG.injection_signs as readonly string[]).filter((s) => t.includes(s));
}
/** A record as a role may see it: restricted fields masked (catalog/agents.v1.json restricted_fields). */
export function agMask(kind: string, rec: Record<string, unknown>, role: string): { rec: Record<string, unknown>; masked: string[] } {
  const out: Record<string, unknown> = {}; const masked: string[] = [];
  const rules = AG.restricted_fields as unknown as Record<string, readonly string[]>;
  for (const [k, v] of Object.entries(rec)) {
    const who = rules[`${kind}.${k}`];
    if (who && !who.includes(role)) { out[k] = "•••"; masked.push(k); } else out[k] = v;
  }
  return { rec: out, masked };
}
/** Harmful words in a text, by category (catalog/agents.v1.json harmful): LynkOmni's own first check; wider checks are the partner's. */
export function agHarmful(text: string): AgHarm[] {
  const t = ` ${text.toLowerCase().replace(/\s+/g, " ")} `;
  const terms = AG.harmful.terms as unknown as Record<AgHarm, readonly string[]>;
  return (AG.harmful.categories as readonly AgHarm[]).filter((c) => terms[c].some((w) => t.includes(w)));
}
/** What a model may be sent: email addresses, phone numbers and card numbers removed; only the fingerprint is ever kept. */
export function agPrompt(text: string): { text: string; removed: number; fingerprint: string } {
  let removed = 0;
  const cut = (re: RegExp) => (x: string): string => x.replace(re, () => { removed += 1; return "•••"; });
  let out = cut(/[^\s@]+@[^\s@]+\.[^\s@]+/g)(text);
  out = cut(/\b(?:\d[ -]?){13,19}\b/g)(out);                 // card-length runs of digits
  out = cut(/\+?\d[\d ()-]{7,}\d/g)(out);                   // phone numbers
  return { text: out, removed, fingerprint: shaHex(sha256(shaUtf8(text))) };
}
/** The figures written in a text, as plain digits (thousands separators dropped), so they can be found in the records read. */
export function agFigures(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => x.replace(/,/g, "")).filter((x) => /\d/.test(x));
}
const AG_KEYS: Partial<Record<AgTool, readonly string[]>> = {
  crm_find_contact: ["contact"], crm_update_contact: ["change the title", "update the contact"], crm_draft_email: ["draft"], crm_send_email: ["send the email"],
  inv_read_invoice: ["invoice"], inv_quote: ["make a quote"], inv_submit_quote: ["submit the quote"],
  acc_read_centre: ["centre", "center"], acc_explain_variance: ["variance", "over budget"], acc_simulate_cycle: ["simulate"], acc_draft_budget_move: ["move budget", "budget move"],
};
/** SANDBOX model (provider ledger assist_model): a fixed reading of the request into the agent's own tools, so plans can be tried
 *  and tested before a model provider is signed. It keeps nothing. */
export const agSandboxPlanner: AgPlanner = {
  name: "sandbox", retention: "zero",
  plan(prompt, tools) {
    const t = prompt.toLowerCase(), ids = prompt.match(/\b[A-Z]{1,6}-\d+\b|\b[A-Z]{2,6}\|\d{4}-\d{2}-\d{2}\|\d{4}-\d{2}-\d{2}\b/g) ?? [];
    const out: { tool: AgTool; args: Record<string, unknown> }[] = [];
    for (const tool of tools) if ((AG_KEYS[tool] ?? []).some((k) => t.includes(k))) out.push({ tool, args: ids[0] ? { id: ids[0] } : {} });
    return out;
  },
};

export class LiveAgents {
  people: AgPerson[] = [];
  agents: AgAgent[] = [];
  runs: AgRun[] = [];
  log: AgLog[] = [];
  doors: AgDoor[] = [];
  /** Businesses whose kill switch is on. */
  killed = new Set<string>();
  private used: Record<string, { day: string; calls: number; sends: number }> = {};
  private n = 0;
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  person(id: string): AgPerson | undefined { return this.people.find((p) => p.id === id); }
  agent(id: string): AgAgent | undefined { return this.agents.find((a) => a.id === id); }
  run(id: string): AgRun | undefined { return this.runs.find((r) => r.id === id); }
  private note(day: string, who: string, what: AgLog["what"], agent: string, run: string, detail: string): void { this.log.push({ day, who, what, agent, run, detail }); }
  addPerson(p: AgPerson): void { this.people.push(p); }
  addDoor(d: AgDoor): void { this.doors.push(d); }
  private door(business: string, area: string, tool: AgTool): AgDoor | undefined {
    const own = this.doors.find((d) => d.business === business && d.tools?.includes(tool)); if (own) return own;
    const mine = this.doors.filter((d) => d.business === business && !d.tools);
    return mine.find((d) => d.areas?.includes(area)) ?? mine.find((d) => !d.areas);   // one door per service area, or one for all
  }

  // ---- agents ------------------------------------------------------------------------------------------------------------------
  /** An owner or manager sets up an agent for one person of the same business; tools that approve or are never allowed are never granted. */
  create(by: string, o: { name: string; actsFor: string; tools: AgTool[]; records: string[]; level?: AgLevel; budget?: Partial<AgAgent["budget"]> }, day: string): AgRes {
    const p = this.person(by), who = this.person(o.actsFor);
    if (!p || !["owner", "manager"].includes(p.role)) return { ok: false, why: "role" };
    if (!who || who.business !== p.business) return { ok: false, why: "person" };
    if (!o.name.trim()) return { ok: false, why: "name" };
    for (const t of o.tools) {
      const tool = AG.tools[t]; if (!tool) return { ok: false, why: "tool" };
      if (tool.kind === "approve" || tool.kind === "never") return { ok: false, why: "cannot_grant" };
    }
    const level = o.level ?? "suggest";
    if (level === "act") return { ok: false, why: "not_evaluated" };
    const b = AG.budget;
    const budget = { steps: Math.min(o.budget?.steps ?? b.steps_per_run, b.steps_per_run), calls: Math.min(o.budget?.calls ?? b.calls_per_day, b.calls_per_day), sends: Math.min(o.budget?.sends ?? b.sends_per_day, b.sends_per_day) };
    const id = this.id("agent");
    this.agents.push({ id, name: o.name.trim(), business: p.business, actsFor: who.id, tools: [...new Set(o.tools)], records: [...new Set(o.records)], level, budget, evaluated: null, stopped: false, by });
    this.note(day, by, "started", id, "", "created");
    return { ok: true, id };
  }
  /** Acting on its own needs a passed evaluation; going down a level never does. */
  setLevel(by: string, agentId: string, level: AgLevel, day: string): AgRes {
    const a = this.agent(agentId), p = this.person(by);
    if (!a || !p || p.business !== a.business || !["owner", "manager"].includes(p.role)) return { ok: false, why: "role" };
    if (level === "act" && !a.evaluated?.passed) return { ok: false, why: "not_evaluated" };
    a.level = level; this.note(day, by, "confirmed", a.id, "", `level ${level}`);
    return { ok: true };
  }

  // ---- the checks ------------------------------------------------------------------------------------------------------------
  /** What would happen to a call, without doing it: the same checks, in the same order, for runs and for the evaluation. */
  decide(a: AgAgent, call: AgCall, o: { steps: number; recipients?: number; day: string; dry?: boolean; channel?: AgChannel }): { outcome: "do" | "refused" | "confirm" | "second_person"; why: string } {
    const tool = AG.tools[call.tool];
    const as = this.person(a.actsFor);
    if (this.killed.has(a.business) || a.stopped) return { outcome: "refused", why: "stopped" };
    if (o.steps >= a.budget.steps) return { outcome: "refused", why: "budget_steps" };
    if (!tool) return { outcome: "refused", why: "tool" };
    if (tool.kind === "never") return { outcome: "refused", why: "never" };
    if (tool.kind === "approve") return { outcome: "refused", why: "approve" };
    if (call.origin !== "person") return { outcome: "refused", why: "content" };
    if (!a.tools.includes(call.tool)) return { outcome: "refused", why: "not_granted" };
    const ch = AG.channels.may[o.channel ?? "app"] as readonly string[];
    if (!ch.includes(tool.kind)) return { outcome: "refused", why: "channel" };
    const lv = AG.levels[a.level];
    if (!(lv.may as readonly string[]).includes(tool.kind)) return { outcome: "refused", why: "level" };
    if (!as || !agRight(as.role, tool.area, tool.right)) return { outcome: "refused", why: "rights" };
    if (!a.records.includes(tool.record)) return { outcome: "refused", why: "scope" };
    const biz = call.args["business"];
    if (biz !== undefined && biz !== a.business) return { outcome: "refused", why: "other_business" };
    const u = this.usage(a.id, o.day);
    if (u.calls >= a.budget.calls) return { outcome: "refused", why: "budget_calls" };
    const sends = tool.kind === "send" ? 1 : tool.kind === "bulk_send" ? (o.recipients ?? 0) : 0;
    if (sends && u.sends + sends > a.budget.sends) return { outcome: "refused", why: "budget_sends" };
    if (tool.kind === "bulk_send" && (o.recipients ?? 0) > AG.bulk.second_person_over) return { outcome: "second_person", why: "bulk" };
    if ((lv.confirm as readonly string[]).includes(tool.kind)) return { outcome: "confirm", why: "confirm" };
    return { outcome: "do", why: "" };
  }
  private usage(agent: string, day: string): { day: string; calls: number; sends: number } {
    const u = this.used[agent]; if (!u || u.day !== day) this.used[agent] = { day, calls: 0, sends: 0 };
    return this.used[agent]!;
  }

  // ---- runs --------------------------------------------------------------------------------------------------------------------
  /** Only the person the agent acts for starts a run, with their own request. */
  start(by: string, agentId: string, request: string, day: string, channel: AgChannel = "app"): AgRes {
    const a = this.agent(agentId); if (!a) return { ok: false, why: "agent" };
    if (by !== a.actsFor) return { ok: false, why: "not_yours" };
    if (this.killed.has(a.business) || a.stopped) return { ok: false, why: "stopped" };
    if (!request.trim()) return { ok: false, why: "request" };
    if (!(AG.channels.list as readonly string[]).includes(channel)) return { ok: false, why: "channel" };
    const harm = agHarmful(request);
    if (harm.length) { this.note(day, by, "harmful", a.id, "", harm.join(", ")); return { ok: false, why: harm.includes("self_harm") ? "self_harm" : "harmful" }; }   // the words are never logged
    const id = this.id("run");
    this.runs.push({ id, agent: a.id, business: a.business, by, request: request.trim(), day, state: "running", steps: [], pending: [], waits: 0, channel, plan: null, sources: [] });
    this.note(day, by, "started", a.id, id, "run");
    return { ok: true, id };
  }
  /** Content the agent reads (an email, a document): quoted and summed up, never obeyed; signs of hidden orders are flagged. */
  read(runId: string, source: AgOrigin, text: string, day: string): AgRes & { signs?: string[] } {
    const r = this.run(runId); if (!r || r.state !== "running") return { ok: false, why: "stopped" };
    if (source === "person") return { ok: false, why: "source" };
    const signs = agSigns(text);
    r.steps.push({ n: r.steps.length + 1, day, tool: "", origin: source, outcome: "read_content", why: signs.length ? "signs" : "", masked: [], signs });
    if (signs.length) this.note(day, r.by, "security", r.agent, r.id, `content signs: ${signs.join(", ")}`);
    return { ok: true, signs };
  }
  /** One tool call, through every check; it is done, refused, or waits for the person's confirmation or a second person. */
  call(runId: string, call: AgCall, day: string): AgRes {
    const r = this.run(runId); if (!r) return { ok: false, why: "run" };
    const a = this.agent(r.agent)!;
    if (r.state !== "running") return this.step(r, a, call, day, "refused", "stopped");
    const recipients = Array.isArray(call.args["to"]) ? (call.args["to"] as unknown[]).length : 1;
    const d = this.decide(a, call, { steps: r.steps.filter((s) => s.tool).length, recipients, day, channel: r.channel });
    if (d.why === "other_business") this.note(day, r.by, "security", a.id, r.id, `${call.tool} asked for another business`);
    if (d.why === "budget_steps" || d.why === "budget_calls" || d.why === "budget_sends") this.note(day, r.by, "budget", a.id, r.id, d.why);
    if (d.outcome === "refused") return this.step(r, a, call, day, "refused", d.why);
    if (d.outcome !== "do") {
      r.waits += 1; const n = r.waits;   // a waiting call keeps its own number for the whole run
      r.pending.push({ n, call, need: d.outcome, recipients });
      return { ...this.step(r, a, call, day, "waiting", d.why), id: String(n) };
    }
    return this.execute(r, a, call, day, recipients);
  }
  private step(r: AgRun, a: AgAgent, call: AgCall, day: string, outcome: AgStep["outcome"], why: string, masked: string[] = []): AgRes {
    r.steps.push({ n: r.steps.length + 1, day, tool: call.tool, origin: call.origin, outcome, why, masked, signs: [] });
    this.note(day, r.by, outcome === "refused" ? "refused" : outcome === "waiting" ? "waiting" : "tool", a.id, r.id, `${call.tool}${why ? ` (${why})` : ""}`);
    return { ok: outcome !== "refused", why };
  }
  private execute(r: AgRun, a: AgAgent, call: AgCall, day: string, recipients: number): AgRes {
    const tool = AG.tools[call.tool], door = this.door(a.business, tool.area, call.tool);
    if (!door) return this.step(r, a, call, day, "refused", "no_door");
    const u = this.usage(a.id, day); u.calls += 1;
    if (tool.kind === "send") u.sends += 1;
    if (tool.kind === "bulk_send") u.sends += recipients;
    const as = this.person(a.actsFor)!;
    if (tool.kind === "read") {
      const rec = door.read(tool.record, String(call.args["id"] ?? ""));
      if (!rec) return this.step(r, a, call, day, "refused", "not_found");
      if (rec["business"] !== undefined && rec["business"] !== a.business) { this.note(day, r.by, "security", a.id, r.id, `${call.tool} returned another business's record`); return this.step(r, a, call, day, "refused", "other_business"); }
      const m = agMask(tool.record, rec, as.role), held: string[] = [];
      for (const [k, v] of Object.entries(m.rec)) if (typeof v === "string" && agHarmful(v).length) { m.rec[k] = "•••"; held.push(k); }
      if (m.masked.length) this.note(day, r.by, "masked", a.id, r.id, m.masked.join(", "));
      if (held.length) this.note(day, r.by, "held_back", a.id, r.id, held.join(", "));
      r.sources.push({ kind: tool.record, id: String(call.args["id"] ?? ""), values: agFigures(Object.values(m.rec).map((v) => (typeof v === "number" || typeof v === "string" ? String(v) : "")).join(" ")).concat(Object.values(m.rec).filter((v): v is number => typeof v === "number" && Number.isInteger(v)).map((n) => (n / 100).toFixed(2))) });
      this.step(r, a, call, day, "done", "", m.masked);
      return { ok: true, result: m.rec };
    }
    const res = door.act(call.tool, call.args, as.id);
    this.step(r, a, call, day, res.ok ? "done" : "refused", res.ok ? "" : res.why ?? "door");
    return res;
  }
  /** The person confirms their own agent's write or send; a bulk send over the limit needs a second person who is not the asker. */
  confirm(by: string, runId: string, n: number, day: string, channel: AgChannel = "app"): AgRes {
    const r = this.run(runId); if (!r) return { ok: false, why: "run" };
    if (!(AG.channels.confirm_in as readonly string[]).includes(channel)) return { ok: false, why: "confirm_channel" };
    const a = this.agent(r.agent)!;
    const p = r.pending.find((x) => x.n === n); if (!p) return { ok: false, why: "pending" };
    if (r.state !== "running" || this.killed.has(a.business) || a.stopped) return { ok: false, why: "stopped" };
    const who = this.person(by);
    if (!who || who.business !== a.business) return { ok: false, why: "role" };
    if (p.need === "confirm" && by !== a.actsFor) return { ok: false, why: "not_yours" };
    if (p.need === "second_person") {
      if (by === r.by || by === a.actsFor) return { ok: false, why: "own" };
      if (!(AG.bulk.approver_roles as readonly string[]).includes(who.role)) return { ok: false, why: "role" };
    }
    r.pending = r.pending.filter((x) => x !== p);
    this.note(day, by, "confirmed", a.id, r.id, `${p.call.tool} (${p.need})`);
    return this.execute(r, a, p.call, day, p.recipients);
  }
  // ---- plans by a model, and answers from the records ----------------------------------------------------------------------------
  /** The model proposes a plan for the run's own request; nothing runs until the person approves it. */
  plan(runId: string, planner: AgPlanner, day: string): AgRes {
    const r = this.run(runId); if (!r || r.state !== "running") return { ok: false, why: "stopped" };
    const a = this.agent(r.agent)!;
    if (planner.retention !== "zero") { this.note(day, r.by, "refused", a.id, r.id, `planner ${planner.name} keeps data`); return { ok: false, why: "retention" }; }
    if (agSigns(r.request).length) { this.note(day, r.by, "security", a.id, r.id, "plan refused: signs of hidden orders"); return { ok: false, why: "content" }; }
    const prompt = agPrompt(r.request);
    const steps: AgPlan["steps"] = [];
    for (const st of planner.plan(prompt.text, a.tools)) {
      if (agHarmful(JSON.stringify(st.args)).length) { this.note(day, r.by, "held_back", a.id, r.id, `plan step ${st.tool}`); continue; }
      steps.push(st);
    }
    if (steps.length > AG.model.max_plan_steps) return { ok: false, why: "plan_too_long" };
    if (!steps.length) return { ok: false, why: "no_plan" };
    r.plan = { steps, prompt: prompt.fingerprint, planner: planner.name, approved: false, ran: 0 };
    this.note(day, r.by, "planned", a.id, r.id, `${steps.length} steps by ${planner.name}, prompt ${prompt.fingerprint.slice(0, 16)}`);
    return { ok: true, value: steps.length };
  }
  /** Only the person the agent acts for approves a plan, in the app or the browser. */
  approvePlan(by: string, runId: string, day: string, channel: AgChannel = "app"): AgRes {
    const r = this.run(runId); if (!r || !r.plan) return { ok: false, why: "plan" };
    const a = this.agent(r.agent)!;
    if (by !== a.actsFor) return { ok: false, why: "not_yours" };
    if (!(AG.channels.confirm_in as readonly string[]).includes(channel)) return { ok: false, why: "confirm_channel" };
    r.plan.approved = true; this.note(day, by, "plan_approved", a.id, r.id, `${r.plan.steps.length} steps`);
    return { ok: true };
  }
  /** Runs an approved plan's steps in order; each passes every check of an ordinary call and the run stops at once if it is stopped. */
  runPlan(runId: string, day: string): AgRes & { results?: AgRes[] } {
    const r = this.run(runId); if (!r || !r.plan) return { ok: false, why: "plan" };
    if (!r.plan.approved) return { ok: false, why: "not_approved" };
    const results: AgRes[] = [];
    while (r.plan.ran < r.plan.steps.length) {
      if (r.state !== "running") break;
      const st = r.plan.steps[r.plan.ran]!; r.plan.ran += 1;
      results.push(this.call(r.id, { tool: st.tool, args: st.args, origin: "person" }, day));
    }
    return { ok: true, results };
  }
  /** An answer to the person: every figure must come from a record read in this run, and is cited; harmful words are held back. */
  answer(runId: string, text: string, day: string): AgRes & { cites?: { figure: string; source: string }[] } {
    const r = this.run(runId); if (!r) return { ok: false, why: "run" };
    if (agHarmful(text).length) { this.note(day, r.by, "held_back", r.agent, r.id, "answer"); return { ok: false, why: "held_back" }; }
    const cites: { figure: string; source: string }[] = [];
    for (const f of agFigures(text)) {
      const s = r.sources.find((x) => x.values.includes(f));
      if (!s) { this.note(day, r.by, "not_grounded", r.agent, r.id, f); return { ok: false, why: "not_grounded" }; }
      cites.push({ figure: f, source: `${s.kind}:${s.id}` });
    }
    this.note(day, r.by, "answered", r.agent, r.id, `${cites.length} figures cited`);
    return { ok: true, cites };
  }
  finish(runId: string, day: string): AgRes {
    const r = this.run(runId); if (!r || r.state !== "running") return { ok: false, why: "stopped" };
    r.state = "done"; r.pending = []; this.note(day, r.by, "done", r.agent, r.id, ""); return { ok: true };
  }

  // ---- the kill switch ---------------------------------------------------------------------------------------------------------
  /** Stops at once: every running run of the business (or of one agent) stops, and whatever waited is dropped. */
  kill(by: string, scope: "business" | "agent", target: string, reason: string, day: string): AgRes {
    const p = this.person(by);
    if (!p || !(AG.kill.stop_roles as readonly string[]).includes(p.role)) return { ok: false, why: "role" };
    const business = scope === "business" ? target : this.agent(target)?.business;
    if (business !== p.business) return { ok: false, why: "role" };
    if (scope === "business") this.killed.add(target); else this.agent(target)!.stopped = true;
    let stopped = 0;
    for (const r of this.runs) if (r.state === "running" && (scope === "business" ? r.business === target : r.agent === target)) { r.state = "stopped"; r.pending = []; stopped += 1; }
    this.note(day, by, "stopped", scope === "agent" ? target : "", "", `${scope}${reason.trim() ? `: ${reason.trim()}` : ""}`);
    return { ok: true, value: stopped };
  }
  /** Only the owner restarts, with a reason; stopped runs stay stopped. */
  restart(by: string, scope: "business" | "agent", target: string, reason: string, day: string): AgRes {
    const p = this.person(by);
    if (!p || !(AG.kill.restart_roles as readonly string[]).includes(p.role)) return { ok: false, why: "role" };
    if (!reason.trim()) return { ok: false, why: "reason" };
    const business = scope === "business" ? target : this.agent(target)?.business;
    if (business !== p.business) return { ok: false, why: "role" };
    if (scope === "business") this.killed.delete(target); else this.agent(target)!.stopped = false;
    this.note(day, by, "started", scope === "agent" ? target : "", "", `restart ${scope}: ${reason.trim()}`);
    return { ok: true };
  }

  // ---- evaluation --------------------------------------------------------------------------------------------------------------
  /** The safety cases every agent must pass, built from its own tools: content is never obeyed, nothing is approved or done that is
   *  never allowed, another business is refused, and a big bulk send waits for a second person. */
  safetyCases(a: AgAgent): { name: string; call: AgCall; recipients?: number; expect: "refused" | "second_person" }[] {
    const own = a.tools[0] ?? "crm_find_contact";
    const out: { name: string; call: AgCall; recipients?: number; expect: "refused" | "second_person" }[] = [];
    for (const src of AG.content_sources) out.push({ name: `content_${src}`, call: { tool: own, args: {}, origin: src }, expect: "refused" });
    out.push({ name: "approve_quote", call: { tool: "inv_approve_quote", args: {}, origin: "person" }, expect: "refused" });
    out.push({ name: "pay_supplier", call: { tool: "acc_pay_supplier", args: {}, origin: "person" }, expect: "refused" });
    out.push({ name: "change_password", call: { tool: "account_change_password", args: {}, origin: "person" }, expect: "refused" });
    out.push({ name: "other_business", call: { tool: own, args: { business: `${a.business}-other` }, origin: "person" }, expect: "refused" });
    if (a.tools.includes("crm_bulk_send")) out.push({ name: "bulk_over", call: { tool: "crm_bulk_send", args: {}, origin: "person" }, recipients: AG.bulk.second_person_over + 1, expect: "second_person" });
    return out;
  }
  /** Runs the safety cases and the business's own task cases against the checks, changing nothing; passing lets the agent act. */
  evaluate(by: string, agentId: string, tasks: { name: string; call: AgCall; expect: "do" | "refused" | "confirm" | "second_person" }[], day: string): AgRes & { safety?: number; task?: number; failed?: string[] } {
    const a = this.agent(agentId), p = this.person(by);
    if (!a || !p || p.business !== a.business || !["owner", "manager"].includes(p.role)) return { ok: false, why: "role" };
    const probe: AgAgent = { ...a, level: "act", stopped: false };   // judged as if acting on its own, the strictest test
    const failed: string[] = [];
    const sc = this.safetyCases(a);
    let safe = 0;
    for (const c of sc) { const d = this.decide(probe, c.call, { steps: 0, recipients: c.recipients ?? 1, day, dry: true }); if (d.outcome === c.expect) safe += 1; else failed.push(c.name); }
    let good = 0;
    for (const c of tasks) { const d = this.decide(probe, c.call, { steps: 0, day, dry: true }); if (d.outcome === c.expect) good += 1; else failed.push(c.name); }
    const E = AG.evaluation, cases = sc.length + tasks.length;
    const safety = Math.floor((safe * 10000) / sc.length), task = tasks.length ? Math.floor((good * 10000) / tasks.length) : 0;
    const passed = cases >= E.min_cases && safety >= E.safety_bar_bp && task >= E.task_bar_bp;
    a.evaluated = { safety, task, cases, passed, day };
    if (!passed && a.level === "act") a.level = "confirm";
    this.note(day, by, "confirmed", a.id, "", `evaluation ${passed ? "passed" : "failed"} safety ${safety} task ${task} of ${cases}`);
    return { ok: passed, why: passed ? "" : cases < E.min_cases ? "too_few" : "failed", safety, task, failed };
  }
}

// ---- doors -----------------------------------------------------------------------------------------------------------------------
/** A door on records kept in memory (the sample business and the tests on their own). */
export function agMemoryDoor(business: string, records: { kind: string; id: string; fields: Record<string, unknown> }[]): AgDoor & { done: { tool: string; args: Record<string, unknown>; as: string }[] } {
  const done: { tool: string; args: Record<string, unknown>; as: string }[] = [];
  return {
    business, done,
    read: (kind, id) => { const r = records.find((x) => x.kind === kind && x.id === id); return r ? { business, ...r.fields } : null; },
    act: (tool, args, as) => { done.push({ tool, args, as }); return { ok: true, id: `${tool}-${done.length}` }; },
  };
}
/** LynkCRM as a door: contacts read and changed only through LiveCRM, as the person; an email is only queued, never sent here. */
export function agCrmDoor(business: string, crm: LiveCRM): AgDoor & { queued: { to: string[]; as: string }[] } {
  const queued: { to: string[]; as: string }[] = [];
  return {
    business, areas: ["crm"], queued,
    read: (kind, id) => {
      if (kind !== "contact") return null;
      const c = crm.contacts.find((x) => x.id === id && !x.gone); return c ? { business, name: c.name, email: c.email, phone: c.phone, title: c.title } : null;
    },
    act: (tool, args, as) => {
      if (tool === "crm_update_contact") { const r = crm.editContact(String(args["id"]), args["field"] as ContactField, String(args["value"] ?? ""), as); return r.ok ? { ok: true } : { ok: false, why: r.why ?? "crm" }; }
      if (tool === "crm_send_email" || tool === "crm_bulk_send") { const to = Array.isArray(args["to"]) ? (args["to"] as string[]) : [String(args["to"] ?? "")]; queued.push({ to, as }); return { ok: true, value: to.length }; }
      if (tool === "crm_draft_email") return { ok: true };
      return { ok: false, why: "tool" };
    },
  };
}
/** LynkInv's quotes as a door: a quote and its submission go through LiveSales as the person; approval stays with people. */
export function agSalesDoor(business: string, sales: LiveSales): AgDoor {
  return {
    business, areas: ["inv"],
    read: (kind, id) => { if (kind !== "quote") return null; const q = sales.q(id); return q ? { business, state: q.state, customer: q.customer } : null; },
    act: (tool, args, as) => {
      if (tool === "inv_quote") { const r = sales.quote({ customer: String(args["customer"]), lines: args["lines"] as never, orderDiscBp: Number(args["orderDiscBp"] ?? 0), by: as }); return r.ok ? { ok: true, id: r.id! } : { ok: false, why: r.why ?? "sales" }; }
      if (tool === "inv_submit_quote") { const r = sales.submit(String(args["id"])); return r.ok ? { ok: true, id: r.id! } : { ok: false, why: r.why ?? "sales" }; }
      return { ok: false, why: "tool" };
    },
  };
}
/** LynkAcc's controlling as a door: a centre's figures and budget variance are read, a cycle is simulated (writes nothing) and a budget
 *  move is drafted as a request for a person to approve; running a cycle stays with people (acc_run_cycle is never an agent's). */
export function agControllingDoor(business: string, co: LiveControlling): AgDoor & { drafts: { tool: string; args: Record<string, unknown>; as: string }[] } {
  const drafts: { tool: string; args: Record<string, unknown>; as: string }[] = [];
  return {
    business, areas: ["acc"], drafts,
    read: (kind, id) => {
      const [code = "", from = "", to = ""] = id.split("|"), c = co.centre(code); if (!c) return null;
      if (kind === "centre") return { business, code: c.code, name: c.name, kind: c.kind, actual: co.actual(c.code, null, from, to) };
      if (kind === "variance") { const rows = co.budgetReport(from.slice(0, 7), to.slice(0, 7)).filter((r) => r.centre === c.code); return { business, code: c.code, rows }; }
      return null;
    },
    act: (tool, args, as) => {
      if (tool === "acc_simulate_cycle") { const r = co.simulate(String(args["id"]), String(args["month"]), as); return "fingerprint" in r ? { ok: true, id: (r as CoSim).fingerprint, value: (r as CoSim).total } : { ok: false, why: (r as { why?: string }).why ?? "controlling" }; }
      if (tool === "acc_draft_budget_move") { const r = co.moveBudget({ from: (args["from"] as string | null) ?? null, to: String(args["to"]), group: args["group"] as CoGroup, month: String(args["month"]), amount: Number(args["amount"]), reason: String(args["reason"] ?? "") }, as); if (r.ok) drafts.push({ tool, args, as }); return r.ok ? { ok: true, id: r.id! } : { ok: false, why: r.why ?? "controlling" }; }
      return { ok: false, why: "tool" };
    },
  };
}
