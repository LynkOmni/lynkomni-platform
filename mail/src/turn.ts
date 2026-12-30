/** The alerts the business's other services send to whoever runs it ("a payment failed", "a new order"): each kind can go to the mailbox that takes care of it. The company chooses; what it didn't choose arrives where it was written to. */
import { domainOf } from "./address.js"; import type { Parcel } from "./parcel.js";
/** What such an email says it is about, in a line of its own. It counts only from a sender the host names, and only when the proof of its domain passed. */
export const TURN = "X-Business-Alert";
/** The kinds a company can choose for, and the parts of the other services that belong to each. Sign-in, safety and account alerts are not here: they always reach the person they are for. */
export const TURNS = { orders: ["orders", "selling", "tracking"], bookings: ["bookings"], money: ["money", "billing", "office"], support: ["support"], staff: ["people", "work", "jobs"], papers: ["files", "voting"], places: ["movement"] } as const;
export type Turn = keyof typeof TURNS; export const TURN_KINDS = Object.keys(TURNS) as Turn[];
export const turnOf = (word: string): Turn | "" => { const w = word.trim().toLowerCase(); return TURN_KINDS.find((k) => (TURNS[k] as readonly string[]).includes(w)) ?? ""; };
/** The kind of a real alert, or nothing. */
export const turned = (p: Pick<Parcel, "turn" | "from" | "proof">, from: string[]): Turn | "" => p.turn && p.proof.dmarc === "pass" && from.includes(domainOf(p.from.address)) ? p.turn : "";
