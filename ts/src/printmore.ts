/** More ways to print (blueprint 95; ts/src/driverfleet.ts is the engine they all end in): a file from the browser, by email with guests, at another
 *  site, the code on a printer, reports that come by themselves, and scans and copies. Nothing that is printed or scanned is kept here. */
import { DRIVER_FLEET } from "./driverfleet.generated.js";
import { fltMay, type FltDone, type FltJob, type FltPrinter, type FltWho, type LiveDriverFleet } from "./driverfleet.js";
import { emailCheck } from "./emailfield.js";
import { EMAIL_DOMAINS } from "./phone.generated.js";
import { sha256, shaHex } from "./sha256.js";

const PMR = DRIVER_FLEET;
export type PmKind = (typeof PMR.file.kinds)[number];
export type PmState = "queued" | "sent" | "accepted" | "confirmed" | "failed";
export interface PmGuest { email: string; host: string; until: number }
export interface PmPlan { id: string; by: string; to: string[]; every: (typeof PMR.reports.every)[number] }
export interface PmSent { id: string; plan: string; to: string; period: string; state: PmState }
export interface PmScan { id: string; by: string; team: string; pages: number; to: "email" | "files"; at: number; state: PmState }
const pmNo = <W extends "not_allowed" | "not_found" | "file" | "off" | "person" | "too_many" | "already" | "nothing">(why: W): { ok: false; why: W } => ({ ok: false, why });
/** What a file is, by its bytes: a PDF or a picture, and nothing else. */
export function pmSniff(b: Uint8Array): PmKind | null {
  const at = (i: number, s: string): boolean => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  return at(0, "%PDF-") ? "pdf" : b[0] === 0x89 && at(1, "PNG\r\n") ? "png" : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "jpeg" : at(0, "RIFF") && at(8, "WEBP") ? "webp" : null;
}
/** How many pages a PDF says it has; null when it does not say so openly, and then the person writes it. */
export function pmPages(b: Uint8Array, kind: PmKind): number | null {
  if (kind !== "pdf") return 1; const s = Array.from({ length: Math.ceil(b.length / 65536) }, (_, i) => String.fromCharCode(...b.subarray(i * 65536, (i + 1) * 65536))).join(""), one = (s.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length; if (one) return one;
  const all = [...s.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)].map((m) => Number(m[1] ?? m[2])); return all.length ? Math.max(...all) : null;
}
/** How deep a picture is for its width, in thousandths, read from its bytes; 0 when it cannot be read. */
export function pmDeep(b: Uint8Array): number {
  const n = (i: number, k: number): number => Array.from(b.subarray(i, i + k)).reduce((a, x) => a * 256 + x, 0), r = (w: number, h: number): number => (w > 0 && h > 0 ? Math.round((h * 1000) / w) : 0), kind = pmSniff(b); if (kind === "png") return r(n(16, 4), n(20, 4)); if (kind !== "jpeg") return 0;
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + n(i + 2, 2)) { const m = b[i + 1]!; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return r(n(i + 7, 2), n(i + 5, 2)); } return 0;
}
/** The week or the month before a moment: a report is always about a time that is over. */
export function pmBefore(at: number, every: PmPlan["every"]): string {
  const d = new Date(at * 1000); if (every === "month") return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const day = (d.getUTCDay() + 6) % 7; return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day - 7)).toISOString().slice(0, 10);
}
export class LivePrintMore {
  /** Printing by email is off until the owner or a manager switches it on. */
  mailOn = false; refused = 0; guests: PmGuest[] = []; plans: PmPlan[] = []; sent: PmSent[] = []; scans: PmScan[] = []; private n = 0;
  constructor(private readonly F: LiveDriverFleet, private readonly mark: (n: number) => string = (n) => shaHex(crypto.getRandomValues(new Uint8Array(32))).slice(0, n)) {}

  // ---- a file, here or at another site
  print(w: FltWho, b: Uint8Array, o: { pages?: number | null; copies: number; color: boolean; both: boolean; wait: boolean; site: string; printer: string; guest?: string }): FltDone<{ job: FltJob }> {
    const kind = pmSniff(b); if (!kind || b.length > PMR.file.bytes_max) return pmNo("file"); const pages = o.pages ?? pmPages(b, kind); if (!pages) return pmNo("too_many"); const p = o.printer ? this.F.get(o.printer) : undefined; if (o.printer && !p) return pmNo("not_found");
    return this.F.print({ key: `file${++this.n}:${shaHex(sha256(b)).slice(0, 12)}`, by: w.id, team: w.team, site: p?.site ?? o.site, place: w.place, role: p?.role ?? "office_printer", doc: o.wait ? "other" : "report", pages, copies: o.copies, color: o.color, both: o.both, data: b, source: "lynkomni", ...(p ? { want: p.id } : {}), ...(o.guest ? { guest: o.guest } : {}) });
  }
  sites(): string[] { return [...new Set(this.F.printers.map((p) => p.site))].sort(); }

