/** LynkHR's people pages on the working records (EVERY OPTION, piece 1; rules in catalog/workforce.v1.json people, on top of
 *  catalog/hr.v1.json): the directory and the record of a person field by field, corrections, the emergency contact and the bank
 *  account behind the vault, joining and leaving with who does a step and by when, trial time, documents with a last day, cases with
 *  their steps and days, and who is away. It works on ts/src/workforcelive.ts only; the leaving steps payroll waits for are handed
 *  in (LivePay keeps them), so nothing is kept twice. */
import { WORKFORCE } from "./workforce.generated.js";
import { HR } from "./hr.generated.js";
import { expiryStage, finalPayReady, hrCaseDeadline, hrCaseNext, hrDay, hrIso, hrVisibleFields, probationEnd } from "./hr.js";
import type { HrRegister } from "./hr.js";
import type { LiveWorkforce, Placed, WfRes } from "./workforcelive.js";

const HLR = WORKFORCE.people, HLH = HR as unknown as HrRegister & { workers: string[]; expiry: { kinds: string[] } };
export type PlWho = (typeof HLR.who)[number];
export type PlWhich = "joining" | "leaving";
export type PlAnswer = (typeof HLR.probation.answers)[number];
export type PlCaseKind = keyof typeof HLR.case_open;
export type PlOutcome = (typeof HLR.case_answers)[number];
/** The private vault: values go in and only a reference stays in LynkHR's records. */
export interface PlVault { put: (value: string) => string; get: (ref: string) => string; drop: (ref: string) => void }
/** The leaving steps payroll keeps (ts/src/paylive.ts): one place, two pages. */
export interface PlLeaving { done: (person: string) => readonly string[]; mark: (person: string, step: string, by: string) => WfRes }
export interface PlStep { id: string; text: string; own: boolean; must: boolean; who: PlWho; due: string; done: boolean; late: boolean }
export interface PlOwnStep { id: string; which: PlWhich; text: string; who: PlWho; days: number; kinds: string[] }
export interface PlFix { id: string; person: string; field: string; words: string; day: string; state: (typeof HLR.correction_states)[number]; by: string; reason: string }
export interface PlBank { id: string; person: string; ref: string; last4: string; day: string; by: string; state: (typeof HLR.bank_states)[number]; reason: string }
export interface PlTrial { person: string; end: string; reason: string; answer: "" | "passed" | "ended"; by: string }
export interface PlDoc { id: string; person: string; kind: string; until: string; by: string }
export interface PlCaseStep { step: string; day: string; by: string; note: string }
export interface PlCase { id: string; kind: PlCaseKind; about: string; by: string; country: string; words: string; named: string; steps: PlCaseStep[]; outcome: PlOutcome | ""; reason: string; decidedBy: string }
export interface PlAway { day: string; names: { id: string; name: string; half: boolean }[]; many: boolean }

const hlOk: WfRes = { ok: true }, hlNo = (why: string): WfRes => ({ ok: false, why });
const hlDay = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && hrIso(hrDay(d)) === d;
const hlFold = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();

