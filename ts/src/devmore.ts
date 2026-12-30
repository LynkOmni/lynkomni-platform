/** More for LynkDev (build section 11), beside its engine ts/src/devlive.ts: alarms the developer sets, how fast answers come, the app's own
 *  events, what needs attention over all apps, earlier versions of an app's settings, and an app handed to someone else. Nothing here
 *  brings a key, a secret or a permission back: a business always says yes itself. services/dev_more.py is the same in the cloud. */
import { DEVELOPERS } from "./developers.generated.js";
import { devMay } from "./devrules.js";
import type { DevAlert, DevApp, DevDone, DevHook, LiveDev } from "./devlive.js";

const DV_MORE = DEVELOPERS.more;
/** An alarm: `what` is "any", a reason, or "notices"; it shows when `times` failed within `hours`. */
export interface DevAlarm { id: string; what: string; times: number; hours: number }
/** One thing the app wrote about itself: its own words, and the record it was about. */
export interface DevOwn { id: string; at: number; env: string; name: string; about: string; key: string }
/** The settings of an app at one moment. Keys, secrets and the team are never part of it. */
export interface DevSettings { name: string; scopes: string[]; hooks: { id: string; events: string[]; note: string; on: string }[] }
export interface DevPast { n: number; at: number; by: string; what: DevSettings }
export interface DevPassing { to: string; by: string; until: number }
export interface DevSwift { half: number; most: number; n: number }

const dmNo = <W extends "rights" | "gone" | "alarm" | "many" | "person" | "own_role" | "prove" | "event" | "window">(why: W): { ok: false; why: W } => ({ ok: false, why });
/** The value that `part` of 100 of them stay within: one that was really measured, never a mean. */
export function devWithin(ms: readonly number[], part: number): number { const l = [...ms].sort((a, b) => a - b); return l[Math.max(0, Math.ceil((l.length * part) / 100) - 1)] ?? 0; }
export const devSwift = (ms: readonly number[]): DevSwift | null => (ms.length ? { half: devWithin(ms, 50), most: devWithin(ms, 95), n: ms.length } : null);
/** A day written as 2026-12-29, or with an hour and minutes: its moment, or null. */
export function devMoment(s: string, end = false): number | null {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(s.trim()); if (!m) return null; const day = Date.parse(`${m[1]}T00:00:00Z`) / 1000;
  if (!Number.isFinite(day) || new Date(day * 1000).toISOString().slice(0, 10) !== m[1] || Number(m[2] ?? 0) > 23 || Number(m[3] ?? 0) > 59) return null;
  return m[2] === undefined ? (end ? day + 86399 : day) : day + Number(m[2]) * 3600 + Number(m[3]) * 60 + (end ? 59 : 0);
}
/** A time the developer chose: a start before its end, and within the days requests are kept. */
export function devWindow(from: string, to: string, now: number): { ok: true; from: number; to: number } | { ok: false; why: "window" } {
  const a = devMoment(from), b = to.trim() ? devMoment(to, true) : now; if (a === null || b === null || a >= b || a > now || a < now - DEVELOPERS.logs.keep_days * 86400 - 86400) return dmNo("window"); return { ok: true, from: a, to: Math.min(b, now) };
}

const dmOf = (h: DevHook): DevSettings["hooks"][number] => ({ id: h.id, events: [...h.events].sort(), note: h.note, on: h.on === "off" ? "off" : "on" });
export const devSettings = (a: DevApp): DevSettings => ({ name: a.name, scopes: [...a.scopes].sort(), hooks: a.hooks.map(dmOf) });

export class DevMore {
  constructor(private readonly X: LiveDev) {}
  private may(a: DevApp | undefined, who: string, what: string): a is DevApp { return !!a && devMay(this.X.role(a, who) ?? "", what); }

  // ---- alarms
  setAlarm(id: string, who: string, what: string, times: number, hours: number): DevDone<{ alarm: DevAlarm }> {
    const a = this.X.app(id); if (!this.may(a, who, "build")) return dmNo("rights");
    if (!Number.isSafeInteger(times) || times < 1 || times > DV_MORE.alarms.most || !(DV_MORE.alarms.hours as readonly number[]).includes(hours) || !(what === "any" || what === "notices" || what in DEVELOPERS.errors)) return dmNo("alarm");
    if (a.alarms.length >= DV_MORE.alarms.per_app) return dmNo("many"); const alarm = { id: `am${this.X.next()}`, what, times, hours }; a.alarms.push(alarm); return { ok: true, alarm };
  }
  dropAlarm(id: string, who: string, aid: string): DevDone { const a = this.X.app(id); if (!this.may(a, who, "build")) return dmNo("rights"); if (!a.alarms.some((x) => x.id === aid)) return dmNo("gone"); a.alarms = a.alarms.filter((x) => x.id !== aid); return { ok: true }; }

