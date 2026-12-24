/** LynkCheck's help in LynkSupport (build section 6; CHECK UPDATE 117.16; rules in catalog/checks.v1.json `help`). Three things:
 *  the caller check: before a helper changes anything about an account, the person confirms on their own signed-in device by choosing
 *  the number the helper tells them (no code is ever read aloud); a result a person says is wrong is looked at again by someone who did
 *  not decide it, by two different people for the sensitive kinds, and a partner's result changes only with the partner's own new answer;
 *  and when someone uses a person's identity, no new check starts in their name until they allow it again.
 *  What an outcome means comes only from the check engine. Times are whole minutes since 1970. A refusal's why is a short code. */
import { CHECKS_REG } from "./checks.generated.js";
import { checkKind, checkResult } from "./checks.js";
import type { CheckResult } from "./checks.js";
import { suNever } from "./supportlive.js";
import type { LiveSupport } from "./supportlive.js";

const CH = CHECKS_REG.help;
export interface ChRes { ok: boolean; why?: string; id?: string }
export interface ChCaller { id: string; case: string; helper: string; account: string; at: number; number: number; choices: number[]; native: "asked" | "match" | "wrong_number" | "not_me" | "ended"; answered: number | null }
export interface ChRecord { id: string; account: string; kind: string; native: string; at: number; by: string }
export interface ChDispute { id: string; check: string; why: string; at: number; due: number; agreed: { who: string; outcome: string; why: string }[]; partner: string | null; outcome: string; reason: string; closed: number | null }

export class LiveCheckHelp {
  readonly callers: ChCaller[] = [];
  readonly records: ChRecord[] = [];
  readonly disputes: ChDispute[] = [];
  private readonly frozen_ = new Map<string, string>();     // account: its support request
  private n = 0;
  /** support: the one support engine. reviewers: who may look at a result again. random: a whole number from 10 to 99. */
  constructor(private readonly support: LiveSupport, private readonly reviewers: readonly string[], private readonly random: () => number) {}

  // ---- the caller check ------------------------------------------------------------------------------------------------------
  /** The helper of an open request asks the person to confirm. The number is only for the helper to say. */
  askCaller(helper: string, caseId: string, at: number): ChRes {
    const c = this.support.find(caseId); if (!c || c.step === "resolved" || c.step === "closed" || c.step === "joined") return { ok: false, why: "unknown" };
    if (c.helper !== helper) return { ok: false, why: "role" };
    this.end(at);
    const mine = this.callers.filter((x) => x.case === caseId);
    if (mine.some((x) => x.native === "not_me")) return { ok: false, why: "not_me" };
    if (mine.some((x) => x.native === "asked")) return { ok: false, why: "asked" };
    if (mine.length >= CH.caller.asks_per_case) return { ok: false, why: "too_many" };
    const choices: number[] = []; for (let i = 0; choices.length < CH.caller.numbers && i < 1000; i += 1) { const v = this.random(); if (Number.isInteger(v) && v >= 10 && v <= 99 && !choices.includes(v)) choices.push(v); }
    if (choices.length < CH.caller.numbers) return { ok: false, why: "random" };
    const x: ChCaller = { id: `cl${(this.n += 1)}`, case: caseId, helper, account: c.account, at, number: choices[0]!, choices: [...choices].sort((a, b) => a - b), native: "asked", answered: null };
    this.callers.push(x); return { ok: true, id: x.id };
  }
  /** Questions nobody answered in time end; nothing was changed. */
  end(at: number): void { for (const x of this.callers) if (x.native === "asked" && at >= x.at + CH.caller.minutes_to_answer) { x.native = "ended"; x.answered = at; } }
  /** The person's answer, only from their own signed-in account: the number they were told, or null for I did not ask for help. */
  answerCaller(account: string, id: string, number: number | null, at: number): ChRes {
    this.end(at);
    const x = this.callers.find((k) => k.id === id); if (!x || x.account !== account) return { ok: false, why: "unknown" };
    if (x.native !== "asked") return { ok: false, why: "ended" };
    x.answered = at; x.native = number === null ? "not_me" : number === x.number ? "match" : "wrong_number";
    if (x.native === "not_me") { const c = this.support.find(x.case)!; return { ok: true, id: this.support.open({ account, topic: "security", side: c.side, asks: c.asks, service: c.service, level: c.level, lang: c.lang, country: c.country, text: c.text, at }).id! }; }
    return { ok: true, id };
  }
  callerResult(id: string): CheckResult | null { const x = this.callers.find((k) => k.id === id); return x ? checkResult("support.caller", x.native) : null; }
  /** May this helper change something about the account now? Never a sign-in detail or a payout, whoever asks. */
  mayChange(helper: string, caseId: string, action: string, at: number): ChRes {
    if (suNever(action)) return { ok: false, why: "never" };
    const c = this.support.find(caseId); if (!c || c.helper !== helper) return { ok: false, why: "role" };
    if (c.step === "resolved" || c.step === "closed" || c.step === "joined") return { ok: false, why: "closed" };
    const x = this.callers.filter((k) => k.case === caseId && k.helper === helper).at(-1);
    return x && x.native === "match" && at < x.answered! + CH.caller.minutes_valid ? { ok: true, id: x.id } : { ok: false, why: "caller" };
  }

