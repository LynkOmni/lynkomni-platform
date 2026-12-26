/** Doing things together in a chat between people (LynkChat for people, CHAT step 2, piece 4): split a bill, send money, order together, share a
 *  parcel, plan a trip or a table. A card and everything done on it travel sealed inside the chat (ts/src/peoplechat.ts); LynkOmni reads neither.
 *  Every device works the same card out by itself, whatever order things arrived in. Money is whole minor units and always adds up exactly; a
 *  payment counts only when the payment partner says so (the door), for the right people, card and currency, and only once.
 *  Rules: catalog/people-chats.v1.json doing. */
import { PEOPLE_CHATS } from "./peoplechats.generated.js";

const TGR = PEOPLE_CHATS.doing;
export type TgrKind = "split" | "money" | "order" | "parcel" | "plan";
export type TgrState = "queued" | "sent" | "accepted" | "confirmed" | "failed";
export type TgrShares = Readonly<Record<string, number>>;
export interface TgrCard { id: string; kind: TgrKind; by: string; what: string; currency?: string; total?: number; shares?: TgrShares; to?: string; ref?: string; day?: string }
export interface TgrItem { id: string; name: string; each: number; count: number }
/** Something done on a card. `n` counts what one person did on it, so a later deed of the same person always wins. */
export type TgrDeed = { id: string; who: string; n: number } & ({ do: "paid"; ref: string } | { do: "cash"; from: string; minor: number } | { do: "shares"; total: number; shares: TgrShares } | { do: "item"; item: TgrItem } | { do: "close"; items: readonly string[] } | { do: "ordered"; ref: string; fee: number } | { do: "answer"; yes: boolean } | { do: "booked"; ref: string; people: readonly string[]; total: number } | { do: "stop" });
export type TgrDo = TgrDeed extends infer D ? D extends TgrDeed ? Omit<D, "id" | "who" | "n"> : never : never;
/** The payment partner's word, and LynkTrace's, LynkMarket's and LynkBooking's own; null means they do not know it. */
export interface TgrDoor {
  payment(ref: string): { state: TgrState; from: string; to: string; minor: number; currency: string; card: string } | null;
  pay(x: { key: string; card: string; from: string; to: string; minor: number; currency: string }): Promise<{ ok: boolean; ref?: string; why?: string }>;
  parcel(ref: string): { state: TgrState; step: string } | null; order(ref: string): { state: TgrState } | null; booking(ref: string): { state: TgrState } | null;
}
export type TgrWhy = "what" | "amount" | "shares" | "people" | "not_yours" | "closed" | "item" | "paid" | "nothing" | "ref" | "day" | "kind";

const togWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= TGR.amount_max;
const ptSumOf = (s: TgrShares): number => Object.values(s).reduce((a, b) => a + b, 0);
/** Even parts that add up exactly: what is left over goes one unit each to the first names. */
export function tgrEven(total: number, people: readonly string[]): Record<string, number> | null {
  const who = [...new Set(people)].sort(); if (!togWhole(total) || !who.length) return null; const base = Math.floor(total / who.length), left = total - base * who.length;
  return Object.fromEntries(who.map((w, i) => [w, base + (i < left ? 1 : 0)]));
}
/** Is this a card that everybody in the chat can trust to make sense? null when it is. */
export function tgrCardProblem(c: TgrCard, members: readonly string[]): TgrWhy | null {
  if (!(TGR.kinds as readonly string[]).includes(c.kind)) return "kind"; if (typeof c.what !== "string" || !c.what.trim() || c.what.length > TGR.what_chars) return "what"; if (!members.includes(c.by)) return "people";
  if (c.kind === "split") { if (!togWhole(c.total) || !c.total || !/^[A-Z]{3}$/.test(c.currency ?? "")) return "amount"; return tgrSharesProblem(c.total, c.shares ?? {}, members); }
  if (c.kind === "money") return !togWhole(c.total) || !c.total || !/^[A-Z]{3}$/.test(c.currency ?? "") ? "amount" : !c.ref ? "ref" : !c.to || c.to === c.by || !members.includes(c.to) ? "people" : null;
  if (c.kind === "order") return /^[A-Z]{3}$/.test(c.currency ?? "") ? null : "amount";
  if (c.kind === "parcel") return c.ref ? null : "ref";
  return c.day === undefined || /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(c.day) ? null : "day";
}
export function tgrSharesProblem(total: number, shares: TgrShares, members: readonly string[]): TgrWhy | null { const who = Object.keys(shares); return !who.length || who.some((w) => !members.includes(w)) ? "people" : !Object.values(shares).every(togWhole) || ptSumOf(shares) !== total ? "shares" : null; }

