/** LynkDev on the page (build section 11; the cloud's own copy is services/developers.py): apps and their team, keys, a business's
 *  permission, requests with why they failed, notices to an app's server, use and the monthly limit. It works on practice businesses
 *  and a practice server, on its own and offline; the rules are ts/src/devrules.ts. A key or a secret is handed back once and only its
 *  mark is kept. Times are whole seconds, money whole US cents. */
import { DEVELOPERS } from "./developers.generated.js";
import { DEV_EVENTS, devClean, devCost, devDestination, devEndpointProblem, devMay, devNextTry, devScopes, devSign, devWrites } from "./devrules.js";
import type { DevCode } from "./devrules.js";
import type { DevAgent } from "./devdoor.js";
import type { DevJob } from "./devfile.js";
import type { DevRule } from "./devauto.js";
import type { DevAlarm, DevOwn, DevPassing, DevPast } from "./devmore.js";
import { devAsked, devChange, devFieldsProblem, devFill, devFind, devForward, devKind, devKindRule, devLooksLikeCard, devMake, devPage, devPlaceNew, devRelated, devReset, devShown } from "./devplaces.js";
import { devKept, devLike, devRefuses, devReply, devTakes, devWrong } from "./devfields.js";
import type { DevFields, DevPlace, DevRecord } from "./devplaces.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { DevWatch } from "./devwatch.js";
import type { DevDid, DevOut, DevPass } from "./devwatch.js";

export type DevEnv = "test" | "live";
export type DevRole = "owner" | "developer" | "viewer";
export interface DevKey { id: string; env: DevEnv; mark: string; hint: string; scopes: string[]; networks: string[]; at: number; ends: number; stopped: boolean; used: number | null; place: string | null; name: string; note: string; net: string | null }
export interface DevSend { id: string; about: string; from: string; event: string; type: string; n: number; body: string; signed: string; state: "queued" | "sent" | "confirmed" | "failed"; tries: number; first: number; next: number | null; said: string; log: { at: number; said: string; ms?: number }[] }
export interface DevHook { id: string; env: DevEnv; url: string; events: string[]; secret: string; old: { secret: string; ends: number } | null; on: "on" | "off" | "stopped"; n: number; failing: number | null; sends: DevSend[]; note: string }
export interface DevApp { id: string; name: string; scopes: string[]; on: boolean; version: string; team: { person: string; role: DevRole }[]; keys: DevKey[]; hooks: DevHook[]; places: DevSpot[]; agents: DevAgent[]; jobs: DevJob[]; rules: DevRule[]; nets: DevNet[]; first: string | null; alerts: DevAlert[]; alarms: DevAlarm[]; wrote: DevOwn[]; past: DevPast[]; blocked: string[]; passing: DevPassing | null; passes: DevPass[]; did: DevDid[]; out: DevOut | null }
/** A named list of network addresses that several keys use. */
export interface DevNet { id: string; name: string; networks: string[] }
export type DevAlertKind = (typeof DEVELOPERS.health.kinds)[number];
/** Something that needs the developer: when it was seen, about which key or address, and when it was over. */
export interface DevAlert { id: string; kind: DevAlertKind; about: string; at: number; ended: number | null; code: string; n: number }
/** A practice place of an app, with its own number. */
export interface DevSpot { id: string; doc: DevPlace }
export interface DevReq { id: string; at: number; app: string; env: DevEnv | null; business: string; scope: string; method: string; status: number; code: DevCode | null; sent: unknown; again: boolean; place: string | null; record: string | null; key: string | null; address: string; version: string; got: unknown; ms: number | null }
/** What a developer looks for among the requests: every part is optional. */
export interface DevSeek { hours?: number; bad?: boolean; method?: string; scope?: string; code?: string; key?: string; business?: string; about?: string; from?: number; to?: number }
export interface DevGroup { code: DevCode; method: string; scope: string; times: number; last: number; keys: string[] }
export interface DevAnswer { status: number; body: unknown; again: boolean; id: string }
export type DevWhy = "name" | "rights" | "scopes" | "many" | "prove" | "gone" | "own_role" | "person" | "days" | "network" | "events" | "off" | "cents" | "plan" | "url_https" | "url_private" | "url_bad" | "place_name" | "place_many" | "place_gone" | "time" | "practice_only" | "no_fields" | "too_big" | "calls" | "cloud_soon" | "file" | "moved" | "rule_name" | "rule_never" | "rule_same" | "rule_fields" | "rule_loop" | "rule_first" | "join_first" | "last_scope" | "in_use" | "alarm" | "event" | "window";
export type DevDone<X = object> = ({ ok: true } & X) | { ok: false; why: DevWhy };
const devNo = (why: DevWhy): { ok: false; why: DevWhy } => ({ ok: false, why });
const DEV_DAY = 86400;
const devDay = (t: number): string => new Date(t * 1000).toISOString().slice(0, 10);

/** Whether the new places reach further than the old ones: an empty list is everywhere. */
const devWider = (old: readonly string[], now: readonly string[]): boolean => old.length > 0 && (!now.length || now.some((n) => !old.includes(n)));

export class LiveDev {
  apps: DevApp[] = []; log: DevReq[] = []; days = new Map<string, number>(); cap: number | null = null; plan: keyof typeof DEVELOPERS.plans = "starter";
  /** What each business allows: business, then app, then its permissions. */
  allowed = new Map<string, Map<string, Set<string>>>();
  /** What the practice server of the developer answers. */
  server = 200;
  /** LynkHub says here whether a permission may be allowed: only for an app this business joined, and only what was looked at. */
  gate: ((business: string, app: string, scope: string) => boolean) | null = null;
  /** The app automations listen here: the app, where it happened, what, the record, the event, and whether it is real. */
  heard: ((a: DevApp, from: string, type: string, record: string, event: string, live: boolean) => void) | null = null;
  /** Milliseconds of a clock that only goes forward; `took` gives a sample its own answer time. */
  watch: () => number = () => (typeof performance !== "undefined" ? performance.now() : 0); took: number | null = null;
  private repeats = new Map<string, { mark: string; answer: DevAnswer; at: number }>(); private second = new Map<string, { at: number; n: number }>(); private made = 0;
  /** The money of the samples: the business's own, handed in by the page. */
  currency: string | null = null;
  /** LynkHub's practice copies: the made-up records behind a copy's number, for the app it was opened for (ts/src/hubcopy.ts). */
  copyOf: ((place: string, app: string) => { id: string; doc: DevPlace; scopes: Set<string> } | null) | null = null;
  constructor(public now: () => number, readonly random: (n: number) => string = devRandom) {}

