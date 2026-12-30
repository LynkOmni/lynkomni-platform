/** Shared chats about one thing (CHAT section 5, step 1; improvement 64; rules in catalog/chat-world.v1.json shared): up to 20 people
 *  around one order, booking, trip, repair, school trip or bill. People join by a link, each with their own yes, and leave in one tap.
 *  Someone who left sees nothing new; a link that was closed shows nothing at all, not even what the chat was about. It ends with the
 *  matter. A quick vote, who pays what, who brings what and one summary help it finish. Never for staff alone, never with adverts.
 *  Business and shared chats are protected on the way and when stored, and are not end-to-end encrypted. Times are whole minutes. */
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { CwPlan, CwRes } from "./chatreach.js";

const SHA = CHAT_WORLD.shared;
export type ShAbout = (typeof SHA.about)[number];
export interface ShPerson { id: string; name: string; staff: boolean; from: number; joined: number; until: number | null; left: number | null }
export interface ShLine { n: number; by: string; kind: "text" | "joined" | "left" | "vote" | "ended"; text: string; at: number }
export interface ShItem { id: string; by: string; sku: string; quantity: number; price: number }
export interface ShVote { id: string; by: string; question: string; options: string[]; votes: Map<string, number>; closed: boolean }
export interface SharedChat {
  id: string; about: ShAbout; record: string; opener: string; people: ShPerson[]; lines: ShLine[]; link: { code: string; ends: number } | null; asked: Set<string>;
  items: ShItem[]; currency: string; votes: ShVote[]; brings: { what: string; who: string | null }[]; paid: Map<string, number>; frozen: { person: string; owes: number }[] | null; ended: number | null;
}

export class LiveShared {
  chats = new Map<string, SharedChat>(); private n = 0;
  constructor(public plan: CwPlan = "free", private code: () => string = () => { this.n += 1; return `code-${this.n}`; }) {}
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  private here(c: SharedChat, who: string): ShPerson | undefined { return c.people.find((p) => p.id === who && p.left === null); }
  open(o: { about: ShAbout; record: string; by: string; name: string; staff?: boolean; currency?: string }, at: number): CwRes {
    if (!(SHA.about as readonly string[]).includes(o.about)) return { ok: false, why: "about" };
    if (!o.record.trim()) return { ok: false, why: "record" };                                             // always about one thing
    const max = CHAT_WORLD.plans[this.plan].shared_open; if (max !== null && [...this.chats.values()].filter((c) => c.ended === null).length >= max) return { ok: false, why: "plan" };
    const id = this.id("sh"), c: SharedChat = { id, about: o.about, record: o.record, opener: o.by, people: [], lines: [], link: null, asked: new Set(), items: [], currency: o.currency ?? "", votes: [], brings: [], paid: new Map(), frozen: null, ended: null };
    this.chats.set(id, c); this.enter(c, o.by, o.name, !!o.staff, at); return { ok: true, id };
  }
  private say(c: SharedChat, by: string, kind: ShLine["kind"], text: string, at: number): number { const n = c.lines.length; c.lines.push({ n, by, kind, text, at }); return n; }
  private enter(c: SharedChat, id: string, name: string, staff: boolean, at: number): void { const from = this.say(c, id, "joined", "", at); c.people.push({ id, name, staff, from, joined: at, until: null, left: null }); }
  /** Only someone in the chat makes the link; a new link ends the old one. */
  invite(chat: string, by: string, at: number): CwRes & { code?: string } {
    const c = this.chats.get(chat); if (!c || c.ended !== null || !this.here(c, by)) return { ok: false, why: "chat" };
    c.link = { code: this.code(), ends: at + SHA.invite_days * 1440 }; return { ok: true, code: c.link.code };
  }
  stopLink(chat: string, by: string): CwRes { const c = this.chats.get(chat); if (!c || !this.here(c, by)) return { ok: false, why: "chat" }; c.link = null; return { ok: true }; }
  /** What a link shows before joining: its kind and who opened it, or one same answer for every link that does not work. */
  peek(code: string, at: number): { about: ShAbout; from: string } | null { const c = this.byLink(code, at); return c ? { about: c.about, from: c.people[0]!.name } : null; }
  private byLink(code: string, at: number): SharedChat | undefined { return [...this.chats.values()].find((c) => c.ended === null && c.link?.code === code && at < c.link.ends); }
  /** A person joins with their own yes. A newcomer sees the chat from when they joined. */
  join(code: string, who: { id: string; name: string; staff?: boolean }, yes: boolean, at: number): CwRes {
    const c = this.byLink(code, at); if (!c) return { ok: false, why: "link" };
    if (!yes) return { ok: false, why: "yes" };
    if (this.here(c, who.id)) return { ok: true, id: c.id };
    const now = c.people.filter((p) => p.left === null); if (now.length >= SHA.max_people) return { ok: false, why: "full" };
    if (who.staff && now.every((p) => p.staff)) return { ok: false, why: "staff_only" };                  // never staff to staff
    this.enter(c, who.id, who.name, !!who.staff, at); return { ok: true, id: c.id };
  }
  /** One tap. What the person ordered goes with them only while nothing is agreed; afterwards they still owe their part. */
  leave(chat: string, who: string, at: number): CwRes {
    const c = this.chats.get(chat), p = c && this.here(c, who); if (!c || !p) return { ok: false, why: "chat" };
    p.until = this.say(c, who, "left", "", at); p.left = at; if (!c.frozen) c.items = c.items.filter((i) => i.by !== who);
    for (const b of c.brings) if (b.who === who) b.who = null;                                             // the others see that nobody brings it now
    return { ok: true };
  }
  write(chat: string, by: string, text: string, at: number): CwRes {
    const c = this.chats.get(chat); if (!c || !this.here(c, by)) return { ok: false, why: "chat" };
    if (c.ended !== null) return { ok: false, why: "ended" };
    if (!text.trim()) return { ok: false, why: "empty" };
    if (c.people.filter((p) => p.left === null).every((p) => p.staff)) return { ok: false, why: "staff_only" };
    this.say(c, by, "text", text, at); return { ok: true };
  }
  /** What one person sees: from when they joined until they left; for a stranger nothing, and the same nothing as for a chat that never was. */
  view(chat: string, who: string, at: number): ShLine[] {
    const c = this.chats.get(chat); if (!c || (c.ended !== null && at - c.ended > SHA.ended_read_days * 1440)) return [];
    const mine = c.people.filter((p) => p.id === who); return c.lines.filter((l) => mine.some((p) => l.n >= p.from && (p.until === null || l.n <= p.until)));
  }

