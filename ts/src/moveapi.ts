/** The APIs of LynkMotion, LynkTrace, LynkGuard and LynkSentry (section 7B; endpoints, notices and rules in catalog/apis.v1.json): one
 *  gate for all six, and a door for each service. The gate checks the key, the path, the app's scope and the business's yes, the plan
 *  and the day's limit, writes every call down, and lets out only the fields the register lists. A door only reads its own service's
 *  engine. No door gives a person, a person's place, a safe stop, a recovery link or a quiet call for help. */
import { MOVE_API } from "./moveapi.generated.js";
import type { LiveAir } from "./airlive.js";
import type { LiveGuard } from "./guardlive.js";
import type { LocKept } from "./location.js";
import type { LiveMotion } from "./motionlive.js";
import type { LiveSea } from "./sealive.js";
import type { LiveSentry } from "./sentrylive.js";
import type { LiveTrace, TrLeg } from "./tracelive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const RQ = MOVE_API.request;
export type MvApiId = keyof typeof MOVE_API.apis;
export type MvTier = "free" | "plus" | "pro" | "max";
type MvRow = Record<string, unknown>;
interface MvEndpoint { method: "GET" | "POST"; path: string; scope: string; gives: readonly string[]; own_only?: boolean; takes?: readonly string[] }
interface MvReg { family: string; scopes: readonly string[]; endpoints: readonly MvEndpoint[]; events: Readonly<Record<string, string>>; waits: Readonly<Record<string, string>> }
const REG = MOVE_API.apis as unknown as Record<MvApiId, MvReg>;
/** An app kept by its key's digest, never the key. An own app belongs to the business; any other needs the business's yes for each scope. */
export interface MvApp { id: string; digest: string; own: boolean; scopes: readonly string[]; per_day: number | null }
export interface MvAsk { key: string; business: string; method: string; path: string; body?: MvRow; /** Sent with a write, so the same write twice makes one record. */ once?: string; after?: string; limit?: number }
export interface MvAnswer { status: 200 | 201 | 400 | 401 | 403 | 404 | 409 | 429; why?: string; data?: MvRow | MvRow[]; next?: string }
export type MvDoor = (path: string, id: string, body: MvRow) => MvRow | MvRow[] | { refused: string } | null;
export interface MvHost {
  now(): number; apps(business: string): readonly MvApp[]; tier(business: string, family: string): MvTier; agreed(business: string, app: string, scope: string): boolean;
  door(business: string, api: MvApiId): MvDoor | null; /** Every call, refusals included: metering and the business's own record in one. */ log(x: { business: string; app: string | null; call: string; status: number; t: number }): void;
}

