/** Linked businesses (CONNECT UPDATE 71.3 and 71.9; catalog/biz-links.v1.json): two businesses on LynkOmni send each other orders,
 *  delivery notes and invoices. Everything arrives as something to check; a person takes it, and the receiver's own service makes its
 *  record through the door handed in (BzDoor), under its own rules. No service is brought in here. Money is whole minor units,
 *  quantities whole thousandths, days YYYY-MM-DD. */
import { BIZ_LINKS } from "./bizlink.generated.js";
import { mulDiv, dayNumber, fromDayNumber } from "./books.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export type BzKind = keyof typeof BIZ_LINKS.papers;
export type BzState = (typeof BIZ_LINKS.states)[number];
export type BzPaperState = (typeof BIZ_LINKS.paper_states)[number];
export const BZ_KINDS = Object.keys(BIZ_LINKS.papers) as BzKind[];
export interface BzLine { code: string; name: string; qty: number; price: number }
/** What the sender's own service holds: number is the sender's, order is the buyer's order number where there is one. */
export interface BzDoc { kind: BzKind; number: string; order: string; day: string; currency: string; lines: readonly BzLine[]; tax: number }
export interface BzPaper extends BzDoc { id: string; link: string; from: string; to: string; net: number; total: number; print: string; sent: string; state: BzPaperState; by: string; reason: string; became: string }
export interface BzLink { id: string; asker: string; other: string; asked: string; state: BzState; since: string; endedBy: string; /** what each business takes, and its own code for each code of the other */ takes: Record<string, BzKind[]>; codes: Record<string, Record<string, string>> }
export interface BzFlag { line: number; what: "price" | "not_ordered" | "more"; was: number; is: number }
/** One business's own services: which codes it knows, and the record its service makes from a paper with the codes already its own. */
export interface BzDoor { knows(code: string): boolean; take(paper: BzPaper, lines: readonly BzLine[], by: string): { ok: boolean; why?: string; id?: string } }
export type BzWhy = "role" | "form" | "own" | "again" | "state" | "not_taken" | "no_order" | "already_taken" | "codes" | "reason" | "refused";
export type BzRes = { ok: true; id: string } | { ok: false; why: BzWhy; detail?: string; codes?: string[] };

const bzNo = (why: BzWhy, more: { detail?: string; codes?: string[] } = {}): BzRes => ({ ok: false, why, ...more }), bzMay = (list: readonly string[], role: string): boolean => list.includes(role);
const bzWhole = (n: number, low: number): boolean => Number.isSafeInteger(n) && n >= low, bzDay = (d: string): boolean => /^\d{4}-\d\d-\d\d$/.test(d) && fromDayNumber(dayNumber(d)) === d;
export const bzNet = (lines: readonly BzLine[]): number => lines.reduce((s, l) => s + mulDiv(l.price, l.qty, 1000), 0);

export class LiveBizLinks {
  private links: BzLink[] = []; private papers: BzPaper[] = []; private n = 0;
  constructor(private today: () => string, private door: (business: string) => BzDoor | null) {}

  // ---- the link ----------------------------------------------------------------------------------------------------------------------
  private tick(): void { const now = this.today(); for (const l of this.links) if (l.state === "asked" && fromDayNumber(dayNumber(l.asked) + BIZ_LINKS.asked_days) < now) l.state = "declined"; }
  private live(id: string, who: string): BzLink | null { this.tick(); return this.links.find((l) => l.id === id && (l.asker === who || l.other === who)) ?? null; }
  other(l: BzLink, who: string): string { return l.asker === who ? l.other : l.asker; }
  ask(who: string, role: string, other: string, takes: readonly BzKind[]): BzRes {
    this.tick(); if (!bzMay(BIZ_LINKS.links, role)) return bzNo("role"); const to = other.trim(); if (!to) return bzNo("form"); if (to === who) return bzNo("own");
    if (this.links.some((l) => ["asked", "linked"].includes(l.state) && [l.asker, l.other].includes(who) && [l.asker, l.other].includes(to))) return bzNo("again");
    const id = `lnk-${++this.n}`; this.links.push({ id, asker: who, other: to, asked: this.today(), state: "asked", since: "", endedBy: "", takes: { [who]: [...new Set(takes)], [to]: [] }, codes: { [who]: {}, [to]: {} } }); return { ok: true, id };
  }
  /** Only the business that was asked says yes or no. */
  reply(who: string, role: string, id: string, yes: boolean, takes: readonly BzKind[] = []): BzRes {
    if (!bzMay(BIZ_LINKS.links, role)) return bzNo("role"); const l = this.live(id, who); if (!l || l.other !== who || l.state !== "asked") return bzNo("state");
    l.state = yes ? "linked" : "declined"; if (yes) { l.since = this.today(); l.takes[who] = [...new Set(takes)]; } return { ok: true, id };
  }
  /** Each side changes only what it takes itself. What already waits stays. */
  setTakes(who: string, role: string, id: string, takes: readonly BzKind[]): BzRes { if (!bzMay(BIZ_LINKS.links, role)) return bzNo("role"); const l = this.live(id, who); if (!l || !["asked", "linked"].includes(l.state)) return bzNo("state"); l.takes[who] = [...new Set(takes)]; return { ok: true, id }; }
  /** Either side ends it: what waits goes back, what was taken stays. */
  end(who: string, role: string, id: string): BzRes {
    if (!bzMay(BIZ_LINKS.links, role)) return bzNo("role"); const l = this.live(id, who); if (!l || !["asked", "linked"].includes(l.state)) return bzNo("state");
    l.state = "ended"; l.endedBy = who; for (const p of this.papers) if (p.link === id && p.state === "waiting") p.state = "returned"; return { ok: true, id };
  }