  // ---- finishing the job ---------------------------------------------------------------------------------------------------------
  /** Each person orders their own; only they change it, until the order is agreed. */
  order(chat: string, by: string, sku: string, quantity: number, price: number): CwRes {
    const c = this.chats.get(chat); if (!c || c.ended !== null || !this.here(c, by)) return { ok: false, why: "chat" };
    if (c.frozen) return { ok: false, why: "agreed" };
    if (!Number.isInteger(quantity) || quantity < 0 || !Number.isInteger(price) || price < 0) return { ok: false, why: "number" };
    c.items = c.items.filter((i) => !(i.by === by && i.sku === sku)); if (quantity) c.items.push({ id: this.id("it"), by, sku, quantity, price }); return { ok: true };
  }
  /** The one order the shop gets: each thing once, with everybody's quantity added up. */
  basket(chat: string): { sku: string; quantity: number; total: number }[] {
    const by = new Map<string, { sku: string; quantity: number; total: number }>();
    for (const i of this.chats.get(chat)?.items ?? []) { const x = by.get(i.sku) ?? { sku: i.sku, quantity: 0, total: 0 }; x.quantity += i.quantity; x.total += i.quantity * i.price; by.set(i.sku, x); }
    return [...by.values()].sort((a, b) => (a.sku < b.sku ? -1 : 1));
  }
  /** Who pays what: each their own things, and a shared cost (delivery, a taxi) in equal parts that add up exactly. */
  owe(chat: string, shared = 0): { person: string; owes: number }[] {
    const c = this.chats.get(chat); if (!c) return []; if (c.frozen) return c.frozen;
    const ps = c.people.filter((p) => p.left === null && !p.staff).map((p) => p.id), base = ps.length ? Math.floor(shared / ps.length) : 0; let over = shared - base * ps.length;
    return ps.map((person) => ({ person, owes: c.items.filter((i) => i.by === person).reduce((s, i) => s + i.quantity * i.price, 0) + base + (over-- > 0 ? 1 : 0) }));
  }
  /** The order is agreed: from here nobody's part changes, whoever leaves. */
  agree(chat: string, by: string, shared = 0): CwRes { const c = this.chats.get(chat); if (!c || c.opener !== by || c.frozen || c.ended !== null) return { ok: false, why: "chat" }; if (!Number.isInteger(shared) || shared < 0) return { ok: false, why: "number" }; const o = this.owe(chat, shared); if (!o.some((x) => x.owes)) return { ok: false, why: "empty" }; c.frozen = o; return { ok: true }; }
  /** Only the payment partner's own confirmation counts, once for each of its references. */
  paid(chat: string, person: string, amount: number, partnerRef: string): CwRes {
    const c = this.chats.get(chat); if (!c?.frozen) return { ok: false, why: "chat" }; if (c.asked.has(partnerRef)) return { ok: true }; if (!Number.isInteger(amount) || amount <= 0) return { ok: false, why: "number" };
    const owes = c.frozen.find((x) => x.person === person)?.owes; if (owes === undefined) return { ok: false, why: "person" };
    c.asked.add(partnerRef); c.paid.set(person, (c.paid.get(person) ?? 0) + amount); return { ok: true };
  }
  stillOwed(chat: string): { person: string; owes: number }[] { const c = this.chats.get(chat); return (c?.frozen ?? []).map((x) => ({ person: x.person, owes: x.owes - (c!.paid.get(x.person) ?? 0) })).filter((x) => x.owes !== 0); }
  ask(chat: string, by: string, question: string, options: string[], at: number): CwRes {
    const c = this.chats.get(chat); if (!c || c.ended !== null || !this.here(c, by)) return { ok: false, why: "chat" };
    const os = options.map((o) => o.trim()).filter(Boolean); if (!question.trim() || os.length < 2 || os.length > SHA.options_max || new Set(os).size !== os.length) return { ok: false, why: "options" };
    const id = this.id("vt"); c.votes.push({ id, by, question: question.trim(), options: os, votes: new Map(), closed: false }); this.say(c, by, "vote", question.trim(), at); return { ok: true, id };
  }
  vote(chat: string, vote: string, who: string, option: number): CwRes { const c = this.chats.get(chat), v = c?.votes.find((x) => x.id === vote); if (!c || !v || v.closed || c.ended !== null || !this.here(c, who)) return { ok: false, why: "chat" }; if (!v.options[option]) return { ok: false, why: "options" }; v.votes.set(who, option); return { ok: true }; }
  /** The person who asked ends the vote; the answers stay as they are. */
  closeVote(chat: string, vote: string, by: string): CwRes { const c = this.chats.get(chat), v = c?.votes.find((x) => x.id === vote); if (!c || !v || v.closed || v.by !== by || !this.here(c, by)) return { ok: false, why: "chat" }; v.closed = true; return { ok: true }; }
  /** The counts, and the winner; null on a tie, which people settle themselves. Someone who left no longer counts. */
  result(chat: string, vote: string): { counts: number[]; winner: number | null } {
    const c = this.chats.get(chat)!, v = c.votes.find((x) => x.id === vote)!, counts = v.options.map(() => 0); for (const [who, o] of v.votes) if (this.here(c, who)) counts[o]!++;
    const top = Math.max(...counts), first = counts.indexOf(top); return { counts, winner: top > 0 && counts.lastIndexOf(top) === first ? first : null };
  }
  bring(chat: string, what: string, who: string | null): CwRes { const c = this.chats.get(chat); if (!c || c.ended !== null || (who && !this.here(c, who))) return { ok: false, why: "chat" }; const b = c.brings.find((x) => x.what === what); if (b) { if (b.who && who && b.who !== who) return { ok: false, why: "taken" }; b.who = who; } else c.brings.push({ what, who }); return { ok: true }; }
  /** The matter is done: the link closes, nobody writes any more, and people read it for a while. Money still owed is never forgotten by ending. */
  end(chat: string, by: string, at: number): CwRes & { summary?: ShSummary } {
    const c = this.chats.get(chat); if (!c || c.opener !== by || c.ended !== null) return { ok: false, why: "chat" };
    if (this.stillOwed(chat).length) return { ok: false, why: "money" };
    c.link = null; this.say(c, by, "ended", "", at); c.ended = at; return { ok: true, summary: this.summary(chat) };
  }
  summary(chat: string): ShSummary { const c = this.chats.get(chat)!; return { about: c.about, people: c.people.filter((p) => p.left === null).length, basket: this.basket(chat), votes: c.votes.map((v) => { const w = this.result(chat, v.id).winner; return { question: v.question, chosen: w === null ? null : v.options[w]! }; }), missing: c.brings.filter((b) => !b.who).map((b) => b.what), owed: this.stillOwed(chat) }; }
}
export interface ShSummary { about: ShAbout; people: number; basket: { sku: string; quantity: number; total: number }[]; votes: { question: string; chosen: string | null }[]; missing: string[]; owed: { person: string; owes: number }[] }
