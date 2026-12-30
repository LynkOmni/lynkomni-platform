/** The app below a path of a web name it shares, with two ways in: what a browser holds for one opens nothing at the other, and nothing of the rest of that name is touched. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs"; import { runInNewContext } from "node:vm";
import { Api, shardOf } from "../src/api.js";
import { apiWorld, wayBackMail } from "../src/notice.js";
import { Front } from "../src/front.js";
import { held, homeOf, linkTo, pathOf } from "../src/place.js";
import { readMail } from "../src/mime.js";
import { SignIn, totp } from "../src/signin.js";
import { Shares } from "../src/share.js";
import { FileSql, MemoryBlobs } from "../hosts/node/store.js";
import { far, House } from "../hosts/node/house.js";
import { lynkRule } from "../hosts/rule.js";
import { bytes } from "./help.js";

const OUT = "https://app.example.test/e/mail", IN = "https://app.example.test/mail", WORD = "four plain words here";
const PAGE = '<!DOCTYPE html><html><head><title>Mail</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="manifest" href="/app.webmanifest"></head><body><a href="/x">x</a><script type="module">start()</script></body></html>';
async function start(): Promise<{ front: Front; code: string; place: string }> {
  const blobs = new MemoryBlobs(), h = new House({ site: OUT, sql: () => new FileSql(":memory:"), blobs, send: async () => undefined }), logins = new Map<string, SignIn>();
  const w = apiWorld(h, { app: "Mail", site: OUT, tier: async () => null, blob: (k) => blobs.get(k), wayBack: async () => undefined, signin: (s) => far(() => { let l = logins.get(s); if (!l) { l = new SignIn(new FileSql(":memory:"), { site: OUT, app: "Mail", rule: lynkRule }); logins.set(s, l); } return l; }), shares: (c, b) => far(() => new Shares(new FileSql(":memory:"), blobs, c, b)) });
  h.registryHere.take("bank.example", "c1"); const c = h.companyHere("c1"); c.addDomain("bank.example"); c.addPerson("ama", "Ama"); c.addMailbox("ama", "ama@bank.example", "Ama", { kind: "person" }); c.give("ama", "ama", "manage"); const place = await shardOf("ama@bank.example"), code = await w.signin(place).add(`${place}-c1-ama`, "ama@bank.example", { company: "c1", person: "ama" }, Date.now());
  const files: Record<string, Uint8Array> = { "app.webmanifest": bytes(JSON.stringify({ id: "/", name: "Mail", start_url: "/", scope: "/", icons: [{ src: "/icon-192.png" }] })), "sw.js": bytes("1"), "favicon.svg": bytes("<svg/>") };
  return { front: await Front.make(new Api(w, "own"), { site: OUT, also: [IN], page: PAGE, file: async (n) => files[n] ?? null }), code, place };
}
/** A browser that keeps cookies as browsers do: by name and path, and sends them only below that path. */
class Browser { jar = new Map<string, { name: string; path: string; value: string }>(); constructor(private front: Front) {}
  sent(path: string): string { return [...this.jar.values()].filter((c) => c.path === "/" || path === c.path || path.startsWith(`${c.path}/`)).map((c) => `${c.name}=${c.value}`).join("; "); }
  async go(url: string, body?: object, more: Record<string, string> = {}): Promise<Response> { const u = new URL(url), r = await this.front.answer(new Request(url, { ...(body ? { method: "POST", body: JSON.stringify(body) } : {}), headers: { cookie: this.sent(u.pathname), ...(body ? { "content-type": "application/json", origin: u.origin } : {}), ...more } }), "8.8.8.8"); for (const s of r.headers.getSetCookie()) { const m = /^([^=]+)=([^;]*); Path=([^;]+); Secure; HttpOnly; SameSite=Lax; Max-Age=(\d+)$/.exec(s)!; assert.ok(m, s); if (m[4] === "0") this.jar.delete(m[1]! + m[3]!); else this.jar.set(m[1]! + m[3]!, { name: m[1]!, value: m[2]!, path: m[3]! }); } return r; }
  async ask(at: string, name: string, args: object = {}): Promise<{ v?: unknown; error?: string }> { return await (await this.go(`${at}/api/${name}`, args)).json() as { v?: unknown; error?: string }; } }