export class LivePeople {
  own: PlOwnStep[] = []; fixes: PlFix[] = []; banks: PlBank[] = []; docs: PlDoc[] = []; cases: PlCase[] = [];
  private ticks: Record<string, string[]> = {}; private trials: PlTrial[] = []; private contacts: Record<string, string> = {}; private idNumbers: Record<string, string> = {};
  /** What a person is told (their own bell): the words' key, never the value. */
  told: { person: string; word: string; day: string }[] = [];
  /** A corrected name is the legal one (ts/src/hrdesklive.ts keeps it apart from the name people use). */
  legalName?: (person: string, name: string, by: string) => void;
  private n = 1000;
  constructor(readonly w: LiveWorkforce, private vault: PlVault, private leavingDoor: PlLeaving) {}
  private next(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  private role(id: string): string { return this.w.user(id)?.role ?? "staff"; }
  /** Somebody of HR for this person's country, or the owner; never for themself. */
  private lookAfter(by: string, person: string): boolean {
    const r = this.role(by); if (by === person) return false;
    return r === "owner" || (r === "hr" && this.w.covers(by, (this.w.placed(person) ?? this.w.lastPlace(person))?.country ?? ""));
  }
  onStaff(id: string): boolean { return !!this.w.placed(id); }
  /** Hired, but the first day is still to come. */
  coming(id: string): boolean { const e = this.w.person(id); return !!e && e.joined > this.w.today() && !!this.w.placed(id, e.joined); }

  // ---- directory ---------------------------------------------------------------------------------------------------------------
  /** Everybody on staff, for everybody on staff: name, job, unit, manager and country only. */
  directory(viewer: string, q = "", unit = "", kind = ""): (Placed & { title: string; unitName: string; boss: string })[] {
    if (this.role(viewer) === "staff" && !this.onStaff(viewer)) return [];
    const words = hlFold(q).split(/\s+/).filter(Boolean);
    return [...this.w.placedOn(this.w.today()).values()].map((p) => ({ ...p, title: this.w.position(p.position)?.title ?? "", unitName: this.w.unit(p.unit)?.name ?? "", boss: p.manager ? this.w.person(p.manager)?.name ?? "" : "" }))
      .filter((p) => (!unit || this.under(p.unit, unit)) && (!kind || p.kind === kind) && words.every((x) => hlFold(`${p.name} ${p.title} ${p.unitName} ${p.boss} ${p.country}`).includes(x)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  private under(unit: string, top: string): boolean { let u: string | null = unit; for (let i = 0; u && i < 50; i++) { if (u === top) return true; u = this.w.unit(u)?.parent ?? null; } return false; }
  /** Who reports to whom, for the chart: people without a manager first, each with the people below them. */
  chart(viewer: string): { id: string; depth: number; below: number }[] {
    const all = this.directory(viewer), out: { id: string; depth: number; below: number }[] = [], seen = new Set<string>();
    const walk = (id: string, depth: number): number => { if (seen.has(id)) return 0; seen.add(id); const at = out.push({ id, depth, below: 0 }) - 1; let n = 0; for (const p of all) if (p.manager === id) n += 1 + walk(p.id, depth + 1); out[at]!.below = n; return n; };
    for (const p of all) if (!p.manager || !all.some((x) => x.id === p.manager)) walk(p.id, 0);
    return out;
  }

  // ---- record ------------------------------------------------------------------------------------------------------------------
  /** Whose eyes: the person, HR, the owner or their manager; "" for anybody else, who sees only the directory. */
  eyes(viewer: string, person: string): "self" | "owner" | "hr" | "manager" | "" {
    if (viewer === person) return this.w.person(person) ? "self" : "";
    if (this.lookAfter(viewer, person)) return this.role(viewer) as "owner" | "hr";
    return this.onStaff(viewer) && this.w.above(viewer, person) ? "manager" : "";
  }
  fields(viewer: string, person: string): string[] { const e = this.eyes(viewer, person); return e ? hrVisibleFields(HLH, e === "self" ? "staff" : e, e === "self") : []; }
  sees(viewer: string, person: string, field: string): boolean { return this.fields(viewer, person).includes(field); }
  contact(viewer: string, person: string): { name: string; phone: string } | null { const r = this.contacts[person]; return r && this.sees(viewer, person, "emergency_contact_ref") ? (JSON.parse(this.vault.get(r)) as { name: string; phone: string }) : null; }
  setContact(person: string, c: { name: string; phone: string }, by: string): WfRes {
    if (!this.w.person(person)) return hlNo("wf_why_person");
    if (by !== person && !this.lookAfter(by, person)) return hlNo("wf_why_own_only");
    if (!c.name.trim()) return hlNo("crl_why_name"); if (!/^\+\d{6,15}$/.test(c.phone)) return hlNo("lr_why_phone");
    const old = this.contacts[person]; if (old) this.vault.drop(old);
    this.contacts[person] = this.vault.put(JSON.stringify({ name: c.name.trim(), phone: c.phone })); if (by !== person) this.tell(person, "lr_told_details"); return hlOk;
  }
  dropContact(person: string, by: string): WfRes { if (by !== person && !this.lookAfter(by, person)) return hlNo("wf_why_own_only"); const r = this.contacts[person]; if (!r) return hlNo("wf_why_state"); this.vault.drop(r); delete this.contacts[person]; return hlOk; }
  /** The last four characters of the identity number: the rest stays in the vault. */
  idNumber(viewer: string, person: string): string { const r = this.idNumbers[person]; return r && this.sees(viewer, person, "id_number_ref") ? this.vault.get(r).slice(-4) : ""; }
  setIdNumber(person: string, value: string, by: string): WfRes {
    const v = value.replace(/[\s-]/g, ""); if (by !== person && !this.lookAfter(by, person)) return hlNo("wf_why_own_only");
    if (!/^[\p{L}\p{N}]{5,30}$/u.test(v)) return hlNo("lr_why_number"); const old = this.idNumbers[person]; if (old) this.vault.drop(old); this.idNumbers[person] = this.vault.put(v); if (by !== person) this.tell(person, "lr_told_details"); return hlOk;
  }
  /** The account pay goes to now, by its last four characters. */
  bank(viewer: string, person: string): PlBank | null { return this.sees(viewer, person, "bank_ref") ? this.banks.find((b) => b.person === person && b.state === "in_use") ?? null : null; }
  bankWaiting(viewer: string, person?: string): PlBank[] { return this.banks.filter((b) => b.state === "waiting" && (!person || b.person === person) && this.sees(viewer, b.person, "bank_ref")); }
  askBank(person: string, account: string, by: string): WfRes {
    if (!this.onStaff(person) && !this.coming(person)) return hlNo("wf_why_not_on_staff"); if (by !== person) return hlNo("lr_why_self");
    const v = account.replace(/[\s-]/g, "").toUpperCase(); if (!/^[A-Z0-9]{6,34}$/.test(v)) return hlNo("lr_why_number");
    if (/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v) && !hlIban(v)) return hlNo("lr_why_iban");
    for (const b of this.banks) if (b.person === person && b.state === "waiting") { b.state = "refused"; b.reason = "replaced"; this.vault.drop(b.ref); }
    const id = this.next("BNK"); this.banks.push({ id, person, ref: this.vault.put(v), last4: v.slice(-4), day: this.w.today(), by, state: "waiting", reason: "" }); return { ok: true, id };
  }
  answerBank(id: string, yes: boolean, by: string, reason = ""): WfRes {
    const b = this.banks.find((x) => x.id === id); if (!b || b.state !== "waiting") return hlNo("wf_why_state");
    if (by === b.person) return hlNo("wf_why_own"); if (this.role(by) !== "owner") return hlNo("lr_why_owner"); if (!yes && !reason.trim()) return hlNo("wf_why_reason");
    if (yes) for (const x of this.banks) if (x.person === b.person && x.state === "in_use") { x.state = "refused"; x.reason = "replaced"; this.vault.drop(x.ref); }
    b.state = yes ? "in_use" : "refused"; b.reason = reason.trim(); if (!yes) this.vault.drop(b.ref); this.tell(b.person, yes ? "lr_told_bank" : "lr_told_bank_no"); return hlOk;
  }
  private tell(person: string, word: string): void { this.told.push({ person, word, day: this.w.today() }); }

  askFix(person: string, field: string, words: string, by: string): WfRes {
    if (by !== person) return hlNo("lr_why_self"); if (!(HLR.fields as readonly string[]).includes(field)) return hlNo("lr_why_empty"); if (!words.trim()) return hlNo("lr_why_empty");
    if (this.fixes.some((f) => f.person === person && f.field === field && f.state === "asked")) return hlNo("wf_why_twice");
    const id = this.next("FIX"); this.fixes.push({ id, person, field, words: words.trim().slice(0, 500), day: this.w.today(), state: "asked", by: "", reason: "" }); return { ok: true, id };
  }
  /** HR or the owner answers. A new name is typed here; the other fields are changed in Changes over time, so the history stays whole. */
  answerFix(id: string, yes: boolean, by: string, reason = "", name = ""): WfRes {
    const f = this.fixes.find((x) => x.id === id); if (!f || f.state !== "asked") return hlNo("wf_why_state"); if (!this.lookAfter(by, f.person)) return hlNo(by === f.person ? "wf_why_own" : "wf_why_role");
    if (!yes && !reason.trim()) return hlNo("wf_why_reason"); if (yes && f.field === "name_ref") { if (!name.trim()) return hlNo("crl_why_name"); if (this.legalName) this.legalName(f.person, name.trim(), by); else { this.w.person(f.person)!.name = name.trim(); this.w.renamed(); } }
    f.state = yes ? "corrected" : "unchanged"; f.by = by; f.reason = reason.trim(); this.tell(f.person, "lr_told_fixed"); return hlOk;
  }
  fixesFor(viewer: string): PlFix[] { return this.fixes.filter((f) => f.person === viewer || this.lookAfter(viewer, f.person)); }

  // ---- joining and leaving ------------------------------------------------------------------------------------------------------
  addOwnStep(s: { which: PlWhich; text: string; who: PlWho; days: number; kinds: string[] }, by: string): WfRes {
    if (this.role(by) === "staff") return hlNo("wf_why_role"); if (!s.text.trim()) return hlNo("lr_why_empty"); if (!Number.isInteger(s.days) || s.days < 0 || s.days > 365) return hlNo("wf_why_number");
    if (s.kinds.some((k) => !HLH.workers.includes(k))) return hlNo("wf_why_kind"); if (this.own.some((x) => x.which === s.which && hlFold(x.text) === hlFold(s.text.trim()))) return hlNo("wf_why_twice");
    const id = this.next("STEP"); this.own.push({ id, ...s, text: s.text.trim() }); return { ok: true, id };
  }
  dropOwnStep(id: string, by: string): WfRes { if (this.role(by) === "staff") return hlNo("wf_why_role"); if (!this.own.some((x) => x.id === id)) return hlNo("wf_why_step"); this.own = this.own.filter((x) => x.id !== id); return hlOk; }
  private start(person: string, which: PlWhich): string | null { return which === "joining" ? this.w.person(person)?.joined ?? null : this.w.leftOn(person); }
  steps(person: string, which: PlWhich): PlStep[] {
    const from = this.start(person, which), e = this.w.person(person); if (!from || !e) return [];
    const done = which === "joining" ? e.joining : this.leavingDoor.done(person), mine = this.ticks[person] ?? [], today = this.w.today();
    const make = (id: string, text: string, own: boolean, must: boolean, who: PlWho, days: number, ok: boolean): PlStep => { const due = hrIso(hrDay(from) + days); return { id, text, own, must, who, due, done: ok, late: !ok && due < today }; };
    const base = HLR[which] as unknown as Record<string, [PlWho, number]>;
    return [...(HLH.checklists[which] ?? []).map((i) => make(i.id, "", false, i.must, base[i.id]![0], base[i.id]![1], done.includes(i.id))),
      ...this.own.filter((s) => s.which === which && (!s.kinds.length || s.kinds.includes(e.kind))).map((s) => make(s.id, s.text, true, false, s.who, s.days, mine.includes(s.id)))];
  }
  /** Who may tick a step: HR and the owner every step, the manager theirs, the person their own; nobody ticks for themself what others do. */
  mayTick(person: string, s: Pick<PlStep, "who">, by: string): boolean { if (by === person) return s.who === "person"; return this.lookAfter(by, person) || (s.who === "manager" && this.onStaff(by) && this.managerOf(person) === by); }
  private managerOf(person: string): string | null { return (this.w.placed(person) ?? this.w.lastPlace(person))?.manager ?? null; }
  tick(person: string, which: PlWhich, step: string, by: string): WfRes {
    const s = this.steps(person, which).find((x) => x.id === step); if (!s) return hlNo("wf_why_step"); if (s.done) return hlNo("wf_why_state"); if (!this.mayTick(person, s, by)) return hlNo("lr_why_tick");
    if (s.own) { (this.ticks[person] ??= []).push(step); return hlOk; }
    return which === "joining" ? this.w.joiningStep(person, step, by) : this.leavingDoor.mark(person, step, by);
  }
  /** Who is joining or leaving, for the people a viewer looks after or manages: recent and coming ones, and older ones only while a step that must be done is open. */
  moving(viewer: string, which: PlWhich): { person: string; day: string; steps: PlStep[]; left: number; late: number }[] {
    const today = hrDay(this.w.today());
    return this.w.staff.filter((e) => viewer === e.id || this.lookAfter(viewer, e.id) || this.managerOf(e.id) === viewer).flatMap((e) => {
      const day = this.start(e.id, which); if (!day) return [];
      const steps = this.steps(e.id, which), left = steps.filter((s) => !s.done).length, old = today - hrDay(day) > HLR.shown_after_days;
      if (!left || (old && !(which === "leaving" && steps.some((s) => s.must && !s.done)))) return [];
      return [{ person: e.id, day, steps, left, late: steps.filter((s) => s.late).length }];
    }).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  }
  payReady(person: string): boolean { return finalPayReady([...this.leavingDoor.done(person)]); }

  // ---- trial time ---------------------------------------------------------------------------------------------------------------
  trial(person: string): PlTrial | null {
    const e = this.w.person(person); if (!e || e.kind === "volunteer" || e.kind === "contractor") return null;
    return this.trials.find((x) => x.person === person) ?? { person, end: probationEnd(HLH, e.joined), reason: "", answer: "", by: "" };
  }
  /** Trial times still open that end soon or have ended without an answer. */
  trialsFor(viewer: string): (PlTrial & { left: number })[] {
    const today = this.w.today();
    return this.w.staff.filter((e) => this.onStaff(e.id) && (this.lookAfter(viewer, e.id) || this.managerOf(e.id) === viewer)).flatMap((e) => { const x = this.trial(e.id); if (!x || x.answer) return []; const left = hrDay(x.end) - hrDay(today); return left >= -HLR.shown_after_days ? [{ ...x, left }] : []; }).sort((a, b) => a.left - b.left);
  }
  trialSoon(left: number): boolean { return left <= HLR.probation.soon_days; }
  answerTrial(person: string, answer: PlAnswer, by: string, reason = "", end = ""): WfRes {
    const x = this.trial(person), e = this.w.person(person); if (!x || !e || x.answer) return hlNo("wf_why_state"); if (by === person) return hlNo("wf_why_own");
    if (!this.lookAfter(by, person) && this.managerOf(person) !== by) return hlNo("wf_why_approver"); if (answer !== "passed" && !reason.trim()) return hlNo("wf_why_reason");
    const next: PlTrial = { ...x, reason: reason.trim(), by };
    if (answer === "extended") { if (!hlDay(end) || end <= x.end || end > probationEnd(HLH, e.joined, HLR.probation.most_months)) return hlNo("lr_why_trial_day"); next.end = end; } else next.answer = answer;
    this.trials = [...this.trials.filter((y) => y.person !== person), next]; this.tell(person, "lr_told_trial"); return hlOk;
  }

  // ---- documents with a last day --------------------------------------------------------------------------------------------------
  addDoc(d: { person: string; kind: string; until: string }, by: string): WfRes {
    if (!this.w.person(d.person)) return hlNo("wf_why_person"); if (!this.lookAfter(by, d.person)) return hlNo(by === d.person ? "wf_why_own" : "wf_why_role"); if (!HLH.expiry.kinds.includes(d.kind)) return hlNo("wf_why_kind"); if (!hlDay(d.until)) return hlNo("wf_why_day");
    const old = this.docs.find((x) => x.person === d.person && x.kind === d.kind); if (old) { if (d.until <= old.until) return hlNo("lr_why_newer"); old.until = d.until; old.by = by; return { ok: true, id: old.id }; }
    const id = this.next("DOC"); this.docs.push({ id, ...d, by }); return { ok: true, id };
  }
  dropDoc(id: string, by: string): WfRes { const d = this.docs.find((x) => x.id === id); if (!d) return hlNo("wf_why_state"); if (!this.lookAfter(by, d.person)) return hlNo("wf_why_role"); this.docs = this.docs.filter((x) => x !== d); return hlOk; }
  docsFor(viewer: string): (PlDoc & { stage: "expired" | number | null; left: number })[] {
    const today = this.w.today(); return this.docs.filter((d) => viewer === d.person || this.lookAfter(viewer, d.person)).filter((d) => this.onStaff(d.person)).map((d) => ({ ...d, stage: expiryStage(HLH, d.until, today), left: hrDay(d.until) - hrDay(today) })).sort((a, b) => a.left - b.left);
  }

  // ---- cases ---------------------------------------------------------------------------------------------------------------------
  openCase(c: { kind: PlCaseKind; about?: string; words: string }, by: string): WfRes {
    const how = (HLR.case_open as unknown as Record<string, readonly string[]>)[c.kind]; if (!how) return hlNo("wf_why_kind"); if (!c.words.trim()) return hlNo("lr_why_empty");
    const about = c.about ?? "", person = about ? this.w.person(about) : undefined; if (about && !person) return hlNo("wf_why_person");
    if (how.includes("hr") ? !about || !this.lookAfter(by, about) : !this.onStaff(by)) return hlNo(how.includes("hr") ? (about ? "wf_why_role" : "wf_why_person") : "lr_why_staff"); if (about && about === by) return hlNo("wf_why_own");
    const quiet = c.kind === "concern", at = this.w.placed(about || by);
    const id = this.next("CASE"); this.cases.push({ id, kind: c.kind, about, by: quiet ? "" : by, country: at?.country ?? "", words: c.words.trim().slice(0, 2000), named: "", steps: [{ step: "opened", day: this.w.today(), by: quiet ? "" : by, note: "" }], outcome: "", reason: "", decidedBy: "" }); return { ok: true, id };
  }
  /** HR for the country, the named investigator, the owner only when named. Never the person it is about, nor the person who raised it. */
  handles(viewer: string, c: PlCase): boolean { if (viewer === c.about || viewer === c.by) return false; if (c.named === viewer) return true; const u = this.w.user(viewer); return u?.role === "hr" && this.w.covers(viewer, c.country); }
  casesFor(viewer: string): (PlCase & { step: string; due: string; late: boolean })[] {
    const today = this.w.today(); return this.cases.filter((c) => this.handles(viewer, c)).map((c) => { const s = c.steps[c.steps.length - 1]!, n = hrCaseDeadline(HLH, s.step, hrDay(s.day)), due = n === null ? "" : hrIso(n); return { ...c, step: s.step, due, late: !!due && due < today }; }).sort((a, b) => ((a.due || "9") < (b.due || "9") ? -1 : 1));
  }
  /** What a person sees of their own: what they raised (its step) and a decision about them (with the way to appeal). Never the notes. */
  myCases(person: string): { id: string; kind: string; step: string; day: string; mine: boolean; outcome: string; reason: string; appeal: boolean }[] {
    return this.cases.filter((c) => c.by === person || (c.about === person && !!c.outcome)).map((c) => { const s = c.steps[c.steps.length - 1]!; return { id: c.id, kind: c.kind, step: s.step, day: s.day, mine: c.by === person, outcome: c.outcome, reason: c.about === person ? c.reason : "", appeal: this.mayAppeal(c, person) }; });
  }
  private mayAppeal(c: PlCase, person: string): boolean { const s = c.steps[c.steps.length - 1]!; return s.step === "decision" && !!c.outcome && (person === c.about || person === c.by) && !c.steps.some((x) => x.step === "appeal") && hrDay(this.w.today()) - hrDay(s.day) <= (HLH.cases.days_per_step["appeal"] ?? 0); }
  name(id: string, who: string, by: string): WfRes { const c = this.cases.find((x) => x.id === id); if (!c || !this.handles(by, c) || by === c.named) return hlNo("wf_why_role"); if (who === c.about || who === c.by) return hlNo("lr_why_named"); if (who !== "owner" && !this.onStaff(who)) return hlNo("wf_why_person"); c.named = who; return hlOk; }
  /** One step on, with a note. The decision needs its answer and reason; after an appeal, somebody who did not decide closes it. */
  moveCase(id: string, by: string, note: string, outcome?: PlOutcome): WfRes {
    const c = this.cases.find((x) => x.id === id); if (!c || !this.handles(by, c)) return hlNo("wf_why_role"); const at = c.steps[c.steps.length - 1]!.step; let to = hrCaseNext(HLH, at); if (!to) return hlNo("wf_why_state");
    if (at === "decision") { if (hrDay(this.w.today()) - hrDay(c.steps[c.steps.length - 1]!.day) <= (HLH.cases.days_per_step["appeal"] ?? 0) && (c.about || c.by)) return hlNo("lr_why_appeal_time"); to = "closed"; }
    if (at === "appeal" && by === c.decidedBy) return hlNo("lr_why_decided"); if (!note.trim()) return hlNo("wf_why_reason");
    if (to === "decision" || at === "appeal") { if (!outcome || !(HLR.case_answers as readonly string[]).includes(outcome)) return hlNo("lr_why_empty"); c.outcome = outcome; c.reason = note.trim(); c.decidedBy = by; for (const p of [c.about, c.by]) if (p) this.tell(p, "lr_told_case"); }
    c.steps.push({ step: to, day: this.w.today(), by, note: note.trim() }); return hlOk;
  }
  appeal(id: string, person: string, words: string): WfRes { const c = this.cases.find((x) => x.id === id); if (!c || !this.mayAppeal(c, person)) return hlNo("wf_why_state"); if (!words.trim()) return hlNo("wf_why_reason"); c.steps.push({ step: "appeal", day: this.w.today(), by: person, note: words.trim() }); return hlOk; }

  // ---- who is away ----------------------------------------------------------------------------------------------------------------
  /** Day by day who is away, of the people in scope and one's own unit: never why. Only days with somebody away. */
  away(viewer: string, from: string, unit = "", days: number = HLR.calendar_days): PlAway[] {
    const out: PlAway[] = [], own = this.w.placed(viewer, from)?.unit; if (!hlDay(from)) return out;
    for (let i = 0; i < days; i++) {
      const day = hrIso(hrDay(from) + i), all = [...this.w.placedOn(day).values()].filter((p) => (p.unit === own || this.w.inScope(viewer, p.id, day)) && (!unit || this.under(p.unit, unit)));
      const names = all.flatMap((p) => { const pol = this.w.policyFor(p.id, day); if (p.away) return [{ id: p.id, name: p.name, half: false }]; if (pol && !this.w.workingDays(pol, day, day)) return []; const q = this.w.leave.find((x) => x.person === p.id && x.state === "approved" && x.from <= day && day <= x.to); return q && !q.minutes ? [{ id: p.id, name: p.name, half: !this.w.awayOn(p.id, day) }] : []; });
      if (names.length) out.push({ day, names, many: names.length * 10000 > HLH.leave.max_away_share_bp * all.length });
    }
    return out;
  }
}
/** The check digits of an account number in the open international form (whole numbers, one character at a time). */
export function hlIban(v: string): boolean { let r = 0; for (const ch of v.slice(4) + v.slice(0, 4)) { const n = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55); for (const d of n) r = (r * 10 + +d) % 97; } return r === 1; }
