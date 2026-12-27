/** The web side of both hosts: the page and its rules, the door over a real connection, and pictures fetched for the reader. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Api, shardOf } from "../src/api.js";
import { apiWorld, wayBackMail } from "../src/notice.js";
import { Front, deviceOf } from "../src/front.js";
import { mayAsk, pictureFrom, readUpTo, type Fetcher } from "../src/outside.js";
import { SignIn } from "../src/signin.js";
import { Shares } from "../src/share.js";
import { readMail } from "../src/mime.js";
import { FileSql } from "../hosts/node/store.js";
import { far, House } from "../hosts/node/house.js";
import { nodeFetcher, web } from "../hosts/node/web.js";
import { lynkRule } from "../hosts/rule.js";
import { MemoryBlobs } from "../hosts/node/store.js";
import { mail, PASS, who } from "./help.js";

const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0)), SITE = "https://mail.example.test", PAGE = "<!DOCTYPE html><title>Mail</title><script type=\"module\">start()</script>";
async function start(fetcher: Fetcher): Promise<{ h: House; front: Front; code: string; place: string }> {
  const blobs = new MemoryBlobs(), h = new House({ sql: () => new FileSql(":memory:"), blobs, send: async () => undefined }), logins = new Map<string, SignIn>(), w = apiWorld(h, { app: "Mail", site: SITE, fetcher, tier: async () => null, blob: (k) => blobs.get(k), wayBack: async () => undefined, signin: (s) => far(() => { let l = logins.get(s); if (!l) { l = new SignIn(new FileSql(":memory:"), { site: SITE, app: "Mail", rule: lynkRule }); logins.set(s, l); } return l; }), shares: (c, id) => far(() => new Shares(new FileSql(":memory:"), blobs, c, id)) });
  h.registryHere.take("bank.example", "c1"); const c = h.companyHere("c1"); c.addDomain("bank.example"); c.addPerson("ama", "Ama"); c.addMailbox("ama", "ama@bank.example", "Ama", { kind: "person" }); c.give("ama", "ama", "manage"); const place = await shardOf("ama@bank.example"), code = await w.signin(place).add(`${place}-c1-ama`, "ama@bank.example", { company: "c1", person: "ama" }, Date.now()); return { h, front: await Front.make(new Api(w, "own"), { site: SITE, page: PAGE }), code, place };
}

test("Pictures from outside: only real pictures, only from out in the world, and never through a chain into our own machines", async () => {
  for (const u of ["https://img.shop.com/a.png", "http://8.8.8.8/a.png"]) assert.equal(mayAsk(u), true, u);
  for (const u of ["file:///etc/passwd", "ftp://a.com/x", "https://localhost/a", "https://db.internal/a", "http://127.0.0.1/a", "http://10.1.2.3/", "http://169.254.169.254/latest/meta-data", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://2130706433/", "http://0x7f.1/", "https://a:b@img.com/x", "https://img.com:8080/x", "https://intranet/a", "nonsense"]) assert.equal(mayAsk(u), false, u);
  const asked: string[] = [], web1 = (m: Record<string, [number, string, Uint8Array?]>): Fetcher => async (u) => { asked.push(u); const [status, to, bytes = new Uint8Array()] = m[u] ?? [404, ""]; return { status, to, bytes }; };
  assert.equal((await pictureFrom("https://a.com/1", web1({ "https://a.com/1": [302, "/2"], "https://a.com/2": [200, "", PNG] }))).type, "image/png"); assert.deepEqual(asked, ["https://a.com/1", "https://a.com/2"]);
  for (const m of [{ "https://a.com/1": [302, "http://169.254.169.254/x"] }, { "https://a.com/1": [302, "/1"] }, { "https://a.com/1": [200, "", new TextEncoder().encode("<svg onload=x()>")] }, { "https://a.com/1": [500, "", PNG] }] as Record<string, [number, string, Uint8Array?]>[]) await assert.rejects(() => pictureFrom("https://a.com/1", web1(m)), /picture_gone/); assert.ok(!asked.some((u) => u.includes("169.254"))); await assert.rejects(() => nodeFetcher("http://127.0.0.1/x", 100), /not_out_there/); await assert.rejects(() => readUpTo(new Blob([new Uint8Array(50)]).stream() as ReadableStream<Uint8Array>, 40), /too_large/);
});

test("The page comes with rules that let only its own script run, under its own name only", async () => {
  const { front } = await start(async () => ({ status: 404, to: "", bytes: new Uint8Array() })), get = (p: string, x: RequestInit = {}): Promise<Response> => front.answer(new Request(`${SITE}${p}`, x), "8.8.8.8"), r = await get("/"); assert.equal(r.status, 200); assert.equal(await r.text(), PAGE); const rules = r.headers.get("content-security-policy")!; assert.match(rules, /default-src 'none'; script-src 'sha256-[A-Za-z0-9+/=]{44}';/); assert.ok(!/script-src[^;]*unsafe/.test(rules)); for (const [k, v] of [["strict-transport-security", "max-age=31536000"], ["x-content-type-options", "nosniff"], ["referrer-policy", "no-referrer"], ["x-robots-tag", "noindex, nofollow"]] as const) assert.equal(r.headers.get(k), v);
  assert.equal((await get("/", { headers: { "if-none-match": r.headers.get("etag")! } })).status, 304); assert.equal((await get("/old/link")).status, 303); assert.equal((await get("/", { method: "POST" })).status, 405); assert.equal((await front.answer(new Request("https://other.example.test/"), "")).status, 421); assert.match(await (await get("/robots.txt")).text(), /Disallow: \//);
  assert.equal(deviceOf("Mozilla/5.0 (Linux; Android 15; Pixel) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36"), "Chrome on an Android phone"); assert.equal(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Version/19.0 Mobile/15E148 Safari/604.1"), "Safari on an iPhone"); assert.equal(deviceOf("curl"), "another device");
});

test("Over a real connection: open the page, sign in, read, and see a picture without the sender learning who looked", async () => {
  const asked: string[] = [], { h, front, code, place } = await start(async (u) => { asked.push(u); return { status: 200, to: "", bytes: PNG }; }), s = web(front, { site: SITE }); await new Promise<void>((ok) => { s.listen(0, "127.0.0.1", ok); }); const at = `http://127.0.0.1:${s.address().port}`, jar = new Map<string, string>();
  const { request } = await import("node:http"), call = (path: string, o: { body?: string; host?: string } = {}): Promise<{ status: number; type: string; text: string }> => new Promise((ok, bad) => { const q = request(new URL(at + path), { method: o.body === undefined ? "GET" : "POST", headers: { host: o.host ?? "mail.example.test", origin: SITE, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...(o.body === undefined ? {} : { "content-type": "application/json", "content-length": String(o.body.length) }) }, timeout: 5000, lookup: () => undefined }, (r) => { let t = ""; for (const c of [r.headers["set-cookie"] ?? []].flat()) { assert.match(c, /Path=\/; Secure; HttpOnly; SameSite=Lax/); const [k, v] = c.split(";")[0]!.split("=") as [string, string]; jar.set(k, v); } r.on("data", (b) => { t += Array.from(b, (x) => String.fromCharCode(x)).join(""); }); r.on("end", () => { ok({ status: r.statusCode!, type: String(r.headers["content-type"] ?? ""), text: t }); }); }); q.on("error", bad); (q as unknown as { end(b?: string): void }).end(o.body); }), ask = async (n: string, a: object): Promise<{ v?: unknown; error?: string }> => JSON.parse((await call(`/api/${n}`, { body: JSON.stringify(a) })).text) as { v?: unknown; error?: string };
  try {
    assert.equal((await call("/")).text, PAGE); assert.equal((await call("/", { host: "evil.example" })).status, 421); assert.equal((await ask("me", {})).error, "signed_out"); assert.equal((await ask("in.first", { place, code, password: "short" })).error, "password_refused"); assert.deepEqual((await ask("in.first", { place, code, password: "four plain words here" })).v, { next: "in", setup: true });
    const { secret } = (await ask("me.totp.start", {})).v as { secret: string }, { totp } = await import("../src/signin.js"); await ask("me.totp.finish", { code: await totp(secret, Math.floor(Date.now() / 30_000)) }); assert.deepEqual((await ask("me.look", { look: { theme: "dark" } })).v, null); assert.deepEqual(((await ask("me", {})).v as { look: object }).look, { theme: "dark" });
    await h.post.receive({ from: "shop@out.example", to: ["ama@bank.example"], raw: mail({ from: who("shop@out.example", "Shop"), to: [who("ama@bank.example")], subject: "Look", text: "Look", html: "<p>Look</p><img src=\"https://img.shop.com/a.png?who=ama\" width=\"300\" height=\"200\">" }), proof: PASS, at: Date.now() });
    const l = (await ask("mail.list", { box: "ama", place: "inbox" })).v as { rows: { thread: number; subject: string }[] }, t = (await ask("mail.thread", { box: "ama", thread: l.rows.find((r) => r.subject === "Look")!.thread })).v as { id: string }[], m = (await ask("mail.open", { box: "ama", id: t[0]!.id, pictures: true })).v as { html: string }, src = /src="([^"]+)"/.exec(m.html)![1]!.replaceAll("&amp;", "&"); assert.ok(src.startsWith("/api/picture?")); assert.equal(asked.length, 0);
    const p = await call(src); assert.equal(p.status, 200); assert.equal(p.type, "image/png"); assert.deepEqual(asked, ["https://img.shop.com/a.png?who=ama"]); assert.equal((await call(src.replace(/url=.*/, `url=${encodeURIComponent("https://other.com/x.png")}`))).status, 400); jar.clear(); assert.equal((await call(src)).status, 401); assert.equal(asked.length, 1);
  } finally { s.closeAllConnections(); s.close(); }
});

test("The email with a way back in says when it opens and that it isn't enough alone", () => {
  const m = wayBackMail({ app: "Mail", site: SITE }, "ama@home.example", `0a.${"b".repeat(48)}`, 90_000_000, 3_600_000), r = readMail(m.raw); assert.deepEqual(m.to, ["ama@home.example"]); assert.equal(r.from[0]!.address, "security@mail.example.test"); assert.match(r.text, /in 24 hours/); assert.match(r.text, /https:\/\/mail\.example\.test\/#back=0a\.b{48}/); assert.match(r.text, /opens nothing/);
});