  // ---- by email
  switchMail(on: boolean, role: string): FltDone { if (!fltMay(role)) return pmNo("not_allowed"); this.mailOn = on; if (!on) this.guests = []; return { ok: true }; }
  invite(w: FltWho, email: string, days: number): FltDone {
    const e = email.trim().toLowerCase(); if (!this.mailOn) return pmNo("off"); if (emailCheck(EMAIL_DOMAINS, e).state !== "ok") return pmNo("person"); if (!(PMR.mail.guest_days as readonly number[]).includes(days)) return pmNo("too_many"); const l = this.invited(); if (l.some((g) => g.email === e)) return pmNo("already"); if (l.filter((g) => g.host === w.id).length >= PMR.mail.guests_max) return pmNo("too_many");
    this.guests = [...l, { email: e, host: w.id, until: this.F.time() + days * 86400 }]; return { ok: true };
  }
  /** Guests whose time has not ended; a person sees those they invited, an owner or a manager every one. */
  invited(who = "", role = ""): PmGuest[] { return this.guests.filter((g) => g.until > this.F.time() && (!who || g.host === who || fltMay(role))); }
  uninvite(email: string, who: string, role: string): FltDone { const g = this.invited(who, role).find((x) => x.email === email); if (!g) return pmNo("not_found"); this.guests = this.guests.filter((x) => x !== g); return { ok: true }; }
  /** An email came. `person` is who has confirmed this address in the business; a guest's paper waits for who invited them. Anything else is refused and only counted. */
  arrived(from: string, files: readonly Uint8Array[], person: (email: string) => FltWho | null): { papers: FltJob[]; refused: number } {
    const e = from.trim().toLowerCase(), g = this.invited().find((x) => x.email === e), w = this.mailOn ? person(e) ?? (g ? { id: g.host, team: "", place: "", site: this.sites()[0] ?? "" } : null) : null, out: FltJob[] = [];
    if (!w || files.length > PMR.mail.files_max) { this.refused++; return { papers: [], refused: files.length }; }
    for (const b of files) { const r = this.print(w, b, { copies: 1, color: false, both: true, wait: true, site: w.site, printer: "", ...(w && g && !person(e) ? { guest: e } : {}), pages: pmSniff(b) === "pdf" ? pmPages(b, "pdf") ?? 1 : 1 }); if (r.ok) out.push(r.job); } return { papers: out, refused: files.length - out.length };
  }

  // ---- the code on a printer
  code(id: string): string { const p = this.F.get(id); if (!p) return ""; return (p.code ??= this.mark(PMR.code_chars)); }
  /** What the phone opened: the printer with this code, when the person may use it. */
  opened(code: string): FltPrinter | null { return code ? this.F.printers.find((p) => p.code === code) ?? null : null; }

  // ---- reports by themselves
  plan(who: string, role: string, to: readonly string[], every: PmPlan["every"]): FltDone { const l = [...new Set(to.map((x) => x.trim().replace(/^@/, "").toLowerCase()).filter(Boolean))]; if (!fltMay(role)) return pmNo("not_allowed"); if (!l.length || l.length > PMR.reports.people_max || l.some((x) => !/^(?!\.)(?!.*\.\.)[a-z0-9._]{3,30}(?<!\.)$/.test(x))) return pmNo("person"); this.plans.push({ id: `rp${++this.n}`, by: who, to: l, every }); return { ok: true }; }
  unplan(id: string, role: string): FltDone { if (!fltMay(role)) return pmNo("not_allowed"); if (!this.plans.some((p) => p.id === id)) return pmNo("not_found"); this.plans = this.plans.filter((p) => p.id !== id); return { ok: true }; }
  /** What is due: once for each person and period, only to who may see the figures now, and never for a time without printing. */
  due(may: (person: string) => boolean): PmSent[] {
    const out: PmSent[] = []; for (const p of this.plans) { const period = pmBefore(this.F.time(), p.every), from = Date.parse(`${period}${p.every === "month" ? "-01" : ""}T00:00:00Z`) / 1000, d = new Date(from * 1000), end = p.every === "week" ? from + 7 * 86400 : Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000;
      if (!this.F.jobs.some((j) => j.state === "confirmed" && j.ended! >= from && j.ended! < end)) continue; for (const to of p.to) if (may(to) && !this.sent.some((s) => s.plan === p.id && s.to === to && s.period === period)) { const s: PmSent = { id: `rs${++this.n}`, plan: p.id, to, period, state: "queued" }; this.sent.push(s); out.push(s); } } return out;
  }

  // ---- scans and copies
  /** A copy is a paper like any other: it counts against the limits. */
  copy(w: FltWho, pages: number, copies: number, printer: string): FltDone<{ job: FltJob }> { const p = this.F.get(printer); if (!p) return pmNo("not_found"); return this.F.print({ key: `copy${++this.n}`, by: w.id, team: w.team, site: p.site, place: p.place, role: p.role, doc: "report", pages, copies, color: false, data: new Uint8Array([1]), source: "lynkomni", want: p.id }); }
  scan(w: FltWho, pages: number, to: PmScan["to"], online: boolean): FltDone<{ scan: PmScan }> { if (!Number.isInteger(pages) || pages < 1 || pages > PMR.scan.pages_max) return pmNo("too_many"); const scan: PmScan = { id: `sc${++this.n}`, by: w.id, team: w.team, pages, to, at: this.F.time(), state: online ? "sent" : "queued" }; this.scans.push(scan); return { ok: true, scan }; }
  /** Only the cloud says what became of it. */
  cloud(id: string, state: "accepted" | "confirmed" | "failed"): void { const s = [...this.scans, ...this.sent].find((x) => x.id === id); if (s && s.state !== "confirmed" && s.state !== "failed" && !(state === "accepted" && s.state === "accepted")) s.state = state; }
  /** Pages scanned in a month, for the whole business only. */
  scanned(month: string): number { return this.scans.filter((s) => s.state !== "failed" && new Date(s.at * 1000).toISOString().slice(0, 7) === month).reduce((a, s) => a + s.pages, 0); }
}
