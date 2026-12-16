/** LynkChat's one inbox across channels (enterprise step 7a, requirement ENG-001; rules in catalog/service.v1.json inbox, read
 *  through ts/src/service.generated.ts): conversations on chat, email, the portal, phone, text and in-app; assignment; notes that
 *  only the organisation's people see; saved replies with placeholders; and the collision guard that holds a second answer until
 *  its writer confirms. LynkCRM's cases link to these conversations (ts/src/servicelive.ts) and read them only through here.
 *  Times are whole minutes since 1970 (UTC); a message's words stay in this engine and never go into an event. */
import { SERVICE } from "./service.generated.js";

const IN = SERVICE.inbox;
export type InChannel = (typeof SERVICE.channels)[number];
export type InKind = (typeof IN.message_kinds)[number];
export interface InRes { ok: boolean; why?: string; id?: string; held?: boolean }
export interface InMessage { id: string; conv: string; kind: InKind; author: string; fromCustomer: boolean; text: string; at: number; channel: InChannel }
export interface Conversation { id: string; channel: InChannel; customer: string; org: string; lang: string; assignee: string | null; subject: string; opened: number; last: number }
export interface SavedReply { id: string; title: string; text: string }

export class LiveInbox {
  convs: Conversation[] = [];
  messages: InMessage[] = [];
  saved: SavedReply[] = [];
  /** who opened or started answering each conversation, and when (the collision guard) */
  private seen = new Map<string, { person: string; at: number }[]>();
  private n = 0;
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }

  open(channel: InChannel, customer: string, org: string, lang: string, subject: string, at: number): InRes {
    if (!(SERVICE.channels as readonly string[]).includes(channel)) return { ok: false, why: "channel" };
    const id = this.id("cv");
    this.convs.push({ id, channel, customer, org, lang, assignee: null, subject, opened: at, last: at });
    return { ok: true, id };
  }
  conv(id: string): Conversation | undefined { return this.convs.find((c) => c.id === id); }
  assign(conv: string, person: string | null): InRes { const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" }; c.assignee = person; return { ok: true }; }

  /** The customer writes (on the conversation's channel or another one LynkOmni carries). */
  fromCustomer(conv: string, text: string, at: number, channel?: InChannel): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (!text.trim()) return { ok: false, why: "empty" };
    const id = this.id("m");
    this.messages.push({ id, conv, kind: "public", author: c.customer, fromCustomer: true, text, at, channel: channel ?? c.channel });
    c.last = at;
    return { ok: true, id };
  }
  /** Someone of the organisation opens the conversation or starts answering: the guard remembers it for collision_seconds. */
  look(conv: string, person: string, at: number): void {
    const list = (this.seen.get(conv) ?? []).filter((x) => x.person !== person && at - x.at < IN.collision_seconds / 60 + 1);
    list.push({ person, at }); this.seen.set(conv, list);
  }
  /** Others looking at the same conversation within the guard's time. */
  others(conv: string, person: string, at: number): string[] {
    return (this.seen.get(conv) ?? []).filter((x) => x.person !== person && (at - x.at) * 60 < IN.collision_seconds).map((x) => x.person);
  }
  /** An answer (public) or a note. A public answer while someone else is on the same conversation is held until confirm. */
  write(conv: string, person: string, kind: InKind, text: string, at: number, confirm = false): InRes {
    const c = this.conv(conv); if (!c) return { ok: false, why: "conversation" };
    if (!(IN.message_kinds as readonly string[]).includes(kind)) return { ok: false, why: "kind" };
    if (!text.trim()) return { ok: false, why: "empty" };
    if (/\{\w+\}/.test(text)) return { ok: false, why: "placeholder" };
    if (kind === "public" && !confirm && this.others(conv, person, at).length) return { ok: false, why: "someone_else", held: true };
    this.look(conv, person, at);
    const id = this.id("m");
    this.messages.push({ id, conv, kind, author: person, fromCustomer: false, text, at, channel: c.channel });
    c.last = at;
    return { ok: true, id };
  }
  /** What the organisation's people see: every message, notes marked. */
  staffView(conv: string): InMessage[] { return this.messages.filter((m) => m.conv === conv); }
  /** What the customer sees on any channel or the portal: never a note. */
  customerView(conv: string): InMessage[] { return this.messages.filter((m) => m.conv === conv && m.kind === "public"); }
  /** The first public answer from the organisation, if any. */
  firstAnswer(conv: string): number | null { const m = this.messages.find((x) => x.conv === conv && x.kind === "public" && !x.fromCustomer); return m ? m.at : null; }

  addSaved(title: string, text: string): InRes { if (!title.trim() || !text.trim()) return { ok: false, why: "empty" }; const id = this.id("sr"); this.saved.push({ id, title, text }); return { ok: true, id }; }
  /** A saved reply with its placeholders filled; refused while any placeholder is left. */
  fill(id: string, vars: Record<string, string>): { ok: boolean; why?: string; text?: string; missing?: string[] } {
    const s = this.saved.find((x) => x.id === id); if (!s) return { ok: false, why: "saved_reply" };
    const missing: string[] = [];
    const text = s.text.replace(/\{(\w+)\}/g, (m, k: string) => { const v = vars[k]; if (v === undefined || !v.trim()) { missing.push(k); return m; } return v; });
    return missing.length ? { ok: false, why: "placeholder", missing } : { ok: true, text };
  }
}
