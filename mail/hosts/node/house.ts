/** The whole system on one ordinary server: every company and mailbox has a database of its own, opened when it is needed. */
import { Hush, HushSql } from "../../src/hush.js"; import type { Dns } from "../../src/dns.js"; import { Company, Registry, NO_LIMITS, type Limits } from "../../src/company.js";
import { Mailbox } from "../../src/mailbox.js";
import { PostRoom, type Far, type Outgoing, type World } from "../../src/post.js";
import { Keeper, type Blobs, type Sql } from "../../src/store.js";
import { Office, laneOf, type Carrier, type Gone } from "../../src/office.js";
import { Outbox } from "../../src/outbox.js";
import type { Dial } from "../../src/old.js"; import type { Talk } from "../../src/sso.js";
import type { HelpDesk } from "../../src/ticket.js"; import type { StopHouse } from "../../src/stops.js"; import type { WorkHouse } from "../../src/work.js";
import type { Seal } from "../../src/dkim.js"; import { KeyRoom, type KeyWorld } from "../../src/keyroom.js"; import { Ground, type Kind } from "../../src/region.js";

/** Calls a thing that is here as if it were far away, so the engine is written once for both. */
export function far<T extends object>(open: () => T): Far<T> {
  return new Proxy({}, { get: (_t, k) => async (...a: unknown[]) => { const o = open() as Record<string, (...x: unknown[]) => unknown>; return o[k as string]!(...a); } }) as Far<T>;
}
export interface HouseOptions { /** How many people outside this whole app may write to in a day. */ dayMost?: number; /** An app of its own keeps more about a company. */ company?(s: Sql, id: string, l: Limits): Company; /** The key that locks the lists of the mailboxes too. */ hush?: Uint8Array; /** Where the keys that seal the emails stand on the internet, when this server seals them itself. */ keys?: KeyWorld; /** Where the daily reports about our names arrive. */ reports?: string; /** Calls an old mail service over a locked line. */ dial?: Dial; /** Asks a service on the web. */ talk?: Talk; /** The web address people open, for the links in emails. */ site?: string; sql: (name: string) => Sql & { close?: () => void }; blobs: Blobs; send?: (company: string, m: Outgoing) => Promise<void>; alert?: World["alert"]; desk?: World["desk"]; /** The domains of the business's other services, whose alerts are sent on by their kind. */ alertsFrom?: string[]; /** The services an email can become work in. */ work?: World["work"]; /** The list of everybody who stopped the offers of the business, outside its mail. */ stops?: World["stops"]; limits?: (company: string) => Limits; open?: number; maxMail?: number; /** How many days the time machine of a company goes back, by its plan. */ pastDays?: (company: string) => Promise<number | null>; /** How long the record of actions of a company is kept, by its plan. */ recordDays?: (company: string) => Promise<number | null>; carrier?: Carrier; seals?: (company: string, domain: string) => Promise<Seal[]>; now?: () => number }