  /** Until when a confirmed caller counts. */
  until(x: ChCaller): number { return (x.answered ?? x.at) + CH.caller.minutes_valid; }
  byPartner(kind: string): boolean { return checkKind(kind).how === "partner"; }
  /** When a person answers a support request. */
  promiseOf(caseId: string): number | null { const c = this.support.find(caseId); return c && c.answered === null ? c.promise : null; }

  // ---- a result a person says is wrong ---------------------------------------------------------------------------------------
  /** A result about a person, as its own service recorded it. */
  record(r: Omit<ChRecord, "id">): string { checkResult(r.kind, r.native); const id = `ck${(this.n += 1)}`; this.records.push({ ...r, id }); return id; }
  mine(account: string): (ChRecord & { result: CheckResult; dispute: ChDispute | null })[] {
    return this.records.filter((r) => r.account === account).map((r) => ({ ...r, result: checkResult(r.kind, r.native), dispute: this.disputes.filter((d) => d.check === r.id).at(-1) ?? null })).reverse();
  }
  /** Only about oneself, only a result that did not pass, within the days of the register, once. */
  dispute(account: string, check: string, why: string, at: number): ChRes {
    const r = this.records.find((x) => x.id === check); if (!r || r.account !== account) return { ok: false, why: "unknown" };
    if (checkResult(r.kind, r.native) !== "not_passed") return { ok: false, why: "result" };
    if (at > r.at + CH.dispute.days * 1440) return { ok: false, why: "late" };
    if (this.disputes.some((d) => d.check === check)) return { ok: false, why: "twice" };
    if (why.trim() === "") return { ok: false, why: "reason" };
    const id = `dp${(this.n += 1)}`; this.disputes.push({ id, check, why: why.trim(), at, due: at + CH.dispute.hours * 60, agreed: [], partner: null, outcome: "", reason: "", closed: null });
    return { ok: true, id };
  }
  waiting(): ChDispute[] { return this.disputes.filter((d) => d.closed === null).sort((a, b) => a.due - b.due); }
  /** The licensed partner's own new answer, written by the cloud alone. */
  partnerAgain(id: string, native: string): ChRes {
    const d = this.disputes.find((x) => x.id === id), r = d && this.records.find((x) => x.id === d.check); if (!d || !r || d.closed !== null) return { ok: false, why: "unknown" };
    if (checkKind(r.kind).how !== "partner") return { ok: false, why: "kind" };
    if (checkResult(r.kind, native) === "waiting") return { ok: false, why: "waiting" };
    d.partner = native; return { ok: true, id };
  }
  /** native: what the result becomes when it changes. */
  decide(who: string, id: string, outcome: string, native: string, why: string, at: number): ChRes {
    const d = this.disputes.find((x) => x.id === id), r = d && this.records.find((x) => x.id === d.check); if (!d || !r || d.closed !== null) return { ok: false, why: "unknown" };
    if (!this.reviewers.includes(who)) return { ok: false, why: "role" };
    if (who === r.by || who === r.account) return { ok: false, why: "own" };
    if (!(CH.dispute.outcomes as readonly string[]).includes(outcome)) return { ok: false, why: "outcome" };
    if (why.trim() === "") return { ok: false, why: "reason" };
    if (outcome === "changed") {
      if (checkResult(r.kind, native) !== "passed") return { ok: false, why: "result" };
      if (checkKind(r.kind).how === "partner" && d.partner !== native) return { ok: false, why: "partner" };
    }
    if (d.agreed.some((a) => a.who === who)) return { ok: false, why: "second" };
    if (d.agreed.length > 0 && d.agreed[0]!.outcome !== outcome) { d.agreed = [{ who, outcome, why: why.trim() }]; return { ok: true, id, why: "differ" }; }
    d.agreed.push({ who, outcome, why: why.trim() });
    if ((CH.dispute.two_people as readonly string[]).includes(r.kind) && d.agreed.length < 2) return { ok: true, id, why: "second" };
    if (outcome === "changed") { r.native = native; r.by = who; }
    d.outcome = outcome; d.reason = why.trim(); d.closed = at; return { ok: true, id };
  }

  // ---- someone is using my identity ------------------------------------------------------------------------------------------
  /** Checks in this person's name stop at once and a fraud request opens; saying it twice changes nothing. */
  stolen(x: Omit<Parameters<LiveSupport["open"]>[0], "topic">): ChRes {
    const had = this.frozen_.get(x.account); if (had) return { ok: true, id: had };
    const r = this.support.open({ ...x, topic: CH.stolen.topic }); if (!r.ok) return r;
    this.frozen_.set(x.account, r.id!); return { ok: true, id: r.id! };
  }
  frozen(account: string): string | null { return this.frozen_.get(account) ?? null; }
  /** Every service asks this before it starts a check about a person. */
  mayStart(account: string): boolean { return !this.frozen_.has(account); }
  /** Only the person, after the step-up card has just confirmed who they are. */
  allowAgain(account: string, fresh: boolean): ChRes { if (!this.frozen_.has(account)) return { ok: false, why: "unknown" }; if (!fresh) return { ok: false, why: "fresh" }; this.frozen_.delete(account); return { ok: true }; }
}
