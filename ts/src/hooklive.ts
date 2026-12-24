/** Outside apps (enterprise step 11; catalog/golive.v1.json apps; API-001, API-002; Johnny's PLT-01): an app asks for the least it
 *  needs, is reviewed before anyone else may add it, and reaches a business only for what that business said yes to. Versions of the
 *  API have a year's notice before they end. Each notice an app gets is signed, tried again on fixed waits, and carries only what
 *  changed: never a name, a contact detail or anyone's words. A practice key only ever reaches practice records. LynkDev's engine; it
 *  brings in no other service: what an app reads comes through the reader handed in. */
import { GOLIVE } from "./golive.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { ChainLog } from "./chainlog.js";

const HK = GOLIVE.apps, HK_W = HK.hook;
export interface HkRes { ok: boolean; why?: string; id?: string; body?: unknown; ends?: number }
export interface HkApp { id: string; name: string; by: string; scopes: string[]; reasons: Record<string, string>; privacy: string; contact: string; tested: boolean; state: (typeof HK.states)[number]; review: { by: string; checks: string[]; why: string } | null }
export interface HkKey { id: string; app: string; digest: string; practice: boolean; ended: number | null }
export interface HkYes { app: string; merchant: string; scopes: string[]; by: string; at: number; ended: number | null }
export interface HkPlace { id: string; app: string; merchant: string; url: string; topics: string[]; secret: string; on: boolean }
export interface HkNotice { id: string; place: string; topic: string; body: string; made: number; tries: { at: number; code: number }[]; next: number | null; state: "waiting" | "sent" | "stopped" }
export interface HkVersion { id: string; ends: number | null }
export type HkSend = (url: string, headers: Record<string, string>, body: string) => number;
export type HkRead = (merchant: string, practice: boolean, scope: string) => unknown;

const hkYes = (id?: string): HkRes => ({ ok: true, ...(id ? { id } : {}) }), hkNo = (why: string): HkRes => ({ ok: false, why });
const hkIs = (l: readonly string[], x: string): boolean => l.includes(x);
export const hkDigest = (key: string): string => shaHex(sha256(shaUtf8(key)));
/** HMAC with SHA-256 (RFC 2104). */
export function hkMac(secret: string, text: string): string {
  let k = shaUtf8(secret); if (k.length > 64) k = sha256(k);
  const inner = new Uint8Array(64), outer = new Uint8Array(64); for (let i = 0; i < 64; i++) { inner[i] = (k[i] ?? 0) ^ 0x36; outer[i] = (k[i] ?? 0) ^ 0x5c; }
  const join = (a: Uint8Array, b: Uint8Array): Uint8Array => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  return shaHex(sha256(join(outer, sha256(join(inner, shaUtf8(text))))));
}
export const hkSign = (secret: string, id: string, atSeconds: number, body: string): string => `t=${atSeconds},v1=${hkMac(secret, `${atSeconds}.${id}.${body}`)}`;
/** What the outside app does with a notice: the signature must be ours and fresh, and the same notice is taken once. */
export function hkCheck(secret: string, id: string, header: string, body: string, nowSeconds: number, seen: Set<string>): "take" | "again" | "forged" | "old" {
  const m = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header); if (!m) return "forged";
  const want = hkMac(secret, `${m[1]}.${id}.${body}`); let d = 0; for (let i = 0; i < 64; i++) d |= want.charCodeAt(i) ^ m[2]!.charCodeAt(i);
  if (d) return "forged";
  if (Math.abs(nowSeconds - Number(m[1])) > HK_W.valid_seconds) return "old";
  if (seen.has(id)) return "again"; seen.add(id); return "take";
}

export class LiveApps {
  apps: HkApp[] = []; keys: HkKey[] = []; yeses: HkYes[] = []; places: HkPlace[] = []; notices: HkNotice[] = []; log = new ChainLog();
  versions: HkVersion[] = HK.versions.map((v) => ({ id: v.id, ends: null })); private n = 0; private calls = new Map<string, number>();
  /** `random` gives a long random text (the browser's or the server's own secure source); `reviewers` are LynkOmni's own. */
  constructor(public now: () => number, public random: () => string, public read: HkRead, public reviewers: readonly string[], public mayAgree: (who: string, merchant: string) => boolean) {}
  private note(what: string, ref: string, by: string): void { this.log.add(what, ref, by, this.now()); }
  private id = (p: string): string => `${p}-${++this.n}`;
  app = (id: string): HkApp | undefined => this.apps.find((a) => a.id === id);

