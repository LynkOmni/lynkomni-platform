import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import worker, { CompanyMachine, MailboxMachine, OutboxMachine, RegistryMachine, SharesMachine, SignInMachine } from "../worker.js";
import { KIND, NAME, ONLY } from "../app.js";
import { Api, type ApiWorld } from "../../mail/src/api.js";
import { FUNCTIONS } from "../../mail/src/plan.generated.js";
import type { Env, State } from "../../mail/hosts/cloudflare/worker.js";

test("Whatever the settings say, this program is CruxMail: the group's own app", () => {
  const state = { id: { name: "x" }, storage: {} } as unknown as State, env = { APP: "Another name", KIND: "sold", SITE: "https://mail.example.test" } as unknown as Env;
  for (const M of [CompanyMachine, MailboxMachine, OutboxMachine, RegistryMachine, SharesMachine, SignInMachine]) { const e = (new M(state, env) as unknown as { env: Env }).env; assert.equal(e.APP, "CruxMail"); assert.equal(e.KIND, "own"); assert.equal(e.SITE, env.SITE); }
  assert.equal(env.APP, "Another name", "what it was given is left as it was"); assert.equal(NAME, "CruxMail"); assert.equal(KIND, "own");
});
test("Every function of its own is refused by the customers' app, which can't even be made with it", () => {
  const w = {} as ApiWorld, own = new Api(w, "own", ONLY); for (const [n, c] of Object.entries(ONLY)) { assert.equal(FUNCTIONS[c.fn], undefined, `${n} stands in the plan, so it belongs in mail/`); assert.throws(() => new Api(w, "sold", { [n]: c }), /no place/); assert.ok(own.names().includes(n)); }
  const made = { fn: "only_ours", may: "me" as const, run: async () => null }; assert.ok(new Api(w, "own", { "only.ours": made }).names().includes("only.ours")); assert.throws(() => new Api(w, "sold", { "only.ours": made }), /no place/);
});
test("Its page carries its name, its logo and its colours, and every file it names is there", async () => {
  const at = "cruxmail/dist/page/", page = readFileSync(`${at}app/index.html`, "utf8"), manifest = JSON.parse(readFileSync(`${at}app/app.webmanifest`, "utf8")) as { name: string; short_name: string; icons: { src: string }[] };
  assert.match(page, /<title>CruxMail<\/title>/); assert.equal(manifest.name, "CruxMail"); assert.equal(manifest.short_name, "CruxMail"); assert.equal(manifest.icons.length, 3); assert.ok(!/MADE UP|SampleDoor/.test(page), "nothing made up in the real app"); assert.ok(page.includes('"group":true') && !/"sells":true|"gives":\[/.test(page), "nobody opens an account here, and there is no plan to buy");
  for (const t of ["light", "dark"]) assert.ok(page.includes(btoa(readFileSync(`cruxmail/vendor/cruxmail/svg/cruxmail-logo-${t}.svg`, "utf8"))), `the ${t} logo`);
  const named = [...page.matchAll(/<link rel="[^"]*icon" href="\/([^"]+)"/g)].map((m) => m[1]!), files = [...named, ...manifest.icons.map((i) => i.src.slice(1)), "badge.png", "sw.js"]; assert.deepEqual(named, ["favicon.svg", "favicon.png", "apple-touch-icon.png"]); for (const f of files) assert.ok(existsSync(`${at}app/${f}`), f);
  const env = { SITE: "https://mail.example.test", SIGNIN: {}, SHARES: {}, ASSETS: { fetch: async (r: Request) => { const p = `${at}app${new URL(r.url).pathname}`; return existsSync(p) ? new Response(readFileSync(p) as Uint8Array<ArrayBuffer>) : new Response("", { status: 404 }); } } } as unknown as Env;
  const get = (p: string): Promise<Response> => worker.fetch(new Request(`https://mail.example.test${p}`), env); assert.match(await (await get("/")).text(), /<title>CruxMail<\/title>/);
  for (const f of files) { const r = await get(`/${f}`); assert.equal(r.status, 200, f); assert.ok((r.headers.get("content-type") ?? "").length > 5); } assert.equal((await get("/")).headers.get("x-robots-tag"), "noindex, nofollow"); assert.match(await (await get("/robots.txt")).text(), /Disallow: \//); assert.equal((await worker.fetch(new Request("https://mail.example.test/"), {} as Env)).status, 404, "without its settings it says nothing");
});