  // ---- the papers --------------------------------------------------------------------------------------------------------------------
  /** Sends one paper. Sent again unchanged, it is the same one. A code this business matched before goes out as the partner's own. */
  send(who: string, id: string, doc: BzDoc): BzRes {
    const l = this.live(id, who); if (!l || l.state !== "linked") return bzNo("state"); const back = new Map(Object.entries(l.codes[who]!).map(([theirs, mine]) => [mine, theirs])), d: BzDoc = { ...doc, lines: doc.lines.map((x) => ({ ...x, code: back.get(x.code) ?? x.code })) }, to = this.other(l, who); if (!l.takes[to]!.includes(d.kind)) return bzNo("not_taken");
    const number = d.number.trim(), order = d.order.trim();
    if (!number || !bzDay(d.day) || !/^[A-Z]{3}$/.test(d.currency) || !d.lines.length || d.lines.length > BIZ_LINKS.lines_most || !bzWhole(d.tax, 0) || d.lines.some((x) => !x.code.trim() || !bzWhole(x.qty, 1) || !bzWhole(x.price, 0))) return bzNo("form");
    if (BIZ_LINKS.papers[d.kind].needs_order && !this.order(id, to, order)) return bzNo("no_order");
    const net = bzNet(d.lines), total = net + d.tax; if (!Number.isSafeInteger(total)) return bzNo("form");
    const print = shaHex(sha256(shaUtf8(JSON.stringify([d.kind, number, order, d.day, d.currency, d.lines.map((x) => [x.code, x.name, x.qty, x.price]), d.tax]))));
    const same = this.papers.filter((p) => p.link === id && p.from === who && p.kind === d.kind && p.number === number && p.state !== "replaced"), twin = same.find((p) => p.print === print && p.state !== "turned_down");
    if (twin) return { ok: true, id: twin.id }; if (same.some((p) => p.state === "taken")) return bzNo("already_taken");
    for (const p of same) if (p.state === "waiting") p.state = "replaced";
    const pid = `ppr-${++this.n}`; this.papers.push({ id: pid, link: id, from: who, to, kind: d.kind, number, order, day: d.day, currency: d.currency, lines: d.lines.map((x) => Object.freeze({ ...x })), tax: d.tax, net, total, print, sent: this.today(), state: "waiting", by: "", reason: "", became: "" }); return { ok: true, id: pid };
  }
  /** The buyer's order this paper belongs to: the newest one sent under that number. */
  private order(link: string, buyer: string, number: string): BzPaper | null { return number ? [...this.papers].reverse().find((p) => p.link === link && p.from === buyer && p.kind === "order" && p.number === number && ["waiting", "taken"].includes(p.state)) ?? null : null; }
  private to(who: string, id: string): BzPaper | null { return this.papers.find((p) => p.id === id && p.to === who) ?? null; }
  /** The receiver's own code: matched before, or the very same code when it knows it. */
  private mine(l: BzLink, who: string, code: string): string { return l.codes[who]![code] ?? (this.door(who)?.knows(code) ? code : ""); }
  /** Codes of a paper that nobody has matched yet. */
  unknown(who: string, id: string): string[] { const p = this.to(who, id), l = p && this.links.find((x) => x.id === p.link); return p && l ? [...new Set(p.lines.map((x) => x.code))].filter((c) => !this.mine(l, who, c)) : []; }
  /** A person says which of the business's own items this is; remembered for this partner only. */
  match(who: string, role: string, id: string, code: string, own: string): BzRes {
    const p = this.to(who, id), l = p && this.links.find((x) => x.id === p.link); if (!p || !l) return bzNo("state"); if (!bzMay(BIZ_LINKS.papers[p.kind].takes, role)) return bzNo("role");
    const mine = own.trim(); if (!p.lines.some((x) => x.code === code) || !this.door(who)?.knows(mine)) return bzNo("form"); l.codes[who]![code] = mine; return { ok: true, id };
  }
  /** What a person should look at before taking it: only a hint, nothing is blocked. */
  flags(who: string, id: string): BzFlag[] {
    const p = this.to(who, id); if (!p || p.kind === "order") return []; const o = this.order(p.link, who, p.order), out: BzFlag[] = []; if (!o) return out;
    // what was delivered, or for a delivery what was ordered, less what earlier papers of the same kind already took
    const sum = (l: readonly BzLine[], code: string): number => l.reduce((s, x) => s + (x.code === code ? x.qty : 0), 0), before = this.papers.filter((x) => x.id !== p.id && x.link === p.link && x.kind === p.kind && x.order === p.order && x.state === "taken");
    const sent = this.papers.filter((x) => x.link === p.link && x.kind === "delivery" && x.order === p.order && ["waiting", "taken"].includes(x.state)), room = p.kind === "invoice" && sent.length ? sent.flatMap((x) => x.lines) : o.lines, told = new Set<string>();
    p.lines.forEach((x, line) => {
      const asked = o.lines.find((y) => y.code === x.code); if (!asked) { out.push({ line, what: "not_ordered", was: 0, is: x.qty }); return; }
      if (p.kind === "invoice" && x.price > asked.price) out.push({ line, what: "price", was: asked.price, is: x.price });
      if (told.has(x.code)) return; told.add(x.code); const is = sum(p.lines, x.code) + before.reduce((s, y) => s + sum(y.lines, x.code), 0), was = sum(room, x.code); if (is > was) out.push({ line, what: "more", was, is });
    });
    return out;
  }
  /** A person takes it: the receiver's own service makes its record, or says why not and the paper waits. */
  take(who: string, role: string, by: string, id: string): BzRes {
    const p = this.to(who, id), l = p && this.links.find((x) => x.id === p.link); if (!p || !l || p.state !== "waiting" || l.state !== "linked") return bzNo("state"); if (!bzMay(BIZ_LINKS.papers[p.kind].takes, role)) return bzNo("role");
    const codes = this.unknown(who, id); if (codes.length) return bzNo("codes", { codes });
    const r = this.door(who)?.take(Object.freeze({ ...p }), p.lines.map((x) => Object.freeze({ ...x, code: this.mine(l, who, x.code) })), by); if (!r?.ok) return bzNo("refused", r?.why ? { detail: r.why } : {});
    p.state = "taken"; p.by = by; p.became = r.id ?? ""; return { ok: true, id };
  }
  turnDown(who: string, role: string, by: string, id: string, reason: string): BzRes {
    const p = this.to(who, id), why = reason.trim(); if (!p || p.state !== "waiting") return bzNo("state"); if (!bzMay(BIZ_LINKS.papers[p.kind].takes, role)) return bzNo("role"); if (!why || why.length > BIZ_LINKS.reason_most) return bzNo("reason");
    p.state = "turned_down"; p.by = by; p.reason = why; return { ok: true, id };
  }

  // ---- what one business sees: its own only --------------------------------------------------------------------------------------------
  linksOf(who: string): readonly BzLink[] { this.tick(); return this.links.filter((l) => l.asker === who || l.other === who).map((l) => Object.freeze({ ...l, codes: { [who]: { ...l.codes[who]! } } })).reverse(); }
  /** Papers that came in; the sender never learns who took it, only that it was taken. */
  inbox(who: string): readonly BzPaper[] { return this.papers.filter((p) => p.to === who).map((p) => Object.freeze({ ...p })).reverse(); }
  outbox(who: string): readonly BzPaper[] { return this.papers.filter((p) => p.from === who).map((p) => Object.freeze({ ...p, by: "", became: "" })).reverse(); }
}