/** The tests run once more with the lists under lock: MAIL_HUSH=1. */ const HUSH = process.env["MAIL_HUSH"] === "1";
export class House implements World {
  private reg: Registry; private companies = new Map<string, Company>(); private boxes = new Map<string, { box: Mailbox; sql: Sql & { close?: () => void } }>();
  private queue = new Set<string>(); private going = new Set<string>(); private ways = new Map<string, Outbox>(); private office: Office | null = null; /** The keys that seal the emails of every domain; the records a customer puts in come from here too. */ readonly keyRoom: KeyRoom | null = null; readonly post: PostRoom;
  /** The database as the engine sees it: with the lock in between, where there is a key. */ private under(s: Sql): Sql { return this.o.hush ? new HushSql(s, new Hush(this.o.hush)) : s; }
  constructor(private o: HouseOptions) { if (HUSH && !o.hush) this.o = { ...o, hush: new Uint8Array(32).fill(5) }; if (o.dial) this.dial = o.dial; if (o.talk) this.talk = o.talk; this.reg = new Registry(this.under(o.sql("registry"))); if (o.keys) this.keyRoom = new KeyRoom(this.under(o.sql("keys")), o.keys); this.post = new PostRoom(this, o.maxMail ? { maxMail: o.maxMail } : {});
    if (o.carrier) this.office = new Office({ blobs: o.blobs, carrier: o.carrier, seals: async (c, d) => (await o.seals?.(c, d)) ?? (this.keyRoom && this.reg.ours(d, c) ? await this.keyRoom.seals(d) : []), outbox: (c, l) => far(() => this.outboxHere(c, l)), company: (c) => this.company(c), mailbox: (c, id) => this.mailbox(c, id), wake: (c, id) => this.wake(c, id), ready: async (c, l) => { this.going.add(`${c}/${l}`); } }); }
  private dbs = new Map<string, Sql & { close?: () => void }>(); private db(name: string): Sql & { close?: () => void } { const s = this.o.sql(name); this.dbs.set(name, s); return s; }
  /** Empties one database for good, when an account is closed. */
  erase(kind: Kind, name: string): void { const [c, id] = name.split("/") as [string, string | undefined], at = kind === "COMPANY" ? `co/${c}/company` : kind === "MAILBOX" ? `co/${c}/box/${id}` : `co/${c}/out/${id}`, s = this.dbs.get(at) ?? this.o.sql(at); new Ground(s).wipe(); s.close?.(); this.dbs.delete(at); if (kind === "COMPANY") this.companies.delete(c); else if (kind === "MAILBOX") this.boxes.delete(name); else this.ways.delete(name); }
  outboxHere(company: string, lane: string): Outbox { const k = `${company}/${lane}`; let b = this.ways.get(k); if (!b) { b = new Outbox(this.under(this.db(`co/${company}/out/${lane}`))); this.ways.set(k, b); } return b; }
  dial?: Dial; talk?: Talk; lanes?: number;
  async work(company: string): Promise<WorkHouse | null> { return (await this.o.work?.(company)) ?? null; }
  get alertsFrom(): string[] { return this.o.alertsFrom ?? []; }
  get reports(): string { return this.o.reports ?? ""; }
  get site(): string { return this.o.site ?? ""; }
  get registryHere(): Registry { return this.reg; }
  companyHere(id: string): Company {
    let c = this.companies.get(id); if (c) { this.companies.delete(id); this.companies.set(id, c); return c; } const sql = this.db(`co/${id}/company`); c = (this.o.company ?? ((s, n, l) => new Company(s, n, l)))(this.under(sql), id, this.o.limits?.(id) ?? NO_LIMITS); this.companies.set(id, c);
    if (this.companies.size > (this.o.open ?? 500) && sql.close) { const old = this.companies.keys().next().value!, at = `co/${old}/company`; this.companies.delete(old); this.dbs.get(at)?.close?.(); this.dbs.delete(at); } return c;
  }
  mailboxHere(company: string, id: string): Mailbox {
    const k = `${company}/${id}`; let b = this.boxes.get(k);
    if (b) { this.boxes.delete(k); this.boxes.set(k, b); return b.box; }                       // the newest used is last
    const sql = this.db(`co/${company}/box/${id}`); b = { box: new Mailbox(this.under(sql), id), sql }; this.boxes.set(k, b);
    if (this.boxes.size > (this.o.open ?? 500) && sql.close) { const [old, x] = this.boxes.entries().next().value!; this.boxes.delete(old); this.dbs.delete(`co/${old.replace("/", "/box/")}`); x.sql.close?.(); }
    return b.box;
  }
  registry(): Far<Registry> { return far(() => this.reg); }
  company(id: string): Far<Company> { return far(() => this.companyHere(id)); }
  mailbox(company: string, id: string): Far<Mailbox> { return far(() => this.mailboxHere(company, id)); }
  keeper(company: string, branch: string): Keeper { return new Keeper(this.o.blobs, company, branch); }
  async back(company: string, mailbox: string, family: string, gone: Gone[]): Promise<Gone[]> { return this.office ? this.office.back(company, mailbox, family, gone) : gone; }
  async send(company: string, m: Outgoing): Promise<void> { if (this.o.send) await this.o.send(company, m); else if (this.office) await this.office.send(company, m, (this.o.now ?? Date.now)()); else throw new Error("sending_off"); }
  async alert(company: string, mailbox: string, family: string, vip: boolean, only?: Parameters<World["alert"]>[4]): Promise<void> { await this.o.alert?.(company, mailbox, family, vip, only); }
  /** Set where the large files lie on the same computer. */
  dns: Dns | undefined = undefined;
  hold: ((company: string, mailbox: string, on: boolean) => Promise<void>) | undefined = undefined;
  async pastDays(company: string): Promise<number | null> { return (await this.o.pastDays?.(company)) ?? null; }
  get dayMost(): number | undefined { return this.o.dayMost; }
  async recordDays(company: string): Promise<number | null> { return (await this.o.recordDays?.(company)) ?? null; }
  async stops(company: string): Promise<StopHouse | null> { return (await this.o.stops?.(company)) ?? null; }
  async desk(company: string, mailbox: string): Promise<HelpDesk | null> { return (await this.o.desk?.(company, mailbox)) ?? null; }
  async wake(company: string, mailbox: string): Promise<void> { this.queue.add(`${company}/${mailbox}`); }
  /** Does the work that waits until none is left. Called after each email, by the clock, and once at the start for what a stop left behind. */
  async run(now: number): Promise<number> {
    let n = 0;
    while (this.queue.size || this.going.size) {
      for (const k of [...this.queue]) { this.queue.delete(k); const [c, b] = k.split("/") as [string, string]; n += await this.post.work(c, b, now); if (this.mailboxHere(c, b).jobs(now, 1).length) this.queue.add(k); }
      for (const k of [...this.going]) { this.going.delete(k); const [c, l] = k.split("/") as [string, string]; n += (await this.office?.work(c, l, now)) ?? 0; }
    }
    return n;
  }
  async clock(now: number): Promise<void> {
    const due = this.keyRoom?.next(); if (this.keyRoom && due !== null && due !== undefined && due <= now) await this.keyRoom.tick(now);
    for (const { company } of this.known()) for (const b of this.companyHere(company).mailboxes()) { const m = this.mailboxHere(company, b.id), t = m.nextWake(); if (t !== null && t <= now) { m.tick(now); await this.wake(company, b.id); } }
    if (this.office) for (const { company } of this.known()) for (const l of ["", ...this.companyHere(company).mailboxes().map((b) => b.id)].map(laneOf)) { const o = this.outboxHere(company, l), t = o.nextWake(); o.tidy(now); if (t !== null && t <= now) this.going.add(`${company}/${l}`); }
    await this.run(now);
  }
  private known(): { company: string }[] { return this.reg.companies().map((company) => ({ company })); }
}