  /** The app and the key a text belongs to. */
  keyOf(key: string): { a: DevApp; k: DevKey } | null { const mark = shaHex(sha256(shaUtf8(key))); for (const a of this.apps) { const k = a.keys.find((x) => x.mark === mark); if (k) return { a, k }; } return null; }
  app(id: string): DevApp | undefined { return this.apps.find((a) => a.id === id); }
  role(app: DevApp, who: string): DevRole | null { return app.team.find((m) => m.person === who)?.role ?? null; }
  private may(app: DevApp | undefined, who: string, what: string): app is DevApp { return !!app && devMay(this.role(app, who) ?? "", what); }

  create(who: string, name: string, scopes: readonly string[]): DevDone<{ app: DevApp }> {
    const n = name.trim(), s = devScopes(scopes);
    if (!n || [...n].length > 50) return devNo("name");
    if (!s.ok) return devNo("scopes");
    const app: DevApp = { id: `app${++this.made}`, name: n, scopes: s.scopes, on: true, version: DEVELOPERS.versions.current, team: [{ person: who, role: "owner" }], keys: [], hooks: [], places: [], agents: [], jobs: [], rules: [], nets: [], first: null, alerts: [], alarms: [], wrote: [], past: [], passing: null, blocked: [], passes: [], did: [], out: null };
    this.apps.push(app); this.watcher.did(app, who, "app", "made", n); return { ok: true, app };
  }
  askMore(id: string, who: string, scopes: readonly string[]): DevDone {
    const a = this.app(id), s = devScopes(scopes); if (!this.may(a, who, "build")) return devNo("rights"); if (!s.ok) return devNo("scopes");
    const more = s.scopes.filter((x) => !a.scopes.includes(x)); if (more.length) this.watcher.did(a, who, "scopes", "made", more.join(", ")); a.scopes = [...new Set([...a.scopes, ...s.scopes])].sort(); return { ok: true };
  }
  /** The app gives permissions up: gone from every business, key and notice at once. A key left with nothing stops. */
  askLess(id: string, who: string, scopes: readonly string[]): DevDone {
    const a = this.app(id); if (!this.may(a, who, "team")) return devNo("rights"); const left = a.scopes.filter((s) => !scopes.includes(s)); if (!left.length) return devNo("last_scope"); if (left.length < a.scopes.length) this.watcher.did(a, who, "scopes", "deleted", a.scopes.filter((s) => !left.includes(s)).join(", ")); a.scopes = left;
    for (const b of this.allowed.values()) { const s = b.get(id); if (s) for (const x of scopes) s.delete(x); }
    for (const k of [...a.keys]) { k.scopes = k.scopes.filter((s) => !scopes.includes(s)); if (!k.scopes.length) k.stopped = true; }
    const can = this.eventsFor(a); for (const h of a.hooks) h.events = h.events.filter((e) => can.includes(e)); a.hooks = a.hooks.filter((h) => h.events.length); return { ok: true };
  }
  /** The next number for something made here. */
  next(): number { return ++this.made; }
  switchApp(id: string, who: string, on: boolean): DevDone { const a = this.app(id); if (!this.may(a, who, "team")) return devNo("rights"); a.on = on; this.watcher.did(a, who, "app", on ? "on" : "off"); return { ok: true }; }
  /** The owner sets the team; nobody changes their own role and the app keeps its owner. */
  setRole(id: string, who: string, person: string, role: DevRole | null): DevDone {
    const a = this.app(id); if (!this.may(a, who, "team")) return devNo("rights");
    if (!/^(?!\.)(?!.*\.\.)[a-z0-9._]{3,30}(?<!\.)$/.test(person)) return devNo("person");
    if (person === who || role === "owner" || this.role(a, person) === "owner") return devNo("own_role");
    a.team = a.team.filter((m) => m.person !== person); if (role) a.team.push({ person, role }); this.watcher.did(a, who, "team", role ? "changed" : "deleted", role ? `@${person} ${role}` : `@${person}`); return { ok: true };
  }

