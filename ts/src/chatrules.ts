/** Rules in LynkChat: when this happens in a chat, do that (catalog/flows.v1.json chat). Each rule is an automation of LynkFlow's builder
 *  (ts/src/flowlive.ts): a draft, tried on past chats with nothing sent, switched on by a second person, paused or removed; every step is done
 *  once. This file is the door to the team inbox (ts/src/inboxlive.ts) and finds what happened there: a chat that starts, a customer who
 *  writes or has waited, a chat that is solved. What was there before the rules is never acted on, and a rule's own steps start no rule. */
import { FLOW_BUILDER } from "./flows.generated.js";
import { LiveFlow } from "./flowlive.js";
import type { FwDoor, FwEvent, FwRes, FwStep, FwTrigger, FwVersion } from "./flowlive.js";
import { bizMinutes } from "./bizcal.js";
import type { CcPriority, LiveInbox } from "./inboxlive.js";

const CR = FLOW_BUILDER.chat;
export const CR_WHENS = ["chat_opened", "chat_message", "chat_waiting", "chat_solved"] as const;
export type CrWhen = (typeof CR_WHENS)[number];
/** Everything filled in must be true; what is empty is not asked. */
export interface CrIf { words: string; label: string; channel: string; lang: string; priority: string; open: "" | "yes" | "no" }
export interface CrThen { reply: string; group: string; priority: string; label: string; note: string }
export interface CrRule { name: string; when: CrWhen; minutes: number; if: CrIf; then: CrThen }
export const CR_OWNER = "owner";