  // ---- an app and its review (API-002) --------------------------------------------------------------------------------------------------
  create(o: { name: string; scopes: string[]; reasons: Record<string, string>; privacy: string; contact: string }, by: string): HkRes {
    if (!o.name.trim()) return hkNo("gv_why_name");
    if (!o.scopes.length || o.scopes.some((s) => !hkIs(HK.scopes, s))) return hkNo("gv_why_scope");
    const id = this.id("app"); this.apps.push({ id, name: o.name.trim(), by, scopes: [...o.scopes], reasons: { ...o.reasons }, privacy: o.privacy.trim(), contact: o.contact.trim(), tested: false, state: "draft", review: null }); this.note("app_made", id, by); return hkYes(id);
  }
  /** What the review looks for. Four are checked by themselves; the safety check is a person's. */
  missing(id: string): string[] { const a = this.app(id); if (!a) return []; const no: string[] = []; if (a.scopes.some((s) => !(a.reasons[s] ?? "").trim())) no.push("scopes_needed"); if (!/^https:\/\/[^\s/]+\.[^\s]+$/.test(a.privacy)) no.push("privacy_page"); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.contact)) no.push("support_contact"); if (!a.tested) no.push("sandbox_tests"); return no; }
  submit(id: string, by: string): HkRes { const a = this.app(id); if (!a || a.by !== by) return hkNo("gv_why_role"); if (a.state !== "draft" && a.state !== "refused") return hkNo("gv_why_state"); if (this.missing(id).length) return hkNo("gv_why_app_missing"); a.state = "in_review"; a.review = null; this.note("app_sent", id, by); return hkYes(); }
  decide(id: string, yes: boolean, why: string, by: string): HkRes {
    const a = this.app(id); if (!a || a.state !== "in_review") return hkNo("gv_why_state");
    if (!this.reviewers.includes(by)) return hkNo("gv_why_role"); if (a.by === by) return hkNo("gv_why_own"); if (!why.trim()) return hkNo("gv_why_reason");
    a.state = yes ? "listed" : "refused"; a.review = { by, checks: yes ? [...HK.review] : [], why: why.trim() }; this.note(yes ? "app_listed" : "app_refused", id, by); return hkYes();
  }
  /** Taken off for everyone: its keys, its yeses and its notices stop at once. */
  remove(id: string, why: string, by: string): HkRes {
    const a = this.app(id); if (!a || a.state !== "listed") return hkNo("gv_why_state"); if (!this.reviewers.includes(by)) return hkNo("gv_why_role"); if (!why.trim()) return hkNo("gv_why_reason");
    a.state = "removed"; const at = this.now(); for (const k of this.keys) if (k.app === id) k.ended ??= at; for (const y of this.yeses) if (y.app === id) y.ended ??= at; this.stopFor((p) => p.app === id); this.note("app_removed", id, by); return hkYes();
  }
  private stopFor(which: (p: HkPlace) => boolean): void { for (const p of this.places) if (which(p)) { p.on = false; for (const x of this.notices) if (x.place === p.id && x.state === "waiting") { x.state = "stopped"; x.next = null; } } }

  // ---- keys, a business's yes, and calls (API-001) -------------------------------------------------------------------------------------------
  /** The key itself is given once and never kept: only its fingerprint. */
  key(app: string, practice: boolean, by: string): HkRes & { key?: string } {
    const a = this.app(app); if (!a || a.by !== by) return hkNo("gv_why_role");
    if (!practice && a.state !== "listed") return hkNo("gv_why_listed");
    const r = this.random(); if (r.length < HK_W.secret_min) return hkNo("gv_why_details");
    const key = `${practice ? "lkt" : "lk"}_${r}`, id = this.id("key"); this.keys.push({ id, app, digest: hkDigest(key), practice, ended: null }); this.note("key_made", id, by); return { ok: true, id, key };
  }
  agree(app: string, merchant: string, scopes: string[], by: string): HkRes {
    const a = this.app(app); if (!a || a.state !== "listed") return hkNo("gv_why_listed");
    if (!this.mayAgree(by, merchant)) return hkNo("gv_why_role");
    if (!scopes.length || scopes.some((s) => !a.scopes.includes(s))) return hkNo("gv_why_scope");
    for (const y of this.yeses) if (y.app === app && y.merchant === merchant) y.ended ??= this.now();
    this.yeses.push({ app, merchant, scopes: [...scopes], by, at: this.now(), ended: null }); this.note("agreed", `${app}:${merchant}:${scopes.join("+")}`, by); return hkYes();
  }
  withdraw(app: string, merchant: string, by: string): HkRes { if (!this.mayAgree(by, merchant)) return hkNo("gv_why_role"); for (const y of this.yeses) if (y.app === app && y.merchant === merchant) y.ended ??= this.now(); this.stopFor((p) => p.app === app && p.merchant === merchant); this.note("withdrawn", `${app}:${merchant}`, by); return hkYes(); }
  has = (app: string, merchant: string, scope: string): boolean => this.yeses.some((y) => y.app === app && y.merchant === merchant && y.ended === null && y.scopes.includes(scope));
  /** A new version; the one before it keeps working for a year and says when it ends. */
  addVersion(id: string, by: string): HkRes {
    if (!this.reviewers.includes(by)) return hkNo("gv_why_role"); const cur = this.versions[this.versions.length - 1]!; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(id) || id <= cur.id) return hkNo("gv_why_details");
    const d = new Date(this.now() * 60_000); d.setUTCMonth(d.getUTCMonth() + HK.notice_months); cur.ends = Math.floor(d.getTime() / 60_000); this.versions.push({ id, ends: null }); this.note("version", id, by); return hkYes();
  }
  call(key: string, version: string, merchant: string, scope: string): HkRes {
    const k = this.keys.find((x) => x.digest === hkDigest(key) && x.ended === null), at = this.now(), no = (why: string): HkRes => { this.note("call_refused", `${k?.app ?? "?"}:${merchant}:${scope}:${why}`, k?.app ?? "?"); return hkNo(why); };
    if (!k) return no("gv_why_key");
    const v = this.versions.find((x) => x.id === version); if (!v) return no("gv_why_version"); if (v.ends !== null && at >= v.ends) return no("gv_why_version_ended");
    if (!hkIs(HK.scopes, scope) || !this.app(k.app)!.scopes.includes(scope)) return no("gv_why_scope");
    if (!k.practice && !this.has(k.app, merchant, scope)) return no("gv_why_agree");
    const slot = `${k.id}:${Math.floor(at)}`, used = this.calls.get(slot) ?? 0; if (used >= HK.calls_a_minute) return no("gv_why_slow");
    this.calls.set(slot, used + 1); this.note("call", `${k.app}:${merchant}:${scope}`, k.app);
    if (k.practice) this.app(k.app)!.tested = true;
    return { ok: true, body: this.read(merchant, k.practice, scope), ...(v.ends !== null ? { ends: v.ends } : {}) };
  }

  // ---- signed notices (webhooks) -----------------------------------------------------------------------------------------------------------
  addPlace(app: string, merchant: string, url: string, topics: string[], by: string): HkRes & { secret?: string } {
    const a = this.app(app); if (!a || a.by !== by) return hkNo("gv_why_role");
    let host = ""; try { const u = new URL(url); if (u.protocol === "https:" && !u.username && !u.password) host = u.hostname; } catch { /* not an address */ }
    // never an address inside a network: only a public name
    if (!host.includes(".") || /^[\d.]+$/.test(host) || host.startsWith("[") || /(^|\.)(localhost|local|internal|lan)$/.test(host)) return hkNo("gv_why_address");
    if (!topics.length || topics.some((t) => !(t in HK.topics))) return hkNo("gv_why_details");
    if (topics.some((t) => !this.has(app, merchant, (HK.topics as Record<string, string>)[t]!))) return hkNo("gv_why_agree");
    const secret = this.random(); if (secret.length < HK_W.secret_min) return hkNo("gv_why_details");
    const id = this.id("wh"); this.places.push({ id, app, merchant, url, topics: [...topics], secret, on: true }); this.note("place", id, by); return { ok: true, id, secret };
  }
  /** Something happened in a service: each place that asked for it, and may still have it, gets one notice, however often it is said. */
  tell(merchant: string, topic: string, event: string, data: Record<string, string | number>): HkRes {
    if (!(topic in HK.topics)) return hkNo("gv_why_details");
    if (Object.keys(data).some((k) => (HK.never_carries as readonly string[]).some((w) => k.toLowerCase().includes(w)))) return hkNo("gv_why_personal");
    let n = 0;
    for (const p of this.places) {
      if (!p.on || p.merchant !== merchant || !p.topics.includes(topic) || !this.has(p.app, merchant, (HK.topics as Record<string, string>)[topic]!)) continue;
      const id = `${event}.${p.id}`; if (this.notices.some((x) => x.id === id)) continue;
      this.notices.push({ id, place: p.id, topic, body: JSON.stringify({ id, topic, version: this.versions[this.versions.length - 1]!.id, business: merchant, at: this.now(), data }), made: this.now(), tries: [], next: this.now(), state: "waiting" }); n++;
    }
    return hkYes(String(n));
  }
  /** Sends what is due. An answer from 200 to 299 is received; anything else is tried again after each wait, then a person decides. */
  deliver(send: HkSend): number {
    const at = this.now(); let n = 0;
    for (const x of this.notices) {
      if (x.state !== "waiting" || x.next === null || x.next > at) continue;
      const p = this.places.find((y) => y.id === x.place)!, t = Math.floor(at * 60), code = send(p.url, { [HK_W.header]: hkSign(p.secret, x.id, t, x.body), "LynkOmni-Notice": x.id }, x.body);
      x.tries.push({ at, code }); n++;
      if (code >= 200 && code < 300) { x.state = "sent"; x.next = null; }
      else if (code === 410) { this.stopFor((y) => y.id === p.id); this.note("place_gone", p.id, "clock"); }
      else { const wait = HK_W.retry_minutes[(x.tries.length - 1) % (HK_W.retry_minutes.length + 1)]; if (wait === undefined) { x.state = "stopped"; x.next = null; this.note("notice_stopped", x.id, "clock"); } else x.next = at + wait; }
    }
    return n;
  }
  /** A person sends a stopped notice again: the same id, so an app that already had it takes it once. */
  again(id: string, by: string): HkRes { const x = this.notices.find((y) => y.id === id), p = this.places.find((y) => y.id === x?.place); if (!x || x.state !== "stopped" || !p?.on) return hkNo("gv_why_state"); if (this.app(p.app)!.by !== by && !this.mayAgree(by, p.merchant)) return hkNo("gv_why_role"); x.state = "waiting"; x.next = this.now(); this.note("notice_again", id, by); return hkYes(); }
}