export interface TgrPart { who: string; share: number; paid: number; waiting: number; owes: number; here: boolean }
export interface TgrView {
  card: TgrCard; stopped: boolean; done: boolean; total: number; parts: TgrPart[]; state: TgrState | null; step: string;
  items: (TgrItem & { who: string; deed: string })[]; /** Added at the last moment, after the order was closed: not in it, and everybody sees that. */ late: (TgrItem & { who: string; deed: string })[]; closed: boolean; ref: string; fee: number;
  yes: string[]; no: string[]; silent: string[]; booked: string[]; dropped: string[];
}
/** One card worked out from what was done on it. The same deeds in any order, seen once or twice, give the same answer on every device. */
export function tgrView(card: TgrCard, deeds: readonly TgrDeed[], members: readonly string[], door: TgrDoor): TgrView {
  const seen = new Map(deeds.map((d) => [d.id, d])), all = [...seen.values()].sort((a, b) => a.n - b.n || (a.id < b.id ? -1 : 1)), mine = all.filter((d) => d.who === card.by);
  const last = <K extends TgrDeed["do"]>(k: K, from = mine): Extract<TgrDeed, { do: K }> | undefined => from.filter((d): d is Extract<TgrDeed, { do: K }> => d.do === k).at(-1);
  const v: TgrView = { card, stopped: !!last("stop"), done: false, total: card.total ?? 0, parts: [], state: null, step: "", items: [], late: [], closed: false, ref: card.ref ?? "", fee: 0, yes: [], no: [], silent: [], booked: [], dropped: [] };
  if (card.kind === "split") {
    let shares: TgrShares = card.shares ?? {}; for (const d of mine) if (d.do === "shares" && togWhole(d.total) && Object.values(d.shares).every(togWhole) && ptSumOf(d.shares) === d.total) { shares = d.shares; v.total = d.total; }
    const paid: Record<string, number> = {}, wait: Record<string, number> = {}, refs = new Set<string>(), add = (o: Record<string, number>, w: string, n: number): void => { o[w] = (o[w] ?? 0) + n; };
    for (const d of all) if (d.do === "paid" && !refs.has(d.ref)) { const p = door.payment(d.ref); if (!p || p.from !== d.who || p.to !== card.by || p.currency !== card.currency || p.card !== card.id) continue; refs.add(d.ref); if (p.state === "confirmed") add(paid, d.who, p.minor); else if (p.state !== "failed") add(wait, d.who, p.minor); }
    for (const who of new Set(mine.flatMap((d) => (d.do === "cash" ? [d.from] : [])))) { const c = mine.filter((d) => d.do === "cash" && d.from === who).at(-1); if (c?.do === "cash" && togWhole(c.minor)) add(paid, who, c.minor); }
    v.parts = [...new Set([...Object.keys(shares), ...Object.keys(paid), ...Object.keys(wait)])].sort().map((who) => { const share = shares[who] ?? 0, p = who === card.by ? share : paid[who] ?? 0, w = wait[who] ?? 0; return { who, share, paid: p, waiting: w, owes: share - p, here: members.includes(who) }; });
    v.done = v.parts.every((p) => p.owes === 0);
  } else if (card.kind === "money") { const p = door.payment(v.ref); v.state = p && p.from === card.by && p.to === card.to && p.minor === card.total && p.currency === card.currency && p.card === card.id ? p.state : null; v.done = v.state === "confirmed"; }
  else if (card.kind === "parcel") { const p = door.parcel(v.ref); v.state = p?.state ?? null; v.step = p?.step ?? ""; }
  else if (card.kind === "order") {
    const o = last("ordered"); v.closed = !!o || !!last("close"); v.fee = o && togWhole(o.fee) ? o.fee : 0; v.ref = o?.ref ?? ""; v.state = o ? door.order(o.ref)?.state ?? null : null;
    const only = last("close")?.items, pick = (in_: boolean): (TgrItem & { who: string; deed: string })[] => { const m = new Map<string, TgrItem & { who: string; deed: string }>(); for (const d of all) if (d.do === "item" && !tgrItemProblem(d.item) && (!in_ || !only || only.includes(d.id))) m.set(`${d.who}|${d.item.id}`, { ...d.item, who: d.who, deed: d.id }); return [...m.values()].filter((i) => i.count && (in_ || !only!.includes(i.deed))).sort((a, b) => (a.who + a.id < b.who + b.id ? -1 : 1)); };
    v.items = pick(true); v.late = only ? pick(false) : []; v.total = v.items.reduce((n, i) => n + i.each * i.count, 0) + v.fee; v.done = v.state === "confirmed";
  } else {
    const b = last("booked"), said = new Map<string, boolean>(); for (const d of all) if (d.do === "answer") said.set(d.who, d.yes); if (!said.has(card.by)) said.set(card.by, true);
    v.yes = members.filter((m) => said.get(m) === true).sort(); v.no = members.filter((m) => said.get(m) === false).sort(); v.silent = members.filter((m) => !said.has(m)).sort();
    if (b) { v.ref = b.ref; v.total = togWhole(b.total) ? b.total : 0; v.booked = [...b.people].sort(); v.dropped = v.booked.filter((w) => said.get(w) === false || !members.includes(w)); v.state = door.booking(b.ref)?.state ?? null; v.done = v.state === "confirmed"; }
  }
  return v;
}
/** What may be kept when it arrives: from whom it may come and its form, never its moment, so every device keeps the same. */
export const tgrKeeps = (c: TgrCard, d: TgrDeed): boolean => { const own = d.do !== "paid" && d.do !== "item" && d.do !== "answer"; return typeof d.id === "string" && Number.isSafeInteger(d.n) && (!own || d.who === c.by) && JSON.stringify(d).length < 40_000; };
export const tgrItemProblem = (i: TgrItem): TgrWhy | null => (!i.id || typeof i.name !== "string" || !i.name.trim() || i.name.length > TGR.what_chars || !togWhole(i.each) || !Number.isInteger(i.count) || i.count < 0 || i.count > TGR.count_max ? "item" : null);