export class ChatRules {
  readonly F = new LiveFlow(); private seen = new Set<string>(); private started = false; private sent = new Set<string>();
  /** Steps left out because a person had the chat or the reply had gone there before. */
  left = 0;
  constructor(private inbox: () => LiveInbox, private clock: () => number, private business = "own") {
    this.F.now = () => this.clock(); this.F.addDoor(this.door()); this.F.addPerson({ id: CR_OWNER, name: CR_OWNER, role: "owner", business });
  }
  /** The team's leads may write and switch on rules, and so may the owner. Someone who left may do neither. */
  people(): string[] {
    const leads = this.inbox().agents.filter((a) => a.role === "lead" && !a.gone).map((a) => a.id);
    for (const id of leads) if (!this.F.person(id)) this.F.addPerson({ id, name: id, role: "manager", business: this.business });
    this.F.people = this.F.people.filter((p) => p.id === CR_OWNER || leads.includes(p.id) || this.F.flows.some((f) => f.runAs === p.id)); return [CR_OWNER, ...leads];
  }
  private may(who: string): boolean { return this.people().includes(who); }
  /** A record is a chat, or a chat and one of its messages: conv|message. */
  private door(): FwDoor {
    return {
      business: this.business, list: () => [],
      read: (rec) => {
        const I = this.inbox(), [id = "", msg = ""] = rec.split("|"), c = I.conv(id); if (!c) return null; const cal = I.cal(c.calendar), at = msg ? I.of(id).find((m) => m.id === msg)?.at ?? c.last : this.clock();
        return { channel: c.channel, lang: c.lang, priority: c.priority, label: [...c.tags], open: bizMinutes(cal, at, at + 1) > 0, words: msg ? I.of(id).find((m) => m.id === msg)?.text ?? "" : "" };
      },
      act: (kind, a, _key, as) => {
        const I = this.inbox(), id = String(a["record"]).split("|")[0]!, at = this.clock(), by = I.agent(as) ? as : I.agents.find((x) => x.role === "lead" && !x.gone)?.id ?? as, bad = { ok: false, why: "missing" }, c = I.conv(id); if (!c) return bad;
        const done = (r: { ok: boolean; why?: string }): { ok: boolean; why?: string } => { if (r.ok) return { ok: true }; if (r.why === "closed" || r.why === "person_has_it") { this.left++; return { ok: true }; } return bad; };
        if (kind === "chat_priority") return done(I.setPriority(id, String(a["value"]) as CcPriority, by, at));
        if (kind === "chat_label") return done(I.addLabel(id, String(a["value"]), by));
        if (kind === "chat_note") return done(I.write(id, by, "note", String(a["text"]), at));
        if (kind === "chat_give") return c.group === a["value"] ? { ok: true } : done(I.transfer(id, String(a["value"]), by, String(a["text"] || a["value"]), at));
        if (kind !== "chat_reply") return bad;
        const once = `${id}|${String(a["template"])}`; if (this.sent.has(once)) { this.left++; return { ok: true }; }
        const t = I.fill(String(a["template"]), {}, c.lang); if (!t.ok || !t.text) return bad; const r = I.assist(id, t.text, at, false); if (r.ok) this.sent.add(once); return done(r);
      },
    };
  }
  /** What happened in the inbox: each thing once, by its own name. */
  private events(from = -Infinity): FwEvent[] {
    const I = this.inbox(), now = this.clock(), out: FwEvent[] = [], add = (kind: CrWhen, id: string, record: string, at: number, data: Record<string, unknown> = {}): void => { if (at >= from) out.push({ id, kind, business: this.business, record, data }); };
    for (const c of I.convs) {
      if (c.joined) continue; const ms = I.of(c.id).filter((m) => m.fromCustomer && !m.removed), first = ms[0];
      add("chat_opened", `o:${c.id}`, first ? `${c.id}|${first.id}` : c.id, c.opened);
      for (const m of ms) add("chat_message", `m:${m.id}`, `${c.id}|${m.id}`, m.at);
      const wait = c.state === "solved" || c.state === "closed" ? undefined : I.unanswered(c.id)[0];
      if (wait) { const n = bizMinutes(I.cal(c.calendar), wait.at, now); for (const k of CR.wait_minutes) if (n >= k) add("chat_waiting", `w:${wait.id}:${k}`, `${c.id}|${wait.id}`, now, { minutes: k }); }
      if (c.solvedAt !== null) add("chat_solved", `s:${c.id}:${c.solvedAt}`, c.id, c.solvedAt);
    }
    return out;
  }
  /** Looks at the inbox and lets the rules that are on act on what is new. The first look only remembers what is already there. */
  look(): number {
    const now = this.events(), fresh = now.filter((e) => !this.seen.has(e.id)); for (const e of fresh) this.seen.add(e.id); if (!this.started) { this.started = true; return 0; }
    let n = 0; if (this.F.flows.some((f) => this.F.live(f))) for (const e of fresh) n += this.F.emit(e).runs?.length ?? 0;
    this.F.tick(); return n;
  }
  steps(r: CrRule): FwStep[] {
    const f = r.if, t = r.then, out: FwStep[] = []; const cond = (field: string, op: FwStep["op"], value: string | boolean): void => { out.push({ kind: "condition", field, op: op!, value }); };
    if (f.words.trim()) cond("words", "has", f.words.trim()); if (f.label.trim()) cond("label", "has", f.label.trim()); if (f.channel) cond("channel", "eq", f.channel); if (f.lang) cond("lang", "eq", f.lang); if (f.priority) cond("priority", "eq", f.priority); if (f.open) cond("open", "eq", f.open === "yes");
    if (t.reply) out.push({ kind: "chat_reply", template: t.reply });   // the answer first: a note by a person of the team would count as somebody having the chat
    if (t.priority) out.push({ kind: "chat_priority", value: t.priority }); if (t.label.trim()) out.push({ kind: "chat_label", value: t.label.trim() }); if (t.note.trim()) out.push({ kind: "chat_note", text: t.note.trim() });
    if (t.group) out.push({ kind: "chat_give", value: t.group, text: r.name.trim() }); return out;
  }
  add(by: string, r: CrRule): FwRes {
    const I = this.inbox(), steps = this.steps(r); if (!this.may(by)) return { ok: false, why: "role" }; if (!r.name.trim()) return { ok: false, why: "name" };
    if (!steps.some((s) => s.kind !== "condition")) return { ok: false, why: "nothing" }; if ([...r.if.words].length > CR.words_chars) return { ok: false, why: "words" };
    if (r.when === "chat_solved" && (r.if.words.trim() || r.then.reply || r.then.priority || r.then.group)) return { ok: false, why: "solved" };
    if (r.then.reply) { const s = I.saved.find((x) => x.id === r.then.reply && x.owner === null); if (!s) return { ok: false, why: "reply" }; if ([s.text, ...Object.values(s.variants)].some((x) => /\{\w+\}/.test(x))) return { ok: false, why: "blanks" }; }
    return this.F.create(by, { name: r.name, trigger: r.when as FwTrigger, steps, ...(r.when === "chat_waiting" ? { on: { minutes: r.minutes } } : {}) });
  }
  latest(id: string): FwVersion | null { const f = this.F.flow(id); return f ? this.F.latest(f) : null; }
  /** On the chats of the last days, with nothing sent and nothing changed. */
  try(by: string, id: string): FwRes & { runs?: number; acts?: number } {
    if (!this.may(by)) return { ok: false, why: "role" }; const r = this.F.simulate(by, id, this.events(this.clock() - CR.last_days * 1440)); if (!r.ok) return r;
    return { ok: true, runs: r.report!.runs - r.report!.skipped, acts: Object.values(r.report!.actions).reduce((x, y) => x + y, 0) };
  }
  ask(by: string, id: string): FwRes { return this.may(by) ? this.F.submit(by, id) : { ok: false, why: "role" }; }
  /** The second person's yes switches the rule on; it acts on nothing that is already there. */
  yes(by: string, id: string): FwRes { if (!this.may(by)) return { ok: false, why: "role" }; this.look(); const r = this.F.approve(by, id); return r.ok ? this.F.publish(by, id) : r; }
  pause(by: string, id: string): FwRes { return this.may(by) ? this.F.pause(by, id) : { ok: false, why: "role" }; }
  resume(by: string, id: string): FwRes { if (!this.may(by)) return { ok: false, why: "role" }; this.look(); return this.F.resume(by, id); }
  remove(by: string, id: string): FwRes { if (!this.may(by)) return { ok: false, why: "role" }; return this.F.retire(by, id, "removed"); }
  /** The rules people see, and what each has done so far. */
  list(): { id: string; name: string; v: FwVersion; ran: number }[] { return this.F.flows.filter((f) => this.F.latest(f).state !== "retired").map((f) => ({ id: f.id, name: f.name, v: this.F.latest(f), ran: this.F.runs.filter((r) => r.flow === f.id && r.log.some((l) => l.step.startsWith("chat_") && l.outcome === "done")).length })); }
}
