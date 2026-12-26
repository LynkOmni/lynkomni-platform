/** LynkChat's plan and a business's own look (CHAT, locked 25 December 2026; project doc claude/lynkomni-support-chat-plans.md 3 to 6).
 *  Limits come only from services/billing.py CHAT_LIMITS through ts/src/chatworld.generated.ts. At a limit nothing is cut off: people can
 *  always write and are always answered; the owner is told at 80 of 100 and nothing is charged without a yes. A look never hides who is
 *  behind the chat, that an assistant is not a person, block and report, or the scam warnings, and its words can always be read. */
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { CwPlan, CwRes } from "./chatreach.js";
import { contrastX100, hexOf, mix, parseColour } from "./branding.js";
import { skeleton } from "./usernames.js";

const LO = CHAT_WORLD.look;
export const CW_PLANS: readonly CwPlan[] = ["free", "plus", "pro", "max"];
export interface CwUse { taken: true; tell: "near" | "reached" | null; overBy: number; offer: { add1000: number | null; next: CwPlan | null } }
/** One month's use. Counting never refuses: a customer over the limit is taken like any other. */
export class ChatUse {
  used = 0; solved = 0; extra = 0; charged = 0; told: string[] = [];
  constructor(public plan: CwPlan) {}
  limit(): number { return CHAT_WORLD.plans[this.plan].conversations + this.extra * 1000; }
  conversation(): CwUse {
    this.used++; const max = this.limit(); let tell: CwUse["tell"] = null;
    if (this.used * 100 >= max * LO.warn_at_pct && !this.told.includes(`near:${max}`)) { this.told.push(`near:${max}`); tell = "near"; } if (this.used >= max && !this.told.includes(`reached:${max}`)) { this.told.push(`reached:${max}`); tell = "reached"; }
    return { taken: true, tell, overBy: Math.max(0, this.used - max), offer: { add1000: CHAT_WORLD.plans[this.plan].extra_1000_cents, next: CW_PLANS[CW_PLANS.indexOf(this.plan) + 1] ?? null } };
  }
  /** Only the owner's own yes adds and charges. */
  add(byOwner: boolean, yes: boolean): CwRes & { cents?: number } { const c = CHAT_WORLD.plans[this.plan].extra_1000_cents; if (c === null) return { ok: false, why: "plan" }; if (!byOwner || !yes) return { ok: false, why: "yes" }; this.extra++; this.charged += c; return { ok: true, cents: c }; }
  /** When the assistant's month is used up, people answer; a customer never waits for the next month. */
  assistant(): "assistant" | "people" { const m = CHAT_WORLD.plans[this.plan].assistant_solved; return this.solved < m ? "assistant" : "people"; }
}

