/** A person's own chats (CHAT 31, 33 and 54; catalog/chat-world.v1.json deal.own): search, folders, labels, quick words, and a lock. All of it
 *  is the person's own and stays with them; no business is told. Search finds words, words that begin the same, a month, a year and a kind of
 *  message, in the reader's language and time zone; it says nothing of a meaning beyond the words. Times are whole minutes since 1970 (UTC). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { caTokens } from "./chatassist.js";
import type { CwRes } from "./chatreach.js";

const OW = CHAT_WORLD.deal.own;
export type OwnWord = (typeof OW.quick_words)[number];
export interface OwnMsg { id: string; conv: string; text: string; at: number; /** photo, voice, bill … as the chat keeps it */ kind: string }
export interface OwnHit { msg: OwnMsg; share: number }

/** The twelve months as the reader writes them, long and short. */
function owMonths(lang: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const month of ["short", "long"] as const) for (const day of [undefined, "numeric"] as const) { const f = new Intl.DateTimeFormat(lang, { month, ...(day ? { day } : {}), timeZone: "UTC" }); for (let m = 0; m < 12; m++) for (const p of f.formatToParts(Date.UTC(2026, m, 1))) if (p.type === "month") for (const x of caTokens(p.value, lang)) if (!/^\d+$/.test(x)) out.set(x, m + 1); }
  return out;
}
const owSame = (a: string, b: string): boolean => { if (a === b) return true; const n = OW.same_start; return a.length >= n && b.length >= n && (a.startsWith(b) || b.startsWith(a)); };
export interface OwAsk { words: string[]; kind: string; month: number; year: number }
/** What was typed, taken apart: a kind of message, a month and a year in the reader's own words, and the words that are left. */
export function owAsk(query: string, lang: string, kinds: Readonly<Record<string, string>> = {}): OwAsk {
  const months = owMonths(lang); let left = [...caTokens(query, lang)], kind = "", month = 0, year = 0;
  for (const [k, w] of Object.entries(kinds)) { const ws = [...caTokens(w, lang)]; if (ws.length && ws.every((x) => left.some((y) => owSame(x, y)))) { kind = k; left = left.filter((y) => !ws.some((x) => owSame(x, y))); break; } }
  left = left.filter((x) => { const m = months.get(x); if (m && !month) { month = m; return false; } if (/^20\d\d$/.test(x) && !year) { year = Number(x); return false; } return true; });
  return { words: left, kind, month, year };
}
/** kinds: the reader's words for each kind of message ("photo", "voice message"). A month, a year and a kind must fit; of the other words, the messages with most of them come first, then the newest. */
export function findInChats(msgs: readonly OwnMsg[], query: string, lang: string, zone: string, kinds: Readonly<Record<string, string>> = {}): OwnHit[] {
  const { words: left, kind, month, year } = owAsk(query, lang, kinds);
  if (!left.length && !kind && !month && !year) return [];
  const f = new Intl.DateTimeFormat("en", { timeZone: zone, year: "numeric", month: "numeric" }), out: OwnHit[] = [];
  for (const msg of msgs) {
    if (kind && msg.kind !== kind) continue;
    if (month || year) { const p = f.formatToParts(msg.at * 60_000), v = (t: string): number => Number(p.find((x) => x.type === t)!.value); if ((month && v("month") !== month) || (year && v("year") !== year)) continue; }
    const has = [...caTokens(msg.text, lang)], n = left.filter((x) => has.some((y) => owSame(x, y))).length; if (left.length && n * 2 < left.length) continue;      // at least half of the words
    out.push({ msg, share: left.length ? Math.floor(n * 10_000 / left.length) : 10_000 });
  }
  return out.sort((a, b) => b.share - a.share || b.msg.at - a.msg.at).slice(0, OW.find_max);
}

export class OwnChats {
  folders = new Map<string, Set<string>>(); labels = new Map<string, Set<string>>(); words = new Map<string, OwnWord>(); /** every preview hidden on this device */ quiet = false;
  private locked = new Map<string, number>(); private hidden = new Set<string>();
  /** Puts a chat in a folder or under a label, made on first use; the same again takes it out, and an empty one goes. */
  put(where: "folders" | "labels", name: string, conv: string): CwRes {
    const all = this[where], n = name.trim(); if (!n) return { ok: false, why: "empty" }; if ([...n].length > OW.name_max) return { ok: false, why: "long" };
    const key = [...all.keys()].find((k) => k.toLowerCase() === n.toLowerCase()) ?? n, had = all.get(key);
    if (!had && all.size >= (where === "folders" ? OW.folders_max : OW.labels_max)) return { ok: false, why: "full" };
    if (had?.has(conv)) { had.delete(conv); if (!had.size) all.delete(key); return { ok: true }; }
    if (where === "folders") for (const [k, s] of [...all]) if (k !== key && s.delete(conv) && !s.size) all.delete(k);                                    // one folder for a chat, many labels
    (had ?? all.set(key, new Set()).get(key)!).add(conv); return { ok: true, id: key };
  }
  of(where: "folders" | "labels", conv: string): string[] { return [...this[where]].filter(([, s]) => s.has(conv)).map(([k]) => k); }
  /** One quick word for a message; the same again takes it back. It is never a yes to anything. */
  quick(msg: string, w: OwnWord): CwRes { if (!OW.quick_words.includes(w)) return { ok: false, why: "choice" }; if (this.words.get(msg) === w) this.words.delete(msg); else this.words.set(msg, w); return { ok: true }; }

  // ---- lock and hide -------------------------------------------------------------------------------------------------------------
  lock(conv: string, hide = false): void { this.locked.set(conv, 0); if (hide) this.hidden.add(conv); else this.hidden.delete(conv); }
  /** passed is the answer of the person's own check (PIN or passkey), never of this part. It opens for a few minutes. */
  open(conv: string, passed: boolean, at: number): CwRes { if (!this.locked.has(conv)) return { ok: false, why: "missing" }; if (!passed) return { ok: false, why: "check" }; this.locked.set(conv, at + OW.unlock_minutes); return { ok: true }; }
  /** Taking the lock off needs the chat to be open. */
  free(conv: string, at: number): CwRes { if (!this.locked.has(conv)) return { ok: false, why: "missing" }; if (!this.may(conv, at)) return { ok: false, why: "check" }; this.locked.delete(conv); this.hidden.delete(conv); return { ok: true }; }
  /** The person leaves the app or locks the phone: every open chat closes at once. */
  leave(): void { for (const k of this.locked.keys()) this.locked.set(k, 0); }
  isLocked(conv: string): boolean { return this.locked.has(conv); }
  may(conv: string, at: number): boolean { const t = this.locked.get(conv); return t === undefined || at < t; }
  /** What the list and a notice may show: all of it, only that something came, or nothing at all. */
  shows(conv: string, at: number): "all" | "covered" | "nothing" { if (this.may(conv, at)) return this.quiet ? "covered" : "all"; return this.hidden.has(conv) ? "nothing" : "covered"; }
  /** Search over what the person may see now. */
  find(msgs: readonly OwnMsg[], query: string, lang: string, zone: string, at: number, kinds: Readonly<Record<string, string>> = {}): OwnHit[] { return findInChats(msgs.filter((m) => this.may(m.conv, at)), query, lang, zone, kinds); }
}