  /** Passes made from a key, the log at the developer's own place, and who changed what. */
  readonly watcher = new DevWatch(this);
  // ---- keys
  works(k: DevKey): boolean { return !k.stopped && k.ends > this.now(); }
  newKey(id: string, who: string, env: DevEnv, proved: boolean, o: { scopes?: readonly string[]; networks?: readonly string[]; days?: number; place?: string | null; name?: string; note?: string; net?: string | null; how?: "replaced" } = {}): DevDone<{ key: string; id: string }> {
    const a = this.app(id), t = this.now(); if (!this.may(a, who, env === "live" ? "live" : "keys")) return devNo("rights");
    if (env === "live" && this.plan === "free") return devNo("plan");
    if (env === "live" && !proved) return devNo("prove");
    if (o.place && (env !== "test" || !a.places.some((x) => x.id === o.place))) return devNo("place_gone");
    const s = devScopes(o.scopes ?? a.scopes), days = o.days ?? DEVELOPERS.keys.longest_days; if (!s.ok || s.scopes.some((x) => !a.scopes.includes(x))) return devNo("scopes");
    if (!Number.isInteger(days) || days < 1 || days > DEVELOPERS.keys.longest_days) return devNo("days");
    if ((o.networks ?? []).some((n) => devNetwork(n) === null)) return devNo("network");
    const net = o.net !== undefined ? o.net : env === "live" && !(o.networks ?? []).length ? a.first : null; if (net && !a.nets.some((n) => n.id === net)) return devNo("network");
    if (a.keys.filter((k) => this.works(k)).length >= DEVELOPERS.keys.per_app) return devNo("many");
    const key = DEVELOPERS.environments[env].prefix + this.random(32), kid = `key${++this.made}`;
    a.keys.push({ id: kid, env, mark: shaHex(sha256(shaUtf8(key))), hint: key.slice(-4), scopes: s.scopes, networks: [...(o.networks ?? [])], at: t, ends: t + days * DEV_DAY, stopped: false, used: null, place: o.place ?? null, name: devShort(o.name, 50), note: devShort(o.note, 200), net }); this.watcher.did(a, who, "keys", o.how ?? "made", devShort(o.name, 50) || `…${key.slice(-4)}`);
    return { ok: true, key, id: kid };
  }
  /** Its name and note, where it works from and what it may do. Whatever gives a live key more asks for the proof again; taking away never does. */
  editKey(id: string, who: string, kid: string, proved: boolean, o: { name?: string; note?: string; scopes?: readonly string[]; networks?: readonly string[]; net?: string | null }): DevDone {
    const a = this.app(id), k = a?.keys.find((x) => x.id === kid); if (!a || !k || !this.works(k)) return devNo("gone"); if (!this.may(a, who, k.env === "live" ? "live" : "keys")) return devNo("rights");
    const s = devScopes(o.scopes ?? k.scopes); if (!s.ok || s.scopes.some((x) => !a.scopes.includes(x))) return devNo("scopes"); const nets = [...(o.networks ?? k.networks)]; if (nets.some((n) => devNetwork(n) === null)) return devNo("network");
    const net = o.net === undefined ? k.net : o.net; if (net && !a.nets.some((n) => n.id === net)) return devNo("network");
    const wider = s.scopes.some((x) => !k.scopes.includes(x)) || devWider(this.nets(a, k), this.nets(a, { net, networks: nets })); if (k.env === "live" && wider && !proved) return devNo("prove");
    const same = JSON.stringify([k.scopes, k.networks, k.net]) === JSON.stringify([s.scopes, nets, net]); k.scopes = s.scopes; k.networks = nets; k.net = net; if (o.name !== undefined) k.name = devShort(o.name, 50); if (o.note !== undefined) k.note = devShort(o.note, 200); if (!same) this.watcher.did(a, who, "keys", "changed", k.name || `…${k.hint}`); return { ok: true };
  }
  /** Permissions a key holds and never used while the requests are kept; empty for a key that has not worked yet. */
  neverUsed(app: string, kid: string): string[] { const k = this.app(app)?.keys.find((x) => x.id === kid), did = new Set(this.log.filter((r) => r.key === kid && r.status < 400).map((r) => r.scope)); return k && did.size ? k.scopes.filter((s) => !did.has(s)) : []; }
  /** A new key with the same permissions; the old one works on for the chosen hours. */
  rollKey(id: string, who: string, kid: string, proved: boolean, hours = 24): DevDone<{ key: string; id: string }> {
    const a = this.app(id), k = a?.keys.find((x) => x.id === kid); if (!a || !k || !this.works(k)) return devNo("gone"); if (!(DEVELOPERS.keys.roll_overlap_hours as readonly number[]).includes(hours)) return devNo("time");
    const end = k.ends; k.ends = Math.min(end, this.now() + hours * 3600);
    const r = this.newKey(id, who, k.env, proved, { scopes: k.scopes, networks: k.networks, place: k.place, name: k.name, note: k.note, net: k.net, how: "replaced" }); if (!r.ok) k.ends = end; return r;
  }
  stopKey(id: string, who: string, kid: string): DevDone { const a = this.app(id), k = a?.keys.find((x) => x.id === kid); if (!this.may(a, who, "keys")) return devNo("rights"); if (!k) return devNo("gone"); if (!k.stopped) this.watcher.did(a, who, "keys", "stopped", k.name || `…${k.hint}`); k.stopped = true; return { ok: true }; }

  // ---- networks used by several keys
  /** Every address a key may be used from: its own and those of its list; empty means everywhere. */
  nets(a: DevApp, k: { net: string | null; networks: readonly string[] }): string[] { return [...new Set([...(a.nets.find((n) => n.id === k.net)?.networks ?? []), ...k.networks])]; }
  /** Makes a list or changes one. When a live key would work from more places, the person proves it is them. */
  setNet(id: string, who: string, nid: string | null, name: string, networks: readonly string[], proved = false): DevDone<{ net: DevNet }> {
    const a = this.app(id); if (!this.may(a, who, "live")) return devNo("rights"); const n = name.trim(), old = a.nets.find((x) => x.id === nid); if (nid && !old) return devNo("gone");
    if (!n || [...n].length > 50 || a.nets.some((x) => x !== old && x.name.toLowerCase() === n.toLowerCase())) return devNo("name"); if (!networks.length || networks.length > DEVELOPERS.networks.addresses || networks.some((x) => devNetwork(x) === null)) return devNo("network");
    if (!old && a.nets.length >= DEVELOPERS.networks.per_app) return devNo("many"); if (old && !proved && devWider(old.networks, networks) && a.keys.some((k) => k.env === "live" && k.net === nid && this.works(k))) return devNo("prove");
    this.watcher.did(a, who, "nets", old ? "changed" : "made", `${n}: ${[...new Set(networks)].join(", ")}`); if (old) { old.name = n; old.networks = [...new Set(networks)]; return { ok: true, net: old }; } const net = { id: `net${++this.made}`, name: n, networks: [...new Set(networks)] }; a.nets.push(net); return { ok: true, net };
  }
  /** Which list every new live key starts with; null for none. */
  firstNet(id: string, who: string, nid: string | null): DevDone { const a = this.app(id); if (!this.may(a, who, "live")) return devNo("rights"); if (nid && !a.nets.some((n) => n.id === nid)) return devNo("gone"); a.first = nid; return { ok: true }; }
  /** A list a working key uses stays: without it the key would work from everywhere. */
  dropNet(id: string, who: string, nid: string): DevDone { const a = this.app(id); if (!this.may(a, who, "live")) return devNo("rights"); if (a.first === nid || a.keys.some((k) => k.net === nid && this.works(k))) return devNo("in_use"); const gone = a.nets.find((n) => n.id === nid); if (gone) this.watcher.did(a, who, "nets", "deleted", gone.name); a.nets = a.nets.filter((n) => n.id !== nid); return { ok: true }; }

