/** LynkAPI for a developer's own server (build section 11; services/dev_watch.py is the cloud's twin): a pass made from a key, which may do less
 *  and ends by itself; the request log sent to the developer's own server or cloud; and who changed what in an app. */
import { DEVELOPERS } from "./developers.generated.js";
import { devDestination, devEndpointProblem, devMay, devNextTry, devSign } from "./devrules.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { DevApp, DevDone, DevEnv, DevKey, LiveDev } from "./devlive.js";

const DW = DEVELOPERS.watch;
export type DwWhat = "app" | "blocked" | "hooks" | "keys" | "log" | "nets" | "scopes" | "team";
export type DwHow = "made" | "changed" | "replaced" | "stopped" | "deleted" | "on" | "off";
export interface DevDid { at: number; by: string; what: DwWhat; how: DwHow; about: string }
/** A pass: only its mark is kept. It does what its key does, with fewer permissions, until its end. */
export interface DevPass { mark: string; key: string; scopes: string[]; ends: number }
/** Where the request log goes: `upto` is the last request that was taken, `now` the batch that is on its way. */
export interface DevOut { env: DevEnv; url: string; secret: string; on: "on" | "stopped"; seq: number; upto: string | null; since: number; now: { id: string; body: string; last: string; n: number; signed: string } | null; tries: number; first: number | null; next: number; failing: number | null; said: string; sent: number }

const dwNo = <W extends "rights" | "gone" | "scopes" | "many" | "prove" | "time" | "cloud_soon" | "url_https" | "url_private" | "url_bad">(why: W): { ok: false; why: W } => ({ ok: false, why });
export class DevWatch {
  constructor(private readonly X: LiveDev) {}

  // ---- who changed what
  did(a: DevApp, by: string, what: DwWhat, how: DwHow, about = ""): void { const t = this.X.now(); a.did.push({ at: t, by, what, how, about: about.slice(0, 200) }); if (a.did[0]!.at <= t - DW.changes.keep_days * 86400) a.did = a.did.filter((x) => x.at > t - DW.changes.keep_days * 86400); }
  /** The newest first; only one kind, or only one person's, when it is asked for. */
  changes(a: DevApp, what = "", who = ""): DevDid[] { return a.did.filter((x) => x.at > this.X.now() - DW.changes.keep_days * 86400 && (!what || x.what === what) && (!who || x.by === who)).reverse(); }

  // ---- a pass
  /** The key a pass was made from. */
  held(given: string): { a: DevApp; k: DevKey; pass: DevPass } | null {
    if (!given.startsWith(DW.pass.prefix)) return null; const mark = shaHex(sha256(shaUtf8(given)));
    for (const a of this.X.apps) { const pass = a.passes.find((x) => x.mark === mark), k = pass && a.keys.find((x) => x.id === pass.key); if (pass && k) return { a, k, pass }; } return null;
  }
  /** Made on the page by who may make such a key; for a live key the person proves it is them. */
  give(id: string, who: string, kid: string, scopes: readonly string[], minutes: number, proved: boolean): DevDone<{ pass: string; ends: number }> {
    const a = this.X.app(id), k = a?.keys.find((x) => x.id === kid), t = this.X.now(); if (!a || !k || !this.X.works(k) || a.agents.some((g) => g.id === kid)) return dwNo("gone"); if (!devMay(this.X.role(a, who) ?? "", k.env === "live" ? "live" : "keys")) return dwNo("rights");
    if (!(DW.pass.minutes as readonly number[]).includes(minutes)) return dwNo("time"); if (!scopes.length || scopes.some((s) => !k.scopes.includes(s))) return dwNo("scopes"); if (k.env === "live" && !proved) return dwNo("prove");
    a.passes = a.passes.filter((x) => x.ends > t - 86400); if (a.passes.filter((x) => x.key === kid && x.ends > t).length >= DW.pass.per_key) return dwNo("many");
    const pass = DW.pass.prefix + this.X.random(32), ends = Math.min(k.ends, t + minutes * 60); a.passes.push({ mark: shaHex(sha256(shaUtf8(pass))), key: kid, scopes: [...new Set(scopes)].sort(), ends }); return { ok: true, pass, ends };
  }

