/** The device's side of the one door to the cloud (MED, blueprint section 121; services/health_door.py is the other side). It takes the
 *  place of the stand-ins of medcloud.ts, medtodo.ts and medlinks.ts on a real device. The device's own key signs every request over its
 *  address, its time, a number used once and the fingerprint of its body; the private half never leaves the device. A session that ended
 *  is opened again by itself, and a device whose clock is wrong takes the cloud's time for its signatures. */
import type { MedWrong } from "./medmine.js";
import type { MedAnswer, MedCoverState } from "./medlink.js";
import type { MedOp } from "./medcare.js";
import type { MedAside, MedCardFacts, MedDeskDoor, MedElsewhere, MedNamesDoor } from "./medcloud.js";
import type { MedDevice, MedDevicesDoor } from "./meddevices.js";
import type { MedBooked, MedDayDoor } from "./meddayview.js";
import type { MedStaffDoor, MedStaffRow } from "./medstaff.js";
import type { MedLinkKind, MedLinksDoor, MedLinksPage } from "./medlinks.js";
import type { MedDetails, MedDetailsDoor } from "./medchart.js";
import type { MedTask, MedTodoDoor } from "./medtodo.js";

export interface MedDoorKey { pub: string; sign: (text: string) => Promise<string> }
/** Carries one request and brings back what the cloud said; it throws when there is no internet. */
export type MedDoorWire = (what: string, body: string, proof: { token: string; ts: number; nonce: string; sig: string } | null) => Promise<{ status: number; answer: { ok?: unknown; why?: string; now?: number } }>;

