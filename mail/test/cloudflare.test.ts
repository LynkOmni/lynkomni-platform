/** The Cloudflare side on a stand-in that keeps Cloudflare's own limits: at most 100 values in one question, no BEGIN and no PRAGMA,
 * machines that forget everything but their database, and calls that travel as text. The real service has not been tried yet. */
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { make, cloudProof, OutboxMachine, CompanyMachine, MailboxMachine, RegistryMachine, SharesMachine, SignInMachine, type Bucket, type CloudMail, type Env, type Namespace, type State, type Storage } from "../hosts/cloudflare/worker.js";
import { FileSql } from "../hosts/node/store.js";
import type { Value } from "../src/store.js";
import { bytes, mail, text, who } from "./help.js";
import { LADDER, PARTS, idOf } from "./sample.js";
import { readMail } from "../src/mime.js";
import { shardOf } from "../src/api.js";
import { totp } from "../src/signin.js";

class Store implements Storage {
  private db = new FileSql(":memory:"); at: number | null = null;
  sql = { exec: (q: string, ...p: Value[]) => { assert.ok(p.length <= 100, `${p.length} values`); assert.ok(q.length <= 100_000); assert.ok(!/^\s*(BEGIN|COMMIT|SAVEPOINT|PRAGMA)/i.test(q), q); assert.ok(!p.some((x) => x === undefined)); for (const x of p) if (typeof x === "string") assert.ok(x.length < 2_000_000); const rows = this.db.all<Record<string, Value>>(q, ...p); return { toArray: () => rows }; } };
  transactionSync<T>(f: () => T): T { return this.db.tx(f); }
  async setAlarm(at: number): Promise<void> { this.at = at; } async getAlarm(): Promise<number | null> { return this.at; }
}
type M = { fetch(q: { url: string; text(): Promise<string> }): Promise<Response>; alarm?(): Promise<void> };
class Space implements Namespace {
  stores = new Map<string, Store>(); private live = new Map<string, M>(); down = "";
  constructor(private make: (s: State, e: Env) => M, private env: () => Env) {}
  idFromName(n: string): unknown { return n; }
  machine(n: string): M { let s = this.stores.get(n); if (!s) { s = new Store(); this.stores.set(n, s); } let m = this.live.get(n); if (!m) { m = this.make({ id: { name: n }, storage: s }, this.env()); this.live.set(n, m); } return m; }
  get(id: unknown): { fetch(url: string, init: { body: string }): Promise<Response> } { return { fetch: async (url, init) => { if (this.down && String(id).includes(this.down)) throw new Error("machine down"); return this.machine(String(id)).fetch({ url, text: async () => init.body }); } }; }
  forget(): void { this.live.clear(); }
}
class R2 implements Bucket {
  kept = new Map<string, Uint8Array>(); down = false;
  async put(k: string, b: Uint8Array, o?: { onlyIf?: unknown }): Promise<unknown> { if (this.down) throw new Error("R2 down"); if (o?.onlyIf && this.kept.has(k)) return null; this.kept.set(k, b.slice()); return {}; }
  async get(k: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null> { const b = this.kept.get(k); return b ? { arrayBuffer: async () => b.slice().buffer as ArrayBuffer } : null; } async delete(k: string): Promise<void> { this.kept.delete(k); }
  async list(o: { prefix: string; limit?: number; cursor?: string }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }> { const all = [...this.kept.keys()].filter((k) => k.startsWith(o.prefix)).sort(), from = Number(o.cursor ?? 0), n = Math.min(o.limit ?? 1000, 3); return { objects: all.slice(from, from + n).map((key) => ({ key })), truncated: from + n < all.length, cursor: String(from + n) }; }
}
function cloud(): { env: Env; mailbox: Space; outbox: Space; company: Space; registry: Space; r2: R2; settle: () => Promise<number>; ask: (s: Space, n: string, what: string, ...a: unknown[]) => Promise<unknown> } {
  const r2 = new R2(), env = {} as Env, mailbox = new Space((s, e) => new MailboxMachine(s, e) as unknown as M, () => env), company = new Space((s, e) => new CompanyMachine(s, e) as unknown as M, () => env), registry = new Space((s, e) => new RegistryMachine(s, e) as unknown as M, () => env); const outbox = new Space((s, e) => new OutboxMachine(s, e) as unknown as M, () => env); Object.assign(env, { MAILBOX: mailbox, COMPANY: company, REGISTRY: registry, MAIL: r2 });
  const settle = async (): Promise<number> => { let n = 0; for (let again = true; again && n < 500;) { again = false; for (const sp of [mailbox, outbox]) for (const [k, s] of [...sp.stores]) if (s.at !== null && s.at <= Date.now()) { s.at = null; again = true; n++; await sp.machine(k).alarm!(); } } return n; };
  const ask = async (s: Space, n: string, what: string, ...a: unknown[]): Promise<unknown> => { const r = JSON.parse(await (await s.get(n).fetch(`https://mail/${encodeURIComponent(n)}`, { body: JSON.stringify({ do: what, a }) })).text()) as { v?: unknown; e?: string }; if (r.e !== undefined) throw new Error(r.e); return r.v; };
  return { env, mailbox, outbox, company, registry, r2, settle, ask };
}
const letter = (raw: Uint8Array, to: string, from = "z@z.example"): CloudMail & { refused: string } => { const m = { from, to, rawSize: raw.length, refused: "", raw: new Blob([raw as Uint8Array<ArrayBuffer>]).stream() as ReadableStream<Uint8Array>, setReject(w: string): void { m.refused = w; } }; return m; };

test("the group's mail on Cloudflare: the ladder, machines that fall asleep, and trying again after a fault", async () => {
  const x = cloud(); for (const p of PARTS) { await x.ask(x.registry, "all", "take", p.domain, "group"); await x.ask(x.company, "group", "addDomain", p.domain, p.branch); }
  for (const a of ["billing@beta.example", "billing@alpha.example", "billing@group.example", "finance@group.example", "owner@group.example"]) await x.ask(x.company, "group", "addMailbox", idOf(a), a, a); for (const s of LADDER) if (/^(billing|finance)@/.test(s.from)) await x.ask(x.company, "group", "addStep", idOf(s.from), s.to, s.when);
  const raw = new Uint8Array([...bytes("Authentication-Results: mx.cloudflare.net; dkim=pass header.d=host.example; dmarc=pass header.from=host.example policy.dmarc=reject; spf=pass smtp.mailfrom=host.example\r\n"), ...mail({ from: who("no-reply@host.example"), to: [who("billing@beta.example")], subject: "Invoice 1" })]);
  x.r2.down = true; await assert.rejects(() => worker.email(letter(raw, "billing@beta.example"), x.env), /try again/); x.r2.down = false; x.mailbox.down = "beta-billing"; await assert.rejects(() => worker.email(letter(raw, "billing@beta.example"), x.env), /try again/); x.mailbox.down = "";
  await worker.email(letter(raw, "billing@beta.example"), x.env); await worker.email(letter(raw, "billing@beta.example"), x.env); for (const s of [x.mailbox, x.company, x.registry]) s.forget(); assert.ok(await x.settle() >= 4);
  for (const b of ["beta-billing", "group-billing", "group-finance", "group-owner"]) assert.equal(((await x.ask(x.mailbox, `group/${b}`, "counts")) as { emails: number }).emails, 1, b); const found = (await x.ask(x.mailbox, "group/group-owner", "search", "invoice", { now: Date.now() })) as { rows: { id: string; info: { proof: { dmarc: string } } }[] }; assert.equal(found.rows[0]!.info.proof.dmarc, "pass");
  await x.ask(x.mailbox, "group/group-owner", "handle", found.rows[0]!.id, "closed", "Owner", Date.now()); await x.settle(); assert.equal(((await x.ask(x.mailbox, "group/beta-billing", "message", found.rows[0]!.id)) as { closed: boolean }).closed, true, "the first level hears it from the top");
  const no = letter(raw, "nobody@beta.example"); await worker.email(no, x.env); assert.match(no.refused, /no such address/); await assert.rejects(() => x.ask(x.mailbox, "group/beta-billing", "constructor"), /not_there/); await assert.rejects(() => x.ask(x.mailbox, "group/beta-billing", "toString"), /not_there/);
});

test("big actions stay inside Cloudflare's limits, and changed rows are counted as they are on a server", async () => {
  const x = cloud(); await x.ask(x.registry, "all", "take", "x.example", "co"); await x.ask(x.company, "co", "addDomain", "x.example"); await x.ask(x.company, "co", "addMailbox", "ama", "ama@x.example", "Ama"); const people = Array.from({ length: 400 }, (_, i) => who(`p${i}@y.example`));
  for (let i = 0; i < 250; i++) await worker.email(letter(mail({ from: who("bob@y.example"), to: [who("ama@x.example")], cc: i ? [] : people, subject: `N${i}`, refs: i ? [] : Array.from({ length: 60 }, (_, j) => `r${j}@y`) }), "ama@x.example"), x.env);
  const now = Date.now(), r = (await x.ask(x.mailbox, "co/ama", "act", { search: "from:bob" }, "trash", { now })) as { count: number; undo: string }; assert.equal(r.count, 250); assert.equal(await x.ask(x.mailbox, "co/ama", "undo", r.undo, now), 250); assert.equal(((await x.ask(x.mailbox, "co/ama", "counts")) as { unread: Record<string, number> }).unread["inbox"], 250);
});

test("only Cloudflare's own line about the sender counts", () => {
  const fake = "Authentication-Results: mx.cloudflare.net; dmarc=pass; spf=pass; dkim=pass\r\n", real = "Authentication-Results: mx.cloudflare.net; dkim=fail; dmarc=fail header.from=x policy.dmarc=quarantine; spf=softfail\r\n", rest = "From: a@x.example\r\n\r\nx";
  assert.deepEqual([cloudProof(bytes(real + fake + rest))].map((p) => [p.dmarc, p.spf, p.dkim, p.policy]), [["fail", "softfail", "fail", "quarantine"]]); assert.equal(cloudProof(bytes("Authentication-Results: mx.evil.example; dmarc=pass\r\n" + rest)).dmarc, "none"); assert.equal(readMail(bytes(rest)).text, "x"); void text;
});

test("sending on Cloudflare: nothing leaves until it is set up; then once each, and 'taken' is never called 'arrived'", async () => {
  const x = cloud(), sent: { from: string; to: string; raw: Uint8Array }[] = []; await x.ask(x.registry, "all", "take", "x.example", "co"); await x.ask(x.company, "co", "addDomain", "x.example"); await x.ask(x.company, "co", "addMailbox", "ama", "ama@x.example", "Ama");
  const l = (await x.ask(x.mailbox, "co/ama", "saveLetter", "", { from: "ama@x.example", to: [who("eve@y.example"), who("bad@y.example"), who("busy@y.example")], subject: "Offer", text: "Hello" }, Date.now())) as { id: string }; await x.ask(x.mailbox, "co/ama", "sendLetter", l.id, { now: Date.now(), who: "Ama", mine: ["ama@x.example"], undo: 0 }); await x.settle(); assert.equal(sent.length, 0);
  const real = make.message; make.message = async (from, to, raw) => ({ from, to, raw });
  try {
    let busy = 1; Object.assign(x.env, { OUTBOX: x.outbox, SENDER: { send: async (m: typeof sent[number]) => { if (m.to.startsWith("bad")) throw Object.assign(new Error("suppressed"), { code: "E_RECIPIENT_SUPPRESSED" }); if (m.to.startsWith("busy") && busy-- > 0) throw Object.assign(new Error("slow down"), { code: "E_RATE_LIMIT_EXCEEDED" }); sent.push(m); return { messageId: `<${m.to}>` }; } } });
    for (const sp of [x.mailbox, x.outbox, x.company]) sp.forget(); const soon = (): void => { for (const sp of [x.mailbox, x.outbox]) for (const s of sp.stores.values()) if (s.at !== null) s.at = Date.now(); }, skip = Date.now; let ahead = 0; Date.now = () => skip() + ahead; try { for (let i = 0; i < 4; i++) { ahead += 10 * 60_000; soon(); await x.settle(); } } finally { Date.now = skip; }
    assert.deepEqual(sent.map((m) => m.to), ["eve@y.example", "busy@y.example"]); assert.equal(sent[0]!.from, "ama@x.example"); assert.match(text(sent[0]!.raw), /^Date: [^]*Message-ID: </); assert.equal([...x.r2.kept.keys()].filter((k) => k.includes("/out/")).length, 0);
    const id = ((await x.ask(x.mailbox, "co/ama", "search", "offer", { now: Date.now() })) as { rows: { id: string }[] }).rows[0]!.id, trips = async (): Promise<string[]> => ((await x.ask(x.mailbox, "co/ama", "trips", id)) as { address: string; state: string }[]).map((t) => `${t.address} ${t.state}`);
    assert.deepEqual(await trips(), ["bad@y.example refused", "busy@y.example going", "eve@y.example going"]); assert.equal(await x.ask(x.outbox, "co/ama", "heard", "<eve@y.example>", "there", 250, "ok"), true); assert.equal(await x.ask(x.outbox, "co/ama", "heard", "<eve@y.example>", "never", 550, "no"), false); soon(); await x.settle(); assert.deepEqual((await trips())[2], "eve@y.example there");
  } finally { make.message = real; }
});

test("the web side on Cloudflare: nothing until it is set up, then sign in, a file up in pieces of bytes, and reading", async () => {
  const x = cloud(), SITE = "https://mail.x.example", signin = new Space((s, e) => new SignInMachine(s, e) as unknown as M, () => x.env), shares = new Space((s, e) => new SharesMachine(s, e) as unknown as M, () => x.env); let jar = ""; const go = (path: string, body?: unknown, raw?: Uint8Array): Promise<Response> => worker.fetch(new Request(`${SITE}${path}`, body === undefined && !raw ? { headers: { cookie: jar } } : { method: "POST", headers: { origin: SITE, cookie: jar, "content-type": raw ? "application/octet-stream" : "application/json" }, body: raw ? raw as Uint8Array<ArrayBuffer> : JSON.stringify(body) }), x.env);
  assert.equal((await go("/")).status, 404); Object.assign(x.env, { SITE, APP: "Mail", SIGNIN: signin, SHARES: shares, ASSETS: { fetch: async () => new Response("<script>1</script>") } }); assert.equal((await go("/")).status, 200);
  await x.ask(x.registry, "all", "take", "x.example", "co"); await x.ask(x.company, "co", "addDomain", "x.example"); await x.ask(x.company, "co", "addPerson", "ama", "Ama"); await x.ask(x.company, "co", "addMailbox", "ama", "ama@x.example", "Ama", { kind: "person" }); await x.ask(x.company, "co", "give", "ama", "ama", "manage"); const place = await shardOf("ama@x.example"), code = await x.ask(signin, place, "add", `${place}-co-ama`, "ama@x.example", { company: "co", person: "ama" }, Date.now());
  const v = async (r: Response): Promise<unknown> => { for (const c of r.headers.getSetCookie()) jar = [...jar.split("; ").filter((y) => y && !y.startsWith(c.slice(0, c.indexOf("=") + 1))), c.split(";")[0]!].join("; "); const b = await r.json() as { v?: unknown; error?: string }; assert.equal(b.error, undefined, JSON.stringify(b)); return b.v; }; await v(await go("/api/in.first", { place, code, password: "four plain words here" })); const { secret } = await v(await go("/api/me.totp.start", {})) as { secret: string }; await v(await go("/api/me.totp.finish", { code: await totp(secret, Math.floor(Date.now() / 30_000)) }));
  const data = new Uint8Array(300_000).map((_y, i) => i % 251), f = await v(await go("/api/files.begin", { box: "ama", name: "plan.pdf", type: "application/pdf", size: data.length })) as { id: string }; signin.forget(); shares.forget(); await v(await go(`/api/piece?box=ama&id=${f.id}&n=0`, undefined, data)); const l = await v(await go("/api/files", { box: "ama" })) as { id: string; size: number }[]; assert.ok(l.some((y) => y.id === f.id && y.size === data.length)); assert.equal(((await v(await go("/api/me", {}))) as { name: string }).name, "Ama");
});
