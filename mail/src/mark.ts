/** The company's logo beside its emails in other mail services (BIMI): the drawing, the paid certificate that belongs to it, the line at the domain, and who shows it today. The files lie at an address of ours that never changes, so the line at the domain is written once. */
import { type Sql, one } from "./store.js"; import { asciiDomain } from "./address.js"; import { drawing, harmless, type Shown, type Wrong } from "./drawing.js"; import { MailError } from "./wrong.js"; import type { Live } from "./shield.js"; import { NotNow, type Dns } from "./dns.js";
const need = (ok: unknown, code: string, detail = ""): void => { if (!ok) throw new MailError(code, detail); };
const DAY = 86_400_000;

// ---- the certificate
export interface Paper { /** The drawing sealed into it, letter for letter. */ svg: string; names: string[]; from: number; until: number; /** A registered trademark stands behind it: Gmail then adds a tick, and Apple Mail shows the logo. */ tick: boolean; maker: string; /** The certificate and those above it, in their order, and nothing else of the file. */ pem: string }
interface Part { tag: number; at: number; end: number; whole: Uint8Array }
const bytesOf = (b64: string): Uint8Array => Uint8Array.from(atob(b64.replace(/[^A-Za-z0-9+/=]/g, "")), (c) => c.charCodeAt(0)), latin = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
function parts(b: Uint8Array, at = 0, end = b.length): Part[] {
  const out: Part[] = []; let i = at; while (i + 2 <= end) { const from = i, tag = b[i]!; let n = b[i + 1]!; i += 2; if (n & 0x80) { const k = n & 0x7f; need(k > 0 && k < 4 && i + k <= end, "paper_kind"); n = 0; for (let j = 0; j < k; j++) n = n * 256 + b[i++]!; } need(i + n <= end && out.length < 500, "paper_kind"); out.push({ tag, at: i, end: i + n, whole: b.subarray(from, i + n) }); i += n; } return out;
}
const time = (s: string, long: boolean): number => { const m = (long ? /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?Z$/ : /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?Z$/).exec(s); if (!m) return NaN; const y = Number(m[1]); return Date.UTC(long ? y : y < 50 ? 2000 + y : 1900 + y, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)); };
const SAN = "551d11", USE = "551d25", LOGO = "2b0601050507010c", BRAND = "2b0601050507031f", /** Where the makers of such certificates write what kind of mark it is. */ MARKS = "2b06010401839e5f", hex = (b: Uint8Array): string => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
interface One { der: Uint8Array; issuer: string; subject: string; kind: string; maker: string; from: number; until: number; names: string[]; brand: boolean; logo: string }
function readOne(der: Uint8Array): One {
  const [cert] = parts(der), top = cert ? parts(der, cert.at, cert.end) : []; need(top[0]?.tag === 0x30, "paper_kind"); let t = parts(der, top[0]!.at, top[0]!.end); if (t[0]?.tag === 0xa0) t = t.slice(1); const [, , issuer, valid, subject] = t; need(issuer && valid && subject, "paper_kind"); const when = parts(der, valid!.at, valid!.end).map((x) => time(latin(der.subarray(x.at, x.end)), x.tag === 0x18)); need(when.length === 2 && !when.some(isNaN), "paper_kind");
  const o: One = { der: cert!.whole, issuer: hex(issuer!.whole), subject: hex(subject!.whole), kind: "", maker: "", from: when[0]!, until: when[1]!, names: [], brand: false, logo: "" };
  const about = (n: Part): [string, string][] => parts(der, n.at, n.end).flatMap((set) => parts(der, set.at, set.end)).map((pair) => parts(der, pair.at, pair.end)).filter((x) => x.length === 2).map(([k, v]) => [hex(der.subarray(k!.at, k!.end)), new TextDecoder().decode(der.subarray(v!.at, v!.end))]); o.maker = about(issuer!).find(([k]) => k === "55040a")?.[1].slice(0, 100) ?? ""; o.kind = about(subject!).filter(([k]) => k.startsWith(MARKS)).map(([, v]) => v).join(" ");
  const ext = t.find((x) => x.tag === 0xa3), list = ext ? parts(der, ext.at, ext.end)[0] : undefined; for (const e of list ? parts(der, list.at, list.end) : []) {
    const f = parts(der, e.at, e.end), id = f[0] ? hex(der.subarray(f[0].at, f[0].end)) : "", v = f.at(-1)!; if (id === SAN) for (const s of parts(der, v.at, v.end)) for (const x of parts(der, s.at, s.end)) if (x.tag === 0x82) o.names.push(latin(der.subarray(x.at, x.end)).toLowerCase()); if (id === USE) o.brand = hex(der.subarray(v.at, v.end)).includes(BRAND); if (id === LOGO) o.logo = /data:image\/svg\+xml[^,]{0,60};base64,([A-Za-z0-9+/=]+)/.exec(latin(der.subarray(v.at, v.end)))?.[1] ?? "";
  }
  return o;
}
async function unpacked(b: Uint8Array): Promise<string> {
  if (b[0] !== 0x1f || b[1] !== 0x8b) return new TextDecoder().decode(b); const r = new Blob([b as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(), had: Uint8Array[] = []; let n = 0; try { for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > 200_000) { await r.cancel(); throw new MailError("paper_kind"); } had.push(value); } } catch { throw new MailError("paper_kind"); } return new TextDecoder().decode(await new Blob(had as Uint8Array<ArrayBuffer>[]).arrayBuffer());
}
const covers = (names: string[], domain: string): boolean => names.some((n) => domain === n || domain.endsWith(`.${n}`) || n.endsWith(`._bimi.${domain}`));
const block = (der: Uint8Array): string => `-----BEGIN CERTIFICATE-----\n${btoa(latin(der)).match(/.{1,64}/g)!.join("\n")}\n-----END CERTIFICATE-----\n`;
/** Reads what the certificate company sent. Whether a mail service trusts that company is the service's own judgement; here is checked everything that makes one refuse it. */
export async function readPaper(b: Uint8Array, domain: string, now: number): Promise<Paper> {
  const text = latin(b), found = [...text.matchAll(/-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g)].slice(0, 10).map((m) => m[1]!); need(found.length || b[0] === 0x30, "paper_kind"); let all: One[]; try { all = found.length ? found.map((x) => readOne(bytesOf(x))) : [readOne(b)]; } catch { throw new MailError("paper_kind"); }
  const mine = all.find((x) => x.logo); need(mine, all.some((x) => x.brand) ? "paper_empty" : "paper_other"); const p = mine!, svg = await unpacked(bytesOf(p.logo)); need(harmless(svg), "paper_logo"); need(covers(p.names, domain), "paper_domain", p.names.slice(0, 5).join(", ")); need(p.until > now, "paper_ended", String(p.until)); need(p.from < now + DAY, "paper_early", String(p.from));
  const line = [p]; for (let x: One | undefined = p; x && x.issuer !== x.subject && line.length < 6;) { x = all.find((y) => y.subject === line.at(-1)!.issuer && !line.includes(y)); if (x) line.push(x); } need(line.length > 1, "paper_alone");
  return { svg, names: p.names, from: p.from, until: p.until, tick: /Registered Mark|Government Mark/i.test(p.kind) && !/Modified/i.test(p.kind), maker: p.maker, pem: line.map((x) => block(x.der)).join("") };
}