const mdHex = (b: Uint8Array): string => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const mdHash = async (text: string): Promise<string> => mdHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
/** The same text on both sides: the fields in alphabetical order, without spaces. */
export const medDoorText = (o: Record<string, string | number>): string => `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${JSON.stringify(o[k])}`).join(",")}}`;
export const medDoorAddress = async (what: string, body: string): Promise<string> => `/health/door/${what}?body=${await mdHash(body)}`;
/** A key of the device itself; on a phone or tablet it lives in the secure hardware and cannot be taken out. */
export async function medDoorKey(): Promise<MedDoorKey> {
  const k = (await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"])) as CryptoKeyPair;
  return { pub: mdHex(new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey))), sign: async (text) => mdHex(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, k.privateKey, new TextEncoder().encode(text)))) };
}
/** A device joins its place with the code the owner or clinical lead made. The answer is kept beside the key. */
export async function medDoorJoin(wire: MedDoorWire, key: MedDoorKey, code: string): Promise<{ device: string; code: string; kind: string }> {
  const sig = await key.sign(medDoorText({ what: "join", code })), r = await wire("join", JSON.stringify({ code, key: key.pub, sig }), null);
  if (r.status !== 200) throw new Error(r.answer.why ?? "offline"); return r.answer.ok as { device: string; code: string; kind: string };
}

abstract class MedDoorBase {
  private token = "";
  private ahead = 0;
  private opening: Promise<void> | null = null;
  /** ended: the owner took this device out of the place; the screen says so and asks no more. */
  constructor(protected readonly key: MedDoorKey, private readonly wire: MedDoorWire, private readonly now: () => number, private readonly ended: () => void = () => undefined) {}
  /** What opens a session: a place's device shows its key, a person's phone its key and that the person is signed in. */
  protected abstract greet(ts: number, nonce: string): Promise<{ what: string; body: Record<string, unknown> }>;
  private nonce(): string { return mdHex(crypto.getRandomValues(new Uint8Array(12))); }
  private time(): number { return Math.floor(this.now() / 1000) + this.ahead; }
  private clock(now: number | undefined): void { if (typeof now === "number") this.ahead = now - Math.floor(this.now() / 1000); }
  private hello(): Promise<void> { return (this.opening ??= this.open().finally(() => { this.opening = null; })); }
  private async open(): Promise<void> {
    for (let again = true; ; again = false) {
      const ts = this.time(), nonce = this.nonce(), g = await this.greet(ts, nonce), r = await this.wire(g.what, JSON.stringify(g.body), null);
      if (r.status === 200) { this.token = (r.answer.ok as { token: string }).token; return; }
      if (again && r.answer.why === "proof_too_old") { this.clock(r.answer.now); continue; }
      if (r.answer.why === "device" || r.answer.why === "signed_out") this.ended(); throw new Error(r.answer.why ?? "offline");
    }
  }
  protected async ask<T>(what: string, d: Record<string, unknown> = {}): Promise<T> {
    const body = JSON.stringify(d);
    for (let again = true; ; again = false) {
      if (!this.token) await this.hello();
      const token = this.token, ts = this.time(), nonce = this.nonce(), sig = await this.key.sign(medDoorText({ token_tail: token.slice(-8), method: "POST", address: await medDoorAddress(what, body), ts, nonce }));
      const r = await this.wire(what, body, { token, ts, nonce, sig });
      if (r.status === 200) return r.answer.ok as T;
      if (r.status === 401 && again) { if (r.answer.why === "proof_too_old") this.clock(r.answer.now); if (this.token === token) this.token = ""; continue; }
      if (r.answer.why === "device") { this.token = ""; this.ended(); } throw new Error(r.answer.why ?? "offline");
    }
  }
}

/** A plan and a member as the cloud keeps them (catalog/health-cloud.v1.json cover): numbers and days, never a name. */
export interface MedCoverPlanRow { id: string; pays_bp: Record<string, number>; needs_yes: string[]; wait_days: Record<string, number>; limit_cents: number | null }
export interface MedCoverMemberRow { member: string; plan: string; from: number; paid_to: number; grace: number; ended: number | null; employer: string | null }
/** A letter between a place and its insurer or supplier, as it stands now. */
export interface MedLetter { n: number; kind: "claim" | "approval" | "supply" | "recall"; id: string; from: string; to: string; state: string; body: Record<string, unknown>; history: { state: string; at: number; by: string | null; d: Record<string, unknown> }[] }
/** A tablet or computer of a health place, an insurer or a supplier. */
export class MedDoor extends MedDoorBase implements MedDayDoor, MedStaffDoor, MedDeskDoor, MedNamesDoor, MedTodoDoor, MedLinksDoor, MedDevicesDoor, MedDetailsDoor {
  constructor(private readonly device: string, key: MedDoorKey, wire: MedDoorWire, now: () => number, ended?: () => void) { super(key, wire, now, ended); }
  protected async greet(ts: number, nonce: string) { return { what: "hello", body: { device: this.device, ts, nonce, sig: await this.key.sign(medDoorText({ what: "hello", device: this.device, ts, nonce })) } }; }
  /** A piece of a visit's sound, 16 bits, 16,000 a second; the words come back and are kept nowhere in the cloud. */
  listen(by: string, lang: string, saidYes: boolean, sound: Uint8Array) { let s = ""; for (let i = 0; i < sound.length; i += 8192) s += String.fromCharCode(...sound.subarray(i, i + 8192)); return this.ask<unknown[]>("listen", { by, lang, said_yes: saidYes, sound: btoa(s) }); }
  inbox(by: string, after: number) { return this.ask<{ letters: MedLetter[]; at: number }>("inbox", { by, after }); }
  send(by: string, kind: "claim" | "approval" | "supply", to: string, body: Record<string, unknown>) { return this.ask<{ state: string; again: boolean }>("send", { by, kind, to, body }); }
  answer(by: string, kind: MedLetter["kind"], id: string, other: string, to: string, d: Record<string, unknown> = {}) { return this.ask<{ state: string; again: boolean }>("answer", { by, kind, id, other, to, d }); }
  recall(by: string, batch: string, item: string, why: string) { return this.ask<string[]>("recall", { by, batch, item, why }); }
  payPrepare(by: string, place: string) { return this.ask<{ ref: string; claims: string[]; cents: number }>("pay_prepare", { by, place }); }
  async payRelease(by: string, ref: string): Promise<void> { await this.ask("pay_release", { by, ref }); }
  /** The insurer's plans and members; what another of its computers changed meanwhile comes back in `changed`, and is not overwritten. */
  coverPut(by: string, plans: readonly { was: number; x: MedCoverPlanRow }[], members: readonly { was: number; x: MedCoverMemberRow }[]) { return this.ask<{ kept: Record<string, number>; changed: string[] }>("cover_put", { by, plans, members }); }
  coverList(by: string, after: number) { return this.ask<{ rows: ({ kind: "plan"; n: number; x: MedCoverPlanRow } | { kind: "member"; n: number; x: MedCoverMemberRow })[]; at: number }>("cover_list", { by, after }); }
  coverCheck(by: string, insurer: string, member: string, code: string) { return this.ask<MedAnswer>("cover_check", { by, insurer, member, code }); }
  payRuns(by: string) { return this.ask<{ ref: string; place: string; claims: string[]; cents: number; by: string; released: string | null; state: "prepared" | "released" | "paid" | "failed" }[]>("pay_runs", { by }); }
  /** role "" ends that person's work here. */
  async personSet(by: string, person: string, role: string): Promise<void> { await this.ask("person_set", { by, person, role }); }
  take(entries: readonly MedOp[]) { return this.ask<{ got: string[]; aside: { id: string | null; why: string }[]; clock_ahead: boolean }>("take", { entries }); }
  give(after: number) { return this.ask<{ entries: MedOp[]; at: number; more: boolean }>("give", { after }); }
  rules() { return this.ask<Record<string, unknown>>("rules"); }
  async handName(p: string, name: string, born: string): Promise<void> { await this.ask("hand_name", { p, name, born }); }
  names() { return this.ask<Record<string, string>>("names"); }
  async handDetails(by: string, p: string, details: MedDetails): Promise<void> { await this.ask("hand_details", { by, p, details }); }
  payLink(by: string, p: string, bill: string) { return this.ask<{ url: string; cents: number; ready: boolean }>("pay_link", { by, p, bill }); }
  booked(by: string, start: number, until: number) { return this.ask<MedBooked[]>("booked", { by, start, until }); }
  staff(by: string) { return this.ask<MedStaffRow[]>("staff", { by }); }
  /** `person` is "@username" for somebody new, else who they are here; role "" ends their work here. */
  async staffSet(by: string, person: string, role: string): Promise<void> { await this.ask("staff_set", { by, person, role }); }
  details(by: string) { return this.ask<Record<string, MedDetails>>("details", { by }); }
  asides(by: string) { return this.ask<MedAside[]>("asides", { by }); }
  async settle(by: string, ref: string, takeIn: boolean): Promise<void> { await this.ask("settle", { by, ref, take_in: takeIn }); }
  personCode(by: string, p: string) { return this.ask<string>("person_code", { by, p }); }
  elsewhere(by: string, p: string) { return this.ask<MedElsewhere[]>("elsewhere", { by, p }); }
  emergency(by: string, code: string, why: string) { return this.ask<MedCardFacts>("emergency", { by, code, why }); }
  tasks(by: string) { return this.ask<MedTask[]>("tasks", { by }); }
  async finish(by: string, task: string, note: string): Promise<void> { await this.ask("finish", { by, task, note }); }
  devices(by: string) { return this.ask<MedDevice[]>("devices", { by }); }
  deviceInvite(by: string, kind: "staff" | "kiosk", name: string) { return this.ask<string>("device_invite", { by, kind, name }); }
  async deviceEnd(by: string, device: string): Promise<void> { await this.ask("device_end", { by, device }); }
  overview(by: string) { return this.ask<MedLinksPage>("links", { by }); }
  async pair(by: string, kind: MedLinkKind, theirs: string, ours: string): Promise<void> { await this.ask("link_pair", { by, kind, theirs, ours }); }
  async notOurs(by: string, kind: MedLinkKind, theirs: string): Promise<void> { await this.ask("link_not", { by, kind, theirs }); }
  async unpair(by: string, kind: MedLinkKind, theirs: string): Promise<void> { await this.ask("link_undo", { by, kind, theirs }); }
  async switch(by: string, link: string, on: boolean): Promise<void> { await this.ask("link_switch", { by, link, on }); }
}

export interface MedMyRecord { place: string; p: string; entries: MedOp[] }
/** Everything the person's phone shows, asked for once. */
export interface MedMyAll { records: MedMyRecord[]; looks: MedMyLook[]; shares: { place: string; until: number; topics: string[] }[]; cover: MedMyCover; coming: { place: string; at: number }[]; names: Record<string, string>; people: Record<string, { name: string | null; role: string | null }>; family: MedChild[] }
export interface MedChild { who: string; name: string | null }
export interface MedFound { place: string; name: string; country: string }
/** The person's own cover: state null means that the insurer is not connected now. */
export interface MedMyCoverOne { insurer: string; member: string; state: MedCoverState | null; paid_to: number | null; left_cents: number | null }
export interface MedMyClaim { place: string; insurer: string; id: string; code: string; day: number; cents: number; state: string; pays: number | null; why: string | null; name: string | null; asked: boolean }
export interface MedMyCover { covers: MedMyCoverOne[]; claims: MedMyClaim[] }
export interface MedMyLook { place: string; by: string; at: number; what: "record" | "elsewhere" | "emergency"; why: string | null; role: string | null; name: string | null; odd: boolean }
/** A person's own phone: their own record and nobody else's. Signed out in the account is signed out here at the next request. */
export class MedMyDoor extends MedDoorBase {
  constructor(private readonly session: () => string, key: MedDoorKey, wire: MedDoorWire, now: () => number, ended?: () => void) { super(key, wire, now, ended); }
  private whose = "";
  /** The same phone, for a child that this person holds (`who` from the family list). */
  of(who: string): MedMyDoor { const d = Object.create(this) as MedMyDoor; d.whose = who; return d; }
  protected async greet(ts: number, nonce: string) { const session = this.session(); return { what: "my", body: { session, key: this.key.pub, ts, nonce, sig: await this.key.sign(medDoorText({ what: "my", session_tail: session.slice(-8), ts, nonce })) } }; }
  all() { return this.ask<MedMyAll>("my_all", { who: this.whose }); }
  /** Health places by their name, to let one read. */
  find(name: string) { return this.ask<MedFound[]>("my_find", { who: this.whose, name }); }
  mine() { return this.ask<MedMyRecord[]>("mine", { who: this.whose }); }
  looks() { return this.ask<MedMyLook[]>("my_looks", { who: this.whose }); }
  /** Why did this person look? It goes to the privacy lead of that place. */
  async askWhy(place: string, by: string, at: number): Promise<void> { await this.ask("my_ask", { who: this.whose, place, by, at }); }
  /** The person's own cover, and the claims made from their own bills. */
  cover() { return this.ask<MedMyCover>("my_cover", { who: this.whose }); }
  /** Please more of this medicine: the doctor decides. */
  async more(place: string, rx: string): Promise<void> { await this.ask("my_more", { who: this.whose, place, rx }); }
  /** Something here is wrong, in one of the ways the register names. */
  async mend(place: string, entry: string, why: MedWrong): Promise<void> { await this.ask("my_mend", { who: this.whose, place, entry, why }); }
  /** The address of the page where the person pays this bill to the place, through its payment partner. */
  pay(place: string, bill: string) { return this.ask<{ url: string; cents: number; ready: boolean }>("my_pay", { who: this.whose, place, bill }); }
  /** Please ask the insurer to look again: it goes to the billing of the place that sent the claim. */
  async askLook(place: string, claim: string): Promise<void> { await this.ask("my_look", { who: this.whose, place, claim }); }
  shares() { return this.ask<{ place: string; until: number; topics: string[] }[]>("my_shares", { who: this.whose }); }
  link(code: string, guardian = false) { return this.ask<string>("my_link", { code, guardian }); }
  async share(to: string, until: number, topics: readonly string[] = []): Promise<void> { await this.ask("my_share", { who: this.whose, to, until, topics }); }
  async stop(to: string): Promise<void> { await this.ask("my_stop", { who: this.whose, to }); }
  /** A new code for the emergency card; the old one ends. */
  newCard() { return this.ask<string>("my_card", { who: this.whose }); }
}
