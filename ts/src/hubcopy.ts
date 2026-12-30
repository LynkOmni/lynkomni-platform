/** An app tried on a practice copy of the business (LynkHub, build section 11): the same rules as services/hub_copy.py. The app gets what the owner
 *  or a manager ticked, also where it changes things, but every request is answered from made-up records; nothing of the real business is in it. */
import { DEVELOPERS } from "./developers.generated.js";
import { devSample } from "./devfields.js";
import { devWrites } from "./devrules.js";
import type { LiveDev } from "./devlive.js";
import { devPlaceNew, devReset, type DevPlace } from "./devplaces.js";
import type { HbDone, LiveHub } from "./hublive.js";

const HY = DEVELOPERS.hub.copy;
export interface HyCopy { id: string; app: string; business: string; at: number; ends: number; scopes: Set<string>; doc: DevPlace }
export interface HyDid { id: string; kind: string; did: "made" | "changed"; at: number; fields: string[] }
export class HubCopy {
  list: HyCopy[] = [];
  constructor(private X: LiveDev, private H: LiveHub) { X.copyOf = (place, app) => this.list.find((c) => c.id === place && c.app === app && c.ends > X.now()) ?? null; }
  of(business: string): HyCopy[] { return this.list.filter((c) => c.business === business && c.ends > this.X.now()); }
  on(business: string, app: string): HyCopy | undefined { return this.of(business).find((c) => c.app === app); }
  start(business: string, app: string, scopes: readonly string[]): HbDone<{ copy: HyCopy }> {
    const why = this.H.mayJoin(business, app), p = this.H.row(app)?.live; if (why || !p) return { ok: false, why: why ?? "closed" };
    if (!scopes.length || scopes.some((s) => !(s in p.permissions)) || Object.entries(p.permissions).some(([s, v]) => v.needed && !scopes.includes(s))) return { ok: false, why: "needed" };
    if (this.on(business, app)) return { ok: false, why: "copy_on" }; if (this.of(business).length >= HY.at_once) return { ok: false, why: "copy_many" };
    const t = this.X.now(), doc = devPlaceNew(p.name); devReset(doc, "shop", "sample", t, this.X.currency); const copy: HyCopy = { id: `bt_${this.X.next()}`, app, business, at: t, ends: t + HY.days * 86400, scopes: new Set(scopes), doc }; this.list.push(copy); return { ok: true, copy };
  }
  end(business: string, app: string): void { this.list = this.list.filter((c) => c.business !== business || c.app !== app); }
  /** What the app asked for and how often. */
  asked(c: HyCopy): { scope: string; times: number }[] { const l = this.X.log.filter((q) => q.app === c.app && q.place === c.id && q.scope); return [...new Set(l.map((q) => q.scope))].sort().map((scope) => ({ scope, times: l.filter((q) => q.scope === scope).length })); }
  /** Every record it made or changed, oldest first. */
  did(c: HyCopy): HyDid[] { return c.doc.records.flatMap((r) => r.history.filter((x) => x.by !== "sample").map((x) => ({ id: r.id, kind: r.kind, did: x.did, at: x.at, fields: x.fields.map((f) => `${f}: ${typeof r.fields[f] === "object" ? JSON.stringify(r.fields[f]) : String(r.fields[f] ?? "")}`) }))).sort((a, b) => a.at - b.at); }
  /** Practice only: the sample app of this page goes to work, one request for each permission it was given. */
  work(c: HyCopy): void {
    const a = this.X.app(c.app), who = a?.team.find((m) => m.role === "owner")?.person ?? ""; if (!a) return; let key = a.keys.find((k) => k.env === "live" && this.X.works(k) && !k.networks.length && !k.net)?.id;
    if (!key) { const r = this.X.newKey(a.id, who, "live", true, { net: null }); if (!r.ok) return; key = r.id; }
    for (const s of [...c.scopes].sort()) { const [api = "", n = ""] = s.split(":"), w = devWrites(s); this.X.call("", s, c.id, w ? "POST" : "GET", w ? devSample(s) : null, w ? `${c.id}-${s}-${this.X.next()}` : "", undefined, `/v1/${api}/${n.slice(0, n.lastIndexOf("."))}`, key); }
  }
}