  // ---- the app itself
  rename(id: string, who: string, name: string): DevDone { const a = this.app(id), n = name.trim(); if (!this.may(a, who, "team")) return devNo("rights"); if (!n || [...n].length > 50) return devNo("name"); a.name = n; this.watcher.did(a, who, "app", "changed", n); return { ok: true }; }
  /** The app, its keys, requests and notices are gone; every business's permission for it too. */
  deleteApp(id: string, who: string, proved = false): DevDone {
    const a = this.app(id); if (!this.may(a, who, "team")) return devNo("rights"); if (!proved && a.keys.some((k) => k.env === "live" && this.works(k))) return devNo("prove");
    this.apps = this.apps.filter((x) => x !== a); this.log = this.log.filter((r) => r.app !== id); for (const m of this.allowed.values()) m.delete(id); return { ok: true };
  }
  /** What to have done before real businesses use the app, each worked out from what is there. */
  ready(a: DevApp): { what: "tried" | "key" | "networks" | "notices" | "team"; done: boolean }[] {
    const live = a.keys.filter((k) => k.env === "live" && this.works(k));
    return [{ what: "tried", done: this.log.some((r) => r.app === a.id && r.env === "test" && r.status < 400) }, { what: "key", done: live.length > 0 }, { what: "networks", done: live.length > 0 && live.every((k) => this.nets(a, k).length > 0) }, { what: "notices", done: a.hooks.some((h) => h.env === "live" && h.on === "on") }, { what: "team", done: a.team.length > 1 }];
  }
  /** Looks for what needs the developer now, keeps when it began, and closes what is over. It tells; it never acts. */
  check(id: string): DevAlert[] {
    const a = this.app(id), t = this.now(), H = DEVELOPERS.health; if (!a) return []; const now: Pick<DevAlert, "kind" | "about" | "code" | "n">[] = [], day = this.log.filter((r) => r.app === id && r.at > t - H.hours * 3600), good = a.keys.filter((k) => this.works(k));
    const bad = day.filter((r) => r.code && r.code !== "wrong_network" && r.code !== "address_blocked"), top = this.groups(id, H.hours).find((g) => g.code !== "wrong_network" && g.code !== "address_blocked"); if (top && day.length >= H.least && bad.length * 100 >= day.length * H.percent) now.push({ kind: "failing", about: "", code: top.code, n: bad.length });
    for (const k of good) { const n = day.filter((r) => r.key === k.id && r.code === "wrong_network").length; if (n) now.push({ kind: "blocked", about: k.id, code: "wrong_network", n }); if (k.env === "live" && k.ends - t < H.ending_days * DEV_DAY) now.push({ kind: "ending", about: k.id, code: "", n: 0 }); }
    for (const h of a.hooks) if (h.on === "stopped" || (h.on === "on" && h.failing !== null)) now.push({ kind: "address", about: h.id, code: h.on === "stopped" ? "endpoint_stopped" : "", n: h.sends.filter((s) => s.state !== "confirmed").length });
    const limit = DEVELOPERS.plans[this.plan], used = this.days.get(devDay(t)) ?? 0; if (limit !== null && !this.cap && used * 100 >= limit * DEVELOPERS.alerts_percent[0]) now.push({ kind: "limit", about: "", code: "", n: used });
    for (const m of a.alarms) { const from = t - m.hours * 3600, n = m.what === "notices" ? a.hooks.reduce((c, h) => c + h.sends.reduce((d, s) => d + s.log.filter((x) => x.at > from && !/^2\d\d$/.test(x.said)).length, 0), 0) : this.log.filter((r) => r.app === id && r.at > from && r.code && (m.what === "any" || r.code === m.what)).length; if (n >= m.times) now.push({ kind: "own", about: m.id, code: m.what, n }); }
    for (const x of a.alerts) if (x.ended === null) { const y = now.find((z) => z.kind === x.kind && z.about === x.about); if (y) { x.code = y.code; x.n = y.n; } else x.ended = t; }
    for (const y of now) if (!a.alerts.some((x) => x.ended === null && x.kind === y.kind && x.about === y.about)) a.alerts.push({ id: `al${++this.made}`, ...y, at: t, ended: null });
    a.alerts = a.alerts.filter((x) => x.ended === null || x.ended > t - H.keep_days * DEV_DAY); return a.alerts;
  }

  // ---- a business's permission
  gives(business: string, app: string): Set<string> { return this.allowed.get(business)?.get(app) ?? new Set(); }
  allow(business: string, app: string, scope: string, yes: boolean): DevDone {
    const a = this.app(app); if (!a) return devNo("gone"); if (yes && this.gate && !this.gate(business, app, scope)) return devNo("join_first"); if (yes && !a.scopes.includes(scope)) return devNo("scopes");
    const b = this.allowed.get(business) ?? new Map<string, Set<string>>(), s = b.get(app) ?? new Set<string>(); if (yes) s.add(scope); else s.delete(scope);
    b.set(app, s); this.allowed.set(business, b);
    if (!yes) for (const h of a.hooks) for (const x of h.sends) { const e = DEV_EVENTS[x.type]!; if (x.from === business && (x.state === "queued" || x.state === "sent") && `${e.api}:${e.scope}` === scope) { x.state = "failed"; x.said = "no_consent"; x.next = null; } }
    return { ok: true };
  }
  lastLook(business: string, app: string): number | null { return this.log.filter((r) => r.app === app && r.business === business && r.env === "live" && r.status < 400).at(-1)?.at ?? null; }