test("Two ways in on one web name: each shows the page with its own files, and everything else on that name stays with its owner", async () => {
  const { front } = await start(), b = new Browser(front);
  for (const at of [OUT, IN]) {
    const path = pathOf(at), r = await b.go(at), page = await r.text(), rules = r.headers.get("content-security-policy")!; assert.equal(r.status, 200); assert.ok(page.includes(`href="${path}/favicon.svg"`) && page.includes(`href="${path}/app.webmanifest"`) && page.includes('<a href="/x">')); assert.ok(rules.includes(`connect-src ${at}/;`) && rules.includes(`worker-src ${at}/;`) && rules.includes("frame-ancestors 'none'") && !rules.includes("'self'"), rules);
    const m = await (await b.go(`${at}/app.webmanifest`)).json() as Record<string, unknown>; assert.deepEqual([m["id"], m["start_url"], m["scope"], m["icons"]], [path, path, path, [{ src: `${path}/icon-192.png` }]]); assert.equal((await b.go(`${at}/sw.js`)).headers.get("service-worker-allowed"), path);
    for (const old of [`${at}/`, `${at}/old/link`]) { const x = await b.go(old); assert.deepEqual([x.status, x.headers.get("location")], [303, path]); } const stop = await b.go(`${at}/api/stop?l=${"a".repeat(32)}`); assert.equal(stop.headers.get("location"), `${path}#stop=${"a".repeat(32)}`);
  }
  for (const u of ["/", "/business", "/e", "/e/mailbox", "/mailing", "/api/me", "/robots.txt", "/sw.js", "/e/api/me"]) assert.equal((await b.go(`https://app.example.test${u}`)).status, 404, u); assert.equal((await front.answer(new Request("https://other.example.test/mail"), "")).status, 421);
  await assert.rejects(() => Front.make({} as Api, { site: OUT, also: ["https://elsewhere.example/mail"], page: PAGE }), /one web name/);
});
test("Signed in at one way in, a person is a stranger at the other, whatever their browser is made to send", async () => {
  const { front, code, place } = await start(), b = new Browser(front); assert.equal((await b.ask(IN, "in.first", { place, code, password: WORD })).error, undefined); const { secret } = (await b.ask(IN, "me.totp.start")).v as { secret: string }; await b.ask(IN, "me.totp.finish", { code: await totp(secret, Math.floor(Date.now() / 30_000)) });
  assert.ok((await b.ask(IN, "me")).v); assert.equal((await b.ask(OUT, "me")).error, "signed_out"); assert.deepEqual([...b.jar.values()].map((c) => [c.name, c.path]).sort(), [["__Secure-mail", "/mail"], ["__Secure-mail-device", "/mail"]]); assert.equal(b.sent("/business"), "", "the other programs on that name never receive it");
  const cookie = b.sent("/mail"), me = (at: string, c: string, origin = "https://app.example.test"): Promise<Response> => front.answer(new Request(`${at}/api/me`, { method: "POST", body: "{}", headers: { cookie: c, origin, "content-type": "application/json" } }), "8.8.8.8"); assert.equal((await me(IN, cookie)).status, 200); assert.equal((await me(OUT, cookie)).status, 401, "carried over by hand"); assert.equal((await me(IN, cookie.replaceAll("__Secure-", "__Host-"))).status, 401);
  assert.equal((await me(IN, `${cookie}; __Secure-mail=00.${"0".repeat(64)}`)).status, 401, "two of the same name: one of them was slipped in"); assert.equal((await me(IN, cookie, "https://other.example.test")).status, 403);
  await b.ask(IN, "me.out"); assert.equal((await b.ask(IN, "me")).error, "signed_out");
});
test("Links in emails lead to the page below its path", () => {
  assert.equal(linkTo(`${OUT}/`, "ask=1"), `${OUT}#ask=1`); assert.equal(linkTo("https://mail.example.test", "ask=1"), "https://mail.example.test/#ask=1"); assert.equal(homeOf("https://mail.example.test/"), "https://mail.example.test"); assert.equal(held("a=1; __Host-mail=x; b=2", "__Host-mail"), "x"); assert.equal(held(null, "a"), "");
  const m = readMail(wayBackMail({ app: "Mail", site: OUT }, "ama@home.example", `0a.${"b".repeat(48)}`, 90_000_000, 3_600_000).raw); assert.match(m.text, /https:\/\/app\.example\.test\/e\/mail#back=0a\.b{48}/);
});
test("The helper beside the page works for its own way in only: no window, no page and no drawer of another program", async () => {
  const on: Record<string, (e: object) => void> = {}, opened: string[] = [], said: string[] = [], shown: boolean[] = [], drawers: string[] = []; let wait: Promise<unknown> = Promise.resolve(), asked = 0; const tab = (url: string): object => ({ url, focused: true, visibilityState: "visible", postMessage: () => said.push(url), focus: async () => { said.push(`focus ${url}`); } });
  let tabs = [tab("https://app.example.test/business"), tab("https://app.example.test/mail#mail=x"), tab("https://app.example.test/e/mailbox")]; const self = { addEventListener: (n: string, f: (e: object) => void) => { on[n] = f; }, skipWaiting: () => undefined, location: { origin: "https://app.example.test" }, registration: { scope: OUT, showNotification: async (_t: string, o: { silent: boolean; icon: string }) => { shown.push(o.silent); assert.equal(o.icon, "/e/mail/icon-192.png"); }, getNotifications: async () => [] }, clients: { claim: async () => undefined, matchAll: async () => tabs, openWindow: async (u: string) => { opened.push(u); } } };
  runInNewContext(readFileSync("mail/app/sw.js", "utf8"), { self, URL, Response, indexedDB: { open: (n: string) => { drawers.push(n); return {}; } }, caches: { has: async () => false }, fetch: async () => { asked++; throw new TypeError("off"); } }); const fire = async (n: string, e: object): Promise<void> => { on[n]!({ waitUntil: (p: Promise<unknown>) => { wait = p; }, ...e }); await wait; }, open = `ama/${"a".repeat(32)}`, press = { notification: { close: () => undefined, data: { open } } };
  await fire("push", { data: { json: () => ({ title: "New email", open }) } }); assert.deepEqual(shown, [false], "another program in front doesn't hush our alert"); await fire("notificationclick", press); assert.deepEqual(opened, [`/e/mail#mail=${open}`]); assert.deepEqual(said, []); tabs = [...tabs, tab(OUT)]; await fire("notificationclick", press); assert.deepEqual(said, [OUT, `focus ${OUT}`]);
  let took = 0; for (const p of ["/", "/business", "/mail", "/api/file?id=1", "/mail/api/file?id=1"]) on["fetch"]!({ request: { url: `https://app.example.test${p}`, mode: "navigate", method: "GET" }, respondWith: () => { took++; }, waitUntil: () => undefined }); assert.equal(took, 0); on["fetch"]!({ request: { url: `${OUT}/api/file?id=1`, mode: "cors", method: "GET" }, respondWith: () => { took++; }, waitUntil: () => undefined }); await new Promise((r) => setTimeout(r, 5)); assert.equal(took, 1); assert.equal(asked, 1); assert.deepEqual(drawers, ["mail/e/mail"]);
});
