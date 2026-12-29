/** One answer for a problem many customers write about (core/chat_known.py is the reference; rules in catalog/chat-world.v1.json team.known).
 *  The texts are the business's own. Each customer gets it once, a person stays one message away, and everybody is told when it is fixed. */
import { caMatch } from "./chatassist.js";
import { caPlain, caTokens } from "./chatplain.js";
import { cvKind, mnCry } from "./chatcover.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import { SERVICE } from "./service.generated.js";
import type { Conversation, InMessage, LiveInbox } from "./inboxlive.js";

export const KNOWN = CHAT_WORLD.team.known;
export interface KpText { ask: string[]; say: string; done: string }
export interface KpNotice { id: string; title: string; texts: Record<string, KpText>; by: string; /** on until this minute; 0 while it is off */ until: number; fixed: boolean; told: { conv: string; customer: string; lang: string }[] }
export interface KpRow { person: string; at: number; text: string; lang: string }

/** The customer's own language, or the same one without its region; "" when nothing was written for it. */
export const kpLang = (texts: Record<string, unknown>, lang: string): string => { const base = lang.split("-")[0]!; return lang in texts ? lang : base in texts ? base : ""; };
/** The first notice that is on and whose words are all in the message, or "". */
export function kpFits(list: readonly Pick<KpNotice, "id" | "texts" | "until">[], text: string, lang: string, at: number): string {
  for (const n of list) { const k = kpLang(n.texts, lang); if (n.until > at && k && n.texts[k]!.ask.some((a) => caMatch(a, caTokens(text, k), k) === 10000)) return n.id; }
  return "";
}
export function kpProblem(title: string, texts: Record<string, KpText>): "" | "empty" | "long" | "placeholder" | "harmful" {
  const xs = Object.values(texts), size = (s: string): number => [...s].length;
  if (!title.trim() || !xs.length || xs.some((x) => !x.ask.some((a) => caPlain(a)) || !x.say.trim() || !x.done.trim())) return "empty";
  if (xs.some((x) => x.ask.length > KNOWN.asks_max || size(x.say) > KNOWN.text_max || size(x.done) > KNOWN.text_max)) return "long";
  if (xs.some((x) => /\{/.test(x.say + x.done))) return "placeholder";
  return xs.some((x) => cvKind(x.say) || cvKind(x.done) || mnCry(x.say + " " + x.done)) ? "harmful" : "";
}
/** Words that many more customers use in the last hour than in the week before. The board shows them; they answer nobody. */
export function kpRush(rows: readonly KpRow[], at: number): { word: string; customers: number }[] {
  const frm = at - KNOWN.minutes, now = rows.filter((r) => r.at > frm && r.at <= at), before = rows.filter((r) => r.at > at - 7 * 1440 && r.at <= frm);
  if (before.length < KNOWN.history_min || !now.length) return [];
  const people = (rs: readonly KpRow[]): Map<string, Set<string>> => { const out = new Map<string, Set<string>>(); for (const r of rs) for (const w of caTokens(r.text, r.lang)) if ([...w].length > 1) (out.get(w) ?? out.set(w, new Set()).get(w)!).add(r.person); return out; };
  const a = people(now), b = people(before), na = new Set(now.map((r) => r.person)).size, nb = new Set(before.map((r) => r.person)).size, order = (x: string, y: string): number => { const p = [...x], q = [...y]; for (let i = 0; i < Math.min(p.length, q.length); i++) { const d = p[i]!.codePointAt(0)! - q[i]!.codePointAt(0)!; if (d) return d; } return p.length - q.length; };
  return [...a].map(([word, p]) => ({ word, customers: p.size })).filter((x) => x.customers >= KNOWN.customers_min && x.customers * nb > KNOWN.times_usual * (b.get(x.word)?.size ?? 0) * na)
    .sort((x, y) => y.customers - x.customers || order(x.word, y.word)).slice(0, KNOWN.rush_max);
}

/** What the team keeps on this device, on LynkChat's own inbox. */
export class KnownDesk {
  list: KpNotice[] = []; private n = 0;
  /** asksPerson: the business's own words for "a person, please" (ts/src/chatassist.ts). */
  constructor(private I: LiveInbox, private asksPerson: (text: string, lang: string) => boolean = () => false) {}
  /** One more language of the same subject joins it; a change of a notice that is on is refused. */
  save(o: { title: string; lang: string; ask: string[]; say: string; done: string }, who: string): { ok: boolean; why?: string; id?: string } {
    const r = this.I.agent(who)?.role; if (r !== "agent" && r !== "lead") return { ok: false, why: "role" };
    const old = this.list.find((x) => !x.fixed && caPlain(x.title) === caPlain(o.title)), text: KpText = { ask: o.ask.map((a) => a.trim()).filter((a) => caPlain(a)), say: o.say.trim(), done: o.done.trim() }, texts = { ...(old?.texts ?? {}), [o.lang]: text };
    const why = kpProblem(o.title, texts); if (why) return { ok: false, why };
    if (old?.until) return { ok: false, why: "state" };
    if (old) { old.texts = texts; old.by = who; return { ok: true, id: old.id }; }
    const id = `kp${++this.n}`; this.list.push({ id, title: o.title.trim(), texts, by: who, until: 0, fixed: false, told: [] }); return { ok: true, id };
  }
  start(id: string, who: string, hours: number, at: number): { ok: boolean; why?: string } {
    const x = this.list.find((n) => n.id === id), leads = this.I.agents.filter((a) => a.role === "lead" && !a.gone); if (!x || x.fixed || !(KNOWN.hours as readonly number[]).includes(hours)) return { ok: false, why: "state" };
    if (this.I.agent(who)?.role !== "lead") return { ok: false, why: "role" };
    if (x.by === who && leads.some((a) => a.id !== who)) return { ok: false, why: "own" };
    x.until = at + hours * 60; return { ok: true };
  }
  /** Any lead stops it at once; those it told are told nothing until it is fixed. */
  stop(id: string, who: string): { ok: boolean; why?: string } { const x = this.list.find((n) => n.id === id); if (this.I.agent(who)?.role !== "lead") return { ok: false, why: "role" }; if (!x?.until) return { ok: false, why: "state" }; x.until = 0; return { ok: true }; }
  /** A customer's message came in. True when it was answered. */
  heard(c: Conversation, m: InMessage): boolean {
    if (!(SERVICE.contact_centre && (SERVICE.answers_first.channels as readonly string[]).includes(c.channel)) || cvKind(m.text) || mnCry(m.text) || this.asksPerson(m.text, c.lang)) return false;
    const x = this.list.find((n) => n.id === kpFits(this.list, m.text, c.lang, m.at)); if (!x || x.told.some((t) => t.customer === c.customer)) return false;
    const lang = kpLang(x.texts, c.lang), r = this.I.assist(c.id, x.texts[lang]!.say, m.at, true); if (!r.ok) return false;
    x.told.push({ conv: c.id, customer: c.customer, lang }); return true;
  }
  /** It is fixed: each customer who got the message is told once, in the same chat; where a person has the chat now, that person tells them. */
  fix(id: string, who: string, at: number): { ok: boolean; why?: string; told?: number; left?: string[] } {
    const x = this.list.find((n) => n.id === id); if (this.I.agent(who)?.role !== "lead") return { ok: false, why: "role" }; if (!x || x.fixed || (!x.until && !x.told.length)) return { ok: false, why: "state" };
    x.fixed = true; x.until = 0; let told = 0; const left: string[] = [];
    for (const t of x.told) if (this.I.assist(t.conv, x.texts[t.lang]!.done, at, false).ok) told++; else left.push(t.conv);
    return { ok: true, told, left };
  }
  rush(at: number): { word: string; customers: number }[] {
    const on = this.list.filter((x) => x.until > at).flatMap((x) => Object.values(x.texts).flatMap((t) => t.ask.map(caPlain)));                             // what a notice answers already is not pointed out again
    return kpRush(this.I.messages.filter((m) => m.fromCustomer && m.at > at - 7 * 1440).map((m) => { const c = this.I.conv(m.conv)!; return { person: c.customer, at: m.at, text: m.text, lang: c.lang }; }), at).filter((r) => !on.some((a) => ` ${a} `.includes(` ${r.word} `)));
  }
}
