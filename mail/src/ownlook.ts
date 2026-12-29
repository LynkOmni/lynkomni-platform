/** The company look: a client's own logo, light and dark, and a web address of their own (mail.their-company.example) on which their people sign in and their customers open links. Only the sold app has it. */
import { asciiDomain } from "./address.js"; import type { Picture } from "./picture.js"; import { one, type Sql } from "./store.js"; import type { Dns } from "./dns.js"; import { MailError } from "./wrong.js";
const need = (ok: unknown, code: string, detail = ""): void => { if (!ok) throw new MailError(code, detail); };

export const LOOK_STEP = ["CREATE TABLE own_logo (mode TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL)", "CREATE TABLE own_host (one INTEGER PRIMARY KEY CHECK (one = 1), host TEXT NOT NULL, state TEXT NOT NULL, asked INTEGER NOT NULL, looked INTEGER NOT NULL DEFAULT 0)", "CREATE TABLE own_name (one INTEGER PRIMARY KEY CHECK (one = 1), name TEXT NOT NULL)"];
/** LynkOmni's rules for a logo (catalog/branding.v1.json), checked by a test. */
export const LOGO = { small: 64, large: 2048, wide: 4, bytes: 262_144 } as const;
export type Mode = "light" | "dark"; export type Logo = Record<Mode, string>;
/** record: the line at the domain is missing or points elsewhere. lock: the line is right, its locked line (certificate) is being made. on: people can open it. */
export type HostState = "record" | "lock" | "on"; export interface OwnHost { host: string; state: HostState; asked: number; looked: number }
/** Everything that is wrong with a logo at once, so nobody comes back three times. */
export function logoWrong(p: Picture): string[] { const l: string[] = [], a = Math.max(p.width, p.height), b = Math.min(p.width, p.height); if (p.type === "image/gif" || p.moving) l.push("kind"); if (b < LOGO.small) l.push("small"); if (a > LOGO.large) l.push("large"); if (a > b * LOGO.wide) l.push("wide"); if (p.bytes.length > LOGO.bytes) l.push("heavy"); return l; }

export class OwnLook {
  constructor(private s: Sql) {}
  setLogo(mode: Mode, p: Picture | null): void {
    if (!p) { this.s.run("DELETE FROM own_logo WHERE mode = ?", mode); if (mode === "light") this.s.run("DELETE FROM own_logo"); return; } const wrong = logoWrong(p); need(!wrong.length, "logo_wrong", wrong.join(" ")); need(mode === "light" || one(this.s, "SELECT 1 FROM own_logo WHERE mode = 'light'"), "logo_first");
    let t = ""; for (let i = 0; i < p.bytes.length; i += 8192) t += String.fromCharCode(...p.bytes.subarray(i, i + 8192)); this.s.run("INSERT INTO own_logo (mode, type, data) VALUES (?, ?, ?) ON CONFLICT (mode) DO UPDATE SET type = excluded.type, data = excluded.data", mode, p.type, btoa(t));
  }
  /** Without a dark one the light one stands in; the screens then put it on a light ground, so it can always be read. */
  logo(): (Logo & { both: boolean }) | null { const m = new Map(this.s.all<{ mode: Mode; type: string; data: string }>("SELECT * FROM own_logo").map((r) => [r.mode, `data:${r.type};base64,${r.data}`])), light = m.get("light"); return light ? { light, dark: m.get("dark") ?? light, both: m.has("dark") } : null; }

  /** How the company is called beside or instead of its logo. */
  name(): string { return one<{ name: string }>(this.s, "SELECT name FROM own_name")?.name ?? ""; }
  setName(text: string): void { const n = text.replace(/\s+/g, " ").trim(); need(n && n.length <= 80, "name_missing"); this.s.run("INSERT INTO own_name (one, name) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET name = excluded.name", n); }

  host(): OwnHost | null { return one<OwnHost>(this.s, "SELECT host, state, asked, looked FROM own_host") ?? null; }
  /** `ours` are the company's proven domains: only a name below one of them can be asked for, so nobody opens our sign-in under a stranger's name. */
  askHost(text: string, ours: string[], now: number): string {
    const h = asciiDomain(text.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/\.$/, "")); need(h.length <= 253 && /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(h), "host_wrong", text.trim().slice(0, 100)); need(!ours.includes(h), "host_top", h); need(ours.some((d) => h.endsWith(`.${d}`)), "host_not_yours", h);
    if (this.host()?.host !== h) this.s.run("INSERT INTO own_host (one, host, state, asked) VALUES (1, ?, 'record', ?) ON CONFLICT (one) DO UPDATE SET host = excluded.host, state = 'record', asked = excluded.asked, looked = 0", h, now); return h;
  }
  hostSays(host: string, state: HostState, now: number): void { this.s.run("UPDATE own_host SET state = ?, looked = ? WHERE host = ?", state, now, host); }
  dropHost(): string { const h = this.host()?.host ?? ""; this.s.run("DELETE FROM own_host"); return h; }
  /** The company gives up a domain: an address below it goes too. */
  below(domain: string): string { const h = this.host()?.host ?? ""; return h.endsWith(`.${asciiDomain(domain)}`) ? this.dropHost() : ""; }
}

/** Where the links of a company lead: to its own web address when it is open, otherwise to the app's. */
export async function siteOf(w: { site?: string; company(id: string): { webHost(): OwnHost | null | Promise<OwnHost | null> } }, company: string, may: boolean): Promise<string> { const h = may ? await w.company(company).webHost() : null; return h?.state === "on" ? `https://${h.host}` : w.site ?? ""; }

/** What stands at the domain, and what the machine in front says about its locked line. */
export interface Places { /** Where the client's line (CNAME) has to point. */ target: string; /** Asks for a locked line under this name, or how far it is. */ ready(host: string): Promise<boolean>; /** The name is given back. */ gone(host: string): Promise<void> }
export async function lookHost(host: string, p: Places, points: (name: string) => Promise<string[]>): Promise<HostState> { const l = (await points(host)).map((x) => x.toLowerCase().replace(/\.$/, "")); return !l.includes(p.target.toLowerCase()) ? "record" : await p.ready(host) ? "on" : "lock"; }
/** What the look at an address needs to know of the house. */
export interface Around { w: { places?: Places; dns: Dns; registry(): { takeHost(host: string, company: string): void | Promise<void> } }; co: { webHost(): OwnHost | null | Promise<OwnHost | null>; hostSays(host: string, state: HostState, now: number): void | Promise<void> }; now: number }
const POINTS = 12 * 3_600_000;
/** Asks the domain's records and the locked line again. Nobody gets the address before both are right, and it is closed at once when they no longer are. */
export async function lookAgain(k: Around, company: string): Promise<HostState | null> {
  const h = await k.co.webHost(), p = k.w.places; if (!h || !p) return null; const state = await lookHost(h.host, p, (n) => k.w.dns.cname?.(n) ?? Promise.resolve([])); if (state !== "record") await k.w.registry().takeHost(h.host, company); await k.co.hostSays(h.host, state, k.now); return state;
}
/** Twice a day, when somebody of the company opens the app: a line that was taken away is noticed before its links lead nowhere. A question without an answer changes nothing. */
export async function lookNow(k: Around, company: string): Promise<void> { const h = await k.co.webHost(); if (h && k.now - h.looked > POINTS) await lookAgain(k, company).catch(() => null); }
