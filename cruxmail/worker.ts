/** CruxMail on Cloudflare: a program of its own, with its own storage, logins and keys. Whatever its settings say, it is CruxMail and nothing else. */
import { appOf, inside, CloudSql, CompanyMachine as Companies, HouseMachine as Houses, MailboxMachine as Mailboxes, MoverMachine as Movers, OutboxMachine as Outboxes, RegistryMachine as Registries, SharesMachine as SharedFiles, SignInMachine as SignIns, WatchMachine as Watchers, type Env, type Namespace, type State } from "../mail/hosts/cloudflare/worker.js";
import { KIND, NAME, ONLY } from "./app.js"; import { GroupCompany } from "./group.js"; import type { Company, Registry } from "../mail/src/company.js"; import { look, Rescue, type Room } from "./rescue.js"; import { Ground, HERE, type After, type Page } from "../mail/src/region.js"; import { LockedBlobs } from "../mail/src/vault.js"; import { hushOf, HushSql } from "../mail/src/hush.js"; import { shardOf } from "../mail/src/api.js"; import { plain } from "../mail/src/address.js";

/** RESCUE: the machine that makes the safety copies, and the empty room where they are tried. */
export interface GroupEnv extends Env { RESCUE?: Namespace }
const mine = (e: Env): Env => ({ ...e, APP: NAME, KIND });
export class CompanyMachine extends Companies { constructor(s: State, e: Env) { super(s, mine(e)); } protected override make(name: string): Company { return new GroupCompany(this.sql(), name); } }
export class HouseMachine extends Houses { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class MailboxMachine extends Mailboxes { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class MoverMachine extends Movers { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class OutboxMachine extends Outboxes { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class RegistryMachine extends Registries { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class SharesMachine extends SharedFiles { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class SignInMachine extends SignIns { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class WatchMachine extends Watchers { constructor(s: State, e: Env) { super(s, mine(e)); } }

/** Asks one of our own machines something that isn't a question about mail. */
async function tell(env: GroupEnv, where: "RESCUE" | "MOVING", name: string, body: object): Promise<unknown> { const ns = env[where]; if (!ns) throw new Error(where === "RESCUE" ? "rescue_off" : "house_none"); const g = inside.unpack(await (await ns.get(ns.idFromName(name)).fetch(`https://mail/${name}`, { method: "POST", body: inside.pack(body) })).text()) as { v?: unknown; e?: string }; if (g.e !== undefined) throw new Error(g.e); return g.v; }
/** Two rooms: "all" makes the copies and keeps the clock, "room" is empty until a copy is tried in it. No email ever leaves from there, and nobody can open it. */
export class RescueMachine {
  static slice = 20_000; private r: Rescue | null = null; private env: GroupEnv; constructor(private state: State, env: Env) { this.env = mine(env); }
  private rescue(): Rescue {
    if (this.r) return this.r; const env = this.env, copies = env.COPIES; if (!copies) throw new Error("rescue_off"); const files = inside.shelf(env, env.PLACE ?? ""), there = inside.bucket(copies, env), ring = inside.ringOf(env), at = async (room: Room, name: string): Promise<string> => room === "SIGNIN" ? env.PLACE ?? "" : (await inside.whereIs(env, name.split("/")[0]!)).at;
    return this.r = new Rescue(new CloudSql(this.state.storage), { now: () => Date.now(), files, copies: there, safe: ring ? new LockedBlobs(there, ring) : there,
      ground: async (room, name, what, ...a) => { const g = await inside.call(env, room, await at(room, name), name, inside.pack({ do: "", move: what, a })); if (g.e !== undefined) throw new Error(g.e); return g.v; }, room: (what, ...a) => tell(env, "RESCUE", "room", { do: what, a }),
      machines: async (c) => { const co = inside.far<Company>(env, "COMPANY", c), [boxes, people] = await Promise.all([co.mailboxes(), co.people()]), shards = new Set(await Promise.all(people.filter((p) => p.login).map((p) => shardOf(plain(p.login!))))); return [["COMPANY", c], ...[...shards].sort().map((s): [Room, string] => ["SIGNIN", s]), ...boxes.flatMap((b): [Room, string][] => [["MAILBOX", `${c}/${b.id}`], ["SHARES", `${c}/${b.id}`]])]; },
      quiet: async (c) => { if (env.REGIONS || env.TWIN) { const r = await inside.far<Registry>(env, "REGISTRY", "all").regionOf(c); if (r.phase !== HERE.phase) return false; } if (!env.TWIN || !env.MOVING) return true; const h = await tell(env, "MOVING", "all", { do: "state" }) as { step: string }; return h.step === "" || h.step === "done"; },
      tell: async (c, x) => { await inside.far<GroupCompany>(env, "COMPANY", c).rescued(x); } });
  }
  /** The empty room: nothing in it but what is being tried. */
  private async room(what: string, a: unknown[]): Promise<unknown> {
    const s = new CloudSql(this.state.storage), g = new Ground(s); switch (what) { case "begin": g.begin(a[0] as string[]); return null; case "load": g.load(a[0] as Page["rows"]); return null; case "page": return g.page(a[0] as After | null, a[1] === true); case "finish": g.finish(a[0] as string[], true); return null; case "wipe": g.wipe(); return null;
      case "look": { const name = a[1] as string, h = await hushOf(s, inside.ringOf(this.env), name); return look(a[0] as Room, name, h ? new HushSql(s, h) : s); } default: throw new Error("not_there"); }
  }
  async fetch(q: { url: string; text(): Promise<string> }): Promise<Response> {
    try { const name = decodeURIComponent(new URL(q.url).pathname.slice(1)), { do: what, a = [] } = inside.unpack(await q.text()) as { do: string; a?: unknown[] }; if (name === "room") return new Response(inside.pack({ v: await this.room(what, a) })); const r = this.rescue(); if (what === "start") r.start(a[0] as string); else if (what === "ask") r.ask(a[0] === "practice" ? "practice" : "copy"); else if (what !== "state") throw new Error("not_there"); await this.set(); return new Response(inside.pack({ v: r.state() })); }
    catch (e) { return new Response(JSON.stringify({ e: inside.codeOf(e) })); }
  }
  private async set(): Promise<void> { const at = this.rescue().nextWake(); if (at !== null) await this.state.storage.setAlarm(Math.max(at, Date.now() + 1)); }
  async alarm(): Promise<void> { const st = this.state.storage; await inside.clockOn(st, this.env); try { await this.rescue().work(Date.now() + RescueMachine.slice); await this.set(); } catch (e) { inside.broken(this.env, "database", e); await st.setAlarm(Date.now() + 60_000).catch(() => undefined); } }
}
export default appOf({ name: NAME, kind: KIND, only: ONLY,
  own: (env: GroupEnv) => ({ rescue: async (what, ...a) => env.RESCUE && env.COPIES ? tell(env, "RESCUE", "all", { do: what, a }) : null, house: async (what) => env.TWIN && env.MOVING ? tell(env, "MOVING", "all", { do: what }) : null }) });
