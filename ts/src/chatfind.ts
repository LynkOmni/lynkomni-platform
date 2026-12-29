/** The team's search over all of a business's chats (core/chat_find.py is the reference; rules in catalog/chat-world.v1.json team.find). Someone who
 *  no longer works there finds nothing, and what was searched is kept nowhere. */
import { CA_PAIRS } from "./chatplain.js";
import { caTokens } from "./chatassist.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { LiveInbox } from "./inboxlive.js";

const CF = CHAT_WORLD.team.find;
export interface CfRow { conv: string; msg: string; /** minutes on the business's own clock */ at: number; text: string; who: string; channel: string; state: string }
export interface CfAsk { words: readonly string[]; month: number; year: number; channel: string; state: string; lang: string }
export interface CfHit { conv: string; msg: string; at: number; /** messages that fit */ n: number; /** how many of the words are in the message itself */ inside: number }

/** A whole word, the start of one, or a shorter form of what was typed ("shoes" finds "shoe"). */
export function cfFits(asked: string, word: string, pairs: boolean): boolean {
  if (asked === word) return true; if ([...asked].length < CF.begin) return pairs && word.includes(asked);
  return !pairs && (word.startsWith(asked) || ([...word].length >= CHAT_WORLD.deal.own.same_start && asked.startsWith(word)));
}
/** One hit for each chat, at the message that fits best: most of the words in the message itself, then the newest. */
export function findChats(rows: readonly CfRow[], ask: CfAsk): CfHit[] {
  if (!(ask.words.length || ask.month || ask.year || ask.channel || ask.state)) return [];
  const pairs = CA_PAIRS.test(ask.lang), best = new Map<string, CfHit>();
  for (const r of rows) {
    if ((ask.channel && r.channel !== ask.channel) || (ask.state && r.state !== ask.state)) continue;
    if (ask.month || ask.year) { const d = new Date(Math.floor(r.at / 1440) * 86_400_000); if ((ask.month && d.getUTCMonth() + 1 !== ask.month) || (ask.year && d.getUTCFullYear() !== ask.year)) continue; }
    const text = ask.words.length ? [...caTokens(r.text, ask.lang)] : [], ins = ask.words.map((w) => text.some((x) => cfFits(w, x, pairs)));
    if (!ins.every(Boolean)) { const who = [...caTokens(r.who, ask.lang)]; if (!ask.words.every((w, i) => ins[i] || who.some((x) => cfFits(w, x, pairs)))) continue; }
    const had = best.get(r.conv), hit: CfHit = { conv: r.conv, msg: r.msg, at: r.at, n: (had?.n ?? 0) + 1, inside: ins.filter(Boolean).length };
    best.set(r.conv, had && (had.inside > hit.inside || (had.inside === hit.inside && had.at > hit.at)) ? { ...had, n: hit.n } : hit);
  }
  return [...best.values()].sort((a, b) => b.inside - a.inside || b.at - a.at || (a.conv < b.conv ? -1 : 1));
}
/** The same over the team inbox on this device, notes of the team too. name gives a customer's name as the team sees it. */
export function findInInbox(I: LiveInbox, person: string, ask: CfAsk, name: (org: string) => string): CfHit[] {
  const a = I.agent(person); if (!a || a.gone) return [];
  const k = I.calendars[0]!, local = (at: number): number => { let o = k.offset; for (const x of k.changes ?? []) if (at >= x.from) o = x.offset; return at + o; };
  return findChats(I.convs.flatMap((c) => I.staffView(c.id).map((m): CfRow => ({ conv: c.id, msg: m.id, at: local(m.at), text: m.text, who: `${name(c.org)} ${c.subject}`, channel: c.channel, state: c.state }))), ask);
}