export interface ChatLookSet { name: string; colours: { main: string; second?: string; message?: string; button?: string }; ready: number; welcome: { when: string; text: string }[]; footer: { kind: "contact" | "links" | "columns" | "free"; text: string }; poweredBy: boolean; button: number; before: string[]; address: string | null }
const LO_FOOT = ["contact", "links", "columns", "free"];
/** The twelve ready colours of the Free plan, each already readable with white words. */
export const READY_COLOURS = ["#1D4ED8", "#0F766E", "#15803D", "#A16207", "#C2410C", "#B91C1C", "#BE185D", "#7E22CE", "#4338CA", "#0E7490", "#374151", "#78350F"] as const;
/** A colour that words can stand on: white or black words at 4.5 to 1; a colour in between is moved until one of them reads. */
export function readable(hex: string): { fill: string; words: string; moved: boolean } | null {
  let c = parseColour(hex); if (!c) return null; const white = [255, 255, 255] as const, black = [0, 0, 0] as const, start = hexOf(c);
  for (let i = 0; i < 40; i++) { const w = contrastX100(white, c), b = contrastX100(black, c); if (w >= LO.text_contrast_x100) return { fill: hexOf(c), words: "#FFFFFF", moved: hexOf(c) !== start }; if (b >= LO.text_contrast_x100) return { fill: hexOf(c), words: "#000000", moved: hexOf(c) !== start }; c = mix(c, black, 5); } return null;
}
/** Two colours of the business's own choice, words on a ground: the words are moved until they read. */
export function readablePair(words: string, ground: string): { words: string; moved: boolean } | null { const g = parseColour(ground); let w = parseColour(words); if (!g || !w) return null; const end = contrastX100([255, 255, 255], g) >= contrastX100([0, 0, 0], g) ? [255, 255, 255] as const : [0, 0, 0] as const, start = hexOf(w); for (let i = 0; i < 60; i++) { if (contrastX100(w, g) >= LO.text_contrast_x100) return { words: hexOf(w), moved: hexOf(w) !== start }; w = i > 50 ? end : mix(w, end, 10); } return null; }
const loBare = (s: string): string => skeleton(s.normalize("NFKC").replace(/[\s._\-·|]/g, ""));
/** Is a name free to use: never one of LynkOmni's own, never another business's, also not with letters that look alike. known are names LynkOmni protects or has checked. */
export function nameMay(name: string, known: readonly { name: string; business: string }[], business: string): CwRes & { like?: string } {
  const n = loBare(name); if (!name.trim()) return { ok: false, why: "empty" }; if (LO.reserved.some((r) => n.includes(loBare(r)))) return { ok: false, why: "reserved" };
  const k = known.find((x) => x.business !== business && (loBare(x.name) === n || (loBare(x.name).length >= 6 && n.includes(loBare(x.name))))); return k ? { ok: false, why: "copies", like: k.name } : { ok: true };
}
export interface LookProblem { part: string; why: "plan" | "empty" | "colour" | "reserved" | "copies" | "needed"; like?: string }
/** Every reason at once, each with its part. Colours are put right instead of refused, and the owner is told (moved). */
export function checkLook(s: ChatLookSet, plan: CwPlan, known: readonly { name: string; business: string }[], business: string): { problems: LookProblem[]; look: ChatLookSet; moved: string[]; words: Record<string, string> } {
  const L = CHAT_WORLD.plans[plan].look, problems: LookProblem[] = [], moved: string[] = [], words: Record<string, string> = {}, look: ChatLookSet = { ...s, colours: { ...s.colours }, welcome: s.welcome.map((w) => ({ ...w })), footer: { ...s.footer }, before: [...s.before] }, over = (n: number, max: number | null): boolean => max !== null && n > max;
  const nm = nameMay(s.name, known, business); if (!nm.ok) problems.push({ part: "name", why: nm.why as LookProblem["why"], ...(nm.like ? { like: nm.like } : {}) });
  const cs = Object.entries(s.colours).filter(([, v]) => v) as [keyof ChatLookSet["colours"], string][]; if (over(cs.length, L.colours)) problems.push({ part: "colours", why: "plan" }); if (!L.any_colour && !(READY_COLOURS as readonly string[]).includes(s.colours.main.toUpperCase())) problems.push({ part: "colours", why: "plan" });
  for (const [k, v] of cs) { const r = readable(v); if (!r) { problems.push({ part: k, why: "colour" }); continue; } look.colours[k] = r.fill; words[k] = r.words; if (r.moved) moved.push(k); }
  if (over(s.ready + 1, L.ready)) problems.push({ part: "ready", why: "plan" }); if (over(s.button + 1, L.buttons)) problems.push({ part: "button", why: "plan" }); if (over(s.welcome.length, L.welcome)) problems.push({ part: "welcome", why: "plan" });
  if (LO_FOOT.indexOf(s.footer.kind) > LO_FOOT.indexOf(L.own_footer)) problems.push({ part: "footer", why: "plan" }); if (!s.poweredBy && L.powered_by === "required") problems.push({ part: "powered_by", why: "plan" });
  if (over(s.before.length, L.before)) problems.push({ part: "before", why: "plan" }); if (s.address && L.own_addresses === 0) problems.push({ part: "address", why: "plan" }); return { problems, look, moved, words };
}
/** A smaller plan: nothing is deleted. The nearest look it allows shows, and the full one is kept for twelve months, ready to come back. */
export function nearestLook(s: ChatLookSet, plan: CwPlan): ChatLookSet {
  const L = CHAT_WORLD.plans[plan].look, cut = <T>(l: readonly T[], max: number | null): T[] => (max === null ? [...l] : l.slice(0, max)), main = parseColour(s.colours.main), d = (h: string): number => { const c = parseColour(h)!; return main ? (c[0] - main[0]) ** 2 + (c[1] - main[1]) ** 2 + (c[2] - main[2]) ** 2 : 0; };
  return { name: s.name, colours: L.colours !== 1 ? { ...s.colours } : { main: L.any_colour ? s.colours.main : [...READY_COLOURS].sort((a, b) => d(a) - d(b))[0]! }, ready: L.ready !== null && s.ready >= L.ready ? 0 : s.ready, welcome: cut(s.welcome, L.welcome), footer: LO_FOOT.indexOf(s.footer.kind) > LO_FOOT.indexOf(L.own_footer) ? { kind: L.own_footer, text: s.name } : { ...s.footer }, poweredBy: s.poweredBy || L.powered_by === "required", button: L.buttons !== null && s.button >= L.buttons ? 0 : s.button, before: cut(s.before, L.before), address: L.own_addresses === 0 ? null : s.address };
}
/** What stays on every look, on every plan: drawn by LynkChat itself after the business's parts, so no setting can remove it. */
export const alwaysShown = (): readonly string[] => LO.never_changed;
