/** A whole small world behind the door, for the tests: one server, its logins and shares, and a company with an owner. */
import assert from "node:assert/strict";
import { Api, limitsOf, shardOf, type ApiWorld, type Args, type Given, type Tier } from "../src/api.js";
import { apiWorld } from "../src/notice.js";
import { SOLD } from "../src/sold.js";
import { SignIn, totp, type Where } from "../src/signin.js";
import { Shares } from "../src/share.js";
import { FileSql } from "../hosts/node/store.js";
import { far, type House } from "../hosts/node/house.js";
import { house, T0 } from "./help.js";
import type { Outgoing, World } from "../src/post.js";
import { NotNow, type Dns } from "../src/dns.js";

export const SITE = "https://mail.example.test", WORD = "four plain words here"; export const phone: Where = { device: "Phone", known: "", net: "10.0.0.1" };
export const zone: Record<string, string[]> = {}; export const HOME = { mx: [{ host: "mx.mail.example", order: 10 }], spf: "include:_spf.mail.example", keys: [{ selector: "k1", record: "v=DKIM1; k=ed25519; p=AAAA" }], reports: "" }; export const dns: Dns = { txt: async (n) => { const z = zone[n]; if (z?.[0] === "?") throw new NotNow(n); return z ?? []; }, mx: async (n) => (zone[`mx ${n}`] ?? []).map((x) => ({ order: Number(x.split(" ")[0]), host: x.split(" ")[1]! })), a: async () => [], aaaa: async () => [], cname: async (n) => { const z = zone[`cname ${n}`]; if (z?.[0] === "?") throw new NotNow(n); return z ?? []; } };
/** The machine in front of the made-up house: which web addresses have a locked line. */ export const locked = new Set<string>(), given: string[] = [];
export interface Home { /** What was asked of a list on the internet, and what it answers. */ asked: { said: string[]; gives: number; heads: Record<string, string>[] }; sent: Outgoing[]; h: House; api: Api; w: ApiWorld; clock: { now: number }; broke: unknown[]; back: { to: string; code: string }[]; ask(name: string, token?: string, args?: Args, where?: Where): Promise<Given> }
export function home(kind: "own" | "sold" = "own", tier: Tier = null, stops?: World["stops"], alertsFrom?: string[], work?: World["work"]): Home {
  const t = house(kind === "sold" && tier ? () => limitsOf(tier) : undefined, undefined, undefined, stops, alertsFrom, work), logins = new Map<string, SignIn>(), shares = new Map<string, Shares>(), clock = { now: T0 }, broke: unknown[] = [], back: { to: string; code: string }[] = [], asked: Home["asked"] = { said: [], gives: 200, heads: [] };
  const w = apiWorld(t.h, { app: "Mail", site: SITE, now: () => clock.now, broke: (_r, e) => { broke.push(e); }, tier: async () => tier, blob: (k) => t.blobs.get(k), wayBack: async (to, code) => { back.push({ to, code }); }, dns, places: { target: "own.mail.example", ready: async (h) => locked.has(h), gone: async (h) => { given.push(h); locked.delete(h); } }, home: async () => HOME, poster: async (u, t, b, more) => { asked.said.push(`${u} ${t} ${b}`); if (more) asked.heads.push(more); return asked.gives; }, signin: (s) => far(() => { let l = logins.get(s); if (!l) { l = new SignIn(new FileSql(":memory:"), { site: SITE, app: "Mail", rule: (p, _w, two) => ([...p].length < (two ? 8 : 15) ? ["too_short"] : []) }); logins.set(s, l); } return l; }), shares: (c, id) => far(() => { const k = `${c}/${id}`; let s = shares.get(k); if (!s) { s = new Shares(new FileSql(":memory:"), t.blobs, c, id); shares.set(k, s); } return s; }) }), api = new Api(w, kind, kind === "sold" ? SOLD : {});
  return { asked, sent: t.sent, h: t.h, api, w, clock, broke, back, ask: (name, token = "", args = {}, where = phone) => api.ask({ name, args, token, where }) };
}
export const v = <T = Record<string, unknown>>(g: Given): T => { assert.equal(g.status, 200, JSON.stringify(g.body)); return (g.body as { v: T }).v; }; export const says = (g: Given, code: string): void => { assert.equal((g.body as { error?: string }).error, code, JSON.stringify(g.body)); };
/** A company with an owner who also has a mailbox of their own. */
export async function company(x: Home, id: string, domain: string, first = "ama"): Promise<{ token: string; box: string; secret: string; login: string }> {
  x.h.registryHere.take(domain, id); const c = x.h.companyHere(id); c.addDomain(domain); c.addPerson(first, "Ama Mensah"); c.setAdmin(first, "owner"); c.addMailbox(first, `${first}@${domain}`, "Ama Mensah", { kind: "person" }); c.give(first, first, "manage"); const login = `${first}@${domain}`, place = await shardOf(login), code = await x.w.signin(place).add(`${place}-${id}-${first}`, login, { company: id, person: first }, x.clock.now); return { ...await open(x, login, code), box: first, login };
}
export async function open(x: Home, login: string, code: string): Promise<{ token: string; secret: string }> { const g = await x.ask("in.first", "", { place: await shardOf(login), code, password: WORD }), token = g.token!; assert.equal(v<{ setup: boolean }>(g).setup, true); says(await x.ask("mail.list", token, { box: "ama", place: "inbox" }), "second_step_first"); const { secret } = v<{ secret: string }>(await x.ask("me.totp.start", token)); assert.equal(v<{ codes: string[] }>(await x.ask("me.totp.finish", token, { code: await totp(secret, Math.floor(x.clock.now / 30_000)) })).codes.length, 10); return { token, secret }; }
/** A colleague with a mailbox of their own, signed in. */
export async function mate(x: Home, a: { token: string }, name: string, domain = "bank.example"): Promise<{ id: string; token: string; address: string }> { const address = `${name.toLowerCase()}@${domain}`, r = v<{ id: string; address: string }>(await x.ask("run.person.new", a.token, { address, name: `${name} Test` })), code = r.address.split("#first=")[1]!.slice(3); return { id: r.id, address, token: (await open(x, address, code)).token }; }