  // ---- the front door
  /** One request, answered as the cloud answers it: the reason of every refusal comes with it. */
  call(key: string, scope: string, business: string, method = "GET", body: unknown = null, repeat = "", address = "93.184.216.34", path = "", door = ""): DevAnswer {
    const t = this.now(), id = `req_${this.random(9)}`, began = this.watch(); let record: string | null = null; let app: DevApp | undefined, k: DevKey | undefined, copy: { id: string; doc: DevPlace; scopes: Set<string> } | null = null;
    const done = (status: number, out: unknown, code: DevCode | null = null, again = false): DevAnswer => {
      this.log.push({ id, at: t, app: app?.id ?? "", env: copy ? "test" : k?.env ?? null, business: app ? business : "", scope: app ? scope : "", method, status, code, sent: k?.env === "live" && !copy ? (body && typeof body === "object" ? Object.keys(body).sort() : null) : devNoCard(devClean(body)), again, place: copy?.id ?? k?.place ?? null, record, key: app ? k?.id ?? null : null, address, version: app?.version ?? "", got: status >= 400 ? out : k?.env === "live" && !copy ? null : devClean(out), ms: this.took ?? Math.round(this.watch() - began) });      // of a real business only the names of the fields and the reason of a refusal are kept, as in the cloud
      return { status, body: out, again, id };
    };
    const no = (code: DevCode, fields: readonly string[] = []): DevAnswer => done(DEVELOPERS.errors[code], { error: { code, ...(fields.length ? { fields } : {}), request_id: id } }, code);
    if (!key && !door) return no("no_key");
    const given = door ? null : this.watcher.held(key), mark = shaHex(sha256(shaUtf8(key))); app = given ? ((k = given.k), given.a) : this.apps.find((a) => (k = a.keys.find((x) => (door ? x.id === door : x.mark === mark))));
    if (!app || !k) return no("bad_key"); if (!door && app.agents.some((g) => g.id === k!.id)) return no("agent_only");
    if (k.stopped) return no("key_stopped"); if (k.ends <= t || (given && given.pass.ends <= t)) return no("key_ended");
    if (!door && app.blocked.some((n) => devInside(n, address))) return no("address_blocked");
    const nets = this.nets(app, k); if (!door && nets.length && !nets.some((n) => devInside(n, address))) return no("wrong_network");
    if (!app.on) return no("app_stopped");
    const most = DEVELOPERS.rates.per_second[k.env === "test" ? "test" : this.plan], sec = this.second.get(k.id), n = (sec?.at === t ? sec.n : 0) + 1;
    if (n > most) return no("too_fast"); this.second.set(k.id, { at: t, n });
    const s = devScopes([scope]); if (!s.ok) return no(s.code); if (!k.scopes.includes(scope) || (given && !given.pass.scopes.includes(scope))) return no("scope_missing");
    if (k.env === "live" && business.startsWith("bt_")) { copy = this.copyOf?.(business, app.id) ?? null; if (!copy?.scopes.has(scope)) { copy = null; return no("no_consent"); } }
    if (k.env === "live" && !copy && !this.gives(business, app.id).has(scope)) return no("no_consent");
    if (method === "POST" && !repeat) return no("repeat_key_needed");
    const rk = `${app.id}|${copy ? "test" : k.env}|${copy?.id ?? k.place ?? ""}|${repeat}`, rm = JSON.stringify([method, business, scope, path, body]), old = repeat ? this.repeats.get(rk) : undefined;
    if (old && t - old.at <= DEVELOPERS.idempotency.keep_days * DEV_DAY) return old.mark !== rm ? no("repeat_key_changed") : done(old.answer.status, old.answer.body, null, true);
    if (k.env === "live" && !copy) {
      const day = devDay(t), used = this.days.get(day) ?? 0, limit = DEVELOPERS.plans[this.plan];
      if (limit !== null && used >= limit) { if (!this.cap) return no("day_used_up"); if (this.extra(day.slice(0, 7), 1) > this.cap) return no("cap_reached"); }
      this.days.set(day, used + 1);
    }
    if (k.place || copy) {
      const spot: DevSpot | undefined = copy ?? app.places.find((x) => x.id === k!.place), kind = devKind(scope); if (!spot) return no("place_gone");
      if (kind) {
        k.used = t; let shown: unknown; const doc = spot.doc, now = t + doc.ahead, look = (r: DevRecord): DevFields => devLike(doc, r, now) ?? devShown(r); // as a real business answers, or as it was kept when no list of fields is published yet
        const q = devAsked(scope, method, path); if (!q.want) return no("wrong_method"); record = q.id;
        if (!devWrites(scope)) {
          if (record) { const r = devFind(spot.doc, record); if (r?.kind !== kind) return no("not_found"); shown = look(r); }
          else { const w = new URLSearchParams(path.split("?")[1] ?? ""), day = (r: DevRecord): string => devDay(r.at), pg = devPage(spot.doc, kind, w.get("after"), look, (r) => ["state", "project", "app", "table", "step"].every((f) => !w.has(f) || !(f in look(r)) || look(r)[f] === w.get(f)) && (kind !== "pos.sales" || (day(r) >= (w.get("from") ?? "") && day(r) <= (w.get("to") ?? "9")))); if (!pg) return no("not_found"); shown = pg; }
        } else {
          const bad = devWrong(scope, body, !!record); if (record && bad === null && devTakes(scope)) return no(devKindRule(kind).fixed ? "never_changes" : "wrong_method");
          let f = (body ?? {}) as DevFields; if (devFieldsProblem(scope === "documents:files.write" ? { ...f, data: "" } : f) === "practice_only") return no("practice_only"); if (bad?.length) return no("wrong_fields", bad);
          if (bad) { if (record && devFind(doc, record)?.kind !== kind) return no("not_found"); const r = devRefuses(doc, scope, f, record); if (r) { const a = done(r.status, { error: { code: "refused", message: r.why, request_id: id } }, "refused"); if (repeat) this.repeats.set(rk, { mark: rm, answer: a, at: t }); return a; } f = devKept(scope, f, record ? devFind(doc, record) : undefined); }
          const w = record ? devChange(spot.doc, record, kind, f, k.id, t) : devMake(spot.doc, kind, f, k.id, t); if (!w.ok) return no(w.why);
          const did = record ? "changed" : "made"; record = w.record.id; shown = devReply(doc, scope, w.record, now) ?? devShown(w.record); if (w.names.length) this.told(app, spot, kind, w.record, did);
        }
        const a = done(200, shown); if (repeat) this.repeats.set(rk, { mark: rm, answer: a, at: t }); return a;
      }
    }
    if (devWrites(scope)) { const bad = devWrong(scope, body, method === "PATCH"); if (bad?.length) return no("wrong_fields", bad); }
    k.used = t; const out = { practice: true, api: scope.split(":")[0], ...(devWrites(scope) ? { made: `sample-${++this.made}` } : { records: [{ id: "sample-1" }, { id: "sample-2" }] }) };
    const a = done(200, out); if (repeat) this.repeats.set(rk, { mark: rm, answer: a, at: t }); return a;
  }
  // ---- practice places
  spot(app: DevApp, id: string): DevSpot | undefined { return app.places.find((x) => x.id === id); }
  newPlace(id: string, who: string, name: string, sample = "shop", copy: string | null = null): DevDone<{ place: DevSpot }> {
    const a = this.app(id), n = name.trim(); if (!this.may(a, who, "build")) return devNo("rights");
    if (!n || [...n].length > 50 || a.places.some((x) => x.doc.name.toLowerCase() === n.toLowerCase())) return devNo("place_name"); if (a.places.length >= DEVELOPERS.practice.per_app) return devNo("place_many");
    let doc = devPlaceNew(n); if (copy) { const o = this.spot(a, copy); if (!o) return devNo("place_gone"); doc = { ...(JSON.parse(JSON.stringify(o.doc)) as DevPlace), name: n }; } else devReset(doc, sample, "sample", this.now(), this.currency);
    const place = { id: `pp${++this.made}`, doc }; a.places.push(place); return { ok: true, place };
  }
  private build(id: string, who: string, pid: string): { a: DevApp; p: DevSpot } | DevWhy { const a = this.app(id); if (!this.may(a, who, "build")) return "rights"; const p = this.spot(a, pid); return p ? { a, p } : "place_gone"; }
  private forget(a: DevApp, pid: string): void { for (const k of [...this.repeats.keys()]) if (k.startsWith(`${a.id}|test|${pid}|`)) this.repeats.delete(k); for (const h of a.hooks) h.sends = h.sends.filter((s) => s.from !== pid); }
  resetPlace(id: string, who: string, pid: string, sample: string): DevDone { const x = this.build(id, who, pid); if (typeof x === "string") return devNo(x); devReset(x.p.doc, sample, "sample", this.now(), this.currency); this.forget(x.a, pid); return { ok: true }; }
  deletePlace(id: string, who: string, pid: string): DevDone { const x = this.build(id, who, pid); if (typeof x === "string") return devNo(x); this.forget(x.a, pid); x.a.places = x.a.places.filter((p) => p.id !== pid); for (const k of x.a.keys) if (k.place === pid) k.stopped = true; return { ok: true }; }
  /** Many records at once, all of them or none; where the place starts from, so nobody is told. */
  fillPlace(id: string, who: string, pid: string, rows: readonly unknown[]): DevDone<ReturnType<typeof devFill>> { const x = this.build(id, who, pid); if (typeof x === "string") return devNo(x); return { ok: true, ...devFill(x.p.doc, rows, "person", this.now()) }; }
  /** The place's clock and the next turn of its waiting notices go forward together. */
  forwardPlace(id: string, who: string, pid: string, seconds: number): DevDone { const x = this.build(id, who, pid); if (typeof x === "string") return devNo(x); if (!devForward(x.p.doc, seconds)) return devNo("time"); for (const h of x.a.hooks) for (const s of h.sends) if (s.from === pid && s.next !== null) { s.next -= seconds; s.first -= seconds; } return { ok: true }; }
  /** Something happens in the practice business itself, as if at its till. */
  happenIn(id: string, who: string, pid: string, kind: string, fields: DevFields): DevDone<{ record: DevRecord }> { const x = this.build(id, who, pid); if (typeof x === "string") return devNo(x); const w = devMake(x.p.doc, kind, fields, "person", this.now()); if (!w.ok) return devNo(w.why as DevWhy); this.told(x.a, x.p, kind, w.record, "made"); return { ok: true, record: w.record }; }
  private told(a: DevApp, p: DevSpot, kind: string, r: DevRecord, did: "made" | "changed"): void {
    const type = devKindRule(kind)[did === "made" ? "new" : "change"], e = type ? DEV_EVENTS[type] : undefined; if (!type || !e || !a.on || !a.scopes.includes(`${e.api}:${e.scope}`)) return;
    const t = this.now(), event = `ev${++this.made}`; for (const h of a.hooks) if (h.env === (p.id.startsWith("bt_") ? "live" : "test") && h.on !== "off" && h.events.includes(type)) this.line(h, type, r.id, event, p.id, t + p.doc.ahead, false);
    this.heard?.(a, p.id, type, r.id, event, false);
  }
  /** All about one practice record: its fields, who changed what, what it belongs with, the requests and the notices about it. */
  about(a: DevApp, pid: string, id: string): { record: DevRecord; related: ReturnType<typeof devRelated>; requests: DevReq[]; notices: DevSend[] } | null {
    const p = this.spot(a, pid), record = p && devFind(p.doc, id); if (!p || !record) return null;
    return { record, related: devRelated(p.doc, id), requests: this.log.filter((r) => r.app === a.id && r.place === pid && r.record === id), notices: a.hooks.flatMap((h) => h.sends.filter((s) => s.from === pid && s.about === id)) };
  }
  /** This month's price of the calls above each day's part of the plan. */
  extra(month: string, more = 0): number {
    const limit = DEVELOPERS.plans[this.plan]; if (limit === null) return 0; let over = 0; const today = devDay(this.now()), d = new Map(this.days); if (more) d.set(today, (d.get(today) ?? 0) + more);
    for (const [day, n] of d) if (day.startsWith(month)) over += Math.max(0, n - limit); return devCost(over, 0, DEVELOPERS.extra_cents_per_1000);
  }
  setCap(cents: number | null): DevDone { if (cents !== null && (!Number.isSafeInteger(cents) || cents < 0)) return devNo("cents"); this.cap = cents; return { ok: true }; }
  requests(app: string, bad = false): DevReq[] { const from = this.now() - DEVELOPERS.logs.keep_days * DEV_DAY; return this.log.filter((r) => r.app === app && r.at > from && (!bad || r.status >= 400)).reverse(); }
  /** The requests that fit every part chosen, the newest first. `about` is the number of a request or of a record. */
  seek(app: string, q: DevSeek): DevReq[] {
    const from = q.from ?? (q.hours ? this.now() - q.hours * 3600 : 0), to = q.to ?? Infinity, about = q.about?.trim() ?? "";
    return this.requests(app, q.bad ?? false).filter((r) => r.at > from && r.at <= to && (!q.method || r.method === q.method) && (!q.scope || r.scope === q.scope) && (!q.code || r.code === q.code) && (!q.key || r.key === q.key) && (!q.business || (r.place ?? r.business) === q.business) && (!about || r.id === about || r.record === about));
  }
  /** Failed requests of one kind together: the same reason, method and permission; the most common first. */
  groups(app: string, hours: number, own: { from?: number; to?: number } = {}): DevGroup[] {
    const by = new Map<string, DevGroup>();
    for (const r of this.seek(app, { hours, bad: true, ...own })) if (r.code) { const i = `${r.code}|${r.method}|${r.scope}`, g = by.get(i) ?? { code: r.code, method: r.method, scope: r.scope, times: 0, last: r.at, keys: [] }; g.times++; g.last = Math.max(g.last, r.at); if (r.key && !g.keys.includes(r.key)) g.keys.push(r.key); by.set(i, g); }
    return [...by].sort((a, b) => b[1].times - a[1].times || (a[0] < b[0] ? -1 : 1)).map(([, g]) => g);
  }
  /** Requests and notices in equal parts of the time, the oldest first: what worked and what failed in each. */
  graph(app: string, hours: number, parts: number, end = this.now()): { from: number; good: number; bad: number; told: number; lost: number }[] {
    const t = end, size = (hours * 3600) / parts, out = Array.from({ length: parts }, (_, i) => ({ from: Math.round(t - (parts - i) * size), good: 0, bad: 0, told: 0, lost: 0 })), at = (x: number): (typeof out)[number] | undefined => (x > t - hours * 3600 && x <= t ? out[Math.min(parts - 1, Math.max(0, Math.ceil((x - (t - hours * 3600)) / size) - 1))] : undefined);
    for (const r of this.log) if (r.app === app) { const b = at(r.at); if (b) { if (r.status < 400) b.good++; else b.bad++; } }
    for (const h of this.app(app)?.hooks ?? []) for (const s of h.sends) for (const x of s.log) { const b = at(x.at); if (b) { if (/^2\d\d$/.test(x.said)) b.told++; else b.lost++; } }
    return out;
  }
  /** The last day: how many, how many failed, and the reasons, the most common first. */
  health(app: string): { calls: number; bad: number; why: { code: DevCode; times: number }[] } {
    const l = this.log.filter((r) => r.app === app && r.at > this.now() - DEV_DAY), by = new Map<DevCode, number>(); for (const r of l) if (r.code) by.set(r.code, (by.get(r.code) ?? 0) + 1);
    return { calls: l.length, bad: l.filter((r) => r.status >= 400).length, why: [...by].map(([code, times]) => ({ code, times })).sort((a, b) => b.times - a.times || (a.code < b.code ? -1 : 1)) };
  }

