/** Access limits: from which countries, networks and devices, and at what times, people may open the company's mail. Every question to the server is measured, not only the sign-in, so whoever moves out of the limits is out at once. */
import { mustBe as need } from "./deeds.js"; import { one, shape, type Row, type Sql } from "./store.js";
export interface Hours { zone: string; /** 0 is Sunday. */ days: number[]; /** Minutes after midnight. An end before the start reaches into the next day. */ from: number; to: number }
export interface Fence { id: string; name: string; /** Nobody named: everybody. */ people: string[]; /** Two letters each; none: from anywhere. */ countries: string[]; /** Addresses of networks, such as 203.0.113.0/24; none: any. */ networks: string[]; /** Only devices the company knows. */ devices: boolean; hours: Hours | null }
export interface Fences { on: boolean; /** The owners always come in, so the company can never shut itself out. */ owners: boolean; list: Fence[] }
export const FENCE_START: Fences = { on: false, owners: true, list: [] };
export type FenceWhy = "country" | "network" | "device" | "hours";
export interface Stand { country: string; ip: string; /** This device, as the digest of what it was given. */ device: string; now: number }
/** An address as one long number, so that both kinds are measured alike. Old addresses written as new ones count as old. */
export function addressBits(x: string): { v: 4 | 6; n: bigint } | null {
  const four = (s: string): bigint | null => { const p = s.split("."); if (p.length !== 4 || !p.every((y) => /^\d{1,3}$/.test(y) && Number(y) < 256)) return null; return p.reduce((n, y) => n * 256n + BigInt(y), 0n); }; let s = x.trim().toLowerCase().replace(/%.*$/, ""); if (!s.includes(":")) { const n = four(s); return n === null ? null : { v: 4, n }; }
  const tail = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(s); if (tail) { const n = four(tail[2]!); if (n === null) return null; s = `${tail[1]}${(n >> 16n).toString(16)}:${(n & 65535n).toString(16)}`; } const halves = s.split("::"); if (halves.length > 2) return null; const parts = (h: string): string[] => h ? h.split(":") : [], a = parts(halves[0]!), b = halves.length === 2 ? parts(halves[1]!) : [], gap = 8 - a.length - b.length; if (halves.length === 2 ? gap < 1 : gap !== 0) return null;
  const all = [...a, ...Array.from({ length: halves.length === 2 ? gap : 0 }, () => "0"), ...b]; if (!all.every((y) => /^[0-9a-f]{1,4}$/.test(y))) return null; const n = all.reduce((t, y) => t * 65536n + BigInt(parseInt(y, 16)), 0n); return n >> 32n === 0xffffn ? { v: 4, n: n & 0xffffffffn } : { v: 6, n };
}
const net = (x: string): { v: 4 | 6; n: bigint; keep: number } | null => { const [a = "", l, more] = x.trim().split("/"), b = addressBits(a); if (!b || more !== undefined) return null; const most = b.v === 4 ? 32 : 128, keep = l === undefined ? most : /^\d{1,3}$/.test(l) ? Number(l) : -1; return keep < 1 || keep > most ? null : { ...b, keep }; };
export const inNet = (ip: string, of: string): boolean => { const a = addressBits(ip), b = net(of); if (!a || !b || a.v !== b.v) return false; const off = BigInt((b.v === 4 ? 32 : 128) - b.keep); return a.n >> off === b.n >> off; };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function inHours(h: Hours, now: number): boolean {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: h.zone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value])), day = DAYS.indexOf(p["weekday"]!), at = Number(p["hour"]) * 60 + Number(p["minute"]);
  return h.from < h.to ? h.days.includes(day) && at >= h.from && at < h.to : h.days.includes(day) && at >= h.from || h.days.includes((day + 6) % 7) && at < h.to;
}
/** What keeps this person out, and by which limit; nothing: come in. Every limit that is meant for a person has to be met. */
export function outside(f: Fences, who: { person: string; owner: boolean }, s: Stand, known: boolean, only?: FenceWhy): { why: FenceWhy; name: string } | null {
  if (!f.on || f.owners && who.owner) return null; for (const x of f.list) { if (x.people.length && !x.people.includes(who.person)) continue; const is = (why: FenceWhy, ok: boolean): boolean => (!only || only === why) && !ok, why: FenceWhy | "" = is("country", !x.countries.length || x.countries.includes(s.country)) ? "country" : is("network", !x.networks.length || x.networks.some((n) => inNet(s.ip, n))) ? "network" : is("hours", !x.hours || inHours(x.hours, s.now)) ? "hours" : is("device", !x.devices || known) ? "device" : ""; if (why) return { why, name: x.name }; } return null;
}
export function fencesOf(x: Fences): Fences {
  need(Array.isArray(x?.list) && x.list.length <= 20, "asked_wrong", "list"); return { on: x.on === true, owners: x.owners !== false, list: x.list.map((l, i) => {
    need(l && Array.isArray(l.people) && Array.isArray(l.countries) && Array.isArray(l.networks), "asked_wrong", "list"); const name = String(l.name ?? "").trim().slice(0, 80), countries = [...new Set(l.countries.map((c) => String(c).toUpperCase()))], networks = [...new Set(l.networks.map((n) => String(n).trim()).filter(Boolean))].slice(0, 200); need(name, "fence_name"); for (const c of countries) need(/^[A-Z]{2}$/.test(c), "fence_country", c); for (const n of networks) need(net(n), "fence_network", n); let hours: Hours | null = null;
    if (l.hours) { const h = l.hours, days = [...new Set((Array.isArray(h.days) ? h.days : []).map(Number))].filter((d) => d >= 0 && d <= 6 && Number.isInteger(d)).sort(), ok = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 1440; need(days.length, "fence_days"); need(ok(h.from) && ok(h.to) && h.from !== h.to && h.from < 1440, "fence_hours"); try { new Intl.DateTimeFormat("en", { timeZone: String(h.zone) }); } catch { need(false, "fence_zone", String(h.zone)); } hours = { zone: String(h.zone), days, from: h.from, to: h.to }; }
    need(countries.length || networks.length || l.devices === true || hours, "fence_empty", name); return { id: /^[a-z0-9]{1,40}$/.test(String(l.id)) ? String(l.id) : `f${i}`, name, people: [...new Set(l.people.map(String))].slice(0, 5000), countries, networks, devices: l.devices === true, hours };
  }) };
}
export interface FenceDevice { code: string; person: string; device: string; state: "asked" | "on" | "no"; at: number; by: string }
const STEPS = ["CREATE TABLE fences (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL)", "CREATE TABLE fence_devices (code TEXT NOT NULL, person TEXT NOT NULL, device TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL DEFAULT '', PRIMARY KEY (person, code)) WITHOUT ROWID"];
export class FenceBook {
  private held: Fences | null = null;
  constructor(private s: Sql) { shape(s, "fences", [STEPS]); }
  get(): Fences { if (this.held) return this.held; const r = one<{ data: string }>(this.s, "SELECT data FROM fences"); return this.held = r ? { ...FENCE_START, ...JSON.parse(r.data) as Fences } : structuredClone(FENCE_START); }
  put(f: Fences): void { this.s.run("INSERT INTO fences (one, data) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET data = excluded.data", JSON.stringify(f)); this.held = f; }
  knows(person: string, code: string): boolean { return !!code && !!one(this.s, "SELECT 1 FROM fence_devices WHERE person = ? AND code = ? AND state = 'on'", person, code); }
  devices(): FenceDevice[] { return this.s.all<FenceDevice & Row>("SELECT code, person, device, state, at, by FROM fence_devices ORDER BY state = 'asked' DESC, at DESC LIMIT 500"); }
  /** Asked again while it waits, or after a no, nothing new begins. */
  ask(person: string, code: string, device: string, now: number): boolean { need(code, "fence_device_unknown"); return this.s.run("INSERT OR IGNORE INTO fence_devices (code, person, device, state, at) VALUES (?, ?, ?, 'asked', ?)", code, person, device.slice(0, 80), now) > 0; }
  let(person: string, code: string, device: string, by: string, now: number): void { this.s.run("INSERT INTO fence_devices (code, person, device, state, at, by) VALUES (?, ?, ?, 'on', ?, ?) ON CONFLICT (person, code) DO UPDATE SET state = 'on', at = excluded.at, by = excluded.by", code, person, device.slice(0, 80), now, by); }
  say(person: string, code: string, yes: boolean, by: string, now: number): FenceDevice { need(this.s.run("UPDATE fence_devices SET state = ?, by = ?, at = ? WHERE person = ? AND code = ?", yes ? "on" : "no", by, now, person, code), "fence_device_unknown"); return one<FenceDevice & Row>(this.s, "SELECT code, person, device, state, at, by FROM fence_devices WHERE person = ? AND code = ?", person, code)!; }
  forget(person: string, code: string): void { this.s.run("DELETE FROM fence_devices WHERE person = ? AND code = ?", person, code); }
}
