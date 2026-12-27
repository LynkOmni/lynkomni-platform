/** The same engine on Cloudflare. Email Routing hands each email to `email()`. Every mailbox and company is a small machine with a
 * database of its own (a Durable Object), the originals lie in R2, and an alarm wakes a mailbox when it has something to do. */
import { Company, Registry, NO_LIMITS } from "../../src/company.js";
import { Mailbox } from "../../src/mailbox.js";
import { PostRoom, type Far, type Outgoing, type World } from "../../src/post.js";
import { Keeper, type Blobs, type Sql, type Value } from "../../src/store.js";
import { NO_PROOF, type Proof, type Verdict } from "../../src/parcel.js";
import { headerOf, readMail } from "../../src/mime.js";
import { join } from "../../src/bytes.js";
import { Office, type Carrier } from "../../src/office.js";
import { Outbox, type Answer, type Load } from "../../src/outbox.js";
import { domainOf } from "../../src/address.js";

// The few parts of Cloudflare the engine uses, written down here so it type-checks with no download.
interface Cursor { toArray(): Record<string, Value>[] }
export interface Storage { sql: { exec(q: string, ...p: Value[]): Cursor }; transactionSync<T>(f: () => T): T; setAlarm(at: number): Promise<void>; getAlarm(): Promise<number | null> }
export interface State { id: { name?: string }; storage: Storage }
interface Stub { fetch(url: string, init: { method: string; body: string }): Promise<Response> }
export interface Namespace { idFromName(n: string): unknown; get(id: unknown): Stub }
export interface Bucket { put(k: string, b: Uint8Array, o?: { onlyIf?: { etagDoesNotMatch: string } }): Promise<unknown>; get(k: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>; delete(k: string): Promise<void>; list(o: { prefix: string; limit?: number; cursor?: string }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }> }
/** Cloudflare Email Service. While this binding is not set up, nothing can leave. */
export interface Sender { send(m: unknown): Promise<{ messageId?: string }> }
export interface Env { OUTBOX?: Namespace; SENDER?: Sender; MAILBOX: Namespace; COMPANY: Namespace; REGISTRY: Namespace; MAIL: Bucket }
export interface CloudMail { from: string; to: string; raw: ReadableStream<Uint8Array>; rawSize: number; setReject(why: string): void }

export class CloudSql implements Sql {
  constructor(private s: Storage) {}
  /** Cloudflare counts the index lines it writes as well, so changed rows are counted by asking for them back. */
  run(sql: string, ...p: Value[]): number { const counted = /^\s*(INSERT|UPDATE|DELETE)/i.test(sql) && !/\b(INTO|FROM|UPDATE)\s+words\b/i.test(sql); return this.s.sql.exec(counted ? sql + " RETURNING 1 AS x" : sql, ...p).toArray().length; }
  all<T>(sql: string, ...p: Value[]): T[] { return this.s.sql.exec(sql, ...p).toArray() as T[]; }
  tx<T>(f: () => T): T { return this.s.transactionSync(f); }
}
export class CloudBlobs implements Blobs {
  constructor(private b: Bucket) {}
  async put(k: string, x: Uint8Array): Promise<void> { await this.b.put(k, x); }
  async putNew(k: string, x: Uint8Array): Promise<void> { await this.b.put(k, x, { onlyIf: { etagDoesNotMatch: "*" } }); }
  async get(k: string): Promise<Uint8Array | null> { const o = await this.b.get(k); return o ? new Uint8Array(await o.arrayBuffer()) : null; }
  async del(k: string): Promise<void> { await this.b.delete(k); }
  async list(prefix: string, limit = 100_000): Promise<string[]> { const out: string[] = []; let cursor: string | undefined; do { const r = await this.b.list({ prefix, limit: Math.min(1000, limit - out.length), ...(cursor ? { cursor } : {}) }); out.push(...r.objects.map((o) => o.key)); cursor = r.truncated ? r.cursor : undefined; } while (cursor && out.length < limit); return out; }
}
/** Calls a machine of ours by its name. What it answers, and what goes wrong there, comes back as if it had happened here. */
function far<T>(ns: Namespace, name: string): Far<T> {
  return new Proxy({}, { get: (_t, k) => async (...a: unknown[]) => {
    const r = await ns.get(ns.idFromName(name)).fetch(`https://mail/${encodeURIComponent(name)}`, { method: "POST", body: JSON.stringify({ do: k, a }) }), got = JSON.parse(await r.text()) as { v?: unknown; e?: string };
    if (got.e !== undefined) throw new Error(got.e); return got.v;
  } }) as Far<T>;
}
export const make = { message: async (from: string, to: string, raw: Uint8Array): Promise<unknown> => new (await import("cloudflare:email")).EmailMessage(from, to, new Response(raw as Uint8Array<ArrayBuffer>).body!) };
/** What Cloudflare answers. It says "taken", never "arrived": what became of the email is told later. It seals the email itself, takes at
 * most 25 MiB, and sends only for a domain that is set up there, so an email passed on for a stranger goes out through our own server. */
export class CloudCarrier implements Carrier {
  constructor(private s: Sender) {}
  async carry(l: Load, raw: Uint8Array): Promise<Answer[]> {
    const from = l.from || (readMail(raw).from[0]?.address ?? ""), all = (code: number, words: string): Answer[] => l.to.map((address) => ({ address, how: "never", code, words }));
    if (raw.length > 25 * 1024 * 1024) return all(552, "This email is too large. Please send the files as a link."); if (!domainOf(from)) return all(550, "no_sender");
    return Promise.all(l.to.map(async (address): Promise<Answer> => {
      try { const r = await this.s.send(await make.message(from, address, raw)); return { address, how: "handed", code: 250, words: "", ref: r?.messageId ?? "" }; }
      catch (e) { const code = (e as { code?: string }).code ?? "", words = e instanceof Error ? e.message : String(e); return { address, how: /^E_(RECIPIENT_(SUPPRESSED|NOT_ALLOWED)|CONTENT_TOO_LARGE|VALIDATION_ERROR|FIELD_MISSING|HEADERS?_.*)$/.test(code) ? "never" : "later", code: code === "E_CONTENT_TOO_LARGE" ? 552 : 0, words: code ? `${code}: ${words}` : words }; }
    }));
  }
}
const here = <T extends object>(o: T): Far<T> => new Proxy({}, { get: (_t, k) => async (...a: unknown[]) => (o as Record<string, (...x: unknown[]) => unknown>)[k as string]!(...a) }) as Far<T>;
function office(env: Env, me?: { name: string; box: Outbox }): Office | null {
  if (!env.SENDER || !env.OUTBOX) return null; const ns = env.OUTBOX;
  return new Office({ blobs: new CloudBlobs(env.MAIL), carrier: new CloudCarrier(env.SENDER), seals: async () => [], outbox: (c, l) => me?.name === `${c}/${l}` ? here(me.box) : far<Outbox>(ns, `${c}/${l}`), mailbox: (c, id) => far<Mailbox>(env.MAILBOX, `${c}/${id}`),
    ready: async (c, l) => { if (me?.name !== `${c}/${l}`) await far<{ poke(): void }>(ns, `${c}/${l}`).poke(); }, wake: async (c, id) => { await far<{ poke(): void }>(env.MAILBOX, `${c}/${id}`).poke(); } });
}
function world(env: Env, me?: { name: string; box: Mailbox }): World {
  const blobs = new CloudBlobs(env.MAIL);
  return {
    registry: () => far<Registry>(env.REGISTRY, "all"), company: (id) => far<Company>(env.COMPANY, id), keeper: (c, b) => new Keeper(blobs, c, b),
    mailbox: (c, id) => me?.name === `${c}/${id}` ? here(me.box) : far<Mailbox>(env.MAILBOX, `${c}/${id}`),
    send: async (c: string, m: Outgoing) => { const o = office(env); if (!o) throw new Error("sending_off"); await o.send(c, m, Date.now()); },              // while sending is not set up the job waits and nothing leaves
    alert: async () => undefined, wake: async (c, id) => { if (me?.name !== `${c}/${id}`) await (far<{ poke(): void }>(env.MAILBOX, `${c}/${id}`)).poke(); },
  };
}
/** A refusal goes back by its own short name. Anything else that broke stays in our own log and is only called broken. */
export function codeOf(e: unknown): string { const m = e instanceof Error ? /^([a-z][a-z_]{1,40})(: [^\n]{0,500})?$/.exec(e.message) : null; if (!m) console.error("mail", e); return m ? m[0] : "broken"; }
/** One machine that holds one thing and answers for it. Only the thing's own functions can be asked for. */
abstract class Machine<T extends object> {
  protected thing: T | null = null;
  constructor(protected state: State, protected env: Env) {}
  protected abstract make(name: string): T;
  protected open(name: string): T { return this.thing ??= this.make(name); }
  async fetch(q: { url: string; text(): Promise<string> }): Promise<Response> {
    const name = decodeURIComponent(new URL(q.url).pathname.slice(1));
    try {
      const { do: what, a } = JSON.parse(await q.text()) as { do: string; a: unknown[] }; if (what === "poke") { await this.poke(); return new Response("{}"); }
      const t = this.open(name) as Record<string, unknown>, f = Object.prototype.hasOwnProperty.call(Object.getPrototypeOf(t), what) || Object.prototype.hasOwnProperty.call(t, what) ? t[what] : undefined; if (typeof f !== "function" || what === "constructor") throw new Error("not_there");
      const v: unknown = await (f as (...x: unknown[]) => unknown).apply(t, a); await this.after(); return new Response(JSON.stringify({ v }));
    } catch (e) { return new Response(JSON.stringify({ e: codeOf(e) })); }
  }
  protected async poke(): Promise<void> { /* only a mailbox has an alarm */ }
  protected async after(): Promise<void> { /* only a mailbox has an alarm */ }
}
export class RegistryMachine extends Machine<Registry> { protected make(): Registry { return new Registry(new CloudSql(this.state.storage)); } }
export class CompanyMachine extends Machine<Company> { protected make(name: string): Company { return new Company(new CloudSql(this.state.storage), name, NO_LIMITS); } }
/** A machine that has things to do at a certain time. It remembers its own name, because an alarm doesn't say it. */
abstract class Timed<T extends { nextWake(): number | null }> extends Machine<T> {
  protected abstract build(s: CloudSql, name: string): T;
  protected abstract due(name: string, thing: T, now: number): Promise<void>;
  protected make(name: string): T { const s = new CloudSql(this.state.storage); s.run("CREATE TABLE IF NOT EXISTS me (name TEXT NOT NULL)"); if (!s.all("SELECT 1 FROM me").length) s.run("INSERT INTO me (name) VALUES (?)", name); return this.build(s, name); }
  private async set(at: number | null): Promise<void> { if (at === null) return; const now = await this.state.storage.getAlarm(); if (now === null || at < now) await this.state.storage.setAlarm(at); }
  protected override async poke(): Promise<void> { await this.set(Date.now()); }
  protected override async after(): Promise<void> { await this.set(this.thing!.nextWake()); }
  /** The alarm: what the clock does, then the jobs. Cloudflare calls it again when it fails, and doing it twice is safe. */
  async alarm(): Promise<void> {
    const name = this.thing || (await this.named()) ? (new CloudSql(this.state.storage).all<{ name: string }>("SELECT name FROM me")[0]?.name ?? "") : ""; if (!name) return;
    const box = this.open(name); await this.due(name, box, Date.now()); await this.set(box.nextWake());
  }
  private async named(): Promise<boolean> { return new CloudSql(this.state.storage).all("SELECT 1 FROM sqlite_master WHERE name = 'me'").length > 0; }
}
export class MailboxMachine extends Timed<Mailbox> {
  protected build(s: CloudSql, name: string): Mailbox { return new Mailbox(s, name.split("/")[1]!); }
  protected async due(name: string, box: Mailbox, now: number): Promise<void> { const [c, id] = name.split("/") as [string, string]; box.tick(now); await new PostRoom(world(this.env, { name, box })).work(c, id, now, 200); }
}
export class OutboxMachine extends Timed<Outbox> {
  protected build(s: CloudSql): Outbox { return new Outbox(s); }
  protected async due(name: string, box: Outbox, now: number): Promise<void> { const [c, lane] = name.split("/") as [string, string]; box.tidy(now); await office(this.env, { name, box })?.work(c, lane, now, 200); }
}
/** Cloudflare checks the sender before it hands us the email, and writes the result on top. Only the first such line counts: any other
 * may have been written by the sender. */
export function cloudProof(raw: Uint8Array): Proof {
  const h = headerOf(readMail(raw).headers, "authentication-results"); if (!/^\s*mx\.cloudflare\.net\s*;/i.test(h)) return NO_PROOF;
  const got = (k: string): Verdict => { const v = new RegExp(`(?:^|[;\\s])${k}=([a-z]+)`, "i").exec(h)?.[1]?.toLowerCase(); return v === "pass" || v === "fail" || v === "softfail" || v === "none" ? v : v ? "error" : "none"; };
  const policy = /dmarc=\w+[^;]*?\bpolicy\.dmarc=(none|quarantine|reject)/i.exec(h)?.[1]?.toLowerCase() as Proof["policy"] | undefined;
  return { ...NO_PROOF, spf: got("spf"), dkim: got("dkim"), dmarc: got("dmarc"), policy: policy ?? "none", seals: [...h.matchAll(/dkim=pass[^;]*?\bheader\.d=([a-z0-9.-]+)/gi)].map((m) => m[1]!.toLowerCase()) };
}
export default {
  /** When keeping it fails this throws: Cloudflare then tells the sender to try again, and trying again never makes a second copy. */
  async email(m: CloudMail, env: Env): Promise<void> {
    const parts: Uint8Array[] = [], r = m.raw.getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); }
    const raw = join(parts), a = await new PostRoom(world(env)).receive({ from: m.from, to: [m.to], raw, proof: cloudProof(raw), at: Date.now() });
    if (!a.ok) { if (a.again) throw new Error(a.text); m.setReject(a.text); }
  },
};
