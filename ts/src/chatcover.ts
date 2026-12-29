/** Hurtful messages are covered for the team until the reader opens them (core/chat_cover.py is the reference; rules in
 *  catalog/chat-world.v1.json team.cover), and the customer is reminded politely, told what comes next, and paused for a short time when it
 *  goes on. LynkChat and LynkSupport use the same rules. Nothing is deleted, and only a person ends chats with a customer. */
import { CA_PAIRS, caPlain } from "./chatplain.js";
import { COVER } from "./cover.generated.js";
import { noticeHtml } from "./errorbox.js";

const CVR = COVER;
export type CvKind = (typeof CVR.kinds)[number];
const CVR_TERMS = COVER.terms as unknown as Record<string, readonly string[]>, CVR_OWN = Object.entries(CVR.words) as [string, readonly string[]][];
const CVR_LISTS = CVR.kinds.map((k) => [k, [...CVR_TERMS[k]!.filter((w) => !(CVR.leave_out as readonly string[]).includes(w)), ...(k === "abuse" ? CVR_OWN.flatMap(([, ws]) => ws) : [])].map(caPlain)] as const);
const CVR_JOINED = CVR_OWN.filter(([l]) => CA_PAIRS.test(l)).flatMap(([, ws]) => ws.map((w) => caPlain(w).replace(/ /g, "")));   // written without spaces: looked for anywhere
const CVR_SELF = CVR_TERMS[CVR.not_covered]!.map(caPlain);
const cvHas = (p: string, words: readonly string[]): boolean => words.some((w) => ` ${p} `.includes(` ${w} `));

/** The business's own list: each once, as it is compared; why is "" when it can be kept. */
export function cvOwn(words: readonly string[]): { words: string[]; why: "" | "many" | "length" } {
  const out: string[] = [...new Set(words.map((w) => caPlain(w)).filter(Boolean))], [low, high] = CVR.own_chars;
  return { words: out, why: out.length > CVR.own_max ? "many" : out.some((w) => [...w].length < low || [...w].length > high) ? "length" : "" };
}
/** The kind of hurtful words a customer's message may hold, or "". Whole words only. */
export function cvKind(text: string, own: readonly string[] = []): CvKind | "" {
  const p = caPlain(text); if (cvHas(p, CVR_SELF)) return "";
  for (const [k, ws] of CVR_LISTS) if (cvHas(p, ws)) return k;
  const tight = p.replace(/ /g, "");
  return CVR_JOINED.some((w) => tight.includes(w)) || cvHas(p, cvOwn(own).words) ? "abuse" : "";
}


// ---- reminders to the customer, and the pause ---------------------------------------------------------------------------------------------
export const MANNERS = CVR.manners;
export type MnStep = "remind" | "last" | "pause" | "polite" | "lead";
export interface MnState { hits: { msg: string; at: number }[]; until: number; ended: boolean; asked: boolean }
export interface MnRule { warnings: number; pause: number; /** Can this chat be paused at all? */ may: boolean }
export const mnNew = (): MnState => ({ hits: [], until: 0, ended: false, asked: false });
/** Words that may be about harming oneself: always let through, never covered, never reminded. */
export const mnCry = (text: string): boolean => cvHas(caPlain(text), CVR_SELF);
/** What the customer is told about a hurtful message written at this minute, or "" when nothing new is said. */
export function mnStep(st: MnState, msg: string, at: number, r: MnRule): MnStep | "" {
  if (st.ended || st.hits.some((h) => h.msg === msg)) return "";
  st.hits = st.hits.filter((h) => at - h.at <= MANNERS.clean_days * 1440); if (st.hits.length && at <= st.hits.at(-1)!.at) return "";
  st.hits.push({ msg, at }); const n = st.hits.length;
  if (!r.may) return n <= r.warnings ? "polite" : "lead";
  if (n > r.warnings) { st.until = at + r.pause; return "pause"; }
  return n === r.warnings && r.warnings > 1 ? "last" : "remind";
}
export const mnMay = (st: MnState, at: number, text = ""): "" | "paused" | "ended" => (mnCry(text) ? "" : st.ended ? "ended" : at < st.until ? "paused" : "");
/** A person says the message was not hurtful: its reminder is taken back and the chat is open. True when there was one. */
export function mnMistake(st: MnState, msg: string): boolean { const n = st.hits.length; st.hits = st.hits.filter((h) => h.msg !== msg); if (st.hits.length === n) return false; st.until = 0; st.asked = false; return true; }
/** The chat's own line for a step (catalog/chat.v1.json identity.lines): both sides read the same one, each in their own language. */
export const MN_LINE: Readonly<Record<MnStep | "sorry" | "ended", string>> = { remind: "remind", last: "last_reminder", pause: "paused", polite: "polite", lead: "lead_takes_over", sorry: "reminder_mistake", ended: "team_ended" };

