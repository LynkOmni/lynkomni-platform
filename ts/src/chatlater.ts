/** An answer that goes out later, a chat put aside and a task made from a message (core/chat_later.py is the reference; rules in
 *  catalog/chat-world.v1.json team.later). Works on the team inbox alone: nothing is sent past its rules, and a clock that runs twice sends once. */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { IN_ASSISTANT } from "./inboxlive.js";
import type { LiveInbox } from "./inboxlive.js";

const LTR_RULE = CHAT_WORLD.team.later, LA_DAY = 1440;
export interface LaFact { open: boolean; /** messages the customer wrote */ customer: number; /** public answers people gave */ answers: number; assignee: string | null; works: boolean; /** when a promised answer is due */ due: number | null }
export type LaEnd = "send" | "wait" | "closed" | "left" | "customer" | "answered" | "other";
export interface LaItem { id: string; conv: string; by: string; text: string; due: number; customer: number; answers: number; state: "waiting" | "sent" | "stopped"; why: string }
export interface LaTask { id: string; conv: string; msg: string; who: string; by: string; text: string; /** whole days since 1970 on the business's clock */ day: number; done: string | null }
export interface LaRes { ok: boolean; why?: string; at?: number }

const laTime = (when: number, now: number): string => (when <= now ? "past" : when - now > LTR_RULE.days_max * LA_DAY ? "far" : "");
/** The same minute, or the end of the quiet hours when it falls in them. */
export function laterByDay(at: number, offset: number): number {
  const f = CHAT_WORLD.trust.quiet_from, to = CHAT_WORLD.trust.quiet_to, m = (((at + offset) % LA_DAY) + LA_DAY) % LA_DAY; return m >= to && m < f ? at : at + (m < to ? to - m : LA_DAY - m + to);
}
export function laPlanWhy(text: string, due: number, now: number, waiting: number, by: string, f: LaFact): string {
  if (!f.works) return "role"; if (!f.open) return "closed"; if (!text.trim()) return "empty"; if (/\{\w+\}/.test(text)) return "placeholder";
  if (f.assignee !== null && f.assignee !== by) return "assigned_to_other"; return waiting ? "one" : laTime(due, now);
}
/** send, wait, or why it stops: as soon as the reason is there, so the writer sees it early. */
export function laOutcome(x: Pick<LaItem, "by" | "due" | "customer" | "answers">, f: LaFact, now: number): LaEnd {
  if (!f.open) return "closed"; if (!f.works) return "left"; if (f.customer !== x.customer) return "customer"; if (f.answers !== x.answers) return "answered";
  if (f.assignee !== null && f.assignee !== x.by) return "other"; return now >= x.due ? "send" : "wait";
}
export const laAsideWhy = (until: number, now: number, f: LaFact): string => (!f.works ? "role" : !f.open ? "closed" : laTime(until, now));
export const laBackAt = (until: number, f: LaFact): number => (f.due === null ? until : Math.min(until, f.due - LTR_RULE.back_before));
export const laIsBack = (z: { until: number; customer: number }, f: LaFact, now: number): boolean => !f.open || f.customer !== z.customer || now >= laBackAt(z.until, f);
export const laTaskWhy = (text: string, works: boolean, day: number, today: number): string => (!text.trim() ? "empty" : [...text.trim()].length > LTR_RULE.task_max ? "long" : !works ? "person" : day < today ? "past" : "");

/** The three of them on the team inbox of this device. */
export class LaterDesk {
  items: LaItem[] = []; tasks: LaTask[] = []; private put = new Map<string, { until: number; customer: number; by: string }>(); private n = 0;
  constructor(private I: LiveInbox) {}
  offset(at: number): number { const k = this.I.calendars[0]!; let o = k.offset; for (const c of k.changes ?? []) if (at >= c.from) o = c.offset; return o; }
  private works(person: string): boolean { const a = this.I.agent(person); return !!a && !a.gone && a.role !== "observer"; }
  private fact(conv: string, person: string, now: number): LaFact {
    const c = this.I.conv(conv), ms = this.I.of(conv); return { open: !!c && c.state !== "solved" && c.state !== "closed", customer: ms.filter((m) => m.fromCustomer).length, answers: ms.filter((m) => !m.fromCustomer && m.kind === "public" && m.author !== IN_ASSISTANT).length,
      assignee: c?.assignee ?? null, works: this.works(person), due: c ? this.I.reply(c, now)?.due ?? null : null };
  }
  waiting(conv: string): LaItem | undefined { return this.items.find((x) => x.conv === conv && x.state === "waiting"); }
  /** Returns when it goes out: the time asked for, or the end of the night. */
  plan(conv: string, by: string, text: string, due: number, now: number): LaRes {
    const f = this.fact(conv, by, now), why = laPlanWhy(text, due, now, this.waiting(conv) ? 1 : 0, by, f); if (why) return { ok: false, why };
    const at = laterByDay(due, this.offset(due)); this.items.push({ id: `later-${++this.n}`, conv, by, text: this.I.clean(conv, text.trim()), due: at, customer: f.customer, answers: f.answers, state: "waiting", why: "" }); return { ok: true, at };
  }
  stop(id: string, why = "taken_back"): boolean { const x = this.items.find((y) => y.id === id && y.state === "waiting"); if (!x) return false; x.state = "stopped"; x.why = why; return true; }
  aside(conv: string, by: string, until: number, now: number): LaRes { const f = this.fact(conv, by, now), why = laAsideWhy(until, now, f); if (why) return { ok: false, why }; this.put.set(conv, { until, customer: f.customer, by }); return { ok: true, at: laBackAt(until, f) }; }
  back(conv: string): void { this.put.delete(conv); }
  /** When a chat that is put aside comes back, or null when it is here. */
  until(conv: string, now: number): number | null { const z = this.put.get(conv); if (!z) return null; const f = this.fact(conv, z.by, now); if (laIsBack(z, f, now)) { this.put.delete(conv); return null; } return laBackAt(z.until, f); }
  /** From the clock: every waiting answer goes out, waits on, or stops with its reason. Returns how many went out. */
  tick(now: number): number {
    let sent = 0; for (const x of this.items) { if (x.state !== "waiting") continue; const got = laOutcome(x, this.fact(x.conv, x.by, now), now); if (got === "wait") continue; if (got !== "send") { this.stop(x.id, got); continue; }
      const r = this.I.write(x.conv, x.by, "public", x.text, now, true, undefined, x.id); if (r.ok) { x.state = "sent"; sent++; } else this.stop(x.id, "closed"); } return sent;
  }
  task(conv: string, msg: string, by: string, who: string, text: string, day: number, now: number): LaRes {
    if (!this.works(by)) return { ok: false, why: "role" }; if (!this.I.of(conv).some((m) => m.id === msg)) return { ok: false, why: "conversation" };
    const why = laTaskWhy(text, this.works(who), day, Math.floor((now + this.offset(now)) / LA_DAY)); if (why) return { ok: false, why }; this.tasks.push({ id: `task-${++this.n}`, conv, msg, who, by, text: this.I.clean(conv, text.trim()), day, done: null }); return { ok: true };
  }
  finish(id: string, by: string): boolean { const t = this.tasks.find((x) => x.id === id && !x.done); if (!t || !this.works(by)) return false; t.done = by; return true; }
  open(): LaTask[] { return this.tasks.filter((t) => !t.done).sort((a, b) => a.day - b.day); }
}
