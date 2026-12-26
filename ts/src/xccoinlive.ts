/** LynkExchange's coins (EXCHANGE UPDATE, master blueprint section 65; limits in catalog/exchange.v1.json crypto): prices from a named source with
 *  how far each coin fell, and five short lessons every person answers right before going on to a licensed exchange. LynkOmni sells no coin,
 *  holds none and gives no advice; a fall is shown before a rise. */
import { EXCHANGE_RULES } from "./exchange.generated.js";

/** One price: millionths of a US dollar for one whole coin. */
export interface XkPrice { coin: string; micro: number; t: number; source: string }
export interface XkSeen { coin: string; micro: number; t: number; source: string; old: boolean; /** In basis points against a day ago; null when nothing is known from then. */ day: number | null; /** The biggest fall from a top in the last year, in basis points. */ fall: number }
const XK = EXCHANGE_RULES.crypto, XK_DAY = 86_400;
/** What each statement really is: true or not. Their words are xl_1 to xl_5 in web/exchange. */
export const XK_LESSONS: readonly { id: string; right: boolean }[] = XK.lessons;

export class LiveCoins {
  private L = new Map<string, XkPrice[]>(); /** Who answered what right, and when; a year later it is asked again. */ right: { who: string; lesson: string; t: number }[] = []; wrong: { who: string; lesson: string; t: number }[] = [];
  constructor(private readonly now: () => number) {}
  put(p: XkPrice): { ok: boolean; why?: string } {
    if (!/^[A-Z0-9]{2,10}$/.test(p.coin)) return { ok: false, why: "coin" }; if (!Number.isSafeInteger(p.micro) || p.micro <= 0) return { ok: false, why: "price" }; if (!p.source.trim()) return { ok: false, why: "source" }; if (!Number.isSafeInteger(p.t) || p.t > this.now()) return { ok: false, why: "time" };
    const P = this.L.get(p.coin) ?? []; if (!P.some((x) => x.t === p.t && x.source === p.source)) { P.push({ ...p }); P.sort((a, b) => a.t - b.t); } this.L.set(p.coin, P.filter((x) => x.t > this.now() - XK.keep_days * XK_DAY)); return { ok: true };
  }
  seen(coin: string): XkSeen | null {
    const P = this.L.get(coin) ?? [], z = P.at(-1); if (!z) return null; const before = P.filter((x) => x.t <= z.t - XK_DAY && x.t > z.t - 2 * XK_DAY).at(-1); let top = 0, fall = 0; for (const x of P) if (x.t > this.now() - 365 * XK_DAY) { top = Math.max(top, x.micro); fall = Math.max(fall, Math.round(((top - x.micro) * 10_000) / top)); }
    return { coin, micro: z.micro, t: z.t, source: z.source, old: this.now() - z.t > XK.stale_s, day: before ? Math.round(((z.micro - before.micro) * 10_000) / before.micro) : null, fall };
  }
  /** Every coin with a price, by name. */
  all(): XkSeen[] { return [...this.L.keys()].sort().flatMap((c) => this.seen(c) ?? []); }
  answer(who: string, lesson: string, says: boolean): boolean { const x = XK_LESSONS.find((l) => l.id === lesson); if (!x) return false; const ok = x.right === says; (ok ? this.right : this.wrong).push({ who, lesson, t: this.now() }); return ok; }
  knows(who: string, lesson: string): boolean { return this.right.some((x) => x.who === who && x.lesson === lesson && this.now() - x.t < XK.again_days * XK_DAY); }
  learned(who: string): boolean { return XK_LESSONS.every((l) => this.knows(who, l.id)); }
}