type MnT = (k: string, v?: Record<string, string | number>) => string;
/** On the customer's own device, before sending: words that may hurt are asked about once. "Change it" goes back to the words. */
export const mnAskHtml = (t: MnT, act: string): string => noticeHtml(t, { level: "warning", cls: "ch-warn", text: t("ch_rude_ask"), fix: { label: t("ch_edit_first"), act: `${act}:edit` }, also: [{ label: t("ch_rude_send"), act: `${act}:sendany` }] });
/** Under the chat for a customer who was reminded: "This was a mistake", and that a person looks once it was said. */
export function mnMineHtml(t: MnT, st: MnState | undefined, act: string, /** the page's own buttons */ btn = (a: string, word: string): string => `<div class="acl-acts"><button type="button" class="secondary" data-act="${a}">${word}</button></div>`): string {
  if (!st || (!st.hits.length && !st.ended)) return "";
  return st.asked ? `<p class="ch-note" role="status">${t("ch_rude_asked")}</p>` : btn(`${act}:mistake`, t("ch_rude_mistake"));
}

// ---- what one device of the team keeps -------------------------------------------------------------------------------------------------------
export interface CvLine { conv: string; /** the message it stands under */ after: string; at: number; step: keyof typeof MN_LINE; n: number; until: number }
export interface CvChat { id: string; customer: string; channel: string }
export class CoverDesk {
  own: string[] = []; auto = true; warnings: number = MANNERS.warnings[0]; pause: number = MANNERS.pause_minutes[0]; lines: CvLine[] = [];
  private off = new Set<string>(); private seen = new Set<string>(); private fine = new Set<string>(); private states = new Map<string, MnState>(); private threats = new Map<string, string>();
  on(person: string): boolean { return !this.off.has(person); }
  set(person: string, on: boolean): void { if (on) this.off.delete(person); else this.off.add(person); }
  show(person: string, msg: string, open: boolean): void { const k = `${person}:${msg}`; if (open) this.seen.add(k); else this.seen.delete(k); }
  keep(lines: string): string { const r = cvOwn(lines.split("\n")); if (!r.why) this.own = r.words; return r.why; }
  /** The kind of hurtful words, for everyone here; "" once a person said that it is not hurtful. texts: the words and their translation. */
  kind(msg: string, ...texts: string[]): CvKind | "" { let k: CvKind | "" = ""; if (!this.fine.has(msg)) for (const x of texts) k ||= cvKind(x, this.own); return k; }
  look(person: string, msg: string, ...texts: string[]): { kind: CvKind | ""; covered: boolean } { const kind = this.on(person) ? this.kind(msg, ...texts) : ""; return { kind, covered: !!kind && !this.seen.has(`${person}:${msg}`) }; }
  state(customer: string): MnState { return this.states.get(customer) ?? this.states.set(customer, mnNew()).get(customer)!; }
  has(customer: string): MnState | undefined { return this.states.get(customer); }
  private pauses(c: CvChat): boolean { return (MANNERS.pause_channels as readonly string[]).includes(c.channel); }
  /** Before a customer's message comes in: "" or why it waits on their own device. */
  may(c: CvChat, text: string, at: number): "" | "paused" | "ended" { return this.pauses(c) ? mnMay(this.state(c.customer), at, text) : ""; }
  private say(c: CvChat, after: string, at: number, step: CvLine["step"], until = 0): void { this.lines.push({ conv: c.id, after, at, step, n: this.pause, until }); }
  /** A customer's message came in; by is set when a person of the team asks for the reminder. Says what the customer is told. */
  heard(c: CvChat, m: { id: string; text: string; at: number }, by = "", now = m.at): MnStep | "" {
    const kind = this.kind(m.id, m.text); if (kind === "threat") this.threats.set(c.id, m.id);
    if (mnCry(m.text) || !(by || (kind && this.auto))) return "";
    const step = mnStep(this.state(c.customer), m.id, now, { warnings: this.warnings, pause: this.pause, may: this.pauses(c) }); if (step) this.say(c, m.id, now, step, this.state(c.customer).until);
    return step;
  }
  /** Not hurtful after all: open for everyone here, and a reminder that was sent is taken back with an apology. */
  wrong(c: CvChat, msg: string, at: number): boolean { this.fine.add(msg); if (this.threats.get(c.id) === msg) this.threats.delete(c.id); const back = mnMistake(this.state(c.customer), msg); if (back) this.say(c, this.lines.filter((l) => l.conv === c.id).at(-1)?.after ?? msg, at, "sorry"); return back; }
  /** A lead ends the chats with this customer, or opens them again. */
  end(c: CvChat, after: string, at: number, on: boolean): void { const s = this.state(c.customer); s.ended = on; s.asked = false; if (on) this.say(c, after, at, "ended"); else { s.until = 0; s.hits = []; } }
  /** The customer says that it was a mistake: a person looks. */
  asks(customer: string): void { this.state(customer).asked = true; }
  /** What a person should look at: a threat, a pause, or a customer who says it was a mistake. */
  todo(cs: readonly CvChat[], now: number): { conv: string; why: "says" | "paused" | "ended" | "threat"; until: number }[] {
    return cs.flatMap((c) => { const s = this.states.get(c.customer), why = s?.asked ? "says" as const : s?.ended ? "ended" as const : s && now < s.until ? "paused" as const : this.threats.has(c.id) ? "threat" as const : null; return why ? [{ conv: c.id, why, until: s?.until ?? 0 }] : []; });
  }
  looked(conv: string): void { this.threats.delete(conv); }
}