  // ---- how fast
  /** Requests as LynkOmni answered them, and notices as the developer's own server answered them. */
  swift(id: string, from: number, to: number): { ours: DevSwift | null; server: DevSwift | null; slow: { scope: string; method: string; at: DevSwift }[] } {
    const l = this.X.log.filter((r) => r.app === id && r.at > from && r.at <= to && r.ms !== null), by = new Map<string, number[]>(); for (const r of l) { const k = `${r.method} ${r.scope}`; by.set(k, [...(by.get(k) ?? []), r.ms!]); }
    const told = (this.X.app(id)?.hooks ?? []).flatMap((h) => h.sends.flatMap((s) => s.log.filter((x) => x.at > from && x.at <= to && typeof x.ms === "number").map((x) => x.ms!)));
    return { ours: devSwift(l.map((r) => r.ms!)), server: devSwift(told), slow: [...by].map(([k, ms]) => ({ method: k.split(" ")[0]!, scope: k.slice(k.indexOf(" ") + 1), at: devSwift(ms)! })).sort((p, q) => q.at.most - p.at.most || (p.scope < q.scope ? -1 : 1)).slice(0, DV_MORE.swift.shown) };
  }

  // ---- the app's own events
  own(key: string, name: string, about = ""): DevDone<{ event: DevOwn }> {
    const k = this.X.keyOf(key); if (!k || !this.X.works(k.k) || !k.a.on) return dmNo("rights"); const e = this.wrote(k.a, k.k.env, k.k.id, name, about); return e;
  }
  wrote(a: DevApp, env: string, key: string, name: string, about = ""): DevDone<{ event: DevOwn }> {
    const n = name.trim(), r = about.trim(), t = this.X.now(), O = DV_MORE.own; if (!new RegExp(O.name).test(n) || (r && !new RegExp(O.about).test(r))) return dmNo("event");
    if (a.wrote.filter((x) => x.at > t - 86400).length >= O.per_day) return dmNo("many"); const event = { id: `oe${this.X.next()}`, at: t, env, name: n, about: r, key }; a.wrote.push(event); a.wrote = a.wrote.filter((x) => x.at > t - DEVELOPERS.logs.keep_days * 86400); return { ok: true, event };
  }
  /** The newest first; about one record when it is asked for. */
  events(id: string, from: number, to: number, about = ""): DevOwn[] { return (this.X.app(id)?.wrote ?? []).filter((x) => x.at > from && x.at <= to && (!about || x.about === about || x.id === about)).sort((p, q) => q.at - p.at || (p.id < q.id ? 1 : -1)); }

  // ---- all apps together
  needs(who: string): { app: DevApp; alert: DevAlert }[] { return this.X.apps.filter((a) => this.X.role(a, who) !== null).flatMap((app) => this.X.check(app.id).filter((x) => x.ended === null).map((alert) => ({ app, alert }))).sort((p, q) => q.alert.at - p.alert.at || (p.app.name < q.app.name ? -1 : 1)); }

