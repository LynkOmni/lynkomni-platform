/** The same engine on Cloudflare. Email Routing hands each email to `email()`. Every mailbox and company is a small machine with a
 * database of its own (a Durable Object), the originals lie in R2, and an alarm wakes a mailbox when it has something to do. */
import { webDns, type Dns } from "../../src/dns.js"; import type { Seal } from "../../src/dkim.js"; import { NO_HOME, type Home } from "../../src/domain.js";
import { LockedBlobs, openRing, type Ring } from "../../src/vault.js"; import { hushOf, HushSql, type Hush } from "../../src/hush.js";
import { homeOf } from "../../src/place.js";
import { Api, tellAll, type ApiWorld, type AppKind, type Call } from "../../src/api.js";
import { apiWorld, wayBackMail } from "../../src/notice.js";
import { SignIn } from "../../src/signin.js";
import { Shares } from "../../src/share.js";
import { Front } from "../../src/front.js"; import type { Places } from "../../src/ownlook.js"; import { byeSoon, SOLD } from "../../src/sold.js"; import { Closer } from "../../src/closing.js"; import { cloudPlaces } from "./places.js";
import { readUpTo, type Fetcher, type Poster } from "../../src/outside.js"; import type { Talk } from "../../src/sso.js"; import { Ground, headed, HERE, houseOf, Mover, RegionBlobs, regionIn, REGIONS, ROAMS, seenBy, type After, type Kind, type Page, type RegionState } from "../../src/region.js";
import { lynkRule } from "../rule.js";
import { Company, Registry, NO_LIMITS } from "../../src/company.js";
import { Mailbox } from "../../src/mailbox.js";
import { PostRoom, type Far, type Outgoing, type World } from "../../src/post.js";
import { Keeper, type Blobs, type Sql, type Value } from "../../src/store.js";
import { NO_PROOF, type Proof, type Verdict } from "../../src/parcel.js";
import { headerOf, readMail } from "../../src/mime.js";
import { base64, join, sha256Hex, unbase64, utf8 } from "../../src/bytes.js";
import { Office, type Carrier } from "../../src/office.js";
import { Outbox, type Answer, type Load } from "../../src/outbox.js";
import { buildMail } from "../../src/build.js";
import { domainOf } from "../../src/address.js";
import { PushKey, ring, type PushAsk } from "../../src/push.js";
import type { Dial } from "../../src/old.js";
import { DeskLine, sealed, sealedHead } from "../../src/ticket.js"; import { HouseMove, type HouseState } from "../../src/removal.js"; import { Checked, type CheckKeep, type CheckKey } from "../../src/checked.js"; import { Watch, WATCH, type Part, type Watched } from "../../src/watch.js"; import { MarkLine, PlanLine, StopLine, WorkLine } from "../../src/side.js";