  // ---- the request log at the developer's own place
  /** One address for each app. It starts with the next request, never with older ones. */
  setOut(id: string, who: string, env: DevEnv, to: string): DevDone<{ secret: string }> {
    const a = this.X.app(id), url = to.trim(); if (!a || !devMay(this.X.role(a, who) ?? "", "keys")) return dwNo("rights"); const cloud = devDestination(url); if (cloud && env === "live") return dwNo("cloud_soon");
    const bad = cloud ? null : devEndpointProblem(url); if (bad) return dwNo(bad === "needs_https" ? "url_https" : bad === "private_place" ? "url_private" : "url_bad");
    const had = !!a.out, secret = `lkwh_${this.X.random(32)}`, t = this.X.now(); a.out = { env, url, secret, on: "on", seq: 0, upto: this.X.log.at(-1)?.id ?? null, since: t, now: null, tries: 0, first: null, next: t, failing: null, said: "", sent: 0 };
    this.did(a, who, "log", had ? "changed" : "made", url); return { ok: true, secret };
  }
  stopOut(id: string, who: string): DevDone { const a = this.X.app(id); if (!a || !devMay(this.X.role(a, who) ?? "", "keys")) return dwNo("rights"); if (!a.out) return dwNo("gone"); const url = a.out.url; a.out = null; this.did(a, who, "log", "deleted", url); return { ok: true }; }
  /** Switched on again after it stopped: what waited goes on from where it was. */
  again(id: string, who: string): DevDone { const a = this.X.app(id); if (!a || !devMay(this.X.role(a, who) ?? "", "keys")) return dwNo("rights"); if (!a.out) return dwNo("gone"); Object.assign(a.out, { on: "on", tries: 0, failing: null, first: null, next: this.X.now() }); this.did(a, who, "log", "on", a.out.url); return { ok: true }; }
  /** What is sent next. The same batch, with the same number, goes again until it is taken: nothing is lost and a double is known. */
  private batch(a: DevApp, o: DevOut): NonNullable<DevOut["now"]> | null {
    if (o.now) return o.now; const at = o.upto === null ? -1 : this.X.log.findIndex((r) => r.id === o.upto), l = this.X.log.slice(at + 1).filter((r) => r.app === a.id && r.env === o.env && r.at >= o.since).slice(0, DW.log.most); if (!l.length) return null;
    const iso = (t: number): string => new Date(t * 1000).toISOString().replace(".000", "");
    return (o.now = { id: `lb${this.X.next()}`, last: l.at(-1)!.id, n: l.length, signed: "", body: JSON.stringify({ type: "requests", app: a.id, live: o.env === "live", sequence: o.seq + 1, requests: l.map((r) => ({ request_id: r.id, at: iso(r.at), method: r.method, permission: r.scope, status: r.status, reason: r.code, ms: r.ms, key_id: r.key, business: r.business || null, place: r.place, address: r.address })) }) });
  }
  /** Sends what is due, in order. A place that does not answer is tried again like a notice and stopped after the same days. */
  send(said: number | string): number {
    const t = this.X.now(), H = DEVELOPERS.webhooks; let sent = 0;
    for (const a of this.X.apps) for (let i = 0; i < DW.log.batches; i++) {
      const o = a.out; if (!o || o.on !== "on" || o.next > t) break; const b = this.batch(a, o); if (!b) break; b.signed = devSign([o.secret], t, b.body); o.said = String(said);
      if (typeof said === "number" && said >= 200 && said < 300) { sent += b.n; o.sent += b.n; o.seq++; o.upto = b.last; o.now = null; o.tries = 0; o.first = o.failing = null; continue; }
      o.tries++; o.first ??= t; o.failing ??= t; const nx = devNextTry(o.first, o.tries); o.next = Math.max(nx ?? t, t + 1); if (nx === null || t - o.failing >= H.give_up_hours * 3600) o.on = "stopped"; break;
    }
    return sent;
  }
}