/** May this person do this now? null when they may. The same check runs where a deed is made and where it arrives. */
export function tgrMay(v: TgrView, who: string, d: TgrDo, members: readonly string[]): TgrWhy | null {
  const c = v.card, owner = who === c.by, fits: Readonly<Record<TgrDo["do"], readonly TgrKind[]>> = { paid: ["split"], cash: ["split"], shares: ["split"], item: ["order"], close: ["order"], ordered: ["order"], answer: ["plan"], booked: ["plan"], stop: ["split", "order", "plan"] };
  if (!fits[d.do]?.includes(c.kind)) return "kind"; if (d.do !== "paid" && d.do !== "item" && d.do !== "answer" && !owner) return "not_yours"; if (v.stopped) return "closed"; if (!members.includes(who)) return "people";
  switch (d.do) {
    case "paid": return owner ? "not_yours" : d.ref ? null : "ref";
    case "cash": return d.from === c.by || !v.parts.some((p) => p.who === d.from) ? "people" : togWhole(d.minor) ? null : "amount";
    case "shares": { if (!togWhole(d.total) || !d.total) return "amount"; if (Object.values(d.shares).some((n) => !togWhole(n)) || ptSumOf(d.shares) !== d.total) return "shares"; if (Object.keys(d.shares).some((w) => !members.includes(w) && !v.parts.some((p) => p.who === w))) return "people"; return v.parts.some((p) => p.who !== c.by && (d.shares[p.who] ?? 0) < p.paid + p.waiting) ? "paid" : null; }
    case "item": return v.closed ? "closed" : tgrItemProblem(d.item) ?? (d.item.count && v.items.length >= TGR.items_max && !v.items.some((i) => i.who === who && i.id === d.item.id) ? "item" : null);
    case "close": return v.closed ? "closed" : v.items.length && v.items.every((i) => d.items.includes(i.deed)) ? null : "nothing";
    case "ordered": return v.ref ? "closed" : !v.items.length ? "nothing" : !d.ref ? "ref" : togWhole(d.fee) ? null : "amount";
    case "answer": return null;
    case "booked": return !d.ref ? "ref" : !d.people.length || d.people.some((w) => !members.includes(w)) ? "people" : togWhole(d.total) ? null : "amount";
    case "stop": return v.parts.some((p) => p.who !== c.by && (p.paid || p.waiting)) || (v.ref && c.kind !== "split") ? "paid" : null;
  }
}
/** What each person owes for an order made together: their own things, and the delivery fee in even parts among those who ordered. */
export function tgrOrderShares(v: TgrView): Record<string, number> | null { const own: Record<string, number> = {}; for (const i of v.items) own[i.who] = (own[i.who] ?? 0) + i.each * i.count; const fee = tgrEven(v.fee, Object.keys(own)); if (!fee) return null; for (const w of Object.keys(own)) own[w]! += fee[w]!; return own; }
/** One key for one payment: pressing twice, or on two phones, is the same payment; only a changed amount makes another one. */
export const tgrPayKey = (card: string, who: string, paid: number, owes: number): string => `${card}:${who}:${paid}:${owes}`;