  // ---- earlier versions
  /** Keeps the settings when they changed since the last version. */
  remember(id: string, by: string): boolean {
    const a = this.X.app(id); if (!a) return false; const what = devSettings(a), last = a.past.at(-1); if (last && JSON.stringify(last.what) === JSON.stringify(what)) return false;
    a.past.push({ n: (last?.n ?? 0) + 1, at: this.X.now(), by, what }); a.past = a.past.slice(-DV_MORE.versions.kept); return true;
  }
  /** What putting a version back would change, in order: the words of a setting, before and after. */
  differs(id: string, n: number): { what: "name" | "scope" | "hook"; about: string; now: string; then: string }[] {
    const a = this.X.app(id), p = a?.past.find((x) => x.n === n)?.what; if (!a || !p) return []; const out: { what: "name" | "scope" | "hook"; about: string; now: string; then: string }[] = [];
    if (a.name !== p.name) out.push({ what: "name", about: "", now: a.name, then: p.name });
    for (const s of [...new Set([...a.scopes, ...p.scopes])].sort()) if (a.scopes.includes(s) !== p.scopes.includes(s)) out.push({ what: "scope", about: s, now: a.scopes.includes(s) ? "yes" : "no", then: p.scopes.includes(s) ? "yes" : "no" });
    for (const h of a.hooks) { const o = p.hooks.find((x) => x.id === h.id), c = dmOf(h); if (o && JSON.stringify(o) !== JSON.stringify(c)) out.push({ what: "hook", about: h.url, now: `${c.events.join(", ")}${c.note ? ` · ${c.note}` : ""}${c.on === "off" ? " · off" : ""}`, then: `${o.events.join(", ")}${o.note ? ` · ${o.note}` : ""}${o.on === "off" ? " · off" : ""}` }); }
    return out;
  }
  /** Puts an earlier version back. A permission that returns is asked for again: no business and no key gets it by itself. A deleted address stays deleted. */
  putBack(id: string, who: string, n: number): DevDone {
    const a = this.X.app(id); if (!this.may(a, who, "team")) return dmNo("rights"); const p = a.past.find((x) => x.n === n)?.what; if (!p) return dmNo("gone");
    this.remember(id, who); const more = p.scopes.filter((s) => !a.scopes.includes(s)), less = a.scopes.filter((s) => !p.scopes.includes(s));
    if (more.length) { const r = this.X.askMore(id, who, more); if (!r.ok) return r; } if (less.length) { const r = this.X.askLess(id, who, less); if (!r.ok) return r; }
    const did = (what: "app" | "hooks", how: "changed" | "on" | "off", about: string): void => this.X.watcher.did(a, who, what, how, about); if (a.name !== p.name) did("app", "changed", p.name);
    a.name = p.name; for (const o of p.hooks) { const h = a.hooks.find((x) => x.id === o.id); if (!h) continue; const can = this.X.eventsFor(a), ev = o.events.filter((e) => can.includes(e)); if (ev.length && ev.join() !== h.events.join()) did("hooks", "changed", h.url); if (ev.length) h.events = ev; h.note = o.note; if (h.on !== "stopped" && (h.on === "off") !== (o.on === "off")) did("hooks", o.on === "off" ? "off" : "on", h.url); if (h.on !== "stopped") h.on = o.on === "off" ? "off" : "on"; }
    this.remember(id, who); return { ok: true };
  }

  // ---- handed to someone else
  offer(id: string, who: string, to: string, proved = false): DevDone {
    const a = this.X.app(id); if (!this.may(a, who, "team")) return dmNo("rights"); if (!/^(?!\.)(?!.*\.\.)[a-z0-9._]{3,30}(?<!\.)$/.test(to)) return dmNo("person"); if (to === who) return dmNo("own_role"); if (!proved) return dmNo("prove");
    a.passing = { to, by: who, until: this.X.now() + DV_MORE.hand_over.days * 86400 }; this.X.watcher.did(a, who, "app", "changed", `@${to}`); return { ok: true };
  }
  passing(a: DevApp): DevPassing | null { return a.passing && a.passing.until > this.X.now() ? a.passing : null; }
  offered(who: string): DevApp[] { return this.X.apps.filter((a) => this.passing(a)?.to === who); }
  /** The owner takes the offer back, or the other person says no. */
  endOffer(id: string, who: string): DevDone { const a = this.X.app(id), p = a && this.passing(a); if (!a || !p) return dmNo("gone"); if (p.to !== who && !this.may(a, who, "team")) return dmNo("rights"); a.passing = null; return { ok: true }; }
  /** The other person says yes: they are the owner, the one before stays a developer, and every live key ends within the days given. */
  accept(id: string, who: string, proved = false): DevDone {
    const a = this.X.app(id), p = a && this.passing(a); if (!a || !p) return dmNo("gone"); if (p.to !== who) return dmNo("rights"); if (!proved) return dmNo("prove"); const last = this.X.now() + DV_MORE.hand_over.keys_end_days * 86400;
    a.team = a.team.filter((m) => m.person !== who && m.role !== "owner"); a.team.unshift({ person: who, role: "owner" }); if (p.by !== who) { a.team = a.team.filter((m) => m.person !== p.by); a.team.push({ person: p.by, role: "developer" }); }
    for (const k of a.keys) if (k.env === "live" && k.ends > last) k.ends = last; a.passing = null; this.X.watcher.did(a, who, "team", "changed", `@${who} owner`); return { ok: true };
  }
}
