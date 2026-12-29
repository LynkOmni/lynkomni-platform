/** The letters between a health place and its insurer or supplier, on a real device (MED, blueprint section 121; services/health.py keeps
 *  them, ts/src/meddoor.ts carries them). Every step goes to the cloud first, and a screen shows it as done only when the cloud has it:
 *  until then it waits here in its order and says so. With no internet it goes later, once; what the cloud refuses keeps its reason and
 *  stops only the steps of that same letter. The desks' own engines (medcover.ts, medsupply.ts) still check every rule before a step is
 *  sent. LynkMedix is only the middle link: it decides nothing here. */
import type { MedR } from "./medcare.js";
import type { LiveCoverDesk } from "./medcover.js";
import type { MedDoor, MedLetter } from "./meddoor.js";
import { medCoverYear } from "./medlink.js";
import type { MedClaim, MedClaimState } from "./medlink.js";
import type { LiveSupplyDesk, MedArrivalAnswer, MedArrivalCount, MedSupplyLine, MedSupplySent } from "./medsupply.js";

export type MedPostDoor = Pick<MedDoor, "inbox" | "send" | "answer" | "recall" | "payPrepare" | "payRelease" | "payRuns">;
type Kind = MedLetter["kind"];
type Go = { do: "send"; kind: "claim" | "approval" | "supply"; to: string; body: Record<string, unknown> } | { do: "answer"; kind: Kind; id: string; other: string; to: string; d: Record<string, unknown> } | { do: "recall"; batch: string; item: string; why: string };
export interface MedStep { key: string; by: string; go: Go; fail: string | null }
export interface MedPostKept { letters: MedLetter[]; out: MedStep[]; at: Record<string, number> }
const mpNo = (why: string): { ok: false; why: string } => ({ ok: false, why });
/** The cloud's own no. Anything else (no internet, a session that ended, too many at once) is tried again later; a failure of ours holds back only its own letter. */
export const MP_NO: ReadonlySet<string> = new Set(["role", "unknown", "reason", "state", "not_theirs", "changed", "private", "amount", "lines", "not_right", "licence", "not_connected", "another_person", "nothing", "soon", "too_big", "needs_a_yes", "not_shared", "decides_alone"]);
const mpDay = (seconds: number): number => Math.floor(seconds / 86_400);
const mpLast = (l: MedLetter): MedLetter["history"][number] => l.history[l.history.length - 1]!;
const mpKey = (kind: Kind, id: string, other: string): string => `${kind}|${id}|${other}`;

