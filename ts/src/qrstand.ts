/** The payment code stand on a counter (LynkPOS; rules in catalog/till.v1.json stand): the till sends an amount or the customer types it, and
 *  the code stands for exactly that payment, for a few minutes and once. Only the provider's answer says paid. Whole minor units only; the
 *  stand never knows or shows who pays. */
import { TILL_RULES } from "./till.generated.js";

const STAND = TILL_RULES.stand;
export type QsState = "ready" | "paying" | "failed" | "paid" | "check" | "ended";
export interface QsAsk { id: string; amount: number; code: string; from: "till" | "customer"; made: number; ends: number; state: QsState; tries: number; done: number | null }
export interface QsRes { ok: boolean; why?: string; id?: string }
const qsNo = (why: string): QsRes => ({ ok: false, why });

export class LiveQrStand {
  asks: QsAsk[] = []; private n = 0;
  /** `code` makes a long random code; the shop keeps only its digest and it travels after the # of the address. */
  constructor(private readonly now: () => number, private readonly code: () => string, public online: () => boolean = () => true) {}
  /** What the screen is about: the newest one that is not over. */
  current(): QsAsk | null { this.tick(); const a = this.asks.at(-1); return !a || a.state === "ended" || (a.done !== null && this.now() - a.done >= STAND.done_s) ? null : a; }
  /** Time passes: a code nobody used ends by itself. A payment on its way is never ended here. */
  tick(): void { for (const a of this.asks) if ((a.state === "ready" || a.state === "failed") && this.now() >= a.ends) a.state = "ended"; }
  /** One payment at a time: a new amount takes the place of one nobody started, never of one that is being paid. */
  ask(amount: number, from: QsAsk["from"] = "till"): QsRes {
    if (!Number.isSafeInteger(amount) || amount <= 0 || String(amount).length > STAND.digits) return qsNo("qs_why_amount"); if (!this.online()) return qsNo("qs_why_offline"); const was = this.current(); if (was?.state === "paying") return qsNo("qs_why_busy"); if (was && was.done === null) was.state = "ended";
    const a: QsAsk = { id: `a${++this.n}`, amount, code: this.code(), from, made: this.now(), ends: this.now() + STAND.ask_s, state: "ready", tries: 0, done: null }; this.asks.push(a); return { ok: true, id: a.id };
  }
  /** Somebody opened the code on a phone and pays. The same code works for one person at a time. */
  opened(code: string): QsRes { this.tick(); const a = this.asks.find((x) => x.code === code); if (!a || !["ready", "failed"].includes(a.state)) return qsNo(a?.state === "paying" ? "qs_why_busy" : "qs_why_over"); a.state = "paying"; a.tries++; return { ok: true, id: a.id }; }
  /** The provider's answer, written by the cloud. A repeat changes nothing; another amount is for a person, never "paid". */
  answered(id: string, r: { ok: boolean; amount?: number }): QsRes {
    const a = this.asks.find((x) => x.id === id); if (!a) return qsNo("qs_why_over"); if (a.done !== null) return { ok: true, id }; if (a.state !== "paying") return qsNo("qs_why_over");
    if (r.ok) { a.state = r.amount === a.amount ? "paid" : "check"; a.done = this.now(); return { ok: true, id }; }
    if (a.tries >= STAND.tries) { a.state = "check"; a.done = this.now(); } else { a.state = "failed"; a.ends = Math.max(a.ends, this.now() + 60); } return { ok: true, id };
  }
  /** The till, or the customer who typed it, takes the amount back; never while it is being paid. */
  stop(): QsRes { const a = this.current(); if (!a) return qsNo("qs_why_over"); if (a.state === "paying") return qsNo("qs_why_busy"); if (a.done === null) a.state = "ended"; else a.done = this.now() - STAND.done_s; return { ok: true, id: a.id }; }
  left(a: QsAsk): number { return Math.max(0, a.ends - this.now()); }
}
/** What was typed on the stand's number keys, in the smallest unit; a further digit than the limit is not taken. */
export const qsKey = (typed: string, k: string): string => (k === "clear" ? "" : k === "back" ? typed.slice(0, -1) : /^\d$/.test(k) && typed.length < STAND.digits ? (typed + k).replace(/^0+/, "") : typed);