export const mvDigest = (key: string): string => shaHex(sha256(shaUtf8(`lynkomni app key\n${key}`)));
const mvSame = (a: string, b: string): boolean => { let d = a.length ^ b.length; for (let i = 0; i < Math.min(a.length, b.length); i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const mvOnly = (row: MvRow, gives: readonly string[]): MvRow => Object.fromEntries(gives.filter((g) => row[g] !== undefined).map((g) => [g, row[g]]));
/** Which endpoint a path means, and the record it names. */
export function mvFind(method: string, path: string): { api: MvApiId; e: MvEndpoint; id: string } | null {
  for (const api of Object.keys(REG) as MvApiId[]) for (const e of REG[api].endpoints) {
    if (e.method !== method) continue;
    const m = new RegExp(`^${e.path.replace("{id}", "([A-Za-z0-9-]{1,40})")}$`).exec(path);
    if (m) return { api, e, id: m[1] ?? "" };
  }
  return null;
}

export class LiveMoveApi {
  private wrote = new Map<string, { t: number; body: string; answer: MvAnswer }>();
  private used = new Map<string, number>();
  constructor(private h: MvHost) {}

  call(a: MvAsk): MvAnswer {
    const app = this.h.apps(a.business).find((x) => mvSame(x.digest, mvDigest(a.key))) ?? null;
    const r = app ? this.serve(a, app) : { status: 401 as const, why: "key" };
    this.h.log({ business: a.business, app: app?.id ?? null, call: `${a.method} ${mvFind(a.method, a.path)?.e.path ?? "unknown"}`, status: r.status, t: this.h.now() });
    return r;
  }
  private serve(a: MvAsk, app: MvApp): MvAnswer {
    const f = mvFind(a.method, a.path);
    if (!f) return { status: 404, why: "path" };
    if (!app.scopes.includes(f.e.scope) || (!app.own && !this.h.agreed(a.business, app.id, f.e.scope))) return { status: 403, why: "scope" };
    if (f.e.own_only && !app.own) return { status: 403, why: "own_only" };
    const need = f.e.method === "GET" ? "read" : "write", tier = this.h.tier(a.business, REG[f.api].family);
    if (app.own && !((MOVE_API.own_account as Partial<Record<MvTier, readonly string[]>>)[tier] ?? []).includes(need)) return { status: 403, why: "plan" };
    const day = `${app.id}|${Math.floor(this.h.now() / 86_400)}`, used = this.used.get(day) ?? 0;
    if (app.per_day !== null && used >= app.per_day) return { status: 429, why: "limit" };
    this.used.set(day, used + 1);
    const door = this.h.door(a.business, f.api);
    if (!door) return { status: 404, why: "off" };
    return f.e.method === "GET" ? this.read(a, f.e, door, f.id) : this.write(a, app, f.e, door);
  }
  private read(a: MvAsk, e: MvEndpoint, door: MvDoor, id: string): MvAnswer {
    const d = door(e.path, id, {});
    if (d === null || "refused" in d) return { status: 404, why: "record" };
    if (!Array.isArray(d)) return { status: 200, data: mvOnly(d, e.gives) };
    const n = Math.min(Number.isSafeInteger(a.limit) && a.limit! > 0 ? a.limit! : RQ.page, RQ.page_max), at = a.after === undefined ? 0 : d.findIndex((x) => x["id"] === a.after) + 1;
    if (a.after !== undefined && at === 0) return { status: 400, why: "after" };
    const rows = d.slice(at, at + n);
    return { status: 200, data: rows.map((x) => mvOnly(x, e.gives)), ...(at + n < d.length ? { next: String(rows.at(-1)!["id"]) } : {}) };
  }
  private write(a: MvAsk, app: MvApp, e: MvEndpoint, door: MvDoor): MvAnswer {
    if (!a.once || !/^[\w-]{8,80}$/.test(a.once)) return { status: 400, why: "once" };
    if (Object.keys(a.body ?? {}).some((k) => !e.takes!.includes(k))) return { status: 400, why: "field" };
    const now = this.h.now(), k = `${a.business}|${app.id}|${a.once}`, body = shaHex(sha256(shaUtf8(`${e.path}\n${JSON.stringify(a.body ?? {})}`)));
    for (const [x, w] of this.wrote) if (now - w.t > RQ.keep_key_s) this.wrote.delete(x);
    const had = this.wrote.get(k);
    if (had) return had.body === body ? had.answer : { status: 409, why: "once_used" };
    const d = door(e.path, "", a.body ?? {});
    if (d === null || Array.isArray(d) || "refused" in d) return { status: 400, why: d && "refused" in d ? String(d["refused"]) : "record" };
    const answer: MvAnswer = { status: 201, data: mvOnly(d, e.gives) };
    this.wrote.set(k, { t: now, body, answer });
    return answer;
  }
}

// ---- notices (webhooks) ----------------------------------------------------------------------------------------------------------
function mvHmac(secret: string, text: string): string {
  let k = shaUtf8(secret); if (k.length > 64) k = sha256(k);
  const pad = (x: number): Uint8Array => Uint8Array.from({ length: 64 }, (_, i) => (k[i] ?? 0) ^ x), m = shaUtf8(text), join = (a: Uint8Array, b: Uint8Array): Uint8Array => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  return shaHex(sha256(join(pad(0x5c), sha256(join(pad(0x36), m)))));
}
/** A notice's signature: the time and the exact body, so neither can be changed or sent again later. */
export const mvSign = (secret: string, t: number, body: string): string => `t=${t},v1=${mvHmac(secret, `${t}.${body}`)}`;
export function mvCheck(secret: string, header: string, body: string, now: number): boolean {
  const m = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header);
  return !!m && Math.abs(now - Number(m[1])) <= RQ.signature_s && mvSame(mvHmac(secret, `${m[1]}.${body}`), m[2]!);
}
/** Only a secure address by name that anyone can reach: never a number, an inside name, a sign-in or another port. */
export function mvAddressOk(url: string): boolean {
  const m = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)(\/[^\s#]*)?$/.exec(url), tld = m?.[1]!.split(".").at(-1) ?? "";
  return !!m && /^[a-z]{2,}$|^xn--/.test(tld) && !["local", "localhost", "internal", "test", "invalid", "example", "lan", "home", "arpa", "onion"].includes(tld);
}
export interface MvHook { app: string; api: MvApiId; url: string; events: readonly string[]; secret: string }
export interface MvNotice { id: string; hook: MvHook; body: string; due: number; tries: number; state: "queued" | "accepted" | "failed" }
export class LiveMoveNotices {
  hooks: MvHook[] = []; notices: MvNotice[] = [];
  constructor(private now: () => number, private may: (app: string, api: MvApiId, scope: string) => boolean) {}
  add(h: MvHook): { ok: boolean; why?: string } {
    const r = REG[h.api];
    if (!mvAddressOk(h.url)) return { ok: false, why: "address" };
    if (h.secret.length < 24) return { ok: false, why: "secret" };
    if (!h.events.length || h.events.some((e) => !Object.hasOwn(r.events, e))) return { ok: false, why: "event" };
    if (h.events.some((e) => !this.may(h.app, h.api, r.events[e]!))) return { ok: false, why: "scope" };
    this.hooks.push(h);
    return { ok: true };
  }
  /** One event of the log becomes one notice for each app that asked, once; a quiet call for help never does. */
  take(e: { event_id: string; type: string; payload: MvRow }, quiet = false): number {
    if (quiet) return 0;
    let n = 0;
    for (const h of this.hooks) {
      const id = `${h.app}:${h.api}:${e.event_id}`;
      // the app may have lost its yes since it asked
      if (!h.events.includes(e.type) || !this.may(h.app, h.api, REG[h.api].events[e.type]!) || this.notices.some((x) => x.id === id && x.hook === h)) continue;
      const keep = Object.fromEntries(Object.entries(e.payload).filter(([k]) => !["came_in", "intake_id", "side"].includes(k)));
      this.notices.push({ id, hook: h, body: JSON.stringify({ id: e.event_id, type: e.type, data: keep }), due: this.now(), tries: 0, state: "queued" }); n++;
    }
    return n;
  }
  /** Sends what is due. Only the app's own "received" makes a notice accepted; after the last wait it has failed and stays to be read. */
  run(send: (url: string, body: string, signature: string) => boolean): number {
    const t = this.now(), due = this.notices.filter((x) => x.state === "queued" && x.due <= t);
    for (const x of due) {
      x.tries++;
      if (send(x.hook.url, x.body, mvSign(x.hook.secret, t, x.body))) x.state = "accepted";
      else { const wait = (RQ.retry_s as readonly number[])[x.tries - 1]; if (wait === undefined) x.state = "failed"; else x.due = t + wait; }
    }
    return due.length;
  }
}

// ---- the doors -------------------------------------------------------------------------------------------------------------------
/** The latest good place of the business's own thing, looked up through the position store, which writes the look down. Null: none kept. */
export type MvPlace = (unit: string) => LocKept | null;
const mvPlaceRow = (id: string, p: LocKept | null): MvRow | null => (p ? { id, lat: p.lat, lon: p.lon, at: p.t, accuracy_m: p.acc_m } : null);
const mvOne = <X extends { id: string }>(list: readonly X[], id: string, row: (x: X) => MvRow): MvRow | null => { const x = list.find((y) => y.id === id); return x ? row(x) : null; };

export function mvLandDoor(M: LiveMotion, place: MvPlace): MvDoor {
  const units = M.units.filter((u) => u.kind !== "person");                      // a person is never in an API
  const unit = (u: { id: string; name: string; kind: string }): MvRow => { const s = M.statusFor(u.id)!; return { id: u.id, name: u.name, kind: u.kind, given_out: s.given, service: s.service, unsafe: s.unsafe }; };
  return (path, id) => path.endsWith("/trips") ? M.trips.filter((x) => !x.open && x.purpose !== "private" && units.some((u) => u.id === x.unit)).map((x) => ({ ...x }))
    : path.endsWith("/place") ? (units.some((u) => u.id === id) ? mvPlaceRow(id, place(id)) : null)
      : path.endsWith("{id}") ? mvOne(units, id, unit) : units.map(unit);
}
export function mvSeaDoor(S: LiveSea, place: MvPlace): MvDoor {
  const row = (v: LiveSea["voyages"][number]): MvRow => ({ id: v.id, vessel: v.vessel, ref: v.ref, state: v.state, leave: v.leave, deadline: v.deadline, left: v.left, ended: v.ended, calls: v.calls.map((c) => ({ port: c.port, came: c.came, left: c.left })), late: v.state === "under_way" && S.now() > v.deadline });
  return (path, id) => path.endsWith("/place") ? (S.vessel(id) ? mvPlaceRow(id, place(id)) : null)
    : path.endsWith("/vessels") ? S.vessels.map((v) => ({ id: v.id, name: v.name, capacity: v.capacity })) : path.endsWith("{id}") ? mvOne(S.voyages, id, row) : S.voyages.map(row);
}
export function mvAirDoor(A: LiveAir, place: MvPlace): MvDoor {
  const row = (f: LiveAir["flights"][number]): MvRow => ({ id: f.id, aircraft: f.craft, ref: f.ref, leaves_from: f.from, goes_to: f.to, state: f.state, leave: f.leave, deadline: f.deadline, took_off: f.off, landed: f.down, late: f.state === "airborne" && A.now() > f.deadline });
  return (path, id) => path.endsWith("/place") ? (A.craft(id) ? mvPlaceRow(id, place(id)) : null)
    : path.endsWith("/aircraft") ? A.crafts.map((c) => ({ id: c.id, name: c.name, kind: c.kind, airframe_s: c.airframe_s, landings: c.landings })) : path.endsWith("{id}") ? mvOne(A.flights, id, row) : A.flights.map(row);
}
/** A shipment made through the API is made as this account's own app, with the checks of any other. */
export function mvTraceDoor(T: LiveTrace, as: string): MvDoor {
  const row = (s: LiveTrace["shipments"][number]): MvRow => { const v = T.receiverView(s.id)!; return { id: s.id, ref: s.ref, pieces: v.pieces, delivered: v.delivered, step: v.step, ...v.arrival, problems_open: s.issues.filter((i) => i.ended === null).map((i) => i.problem) }; };
  return (path, id, b) => {
    if (path.endsWith("/proof")) return mvOne(T.shipments, id, (s) => { const c = T.chain(s.id); return { id: s.id, hand_overs: s.hands.map((h) => ({ pieces: h.pieces, from: h.from, to: h.to, method: h.method, at: h.t, gap: h.gap })), gaps: c.gaps.length, sealed: c.whole }; });
    if (path.endsWith("{id}")) return mvOne(T.shipments, id, row);
    if (!Object.keys(b).length) return T.shipments.map(row);
    const legs = b["legs"], w = b["weights_g"], p = b["promised"] ?? null;
    const legOk = (l: unknown): boolean => typeof l === "object" && l !== null && ["mode", "carrier", "from", "to", "currency"].every((k) => typeof (l as MvRow)[k] === "string") && ["leave", "arrive", "cost"].every((k) => typeof (l as MvRow)[k] === "number");
    if (typeof b["ref"] !== "string" || !Array.isArray(w) || !Array.isArray(legs) || legs.length > 50 || w.length > 500 || !legs.every(legOk) || (p !== null && !Number.isSafeInteger(p))) return { refused: "shape" };
    const r = T.send({ ref: b["ref"], weights: w as number[], legs: (legs as TrLeg[]).map((l) => ({ mode: l.mode, carrier: l.carrier, from: l.from, to: l.to, leave: l.leave, arrive: l.arrive, cost: l.cost, currency: l.currency })), by: as, ...(p !== null ? { promised: p as number } : {}) });
    return r.ok ? { id: r.id, ref: T.get(r.id!)!.ref } : { refused: r.why ?? "record" };
  };
}
export function mvGuardDoor(G: LiveGuard, name: (unit: string) => string): MvDoor {
  const row = (i: LiveGuard["items"][number]): MvRow => ({ id: i.unit, name: name(i.unit), kind: i.kind, watched: !!i.armed, stolen: !!i.theft, stolen_since: i.theft?.t ?? null });
  const list = G.items.filter((i) => i.kind !== "person").map((i) => ({ ...i, id: i.unit }));
  return (path, id) => path.endsWith("/rules") ? mvOne(list, id, (i) => ({ id: i.unit, moved_m: i.moved_m, hours: i.hours && { from_min: i.hours.from_min, to_min: i.hours.to_min }, has_zone: !!i.zone })) : path.endsWith("{id}") ? mvOne(list, id, row) : list.map(row);
}
/** `quiet` says which incidents came from a quiet call for help: they, and their alarms, are never given out. */
export function mvSentryDoor(S: LiveSentry, quiet: (incident: string) => boolean): MvDoor {
  const open = S.incidents.filter((i) => !quiet(i.id));
  const row = (i: LiveSentry["incidents"][number]): MvRow => ({ id: i.id, kind: i.kind, level: i.level, opened: i.opened, taken: i.has !== null, closed: i.closed?.t ?? null, outcome: i.closed?.outcome ?? null, alerts: i.alarms.length });
  return (path, id) => path.endsWith("/alerts") ? open.flatMap((i) => i.alarms.map((a, n) => ({ id: `${i.id}-${n + 1}`, alert: a.alarm, level: a.level, at: a.t }))) : path.endsWith("{id}") ? mvOne(open, id, row) : open.map(row);
}
