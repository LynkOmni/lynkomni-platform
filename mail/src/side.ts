/** A sealed line to another service of the same business. Each question carries its time and a seal made with a key only the two know. */
import { mayAsk } from "./outside.js"; import { sealedHead, type Poster } from "./ticket.js"; import type { StopChange, StopHouse } from "./stops.js"; import { MARK_STATES, type MarkAnswer, type MarkHouse } from "./checked.js"; import { PLAN_NO, readPlan, readPrices, type PlanChange, type PlanHouse, type PlanPrices, type PlanSaid, type PlanWish } from "./plans.js"; import { MailError } from "./wrong.js"; import { REFUSED } from "./filed.js"; import { isConv, type CameMail, type ChatMail } from "./chats.js"; import { knownLooked, type Known, type LinkedDays, type StaffSaid } from "./linked.js"; import type { FileAsk, FileSaid } from "./work.js"; import { RECORD_STATES, WORKS, type Work, type WorkRecord, type WorkDraft, type WorkHouse } from "./work.js";
export interface SideOptions { url: string; key: string; post: Poster; now: () => number }
class Side {
  constructor(private o: SideOptions, private name: string) { if (!/^https:/.test(o.url) || !mayAsk(o.url) || o.key.length < 32) throw new Error(`${name}_wrong`); }
  protected away(): Error { return new Error(`${this.name}_away`); }
  /** One question. Anything but a proper answer is an error, never an empty one. */
  protected async ask(m: object): Promise<Record<string, unknown>> {
    const body = JSON.stringify(m), r = await this.o.post(this.o.url, { "content-type": "application/json", ...await sealedHead(this.o.key, body, this.o.now()) }, body).catch(() => null); if (!r || r.status !== 200) throw this.away();
    let a: unknown; try { a = JSON.parse(r.text); } catch { throw this.away(); } if (!a || typeof a !== "object" || Array.isArray(a)) throw this.away(); return a as Record<string, unknown>;
  }
}
/** The list of everybody who stopped the offers of a business, where another service keeps it. */
export class StopLine extends Side implements StopHouse {
  constructor(o: SideOptions) { super(o, "stops"); }
  async trade(m: { company: string; since: string; changes: StopChange[] }): Promise<{ changes: StopChange[]; next: string; more: boolean }> { const a = await this.ask(m); if (!Array.isArray(a["changes"]) || typeof a["next"] !== "string") throw this.away(); return { changes: a["changes"] as StopChange[], next: a["next"], more: a["more"] === true }; }
}
/** LynkOmni's plans: which one a company has, the trial, and another one. A no comes back as its own word, never as a line that is down. */
export class PlanLine extends Side implements PlanHouse {
  constructor(o: SideOptions, private opens: string) { super(o, "plans"); }
  private async say(m: object): Promise<Record<string, unknown>> { const a = await this.ask(m), no = PLAN_NO.find((x) => x === a["no"]); if (no) throw new MailError(`plan_${no}`); return a; }
  private one(x: unknown): PlanSaid { const p = readPlan(x); if (!p) throw this.away(); return p; }
  async plan(company: string): Promise<{ plan: PlanSaid; prices: PlanPrices | null }> { const a = await this.say({ ask: "plan", company }); return { plan: this.one(a["plan"]), prices: readPrices(a["prices"]) }; }
  async try(company: string): Promise<PlanSaid> { return this.one((await this.say({ ask: "try", company }))["plan"]); }
  async change(company: string, w: PlanWish): Promise<PlanChange> {
    const a = await this.say({ ask: "change", company, ...w }); if (a["state"] === "done") return { state: "done", plan: this.one(a["plan"]) }; if (a["state"] === "later" && Number.isSafeInteger(a["from"])) return { state: "later", from: (a["from"] as number) * 1000, plan: this.one(a["plan"]) };
    let link = ""; try { const u = new URL(String(a["link"])); if (u.protocol === "https:" && u.hostname === this.opens && !u.username) link = u.href; } catch { /* no page, no payment */ } if (a["state"] !== "pay" || !link || !Number.isSafeInteger(a["cents"]) || (a["cents"] as number) <= 0) throw this.away(); return { state: "pay", cents: a["cents"] as number, link };
  }
}
/** LynkCheck, asked by a business about the mark on its own domains. */
export class MarkLine extends Side implements MarkHouse {
  constructor(o: SideOptions, private opens: string) { super(o, "marks"); }
  private one(x: unknown): MarkAnswer { const a = (x ?? {}) as Partial<MarkAnswer>; if (!MARK_STATES.includes(a.state as "none") || typeof a.name !== "string" || a.name.length > 200 || /[\x00-\x1f<>]/.test(a.name) || !Number.isSafeInteger(a.until)) throw this.away(); return { state: a.state!, name: a.name, until: a.until! }; }
  async about(company: string, domains: string[]): Promise<{ rows: Record<string, MarkAnswer>; link: string }> { const a = await this.ask({ ask: "about", company, domains }), l = (a["rows"] ?? {}) as Record<string, unknown>; let link = ""; try { const u = new URL(String(a["link"])); if (u.protocol === "https:" && u.hostname === this.opens && !u.username) link = u.href; } catch { /* without a way there the page only says where */ } return { rows: Object.fromEntries(domains.map((d) => [d, this.one(Object.hasOwn(l, d) ? l[d] : { state: "none", name: "", until: 0 })])), link }; }
  async put(company: string, domain: string, on: boolean): Promise<MarkAnswer> { return this.one(await this.ask({ ask: "put", company, domain, on })); }
}
/** The services that take orders, bills, bookings, tickets and tasks. A link is only kept when it opens at the one host named for them. */
export class WorkLine extends Side implements WorkHouse {
  constructor(o: SideOptions, private opens: string) { super(o, "work"); }
  async kinds(company: string): Promise<{ kinds: Work[]; currency: string }> { const a = await this.ask({ ask: "kinds", company }), l = a["kinds"]; if (!Array.isArray(l)) throw this.away(); return { kinds: WORKS.filter((w) => l.includes(w)), currency: typeof a["currency"] === "string" && /^[A-Z]{3}$/.test(a["currency"]) ? a["currency"] : "" }; }
  /** The days of the other services: looked through where they are shown (linked.ts), here only the door behind each. */
  async days(company: string, from: string, to: string): Promise<LinkedDays> { const a = await this.ask({ ask: "days", company, from, to }); if (!Array.isArray(a["on"]) || !Array.isArray(a["days"])) throw this.away(); return { on: a["on"] as LinkedDays["on"], days: (a["days"] as LinkedDays["days"]).filter((d) => d && typeof d === "object").map((d) => ({ ...d, link: this.safe(d.link) })) }; }
  async people(company: string): Promise<StaffSaid> { const a = await this.ask({ ask: "people", company }); if (typeof a["on"] !== "boolean" || !Array.isArray(a["rows"])) throw this.away(); return { on: a["on"], rows: a["rows"] as StaffSaid["rows"] }; }
  async door(m: { company: string; request: string; ref: string; yes: boolean }): Promise<void> { if ((await this.ask({ ask: "door", ...m }))["heard"] !== true) throw this.away(); }
  async known(company: string, words: string): Promise<Known[]> { return knownLooked(await this.ask({ ask: "known", company, words })); }
  async room(m: { company: string; addresses: string[]; key?: string }): Promise<string[]> { const l = (await this.ask({ ask: "room", ...m }))["full"]; if (!Array.isArray(l) || !l.every((x) => m.addresses.includes(x as string))) throw this.away(); return l as string[]; }
  async ring(m: { company: string; ref: string; key: string }): Promise<void> { if (typeof (await this.ask({ ask: "ring", ...m }))["on"] !== "boolean") throw this.away(); }
  async came(m: CameMail): Promise<void> { if ((await this.ask({ ask: "came", ...m }))["heard"] !== true) throw this.away(); }
  async chat(m: ChatMail): Promise<{ conv: string }> { const conv = (await this.ask({ ask: "chat", ...m }))["conv"]; if (!isConv(conv)) throw this.away(); return { conv }; }
  /** Only a door to the one host named for it. */
  private safe(link: unknown): string { try { const u = new URL(String(link)); if (u.protocol === "https:" && u.hostname === this.opens && !u.username) return u.href; } catch { /* no way to open it is no fault */ } return ""; }
  async about(company: string, addresses: string[]): Promise<WorkRecord[]> {
    const l = (await this.ask({ ask: "about", company, addresses }))["records"]; if (!Array.isArray(l)) throw this.away();
    return l.slice(0, 50).flatMap((x: Partial<WorkRecord>) => { const whole = Number.isSafeInteger(x.amount) && (x.amount as number) >= 0 && /^[A-Z]{3}$/.test(x.currency ?? ""); return WORKS.includes(x.kind as Work) && RECORD_STATES.includes(x.state as "open") && typeof x.number === "string" && x.number && x.number.length <= 60 && !/[\x00-\x1f<>]/.test(x.number) && Number.isSafeInteger(x.at) ? [{ kind: x.kind!, number: x.number, link: this.safe(x.link), at: x.at!, state: x.state!, amount: whole ? x.amount! : null, currency: whole ? x.currency! : "" }] : []; });
  }
  async file(m: FileAsk): Promise<FileSaid> {
    const { bytes, ...rest } = m; let s = ""; for (let i = 0; i < bytes.length; i += 24_576) s += btoa(String.fromCharCode(...bytes.subarray(i, i + 24_576))); const a = await this.ask({ ask: "file", ...rest, data: s }), no = REFUSED.find((x) => x === a["refused"]); if (no) return { refused: no }; return this.record(a);
  }
  private record(a: Record<string, unknown>): { number: string; link: string } { const n = a["number"]; if (typeof n !== "string" || !n || n.length > 60 || /[\x00-\x1f<>]/.test(n)) throw this.away(); return { number: n, link: this.safe(a["link"]) }; }
  async make(m: { key: string; company: string; mailbox: string; by: { name: string; address: string }; at: number; draft: WorkDraft }): Promise<{ number: string; link: string }> {
    return this.record(await this.ask({ ask: "make", ...m }));
  }
}
