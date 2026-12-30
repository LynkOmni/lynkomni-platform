/** What a reward of LynkRewards takes off a bill (core/rewards.py off_bill): small, so LynkMarket's pay page carries only this. */
export type RwKind = "thing" | "amount" | "percent";
/** What a voucher takes off a bill, kept from the day it was taken. */
export interface RwTerms { kind?: RwKind; off?: number; bp?: number; most?: number; basket?: number; how?: string }
/** What a voucher takes off this bill, or why it does not. A thing takes nothing off. */
export function rwOff(v: RwTerms, total: number): { off?: number; why?: "basket" } { if (total < (v.basket ?? 0)) return { why: "basket" }; const n = v.kind === "amount" ? v.off! : v.kind === "percent" ? Math.min(Number((BigInt(total) * BigInt(v.bp!)) / BigInt(10_000)), v.most!) : 0; return { off: Math.min(n, total) }; }