  // ---- notices
  /** The events an app may be told about: those its permissions already let it read. */
  eventsFor(a: DevApp): string[] { return Object.values(DEV_EVENTS).filter((e) => a.scopes.includes(`${e.api}:${e.scope}`)).map((e) => e.type).sort(); }
  addHook(id: string, who: string, env: DevEnv, url: string, events: readonly string[], onThisComputer = false, note = ""): DevDone<{ secret: string; hook: DevHook }> {
    const a = this.app(id); if (!this.may(a, who, "build")) return devNo("rights");
    if (devDestination(url.trim()) && env === "live") return devNo("cloud_soon");
    const bad = devDestination(url.trim()) || onThisComputer && env === "test" && devOwnComputer(url.trim()) ? null : devEndpointProblem(url.trim()); if (bad) return devNo(bad === "needs_https" ? "url_https" : bad === "private_place" ? "url_private" : "url_bad");
    const can = this.eventsFor(a); if (!events.length || events.some((e) => !can.includes(e))) return devNo("events");
    if (a.hooks.length >= DEVELOPERS.webhooks.per_app) return devNo("many");
    const secret = `lkwh_${this.random(32)}`, hook: DevHook = { id: `we${++this.made}`, env, url: url.trim(), events: [...new Set(events)].sort(), secret, old: null, on: "on", n: 0, failing: null, sends: [], note: devShort(note, 100) };
    a.hooks.push(hook); this.watcher.did(a, who, "hooks", "made", hook.url); return { ok: true, secret, hook };
  }
  private hook(id: string, who: string, hid: string, what: string): DevHook | DevWhy { const a = this.app(id), h = a?.hooks.find((x) => x.id === hid); return !this.may(a, who, what) ? "rights" : h ?? "gone"; }
  rollSecret(id: string, who: string, hid: string, hours = 24): DevDone<{ secret: string }> { const h = this.hook(id, who, hid, "keys"); if (typeof h === "string") return devNo(h); if (!(DEVELOPERS.webhooks.roll_overlap_hours as readonly number[]).includes(hours)) return devNo("time"); h.old = { secret: h.secret, ends: this.now() + hours * 3600 }; h.secret = `lkwh_${this.random(32)}`; this.watcher.did(this.app(id)!, who, "hooks", "replaced", h.url); return { ok: true, secret: h.secret }; }
  removeHook(id: string, who: string, hid: string): DevDone { const h = this.hook(id, who, hid, "build"); if (typeof h === "string") return devNo(h); const a = this.app(id)!; a.hooks = a.hooks.filter((x) => x !== h); this.watcher.did(a, who, "hooks", "deleted", h.url); return { ok: true }; }
  setEvents(id: string, who: string, hid: string, events: readonly string[]): DevDone { const h = this.hook(id, who, hid, "build"), can = this.eventsFor(this.app(id)!); if (typeof h === "string") return devNo(h); if (!events.length || events.some((e) => !can.includes(e))) return devNo("events"); const l = [...new Set(events)].sort(); if (l.join() !== h.events.join()) this.watcher.did(this.app(id)!, who, "hooks", "changed", h.url); h.events = l; return { ok: true }; }
  noteHook(id: string, who: string, hid: string, note: string): DevDone { const h = this.hook(id, who, hid, "build"); if (typeof h === "string") return devNo(h); h.note = devShort(note, 100); return { ok: true }; }
  switchHook(id: string, who: string, hid: string, on: boolean): DevDone { const h = this.hook(id, who, hid, "build"); if (typeof h === "string") return devNo(h); h.on = on ? "on" : "off"; h.failing = null; this.watcher.did(this.app(id)!, who, "hooks", on ? "on" : "off", h.url); return { ok: true }; }
  /** Something happened in a business: every endpoint that may hear of it gets a thin notice in line. */
  happened(business: string, type: string, record: string, event: string): number {
    const e = DEV_EVENTS[type]; if (!e) return 0; let n = 0; const t = this.now();
    for (const a of this.apps) for (const h of a.hooks) {
      if (!a.on || h.on === "off" || h.env !== "live" || !h.events.includes(type) || !this.gives(business, a.id).has(`${e.api}:${e.scope}`) || h.sends.some((s) => s.event === event)) continue;
      n++; this.line(h, type, record, event, business, t, true);
    }
    for (const a of this.apps) if (a.on && this.gives(business, a.id).has(`${e.api}:${e.scope}`)) this.heard?.(a, business, type, record, event, true);
    return n;
  }
  private line(h: DevHook, type: string, record: string, event: string, from: string, at: number, live: boolean): void {
    const e = DEV_EVENTS[type]!, up = h.on === "on", t = this.now(); h.n++;
    h.sends.push({ id: `wh${++this.made}`, about: record, from, event, type, n: h.n, body: JSON.stringify({ id: event, type, created: new Date(at * 1000).toISOString().replace(".000", ""), business: from, live, sequence: h.n, api: e.api, record: { field: e.record, id: record } }), signed: "", state: up ? "queued" : "failed", tries: 0, first: t, next: up ? t : null, said: up ? "" : "endpoint_stopped", log: [] });
  }
  private marks(h: DevHook, t: number): string[] { return [h.secret, ...(h.old && h.old.ends > t ? [h.old.secret] : [])]; }
  /** Sends what is due. A failed notice waits for its own next turn; the later ones go on, and the number tells the app the order. */
  deliver(): { confirmed: number; failed: number } {
    const t = this.now(); let confirmed = 0, failed = 0;
    for (const a of this.apps) for (const h of a.hooks) {
      if (!a.on || h.on !== "on") continue;
      for (const s of h.sends.filter((x) => (x.state === "queued" || x.state === "sent") && x.next !== null && x.next <= t)) {
        this.sign(h, s); if (this.settle(h, s, this.server, this.took ?? undefined)) { confirmed++; continue; } failed++;
        break;
      }
    }
    this.watcher.send(this.server); return { confirmed, failed };
  }
  /** The mark a notice carries at this moment, with every secret in use. */
  sign(h: DevHook, s: DevSend): void { s.signed = devSign(this.marks(h, this.now()), this.now(), s.body); }
  /** What the developer's server answered (a status, or why there was none): confirmed, or when it is tried again. */
  settle(h: DevHook, s: DevSend, said: number | string, ms?: number): boolean {
    const t = this.now(); s.tries++; s.said = String(said); s.log.push({ at: t, said: s.said, ...(ms === undefined ? {} : { ms }) });
    if (typeof said === "number" && said >= 200 && said < 300) { s.state = "confirmed"; s.next = null; h.failing = null; return true; }
    const nx = devNextTry(s.first, s.tries); s.state = nx === null ? "failed" : "sent"; s.next = nx === null ? null : Math.max(nx, t + 1); h.failing ??= t;
    if (t - h.failing >= DEVELOPERS.webhooks.give_up_hours * 3600) { h.on = "stopped"; for (const x of h.sends) if (x.state === "queued" || x.state === "sent") { x.state = "failed"; x.next = null; x.said ||= "endpoint_stopped"; } }
    return false;
  }
  /** Everything of this practice engine as text, and back: the command line tool keeps it in the developer's own file. */
  keep(): string { return JSON.stringify({ v: 1, apps: this.apps, log: this.log, days: [...this.days], cap: this.cap, plan: this.plan, currency: this.currency, server: this.server, made: this.made, repeats: [...this.repeats], allowed: [...this.allowed].map(([b, m]) => [b, [...m].map(([a, s]) => [a, [...s]])]) }); }
  static from(text: string, now: () => number, random?: (n: number) => string): LiveDev {
    const d = JSON.parse(text) as { v: number; apps: DevApp[]; log: DevReq[]; days: [string, number][]; cap: number | null; plan: LiveDev["plan"]; currency: string | null; server: number; made: number; repeats: [string, { mark: string; answer: DevAnswer; at: number }][]; allowed: [string, [string, string[]][]][] };
    if (d.v !== 1 || !Array.isArray(d.apps)) throw new Error("not a practice file"); const X = random ? new LiveDev(now, random) : new LiveDev(now);
    const was = (r: DevReq): DevReq => ({ ...r, key: r.key ?? null, address: r.address ?? "", version: r.version ?? "", got: r.got ?? null, ms: r.ms ?? null }); d.log = d.log.map(was);
    for (const a of d.apps) { for (const k of a.keys) { k.name ??= ""; k.note ??= ""; k.net ??= null; } for (const h of a.hooks) { h.note ??= ""; for (const s of h.sends) s.log ??= []; } }                    // kept by an earlier version
    X.apps = d.apps.map((a) => ({ ...a, agents: a.agents ?? [], jobs: a.jobs ?? [], rules: a.rules ?? [], nets: a.nets ?? [], first: a.first ?? null, alerts: a.alerts ?? [], alarms: a.alarms ?? [], wrote: a.wrote ?? [], past: a.past ?? [], passing: a.passing ?? null, blocked: a.blocked ?? [], passes: a.passes ?? [], did: a.did ?? [], out: a.out ?? null })); X.log = d.log; X.days = new Map(d.days); X.cap = d.cap; X.plan = d.plan; X.currency = d.currency; X.server = d.server; X.made = d.made; X.repeats = new Map(d.repeats); X.allowed = new Map(d.allowed.map(([b, m]) => [b, new Map(m.map(([a, s]) => [a, new Set(s)]))])); return X;
  }
  /** One notice again, also one that arrived: the same number, so the app knows it has seen it. */
  resendOne(id: string, who: string, hid: string, sid: string): DevDone {
    const h = this.hook(id, who, hid, "build"), t = this.now(); if (typeof h === "string") return devNo(h); if (h.on !== "on") return devNo("off"); const s = h.sends.find((x) => x.id === sid), e = s && DEV_EVENTS[s.type]; if (!s || !e || t - s.first > DEVELOPERS.webhooks.resend_days * DEV_DAY) return devNo("gone");
    if (h.env === "live" && !this.gives(s.from, id).has(`${e.api}:${e.scope}`)) return devNo("rights"); s.state = "queued"; s.tries = 0; s.first = t; s.next = t; return { ok: true };
  }
  resend(id: string, who: string, hid: string): DevDone<{ n: number }> {
    const h = this.hook(id, who, hid, "build"); if (typeof h === "string") return devNo(h); if (h.on !== "on") return devNo("off"); const t = this.now(); let n = 0;
    for (const s of h.sends) { const e = DEV_EVENTS[s.type]!; const b = (JSON.parse(s.body) as { business: string }).business; if (s.state !== "failed" || t - s.first > DEVELOPERS.webhooks.resend_days * DEV_DAY || (h.env === "live" && !this.gives(b, id).has(`${e.api}:${e.scope}`))) continue; s.state = "queued"; s.tries = 0; s.first = t; s.next = t; n++; }
    return { ok: true, n };
  }
}
/** Text that looks like a card number is never kept, whatever field it was typed in. */
const devNoCard = (v: unknown): unknown => (Array.isArray(v) ? v.map(devNoCard) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, devNoCard(x)])) : typeof v === "string" && devLooksLikeCard(v) ? "hidden" : v);
const devShort = (x: string | undefined, most: number): string => [...(x ?? "").trim()].slice(0, most).join("");
/** An address on the developer's own computer: only the command line tool sends there, and only practice notices. */
export function devOwnComputer(url: string): boolean { let u: URL; try { u = new URL(url); } catch { return false; } return (u.protocol === "http:" || u.protocol === "https:") && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) && !u.username && !u.password && !u.hash; }
/** Random characters for a key, from the device's own secure source. */
export function devRandom(n: number): string { const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", b = new Uint8Array(n); crypto.getRandomValues(b); return Array.from(b, (x) => A[x & 63]).join(""); }
function devNumber(ip: string): number | null { const p = ip.split("."); if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return null; return p.reduce((a, x) => a * 256 + Number(x), 0); }
/** A network such as 203.0.113.0/24, or null when it is not one. */
export function devNetwork(n: string): { from: number; size: number } | null { const m = /^([\d.]+)(?:\/(\d{1,2}))?$/.exec(n.trim()), a = m ? devNumber(m[1]!) : null, b = Number(m?.[2] ?? 32); if (a === null || b > 32) return null; const size = 2 ** (32 - b); return { from: Math.floor(a / size) * size, size }; }
export function devInside(n: string, ip: string): boolean { const w = devNetwork(n), a = devNumber(ip); return !!w && a !== null && a >= w.from && a < w.from + w.size; }
