/** Calls from a chat (CHAT 21 to 24 and 37; rules in catalog/chat-world.v1.json team): one call that goes on after the line drops, on any device
 *  and in any language, a picture both sides mark, and a time to be called back. Nothing of a call is recorded. Used by the business's page
 *  Calls (ts/src/cwcall.ts) and by a customer's own chats (ts/src/ownmore.ts). Times are whole minutes. */
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { CwPlan, CwRes } from "./chatreach.js";

const CALL_RULES = CHAT_WORLD.team;
export interface ChatCall { id: string; conv: string; people: Map<string, { device: string; lang: string; here: boolean }>; parts: { from: number; to: number | null }[]; pictures: Map<string, { by: string; n: number; line: string }[]>; brokeAt: number | null; ended: number | null }
export class CallDesk {
  calls = new Map<string, ChatCall>(); backs: { conv: string; at: number; done: boolean }[] = []; private n = 0;
  constructor(public plan: CwPlan) {}
  call(conv: string, kind: "call" | "video", people: readonly { id: string; device: string; lang: string }[], at: number): CwRes { if (!(CHAT_WORLD.plans[this.plan].calls as readonly string[]).includes(kind)) return { ok: false, why: "plan" }; if (people.length < 2) return { ok: false, why: "people" }; const id = `cl-${++this.n}`; this.calls.set(id, { id, conv, people: new Map(people.map((p) => [p.id, { device: p.device, lang: p.lang, here: true }])), parts: [{ from: at, to: null }], pictures: new Map(), brokeAt: null, ended: null }); return { ok: true, id }; }
  private live(id: string): ChatCall | null { const c = this.calls.get(id); return c && c.ended === null ? c : null; }
  /** Someone drops off: the call waits, and the pictures and drawings stay. */
  broke(id: string, who: string, at: number): void { const c = this.live(id), p = c?.people.get(who); if (!c || !p) return; p.here = false; if (c.brokeAt === null) { c.brokeAt = at; c.parts.at(-1)!.to = at; } }
  /** Back on any device and in any language: the same call goes on. After a long break it is a new call. */
  back(id: string, who: string, at: number, device?: string, lang?: string): CwRes { const c = this.live(id), p = c?.people.get(who); if (!c || !p) return { ok: false, why: "missing" }; if (c.brokeAt !== null && at - c.brokeAt > CALL_RULES.call_break_minutes) { c.ended = c.brokeAt; return { ok: false, why: "too_long" }; } p.here = true; if (device) p.device = device; if (lang) p.lang = lang; if (c.brokeAt !== null && [...c.people.values()].every((x) => x.here)) { c.brokeAt = null; c.parts.push({ from: at, to: null }); } return { ok: true }; }
  /** Drawings belong to a picture and are numbered on it, so they never land on another one, and one sent twice counts once. */
  draw(id: string, picture: string, by: string, n: number, line: string): CwRes { const c = this.live(id); if (!c || !c.people.has(by)) return { ok: false, why: "missing" }; const l = c.pictures.get(picture) ?? c.pictures.set(picture, []).get(picture)!; if (!l.some((x) => x.by === by && x.n === n)) l.push({ by, n, line }); return { ok: true }; }
  /** Someone joins the same call. */
  join(id: string, p: { id: string; device: string; lang: string }, at: number): CwRes { const c = this.live(id); if (!c) return { ok: false, why: "missing" }; if (!c.people.has(p.id)) { c.people.set(p.id, { device: p.device, lang: p.lang, here: true }); } return { ok: true }; }
  end(id: string, at: number): void { const c = this.live(id); if (!c) return; if (c.brokeAt === null) c.parts.at(-1)!.to = at; c.ended = c.brokeAt ?? at; }
  minutes(id: string, now: number): number { return this.calls.get(id)?.parts.reduce((s, p) => s + (p.to ?? now) - p.from, 0) ?? 0; }
  callBack(conv: string, when: number, at: number): CwRes { if (when <= at) return { ok: false, why: "time" }; this.backs.push({ conv, at: when, done: false }); return { ok: true }; }
}