// The few parts of Cloudflare the engine uses, written down here so it type-checks with no download.
interface Cursor { toArray(): Record<string, Value>[] }
export interface Storage { sql: { exec(q: string, ...p: Value[]): Cursor }; transactionSync<T>(f: () => T): T; setAlarm(at: number): Promise<void>; getAlarm(): Promise<number | null>; deleteAlarm(): Promise<void>; deleteAll(): Promise<void> }
export interface State { id: { name?: string; /** The region this machine never leaves. */ jurisdiction?: string }; storage: Storage }
interface Stub { fetch(url: string, init: { method: string; body: string }): Promise<Response> }
export interface Namespace { idFromName(n: string): unknown; get(id: unknown): Stub; /** The same machines, held in one region: another machine for the same name. */ jurisdiction?(region: string): Namespace }
export interface Bucket { put(k: string, b: Uint8Array, o?: { onlyIf?: { etagDoesNotMatch: string } }): Promise<unknown>; get(k: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>; delete(k: string): Promise<void>; list(o: { prefix: string; limit?: number; cursor?: string; startAfter?: string }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }> }
/** Cloudflare Email Service. While this binding is not set up, nothing can leave. */
export interface Sender { send(m: unknown): Promise<{ messageId?: string }> }
/** The page itself, put beside the worker when it is set up. */
export interface Assets { fetch(r: Request): Promise<Response> }
/** SITE is the address people type (a web name of its own, or a path on one it shares), ALSO further ways in on the same name with a space between them, APP the name they see, KIND which of the two apps this is. Without them there is no web side at all. */
export interface Env { /** How many people outside the whole app may write to in a day, as text, for the app that is sold. */ DAY_MOST?: string; /** A second storage, for safety copies, best with another provider. */ COPIES?: Bucket; /** Our own watch: its machine, and as text whom it calls and what it looks at: {"to", "from", "post": a web address that rings a phone, "companies"}. */ WATCH?: Namespace; WATCH_TO?: string; /** The LynkOmni account people sign up with, in the app that is sold, as text: {"issuer", "client", "secret", "free", "brands"}. A secret. */ HOUSE?: string; /** LynkOmni's plans, as text: {"url", "key", "opens"}. Each company's own key is made from it. A secret. */ DESK_KEY?: string; PLANS?: string; /** The list of checked businesses, as text: {"url": where a part lies, "keys": the open keys of LynkCheck}. */ CHECKS?: string; /** LynkCheck for each company that may ask for the mark, as text: {"company": {"url", "key", "opens"}}. A secret. */ MARKS?: string; /** The regions a company can choose, with a space between them ("eu us"). Each needs its own storage beside it: MAIL_EU, MAIL_US, made in that region. */ REGIONS?: string; MAIL_EU?: Bucket; MAIL_US?: Bucket; /** Carries a company from one region to another. */ MOVER?: Namespace; /** What the places in this house are called, "b:" for a second one. Left out: this is the first. */ PLACE?: string; /** The other house, while the whole system moves, as text: {"url", "key", "place", "first": true if that one is the older}. A secret. */ TWIN?: string; /** Empties accounts that are closed for good, in the app that is sold. */ CLOSER?: Namespace; /** Brings the whole system here from other servers. */ MOVING?: Namespace; /** What the server does itself where it isn't Cloudflare (hosts/node/machines.ts): how email leaves, how it is sealed, and how the outside world is asked without ever reaching our own machines. */ OWN?: { carrier: Carrier; seals: (company: string, domain: string) => Promise<Seal[]>; fetcher: Fetcher; poster: Poster; push: PushAsk; dial: Dial; talk: Talk; dns: Dns; signin?: Partial<ConstructorParameters<typeof SignIn>[1]> }; /** The master keys of our own lock on everything stored, as text (openRing in vault.ts). A secret. Lost, nothing stored can be read again, so a copy lies in a second safe place. */ VAULT_KEYS?: string; /** "1": this system already held mail before it had keys, so databases without one stay as they are. */ VAULT_LATER?: string; SITE?: string; ALSO?: string; /** The private key for alerts on closed devices (PushKey.fresh). A secret; without it nobody is asked. */ PUSH_KEY?: string; /** The help desk of each company, as text: {"company": {"url", "key"}}. A secret. */ DESKS?: string; /** The domains whose alerts are sent to the mailbox a company chose for their kind, with commas between. */ /** Where clients' own web addresses are set up: {"target", "zone", "key"}. */ PLACES?: string; /** The lists of dangerous places we may ask, with commas between. Most want a contract from a company that asks a lot. */ LINK_LISTS?: string; ALERTS?: string; /** The other services of a business that hand over their automatic emails, to go out in its own name: {"company": {"key"}}. A secret. */ AUTOS?: string; /** The list of everybody who stopped the offers of a business, kept outside its mail, as text like DESKS. A secret. */ STOPS?: string; /** The services an email can become work in, as text like DESKS, with the host their links open at ("opens"). A secret. */ WORKS?: string; /** Where a company's domain sends its mail, as text: {"mx": [{"host", "order"}], "spf", "keys": [{"selector", "record"}], "reports"}. */ HOME?: string; APP?: string; KIND?: "own" | "sold"; ASSETS?: Assets; SIGNIN?: Namespace; SHARES?: Namespace; OUTBOX?: Namespace; SENDER?: Sender; MAILBOX: Namespace; COMPANY: Namespace; REGISTRY: Namespace; MAIL: Bucket }
export interface CloudMail { from: string; to: string; raw: ReadableStream<Uint8Array>; rawSize: number; setReject(why: string): void }

/** The lists of words are tables of another kind: they never give back what was changed in them. */
export const WORD_LISTS = ["words", "inside"]; const OF_WORDS = new RegExp(`\\b(INTO|FROM|UPDATE)\\s+(${WORD_LISTS.join("|")})\\b`, "i");
export class CloudSql implements Sql {
  constructor(private s: Storage) {}
  /** Cloudflare counts the index lines it writes as well, so changed rows are counted by asking for them back. */
  run(sql: string, ...p: Value[]): number { const counted = /^\s*(INSERT|UPDATE|DELETE)/i.test(sql) && !OF_WORDS.test(sql); return this.s.sql.exec(counted ? sql + " RETURNING 1 AS x" : sql, ...p).toArray().length; }
  all<T>(sql: string, ...p: Value[]): T[] { return this.s.sql.exec(sql, ...p).toArray() as T[]; }
  tx<T>(f: () => T): T { return this.s.transactionSync(f); }
}
export class CloudBlobs implements Blobs {
  constructor(private b: Bucket, private env?: Env) {}
  private async told<T>(part: Part, f: () => Promise<T>): Promise<T> { try { return await f(); } catch (e) { if (this.env) broken(this.env, part, e); throw e; } }
  async put(k: string, x: Uint8Array): Promise<void> { await this.told("write", () => this.b.put(k, x)); }
  async putNew(k: string, x: Uint8Array): Promise<void> { await this.told("write", () => this.b.put(k, x, { onlyIf: { etagDoesNotMatch: "*" } })); }
  async get(k: string): Promise<Uint8Array | null> { return this.told("read", async () => { const o = await this.b.get(k); return o ? new Uint8Array(await o.arrayBuffer()) : null; }); }
  async del(k: string): Promise<void> { await this.b.delete(k); }
  async list(prefix: string, limit = 100_000): Promise<string[]> { const out: string[] = []; let cursor: string | undefined; do { const r = await this.b.list({ prefix, limit: Math.min(1000, limit - out.length), ...(cursor ? { cursor } : {}) }); out.push(...r.objects.map((o) => o.key)); cursor = r.truncated ? r.cursor : undefined; } while (cursor && out.length < limit); return out; }
}
/** Tells our own watch what broke, at once and without waiting for it. When the same part breaks again and again, it is told every ten seconds how often. */
const breaks = new Map<Part, { n: number; at: number }>(), DATA = /database|sqlite|\bdisk\b|\bsql\b/i, ROOMS: Partial<Record<Room, Part>> = { REGISTRY: "register", SIGNIN: "sign_in", COMPANY: "company", MAILBOX: "mailbox", SHARES: "mailbox", OUTBOX: "mailbox" };
function broken(env: Env, part: Part, e: unknown): void {
  if (!env.WATCH) return; const words = e instanceof Error ? e.message : String(e), p = DATA.test(words) ? "database" : part, b = breaks.get(p) ?? { n: 0, at: 0 }, now = Date.now(); b.n++; breaks.set(p, b); if (now >= b.at && now - b.at < 10_000) return; const n = b.n; b.n = 0; b.at = now;
  void (async () => { await env.WATCH!.get(env.WATCH!.idFromName("all")).fetch("https://mail/all", { method: "POST", body: JSON.stringify({ do: "hear", a: [p, words, n] }) }); })().catch(() => { b.n += n; b.at = 0; });
}
/** Says that a part works, which matters when it was broken: at once if this program saw it break, and otherwise now and then. */
function works(env: Env, part: Part): void { if (!env.WATCH) return; const b = breaks.get(part) ?? { n: 0, at: 0 }, last = worked.get(part) ?? 0, now = Date.now(); if (b.at <= last && now >= last && now - last < 300_000) return; worked.set(part, now); void (async () => { await env.WATCH!.get(env.WATCH!.idFromName("all")).fetch("https://mail/all", { method: "POST", body: JSON.stringify({ do: "well", a: [part] }) }); })().catch(() => { worked.delete(part); }); }
const worked = new Map<Part, number>();
/** Calls between machines travel as text, so the bytes of a file are written as text on the way and are bytes again on the other side. */
const pack = (x: unknown): string => JSON.stringify(x, (_k, v: unknown) => v instanceof Uint8Array ? { "\u0000bytes": base64(v) } : v), unpack = (t: string): unknown => JSON.parse(t, (_k, v: unknown) => v && typeof v === "object" && typeof (v as Record<string, unknown>)["\u0000bytes"] === "string" ? unbase64(utf8((v as Record<string, string>)["\u0000bytes"]!)) : v);
type Room = "REGISTRY" | "SIGNIN" | "MOVER" | "CLOSER" | "MOVING" | Kind; const CENTRE: readonly string[] = ["REGISTRY", "SIGNIN", "CLOSER"]; const wait = (ms: number): Promise<void> => new Promise((ok) => { setTimeout(ok, ms); }); /** How long a call waits before it asks a machine again that is being moved. */ export const PATIENCE = { ms: 250 };
/** How long a program may go by what it heard about a company's region, and how long a move waits until every program has heard of a change. */
export const HEARD = 30_000, TOLD = 75_000;
const heard = new Map<string, { v: RegionState; at: number }>(), listed = (env: Env): string[] => (env.REGIONS ?? "").split(/\s+/).filter((x) => (REGIONS as readonly string[]).includes(x) && bucketOf(env, x) && env.MOVER);
const bucketOf = (env: Env, region: string): Bucket | undefined => region === "eu" ? env.MAIL_EU : region === "us" ? env.MAIL_US : env.MAIL;
/** Where a company is. Without regions there is nothing to ask and nothing is asked. */
async function whereIs(env: Env, company: string, fresh = false): Promise<RegionState> { const p = env.PLACE ?? ""; if (!env.REGIONS && !env.TWIN) return p ? { ...HERE, at: p, born: p } : HERE; const now = Date.now(), who = `${p} ${company}`, had = heard.get(who); if (had && !fresh && had.at > now - HEARD && had.at <= now) return had.v; const v = await far<Registry>(env, "REGISTRY", "all").regionOf(company); if (heard.size > 5000) heard.clear(); heard.set(who, { v, at: now }); return v; }
// ---- two houses, while the whole system moves
interface Twin { url: string; key: string; place: string; first?: boolean } const twins = new Map<string, Twin>();
const twinOf = (env: Env): Twin | null => { if (!env.TWIN) return null; let t = twins.get(env.TWIN); if (!t) { t = JSON.parse(env.TWIN) as Twin; if (!/^https:/.test(t.url) || t.key.length < 32 || t.place === (env.PLACE ?? "")) throw new Error("twin_wrong"); twins.set(env.TWIN, t); } return t; };
/** The sealed line to the other house. */
export const line = { post: async (url: string, headers: Record<string, string>, body: string): Promise<{ status: number; text: string }> => { const r = await fetch(url, { method: "POST", headers, body, redirect: "manual", signal: AbortSignal.timeout(60_000) }); return { status: r.status, text: await r.text() }; } };
async function across(env: Env, m: object): Promise<string> { const t = twinOf(env)!, body = pack(m), r = await line.post(t.url, { "content-type": "application/json", ...await sealedHead(t.key, body, Date.now()) }, body); if (r.status !== 200) throw new Error("house_away"); return r.text; }
/** The storage of one place, wherever that is, as it lies there and without our own lock on it. */
type Shelf = Blobs & { some(prefix: string, after: string, n: number): Promise<string[]> };
function shelf(env: Env, place: string): Shelf {
  if (houseOf(place) !== (env.PLACE ?? "")) { const ask = async (what: string, ...a: unknown[]): Promise<unknown> => { const g = unpack(await across(env, { shelf: place, do: what, a })) as { v?: unknown; e?: string }; if (g.e !== undefined) throw new Error(g.e); return g.v; }; return { put: async (k, b) => { await ask("put", k, b); }, putNew: async (k, b) => { await ask("putNew", k, b); }, get: async (k) => await ask("get", k) as Uint8Array | null, del: async (k) => { await ask("del", k); }, list: async (p, n) => await ask("list", p, n) as string[], some: async (p, x, n) => await ask("some", p, x, n) as string[] }; }
  const b = bucketOf(env, regionIn(place)); if (!b) throw new Error("region_unknown"); return shelfOf(b, env);
}
function shelfOf(b: Bucket, env: Env): Shelf { return Object.assign(new CloudBlobs(b, env), { some: async (prefix: string, after: string, n: number): Promise<string[]> => (await b.list({ prefix, limit: n, ...(after ? { startAfter: after } : {}) })).objects.map((o) => o.key) }); }
/** Every place there is, in this house and in the other. */
const places = (env: Env): string[] => { const l = ["", ...(env.REGIONS ? listed(env) : [])], t = twinOf(env); return [...l.map((r) => (env.PLACE ?? "") + r), ...(t ? l.map((r) => t.place + r) : [])]; };
/** What the two houses must have in common before anything moves: the program, the keys, and what they are. */
async function marksOf(env: Env): Promise<Record<string, string>> { const page = env.ASSETS && env.SITE ? await env.ASSETS.fetch(new Request(new URL("/index.html", env.SITE))).then((r) => r.ok ? r.text() : "", () => "") : ""; return Object.fromEntries(await Promise.all(([["keys", env.VAULT_KEYS], ["desk", env.DESK_KEY], ["alerts", env.PUSH_KEY], ["site", env.SITE], ["kind", env.KIND], ["regions", env.REGIONS], ["program", page]] as const).map(async ([k, v]) => [k, await sha256Hex(utf8(v ?? ""))]))) as Record<string, string>; }
/** The other house asks. Only one that knows the key is heard. */
async function answerTwin(r: Request, env: Env): Promise<Response> {
  const t = twinOf(env)!, body = await r.text(); if (!await sealed(t.key, body, { time: r.headers.get("x-mail-time") ?? "", seal: r.headers.get("x-mail-seal") ?? "" }, Date.now())) return new Response("", { status: 403 });
  const m = unpack(body) as { room?: Room; place?: string; name?: string; body?: string; shelf?: string; do?: string; a?: unknown[]; same?: boolean };
  try {
    if (m.same) return new Response(pack({ v: await marksOf(env) })); const own_ = m.shelf ?? m.place ?? "?"; if (houseOf(own_) !== (env.PLACE ?? "")) throw new Error("house_wrong");
    if (m.shelf !== undefined) { const s = shelf(env, m.shelf) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>; if (!["put", "putNew", "get", "del", "list", "some"].includes(m.do ?? "")) throw new Error("not_there"); return new Response(pack({ v: await s[m.do!]!(...m.a ?? []) })); }
    return new Response(pack(await call(env, m.room!, m.place!, m.name!, m.body!)));
  } catch (e) { return new Response(JSON.stringify({ e: codeOf(e) })); }
}
/** Where the machines that belong to no company were found last. */
const centre = new Map<string, string>();
async function call(env: Env, room: Room, place: string, name: string, body: string): Promise<{ v?: unknown; e?: string }> { if (houseOf(place) !== (env.PLACE ?? "")) { if (!twinOf(env)) throw new Error("house_away"); return unpack(await across(env, { room, place, name, body })) as { v?: unknown; e?: string }; } const region = regionIn(place), all = env[room]!, ns = region ? all.jurisdiction!(region) : all; try { return unpack(await (await ns.get(ns.idFromName(name)).fetch(`https://mail/${encodeURIComponent(name)}`, { method: "POST", body })).text()) as { v?: unknown; e?: string }; } catch (e) { const p = ROOMS[room]; if (p) broken(env, p, e); throw e; } }
/** Calls a machine of ours by its name, in the region where its company is. One that has moved says where to; one that is being moved this moment is asked again for a while. What it answers, and what goes wrong there, comes back as if it had happened here. */
function far<T>(env: Env, room: Room, name: string): Far<T> {
  return new Proxy({}, { get: (_t, k) => async (...a: unknown[]) => {
    const body = pack({ do: k, a }); const mid = CENTRE.includes(room), spot = `${env.PLACE ?? ""} ${room === "CLOSER" ? "REGISTRY all" : `${room} ${name}`}`; let region = (env.REGIONS || env.TWIN || env.PLACE) && ROAMS.includes(room) ? (await whereIs(env, name.split("/")[0]!)).at : mid ? centre.get(spot) ?? env.PLACE ?? "" : env.PLACE ?? "", got = await call(env, room, region, name, body);
    for (let n = 0; n < 40 && got.e !== undefined && /^place_(moved|shut)\b/.test(got.e); n++) { const to = /^place_moved: ([\w:]*)$/.exec(got.e); if (to) { region = to[1]!; if (mid) { if (centre.size > 5000) centre.clear(); centre.set(spot, region); } } if (!to || n > 2) await wait(PATIENCE.ms); got = await call(env, room, region, name, body); }
    if (got.e !== undefined) throw new Error(got.e); return got.v;
  } }) as Far<T>;
}
export const make = { message: async (from: string, to: string, raw: Uint8Array): Promise<unknown> => new (await import("cloudflare:email")).EmailMessage(from, to, new Response(raw as Uint8Array<ArrayBuffer>).body!) };
/** What Cloudflare answers. It says "taken", never "arrived": what became of the email is told later. It seals the email itself, takes at
 * most 25 MiB, and sends only for a domain that is set up there, so an email passed on for a stranger goes out through our own server. */
export class CloudCarrier implements Carrier {
  constructor(private s: Sender, private env?: Env) {}
  async carry(l: Load, raw: Uint8Array): Promise<Answer[]> {
    const from = l.from || (readMail(raw).from[0]?.address ?? ""), all = (code: number, words: string): Answer[] => l.to.map((address) => ({ address, how: "never", code, words }));
    if (raw.length > 25 * 1024 * 1024) return all(552, "This email is too large. Please send the files as a link."); if (!domainOf(from)) return all(550, "no_sender");
    return Promise.all(l.to.map(async (address): Promise<Answer> => {
      try { const r = await this.s.send(await make.message(from, address, raw)); if (this.env) works(this.env, "way_out"); return { address, how: "handed", code: 250, words: "", ref: r?.messageId ?? "" }; }
      catch (e) { const code = (e as { code?: string }).code ?? ""; if (this.env && !/^E_(RECIPIENT|CONTENT|VALIDATION|FIELD|HEADER)/.test(code)) broken(this.env, "way_out", e); const words = e instanceof Error ? e.message : String(e); return { address, how: /^E_(RECIPIENT_(SUPPRESSED|NOT_ALLOWED)|CONTENT_TOO_LARGE|VALIDATION_ERROR|FIELD_MISSING|HEADERS?_.*)$/.test(code) ? "never" : "later", code: code === "E_CONTENT_TOO_LARGE" ? 552 : 0, words: code ? `${code}: ${words}` : words }; }
    }));
  }
}
const here = <T extends object>(o: T): Far<T> => new Proxy({}, { get: (_t, k) => async (...a: unknown[]) => (o as Record<string, (...x: unknown[]) => unknown>)[k as string]!(...a) }) as Far<T>;
/** The storage, in the region of each company, with our own lock on it as soon as the master key is there. */
let vault: { text: string; env: Env; b: Blobs } | null = null; let masters: { text: string; r: Promise<Ring> } | null = null; const ringOf = (env: Env): Promise<Ring> | null => { if (!env.VAULT_KEYS) return null; if (masters?.text !== env.VAULT_KEYS) { masters = { text: env.VAULT_KEYS, r: openRing(env.VAULT_KEYS) }; masters.r.catch(() => undefined); } return masters!.r; };
function blobsOf(env: Env): Blobs { const plain = (): Blobs => env.REGIONS || env.TWIN ? new RegionBlobs((x) => shelf(env, x), (c) => whereIs(env, c)) : new CloudBlobs(env.MAIL, env); if (!env.VAULT_KEYS) return plain(); if (vault?.text !== env.VAULT_KEYS || vault.env.MAIL !== env.MAIL || vault.env.TWIN !== env.TWIN) vault = { text: env.VAULT_KEYS, env, b: new LockedBlobs(plain(), openRing(env.VAULT_KEYS)) }; return vault.b; }
function office(env: Env, me?: { name: string; box: Outbox }): Office | null {
  if (!env.SENDER && !env.OWN || !env.OUTBOX) return null;
  return new Office({ blobs: blobsOf(env), carrier: env.OWN?.carrier ?? new CloudCarrier(env.SENDER!, env), seals: async (c, d) => await env.OWN?.seals(c, d) ?? [], outbox: (c, l) => me?.name === `${c}/${l}` ? here(me.box) : far<Outbox>(env, "OUTBOX", `${c}/${l}`), company: (c) => far<Company>(env, "COMPANY", c), mailbox: (c, id) => far<Mailbox>(env, "MAILBOX", `${c}/${id}`),
    ready: async (c, l) => { if (me?.name !== `${c}/${l}`) await far<{ poke(): void }>(env, "OUTBOX", `${c}/${l}`).poke(); }, wake: async (c, id) => { await far<{ poke(): void }>(env, "MAILBOX", `${c}/${id}`).poke(); } });
}
let own: { text: string; key: Promise<PushKey> } | null = null;
function pushKey(env: Env): Promise<PushKey> | null { if (!env.PUSH_KEY || !env.SITE) return null; if (own?.text !== env.PUSH_KEY) own = { text: env.PUSH_KEY, key: PushKey.of(env.PUSH_KEY, env.SITE) }; return own.key; }
const cloudPush: PushAsk = async (url, headers, body) => { const r = await fetch(url, { method: "POST", headers, body: body as Uint8Array<ArrayBuffer>, redirect: "manual", signal: AbortSignal.timeout(10_000) }); await r.body?.cancel(); return r.status; };
const cloudDns = webDns(async (u) => { const r = await fetch(u, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error("no_answer"); return r.text(); });
export { world as cloudWorld, far as cloudFar };
/** Sends a company on its way. The one who carries it lies where it goes. */
async function sendOn(env: Env, company: string, to: string): Promise<void> { const r = await far<Registry>(env, "REGISTRY", "all").regionGo(company, to, Date.now()); heard.delete(`${env.PLACE ?? ""} ${company}`); await carrying(env, company, r); }
/** Whoever carries it is told, once more if need be: the first time it may not have heard. */
async function carrying(env: Env, company: string, r: RegionState): Promise<void> { if (r.phase === "going") await call(env, "MOVER", r.other!, company, pack({ do: "go", a: [r.at, r.other] })); }
function world(env: Env, me?: { name: string; box: Mailbox }): World {
  const blobs = blobsOf(env);
  return {
    ...(env.KIND === "sold" && Number(env.DAY_MOST) > 0 ? { dayMost: Number(env.DAY_MOST) } : {}),
    ...(listed(env).length ? { regions: { list: listed(env), of: async (c: string, fresh = false) => { const r = await whereIs(env, c, fresh); if (fresh) await carrying(env, c, r).catch(() => undefined); return seenBy(r); }, go: async (c: string, to: string) => { if (to && !listed(env).includes(to)) throw new Error("region_unknown"); await sendOn(env, c, houseOf((await whereIs(env, c, true)).at) + to); } } } : {}),
    dns: env.OWN?.dns ?? cloudDns, dial: env.OWN?.dial ?? cloudDial, talk: env.OWN?.talk ?? cloudTalk, site: env.SITE ? homeOf(env.SITE) : "", reports: env.HOME ? (JSON.parse(env.HOME) as Home).reports : "", alertsFrom: (env.ALERTS ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean), registry: () => far<Registry>(env, "REGISTRY", "all"), company: (id) => far<Company>(env, "COMPANY", id), keeper: (c, b) => new Keeper(blobs, c, b),
    mailbox: (c, id) => me?.name === `${c}/${id}` ? here(me.box) : far<Mailbox>(env, "MAILBOX", `${c}/${id}`),
    send: async (c: string, m: Outgoing) => { const o = office(env); if (!o) throw new Error("sending_off"); await o.send(c, m, Date.now()); },              // while sending is not set up the job waits and nothing leaves
    back: async (c, box, family, gone) => (await office(env)?.back(c, box, family, gone)) ?? gone,
    desk: async (c) => { const d = sideOf(env.DESKS, c); return d ? new DeskLine({ ...d, now: Date.now, post: sidePost }) : null; },
    work: async (c) => { const d = sideOf(env.WORKS, c); return d ? new WorkLine({ url: d.url, key: d.key, now: Date.now, post: sidePost }, d.opens ?? "") : null; },
    hold: async (c, id, on) => { if (env.SHARES) await far<Shares>(env, "SHARES", `${c}/${id}`).hold(on); },
    stops: async (c) => { const d = sideOf(env.STOPS, c); return d ? new StopLine({ ...d, now: Date.now, post: sidePost }) : null; },
    alert: async (c, box, family, vip, only) => { const k = pushKey(env); if (k) await ring(far<Company>(env, "COMPANY", c), await k, { mailbox: box, family, vip, now: Date.now(), ask: env.OWN?.push ?? cloudPush, ...(only ? { only } : {}) }); }, wake: async (c, id) => { if (me?.name !== `${c}/${id}`) await (far<{ poke(): void }>(env, "MAILBOX", `${c}/${id}`)).poke(); },
  };
}
/** Another service of the same business: where it is and the key only the two know. */
const autoKey = (all: string, company: string): string => { const l = JSON.parse(all) as Record<string, { key?: string } | undefined>; return Object.hasOwn(l, company) ? l[company]?.key ?? "" : ""; };
const sideOf = (all: string | undefined, company: string): { url: string; key: string; opens?: string } | undefined => all ? (JSON.parse(all) as Record<string, { url: string; key: string; opens?: string } | undefined>)[company] : undefined;
const sidePost = async (url: string, headers: Record<string, string>, body: string): Promise<{ status: number; text: string }> => { const r = await fetch(url, { method: "POST", headers, body, redirect: "manual", signal: AbortSignal.timeout(10_000) }); return { status: r.status, text: new TextDecoder().decode(await readUpTo(r.body as ReadableStream<Uint8Array> | null, 200_000)) }; };
/** A refusal goes back by its own short name. Anything else that broke stays in our own log and is only called broken. */
export function codeOf(e: unknown): string { const m = e instanceof Error ? /^([a-z][a-z_]{1,40})(: [^\n]{0,500})?$/.exec(e.message) : null; if (!m) console.error("mail", e); return m ? m[0] : "broken"; }
/** Whether the thing itself can do this, or what it is made from: never something every object can. */
const hasOwn = (t: object, what: string): boolean => { for (let o: object | null = t; o && o !== Object.prototype; o = Object.getPrototypeOf(o) as object | null) if (Object.prototype.hasOwnProperty.call(o, what)) return true; return false; };
/** One machine that holds one thing and answers for it. Only the thing's own functions can be asked for. */
abstract class Machine<T extends object> {
  protected thing: T | null = null; private busy = 0; private known = false;
  constructor(protected state: State, protected env: Env) {}
  protected abstract make(name: string): T;
  protected open(name: string): T { return this.thing ??= this.make(name); }
  /** The lock on what stands in this machine's own database (hush.ts); null without a master key. */ private hush: Hush | null | undefined; private locks: Promise<void> | null = null;
  protected sql(): Sql { const s = new CloudSql(this.state.storage); if (this.hush === undefined) throw new Error("hush_not_asked"); return this.hush ? new HushSql(s, this.hush) : s; }
  private async unlock(name: string): Promise<void> { if (this.hush !== undefined) return; await (this.locks ??= hushOf(new CloudSql(this.state.storage), ringOf(this.env), name, !!this.env.VAULT_LATER).then((h) => { this.hush = h; }).finally(() => { this.locks = null; })); }
  private anew(): void { this.thing = null; this.hush = undefined; }
  /** Whether this machine belongs to a company and goes with it from region to region. */ protected roams(): boolean { return false; }
  private ground(): Ground { return new Ground(new CloudSql(this.state.storage)); }
  /** Belongs to no company, and is the same one for both houses while the system moves. */ protected middle(): boolean { return false; }
  /** A machine that has moved sends everybody on, and nothing new begins in a region where the company isn't. */
  private async may(name: string): Promise<void> {
    const env = this.env; if (env.COPIES && this.ground().state(Date.now()).is === "shut") throw new Error("place_shut"); if (this.middle() && env.TWIN) { const g = this.ground(), p = g.state(Date.now()), t = twinOf(env)!; if (p.is === "moved") throw new Error(`place_moved: ${p.to}`); if (t.first && (p.is === "loading" || !this.known && g.empty())) throw new Error(`place_moved: ${t.place}`); if (p.is !== "open") throw new Error("place_shut"); this.known = true; return; }
    if (!env.REGIONS && !env.TWIN || !this.roams()) return; const g = this.ground(), p = g.state(Date.now()); if (p.is === "moved") throw new Error(`place_moved: ${p.to}`); if (p.is !== "open") throw new Error("place_shut"); if (this.known) return;
    if (g.empty()) { const r = await whereIs(this.env, name.split("/")[0]!, true); if (r.born !== (env.PLACE ?? "") + (this.state.id.jurisdiction ?? "")) throw new Error(`place_moved: ${r.born}`); } this.known = true;
  }
  /** Does something while nobody can move the machine away. */
  protected async held<X>(name: string, f: () => Promise<X>): Promise<X> { this.busy++; try { await this.may(name); await this.unlock(name); return await f(); } finally { this.busy--; } }
  /** What only a move asks for. */
  private async moved(what: string, a: unknown[], name: string): Promise<unknown> {
    const g = this.ground(), now = Date.now(); switch (what) {
      case "shut": { const p = g.shut(now, now + (a[0] as number)); for (let n = 0; this.busy && n < 400; n++) await wait(50); if (this.busy) { g.open(); throw new Error("place_busy"); } this.anew(); return p.moved ? p : { ...g.shut(now, Date.now() + (a[0] as number)), empty: p.empty }; }                    // what was going on is waited for, and only then is it written down what there is
      case "page": if (a[2]) g.longer(now, now + (a[2] as number)); return g.page(a[0] as After | null, a[1] === true); case "begin": this.anew(); this.known = false; g.begin(a[0] as string[]); return null; case "load": g.load(a[0] as Page["rows"]); return null; case "finish": g.finish(a[0] as string[], a[1] !== false); return null; case "found": return g.found(now); case "reopen": g.reopen(now); return null; case "free": g.free(now); this.known = false; return null; case "make": if (g.state(now).is !== "moved") { await this.unlock(name); this.open(name); } return null; case "forget": if (g.state(now).is !== "moved") { this.anew(); this.known = false; g.wipe(); } return null; case "gone": this.anew(); g.gone(a[0] as string, now); return null; case "erase": for (let n = 0; this.busy && n < 400; n++) await wait(50); if (this.busy) throw new Error("place_busy"); this.anew(); this.known = false; g.wipe(); await this.state.storage.deleteAlarm(); await this.state.storage.deleteAll(); return null; case "wake": if (!g.empty()) { await this.may(name); await this.unlock(name); this.open(name); await this.after(); } return null; default: throw new Error("not_there");
    }
  }
  async fetch(q: { url: string; text(): Promise<string> }): Promise<Response> {
    const name = decodeURIComponent(new URL(q.url).pathname.slice(1));
    try {
      const { do: what, a, move } = unpack(await q.text()) as { do: string; a: unknown[]; move?: string }; if (move) return new Response(pack({ v: await this.moved(move, a, name) }));
      return await this.held(name, async () => {
        if (what === "poke") { await this.poke(); return new Response("{}"); }
        const t = this.open(name) as Record<string, unknown>, f = hasOwn(t, what) ? t[what] : undefined; if (typeof f !== "function" || what === "constructor") throw new Error("not_there");
        const v: unknown = await (f as (...x: unknown[]) => unknown).apply(t, a); await this.after(); return new Response(pack({ v }));
      });
    } catch (e) { const c = codeOf(e); if (c === "broken") broken(this.env, this.part, e); return new Response(JSON.stringify({ e: c })); }
  }
  /** What our watch calls this kind of machine. */ protected get part(): Part { return "mailbox"; }
  protected async poke(): Promise<void> { /* only a mailbox has an alarm */ }
  protected async after(): Promise<void> { /* only a mailbox has an alarm */ }
}
export class RegistryMachine extends Machine<Registry> { protected override middle(): boolean { return true; } protected override get part(): Part { return "register"; } protected make(): Registry { return new Registry(this.sql()); } }
export class CompanyMachine extends Machine<Company> { protected override get part(): Part { return "company"; } protected override roams(): boolean { return true; } protected make(name: string): Company { return new Company(this.sql(), name, NO_LIMITS); } }
export class SharesMachine extends Machine<Shares> { protected override roams(): boolean { return true; } protected make(name: string): Shares { const [c, id] = name.split("/") as [string, string]; return new Shares(this.sql(), blobsOf(this.env), c, id); } }
/** Cloudflare tries an alarm that fails six more times, within about two minutes, and then never again. So before anything else the next one is set, ten minutes on: whatever breaks after that, the clock goes on. While not even that can be written it waits here and tries again, for up to ten minutes. */
export const CLOCK = { ahead: 600_000, naps: [2, 5, 10, 20, 40, 60, 60, 60, 60, 60, 60, 60, 60], nap: wait };
async function clockOn(s: Storage, env: Env): Promise<number> { for (const x of CLOCK.naps) try { const at = Date.now() + CLOCK.ahead; await s.setAlarm(at); return at; } catch (e) { broken(env, "clock", e); await CLOCK.nap(x * 1000); } const at = Date.now() + CLOCK.ahead; await s.setAlarm(at); return at; }
/** A machine that has things to do at a certain time. It remembers its own name, because an alarm doesn't say it. */
abstract class Timed<T extends { nextWake(): number | null }> extends Machine<T> {
  protected override roams(): boolean { return true; }
  protected abstract build(s: Sql, name: string): T;
  protected abstract due(name: string, thing: T, now: number): Promise<void>;
  protected make(name: string): T { const s = new CloudSql(this.state.storage); s.run("CREATE TABLE IF NOT EXISTS me (name TEXT NOT NULL)"); if (!s.all("SELECT 1 FROM me").length) s.run("INSERT INTO me (name) VALUES (?)", name); return this.build(this.sql(), name); }
  private async set(at: number | null): Promise<void> { if (at === null) return; const now = await this.state.storage.getAlarm(); if (now === null || at < now) await this.state.storage.setAlarm(at); }
  protected override async poke(): Promise<void> { await this.set(Date.now()); }
  protected override async after(): Promise<void> { await this.set(this.thing!.nextWake()); }
  /** The alarm: what the clock does, then the jobs. The next one stands before anything can break, and doing it twice is safe. */
  async alarm(): Promise<void> {
    const st = this.state.storage, net = await clockOn(st, this.env), over = async (at: number | null): Promise<void> => { if (await st.getAlarm() !== net) { await this.set(at); return; } if (at === null) await st.deleteAlarm(); else await st.setAlarm(at); };
    try {
      const name = this.thing || (await this.named()) ? (new CloudSql(st).all<{ name: string }>("SELECT name FROM me")[0]?.name ?? "") : ""; if (!name) { await over(null); return; }
      await this.held(name, async () => { const box = this.open(name); await this.due(name, box, Date.now()); await over(box.nextWake()); });
    } catch (e) { const c = e instanceof Error ? e.message : ""; if (c.startsWith("place_moved")) { await over(null); return; } if (c !== "place_shut") { console.error("mail", e); broken(this.env, this.part, e); } await st.setAlarm(Date.now() + (c === "place_shut" ? 5000 : 60_000)).catch(() => undefined); }                    // while it is moved the clock waits, and after that it runs in the new place only
  }
  private async named(): Promise<boolean> { return new CloudSql(this.state.storage).all("SELECT 1 FROM sqlite_master WHERE name = 'me'").length > 0; }
}
/** Logins lie in 256 machines, by the name people type, so no place holds them all. The clock ends what is over and tells of whoever had a password and gave up. */
export class SignInMachine extends Timed<SignIn> {
  protected override get part(): Part { return "sign_in"; }
  protected override roams(): boolean { return false; } protected override middle(): boolean { return true; }
  protected build(s: Sql): SignIn { return new SignIn(s, { site: this.env.SITE ?? "https://none.invalid", app: this.env.APP ?? "Mail", rule: lynkRule, ...(this.env.OWN?.signin ?? {}) }); }
  protected async due(_name: string, si: SignIn, now: number): Promise<void> { si.tidy(now); if (this.env.SITE && si.toTell(1).length) await tellAll(doorWorld(this.env), si as unknown as Far<SignIn>); }
}
export class MailboxMachine extends Timed<Mailbox> {
  protected build(s: Sql, name: string): Mailbox { return new Mailbox(s, name.split("/")[1]!); }
  protected async due(name: string, box: Mailbox, now: number): Promise<void> { const [c, id] = name.split("/") as [string, string]; box.tick(now); await new PostRoom(world(this.env, { name, box })).work(c, id, now, 200); }
}
export class OutboxMachine extends Timed<Outbox> {
  protected build(s: Sql): Outbox { return new Outbox(s); }
  protected async due(name: string, box: Outbox, now: number): Promise<void> { const [c, lane] = name.split("/") as [string, string]; box.tidy(now); await office(this.env, { name, box })?.work(c, lane, now, 200); }
}
/** Carries one company over, a little at a time. It lies in the region the company goes to, so nothing passes through a third one. */
export class MoverMachine {
  /** How long it works before it lets others go first. */ static slice = 20_000;
  private m: Mover | null = null; constructor(private state: State, private env: Env) {}
  private mover(): Mover {
    const env = this.env, reg = far<Registry>(env, "REGISTRY", "all");
    return this.m ??= new Mover(new CloudSql(this.state.storage), { now: () => Date.now(), told: TOLD, registry: { of: (c) => reg.regionOf(c), late: async (c) => { await reg.regionLate(c); }, flip: async (c) => { await reg.regionFlip(c); }, over: async (c, now) => { await reg.regionOver(c, now); }, say: async (c, x) => { await reg.regionSay(c, x); } },
      boxes: async (c) => (await far<Company>(env, "COMPANY", c).mailboxes()).map((b) => b.id), ground: async (r, kind, name, what, ...a) => { const g = await call(env, kind, r, name, pack({ do: "", move: what, a })); if (g.e !== undefined) throw new Error(g.e); return g.v; },
      files: (r) => shelf(env, r), tell: async (c, from, to) => { if (regionIn(from) !== regionIn(to)) await far<Company>(env, "COMPANY", c).note({ who: "", what: "region.there", about: { to: regionIn(to) }, device: "" }, Date.now()); } });
  }
  async fetch(q: { url: string; text(): Promise<string> }): Promise<Response> { try { const company = decodeURIComponent(new URL(q.url).pathname.slice(1)), { do: what, a } = unpack(await q.text()) as { do: string; a: [string, string] }; if (what !== "go") throw new Error("not_there"); this.mover().start(company, a[0], a[1]); await this.set(); return new Response("{}"); } catch (e) { return new Response(JSON.stringify({ e: codeOf(e) })); } }
  private async set(): Promise<void> { const at = this.mover().nextWake(); if (at !== null) await this.state.storage.setAlarm(Math.max(at, Date.now() + 1)); }
  async alarm(): Promise<void> { const st = this.state.storage; await clockOn(st, this.env); try { await this.mover().work(Date.now() + MoverMachine.slice); if (this.mover().nextWake() === null) await st.deleteAlarm(); else await this.set(); } catch (e) { console.error("mail", e); await st.setAlarm(Date.now() + 60_000).catch(() => undefined); } }
}
/** Brings the whole system into this house (removal.ts). One machine, and it says how far it is. */
export class HouseMachine {
  static slice = 20_000; /** How many companies are on their way at once. */ static many = 200; private m: HouseMove | null = null; constructor(private state: State, private env: Env) {}
  private move(): HouseMove {
    const env = this.env, t = twinOf(env); if (!t) throw new Error("house_none"); const reg = far<Registry>(env, "REGISTRY", "all"), told = async (place: string, body: string, room: Room, name: string): Promise<unknown> => { const g = await call(env, room, place, name, body); if (g.e !== undefined) throw new Error(g.e); return g.v; };
    return this.m ??= new HouseMove(new CloudSql(this.state.storage), { now: () => Date.now(), told: TOLD, here: env.PLACE ?? "", there: t.place, older: !t.first, many: HouseMachine.many, signins: Array.from({ length: 256 }, (_x, i) => i.toString(16).padStart(2, "0")), registry: reg,
      ground: (place, kind, name, what, ...a) => told(place, pack({ do: "", move: what, a }), kind, name), go: (c, to) => sendOn(env, c, to), again: async (c) => { await carrying(env, c, await whereIs(env, c, true)); }, stop: async () => { await told(t.place, JSON.stringify({ do: "stop" }), "MOVING", "all"); },
      same: async () => { const [a, b] = await Promise.all([marksOf(env), across(env, { same: true }).then((x) => (unpack(x) as { v: Record<string, string> }).v)]); return Object.keys(a).find((k) => a[k] !== b?.[k]) ?? null; },
      bye: async (c, at) => { await told(env.PLACE ?? "", pack({ do: "ask", a: [at] }), "CLOSER", c); await told(t.place, pack({ do: "drop", a: [] }), "CLOSER", c); } });
  }
  async fetch(q: { url: string; text(): Promise<string> }): Promise<Response> { try { const { do: what } = JSON.parse(await q.text()) as { do: string }, m = this.move(); let v: HouseState | null = null; if (what === "start") v = await m.start(); else if (what === "stop") m.stop(); else if (what === "state") v = m.state(); else throw new Error("not_there"); await this.set(); return new Response(JSON.stringify({ v })); } catch (e) { return new Response(JSON.stringify({ e: codeOf(e) })); } }
  private async set(): Promise<void> { const at = this.move().nextWake(), st = this.state.storage; if (at === null) await st.deleteAlarm(); else await st.setAlarm(Math.max(at, Date.now() + 1)); }
  async alarm(): Promise<void> { const st = this.state.storage; await clockOn(st, this.env); try { await this.move().work(Date.now() + HouseMachine.slice); await this.set(); } catch (e) { console.error("mail", e); await st.setAlarm(Date.now() + 60_000).catch(() => undefined); } }
}
/** Closes one account for good, at its hour and a little at a time. */
export class CloserMachine {
  static slice = 20_000; private c: Closer | null = null; constructor(private state: State, private env: Env) {}
  private closer(): Closer {
    const env = this.env;
    return this.c ??= new Closer(new CloudSql(this.state.storage), { now: () => Date.now(), told: TOLD, registry: far<Registry>(env, "REGISTRY", "all"), company: (id) => far<Company>(env, "COMPANY", id), signin: (s) => far<SignIn>(env, "SIGNIN", s),
      erase: async (kind, name) => { if (!env[kind]) return; for (const r of places(env)) { const g = await call(env, kind, r, name, pack({ do: "", move: "erase", a: [] })); if (g.e !== undefined) throw new Error(g.e); } },
      files: async (c, n) => { for (const r of places(env)) { const l = (await shelf(env, r).some(`co/${c}/`, "", n)).map((k) => `${r} ${k}`); if (l.length) return l; } return []; }, drop: async (k) => { const at = k.indexOf(" "); await shelf(env, k.slice(0, at)).del(k.slice(at + 1)); },
      host: async (h) => { await placesOf(env)?.gone(h); }, soon: (c, at) => byeSoon(doorWorld(env), c, at) });
  }
  async fetch(q: { url: string; text(): Promise<string> }): Promise<Response> { try { const company = decodeURIComponent(new URL(q.url).pathname.slice(1)), { do: what, a } = unpack(await q.text()) as { do: string; a: [number] }; if (what === "drop") { this.closer().drop(); await this.state.storage.deleteAlarm(); return new Response("{}"); } if (what !== "ask") throw new Error("not_there"); this.closer().start(company, a[0]); await this.set(); return new Response("{}"); } catch (e) { return new Response(JSON.stringify({ e: codeOf(e) })); } }
  private async set(): Promise<void> { const at = this.closer().nextWake(); if (at !== null) await this.state.storage.setAlarm(Math.max(at, Date.now() + 1)); }
  /** When all is done nothing stays here either, not even which account it was. */
  async alarm(): Promise<void> { const st = this.state.storage; await clockOn(st, this.env); try { if (await this.closer().work(Date.now() + CloserMachine.slice)) { this.c = null; await st.deleteAll(); await st.deleteAlarm(); return; } if (this.closer().nextWake() === null) await st.deleteAlarm(); else await this.set(); } catch (e) { console.error("mail", e); await st.setAlarm(Date.now() + 60_000).catch(() => undefined); } }
}
/** Our own watch on Cloudflare: one machine that looks once a minute and hears of whatever broke in between. */
export class WatchMachine {
  private w: Watch; private turn = 0; constructor(private state: State, private env: Env) { this.w = new Watch(new CloudSql(state.storage)); }
  private get to(): { to?: string; from?: string; post?: string; companies?: string[] } { return this.env.WATCH_TO ? JSON.parse(this.env.WATCH_TO) as { to?: string; from?: string; post?: string; companies?: string[] } : {}; }
  private look(): Watched {
    const env = this.env, st = this.state.storage, to = this.to, companies = to.companies ?? [], slot = `watch/${Math.floor(Date.now() / 60_000) % 10}`, all = [env.MAIL, env.MAIL_EU, env.MAIL_US].filter((b): b is Bucket => !!b), some = async (c: string): Promise<string[]> => { const l = (await far<Company>(env, "COMPANY", c).mailboxes()).map((m) => m.id); return Array.from({ length: Math.min(50, l.length) }, (_x, i) => l[(this.turn * 50 + i) % l.length]!); };
    return { patience: WATCH.patience, tries: {
      register: async () => { await far<Registry>(env, "REGISTRY", "all").companyOf("watch@watch.invalid"); }, company: async () => { await Promise.all(companies.map((c) => far<Company>(env, "COMPANY", c).mailboxes())); }, mailbox: async () => { for (const c of companies) { let l: string[] = []; try { l = await some(c); } catch { continue; } await Promise.all(l.map((b) => far<Mailbox>(env, "MAILBOX", `${c}/${b}`).counts())); } this.turn++; },
      write: async () => { for (const b of all) await b.put(slot, utf8(slot)); }, read: async () => { for (const b of all) await (await b.get("watch/0"))?.arrayBuffer(); }, clock: async () => { await st.setAlarm(Date.now() + WATCH.round); }, ...(env.SIGNIN ? { sign_in: async () => { await far<SignIn>(env, "SIGNIN", "00").toTell(1); } } : {}),
      time: async () => { let t = 0; try { t = Number(/^ts=([\d.]+)/m.exec(await (await fetch("https://www.cloudflare.com/cdn-cgi/trace", { signal: AbortSignal.timeout(5000) })).text())?.[1] ?? 0) * 1000; } catch { return; } if (t && Math.abs(Date.now() - t) > 60_000) throw new Error(`wrong by ${Math.round((Date.now() - t) / 1000)} seconds`); } },
      call: async (subject, text) => { const ways: Promise<boolean>[] = [], app = env.APP ?? "Mail", yes = (p: Promise<unknown>): Promise<boolean> => p.then(() => true, () => false); if (to.to && to.from && env.SENDER) ways.push(yes((async () => env.SENDER!.send(await make.message(to.from!, to.to!, buildMail({ from: { name: `${app} watch`, address: to.from! }, to: [{ name: "", address: to.to! }], subject, text, date: Date.now(), mid: `watch.${Date.now()}@${domainOf(to.from!)}`, more: [["Auto-Submitted", "auto-generated"]] }))))())); if (to.post) ways.push(yes(cloudPoster(to.post, "text/plain; charset=utf-8", `${app}: ${subject}\n\n${text}`).then((n) => { if (n >= 300) throw new Error(String(n)); }))); return (await Promise.all(ways)).includes(true); } };
  }
  async fetch(q: { url: string; text(): Promise<string> }): Promise<Response> { const { do: what, a = [] } = JSON.parse(await q.text()) as { do: string; a?: unknown[] }; if (what === "hear") this.w.hear(a[0] as Part, String(a[1]), Date.now(), Number(a[2]) || 1); if (what === "well") this.w.well(a[0] as Part, Date.now()); if (what === "hear" || what === "start") { const at = await this.state.storage.getAlarm(); if (at === null || at > Date.now() + WATCH.round) await this.state.storage.setAlarm(Date.now() + 1000).catch(() => undefined); } return new Response(JSON.stringify(what === "faults" ? { v: this.w.faults(Number(a[0]) || 0) } : {})); }
  async alarm(): Promise<void> { await clockOn(this.state.storage, this.env); await this.state.storage.setAlarm(Date.now() + WATCH.round).catch(() => undefined); await this.w.round(this.look(), Date.now); }
}
/** Cloudflare checks the sender before it hands us the email, and writes the result on top. Only the first such line counts: any other
 * may have been written by the sender. */
export function cloudProof(raw: Uint8Array): Proof {
  const h = headerOf(readMail(raw).headers, "authentication-results"); if (!/^\s*mx\.cloudflare\.net\s*;/i.test(h)) return NO_PROOF;
  const got = (k: string): Verdict => { const v = new RegExp(`(?:^|[;\\s])${k}=([a-z]+)`, "i").exec(h)?.[1]?.toLowerCase(); return v === "pass" || v === "fail" || v === "softfail" || v === "none" ? v : v ? "error" : "none"; };
  const policy = /dmarc=\w+[^;]*?\bpolicy\.dmarc=(none|quarantine|reject)/i.exec(h)?.[1]?.toLowerCase() as Proof["policy"] | undefined;
  const top = headerOf(readMail(raw).headers, "received"), locked = /\bcloudflare-email\.(net|com)\b/i.test(top) && (/\bwith\s+E?SMTPS/i.test(top) || /\bTLS(v?1|_)/i.test(top));                              // said only when Cloudflare itself says so
  return { ...NO_PROOF, ...(locked ? { locked } : {}), spf: got("spf"), dkim: got("dkim"), dmarc: got("dmarc"), policy: policy ?? "none", seals: [...h.matchAll(/dkim=pass[^;]*?\bheader\.d=([a-z0-9.-]+)/gi)].map((m) => m[1]!.toLowerCase()) };
}
/** Pictures from outside. The cloud itself lets a worker reach only the open internet; the address is checked by us as well before it comes here. */
export const cloudFetcher: Fetcher = async (url, most) => { const r = await fetch(url, { redirect: "manual", headers: { accept: "image/*", "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10_000) }); return { status: r.status, to: r.headers.get("location") ?? "", bytes: r.status === 200 ? await readUpTo(r.body, most) : new Uint8Array() }; };
/** A locked line to an old mail service. The cloud itself lets a worker call only machines out in the world. */
export const cloudDial: Dial = async (host) => { const { connect } = await import("cloudflare:sockets"), s = connect({ hostname: host, port: 993 }, { secureTransport: "on" }), r = s.readable.getReader(), w = s.writable.getWriter(), quiet = <T>(p: Promise<T>): Promise<T> => Promise.race([p, new Promise<T>((_ok, bad) => { setTimeout(() => { bad(new Error("too_quiet")); }, 30_000); })]); return { write: (b) => quiet(w.write(b)), read: async () => { const x = await quiet(r.read()); return x.done ? null : x.value; }, end: () => { void s.close().catch(() => undefined); } }; };
export const cloudPoster: Poster = async (url, type, body, more = {}) => { const r = await fetch(url, { method: "POST", redirect: "manual", headers: { ...more, "content-type": type, "user-agent": "Mozilla/5.0" }, body, signal: AbortSignal.timeout(15_000) }); await r.body?.cancel(); return r.status; };
/** Speaks with the page of a company's accounts. It follows nothing and keeps nothing. */
export const cloudTalk: Talk = async (url, x, most) => { const r = await fetch(url, { method: x.method, redirect: "manual", headers: { accept: "application/json", "user-agent": "Mozilla/5.0", ...x.headers }, ...(x.body === undefined ? {} : { body: x.body }), signal: AbortSignal.timeout(x.long ? 60_000 : 10_000) }); return { status: r.status, bytes: await readUpTo(r.body, most) }; };
/** The list of checked businesses: each part is asked for as a whole, so nobody hears whose email was opened. */
function cloudChecks(env: Env, all: string): Checked {
  const { url, keys } = JSON.parse(all) as { url: string; keys: CheckKey[] }; if (!url.startsWith("https://")) throw new Error("checks_wrong");
  return new Checked({ from: { keys, part: async (p) => { const r = await fetch(`${url.replace(/\/$/, "")}/${p}`, { redirect: "manual", headers: { accept: "text/plain" }, signal: AbortSignal.timeout(8000) }); if (r.status !== 200) { await r.body?.cancel(); return null; } return new TextDecoder().decode(await readUpTo(r.body, 12_000_000)); } }, keep: () => far<Registry>(env, "REGISTRY", "all") as unknown as CheckKeep, now: Date.now });
}
/** Where the web addresses of the companies themselves are set up. */
const placesOf = (env: Env): Places | null => env.PLACES ? cloudPlaces(JSON.parse(env.PLACES) as { target: string; zone: string; key: string }, async (url, x) => { const r = await fetch(url, { ...x, signal: AbortSignal.timeout(10_000) }); return { status: r.status, text: await r.text() }; }) : null;
/** What a machine of sign-ins needs to put a warning into a mailbox, and nothing more. */
const doorWorld = (env: Env): ApiWorld => { const no = async (): Promise<never> => { throw new Error("not_there"); }; return apiWorld(world(env), { app: env.APP ?? "Mail", site: env.SITE!, blob: (k) => blobsOf(env).get(k), signin: (s) => far<SignIn>(env, "SIGNIN", s), shares: (c, id) => far<Shares>(env, "SHARES", `${c}/${id}`), tier: no, wayBack: no }); };
/** Which app this program is. Its own folder says so; without one the settings do. */
export interface Mine { name?: string; kind?: AppKind; only?: Record<string, Call>; /** What those calls ask of machines that only this program has. */ own?: (env: Env) => NonNullable<ApiWorld["own"]>; /** Runs with the timer of every minute. */ minute?: (env: Env) => Promise<void>; /** The calls that only the sold app has. */ sold?: Record<string, Call> }
let front: { env: Env; made: Promise<Front> } | null = null;
function frontOf(env: Env, only: Record<string, Call>, own?: ApiWorld["own"]): Promise<Front> {
  if (front?.env.SITE === env.SITE && front?.env.ALSO === env.ALSO && front?.env.KIND === env.KIND) return front!.made; const site = env.SITE!, app = env.APP ?? "Mail", w = world(env);
  const made = (async () => Front.make(new Api(apiWorld(w, { app, site, ...(own ? { own } : {}), safe: { lines: false, vault: !!env.VAULT_KEYS, country: true }, ...(env.DESK_KEY ? { deskKey: env.DESK_KEY } : {}), ...(env.AUTOS ? { sideKey: async (c: string) => autoKey(env.AUTOS!, c) } : {}), fetcher: env.OWN?.fetcher ?? cloudFetcher, talk: env.OWN?.talk ?? cloudTalk, ...(env.CHECKS ? { checks: cloudChecks(env, env.CHECKS) } : {}), ...(env.MARKS ? { markHouse: async (c: string) => { const d = sideOf(env.MARKS, c); return d ? new MarkLine({ url: d.url, key: d.key, now: Date.now, post: sidePost }, d.opens ?? "") : null; } } : {}), linkLists: (env.LINK_LISTS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z0-9.-]+$/.test(x)), poster: env.OWN?.poster ?? cloudPoster, ...(pushKey(env) ? { pushKey: async () => (await pushKey(env)!).open } : {}), dns: env.OWN?.dns ?? cloudDns, home: async () => env.HOME ? JSON.parse(env.HOME) as Home : NO_HOME, blob: (k) => blobsOf(env).get(k), signin: (s) => far<SignIn>(env, "SIGNIN", s), shares: (c, id) => far<Shares>(env, "SHARES", `${c}/${id}`), ...(env.PLACES ? { places: placesOf(env)! } : {}), ...(env.CLOSER ? { bye: { ask: (c: string, at: number) => far<{ ask(at: number): void }>(env, "CLOSER", c).ask(at) } } : {}), tier: async (c: string) => env.KIND === "sold" ? far<Company>(env, "COMPANY", c).planTier(Date.now()) : null, ...(env.KIND === "sold" && env.HOUSE ? { house: JSON.parse(env.HOUSE) as NonNullable<ApiWorld["house"]> } : {}), ...(env.PLANS ? { planHouse: async (c: string) => { const d = JSON.parse(env.PLANS!) as { url: string; key: string; opens: string }; return new PlanLine({ url: d.url, key: await sha256Hex(utf8(`${d.key}|${c}`)), now: Date.now, post: sidePost }, d.opens); } } : {}), wayBack: async (to, code, opens) => { const now = Date.now(); await w.send("system", wayBackMail({ app, site }, to, code, opens, now)); } }), env.KIND ?? "own", only), { site, also: (env.ALSO ?? "").split(/\s+/).filter(Boolean), page: await (await env.ASSETS!.fetch(new Request(`${new URL(site).origin}/index.html`))).text(), file: async (n) => { const r = await env.ASSETS!.fetch(new Request(`${new URL(site).origin}/${n}`)); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } }))();
  made.catch(() => { front = null; }); front = { env, made }; return made;
}
/** The program itself: the web side, and the door where emails come in. */
export const appOf = (mine: Mine = {}): { fetch(r: Request, env: Env): Promise<Response>; email(m: CloudMail, env: Env): Promise<void>; /** Every minute Cloudflare's own timer (cron `* * * * *`) looks whether our watch is awake. */ scheduled(x: unknown, env: Env): Promise<void> } => {
  const as = (env: Env): Env => mine.name || mine.kind ? { ...env, ...(mine.name ? { APP: mine.name } : {}), ...(mine.kind ? { KIND: mine.kind } : {}) } : env; return {
  async fetch(r: Request, env0: Env): Promise<Response> { const env = as(env0); if (env.TWIN && r.method === "POST" && new URL(r.url).pathname === "/.house") { try { return await answerTwin(r, env); } catch (e) { console.error("mail", e); return new Response("", { status: 500 }); } } if (!env.SITE || !env.ASSETS || !env.SIGNIN || !env.SHARES) return new Response("", { status: 404 }); try { return await (await frontOf(env, (env.KIND === "sold" ? mine.sold : mine.only) ?? {}, mine.own?.(env))).answer(r, r.headers.get("cf-connecting-ip") ?? "", String((r as { cf?: { country?: string } }).cf?.country ?? "")); } catch (e) { console.error("mail", e); return new Response("", { status: 500 }); } },
  /** When keeping it fails this throws: Cloudflare then tells the sender to try again, and trying again never makes a second copy. */
  async email(m: CloudMail, env0: Env): Promise<void> {
    const env = as(env0);
    const parts: Uint8Array[] = [], r = m.raw.getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); }
    const raw = join(parts), a = await new PostRoom(world(env)).receive({ from: m.from, to: [m.to], raw, proof: cloudProof(raw), at: Date.now() });
    if (!a.ok) { if (a.again) throw new Error(a.text); m.setReject(a.text); }
  },
  async scheduled(_x: unknown, env0: Env): Promise<void> { const env = as(env0); if (mine.minute) await mine.minute(env).catch((e: unknown) => { console.error("mail", e); }); if (env.WATCH) await env.WATCH.get(env.WATCH.idFromName("all")).fetch("https://mail/all", { method: "POST", body: JSON.stringify({ do: "start" }) }); },
}; };
/** What a program with machines of its own needs from here. */
export const inside = { call, far, pack, unpack, ringOf, shelf, clockOn, broken, codeOf, whereIs, bucket: (b: Bucket, env: Env): Shelf => shelfOf(b, env) };
export default appOf({ sold: SOLD });