export class LiveMedPost {
  private readonly m = new Map<string, MedLetter>();
  private out: MedStep[];
  private at: Record<string, number>;
  private busy: Promise<boolean> | null = null;
  /** me: this place, insurer or supplier. role: the cloud shows each role only its own letters, so each role reads from its own place on. */
  constructor(readonly me: string, private readonly door: MedPostDoor, private readonly role: (by: string) => string, private readonly online: () => boolean, kept: MedPostKept = { letters: [], out: [], at: {} }) { for (const l of kept.letters) this.m.set(this.key(l), l); this.out = kept.out.map((x) => ({ ...x })); this.at = { ...kept.at }; }
  /** What a restart needs; on a real device it stands in its encrypted database. */
  keep(): MedPostKept { return structuredClone({ letters: [...this.m.values()], out: this.out, at: this.at }); }
  private key(l: MedLetter): string { return mpKey(l.kind, l.id, l.from === this.me ? l.to : l.from); }
  letters(kind?: Kind): MedLetter[] { return [...this.m.values()].filter((l) => !kind || l.kind === kind); }
  letter(kind: Kind, id: string, other?: string): MedLetter | undefined { return other !== undefined ? this.m.get(mpKey(kind, id, other)) : this.letters(kind).find((l) => l.id === id); }
  /** What still waits here, or was refused, for one letter. */
  waits(kind: Kind, id: string): MedStep | undefined { return this.out.find((x) => x.key.startsWith(`${kind}|${id}|`)); }
  steps(): readonly MedStep[] { return this.out; }
  put(by: string, go: Go): "queued" {
    const key = go.do === "send" ? mpKey(go.kind, String(go.body["id"]), go.to) : go.do === "answer" ? mpKey(go.kind, go.id, go.other) : mpKey("recall", go.batch, "*"), same = JSON.stringify(go);
    if (this.out.some((x) => x.key === key && !x.fail && JSON.stringify(x.go) === same)) return "queued";
    this.out = this.out.filter((x) => x.key !== key || !x.fail); this.out.push({ key, by, go: structuredClone(go), fail: null }); return "queued";
  }
  /** Somebody read the reason: it is tried again as it is, or taken away. */
  again(key: string): void { for (const x of this.out) if (x.key === key) x.fail = null; }
  drop(key: string): void { this.out = this.out.filter((x) => x.key !== key); }
  /** One round: what waits goes in its order, then what changed comes in. Two rounds never run at once. True when anything moved. */
  round(by: string): Promise<boolean> { return (this.busy ??= this.go(by).finally(() => { this.busy = null; })); }
  private async go(by: string): Promise<boolean> {
    if (!this.online()) return false; let moved = false; const stop = new Set(this.out.filter((x) => x.fail).map((x) => x.key));
    for (const x of [...this.out]) {
      if (stop.has(x.key)) continue;
      try { await (x.go.do === "send" ? this.door.send(x.by, x.go.kind, x.go.to, x.go.body) : x.go.do === "answer" ? this.door.answer(x.by, x.go.kind, x.go.id, x.go.other, x.go.to, x.go.d) : this.door.recall(x.by, x.go.batch, x.go.item, x.go.why)); this.out = this.out.filter((y) => y !== x); moved = true; }
      catch (e) { const w = e instanceof Error ? e.message : ""; if (w === "ours") { stop.add(x.key); continue; } if (!MP_NO.has(w)) return moved; x.fail = w; stop.add(x.key); moved = true; }
    }
    const r = this.role(by); if (!r) return moved;
    try { const got = await this.door.inbox(by, this.at[r] ?? 0); for (const l of got.letters) { const k = this.key(l), old = this.m.get(k); if (!old || old.n < l.n) { this.m.set(k, l); moved = true; } } this.at[r] = got.at; } catch { /* the next round reads it */ }
    return moved;
  }
}

/** The place's side: the clinic's desk and its pharmacy. */
export class MedPlacePost {
  constructor(readonly P: LiveMedPost) {}
  claim(by: string, insurer: string, c: { id: string; member: string; code: string; day: number; cents: number }): "queued" { return this.P.put(by, { do: "send", kind: "claim", to: insurer, body: { id: c.id, member: c.member, code: c.code, day: c.day, cents: c.cents } }); }
  /** In an emergency care has begun; the question only settles who pays. */
  approval(by: string, insurer: string, q: { id: string; member: string; code: string; cents: number; emergency: boolean }): { state: "queued"; treat_now: boolean } { return { state: this.P.put(by, { do: "send", kind: "approval", to: insurer, body: { id: q.id, member: q.member, code: q.code, cents: q.cents, emergency: q.emergency } }), treat_now: q.emergency || this.P.letter("approval", q.id, insurer)?.state === "yes" }; }
  private step(by: string, kind: Kind, id: string, from: string, to: string, d: Record<string, unknown>): MedR { const l = this.P.letter(kind, id); if (!l || this.P.waits(kind, id)) return mpNo("unknown"); if (l.state !== from) return mpNo("state"); this.P.put(by, { do: "answer", kind, id, other: l.from === this.P.me ? l.to : l.from, to, d }); return { ok: true }; }
  /** The insurer asked something: the answer goes back with the same claim. Another amount is another claim. */
  mend(by: string, id: string, why: string): MedR { return why.trim() ? this.step(by, "claim", id, "asked", "sent", { why: why.trim() }) : mpNo("reason"); }
  appeal(by: string, id: string, why: string): MedR { return why.trim() ? this.step(by, "claim", id, "refused", "appealed", { why: why.trim() }) : mpNo("reason"); }
  order(by: string, supplier: string, id: string, lines: readonly MedSupplyLine[]): "queued" { return this.P.put(by, { do: "send", kind: "supply", to: supplier, body: { id, lines: lines.map((l) => ({ item: l.item, qty: l.qty })) } }); }
  sent(id: string): MedSupplySent[] { const h = this.P.letter("supply", id)?.history.find((x) => x.state === "sent"); return ((h?.d["batches"] as MedSupplySent[] | undefined) ?? []).map((x) => ({ ...x })); }
  /** Every batch is counted. Anything that is not as it should be asks the supplier for an answer. */
  arrive(by: string, id: string, count: Record<string, MedArrivalCount>): MedR {
    const s = this.sent(id); if (!s.length) return mpNo("unknown"); const whole = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
    if (s.some((x) => { const c = count[x.batch]; return !c || !whole(c.counted) || !whole(c.damaged ?? 0) || (c.damaged ?? 0) > c.counted; })) return mpNo("count_all");
    const counts = Object.fromEntries(s.map((x) => { const c = count[x.batch]!; return [x.batch, { counted: c.counted, damaged: c.damaged ?? 0, too_warm: !!c.too_warm }]; })), odd = s.some((x) => { const c = counts[x.batch]!; return c.counted !== x.qty || c.damaged > 0 || c.too_warm; });
    return this.step(by, "supply", id, "sent", odd ? "short" : "delivered", { counts });
  }
  /** What the supplier said it sends again; the pharmacist orders it with one tap, and never twice. */
  toOrderAgain(id: string): { id: string; lines: MedSupplyLine[] } | null {
    const l = this.P.letter("supply", id); if (!l || l.state !== "settled") return null; const again = Object.values((mpLast(l).d["answers"] ?? {}) as Record<string, { what: MedArrivalAnswer; item: string; qty: number }>).filter((a) => a.what === "send_again"), next = `${id}-R`;
    if (!again.length || this.P.letter("supply", next, l.to) || this.P.waits("supply", next)) return null; const m = new Map<string, number>(); for (const a of again) m.set(a.item, (m.get(a.item) ?? 0) + a.qty); return { id: next, lines: [...m].map(([item, qty]) => ({ item, qty })) };
  }
  recalls(): { supplier: string; batch: string; item: string; why: string }[] { return this.P.letters("recall").filter((l) => l.state === "called" && !this.P.waits("recall", l.id)).map((l) => ({ supplier: l.from, batch: String(l.body["batch"]), item: String(l.body["item"]), why: String(l.body["why"]) })); }
  kept(by: string, batch: string, qty: number): MedR { return Number.isSafeInteger(qty) && qty >= 0 ? this.step(by, "recall", batch, "called", "kept", { qty }) : mpNo("whole_number"); }
}

