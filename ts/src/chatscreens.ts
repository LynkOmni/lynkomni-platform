/** LynkChat on every screen (catalog/chat-world.v1.json 65 and screens): the same conversation on a watch, in a car, on a TV, a kiosk, a tablet
 *  and a computer. cgSee says what a screen may show and read out; CgVoice turns speech into an answer that is read back before it goes;
 *  CgVisit wipes a shared screen after each visit. Engine only: the page is ts/src/cwscreens.ts. */
import { CHAT } from "./chat.generated.js";
import { mask } from "./chat.js";
import { CHAT_WORLD } from "./chatworld.generated.js";

const CG = CHAT_WORLD.screens;
export type CgScreen = "watch" | "car" | "tv" | "kiosk" | "tablet" | "computer";
export const CG_SCREENS: readonly CgScreen[] = ["car", "computer", "kiosk", "tablet", "tv", "watch"];
export interface CgMsg { who: string; text: string; fresh: boolean; mine?: boolean; /** Something to pay, a place, an agreement: never settled on a small, shared or moving screen. */ act?: boolean }
export interface CgSeen { shown: { who: string; text: string; mine: boolean }[]; aloud: { who: string; text: string }[]; count: number; quick: number; voice: boolean; /** Something here waits for the person's own phone or computer. */ phone: boolean }
const cgCut = (t: string, most: number): string => { const c = [...t]; return c.length <= most ? t : `${c.slice(0, most - 1).join("").trimEnd()}…`; };
/** `strict` is a business whose chats need stricter rules (a clinic, a bank, a school): only its count leaves the full screens. `visit` is the kiosk's own visitor. */
export function cgSee(screen: CgScreen, msgs: readonly CgMsg[], o: { strict?: boolean; visit?: boolean } = {}): CgSeen {
  const r = CG[screen], fresh = msgs.filter((m) => m.fresh && !m.mine), clean = (m: CgMsg): string => mask(CHAT, m.text).text, small = screen === "watch" || screen === "car", hide = (o.strict && small) || (r.shared && !(screen === "kiosk" && o.visit)), from = small ? fresh : msgs;
  const last = hide || !r.words ? [] : from.slice(-r.messages), aloud = screen === "car" && !hide ? fresh.slice(-r.messages) : [];
  return { shown: last.map((m) => ({ who: m.who, text: cgCut(clean(m), r.words), mine: !!m.mine })), aloud: aloud.map((m) => ({ who: m.who, text: clean(m) })), count: fresh.length, quick: fresh.length && !hide ? r.quick : 0, voice: r.voice && !hide, phone: !r.act && (hide ? false : from.some((m) => m.act && (small ? m.fresh : true))) };
}
export type CgAt = "listen" | "back" | "sent" | "kept";
/** An answer by voice: heard, read back, and sent only on a yes. What is not clear twice is kept for later, so nobody argues with a machine while driving. */
export class CgVoice {
  at: CgAt = "listen"; text = ""; unclear = 0;
  hear(said: string): CgAt { if (this.at === "sent" || this.at === "kept") return this.at; const t = said.replace(/\s+/g, " ").trim(); if (!t || t.length > CG.voice_chars || mask(CHAT, t).found.length) { this.unclear += 1; this.text = ""; this.at = this.unclear >= CG.unclear_most ? "kept" : "listen"; } else { this.text = t; this.at = "back"; } return this.at; }
  /** true sends the words that were read back, once; false listens again. */
  answer(yes: boolean): string | null { if (this.at !== "back") return null; if (!yes) { this.at = "listen"; this.text = ""; return null; } this.at = "sent"; return this.text; }
}
/** One visitor at a shared screen. It ends by itself when nobody touches it, and then nothing of the visit is left. */
export class CgVisit {
  msgs: CgMsg[] = []; private last: number; open = true;
  constructor(now: number) { this.last = now; }
  touch(now: number): boolean { if (this.tick(now)) this.last = now; return this.open; }
  add(m: CgMsg, now: number): boolean { if (!this.touch(now)) return false; this.msgs.push(m); return true; }
  tick(now: number): boolean { if (this.open && now - this.last >= CG.visit_idle_seconds) this.end(); return this.open; }
  end(): void { this.open = false; this.msgs = []; }
}