// ---- what is kept
export const MARK_STEP = ["CREATE TABLE marks (domain TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, file TEXT NOT NULL, ground TEXT NOT NULL, room INTEGER NOT NULL, svg TEXT NOT NULL, at INTEGER NOT NULL, pem TEXT NOT NULL DEFAULT '', until INTEGER NOT NULL DEFAULT 0, tick INTEGER NOT NULL DEFAULT 0, maker TEXT NOT NULL DEFAULT '', told INTEGER NOT NULL DEFAULT 0)"];
export interface Mark { domain: string; /** The name of its files on the web. */ id: string; /** The drawing as it was sent up; empty when it came with the certificate. */ file: string; ground: string; room: number; svg: string; at: number; pem: string; until: number; tick: number; maker: string }
export class Marks {
  constructor(private s: Sql) {}
  of(domain: string): Mark | null { return one<Mark>(this.s, "SELECT domain, id, file, ground, room, svg, at, pem, until, tick, maker FROM marks WHERE domain = ?", asciiDomain(domain)) ?? null; }
  /** The files keep their address when the logo changes, so nobody has to touch the domain again. */
  private put(domain: string, id: string, x: { file: string; look: Shown; svg: string; paper?: Paper | undefined }, now: number): void {
    const d = asciiDomain(domain), p = x.paper; this.s.run("INSERT INTO marks (domain, id, file, ground, room, svg, at, pem, until, tick, maker) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (domain) DO UPDATE SET file = excluded.file, ground = excluded.ground, room = excluded.room, svg = excluded.svg, at = excluded.at, pem = excluded.pem, until = excluded.until, tick = excluded.tick, maker = excluded.maker, told = 0", d, id, x.file, x.look.ground, x.look.room, x.svg, now, p?.pem ?? "", p?.until ?? 0, p?.tick ? 1 : 0, p?.maker ?? "");
  }
  /** A drawing of their own. A certificate belongs to one drawing alone, so with another one it no longer counts. */
  draw(domain: string, id: string, file: string | null, title: string, look: Shown, now: number): void { const had = this.of(domain), text = file ?? had?.file ?? ""; need(text, "mark_first"); need(file !== null || !had!.pem, "mark_sealed"); const e = drawing(text, title, look); need(!e.wrong.length, "mark_wrong", e.wrong.join(" ")); this.put(domain, had?.id ?? id, { file: text, look, svg: e.svg }, now); }
  seal(domain: string, id: string, paper: Paper, now: number): void { const had = this.of(domain); this.put(domain, had?.id ?? id, { file: had?.file ?? "", look: { ground: had?.ground ?? "", room: had?.room ?? 0 }, svg: paper.svg, paper }, now); }
  /** Without the certificate their own drawing comes back, if there was one. */
  unseal(domain: string, title: string, now: number): string { const m = this.of(domain); if (!m?.pem) return ""; if (!m.file) return this.drop(domain); this.put(domain, m.id, { file: m.file, look: m, svg: drawing(m.file, title, m).svg }, now); return ""; }
  drop(domain: string): string { const m = this.of(domain); if (m) this.s.run("DELETE FROM marks WHERE domain = ?", m.domain); return m?.id ?? ""; }
  /** Certificates that end soon, each told a month before, a week before and on its last day. */
  ending(now: number): { domain: string; until: number }[] {
    const out: { domain: string; until: number }[] = []; for (const m of this.s.all<{ domain: string; until: number; told: number }>("SELECT domain, until, told FROM marks WHERE pem != '' AND until < ?", now + 30 * DAY)) { const left = m.until - now, step = left < DAY ? 3 : left < 7 * DAY ? 2 : 1; if (m.told >= step) continue; this.s.run("UPDATE marks SET told = ? WHERE domain = ?", step, m.domain); out.push({ domain: m.domain, until: m.until }); } return out;
  }
}

