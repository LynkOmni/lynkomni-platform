/** Signing through LynkFiles (enterprise step 3b; catalog/requirements.v1.json CPQ-003 signature part; rules in catalog/files.v1.json
 *  signing and catalog/o2c.v1.json signature). LynkFiles owns signature requests; LynkInv's quotes ask for them through this engine.
 *  Each request carries the fingerprint of the exact version to be signed; a signer signs only after seeing that version, and a
 *  signature on any other fingerprint is refused. A simple signature is recorded when the signer signs; an identity-checked one waits
 *  for the licensed identity partner, whose answer only the cloud writes (partnerAnswer). States come from files.ts. */
import { FILES } from "./files.generated.js";
import { nextSigners, signRequestState } from "./files.js";
import type { FilesRegister } from "./files.js";
import { O2C } from "./o2c.generated.js";

const SG_F = FILES as unknown as FilesRegister;
export type SignLevel = typeof O2C.signature.levels[number];
export interface SignRes { ok: boolean; why?: string; id?: string }
export interface SignRequest {
  id: string; doc: string; version: number; hash: string; level: SignLevel; order: string; signers: string[];
  seen: Record<string, string>; signed: string[]; waiting: string[]; declined: string[]; cancelled: boolean; created: string; until: string;
  history: { at: string; who: string; what: "sent" | "seen" | "signed" | "waiting" | "partner_yes" | "partner_no" | "declined" | "cancelled" }[];
}
const sgAdd = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export class LiveSign {
  requests: SignRequest[] = []; private n = 0;
  constructor(private today: () => string) {}
  req = (id: string): SignRequest | undefined => this.requests.find((r) => r.id === id);
  /** Still waiting for someone: neither finished, refused, ended nor cancelled. */
  open(r: SignRequest): boolean { return ["sent", "partly_signed"].includes(this.state(r)); }
  /** The day the last signature counted (a partner's yes for an identity-checked one), or null before that. */
  signedOn(id: string): string | null { const r = this.req(id); return r && this.state(r) === "completed" ? r.history.filter((h) => h.what === "signed" || h.what === "partner_yes").at(-1)?.at ?? null : null; }
  state(r: SignRequest): string { return signRequestState(r.signers, r.signed, r.declined, this.today() > r.until, r.cancelled); }
  /** Who may sign now (in order: only the first who has not signed; together: everyone left). */
  next(r: SignRequest): string[] { return ["completed", "declined", "expired", "cancelled"].includes(this.state(r)) ? [] : nextSigners(SG_F, r.order, r.signers, [...r.signed, ...r.waiting], r.declined); }
  request(o: { doc: string; version: number; hash: string; signers: string[]; level: SignLevel; order?: string; by: string }): SignRes {
    const signers = o.signers.map((s) => s.trim()).filter(Boolean), order = o.order ?? "in_order";
    if (!signers.length || signers.length > SG_F.signing.max_signers || new Set(signers.map((s) => s.toLowerCase())).size !== signers.length) return { ok: false, why: "sg_why_signers" };
    if (!(O2C.signature.levels as readonly string[]).includes(o.level) || !SG_F.signing.orders.includes(order)) return { ok: false, why: "sg_why_level" };
    if (!/^[0-9a-f]{64}$/.test(o.hash)) return { ok: false, why: "sg_why_changed" };
    const id = `SG-${++this.n}`, day = this.today();
    this.requests.push({ id, doc: o.doc, version: o.version, hash: o.hash, level: o.level, order, signers, seen: {}, signed: [], waiting: [], declined: [], cancelled: false, created: day, until: sgAdd(day, SG_F.signing.link_days), history: [{ at: day, who: o.by, what: "sent" }] });
    return { ok: true, id };
  }
  /** A signer opens the document: the fingerprint of what they saw is kept. */
  see(id: string, signer: string, hash: string): SignRes {
    const r = this.req(id);
    if (!r || !this.next(r).includes(signer)) return { ok: false, why: "sg_why_not_yours" };
    r.seen[signer] = hash; r.history.push({ at: this.today(), who: signer, what: "seen" });
    return { ok: true, id };
  }
  /** A signature on the version the signer saw; refused when that is not the version asked for. */
  sign(id: string, signer: string, hash: string): SignRes {
    const r = this.req(id);
    if (!r || !this.next(r).includes(signer)) return { ok: false, why: "sg_why_not_yours" };
    if (r.seen[signer] !== hash) return { ok: false, why: "sg_why_not_seen" };
    if (hash !== r.hash) return { ok: false, why: "sg_why_changed" };
    if (r.level === "simple") { r.signed.push(signer); r.history.push({ at: this.today(), who: signer, what: "signed" }); }
    else { r.waiting.push(signer); r.history.push({ at: this.today(), who: signer, what: "waiting" }); }
    return { ok: true, id };
  }
  /** The identity partner's answer for one signer (cloud only): yes makes the signature count; no takes it back. An answer that comes
   *  after the request was refused, cancelled or ended changes nothing. */
  partnerAnswer(id: string, signer: string, yes: boolean): SignRes {
    const r = this.req(id);
    if (!r || !r.waiting.includes(signer) || !this.open(r)) return { ok: false, why: "sg_why_not_waiting" };
    r.waiting = r.waiting.filter((s) => s !== signer);
    if (yes) r.signed.push(signer);
    r.history.push({ at: this.today(), who: signer, what: yes ? "partner_yes" : "partner_no" });
    return { ok: true, id };
  }
  decline(id: string, signer: string): SignRes {
    const r = this.req(id);
    if (!r || !this.next(r).includes(signer)) return { ok: false, why: "sg_why_not_yours" };
    r.declined.push(signer); r.history.push({ at: this.today(), who: signer, what: "declined" });
    return { ok: true, id };
  }
  cancel(id: string, by: string): SignRes {
    const r = this.req(id);
    if (!r || !this.open(r)) return { ok: false, why: "sg_why_not_waiting" };
    r.cancelled = true; r.history.push({ at: this.today(), who: by, what: "cancelled" });
    return { ok: true, id };
  }
  /** Signed in full on this fingerprint. */
  complete(id: string, hash: string): boolean { const r = this.req(id); return !!r && r.hash === hash && this.state(r) === "completed"; }

  toJSON(): unknown { return { requests: this.requests, n: this.n }; }
  load(o: { requests?: SignRequest[]; n?: number }): void { this.requests = o.requests ?? []; this.n = o.n ?? this.requests.length; }
}