/** The insurer's desk on the cloud's letters. */
export class MedCoverPost {
  constructor(readonly D: LiveCoverDesk, readonly P: LiveMedPost, private readonly door: MedPostDoor) {}
  private claims(): MedLetter[] { return this.P.letters("claim").filter((l) => l.to === this.P.me); }
  private apply(l: MedLetter): void {
    const b = l.body, last = mpLast(l), said = l.history.filter((h) => ["approved", "part_approved", "refused", "asked"].includes(h.state)).at(-1), open = l.state === "appealed", pays = l.state === "refused" || open ? 0 : Number(l.history.filter((h) => typeof h.d["pays"] === "number").at(-1)?.d["pays"] ?? 0);
    const c: MedClaim = { id: l.id, insurer: l.to, member: String(b["member"]), place: l.from, code: String(b["code"]), day: Number(b["day"]), cents: Number(b["cents"]), state: (open ? "refused" : l.state) as MedClaimState, pays, by: l.state === "sent" ? null : said?.by ?? null, why: l.state === "sent" ? null : typeof said?.d["why"] === "string" ? said.d["why"] : null, missing: [], times: l.history.filter((h) => h.state === "sent").length };
    this.D.L.adopt(c, l.history.filter((h) => h.state !== "appealed").map((h) => ({ state: h.state as MedClaimState, by: h.by ?? (h.state === "paid" ? "partner" : l.from), day: mpDay(h.at) })));
    if (open) this.D.appeals.set(l.id, { claim: l.id, why: String(last.d["why"] ?? ""), day: mpDay(last.at), open: true }); else this.D.appeals.delete(l.id);
  }
  /** After every round: the desk shows what the cloud has, and nothing of its own. */
  sync(): void {
    for (const l of this.claims()) this.apply(l);
    for (const l of this.P.letters("approval")) if (l.to === this.P.me) { const b = l.body, h = mpLast(l); this.D.approvals.set(l.id, { id: l.id, insurer: l.to, member: String(b["member"]), place: l.from, code: String(b["code"]), cents: Number(b["cents"]), emergency: b["emergency"] === true, day: mpDay(l.history[0]!.at), answer: l.state === "asked" ? null : { by: h.by ?? "", ok: l.state === "yes", why: typeof h.d["why"] === "string" ? h.d["why"] : null, day: mpDay(h.at) } }); }
  }
  /** The desk's own engine tries the step with all its rules; what it wrote is taken back, and the step waits for the cloud. */
  private tried(id: string, f: () => MedR): { r: MedR; c: MedClaim | null } { const l = this.P.letter("claim", id); if (!l || this.P.waits("claim", id)) return { r: mpNo("unknown"), c: null }; const n = this.D.log.length, r = f(), c = r.ok ? structuredClone(this.D.L.claims.get(id)!) : null; this.D.log.length = n; this.apply(l); return { r, c }; }
  /** What waits here for the same member counts as given, so a limit is never passed by two answers that have not gone yet. */
  private sameYear(a: MedClaim, b: MedClaim): boolean { const m = this.D.L.members.get(`${b.insurer}/${b.member}`); return !m || medCoverYear(m.from, a.day) === medCoverYear(m.from, b.day); }
  private promised(c: MedClaim): number { let n = 0; for (const x of this.P.steps()) if (x.go.do === "answer" && x.go.kind === "claim" && typeof x.go.d["pays"] === "number") { const o = this.D.L.claims.get(x.go.id); if (o && o.id !== c.id && o.member === c.member && this.sameYear(o, c)) n += x.go.d["pays"]; } return n; }
  private post(by: string, id: string, to: string, f: () => MedR): MedR {
    const { r, c } = this.tried(id, f); if (!r.ok || !c) return r; const yes = to === "approved" || to === "part_approved", left = this.D.L.check(c.insurer, c.member, c.code, c.day).left_cents;
    if (yes && left !== null && c.pays + this.promised(c) > left) return mpNo("over_the_limit"); this.P.put(by, { do: "answer", kind: "claim", id, other: c.place, to, d: { ...(yes ? { pays: c.pays } : {}), ...(c.why ? { why: c.why } : {}) } }); return { ok: true };
  }
  decide(by: string, id: string, to: "approved" | "part_approved" | "refused" | "asked", o: { pays?: number; why?: string } = {}): MedR { return this.post(by, id, to, () => this.D.decide(by, id, to, o)); }
  settleAppeal(by: string, id: string, to: "approved" | "refused", why: string): MedR { return this.post(by, id, to, () => this.D.settleAppeal(by, id, to, why)); }
  /** The insurer's own rule says yes to what is small, usual and unmarked; each yes is a step of the person who set the rule. */
  runRule(): { yes: string[]; left: number } {
    const rule = this.D.rules.get(this.P.me), yes: string[] = []; if (rule) for (const x of this.D.todo(this.P.me)) if (!this.P.waits("claim", x.claim.id) && !x.flags.length && rule.codes.includes(x.claim.code) && x.claim.cents <= rule.upto && !this.D.L.check(this.P.me, x.claim.member, x.claim.code).needs_yes && this.decide(rule.by, x.claim.id, "approved").ok) yes.push(x.claim.id);
    return { yes, left: this.D.todo(this.P.me).filter((x) => !this.P.waits("claim", x.claim.id)).length };
  }
  answerApproval(by: string, id: string, ok: boolean, why = ""): MedR { const a = this.D.approvals.get(id); if (!a || a.answer || this.P.waits("approval", id)) return mpNo("unknown"); if (!this.D.can(by, a.insurer, "approval")) return mpNo("role"); if (!ok && !why.trim()) return mpNo("reason"); this.P.put(by, { do: "answer", kind: "approval", id, other: a.place, to: ok ? "yes" : "no", d: why.trim() ? { why: why.trim() } : {} }); return { ok: true }; }
  /** Money is never prepared or let go without the internet. */
  private async now<T>(f: () => Promise<T>): Promise<MedR<{ v: T }>> { try { return { ok: true, v: await f() }; } catch (e) { const w = e instanceof Error ? e.message : ""; return mpNo(MP_NO.has(w) ? w : "offline"); } }
  async pays(by: string): Promise<MedR> { const r = await this.now(() => this.door.payRuns(by)); if (!r.ok) return r; this.D.runs.clear(); for (const x of r.v) this.D.runs.set(x.ref, { id: x.ref, insurer: this.P.me, place: x.place, claims: x.claims, cents: x.cents, by: x.by, released: x.released, state: x.state }); return { ok: true }; }
  async prepare(by: string, place: string): Promise<MedR> { if (!this.D.can(by, this.P.me, "pay")) return mpNo("role"); const r = await this.now(() => this.door.payPrepare(by, place)); return r.ok ? this.pays(by) : r; }
  async release(by: string, ref: string): Promise<MedR> { const x = this.D.runs.get(ref); if (!x || x.state !== "prepared") return mpNo("unknown"); if (!this.D.can(by, this.P.me, "release")) return mpNo("role"); if (x.by === by) return mpNo("another_person"); const r = await this.now(() => this.door.payRelease(by, ref)); return r.ok ? this.pays(by) : r; }
}