// ---- how it stands
export interface MarkLine { name: string; value: string; state: "right" | "missing" | "other" | "several" | "unknown"; seen: string[] }
/** The line at the domain. An address of theirs that leads elsewhere is not ours to judge, so it only counts as another one. */
export async function markLine(dns: Dns, domain: string, site: string, m: Mark | null): Promise<MarkLine> {
  const name = `default._bimi.${asciiDomain(domain)}`, at = m ? `${site}/logo/${m.id}` : "", value = m ? `v=BIMI1; l=${at}.svg;${m.pem ? ` a=${at}.pem;` : ""}` : ""; let t: string[]; try { t = (await dns.txt(name)).filter((x) => /^\s*v\s*=\s*BIMI1\b/i.test(x)); } catch (e) { if (e instanceof NotNow) return { name, value, state: "unknown", seen: [] }; throw e; }
  const tight = (s: string): string => s.replace(/\s+/g, "").replace(/;+$/, "").replace(/;a=$/, ""); return { name, value, state: !t.length ? "missing" : t.length > 1 ? "several" : m && tight(t[0]!) === tight(value) ? "right" : "other", seen: t };
}
/** Which mail services show it, and what each still waits for. */
export type Shows = { who: "open" | "gmail" | "apple" | "outlook"; state: "yes" | "guard" | "logo" | "line" | "paper" | "trade" | "never" };
export function shownBy(live: Live, m: Mark | null, line: MarkLine, now: number): Shows[] {
  const base = live.policy === "none" ? "guard" : !m ? "logo" : line.state !== "right" ? "line" : "yes", /** The line still leads to the logo, only the certificate is not in it yet. */ half = base === "line" && !!m && line.state === "other" && line.seen[0]!.includes(`/logo/${m.id}.svg`), paper = !!m?.pem && m.until > now, or = (x: Shows["state"], ok: boolean): Shows["state"] => base !== "yes" ? base : ok ? "yes" : x;
  return [{ who: "open", state: half ? "yes" : base }, { who: "gmail", state: or("paper", paper) }, { who: "apple", state: or(paper ? "trade" : "paper", paper && !!m!.tick) }, { who: "outlook", state: "never" }];
}
export type { Wrong };
