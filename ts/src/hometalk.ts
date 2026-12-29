/** A tenant and the office writing to each other about a home or one repair (build section 9B), in the shared chat part and by the chat
 *  register's rules: customer and business only, card numbers and codes hidden before anything is kept, and the five states, of which the
 *  device writes only queued and sent. Each tenant has their own conversation for each home and each repair: people who share a home
 *  never read each other's. Works for the tenant's phone and for the office's page; no event or record here carries anybody's words. */
import type { ChatRegister } from "./chat.js";
import { prepareSend, threadHtml } from "./chatview.js";
import type { ChatLook, ChatMsg } from "./chatview.js";
import type { LetRes, LiveProperty } from "./propertylive.js";
import type { LiveUpkeep } from "./propertycare.js";
import { PROPERTY } from "./property.generated.js";

export interface HtThread { id: string; lease: string; person: string; job: string | null; msgs: ChatMsg[]; /** Messages from the other side not read yet. */ office_unread: number; tenant_unread: number }
export const HOME_TALK_MOST = 1000;
const homeTalkNo = (why: string): LetRes => ({ ok: false, why });

export class HomeTalk {
  threads: HtThread[] = []; private n = 0;
  constructor(public h: LiveProperty, public care: LiveUpkeep, private now: () => number, private reg: ChatRegister) {}
  private mine(person: string, lease: string): boolean { const l = this.h.lease(lease); return !!l && !!l.ok && l.tenants.includes(person); }
  thread(person: string, lease: string, job: string | null = null): HtThread | undefined { return this.threads.find((t) => t.person === person && t.lease === lease && t.job === job); }
  /** The conversation is made with its first message, never by looking. */
  write(person: string, lease: string, job: string | null, draft: string, t: ChatLook["t"], online: boolean, masked = false): LetRes & { found?: string[] } {
    if (!this.mine(person, lease) || (job && !this.care.tenantJobs(person).some((j) => j.id === job))) return homeTalkNo("not_allowed"); const r = this.checked(draft, t, masked); if (!r.text) return { ok: false, why: r.found.length ? "masked" : "what", found: r.found };
    let x = this.thread(person, lease, job); if (!x) { x = { id: `ht${++this.n}`, lease, person, job, msgs: [], office_unread: 0, tenant_unread: 0 }; this.threads.push(x); } this.put(x, "customer", r.text, online); if (online) x.office_unread += 1; return { ok: true, id: x.id };
  }
  answer(by: string, id: string, draft: string, t: ChatLook["t"], online: boolean, masked = false): LetRes & { found?: string[] } {
    const x = this.threads.find((y) => y.id === id), s = this.h.staff.find((y) => y.id === by); if (!s || !this.h.can(by, PROPERTY.upkeep.set)) return homeTalkNo("not_allowed"); if (!x) return homeTalkNo("nothing_waiting"); const r = this.checked(draft, t, masked); if (!r.text) return { ok: false, why: r.found.length ? "masked" : "what", found: r.found };
    this.put(x, "business", r.text, online, s.name); if (online) x.tenant_unread += 1; return { ok: true };
  }
  private checked(draft: string, t: ChatLook["t"], masked: boolean): { text: string; found: string[] } { const r = prepareSend(this.reg, t, [...draft].slice(0, HOME_TALK_MOST).join("")); return r.found.length && !masked ? { text: "", found: r.found } : r; }
  private put(x: HtThread, author: "customer" | "business", text: string, online: boolean, name = ""): void { const at = this.now(); x.msgs.push({ id: `m${++this.n}`, author, out: author === "customer", text, at, state: online ? "sent" : "queued", times: { written: at, ...(online ? { sent: at } : {}) }, ...(name ? { from: { name } } : {}) }); }
  /** With internet, what waits goes out and the cloud takes what was sent. True when something changed. */
  tick(online: boolean): boolean { if (!online) return false; let moved = false; for (const x of this.threads) for (const m of x.msgs) { if (m.state === "queued") { m.state = "sent"; if (m.author === "customer") x.office_unread += 1; else x.tenant_unread += 1; moved = true; } else if (m.state === "sent") { m.state = "accepted"; moved = true; } } return moved; }
  read(id: string, side: "tenant" | "office"): void { const x = this.threads.find((y) => y.id === id); if (!x) return; const his = side === "tenant" ? "business" : "customer"; for (const m of x.msgs) if (m.author === his && m.state === "accepted") m.state = "confirmed"; if (side === "tenant") x.tenant_unread = 0; else x.office_unread = 0; }
  /** For the office: only the conversations of one place, those waiting for an answer first. */
  forOffice(by: string, place: string): HtThread[] { return !this.h.can(by, PROPERTY.upkeep.set) ? [] : this.threads.filter((x) => this.h.placeOf(this.h.lease(x.lease)!).id === place).sort((a, b) => Number(b.office_unread > 0) - Number(a.office_unread > 0) || (b.msgs.at(-1)?.at ?? 0) - (a.msgs.at(-1)?.at ?? 0)); }
  private mineOf(side: "tenant" | "office", m: ChatMsg): boolean { return (side === "tenant") === (m.author === "customer"); }
  /** One conversation, seen from one side. There is no voice here and no file: a photo goes with the report. */
  html(L: ChatLook, x: HtThread | undefined, side: "tenant" | "office", o: { title: string; draft: string; warning: readonly string[]; online: boolean; act: string }): string {
    const msgs = (x?.msgs ?? []).map((m) => ({ ...m, ...(this.mineOf(side, m) ? { noteHtml: L.chip(m.state) } : {}), out: side === "tenant" ? m.author === "customer" : m.author === "business" })), queued = msgs.filter((m) => m.out && m.state === "queued").length;
    return threadHtml(this.reg, L, { id: x?.id ?? "new", kind: "customer_business", title: o.title, side: "internal", local: true, act: o.act, reader: side === "tenant" ? "customer" : "business", teamView: side === "office", online: o.online, queued, msgs, draft: o.draft, draftHint: L.t("ch_hint_message"), warning: o.warning });
  }
}