/** The supplier's desk on the cloud's letters. The shelf and the packing are this computer's own; what the place sees goes through the cloud. */
export class MedSupplyPost {
  /** Orders the desk's engine did not take, with the reason: an item it does not sell, or a place it does not know yet. */
  readonly odd = new Map<string, string>();
  constructor(readonly D: LiveSupplyDesk, readonly P: LiveMedPost) {}
  private mine(): MedLetter[] { return this.P.letters("supply").filter((l) => l.to === this.P.me); }
  sync(): void {
    for (const l of this.mine()) {
      if (!this.D.work.has(l.id)) { const r = this.D.order({ id: l.id, place: l.from, lines: l.body["lines"] as MedSupplyLine[] }); if (!r.ok) { this.odd.set(l.id, r.why); continue; } this.odd.delete(l.id); this.D.log.length -= 1; this.D.work.get(l.id)!.day = mpDay(l.history[0]!.at); }
      this.apply(l);
    }
    for (const l of this.P.letters("recall")) if (l.from === this.P.me) {
      const batch = String(l.body["batch"]), n = this.D.notices.find((x) => x.batch === batch && x.place === l.to), h = mpLast(l), sent = this.mine().filter((o) => o.from === l.to).flatMap((o) => (o.history.find((x) => x.state === "sent")?.d["batches"] as MedSupplySent[] | undefined) ?? []).filter((x) => x.batch === batch).reduce((a, x) => a + x.qty, 0);
      const now = { batch, item: String(l.body["item"]), place: l.to, sent, why: String(l.body["why"]), day: mpDay(l.history[0]!.at), kept: l.state === "kept" ? Number(h.d["qty"]) : null, answered: l.state === "kept" ? mpDay(h.at) : null }; if (n) Object.assign(n, now); else this.D.notices.push(now);
    }
  }
  private apply(l: MedLetter): void {
    const x = this.D.L.orders.get(l.id)!, w = this.D.work.get(l.id)!;
    for (const h of l.history) {
      const why = typeof h.d["why"] === "string" ? h.d["why"] : null;
      if (h.state === "accepted" && x.state === "ordered") { x.state = "accepted"; w.agreed = (h.d["lines"] as MedSupplyLine[]).map((y) => ({ ...y })); w.promised = Number(h.d["promised"]); w.why = why; w.by = h.by; }
      if (h.state === "refused" && x.state === "ordered") { x.state = "refused"; w.why = why; w.by = h.by; }
      if (h.state === "sent" && x.state === "accepted") { w.packed = (h.d["batches"] as MedSupplySent[]).map((y) => ({ ...y })); w.packed_by ??= h.by; w.parcel = String(h.d["parcel"] ?? ""); w.sent_day = mpDay(h.at); this.D.L.dispatch(this.P.me, l.id, w.packed); }
      if ((h.state === "delivered" || h.state === "short") && x.state === "sent") { this.D.arrive(l.from, l.id, h.d["counts"] as Record<string, MedArrivalCount>); w.arrived_day = mpDay(h.at); }
      if (h.state === "settled") for (const [id, a] of Object.entries(h.d["answers"] as Record<string, { what: MedArrivalAnswer; why: string | null }>)) { const p = this.D.problems.get(id); if (p && !p.answer) p.answer = { by: h.by ?? "", what: a.what, why: a.why, day: mpDay(h.at), order: null }; }
    }
  }
  private post(id: string, by: string, to: string, f: () => MedR, d: () => Record<string, unknown>): MedR {
    const l = this.P.letter("supply", id), x = this.D.L.orders.get(id), w = this.D.work.get(id); if (!l || !x || !w || this.P.waits("supply", id)) return mpNo("unknown"); const x0 = structuredClone(x), w0 = structuredClone(w), n = this.D.log.length, r = f(), out = r.ok ? d() : {};
    Object.assign(x, x0); Object.assign(w, w0); this.D.log.length = n; if (r.ok) this.P.put(by, { do: "answer", kind: "supply", id, other: l.from, to, d: out }); return r.ok ? { ok: true } : r;
  }
  accept(by: string, id: string, promised: number, o: { lines?: readonly MedSupplyLine[]; why?: string } = {}): MedR {
    const x = this.D.L.orders.get(id); if (!x) return mpNo("unknown"); const lines = o.lines ?? x.lines;   // what other answers that still wait have promised is not free any more
    const waits = (item: string): number => this.P.steps().reduce((n, s) => n + (s.go.do === "answer" && s.go.kind === "supply" && s.go.to === "accepted" && s.go.id !== id ? ((s.go.d["lines"] as MedSupplyLine[]).find((y) => y.item === item)?.qty ?? 0) : 0), 0); if (this.D.can(by, "accept") && lines.some((l) => l.qty > this.D.free(l.item, x.place, id) - waits(l.item))) return mpNo("not_enough");
    const w = this.D.work.get(id)!; return this.post(id, by, "accepted", () => this.D.accept(by, id, promised, o), () => ({ lines: w.agreed.map((l) => ({ ...l })), promised, ...(w.why ? { why: w.why } : {}) }));
  }
  refuse(by: string, id: string, why: string): MedR { return this.post(id, by, "refused", () => this.D.refuse(by, id, why), () => ({ why: why.trim() })); }
  /** Packing stays here (LiveSupplyDesk.pack); handing the parcel over goes to the place, with each batch and its last day. */
  send(by: string, id: string, o: { recorder?: string } = {}): MedR { const w = this.D.work.get(id); return this.post(id, by, "sent", () => this.D.send(by, id, o), () => ({ parcel: w!.parcel, batches: w!.packed.map((p) => ({ ...p })) })); }
  /** What was already chosen for a problem while the others of the same order still wait for theirs. */
  chosen(problem: string): MedArrivalAnswer | null { const p = this.D.problems.get(problem); if (!p) return null; const x = this.P.waits("supply", p.order), a = x?.go.do === "answer" && x.go.to === "settled" ? (x.go.d["answers"] as Record<string, { what: MedArrivalAnswer }>) : this.said.get(p.order); return a?.[problem]?.what ?? null; }
  private readonly said = new Map<string, Record<string, { what: MedArrivalAnswer; why: string | null; item: string; qty: number }>>();
  /** Each problem gets its answer; when all have one, they go back together. What is sent again is ordered by the place's own pharmacist. */
  answer(by: string, problem: string, what: MedArrivalAnswer, o: { why?: string } = {}): MedR<{ left: number }> {
    const p = this.D.problems.get(problem); if (!p || p.answer || this.P.waits("supply", p.order)) return mpNo("unknown"); if (!this.D.can(by, "answer")) return mpNo("role"); if (what === "no" && !o.why?.trim()) return mpNo("reason"); if (what === "send_again" && p.kind === "too_many") return mpNo("nothing_missing");
    const all = this.said.get(p.order) ?? this.said.set(p.order, {}).get(p.order)!; all[problem] = { what, why: o.why?.trim() || null, item: p.item, qty: p.qty }; const left = this.D.problemsOf(p.order).filter((x) => !x.answer && !all[x.id]).length;
    if (!left) { const x = this.D.L.orders.get(p.order)!; this.P.put(by, { do: "answer", kind: "supply", id: p.order, other: x.place, to: "settled", d: { answers: all } }); this.said.delete(p.order); } return { ok: true, left };
  }
  /** The batch is held here at once, also without the internet; the letters to the places follow. */
  recall(by: string, batch: string, why: string): MedR { const b = this.D.shelf.get(batch), r = this.D.recall(by, batch, why); if (!r.ok) return r; this.P.put(by, { do: "recall", batch, item: b!.item, why: why.trim() }); return { ok: true }; }
}
