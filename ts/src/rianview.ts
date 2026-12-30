/** Open chat and LynkRian's screens (owner, 25 December 2026): the talk, a person's chats, what was used, the owner's choices, drafts and the
 *  hard questions, for every host. All rules come from the engines (rianzap, rianchoice, rianchat, rian); this file only draws and passes on
 *  taps. No DOM: html() returns a string, the host binds data-act (prefix rn:) and data-in (rn:) and redraws on change(). Words: web/rian (rn_).
 *  A model is a function that gives pieces of text; the host hands in the ones that answer now. */
import { copyIconHtml } from "./copyfield.js";
import { RIAN_CHAT } from "./rianchat.generated.js";
import { RIAN_CHOICE } from "./rianchoice.generated.js";
import { RIAN_ZAP } from "./rianzap.generated.js";
import { rcChoose, rcControl, rcCount, rcMeter } from "./rianchoice.js";
import type { RcKind, RcMeter, RcNow, RcPerson, RcPlan, RcRules } from "./rianchoice.js";
import { rhAdded, rhAgain, rhAsked, rhAsText, rhBranch, rhGoOn, rhNext, rhOwnWords, rhPart, rhEdits, rhHelperDelete, rhHelperSave, rhHelperUse, rhLookBack, rhPlanSave, rhPlansDue, rhProjectDelete, rhProjectPut, rhPictured, rhProjectSave, rhShare, rhShareOn, rhSharesFor, rhUnshare, rhVote, rhVotes, rhWay, rhDeleteAll, rhDropFile, rhKeep, rhMark, rhMarkAll, rhDaysBeside, rhBeside, rhChange, rhDelete, rhDoubt, rhFile, rhFinish, rhHistory, rhNew, rhOtherDay, rhOtherName, rhOtherPaper, rhOtherPerson, rhPercentBeside, rhPrompt, rhRemembered, rhRename, rhSay, rhStop, rhToRemember, rhTurnInto, rhWhere, rhWrite, rhWriting } from "./rianchat.js";
import type { RhAnswer, RhChat, RhHelper, RhPlan, RhProject, RhShare, RhProjects, RhSource, RhStores, RhVote, RhWay } from "./rianchat.js";
import { rzAsk, rzOwnDecide, rzOwnEntries, rzOwnPropose, rzTasksFor, rzTaskSave } from "./rianzap.js";
import { pictureHtml } from "./placeholder.js";
import { rsTopic } from "./riansafe.js";
import { RIAN_MEANS } from "./rianmeans.generated.js"; import { RxmHarm, rxmLooks } from "./rianmeans.js"; import { rwTell } from "./riantrades.js";
import { rpText, rpToCheck } from "./rianphoto.js";
import type { RpPiece } from "./rianphoto.js";
import { RIAN_PHOTO } from "./rianphoto.generated.js";
import type { RzAnswer, RzFormKind, RzNear, RzOwn, RzTask } from "./rianzap.js";
import { ReadAloud, easyAct, easyHtml, easyReading, readAloudNote } from "./readaloud.js";
import type { RaVoice } from "./readaloud.js";
import { OUTPUT_KINDS, outputsHtml } from "./outputs.js"; import type { OutDoc, OutputKind } from "./outputs.js";
import { rwChart, rwCode, rwDoc, rwHtml, rwPlain, type RwChartKind } from "./rianrich.js";
import { RgView } from "./riandigestview.js";
import { RydView } from "./riandraw.js";
import type { RydHost } from "./riandraw.js";
import { RvCompare } from "./riancompareview.js";
import { RkTask, rkCan } from "./riantaskview.js";
import type { RkHost } from "./riantaskview.js";
import { rzIndex, rzMatch, rzWords } from "./rianfind.js";
import type { RzEntry, RzIndex } from "./rianfind.js";
import { riAnswer, riAskModel, riHomeDecimal, riOwnDecimal, riNewPack, riNumbersIn, riPlain, riPreview, riStart, riStop, riTake } from "./rian.js";
import type { RiJob, RiPack, RiPrompt } from "./rian.js";
import { rzCommon } from "./rianfind.js";
import { rpWhich, rpTell } from "./rianplans.js";
import { rqTell, rqWaits } from "./rianrecords.js";
import type { RqTrack } from "./rianrecords.js";
import type { RfLook, RfResult } from "./riandocs.js";
import { esc } from "./shell.js";
import type { Icon, T } from "./shell.js";

export type RnModel = (prompt: ReturnType<typeof rhPrompt> & { /** The picture the question is about, for a model that sees. */ picture?: string }, stop: () => boolean) => AsyncIterable<string>;
/** A model that reached the longest answer it may give says so with this; the answer then stops after its last whole sentence and can go on. */
export class RnCut extends Error {}
export interface RnHost {
  t: T; icon: Icon; picture: (place: "header" | "message") => string; number: (plain: string) => string; day: () => string; dayText: (day: string) => string; change: () => void;
  me: { id: string; adult: boolean } & RcPerson; plan: RcPlan; lang: string; langName: string; country: string; trade: string; canRead: readonly string[];
  pack: readonly RzEntry[]; business: () => readonly RzEntry[]; own: RzOwn[]; stores: RhStores; meter: RcMeter; rules: RcRules;
  now: () => { online: boolean; off: readonly string[]; flex: readonly string[]; volt: readonly string[]; own: Readonly<Record<string, readonly string[]>>; server: readonly string[]; ceiling: { limit: number | null; used: number } };
  models: { flex?: RnModel; volt?: RnModel; crux?: (p: RiPrompt) => Promise<string> };
  /** before: the question before this one in the chat, or "". */ records: (question: string, before: string) => readonly RhSource[]; offer: (kind: RzFormKind, said: string) => Readonly<Record<string, unknown>>; onDraft: (d: { kind: RzFormKind; fields: Record<string, string> }) => void;
  flags: (text: string) => readonly string[]; pickFile: (got: (name: string, file: RfResult) => void) => void; person: () => void; help: () => void; cruxPlace: () => string;
  /** The business's own records for the one-tap tasks; without them a task is asked like any question. */
  tasks?: RkHost["tasks"];
  /** A made-up photo to try the check with, where no business's own computer is connected. */
  samplePhoto?: () => { name: string; file: RfResult };
  /** What a person waits for, as their Track page says it now. */
  waits?: () => readonly RqTrack[];
  /** What the person asked LynkAssist to remember, on the page What LynkAssist remembers. keep gives the word that says what happened. */
  memory?: { lines: () => readonly string[]; keep: (text: string) => "rn_mem_done" | "rn_mem_off" | "rn_mem_secret" | "rn_mem_no"; forget: (line: string) => void; on: () => boolean; turn: (on: boolean) => void };
  /** Makes a picture on the business's own computer, and hands it over as a file. */
  draw?: NonNullable<RydHost["make"]>; keepPicture?: (name: string, src: string) => void;
  /** The voice that reads aloud; the device's own when not given. */
  voice?: RaVoice;
  /** Hands the person a file with their chats, made on this device. */
  save?: (name: string, text: string) => void;
  /** An answer as a document: print, PDF, Word, Excel or CSV (ts/src/outputs.ts). */
  output?: (doc: OutDoc, kind: OutputKind) => void;
  /** Whether this country's tax rules are confirmed by its lawyer and accountant; until then an answer about tax says so. */
  ruleKnown?: () => boolean;
  /** The owner's page for this very computer (ts/src/rianownview.ts), on pages that run on a business's own computer. */
  shop?: { title: string; html: (counted: string) => string; act: (a: string) => void; input: (name: string, value: string) => void; leave: () => void; used: () => number };
  /** The meaning finder on the business's own computer (services/rian_meaning.py), where it has one: which ready questions are near in meaning. */
  near?: (question: string, lang: string) => Promise<RzNear>;
  /** The quick starts people saved here, their own and those shared with the team. */
  saved?: RzTask[];
}
type RnScreen = "chat" | "history" | "use" | "controls" | "crux" | "compare" | "digest" | "own" | "project" | "helper" | "files" | "at" | "shared" | "draw";
interface RnBeside { zap: RzAnswer | null; why: string | null; next: string[]; back: boolean; tried: string[]; /** What the person could also ask, worked out once for these words. */ also?: { of: string; asks: string[] } }
const RN_ROLES = ["manager", "cashier", "stock_staff", "accountant"] as const, RN_SUBJECTS = ["chat", "write", "ideas", "translate", "study", "document"] as const;

/** The line of a paper a figure stands on, to show beside it. */
const rnLine = (text: string, value: string): string => { const lines = text.split("\n"); return lines.find((l) => riNumbersIn(l).some((v) => riPlain(v) === value)) ?? lines[0]!; };

/** The keys on a computer (ts/src/riandemo.ts presses them), each with the word of what it does. */
export const RN_KEYS = [["Enter", "rn_send"], ["Ctrl + /", "rn_keys"], ["Ctrl + K", "rn_search"], ["Ctrl + Shift + O", "rn_new"], ["Ctrl + Shift + ;", "rn_copy"], ["Shift + Esc", "rn_text_hint"], ["\u2191", "rn_change"], ["\u2192", "rn_next"], ["Esc", "rn_stop"]] as const;

/** An example for each field of a draft that takes words. */
const RN_HINT: Readonly<Record<string, string>> = { customer: "rn_h_name", who: "rn_h_name", supplier: "rn_h_supplier", what: "rn_task_chase_late" };

export class RianView {
  screen: RnScreen = "chat"; chat: RhChat; text = ""; search = ""; /** The archived chats are shown. */ away = false; onlyHere = false; note = ""; /** The answer whose figures are looked up again. */ looked = -1; ask: "" | "more" | "all" | "delete" | "title" | "wrong" | "into" | "read" | "save" | "move" | "mem" | "nopj" | "vote" | "acts" | "file" | "mate" | "shareit" = ""; typed = ""; keeping = -1; share = false; changing: number | null = null; showing: Record<number, number> = {};
  draft: { kind: RzFormKind; fields: Record<string, string>; saved: boolean } | null = null; later: string[] = []; task: RkTask | null = null; readonly pair: RvCompare; readonly digest: RgView; readonly draws: RydView; readonly aloud: ReadAloud;
  crux: { q: string; docs: string; job: RiJob | null; step: "ask" | "see" | "work" | "done"; why: string | null } = { q: "", docs: "", job: null, step: "ask", why: null };
  /** What the person marked on the screen, and the part the next question is about. */
  picked = ""; part = ""; private about: string | null = null; private pj: { id: string; name: string; how: string; starts: string; shared: boolean } | null = null;
  /** The answer that is shown as a chart, the text being changed with what it was before, a question for a set time, and what was asked while the person did something else. */
  private charted = -1; /** The next question goes to the larger model. */ private larger = false; private chartKind: RwChartKind = "bars"; private chartCol = 0; /** How long only the next answer is. */ private brief: RhWay["length"] | null = null; private edit: { text: string; past: string[] } | null = null; private at = { ask: "", every: "day" as RhPlan["every"], weekday: 0, time: "08:00" }; news: { ask: string; chat?: string; task?: string }[] = []; private readonly fresher = new Set<string>();
  private beside = new Map<string, RnBeside>(); private pack: RzIndex; private n = 0; private halt = false; private cruxPack: RiPack = riNewPack("crux_30");
  constructor(readonly h: RnHost) { this.pack = rzIndex(h.pack, true); this.pair = new RvCompare({ ...h, pickFile: (got) => this.pick(got), pick: (pages) => this.reader(pages) }); this.digest = new RgView({ ...h, pickFile: (got) => this.pick(got), pick: (pages) => this.reader(pages) }); this.draws = new RydView({ t: h.t, icon: h.icon, change: h.change, flags: h.flags, help: h.help, ...(h.draw ? { make: h.draw } : {}), ...(h.keepPicture ? { keep: h.keepPicture } : {}), may: () => { const p = rcChoose({ zap: "none", kind: "picture", pages: 0, lang: h.lang, country: h.country, clear: true, asked_back: true, unsure: [], crux: false }, this.nowOf()); return p.do === "stop" ? p.why : null; } }); this.aloud = new ReadAloud(() => h.change(), h.voice); this.chat = this.fresh(true); }

  // ---- the talk ----
  private fresh(kept: boolean): RhChat { let id: string; do { id = `chat-${++this.n}`; } while (Object.hasOwn(this.h.stores.chats, id)); return rhNew(id, this.h.me.id, this.h.day(), kept, riHomeDecimal(this.h.lang, this.h.country)); }
  private side(n = this.chat.turns.length - 1): RnBeside { const k = `${this.chat.id}|${n}`, held = this.beside.get(k) ?? { zap: null, why: null, next: [], back: false, tried: [] }; this.beside.set(k, held); return held; }
  private nowOf(): RcNow { const n = this.h.now(); return { ...n, plan: this.h.plan, rules: this.h.rules, person: this.h.me, only_here: this.onlyHere, used: { volt_day: this.h.meter.volt_day, crux_month: this.h.meter.crux_month }, pack: this.h.meter.pack }; }
  private kind(): RcKind { return this.chat.files.length || this.behind().length ? "document" : "chat"; }
  private last(): RhAnswer { return this.chat.turns[this.chat.turns.length - 1] as RhAnswer; }
  private question(): string { for (let i = this.chat.turns.length - 1; i >= 0; i--) { const t = this.chat.turns[i]!; if (t.who === "person") return t.text; } return ""; }
  /** How this person likes answers, and their projects: kept with their chats. */
  private get way(): RhWay | null { return (this.h.stores["ways"]?.[this.h.me.id] as RhWay | undefined) ?? null; }
  private get projects(): RhProjects { return (this.h.stores["projects"] ??= {}) as RhProjects; }
  private get project(): RhProject | null { const id = this.chat.project; return id !== undefined && Object.hasOwn(this.projects, id) ? this.projects[id]! : null; }
  private get helpers(): Record<string, RhHelper> { return (this.h.stores["helpers"] ??= {}) as Record<string, RhHelper>; }
  private get helper(): RhHelper | null { const id = this.chat.helper; return id !== undefined && Object.hasOwn(this.helpers, id) ? this.helpers[id]! : null; }
  private get plansAt(): Record<string, RhPlan> { return (this.h.stores["plans"] ??= {}) as Record<string, RhPlan>; }
  /** Every file this chat may read beside its own: its project's and its helper's. */
  private behind(): { name: string; passages: string[] }[] { return [...(this.project?.files ?? []), ...(this.helper?.files ?? [])]; }
  /** Asks what the person set for this time, beside what they are doing; the answer waits for them. A question answered from the records is only named: it is worked out when they open it, so it is never old. */
  async tick(day: string, minute: number): Promise<void> {
    for (const id of rhPlansDue(this.plansAt, this.h.me.id, day, minute)) {
      const ask = this.plansAt[id]!.ask, task = this.starts(ask); if (task) { this.news.push({ ask, task }); this.h.change(); continue; }
      const own = new RianView(this.h); own.beside = this.beside; await own.send(ask); if (own.chat.turns.length) { this.news.push({ ask, chat: own.chat.id }); this.fresher.add(own.chat.id); this.h.change(); }
    }
  }
  private setWay(change: { length?: RhWay["length"]; about?: string; tone?: string; back?: boolean }): void {
    const w = this.way, r = rhWay(change.length ?? w?.length ?? "usual", change.about ?? w?.about ?? "", change.tone ?? w?.tone ?? "usual", change.back ?? w?.back ?? false); if (!r.ok) { this.note = this.whyNot(r.why); return; }
    (this.h.stores["ways"] ??= {})[this.h.me.id] = r.way; if (change.about !== undefined) this.about = null; this.note = this.h.t("rn_saved");
  }
  private whyNot(why: string): string { return this.h.t(why === "help" ? "rn_help" : why === "secret" ? "rn_mem_secret" : why === "too_many" ? "rn_mem_no" : `rn_why_${why}`); }
  /** A typed question that is one of the quick starts ("Who owes me money?") opens it, worked out from the records; only for who may see it. */
  private starts(text: string): string | null {
    const h = this.h; if (!h.tasks || this.changing !== null || this.chat.files.length) return null; const plain = rzCommon(this.pack);
    if (h.own.length && rzMatch(rzIndex(rzOwnEntries(h.own)), text, plain).kind === "sure") return null;
    const may = rzTasksFor(h.trade, h.me.role, h.canRead).filter((k) => k !== "price_change" && rkCan(k, { tasks: h.tasks! })); if (!may.length) return null;
    const m = rzMatch(rzIndex(may.map((k) => ({ id: k, qs: [h.t(`rn_task_${k}`), ...(k === "chase_late" ? [h.t("rn_hint")] : []), ...(k === "rent_due" ? [] : h.t(`rn_tq_${k}`).split(", "))], a: k, source: "records" }))), text, plain); return m.kind === "sure" ? m.ids[0]! : null;
  }
  private readonly ordinary = { flex: new Set<string>(), volt: new Set<string>() };   // questions each model has found ordinary, only while this page is open
  private remember(text: string): void { const r = this.h.memory!.keep(text); this.note = this.h.t(r) + (r === "rn_mem_done" ? ` ${text}` : ""); this.h.change(); }
  async send(text: string): Promise<void> {
    const look = this.looking, keep = !look && this.h.memory && this.changing === null && !this.part ? rhToRemember(text, [this.h.t("rn_mem_lead"), this.h.t("rn_mem_short"), ...((RIAN_CHAT.remembered.also as Record<string, readonly string[]>)[this.h.lang] ?? [])]) : null; if (keep) { this.text = ""; this.ask = ""; this.remember(keep); return; }
    const start = this.part || look ? null : this.starts(text); if (start) { this.text = ""; this.ask = ""; this.note = ""; this.startTask(start); this.h.change(); return; }
    const said = this.changing === null ? rhSay(this.chat, text, this.h.day(), this.h.me.adult, this.h.flags(text)) : rhChange(this.chat, this.changing, text, this.h.day(), this.h.me.adult, this.h.flags(text));
    this.note = said.ok ? "" : this.h.t(`rn_why_${said.why}`); if (!said.ok) { this.h.change(); return; }
    if (look && !said.help) { rhPictured(this.chat, look.name, look.film); this.pics.set(this.chat.id, look); this.looking = null; }
    const part = this.part && rhPart(this.chat, this.part); this.part = ""; this.text = ""; this.ask = ""; this.draft = null; this.task = null; this.changing = null; this.showing = {}; if (this.chat.kept) this.h.stores.chats[this.chat.id] = this.chat; this.h.me.today++;
    if (said.help) { this.h.change(); return; }
    const larger = this.larger; this.larger = false; await this.reply(larger ? ["flex"] : [], !!part, false, larger);
  }
  /** A question about a price, what is in stock or what a customer owes, answered from the records of this moment; and one about what a plan of LynkOmni gives, from the price list itself. The business's own approved answer comes first. */
  private plans(q: string, zap: RzAnswer): RzAnswer {
    if (zap.kind === "sure" && zap.from !== "pack") return zap; const h = this.h, own = h.tasks && !this.alone ? rqTell(q, h.tasks.records(), { t: h.t, money: h.tasks.money, count: (n) => h.number(String(n)), day: h.dayText, today: h.day(), canRead: h.canRead, role: h.me.role }) : h.waits ? rqWaits(q, h.waits(), h.t) : null;
    if (own) return { ...zap, kind: "sure", from: "business", id: "records", q: own.q, a: own.a, source: "records", options: [] }; const f = rpWhich(q, h.t, rzCommon(this.pack)); if (!f) return zap;
    const said = rpTell(f, h.t, h.lang, h.pack.find((e) => e.id === `where-${f.family}`)?.a ?? ""); return { ...zap, kind: "sure", from: "pack", id: `plan-${f.family}`, q: said.q, a: said.a, source: "services/billing.py", options: [] };
  }
  /** What the person asked to remember and stands near this question. */
  private mem(q: string): string[] { const l = this.h.memory?.lines() ?? []; return rhRemembered(q, l, rzCommon(this.pack)).map((i) => l[i]!); }
  /** The records for a question, which may go on with whom or what the question before it named ("Write her a reminder"). at: where the question stands in the chat. */
  private readFor(q: string, at = this.chat.turns.length - 1): readonly RhSource[] {
    const T = this.chat.turns; let i = Math.min(at, T.length - 1); while (i >= 0 && !(T[i]!.who === "person" && T[i]!.text === q)) i--; let before = ""; for (i--; i >= 0 && !before; i--) if (T[i]!.who === "person") before = T[i]!.text;
    return this.h.records(q, before);
  }
  private recordsOf(q: string, at?: number): RhSource[] { const mem = this.mem(q); return [...this.behind().flatMap((f) => f.passages.map((text) => ({ name: f.name, text }))), ...this.readFor(q, at), ...(this.way?.back ? rhLookBack(this.h.stores.chats, this.h.me.id, this.chat.id, q, rzCommon(this.pack)) : []), ...(mem.length ? [{ name: this.h.t("rn_mem_title"), text: mem.join("\n") }] : [])]; }
  /** skipZap: the person saw Zap's choices and wants the model. chosen: the larger model was picked before asking; a sure ready answer still comes first, since no model knows it better. */
  private async reply(unsure: string[], skipZap: boolean, askedBack: boolean, chosen = false): Promise<void> {
    const h = this.h, q = this.question(), at = this.chat.turns.length - 1, b = this.side(at), n = h.now(), zap = this.plans(q, rzAsk(q, rzIndex(rzOwnEntries(h.own)), rzIndex(h.business()), this.pack, { ai: true, online: n.online, tasks: true }));
    Object.assign(b, { zap: null, why: null, next: zap.next, back: false, tried: unsure }); let subject = this.kind() === "document" || this.readFor(q).length || /\p{N}/u.test(q) || rsTopic(q, h.lang) ? "records" : "ideas";   // a tax rate that stands nowhere is never shown
    const asks = this.chat.turns[at - 1], pic = this.pics.get(this.chat.id), about = (): boolean => asks?.who === "person" && asks.picture !== undefined;
    if (about() && !pic) { const t = this.last(); t.state = "done"; t.check = "checked"; this.note = h.t("rn_see_kept"); h.change(); return; }   // the picture went when the chat was left
    if (!about() && !(!skipZap && (chosen ? zap.kind === "sure" : !unsure.length && zap.kind !== "none")) && pic && !(asks?.who === "person" && asks.whole) && !this.chat.files.length && !this.readFor(q).length) rhPictured(this.chat, pic.name, pic.film);   // a question after it is still about it
    if (!about() && !skipZap && (chosen ? zap.kind === "sure" : !unsure.length && zap.kind !== "none")) {
      b.zap = zap; const t = this.last(); t.state = "done"; t.model = "zap"; t.place = "device"; t.check = "checked"; if (zap.kind === "sure") t.text = zap.a!; h.change(); return;
    }
    if (about()) subject = "ideas";
    const pick = rcChoose({ zap: "none", kind: about() ? "picture" : this.kind(), pages: [...this.chat.files, ...this.behind()].reduce((s, f) => s + Math.ceil(f.passages.join("").length / 3000), 0), lang: h.lang, country: h.country, clear: rzWords(q).length > 1, asked_back: askedBack || this.chat.turns.length > 2, unsure: about() ? [] : unsure, crux: false }, this.nowOf());
    const model = pick.model === "flex" || pick.model === "volt" ? h.models[pick.model] : undefined;
    if (this.last().lead && (pick.do !== "answer" || !model)) { rhStop(this.chat); b.why = pick.do === "stop" ? pick.why : "busy"; h.change(); return; }   // nothing can go on now: what stands there stays
    if (!about() && (pick.do === "stop" || pick.do === "answer" && !model) && this.mem(q).length) {                                  // no model answers now: what the person asked to remember still does
      b.zap = { ...zap, kind: "sure", from: "remembered", id: "remembered", q: h.t("rn_mem_title"), a: this.mem(q).join("\n"), source: "remembered", options: [] }; const t = this.last(); t.text = b.zap.a!; t.state = "done"; t.model = "zap"; t.place = "device"; t.check = "checked"; h.change(); return;
    }
    if (!about() && (pick.do !== "answer" || !model) && h.near && !skipZap && zap.kind === "none") {                                   // no model answers now: the choices nearest in meaning, before saying there is nothing
      const t = this.last(), near = await h.near(q, h.lang).catch(() => []); if (this.last() !== t || t.state === "done" || t.state === "stopped") return;
      const found = rzAsk(q, rzIndex(rzOwnEntries(h.own)), rzIndex(h.business()), this.pack, { ai: true, online: n.online, tasks: true }, near);
      if (found.kind === "close") { b.zap = found; b.next = found.next; t.state = "done"; t.model = "zap"; t.place = "business_computer"; t.check = "checked"; h.change(); return; }
    }
    if (pick.do !== "answer" || !model) { const t = this.last(); t.state = "done"; t.check = "checked"; b.back = pick.do === "ask_back"; b.why = pick.do === "stop" ? pick.why : pick.do === "answer" ? "busy" : null; h.change(); return; }
    this.halt = false; const brief = this.brief; this.brief = null; const records = about() ? [] : this.recordsOf(q), chat = this.chat, turn = this.last(), mine = (): boolean => !this.halt && chat.turns[chat.turns.length - 1] === turn; h.change();
    if (subject === "records") rhDoubt(chat, h.t("rn_rq_gain"), h.t("rn_rq_costs"), records);
    try { for await (const piece of rxmLooks(model, q, h.lang, RIAN_MEANS.open[pick.model!] ?? [], this.ordinary[pick.model as "flex" | "volt"])({ ...rhPrompt(chat, h.langName, records, undefined, rwTell(h.trade, h.lang, (x) => h.t(`rn_w_${x}`)) + rhOwnWords(brief ? { about: "", ...this.way, length: brief } : this.way, this.project, this.helper, !!this.chat.study)), ...(about() ? { picture: pic!.src } : {}) }, () => !mine())) { if (!mine() || !rhWrite(chat, piece, subject, records)) break; h.change(); } }
    catch (e) {
      if (e instanceof RxmHarm) { if (chat.turns[chat.turns.length - 1] === turn) { turn.text = ""; turn.raw = ""; turn.state = e.why === "help" ? "help" : "done"; turn.check = "checked"; if (e.why === "harmful") b.why = "harmful"; h.change(); } return; }   // nothing is counted
      if (!(e instanceof RnCut)) b.why = "machine"; rhStop(chat);
    }
    if (chat.turns[chat.turns.length - 1] !== turn) return;
    const r = rhFinish(chat, subject, pick.model!, pick.place!, records); if (pick.counts) rcCount(h.meter, h.plan, `${chat.id}|${at}|${turn.before.length}`, pick.model!, r.answered, h.day()); h.change();
  }
  /** The last answer once more in simpler words: a question of its own, so the first answer stays beside it and every figure is checked again. */
  private async simpler(): Promise<void> {
    for (const s of Object.values(this.ordinary)) s.add(this.h.t("rn_simpler"));   // LynkOmni's own words, not the person's
    if (rhWriting(this.chat) || !this.last()?.text) return; const said = rhSay(this.chat, this.h.t("rn_simpler"), this.h.day(), this.h.me.adult, []); if (!said.ok) { this.note = this.h.t(`rn_why_${said.why}`); return; }
    this.ask = ""; this.draft = null; this.aloud.stop(); this.h.me.today++; await this.reply([], true, true);
  }
  /** An answer that stopped early goes on where it stopped; it is still the same answer and counts once. */
  private async goOn(): Promise<void> { if (!rhGoOn(this.chat)) return; this.ask = ""; this.note = ""; this.aloud.stop(); await this.reply([], true, true); }
  /** The words marked in the box of the text, or "" for all of it. */
  private marked(text: string): string { const e = typeof document === "undefined" ? null : document.getElementById("rn-edtext") as HTMLTextAreaElement | null; return e && e.selectionEnd > e.selectionStart && e.value === text ? text.slice(e.selectionStart, e.selectionEnd).trim() : ""; }
  /** Changes the text in the box as the person asks: a question of its own in the chat, whose checked answer becomes the new text. */
  private async editAsk(): Promise<void> {
    const e = this.edit, h = this.h, ask = this.typed.trim() || h.t("rn_edit_hint"); if (!e || rhWriting(this.chat)) return; const said = rhSay(this.chat, ask, h.day(), h.me.adult, h.flags(ask)); if (!said.ok) { this.note = h.t(`rn_why_${said.why}`); return; }
    if (said.help) { this.edit = null; return; } const mark = this.marked(e.text); rhEdits(this.chat, e.text, mark); this.typed = ""; this.note = ""; this.aloud.stop(); h.me.today++; const chat = this.chat, at = chat.turns.length - 1; await this.reply([], true, true);
    const now = chat.turns[at]; if (this.edit === e && now?.who === "assistant" && now.state === "done" && now.text) { e.past.push(e.text); e.text = mark && mark !== e.text.trim() ? e.text.replace(mark, () => rwPlain(now.text)) : rwPlain(now.text); h.change(); }
  }
  /** What the person could also ask after the newest answer: questions with a ready answer, so no model is asked. */
  private alsoAsk(i: number, text: string): string[] {
    const b = this.side(i), h = this.h, of = `${h.lang}|${text}`; if (b.also?.of === of) return b.also.asks; const may = h.tasks ? rzTasksFor(h.trade, h.me.role, h.canRead).filter((k) => k !== "price_change" && rkCan(k, { tasks: h.tasks! })) : [];
    const all = [...new Set([...may.map((k) => h.t(`rn_task_${k}`)), ...[...rzOwnEntries(h.own), ...h.business(), ...h.pack].filter((e) => e.a !== null).map((e) => e.qs[0]!)])], asks = rhNext(this.chat, i, all, rzCommon(this.pack)).map((n) => all[n]!); b.also = { of, asks }; return asks;
  }
  open(id: string): void { const c = this.h.stores.chats[id]; if (c && c.by === this.h.me.id) { this.leave(); this.chat = c; this.screen = "chat"; this.fresher.delete(id); this.news = this.news.filter((n) => n.chat !== id); } }
  /** A file the person chose, dropped on the chat or pasted. */
  take(name: string, f: RfResult): void { if (!f.ok) this.note = this.h.t(f.why === "none" ? "rn_ph_none" : `rn_doc_${f.why}`); else this.joined(name, f, rhFile(this.chat, name, f.text), RIAN_CHAT.files.max); this.h.change(); }
  /** Says what became of a file that was handed in. */
  private joined(name: string, f: RfResult & { ok: true }, r: ReturnType<typeof rhFile>, most: number): void { const t = this.h.t; this.note = r.ok ? t(r.left_out ? "rn_file_part" : "rn_file_added", { name }) : t(r.why === "orders" ? "rn_file_bad" : r.why === "too_many" ? "rn_file_many" : "rn_file_empty", { n: most }); if (r.ok && f.left_out) this.note += ` ${t("rn_doc_part", { n: f.pages })}`; }
  /** Copies of chats this person may read, and the one that is open. */
  private seen = "";
  private shares(): RhShare[] { return this.alone ? [] : rhSharesFor(this.h.stores, this.h.me.id, this.h.me.role, this.h.day()); }
  private sharedHtml(): string {
    const t = this.h.t, x = this.shares().find((s) => s.id === this.seen); if (!x) return `<p class="rn-dim">${esc(t("rn_none_found"))}</p>`;
    return `<section class="rn-card"><h3 dir="auto">${esc(x.title)}</h3><p class="rn-dim">${esc(this.shareLine(x))}</p><div class="rn-row">${this.b("shareon", "rn_sh_on", { icon: "ui-plus", cls: "rn-go" })}${x.by === this.h.me.id || this.h.me.role === "owner" ? this.b(`unshare:${esc(x.id)}`, "rn_sh_end", { icon: "ui-close", cls: "rn-plain" }) : ""}</div></section>
      ${x.turns.map((m) => (m.who === "person" ? `<div class="rn-me"><p dir="auto">${esc(m.text)}</p></div>` : `<div class="rn-it">${this.h.picture("message")}<div class="rn-col">${rwHtml(m.text, esc, (n) => copyIconHtml(t, { name: "LynkAssist", value: rwCode(m.text, n) }))}</div></div>`)).join("")}<p class="rn-tiny">${esc(t("rn_can_be_wrong"))}</p>`;
  }
  private shareLine(x: RhShare): string { const role = RN_ROLES.find((r) => r === x.role); return [x.by !== this.h.me.id && role ? this.h.t(`rn_role_${role}`) : "", this.h.dayText(x.day), this.h.t("rn_sh_until", { day: this.h.dayText(x.until) })].filter((w) => w).join(" · "); }
  private rows(away: boolean): ReturnType<typeof rhHistory> { return rhHistory(this.h.stores.chats, this.h.me.id, this.h.plan, this.h.day(), "", away); }
  private leave(): void { this.halt = true; this.larger = false; this.pics.delete(this.chat.id); this.looking = null; this.chosen = null; this.looked = -1; this.digest.leave(); this.draws.leave(); this.pair.leave(); this.aloud.stop(); if (rhWriting(this.chat)) rhStop(this.chat); this.note = ""; this.ask = ""; this.part = ""; this.edit = null; this.charted = -1; this.draft = null; this.task = null; this.changing = null; this.showing = {}; }

  // ---- hard questions ----
  private docs(): { name: string; text: string }[] { return this.crux.docs.trim() ? [{ name: this.h.t("rn_crux_docs"), text: this.crux.docs }] : []; }
  private onServer(): boolean { return this.h.cruxPlace() === "lynkomni_server"; }
  private cruxLeft(): number { return Math.max(0, RIAN_CHOICE.plans[this.h.plan].crux_month - this.h.meter.crux_month) + this.h.meter.pack; }
  private async work(): Promise<void> {
    const h = this.h, x = this.crux, ask = h.models.crux, job = riStart(x.q, this.docs(), h.cruxPlace(), { pack: this.cruxPack, home: riHomeDecimal(h.lang, h.country) }); if (!job.ok || !ask) { x.why = job.ok ? "busy" : job.why; h.change(); return; }
    x.job = job; x.step = "work"; h.change();
    try { for (let p = riAskModel(job); p && x.job === job; p = riAskModel(job)) { riTake(job, await ask(p)); h.change(); } } catch { riStop(job); x.why = "machine"; }
    if (x.job !== job) return; x.step = "done";
    const got = riAnswer(job).asks.some((a) => a.outcome === "answered" || a.outcome === "not_in_documents") || job.state === "stopped" && x.why === null; if (this.onServer()) rcCount(h.meter, h.plan, `crux-${++this.n}`, "crux", got, h.day()); h.change();
  }

  /** The model that reads a long document, chosen and counted like any other question. */
  private reader(pages: number): ReturnType<ConstructorParameters<typeof RgView>[0]["pick"]> {
    const h = this.h, p = rcChoose({ zap: "none", kind: "document", pages, lang: h.lang, country: h.country, clear: true, asked_back: true, unsure: [], crux: false }, this.nowOf()), model = p.model === "flex" || p.model === "volt" ? h.models[p.model] : undefined; if (p.do !== "answer" || !model) return { why: p.why ?? "busy" };
    return { model: async (x, stop) => { let out = ""; for await (const piece of model({ system: x.system, messages: [{ role: "user", content: x.user }] }, stop)) { if (stop()) break; out += piece; } return out; }, done: (answered) => { if (p.counts) rcCount(h.meter, h.plan, `digest-${++this.n}`, p.model!, answered, h.day()); } };
  }

  // ---- a photo or a scan ----
  /** A figure in a photo that may be misread is typed by the person first; what stays empty is not used. */
  photo: { name: string; file: RfResult & { ok: true }; rows: RpPiece[][]; answers: Record<string, string>; got: (name: string, file: RfResult) => void } | null = null;
  private pick(got: (name: string, file: RfResult) => void): void { this.trial = null; this.h.pickFile((name, f) => this.picked1(name, f, got)); }
  /** Where a photo could not be read here: what to do with the sample one. */ private trial: ((name: string, file: RfResult) => void) | null = null;
  /** A picture somebody chose, before it is said what to do with it; the one the next question is about; and those this open chat looks at. None of them is ever kept. */
  private chosen: { name: string; f: RfResult } | null = null; private looking: (RfLook & { name: string }) | null = null; private readonly pics = new Map<string, RfLook & { name: string }>();
  /** What was chosen, dropped or pasted: a picture is asked about first, anything else joins the chat. */
  handed(name: string, f: RfResult): void { if (f.look?.film) { this.looking = { ...f.look, name }; this.note = this.h.t("rn_see_silent"); this.h.change(); } else if (f.look) { this.chosen = { name, f }; this.note = ""; this.h.change(); } else this.picked1(name, f, (n, g) => this.take(n, g)); }
  private chosenHtml(): string { const t = this.h.t, c = this.chosen!; return `<section class="rn-card"><h3>${esc(t("rn_see_lead"))}</h3><div class="rn-photo">${pictureHtml(c.f.look!.src, c.name, c.f.look!.ratio)}</div><p class="rn-dim">${esc(t("rn_see_kept"))}</p><div class="rn-row">${this.b("seeask", "rn_see_ask", { cls: "rn-go" })}${this.b("seeread", "rn_see_read", { icon: "ui-doc" })}${this.b("seeno", "rn_back", { cls: "rn-plain" })}</div></section>`; }
  private lookHtml(): string {
    const l = this.looking;
    return l ? `<div class="rn-about rn-look"><div class="rn-photo">${pictureHtml(l.src, l.name, l.ratio)}</div><q dir="auto">${esc(l.name)}</q>${this.iconB("seedrop", "ui-close", "rn_remove")}</div>` : "";
  }
  private picked1(name: string, f: RfResult, got: (name: string, file: RfResult) => void): void {
    if (!f.ok && f.why === "none") { this.trial = got; got(name, f); return; }
    if (!f.ok || !f.photo) return got(name, f); if (!rpToCheck(f.photo).length) return got(name, { ...f, text: rpText(f.photo, {}) }); this.photo = { name, file: f, rows: f.photo, answers: {}, got }; this.h.change();
  }
  private photoHtml(): string {
    const p = this.photo!, t = this.h.t;
    return `<section class="rn-card"><h3>${esc(t("rn_ph_title"))}</h3><p class="rn-dim">${esc(t("rn_ph_lead"))}</p>${p.file.picture ? `<div class="rn-photo">${pictureHtml(p.file.picture.src, p.name, p.file.picture.ratio)}</div>` : ""}${rpToCheck(p.rows).map(([r, i]) => `<div class="rn-seen"><p dir="auto">${p.rows[r]!.map((w, n) => n === i ? `<mark>${esc(w.text)}</mark>` : esc(w.why === "check" ? RIAN_PHOTO.unread : w.text)).join(" ")}</p>${this.field(`ph:${r}.${i}`, t("rn_ph_saw", { n: p.rows[r]![i]!.text }), "0", p.answers[`${r}.${i}`] ?? "", { mode: "decimal" })}</div>`).join("")}<div class="rn-row">${this.b("photouse", "rn_ph_use", { cls: "rn-go" })}${this.b("photono", "rn_back", { cls: "rn-plain" })}</div></section>`;
  }

  // ---- taps ----
  act(a: string): boolean {
    if (!a.startsWith("rn:")) return false; const h = this.h, [, k, x = ""] = /^rn:(\w+)(?::(.*))?$/s.exec(a) ?? [], t = h.t;
    if (k === "send") void this.send(this.looking && !this.text.trim() ? t(this.looking.film ? "rn_see_film" : "rn_see_what") : this.text); else if (k === "say") void this.send(x);
    else if (k === "stop") { this.halt = true; rhStop(this.chat); if (this.crux.job && this.crux.step === "work") riStop(this.crux.job); }
    else if (k === "again") { const tried = this.side().tried; if (rhAgain(this.chat)) { this.showing = {}; void this.reply(tried, true, true); } }
    else if (k === "len") { this.brief = x as RhWay["length"]; return this.act("rn:again"); }
    else if (k === "with") { rhHelperUse(this.chat, this.helpers, h.me.id, this.chat.helper === x ? null : x); this.ask = ""; }
    else if (k === "larger") this.larger = !this.larger;
    else if (k === "bigger") { const p = this.last().model; if (rhAgain(this.chat)) void this.reply(p ? [p] : ["flex"], true, true); }
    else if (k === "ai") { if (rhAgain(this.chat)) void this.reply([], true, true); }
    else if (k === "pick") { const o = this.side().zap?.options.find((o) => o.id === x), all = [...rzOwnEntries(h.own), ...h.business(), ...h.pack], e = o && all.find((e) => e.id === x); if (o && e) { const l = this.last(); l.text = e.a ?? ""; this.side().zap = { kind: e.a === null ? "sign_in" : "sure", from: o.from, id: e.id, q: o.q, a: e.a, source: e.source, options: [], next: this.side().next }; } }
    else if (k === "keep") { const q = this.question(); if (q && !this.later.includes(q)) this.later.push(q); this.note = t("rn_kept_later"); }
    else if (k === "person") h.person(); else if (k === "help") h.help();
    else if (k === "change") { const l = this.chat.turns[Number(x)]; if (l?.who === "person" && !rhWriting(this.chat)) { this.changing = Number(x); this.text = l.text; } }
    else if (k === "nochange") { this.changing = null; this.text = ""; }
    else if (k === "version") { const [n, v] = x.split(".").map(Number); this.showing[n!] = v!; }
    else if (k === "new" || k === "private") { this.leave(); this.chat = this.fresh(k === "new"); if (k === "new" && x.startsWith("h:")) rhHelperUse(this.chat, this.helpers, h.me.id, x.slice(2)); else if (k === "new" && x && Object.hasOwn(this.projects, x)) this.chat.project = x; this.text = ""; this.screen = "chat"; }
    else if (k === "own") { if (h.me.role === "owner") h.shop?.act(x); }
    else if (k === "go") { h.shop?.leave(); this.screen = x as RnScreen; this.note = ""; this.ask = ""; }
    else if (k === "open") this.open(x);
    else if (k === "share_it") { const id = this.freeId((h.stores["shares"] ??= {}), "share"), r = rhShare(h.stores, this.chat, h.me.id, h.me.role, id, h.day()); this.ask = ""; this.note = r.ok ? t("rn_sh_until", { day: h.dayText(this.shares().find((s) => s.id === id)!.until) }) : r.why === "help" ? t("rn_sh_help") : this.whyNot(r.why); }
    else if (k === "shared") { this.leave(); this.seen = x; this.screen = "shared"; }
    else if (k === "unshare") { rhUnshare(h.stores, h.me.id, h.me.role, x); this.ask = ""; if (this.screen === "shared") this.screen = "chat"; }
    else if (k === "shareon") { const id = this.fresh(true).id, c = rhShareOn(h.stores, h.me.id, h.me.role, this.seen, id, h.day()); if (c) { this.leave(); h.stores.chats[id] = c; this.chat = c; this.screen = "chat"; } }
    else if (k === "ask") { this.ask = this.ask === x ? "" : x as typeof this.ask; this.typed = x === "title" ? this.chat.title : ""; }
    else if (k === "rename") { if (rhRename(this.chat, h.me.id, this.typed)) this.ask = ""; }
    else if (k === "delete") { this.leave(); rhDelete(h.stores, this.chat.id, h.me.id); this.chat = this.fresh(true); this.screen = "chat"; }
    else if (k === "wrong") { const l = this.side(), r = rzOwnPropose(h.own, h.me.id, l.zap?.q ?? this.question(), this.typed, h.day(), l.zap?.id ?? null); if (r.ok) { if (h.me.role === "owner") rzOwnDecide(h.own, h.me.id, "owner", r.id!, true); this.ask = ""; this.note = t("rn_wrong_sent"); } else this.note = t("rn_why_empty"); }
    else if (k === "dg") this.digest.act(x);
    else if (k === "dr") this.draws.act(x);
    else if (k === "photouse") { const p = this.photo; this.photo = null; if (p) p.got(p.name, { ...p.file, text: rpText(p.rows, p.answers) }); }
    else if (k === "photono") this.photo = null;
    else if (k === "phototry") { const got = this.trial, s = h.samplePhoto?.(); this.trial = null; this.note = ""; if (got && s) this.picked1(s.name, s.file, got); }
    else if (k === "file" || k === "newfile") { if (k === "newfile") this.screen = "chat"; this.trial = null; h.pickFile((name, f) => this.handed(name, f)); }
    else if (k === "seeask") { const c = this.chosen; this.chosen = null; if (c?.f.look) this.looking = { ...c.f.look, name: c.name }; }
    else if (k === "seeread") { const c = this.chosen; this.chosen = null; if (c) this.picked1(c.name, c.f, (n, g) => this.take(n, g)); }
    else if (k === "seeno") this.chosen = null; else if (k === "seedrop") this.looking = null;
    else if (k === "nofile") rhDropFile(this.chat, Number(x));
    else if (k === "pin" || k === "archive") { const c = h.stores.chats[x] ?? this.chat; rhMark(c, h.me.id, k === "pin" ? "pinned" : "archived", !(k === "pin" ? c.pinned : c.archived)); if (k === "archive" && c.archived && c.id === this.chat.id) { this.leave(); this.chat = this.fresh(true); } this.ask = ""; if (this.away && !this.rows(true).length) this.away = false; }
    else if (k === "away") this.away = !this.away;
    else if (k === "allaway") { const back = this.away; this.leave(); rhMarkAll(h.stores.chats, h.me.id, !back); this.away = false; if (this.chat.archived) this.chat = this.fresh(true); }
    else if (k === "deleteall") { this.leave(); rhDeleteAll(h.stores, h.me.id); this.away = false; this.search = ""; this.chat = this.fresh(true); }
    else if (k === "keepchat") { if (rhKeep(this.chat, h.me.id)) h.stores.chats[this.chat.id] = this.chat; }
    else if (k === "branch") { const id = this.fresh(true).id, c = rhBranch(this.chat, Number(x), id, h.day()); if (c) { this.leave(); if (c.kept) h.stores.chats[id] = c; this.chat = c; } }
    else if (k === "down") { const log = typeof document === "undefined" ? null : document.getElementById("rn-log"); if (log) log.scrollTop = log.scrollHeight; return true; }
    else if (k === "save_chat" || k === "save_all") { const cs = k === "save_chat" ? [this.chat] : [...this.rows(false), ...this.rows(true)].map((r) => h.stores.chats[r.id]!); h.save?.(`LynkAssist ${h.day()}.txt`, rhAsText(cs, t("rn_text_hint"), "LynkAssist")); this.ask = ""; }
    else if (k === "cruxfile") this.pick((name, f) => { if (f.ok) { const own = this.crux.docs.trim(); this.crux.docs = `${own ? `${own}\n\n` : ""}${name}\n${f.text}`; this.crux.why = null; this.note = f.left_out ? t("rn_doc_part", { n: f.pages }) : ""; } else this.note = t(f.why === "none" ? "rn_ph_none" : `rn_doc_${f.why}`); h.change(); });
    else if (k === "into") { const kind = x as RzFormKind, said = this.chat.turns.filter((l) => l.who === "person").map((l) => l.text).join("\n"), d = rhTurnInto(this.chat, kind, h.offer(kind, said), {}); this.draft = { kind, saved: false, fields: Object.fromEntries(Object.keys(RIAN_ZAP.forms.kinds[kind]).map((f) => [f, d.fields[f]?.value ?? ""])) }; this.ask = ""; }
    else if (k === "task") this.startTask(x);
    else if (k === "read") { const [i, v] = x.split(".").map(Number), l = this.chat.turns[i!]; if (l?.who === "assistant") { this.aloud.press(x, rwPlain([...l.before, l.text][v!] ?? ""), h.lang); return true; } }
    else if (k === "easy") easyAct("ra-easy");
    else if (k === "save") { const l = this.chat.turns[Number(x)]; if (l?.who === "person") { this.ask = "save"; this.keeping = Number(x); this.typed = Array.from(l.text.replace(/\s+/g, " ")).slice(0, 40).join("").trim(); this.share = false; this.note = ""; } }
    else if (k === "share") this.share = !this.share;
    else if (k === "memoff") { const l = h.memory?.lines()[Number(x)]; if (l !== undefined) h.memory!.forget(l); }
    else if (k === "memon") h.memory?.turn(!h.memory.on());
    else if (k === "mem") { const l = this.chat.turns[Number(x)]; if (h.memory && l?.who === "person") { this.remember(l.text.slice(0, 200)); return true; } }
    else if (k === "saveit") { const l = this.chat.turns[this.keeping], r = l?.who === "person" ? rzTaskSave(this.saved(), h.plan, h.me.id, this.typed, l.text, this.share && !this.alone) : null; if (r?.ok) { this.ask = ""; this.note = t("rn_file_added", { name: this.typed.trim() }); } else if (r) this.note = t(r.why === "plan_full" ? "rn_ts_full" : r.why === "same_title" ? "rn_ts_same" : "rn_why_empty", { n: String(RIAN_ZAP.tasks.saved[h.plan] ?? "") }); }
    else if (k === "mine") { const s = this.saved()[Number(x)]; if (s && (s.shared || s.by === h.me.id)) void this.send(s.ask); }
    else if (k === "unsave") { const all = this.saved(), s = all[Number(x)]; if (s && (s.by === h.me.id || h.me.role === "owner")) all.splice(Number(x), 1); }
    else if (k === "simpler") void this.simpler(); else if (k === "goon") void this.goOn();
    else if (k === "quote") { if (this.picked.trim()) { this.part = this.picked.replace(/\s+/g, " ").trim(); this.picked = ""; } } else if (k === "nopart") this.part = "";
    else if (k === "length") this.setWay({ length: x as RhWay["length"] }); else if (k === "tone") this.setWay({ tone: x }); else if (k === "lookback") this.setWay({ back: !this.way?.back }); else if (k === "wayok") this.setWay({ about: this.about ?? this.way?.about ?? "" });
    else if (k === "study") { if (this.chat.study) delete this.chat.study; else this.chat.study = true; this.ask = ""; }
    else if (k === "out") { const l = this.last(), kind = OUTPUT_KINDS.find((o) => o === x); if (kind && l?.text) h.output?.(rwDoc(l.text, this.chat.title || "LynkAssist", h.dayText(h.day()), h.lang, /^(?:ar|fa|ur|ps|sd|ckb|ug|he|yi)$/.test(h.lang) ? "rtl" : "ltr"), kind); this.ask = ""; }
    else if (k === "memedit") { const l = h.memory?.lines()[Number(x)]; if (l !== undefined) { this.ask = "mem"; this.keeping = Number(x); this.typed = l; } }
    else if (k === "memsave") { const m = h.memory, l = m?.lines()[this.keeping], now = this.typed.trim(); if (m && l !== undefined && now !== l) { const r = m.keep(now); this.note = t(r); if (r === "rn_mem_done") m.forget(l); if (r === "rn_mem_done") this.ask = ""; } else this.ask = ""; }
    else if (k === "pj" || k === "hp") { const p: RhHelper | null = this.held(k, x); this.aloud.stop(); this.pj = { id: x, name: p?.name ?? "", how: p?.how ?? "", starts: p?.starts?.join("\n") ?? "", shared: p?.shared ?? false }; this.screen = k === "pj" ? "project" : "helper"; this.ask = ""; this.note = ""; }
    else if (k === "pjsave") { const p = this.pj, hp = this.screen === "helper"; if (p) { const id = p.id || this.freeId(hp ? this.helpers : this.projects, hp ? "helper" : "project"), r = hp ? rhHelperSave(this.helpers, h.me.id, id, p.name, p.how, p.starts, p.shared && !this.alone) : rhProjectSave(this.projects, h.me.id, id, p.name, p.how, p.shared && !this.alone); if (r.ok) p.id = id; this.note = r.ok ? t("rn_saved") : this.whyNot(r.why); } }
    else if (k === "pjshare") { if (this.pj) this.pj.shared = !this.pj.shared; }
    else if (k === "pjfile") { const p = this.held(this.screen === "helper" ? "hp" : "pj", this.pj?.id ?? ""); if (p && p.by === h.me.id) this.pick((name, f) => { if (!f.ok) this.note = t(f.why === "none" ? "rn_ph_none" : `rn_doc_${f.why}`); else this.joined(name, f, rhFile(p, name, f.text), RIAN_CHAT.projects.files_max); h.change(); }); }
    else if (k === "pjnofile") { const p = this.held(this.screen === "helper" ? "hp" : "pj", this.pj?.id ?? ""); if (p?.by === h.me.id) p.files.splice(Number(x), 1); }
    else if (k === "pjdelete") { if (this.pj && (this.screen === "helper" ? rhHelperDelete(this.helpers, h.stores.chats, h.me.id, h.me.role, this.pj.id) : rhProjectDelete(this.projects, h.stores.chats, h.me.id, this.pj.id, h.me.role))) { this.pj = null; this.screen = "chat"; this.ask = ""; } }
    else if (k === "up" || k === "dn") { const v = rhVote(h.stores, this.chat, Number(x), k === "up"); this.note = v ? t("rn_vote_kept") : ""; this.ask = v && k === "dn" ? "vote" : ""; }
    else if (k === "why") { const i = this.chat.turns.length - 1; rhVote(h.stores, this.chat, i, false, x); this.note = t("rn_vote_kept"); this.ask = ""; if (x === "long") { this.brief = "short"; return this.act("rn:again"); } if (x === "wrong" && !this.alone) { this.ask = "wrong"; this.typed = ""; } else return this.act(this.last().model === "flex" ? "rn:bigger" : "rn:again"); }   // each reason mends something at once
    else if (k === "chart") { this.charted = this.charted === Number(x) ? -1 : Number(x); this.chartKind = "bars"; this.chartCol = 0; }
    else if (k === "chartas") this.chartKind = x === "line" || x === "shares" ? x : "bars"; else if (k === "chartcol") this.chartCol = Number(x);
    else if (k === "edit") { const l = this.chat.turns[Number(x)]; if (l?.who === "assistant" && l.text) { this.edit = { text: rwPlain(l.text), past: [] }; this.ask = ""; this.typed = ""; } }
    else if (k === "edask") void this.editAsk(); else if (k === "edundo") { const e = this.edit; if (e?.past.length) e.text = e.past.pop()!; } else if (k === "edno") this.edit = null;
    else if (k === "edsave") { if (this.edit) h.save?.(`LynkAssist ${h.day()}.txt`, this.edit.text); }
    else if (k === "fileoff") { const f = this.allFiles()[Number(x)]; if (f) f.drop(); }
    else if (k === "at") { const l = this.chat.turns[Number(x)]; if (x && l?.who === "person") { this.at.ask = l.text; } this.ask = ""; this.note = ""; this.screen = "at"; }
    else if (k === "atsave") { const p = this.at, now = this.minute(), r = rhPlanSave(this.plansAt, h.me.id, this.freeId(this.plansAt, "plan"), p.ask, p.every, p.weekday, p.time, h.day(), now); this.note = r.ok ? t("rn_saved") : this.whyNot(r.why); if (r.ok) p.ask = ""; }
    else if (k === "atoff") { if (this.plansAt[x]?.by === h.me.id) delete this.plansAt[x]; }
    else if (k === "news") { const n = this.news[Number(x)]; if (n) { this.news.splice(Number(x), 1); if (n.chat) this.open(n.chat); else { this.leave(); this.chat = this.fresh(true); this.screen = "chat"; this.startTask(n.task!); } } }
    else if (k === "put") { rhProjectPut(this.chat, this.projects, h.me.id, x || null); this.ask = ""; }
    else if (k === "cmp") this.pair.act(x);
    else if (k === "tk") { if (x === "close") this.task = null; else this.task?.act(x); }
    else if (k === "nodraft") this.draft = null;
    else if (k === "confirm") { const d = this.draft; if (d && Object.values(d.fields).every((v) => v.trim())) { d.saved = true; h.onDraft({ kind: d.kind, fields: { ...d.fields } }); } }
    else if (k === "where") this.looked = this.looked === Number(x) ? -1 : Number(x);
    else if (k === "here") this.onlyHere = !this.onlyHere;
    else if (k === "on") rcControl(h.rules, h.plan, h.me.role, "on", h.rules.on === false);
    else if (k === "role" || k === "subject") { const name = k === "role" ? "roles_off" : "subjects_off", had = h.rules[name] ?? []; rcControl(h.rules, h.plan, h.me.role, name, had.includes(x) ? had.filter((v) => v !== x) : [...had, x]); }
    else if (k === "see") { this.crux.why = null; const p = riPreview(this.crux.q, this.docs(), "business_computer"); if (!p.ok) this.crux.why = p.why; else if (this.onServer() && !this.cruxLeft()) this.crux.why = RIAN_CHOICE.plans[h.plan].crux_month ? "month_used" : "plan"; else this.crux.step = "see"; }
    else if (k === "start") { this.cruxPack = riNewPack("crux_30"); void this.work(); }
    else if (k === "cruxnew") { this.crux = { ...this.crux, q: "", job: null, step: "ask", why: null }; }
    h.change(); return true;
  }
  private held(kind: "pj" | "hp", id: string): RhHelper | null { const m: Record<string, RhHelper> = kind === "pj" ? this.projects : this.helpers; return Object.hasOwn(m, id) ? m[id]! : null; }
  private freeId(m: Readonly<Record<string, unknown>>, what: string): string { let i = 1; while (Object.hasOwn(m, `${what}-${i}`)) i++; return `${what}-${i}`; }
  private minute(): number { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  /** Every file the person gave LynkAssist, with where it is read and how it goes away. */
  private allFiles(): { name: string; where: string; open: string; drop: () => void }[] {
    const me = this.h.me.id, out: ReturnType<RianView["allFiles"]> = [], of = (files: RhProject["files"], where: string, open: string, drop: (k: number) => void): void => files.forEach((f, k) => out.push({ name: f.name, where, open, drop: () => drop(k) }));
    for (const c of Object.values(this.h.stores.chats)) if (c.by === me) of(c.files, c.title || this.h.t("rn_new"), `open:${c.id}`, (k) => rhDropFile(c, k));
    for (const [m, act] of [[this.projects, "pj"], [this.helpers, "hp"]] as const) for (const p of Object.values(m)) if (p.by === me) of(p.files, p.name, `${act}:${p.id}`, (k) => p.files.splice(k, 1)); return out;
  }
  private readonly kept: RzTask[] = [];
  private saved(): RzTask[] { return this.h.saved ?? this.kept; }
  /** A quick start: worked out from the records when they are there, a form for a new invoice or booking, else asked like any question. */
  private startTask(kind: string): void {
    const h = this.h, form = kind === "new_invoice" ? "invoice" : kind === "new_booking" ? "booking" : null; this.task = null; this.draft = null;
    if (form) this.draft = { kind: form, saved: false, fields: Object.fromEntries(Object.keys(RIAN_ZAP.forms.kinds[form]).map((f) => [f, ""])) };
    else if (h.tasks && rkCan(kind, { tasks: h.tasks })) this.task = new RkTask({ ...h, tasks: h.tasks }, kind);
    else void this.send(h.t(`rn_task_${kind}`));
  }
  /** Typing never redraws the box being typed in; true when the host should draw again. */
  input(name: string, value: string): boolean {
    if (name === "rn:text") { this.text = value; return false; } if (name === "rn:typed") { this.typed = value; return false; } if (name === "rn:dridea") { this.draws.idea = value; return false; } if (name === "rn:cruxq") { this.crux.q = value; return false; } if (name === "rn:cruxdocs") { this.crux.docs = value; return false; }
    if (name === "rn:about") { this.about = value; return false; } if (name === "rn:pjname" && this.pj) { this.pj.name = value; return false; } if (name === "rn:pjhow" && this.pj) { this.pj.how = value; return false; } if (name === "rn:pjstarts" && this.pj) { this.pj.starts = value; return false; }
    if (name === "rn:edtext" && this.edit) { this.edit.text = value; return false; } if (name === "rn:atask") { this.at.ask = value; return false; } if (name === "rn:attime") { this.at.time = value; return false; } if (name === "rn:atevery") { this.at.every = value === "week" ? "week" : "day"; return true; } if (name === "rn:atday") { this.at.weekday = Number(value); return false; }
    if (name.startsWith("rn:tk") && this.task) return this.task.input(name.slice(3), value);
    if (name.startsWith("rn:cmp")) { this.pair.input(name.slice(3), value); return false; }
    if (name.startsWith("rn:ph:") && this.photo) { this.photo.answers[name.slice(6)] = value; return false; }
    if (name.startsWith("rn:own:")) { if (this.h.me.role === "owner") this.h.shop?.input(name.slice(7), value); return false; }
    if (name === "rn:search") { this.search = value; return true; }
    if (name === "rn:limit") { const v = value.trim(); rcControl(this.h.rules, this.h.plan, this.h.me.role, "person_day", v === "" ? null : /^[0-9]{1,5}$/.test(v) ? Number(v) : NaN); return false; }
    if (name.startsWith("rn:f:") && this.draft) { this.draft.fields[name.slice(5)] = value; return false; }
    return false;
  }

  // ---- drawing ----
  /** A person's own chat, outside any business: no team, no drafts for a business, nobody to send a correction to. */
  private get alone(): boolean { return this.h.me.role === "person"; }
  private b(act: string, word: string, o: { cls?: string; icon?: string; off?: boolean; pressed?: boolean; /** The button of a form: it says what is missing. */ send?: boolean; vars?: Record<string, string | number> } = {}): string { return `<button type="button" class="${o.cls ?? ""}" data-act="rn:${esc(act)}"${o.send ? " data-send" : ""}${o.cls === "rn-go" ? " data-kb-done" : ""}${o.off ? " disabled" : ""}${o.pressed === undefined ? "" : ` aria-pressed="${o.pressed}"`}>${o.icon ? this.ic(o.icon) : ""}<span>${esc(this.h.t(word, o.vars))}</span></button>`; }
  private ic(id: string): string { return `<span class="ic" aria-hidden="true">${this.h.icon(id)}</span>`; }
  private iconB(act: string, icon: string, word: string, cls = ""): string { return `<button type="button" class="rn-icon ${cls}" data-act="rn:${act}" aria-label="${esc(this.h.t(word))}" title="${esc(this.h.t(word))}">${this.ic(icon)}</button>`; }
  private say(text: string, cls = "", icon = "ui-info"): string { return `<p class="rn-note ${cls}" role="status">${this.ic(icon)}<span>${esc(text)}</span></p>`; }
  private field(name: string, word: string, hint: string, value: string, o: { area?: number; need?: boolean; mode?: string; id?: string; off?: boolean; /** Nothing is sent while this box is empty (ts/src/sendcheck.ts). */ must?: boolean } = {}): string {
    const id = o.id ?? "rn-" + name.replace(/\W/g, "-"), at = `data-in="rn:${name}" autocomplete="off"${o.off ? ' disabled data-why="shown"' : ""}${o.must ? " data-must" : ""}`, example = esc(hint); return `<div class="rn-field${o.need ? " need" : ""}"><label for="${id}">${esc(word)}</label>${o.area ? `<textarea id="${id}" ${at} placeholder="${example}" rows="${o.area}" data-draft="rn-${name}">${esc(value)}</textarea>` : `<input id="${id}" ${at} placeholder="${example}" value="${esc(value)}"${o.mode ? ` inputmode="${o.mode}"` : ""}>`}</div>`;
  }
  html(): string {
    const t = this.h.t, s = this.screen;
    return `<div class="rn"><header class="rn-head">${s === "chat" ? this.h.picture("header") : this.iconB("go:chat", "ui-arrow-left", "rn_back")}<div class="rn-name"><strong>${esc(s === "chat" ? "LynkAssist" : s === "own" ? this.h.shop?.title ?? "" : s === "project" || s === "helper" ? this.held(s === "helper" ? "hp" : "pj", this.pj?.id ?? "")?.name ?? t(s === "helper" ? "rn_hp_new" : "rn_pj_new") : s === "shared" ? t("rn_sh") : s === "files" ? t("rn_files") : s === "at" ? t("rn_at") : t(s === "history" ? "rn_open_history" : s === "use" ? "rn_open_use" : s === "controls" ? "rn_controls" : s === "compare" ? "rn_cmp" : s === "digest" ? "rn_dg" : s === "draw" ? "rn_dr" : "rn_crux"))}</strong>${s === "chat" ? `<span>${esc(t("ch_id_not_person"))}</span>` : ""}</div>
      ${s === "chat" ? this.iconB("go:history", "ui-clock", "rn_open_history", "rn-only-small") + this.iconB("new", "ui-plus", "rn_new", "rn-only-small") + this.iconB("go:use", "ui-settings", "rn_open_use", "rn-only-wide") : ""}</header>
      <div class="rn-main"><aside class="rn-side" aria-label="${esc(t("rn_open_history"))}">${this.sideHtml(false)}</aside>${this.photo ? `<div class="rn-page"><div class="rn-in">${this.photoHtml()}</div></div>` : this.chosen && s === "chat" ? `<div class="rn-page"><div class="rn-in">${this.chosenHtml()}</div></div>` : s === "chat" ? this.talkHtml() : `<div class="rn-page"><div class="rn-in">${s === "history" ? this.sideHtml(true) + this.b("go:use", "rn_open_use", { icon: "ui-settings" }) : s === "use" ? this.useHtml() : s === "own" ? this.ownHtml() : s === "project" || s === "helper" ? this.projectHtml() : s === "shared" ? this.sharedHtml() : s === "files" ? this.filesHtml() : s === "at" ? this.atHtml() : s === "controls" ? this.controlsHtml() : s === "compare" ? this.pair.html() : s === "digest" ? this.digest.html() : s === "draw" ? this.draws.html() : this.cruxHtml()}</div></div>`}</div></div>`;
  }
  /** page: the list as a page of its own (a phone); else the column beside the chat. */
  private sideHtml(page: boolean): string {
    const t = this.h.t, all = this.rows(false), gone = this.rows(true), away = this.away && gone.length > 0, found = rhHistory(this.h.stores.chats, this.h.me.id, this.h.plan, this.h.day(), this.search, away), id = page ? "rn-search" : "rn-search-side", any = all.length + gone.length > 0;
    const row = (c: (typeof found)[number]): string => `<li><button type="button" data-act="rn:open:${esc(c.id)}"${c.id === this.chat.id ? ' aria-current="true"' : ""}><span>${esc(c.title)}</span>${this.fresher.has(c.id) ? `<strong class="rn-new">${esc(t("rn_mark_new"))}</strong>` : ""}<time datetime="${c.day}">${esc(this.h.dayText(c.day))}</time></button></li>`, list = (rows: typeof found): string => `<ul class="rn-list" data-order="fixed" data-why="time_size">${rows.map(row).join("")}</ul>`;
    const pins = found.filter((c) => c.pinned), rest = found.filter((c) => !c.pinned), old = rest.filter((c) => c.archived && !away), usual = rest.filter((c) => !old.includes(c)), part = (word: string, rows: typeof found): string => (rows.length ? `<p class="rn-lab">${esc(t(word))}</p>${list(rows)}` : "");
    return `<div class="rn-row">${this.b("new", "rn_new", { icon: "ui-plus", cls: "rn-go" })}${this.b("private", "rn_private", { cls: "rn-plain" })}</div>${this.projectsHtml("pj")}${this.projectsHtml("hp")}${this.sharesHtml()}<div class="rn-chips">${this.b("go:files", "rn_files", { icon: "ui-doc", cls: "rn-plain" })}${this.b("at", "rn_at", { icon: "ui-clock", cls: "rn-plain" })}</div>${any ? this.field("search", t("rn_search"), t("rn_search_hint"), this.search, { id }) : ""}
      ${away ? `<div class="rn-row"><strong class="rn-grow">${esc(t("rn_archived"))}</strong>${this.b("away", "rn_back", { cls: "rn-plain" })}</div>` : ""}${found.length ? `${part("rn_pinned", pins)}${usual.length ? list(usual) : ""}${part("rn_archived", old)}` : `<p class="rn-dim">${esc(t(any ? "rn_none_found" : "rn_no_chats"))}</p>`}
      ${!any || this.search ? "" : this.ask === "all" ? `<div class="rn-card"><p>${esc(t("rn_all_sure"))}</p><div class="rn-row">${this.b("deleteall", "rn_all_yes", { icon: "ui-trash" })}${this.b("ask:all", "rn_back", { cls: "rn-plain" })}</div></div>` : `<div class="rn-chips rn-all">${gone.length && !away ? this.b("away", "rn_archived", { cls: "rn-plain" }) : ""}${away ? this.b("allaway", "rn_put_back", { icon: "ui-undo", cls: "rn-plain" }) : all.length ? this.b("allaway", "rn_archive_all", { cls: "rn-plain" }) : ""}${this.h.save ? this.b("save_all", "rn_download", { icon: "ui-doc", cls: "rn-plain" }) : ""}${this.b("ask:all", "rn_delete_all", { icon: "ui-trash", cls: "rn-plain" })}</div>`}`;
  }
  /** The person's projects, and the way to a new one. */
  private mates(): RhHelper[] { return Object.values(this.helpers).filter((x) => x.by === this.h.me.id || x.shared); }
  private mine(): RhProject[] { return Object.values(this.projects).filter((p) => p.by === this.h.me.id || p.shared); }
  private sharesHtml(): string {
    const find = this.search.trim().toLocaleLowerCase(), xs = this.shares().filter((x) => x.title.toLocaleLowerCase().includes(find)); if (!xs.length) return "";
    return `<div class="rn-part"><p class="rn-lab">${esc(this.h.t("rn_sh"))}</p><ul class="rn-list" data-order="fixed" data-why="time_size">${xs.map((x) => `<li><button type="button" data-act="rn:shared:${esc(x.id)}"${this.screen === "shared" && x.id === this.seen ? ' aria-current="true"' : ""}><span>${esc(x.title)}</span><time datetime="${x.day}">${esc(this.h.dayText(x.day))}</time></button></li>`).join("")}</ul></div>`;
  }
  private projectsHtml(kind: "pj" | "hp"): string {
    const t = this.h.t, hp = kind === "hp", ps: RhHelper[] = hp ? this.mates() : this.mine(), now = this.screen === (hp ? "helper" : "project") ? this.pj?.id : hp ? this.chat.helper : this.chat.project;
    return `<div class="rn-part"><p class="rn-lab">${esc(t(hp ? "rn_hp" : "rn_pj"))}</p>${ps.length ? `<ul class="rn-list" data-order="alpha">${ps.map((p) => `<li><button type="button" data-act="rn:${kind}:${esc(p.id)}"${p.id === now ? ' aria-current="true"' : ""}><span>${esc(p.name)}</span></button></li>`).join("")}</ul>` : ""}${this.b(`${kind}:`, hp ? "rn_hp_new" : "rn_pj_new", { icon: "ui-plus", cls: "rn-plain" })}</div>`;
  }
  /** A project or a helper: its words, its files, its chats. A helper somebody else shared is only used. */
  private projectHtml(): string {
    const t = this.h.t, d = this.pj, hp = this.screen === "helper"; if (!d) return ""; const p = this.held(hp ? "hp" : "pj", d.id), own = !p || p.by === this.h.me.id, chats = p ? [...this.rows(false), ...this.rows(true)].filter((c) => (hp ? this.h.stores.chats[c.id]!.helper : c.project) === p.id) : [], start = p ? this.b(hp ? `new:h:${p.id}` : `new:${p.id}`, "rn_new", { icon: "ui-plus", cls: "rn-go" }) : "";
    return `${this.note ? this.say(this.note) : ""}${own ? `<section class="rn-card" data-form>${this.field("pjname", t(hp ? "rn_hp_name" : "rn_pj_name"), t(hp ? "rn_task_week_summary" : "rn_title_hint"), d.name, { must: true })}${this.field("pjhow", t("rn_pj_how"), t("rn_way_hint"), d.how, { area: 4 })}${hp ? this.field("pjstarts", t("rn_hp_starts"), t("rn_task_chase_late"), d.starts, { area: 3 }) : ""}${(this.alone ? "" : `<label class="rn-tick" for="rn-pjshare"><input type="checkbox" id="rn-pjshare" data-act="rn:pjshare"${d.shared ? " checked" : ""}><span>${esc(t("rn_ts_share"))}</span></label>`)}<div class="rn-row">${this.b("pjsave", "rn_save", { cls: "rn-go", send: true })}</div></section>` : `<section class="rn-card"><p>${esc(p!.how)}</p></section>`}${p ? `${own || p.files.length ? `<section class="rn-card">${p.files.length ? `<div class="rn-files">${p.files.map((f, k) => `<span>${this.ic("ui-doc")}${esc(f.name)}${own ? this.iconB(`pjnofile:${k}`, "ui-close", "rn_remove") : ""}</span>`).join("")}</div>` : ""}${own ? `<div class="rn-row">${this.b("pjfile", "rn_add_file", { icon: "ui-plus" })}</div>` : ""}</section>` : ""}
      <section class="rn-card"><p class="rn-lab">${esc(t("rn_open_history"))}</p>${chats.length ? `<ul class="rn-list" data-order="fixed" data-why="time_size">${chats.map((c) => `<li><button type="button" data-act="rn:open:${esc(c.id)}"><span>${esc(c.title)}</span><time datetime="${c.day}">${esc(this.h.dayText(c.day))}</time></button></li>`).join("")}</ul>` : `<p class="rn-dim">${esc(t("rn_no_chats"))}</p>`}<div class="rn-row">${start}</div></section>
      ${!own && this.h.me.role !== "owner" ? "" : this.ask === "nopj" ? `<div class="rn-card"><p>${esc(t(hp ? "rn_hp_gone" : "rn_pj_gone"))}</p><div class="rn-row">${this.b("pjdelete", "rn_delete", { icon: "ui-trash" })}${this.b("ask:nopj", "rn_back", { cls: "rn-plain" })}</div></div>` : `<div class="rn-row">${this.b("ask:nopj", "rn_delete", { icon: "ui-trash", cls: "rn-plain" })}</div>`}` : ""}`;
  }
  private filesHtml(): string {
    const t = this.h.t, fs = this.allFiles(); return fs.length ? `<ul class="rn-mem" data-order="alpha">${fs.map((f, i) => `<li><button type="button" class="rn-plain rn-file" data-label="${esc(f.name)}" data-act="rn:${esc(f.open)}">${this.ic("ui-doc")}<span><strong dir="auto">${esc(f.name)}</strong><span class="rn-dim">${esc(f.where)}</span></span></button>${this.iconB(`fileoff:${i}`, "ui-trash", "rn_remove")}</li>`).join("")}</ul>` : `<section class="rn-card"><p><strong>${esc(t("rn_files_none"))}</strong></p><p class="rn-dim">${esc(t("rn_files_note"))}</p><div class="rn-row">${this.b("newfile", "rn_add_file", { icon: "ui-plus", cls: "rn-go" })}</div></section>`;
  }
  /** Questions asked at a set time: what stands, and a new one. */
  private atHtml(): string {
    const t = this.h.t, example = "08:00", p = this.at, list = Object.values(this.plansAt).filter((x) => x.by === this.h.me.id), day = (n: number): string => new Intl.DateTimeFormat(this.h.lang, { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + n)), pick = (name: string, word: string, now: string, all: [string, string][]): string => `<div class="rn-field"><label for="rn-${name}">${esc(t(word))}</label><select id="rn-${name}" data-in="rn:${name}" data-order="fixed" data-why="time_size">${all.map(([v, w]) => `<option value="${v}"${v === now ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></div>`;
    return `<p class="rn-dim">${esc(t("rn_at_note"))}</p>${this.note ? this.say(this.note) : ""}${list.length ? `<ul class="rn-mem" data-order="fixed" data-why="time_size">${list.map((x) => `<li><span><strong dir="auto">${esc(x.ask)}</strong> <span class="rn-dim">${esc(`${x.every === "day" ? t("rn_daily") : day(x.weekday)} \u00b7 ${x.time}`)}</span></span>${this.iconB(`atoff:${esc(x.id)}`, "ui-trash", "rn_remove")}</li>`).join("")}</ul>` : `<p class="rn-dim">${esc(t("rn_at_none"))}</p>`}
      <section class="rn-card" data-form><h3>${esc(t("rn_at_new"))}</h3>${this.field("atask", t("rn_crux_q"), t("rn_task_chase_late"), p.ask, { area: 2, must: true })}<div class="rn-grid">${pick("atevery", "rn_at", p.every, [["day", t("rn_daily")], ["week", t("rn_weekly")]])}${p.every === "week" ? pick("atday", "rn_f_day", String(p.weekday), [0, 1, 2, 3, 4, 5, 6].map((n) => [String(n), day(n)])) : ""}<div class="rn-field"><label for="rn-attime">${esc(t("rn_f_time"))}</label><input id="rn-attime" type="time" data-must placeholder="${example}" data-in="rn:attime" value="${esc(p.time)}"></div></div><div class="rn-row">${this.b("atsave", "rn_save", { cls: "rn-go", send: true })}</div></section>`;
  }
  private editHtml(): string {
    const t = this.h.t, e = this.edit!, busy = rhWriting(this.chat); return `<section class="rn-card" aria-label="${esc(t("rn_edit"))}">${this.field("edtext", t("rn_edit"), t("rn_title_hint"), e.text, { area: 10, off: busy })}<p class="rn-dim">${esc(t("rn_edit_mark"))}</p>${this.field("typed", t("rn_edit_what"), t("rn_edit_hint"), this.typed, { off: busy })}<div class="rn-row">${busy ? "" : this.b("edask", "rn_send", { cls: "rn-go" }) + (e.past.length ? this.b("edundo", "rn_undo", { icon: "ui-undo" }) : "") + copyIconHtml(t, { name: t("rn_edit"), value: e.text }) + (this.h.save ? this.b("edsave", "rn_download", { icon: "ui-doc" }) : "") + this.b("edno", "rn_back", { cls: "rn-plain" })}</div></section>`;
  }
  /** The first table of an answer as bars, a line or shares of the total, each with the figure as the answer writes it. */
  private chartOf(text: string): string {
    const t = this.h.t, dec = riOwnDecimal([text], riHomeDecimal(this.h.lang, this.h.country)), c = rwChart(text, (cell) => { const v = riNumbersIn(cell, dec); return v.length === 1 && (cell.match(/\p{L}/gu)?.length ?? 0) <= 4 ? Number(v[0]!.n) / Number(v[0]!.d) : null; }, this.chartCol); if (!c) return "";
    const tongue = this.h.lang.startsWith("xx") ? "en" : this.h.lang, kind = c.kinds.includes(this.chartKind) ? this.chartKind : "bars", drawn = c.bars.filter((_, n) => n !== c.total), hundredths = new Intl.NumberFormat(tongue, { style: "percent" }), count = new Intl.NumberFormat(tongue);
    const word: Record<RwChartKind, string> = { bars: t("rn_ch_bars"), line: t("rn_ch_line"), shares: t("rn_ch_shares") }, pick = (act: string, on: boolean, says: string): string => `<button type="button" class="rn-chip" data-act="rn:${act}" aria-pressed="${on}"><span dir="auto">${esc(says)}</span></button>`;
    const picks = (c.kinds.length > 1 ? `<div class="rn-chips">${c.kinds.map((k) => pick(`chartas:${k}`, k === kind, word[k])).join("")}</div>` : "") + (c.cols.length > 1 ? `<div class="rn-chips">${c.cols.map((x, n) => pick(`chartcol:${n}`, n === c.col, x)).join("")}</div>` : "");
    const across = (n: number): number => Math.round(1000 * n / (drawn.length - 1)) / 10;
    const top = kind === "line" ? `<div class="rn-line" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${drawn.map((b, n) => `${across(n)},${100 - b.size}`).join(" ")}"/>${drawn.map((b, n) => `<path d="M${across(n)} ${100 - b.size}h0"/>`).join("")}</svg></div><div class="rn-ends" aria-hidden="true"><span dir="auto">${esc(drawn[0]!.label)}</span><span dir="auto">${esc(drawn[drawn.length - 1]!.label)}</span></div>`
      : kind === "shares" ? `<div class="rn-shares" aria-hidden="true">${drawn.map((_, n) => (c.shares[n] ? `<i style="flex-grow:${c.shares[n]}">${c.shares[n]! > 7 ? count.format(n + 1) : ""}</i>` : "")).join("")}</div>` : "";
    const rows = c.bars.map((b, n) => `<div><span dir="auto">${kind === "shares" && n !== c.total ? `${count.format(n + 1)}. ` : ""}${esc(b.label)}</span>${kind !== "bars" ? "" : n === c.total ? "<span></span>" : `<span class="rn-bar" aria-hidden="true"><i style="inline-size:${b.size}%"></i></span>`}<strong dir="auto">${esc(b.says)}</strong>${kind === "shares" ? `<span>${n === c.total ? "" : esc(hundredths.format(c.shares[n]! / 100))}</span>` : ""}</div>`).join("");
    return `<figure class="rn-chart"><figcaption>${esc(c.title)}</figcaption>${picks}${top}<div class="rn-ch-${kind}">${rows}</div></figure>`;
  }
  private talkHtml(): string {
    const t = this.h.t, c = this.chat, empty = !c.turns.length, busy = rhWriting(c), tasks = rzTasksFor(this.h.trade, this.h.me.role, this.h.canRead).slice(0, 6);
    const hello = `<div class="rn-hello"><h2>${esc(t("rn_welcome"))}</h2><p class="rn-dim">${esc(t("rn_welcome_note"))}</p></div>${this.alone ? "" : `<div class="rn-field"><span class="rn-lab">${esc(t("rn_tasks"))}</span><div class="rn-chips" data-order="fixed" data-why="most_used">${tasks.map((k) => `<button type="button" class="rn-chip" data-act="rn:task:${k}">${esc(t(`rn_task_${k}`))}</button>`).join("")}${this.b("go:crux", "rn_crux", { cls: "rn-chip", icon: "ui-doc" })}</div></div>`}${this.savedHtml()}<div class="rn-chips">${this.b("study", "rn_subject_study", { cls: "rn-chip", icon: "ui-layers", pressed: !!c.study })}${this.b("go:digest", "rn_dg", { cls: "rn-chip", icon: "ui-doc" })}${this.b("go:compare", "rn_cmp", { cls: "rn-chip", icon: "ui-doc" })}${this.b("go:draw", "rn_dr", { cls: "rn-chip", icon: "ui-edit" })}</div>`;
    const H = this.helper, top = `${this.news.map((n, i) => `<div class="rn-row"><button type="button" class="rn-chip" data-act="rn:news:${i}">${this.ic("ui-clock")}<span>${esc(t("rn_at"))}: ${esc(n.ask)}</span></button></div>`).join("")}${H ? `<div class="rn-row"><button type="button" class="rn-plain" data-act="rn:hp:${esc(H.id)}">${this.ic("ui-user")}<span>${esc(H.name)}</span></button></div>${empty && H.starts?.length ? `<div class="rn-chips" data-order="fixed" data-why="steps">${H.starts.map((q) => `<button type="button" class="rn-chip" data-act="rn:say:${esc(q)}">${esc(q)}</button>`).join("")}</div>` : ""}` : ""}${this.project ? `<div class="rn-row"><button type="button" class="rn-plain" data-act="rn:pj:${esc(this.project.id)}">${this.ic("ui-layers")}<span>${esc(this.project.name)}</span></button></div>` : ""}${c.study ? `<div class="rn-row rn-study"><strong>${esc(t("rn_subject_study"))}</strong><span class="rn-dim">${esc(t("rn_learn_note"))}</span>${this.iconB("study", "ui-close", "rn_remove")}</div>` : ""}${c.kept ? "" : `${this.say(t("rn_not_kept"), "", "ui-lock")}${empty || busy ? "" : `<div class="rn-row">${this.b("keepchat", "rn_keep_chat", { icon: "ui-check" })}</div>`}`}${this.onlyHere ? this.say(t("rn_only_here_note"), "", "ui-lock") : ""}`;
    return `<section class="rn-talk"><div class="rn-log" id="rn-log" role="log" aria-live="polite"><div class="rn-in">${top}${empty ? (this.task || H ? "" : hello) : `${this.titleHtml()}${c.turns.map((x, i) => (x.who === "person" ? this.meHtml(x.text, i, busy, x.part, x.picture) : this.itHtml(x, i))).join("")}`}${this.task ? this.task.html() : ""}${this.draft ? this.draftHtml() : ""}${this.edit ? this.editHtml() : ""}</div></div>
      ${this.task?.kind === "price_change" ? "" : `<div class="rn-foot">${this.lookHtml()}${empty || this.edit ? "" : this.iconB("down", "ui-chevron-down", "rn_newest", "rn-down") + `<button type="button" class="rn-quote" data-act="rn:quote">${this.ic("ui-edit")}<span>${esc(t("rn_quote"))}</span></button>`}${this.note ? this.say(this.note) : ""}${this.trial && this.h.samplePhoto ? `<div class="rn-row">${this.b("phototry", "rn_ph_try", { icon: "ui-doc" })}</div>` : ""}${this.changing !== null ? `<div class="rn-row"><span class="rn-dim">${esc(t("rn_change_note"))}</span>${this.b("nochange", "rn_back", { cls: "rn-plain" })}</div>` : ""}${this.part ? `<div class="rn-about"><span class="rn-dim">${esc(t("rn_quote"))}</span><q dir="auto">${esc(this.part)}</q>${this.iconB("nopart", "ui-close", "rn_remove")}</div>` : ""}${this.larger ? `<div class="rn-row rn-larger">${this.ic("ui-bolt")}<span>${esc(t("rn_try_bigger"))}</span>${this.iconB("larger", "ui-close", "rn_remove")}</div>` : ""}${c.files.length ? `<div class="rn-files">${c.files.map((f, k) => `<span>${this.ic("ui-doc")}${esc(f.name)}${busy ? "" : this.iconB(`nofile:${k}`, "ui-close", "rn_remove")}</span>`).join("")}</div>` : ""}
      <div class="rn-write" data-kb-whole>${this.iconB("file", "ui-plus", "rn_add_file")}${this.h.models.flex && this.h.models.volt && !this.larger ? this.iconB("larger", "ui-bolt", "rn_try_bigger") : ""}<textarea id="rn-text" data-in="rn:text" rows="1" aria-label="${esc(t("rn_text_hint"))}" placeholder="${esc(t(this.looking?.film ? "rn_see_film" : this.looking ? "rn_see_what" : this.alone ? "rn_text_hint" : "rn_hint"))}" data-draft="rn-text">${esc(this.text)}</textarea>${busy ? this.b("stop", "rn_stop") : `<button type="button" class="rn-go rn-send" data-kb-done data-act="rn:send" aria-label="${esc(t("rn_send"))}">${this.ic("ui-arrow-left")}</button>`}</div><p class="rn-tiny">${esc(t("rn_can_be_wrong"))}</p></div>`}</section>`;
  }
  private titleHtml(): string {
    const t = this.h.t; if (!this.chat.kept) return "";
    if (this.ask === "title") return `<div class="rn-card" data-form>${this.field("typed", t("rn_title"), t("rn_title_hint"), this.typed, { must: true })}<div class="rn-row">${this.b("rename", "rn_save_title", { cls: "rn-go", send: true })}${this.b("ask:title", "rn_back", { cls: "rn-plain" })}</div></div>`;
    if (this.ask === "delete") return `<div class="rn-card"><p>${esc(t("rn_delete_note"))}</p><div class="rn-row">${this.b("delete", "rn_delete", { icon: "ui-trash" })}${this.b("ask:delete", "rn_back", { cls: "rn-plain" })}</div></div>`;
    return `<div class="rn-row"><strong class="rn-grow">${esc(this.chat.title)}</strong>${this.iconB("ask:title", "ui-edit", "rn_title")}${this.iconB("ask:more", "ui-menu", "rn_cmp_more")}</div>${this.ask === "more" ? `<div class="rn-chips" data-order="fixed" data-why="most_used">${this.b(`pin:${esc(this.chat.id)}`, this.chat.pinned ? "rn_unpin" : "rn_pin")}${this.b(`archive:${esc(this.chat.id)}`, this.chat.archived ? "rn_put_back" : "rn_archive")}${this.h.save ? this.b("save_chat", "rn_download", { icon: "ui-doc" }) : ""}${this.mine().length || this.chat.project ? this.b("ask:move", "rn_pj_move", { icon: "ui-layers" }) : ""}${this.mates().length ? this.b("ask:mate", "rn_hp", { icon: "ui-user" }) : ""}${this.alone ? "" : this.b("ask:shareit", "rn_ts_share", { icon: "ui-user" })}${this.b("ask:delete", "rn_delete", { icon: "ui-trash" })}</div>` : this.ask === "shareit" ? this.shareAskHtml() : this.ask === "mate" ? `<div class="rn-card"><p class="rn-lab">${esc(t("rn_hp"))}</p><div class="rn-chips" data-order="alpha">${this.mates().map((p) => `<button type="button" data-act="rn:with:${esc(p.id)}" aria-pressed="${p.id === this.chat.helper}">${esc(p.name)}</button>`).join("")}</div><div class="rn-row">${this.b("ask:mate", "rn_back", { cls: "rn-plain" })}</div></div>` : this.ask === "move" ? `<div class="rn-card"><p class="rn-lab">${esc(t("rn_pj_move"))}</p><div class="rn-chips" data-order="alpha">${this.mine().map((p) => `<button type="button" data-act="rn:put:${esc(p.id)}" aria-pressed="${p.id === this.chat.project}">${esc(p.name)}</button>`).join("")}</div><div class="rn-row">${this.chat.project ? this.b("put:", "rn_pj_out") : ""}${this.b("ask:move", "rn_back", { cls: "rn-plain" })}</div></div>` : ""}`;
  }
  private shareAskHtml(): string {
    const t = this.h.t, x = this.shares().find((s) => s.chat === this.chat.id);
    return `<div class="rn-card">${x ? `<p><strong>${esc(t("rn_sh_until", { day: this.h.dayText(x.until) }))}</strong></p>` : ""}<p>${esc(t("rn_sh_note", { days: this.h.number(String(RIAN_CHAT.shares.days)) }))}</p><div class="rn-row">${this.b("share_it", "rn_ts_share", { cls: "rn-go" })}${x ? this.b(`unshare:${esc(x.id)}`, "rn_sh_end") : ""}${this.b("ask:shareit", "rn_back", { cls: "rn-plain" })}</div></div>`;
  }
  private meHtml(text: string, i: number, busy: boolean, part?: string, seen?: string): string {
    const before = this.chat.turns.slice(0, i).some((x) => x.who === "person" && x.picture === seen), pic = this.pics.get(this.chat.id), shown = seen === undefined || before ? "" : pic?.name === seen ? `<div class="rn-photo rn-mine">${pictureHtml(pic.src, seen, pic.ratio)}</div>` : `<p class="rn-dim rn-seen-name">${this.ic("ui-grid")} <span dir="auto">${esc(seen)}</span></p>`;
    const t = this.h.t, card = this.ask === "save" && this.keeping === i ? `<div class="rn-card" data-form>${this.field("typed", t("rn_ts_save"), t("rn_title_hint"), this.typed, { must: true })}${this.alone ? "" : `<label class="rn-tick" for="rn-share"><input type="checkbox" id="rn-share" data-act="rn:share"${this.share ? " checked" : ""}><span>${esc(t("rn_ts_share"))}</span></label>`}<div class="rn-row">${this.b("saveit", "rn_ts_save", { cls: "rn-go", send: true })}${this.b(`at:${i}`, "rn_at_new", { icon: "ui-clock" })}${this.b("ask:save", "rn_back", { cls: "rn-plain" })}</div></div>` : "";
    return `${shown}${part ? `<q class="rn-said" dir="auto">${esc(part)}</q>` : ""}<div class="rn-me">${busy ? "" : `<span class="rn-meacts">${this.iconB(`save:${i}`, "ui-bolt", "rn_ts_save")}${this.h.memory ? this.iconB(`mem:${i}`, "ui-doc", "rn_mem_keep") : ""}${this.iconB(`change:${i}`, "ui-edit", "rn_change")}</span>`}<p dir="auto">${esc(text)}</p></div>${card}`;
  }
  /** What this person saved, and what the team shares: one tap asks it again. */
  private savedHtml(): string {
    const me = this.h.me, rows = this.saved().map((s, i) => ({ s, i })).filter(({ s }) => s.shared || s.by === me.id); if (!rows.length) return "";
    return `<div class="rn-chips" data-order="fixed" data-why="most_used">${rows.map(({ s, i }) => `<span class="rn-kept"><button type="button" class="rn-chip" data-act="rn:mine:${i}">${esc(s.title)}</button>${s.by === me.id || me.role === "owner" ? this.iconB(`unsave:${i}`, "ui-trash", "rn_ts_remove") : ""}</span>`).join("")}</div>`;
  }
  private itHtml(x: RhAnswer, i: number): string {
    const t = this.h.t, b = this.side(i), last = i === this.chat.turns.length - 1, z = b.zap, versions = [...x.before, x.text], v = this.showing[i] ?? versions.length - 1, old = v < versions.length - 1, out: string[] = [];
    if (x.state === "help") return `<div class="rn-it">${this.h.picture("message")}<div class="rn-col"><p class="rn-text">${esc(t("rn_help"))}</p><div class="rn-row">${this.b("help", "rn_help_go", { cls: "rn-go" })}${this.b("person", "rn_person")}</div></div></div>`;
    if (z?.q && (z.kind === "sure" || z.kind === "sign_in")) out.push(`<strong>${esc(z.q)}</strong>`);
    const chart = versions[v] && x.state !== "writing" ? this.chartOf(versions[v]!) : ""; if (chart && this.charted === i) out.push(chart); else if (versions[v]) out.push(easyReading() && x.state !== "writing" ? `<div class="rn-easy" dir="auto">${easyHtml(t, esc, rwPlain(versions[v]!).split("\n"))}</div>` : rwHtml(versions[v]!, esc, (n) => copyIconHtml(this.h.t, { name: "LynkAssist", value: rwCode(versions[v]!, n) }))); const key = `${i}.${v}`, reading = this.aloud.reading === key; out.push(readAloudNote(t, this.aloud, key));
    if (x.state === "writing") out.push(`<span class="rn-dots" role="img" aria-label="${esc(t("rn_writing"))}"><i></i><i></i><i></i></span>`);
    if (z?.kind === "sign_in") out.push(this.say(t("rn_sign_in"), "", "ui-lock"));
    if (z?.kind === "close") out.push(`<p>${esc(t("rn_mean"))}</p><div class="rn-chips" data-order="fixed" data-why="most_used">${z.options.map((o) => `<button type="button" data-act="rn:pick:${esc(o.id)}">${esc(o.q)}</button>`).join("")}${last ? this.b("ai", "rn_ask_ai", { cls: "rn-plain" }) : ""}</div>`);
    if (b.back) out.push(`<p>${esc(t("rn_back_q"))}</p>`);
    if (x.doubt && x.state !== "writing") out.push(this.say(t("rn_no_costs"), "", "ui-info")); else if (x.state === "held") out.push(this.say(t(x.repeats ? "rn_repeats" : "rn_held"), "warn", "ui-warning"));
    const asked = this.chat.turns[i - 1], look = asked?.who === "person" && asked.picture !== undefined; if (look && x.text && x.state !== "writing") out.push(this.say(`${t("rn_see_note")}${asked.film ? ` ${t("rn_see_silent")}` : ""}`, "", "ui-info"));
    const recs = last && !look && !z && x.state === "done" && !old ? this.recordsOf(this.chat.turns[i - 1]?.text ?? "", i - 1) : null, day = recs && (rhOtherDay(this.chat, i, t("rn_rq_yesterday"), recs) ?? rhOtherPaper(this.chat, i, recs) ?? rhOtherPerson(this.chat, i, recs, [...new Set((this.h.tasks?.records().invoices ?? []).map((x) => x.customer))]) ?? rhOtherName(this.chat, i, recs) ?? rhBeside(this.chat, i, recs));   // the figure of another day or of someone else is no checked answer
    const beside = recs ? rhAsked(this.chat, i, recs) : [], says = beside.some((f) => f.line !== undefined);   // an answer that leaves out what the record says of the figure ("paid") is no checked answer
    if (recs) for (const f of [...beside, ...(day ? [day] : [])]) out.push(this.say(t(f.line === undefined ? "rn_asked_none" : "rn_asked_here", { figure: f.value }) + (f.line === undefined ? "" : ` ${f.line}`), "", "ui-info")); if (x.state === "stopped" && !b.why) out.push(this.say(t("rn_stopped"))); if (last && x.state === "stopped" && x.text && !x.doubt && !old) out.push(`<div class="rn-row">${this.b("goon", "rn_go_on", { icon: "ui-chevron-right" })}</div>`); if (b.why) out.push(this.say(t(`rn_why_${b.why}`), "", "ui-info"));
    const days = !z && !old && x.state !== "writing" ? rhDaysBeside(this.chat, i) : null; if (days) out.push(this.say(`${this.h.dayText(days.from)} \u2192 ${this.h.dayText(days.to)}: ${t("rn_days", { n: this.h.number(String(days.n)) })}`, "", "ui-info"));   // LynkOmni's own count, when the answer leaves it out
    const added = !z && !old ? rhAdded(this.chat, i) : [], part = added.length ? added : recs || !z && !old && x.state === "held" ? rhPercentBeside(this.chat, i, recs ?? this.recordsOf(this.chat.turns[i - 1]?.text ?? "", i - 1)) : null; if (part) out.push(`<p class="rn-lab">${esc(t("rn_figures_from"))}</p><dl class="rn-where">${part.map(([sum, is]) => `<div><dt>${esc(this.h.number(is))}</dt><dd dir="ltr">${esc(sum.split(" ").map((w) => (w === "*" ? "\u00d7" : w === "/" ? "\u00f7" : this.h.number(w))).join(" "))}</dd></div>`).join("")}</dl>`);   // LynkOmni's own sums: of a paper in a picture, or for a percent when the answer holds none of them
    if (b.why && last) out.push(`<div class="rn-chips">${b.next.includes("keep") ? this.b("keep", "rn_keep") : ""}${b.next.includes("person") ? this.b("person", "rn_person") : ""}</div>`);
    if (x.state !== "writing" && versions[v] && !b.why) {
      const from = z ? (z.from === "own" || z.source === "approved_answers" ? "rn_from_own" : z.from === "business" ? "rn_from_records" : z.from === "remembered" ? "rn_mem_title" : "rn_from_pack") : `rn_from_${x.place ?? "device"}`, fig = !z && /\p{N}/u.test(x.text);
      out.push(`<div class="rn-src">${old ? "" : `<span>${esc(t(from))}</span>`}${!old && fig && !day && !says && x.check === "checked" ? this.figures(i, "ui-check", "rn_checked", "rn-ok") : !old && fig && x.check === "not_checked" ? this.figures(i, "ui-warning", "rn_not_checked", "") : !old && fig && x.check === "yours" ? this.figures(i, "ui-info", "rn_yours", "") : ""}${versions.length > 1 ? `<span>${esc(t("rn_version", { n: v + 1, all: versions.length }))}</span>` : ""}</div>`);
    }
    if (this.looked === i && !z && !old && x.state !== "writing") out.push(this.whereHtml(i));
    if (x.state !== "writing" && !z && (versions[v] || x.state === "held") && !this.h.ruleKnown?.() && rsTopic(this.chat.turns[i - 1]?.text ?? "", this.h.lang)) out.push(this.say(t("at_unconfirmed"), "warn", "ui-warning"));
    if (x.state !== "writing" && last && (versions[v] || x.state === "held" || x.state === "stopped")) out.push(`<div class="rn-acts">${versions.length > 1 && v > 0 ? this.iconB(`version:${i}.${v - 1}`, "ui-arrow-left", "rn_back") : ""}${old ? this.iconB(`version:${i}.${v + 1}`, "ui-chevron-right", "rn_try_again") : ""}${copyIconHtml(this.h.t, { name: "LynkAssist", value: rwPlain(versions[v] || x.text) })}${z ? "" : this.iconB("again", "ui-sync", "rn_try_again")}${chart ? this.b(`chart:${i}`, this.charted === i ? "rn_chart_off" : "rn_chart", { icon: "ui-chart", cls: "rn-plain" }) : ""}${this.voteHtml(i, old)}${this.b("ask:acts", "rn_cmp_more", { icon: "ui-menu", cls: "rn-plain", pressed: this.ask === "acts" })}</div>`);
    if (last && x.state !== "writing" && this.ask === "acts") out.push(`<div class="rn-chips" data-order="fixed" data-why="most_used">${versions[v] ? this.b("ask:read", "rn_reading", {}) : ""}${x.model === "flex" ? this.b("bigger", "rn_try_bigger", { icon: "ui-bolt" }) : ""}${z || old ? "" : this.b("len:short", "rn_way_short") + this.b("len:full", "rn_way_full")}${z || old ? "" : this.b(`edit:${i}`, "rn_edit", { icon: "ui-edit" })}${z || old ? "" : this.b(`branch:${i}`, "rn_branch", { icon: "ui-plus" })}${this.h.output && versions[v] && !old ? this.b("ask:file", "rn_download", { icon: "ui-doc" }) : ""}${this.alone ? "" : this.b("ask:into", "rn_turn_into", { icon: "ui-doc" }) + this.b("ask:wrong", "rn_wrong", { icon: "ui-edit" })}</div>`);
    if (last && x.state !== "writing" && versions[v] && (this.ask === "read" || reading)) out.push(`<div class="rn-chips">${this.b(`read:${key}`, reading ? "ra_stop" : "ra_read", { pressed: reading }) + this.b("easy", "ra_easy", { pressed: easyReading() }) + (old ? "" : this.b("simpler", "rn_simpler"))}</div>`);
    if (last && x.state === "done" && !old && versions[v] && this.ask === "") { const asks = this.alsoAsk(i, versions[v]!); if (asks.length) out.push(`<div class="rn-also"><span class="rn-dim">${esc(t("rn_next"))}</span>${asks.map((q) => `<button type="button" class="rn-plain" data-act="rn:say:${esc(q)}">${this.ic("ui-chevron-right")}<span dir="auto">${esc(q)}</span></button>`).join("")}</div>`); }
    if (last && this.ask === "file") out.push(outputsHtml(t, esc, "rn:out"));
    if (last && this.ask === "vote") out.push(`<div class="rn-chips" data-order="fixed" data-why="most_used">${this.b("why:miss", "rn_vote_miss")}${this.b("why:long", "rn_vote_long")}${this.b("why:wrong", "rn_wrong")}</div>`);
    if (last && this.ask === "into") out.push(`<div class="rn-chips" data-order="alpha">${["booking", "invoice", "order", "task"].map((k) => this.b(`into:${k}`, `rn_into_${k}`)).join("")}</div>`);
    if (last && this.ask === "wrong") out.push(`<div class="rn-card" data-form>${this.field("typed", t("rn_wrong_what"), t("rn_wrong_hint"), this.typed, { area: 2, must: true })}<div class="rn-row">${this.b("wrong", "rn_wrong_send", { cls: "rn-go", send: true })}${this.b("ask:wrong", "rn_back", { cls: "rn-plain" })}</div></div>`);
    return `<div class="rn-it">${this.h.picture("message")}<div class="rn-col">${out.join("")}</div></div>`;
  }
  /** Helpful or not: about the answer, with no name and no words kept. */
  private voteHtml(i: number, old: boolean): string {
    const x = this.chat.turns[i]; if (old || !this.chat.kept || x?.who !== "assistant" || !x.text || x.state === "held") return ""; const v = (this.h.stores["votes"] as Record<string, RhVote> | undefined)?.[`${this.chat.id}|${i}`];
    return this.b(`up:${i}`, "rn_up", { cls: "rn-plain", pressed: v?.up === true }) + this.b(`dn:${i}`, "rn_dn", { cls: "rn-plain", pressed: v?.up === false });
  }
  /** How the figures of an answer were checked; one tap looks every one of them up again (improvement 18, "Check this"). */
  private figures(i: number, icon: string, word: string, cls: string): string { return `<button type="button" class="rn-fig ${cls}" data-act="rn:where:${i}" aria-expanded="${this.looked === i}">${this.ic(icon)}<span>${this.h.t(word)}</span>${this.ic("ui-chevron-down")}</button>`; }
  private whereHtml(i: number): string {
    const t = this.h.t, q = this.chat.turns[i - 1]?.text ?? "", name = (n: string): string => (n === "you" ? t("rn_crux_q") : n === "earlier" ? t("rn_ck_earlier") : n === "calendar" ? t("rn_ck_calendar") : n);
    return `<section class="rn-card" aria-label="${esc(t("rn_figures_from"))}"><p class="rn-lab">${esc(t("rn_figures_from"))}</p><dl class="rn-where">${rhWhere(this.chat, i, this.recordsOf(q, i)).map((w) => `<div><dt>${esc(this.h.number(w.value))}</dt><dd dir="auto">${w.name !== undefined ? `<strong>${esc(name(w.name))}</strong> ${esc(w.line!)}` : w.sum !== undefined ? `<strong>${esc(t("rn_how_worked"))}</strong> ${esc(w.sum.replace(/[0-9]+(?:\.[0-9]+)?/g, (m) => this.h.number(m)).replace(/\*/g, "\u00d7").replace(/\//g, "\u00f7"))}` : `${this.ic("ui-warning")}${esc(t("rn_ck_none"))}`}</dd></div>`).join("")}</dl></section>`;
  }
  private draftHtml(): string {
    const t = this.h.t, d = this.draft!, need = Object.keys(d.fields).filter((f) => !d.fields[f]!.trim());
    return `<section class="rn-card"><h3>${esc(t("rn_draft"))}: ${esc(t(`rn_into_${d.kind}`))}</h3>${d.saved ? this.say(t("rn_confirmed"), "good", "ui-check") : `<p class="rn-dim">${esc(t("rn_draft_note"))}</p><div class="rn-grid">${Object.entries(RIAN_ZAP.forms.kinds[d.kind]).map(([f, of]) => this.field(`f:${f}`, t(`rn_f_${f}`), of === "day" ? "2027-01-31" : of === "time" ? "09:30" : of === "number" ? "20" : t(RN_HINT[f] ?? "rn_h_item"), d.fields[f]!, { need: need.includes(f), mode: of === "number" ? "decimal" : "text" })).join("")}</div>${need.length ? `<p class="rn-dim">${esc(t("rn_missing", { what: need.map((f) => t(`rn_f_${f}`)).join(", ") }))}</p>` : ""}<div class="rn-row">${this.b("confirm", "rn_confirm", { cls: "rn-go" })}${this.b("nodraft", "rn_back", { cls: "rn-plain" })}</div>`}</section>`;
  }
  /** Everything it remembers, with Forget beside each line and the switch. */
  private memHtml(): string {
    const m = this.h.memory, t = this.h.t; if (!m) return ""; const lines = m.lines();
    return `<section class="rn-card" aria-label="${esc(t("rn_mem_title"))}"><p class="rn-lab">${esc(t("rn_mem_title"))}</p><label class="rn-tick" for="rn-memon"><input type="checkbox" id="rn-memon" data-act="rn:memon"${m.on() ? " checked" : ""}><span>${esc(t("rn_mem_on"))}</span></label>${m.on() ? (lines.length ? `<ul class="rn-mem">${lines.map((l, i) => this.ask === "mem" && this.keeping === i ? `<li class="rn-memedit" data-form>${this.field("typed", t("rn_change"), t("rn_way_hint"), this.typed, { must: true })}<div class="rn-row">${this.b("memsave", "rn_save", { cls: "rn-go", send: true })}${this.b("ask:mem", "rn_back", { cls: "rn-plain" })}</div></li>` : `<li><span dir="auto">${esc(l)}</span>${this.iconB(`memedit:${i}`, "ui-edit", "rn_change")}${this.b(`memoff:${i}`, "rn_mem_forget", { cls: "rn-plain" })}</li>`).join("")}</ul>` : `<p class="rn-dim">${esc(t("rn_mem_empty"))}</p>`) : ""}${this.alone ? "" : `<p class="rn-dim">${esc(t("rn_mem_note"))}</p>`}</section>`;
  }
  /** How this person wants to be answered: how long, and in their own words. */
  private wayHtml(): string {
    const t = this.h.t, w = this.way; return `<section class="rn-card" aria-label="${esc(t("rn_way"))}"><h3>${esc(t("rn_way"))}</h3><div class="rn-chips" data-order="fixed" data-why="time_size">${(["short", "usual", "full"] as const).map((l) => this.b(`length:${l}`, `rn_way_${l}`, { pressed: (w?.length ?? "usual") === l })).join("")}</div><div class="rn-field"><span class="rn-lab">${esc(t("rn_tone"))}</span><div class="rn-chips" data-order="fixed" data-why="most_used">${([["usual", "rn_way_usual"], ["warm", "rn_tone_warm"], ["work", "rn_tone_work"]] as const).map(([k, word]) => this.b(`tone:${k}`, word, { pressed: (w?.tone ?? "usual") === k })).join("")}</div></div>${this.field("about", t("rn_way_about"), t("rn_way_hint"), this.about ?? w?.about ?? "", { area: 3 })}<div class="rn-row">${this.b("wayok", "rn_save", { cls: "rn-go" })}</div><label class="rn-tick" for="rn-lookback"><input type="checkbox" id="rn-lookback" data-act="rn:lookback"${w?.back ? " checked" : ""}><span>${esc(t("rn_lookback"))}</span></label><p class="rn-dim">${esc(t("rn_train"))}</p></section>`;
  }
  private keysHtml(): string { return `<section class="rn-card rn-keys"><h3>${esc(this.h.t("rn_keys"))}</h3><dl class="rn-where">${RN_KEYS.map(([k, w]) => `<div><dt dir="ltr"><kbd>${k}</kbd></dt><dd>${esc(this.h.t(w))}</dd></div>`).join("")}</dl></section>`; }
  private useHtml(): string {
    const t = this.h.t, n = this.h.number, word = { volt: "rn_model_volt", crux: "rn_model_crux", crux_extra: "rn_model_extra" } as const;
    return `${this.note ? this.say(this.note) : ""}${this.wayHtml()}${this.memHtml()}<section class="rn-card"><h3>${esc(t("rn_use"))}</h3>${rcMeter(this.h.meter, this.h.plan, this.h.day()).map((r) => `<div class="rn-use"><div><span>${esc(t(word[r.what]))}</span><span>${esc(t("rn_left", { n: n(String(r.left)) }))}</span></div>${r.limit ? `<div class="rn-bar" aria-hidden="true"><i style="inline-size:${Math.min(100, Math.round(100 * r.used! / r.limit))}%"></i></div><p class="rn-dim">${esc(t("rn_used_of", { used: n(String(r.used)), limit: n(String(r.limit)) }))} · ${esc(t(r.renews === "day" ? "rn_renews_day" : "rn_renews_month"))}</p>` : ""}</div>`).join("")}</section>
      <section class="rn-card"><label class="rn-tick" for="rn-here"><input type="checkbox" id="rn-here" data-act="rn:here"${this.onlyHere ? " checked" : ""}><span><strong>${esc(t("rn_only_here"))}</strong><span class="rn-dim">${esc(t("rn_only_here_note"))}</span></span></label></section>${this.keysHtml()}${this.alone ? "" : this.b("go:controls", "rn_controls", { icon: "ui-settings" })}${this.h.shop && this.h.me.role === "owner" && RIAN_CHOICE.plans[this.h.plan].own_computers !== 0 ? `<button type="button" data-act="rn:go:own">${this.ic("ui-settings")}<span>${esc(this.h.shop.title)}</span></button>` : ""}`;
  }
  private ownHtml(): string {
    const o = this.h.shop, limit = RIAN_CHOICE.plans[this.h.plan].own_computers as number | null; if (!o || this.h.me.role !== "owner") return this.say(this.h.t("rn_team_only_owner"), "", "ui-lock");
    return o.html(limit === null ? "" : this.h.t("rn_used_of", { used: this.h.number(String(o.used())), limit: this.h.number(String(limit)) }));
  }
  /** What people here said of the answers: sums only. */
  private saidHtml(): string { const v = rhVotes(this.h.stores), t = this.h.t, n = (x: number): string => this.h.number(String(x)); return v.up + v.down ? `<section class="rn-card"><dl class="rn-where"><div><dt>${esc(n(v.up))}</dt><dd>${esc(t("rn_up"))}</dd></div><div><dt>${esc(n(v.down))}</dt><dd>${esc(t("rn_dn"))}</dd></div>${([["miss", "rn_vote_miss"], ["long", "rn_vote_long"], ["wrong", "rn_wrong"]] as const).map(([k, w]) => (v.why[k] ? `<div><dt>${esc(n(v.why[k]!))}</dt><dd>${esc(t(w))}</dd></div>` : "")).join("")}</dl></section>` : ""; }
  private controlsHtml(): string {
    const t = this.h.t, r = this.h.rules, holds = RIAN_CHOICE.plans[this.h.plan].controls as readonly string[], own = this.h.me.role === "owner", tick = (act: string, on: boolean, word: string, id: string): string => `<label class="rn-tick" for="rn-${id}"><input type="checkbox" id="rn-${id}" data-act="rn:${act}"${on ? " checked" : ""}${own ? "" : ' disabled data-why="shown"'}><span>${esc(t(word))}</span></label>`;
    return `<p class="rn-dim">${esc(t("rn_controls_note"))}</p>${own ? "" : this.say(t("rn_team_only_owner"), "", "ui-lock")}<section class="rn-card">${tick("on", r.on !== false, "rn_everyone", "on")}${holds.includes("person_day") ? this.field("limit", t("rn_limit"), t("rn_limit_hint"), r.person_day == null ? "" : String(r.person_day), { mode: "numeric", off: !own }) + `<p class="rn-dim">${esc(t("rn_limit_none"))}</p>` : ""}</section>
      ${holds.includes("roles_off") ? `<section class="rn-card"><h3>${esc(t("rn_roles"))}</h3><div class="rn-ticks">${RN_ROLES.map((x) => tick(`role:${x}`, !r.roles_off?.includes(x), `rn_role_${x}`, `role-${x}`)).join("")}</div></section>` : ""}${holds.includes("subjects_off") ? `<section class="rn-card"><h3>${esc(t("rn_subjects"))}</h3><div class="rn-ticks">${RN_SUBJECTS.map((x) => tick(`subject:${x}`, !r.subjects_off?.includes(x), `rn_subject_${x}`, `subject-${x}`)).join("")}</div></section>` : ""}${own ? this.saidHtml() : ""}`;
  }
  private cruxHtml(): string {
    const t = this.h.t, n = this.h.number, x = this.crux, why = x.why ? this.say(t(x.why === "question_needed" || x.why === "documents_needed" ? "rn_why_empty" : `rn_why_${x.why}`), "warn", "ui-warning") : "";
    if (x.step === "ask") return `<p class="rn-dim">${esc(t("rn_crux_lead"))}</p><section class="rn-card" data-form>${this.field("cruxq", t("rn_crux_q"), t("rn_crux_hint"), x.q, { area: 2, must: true })}${this.field("cruxdocs", t("rn_crux_docs"), t("rn_crux_docs_hint"), x.docs, { area: 7, must: true })}<div class="rn-row">${this.b("cruxfile", "rn_add_file", { cls: "rn-plain", icon: "ui-plus" })}</div>${this.note ? this.say(this.note, "warn", "ui-warning") : ""}${why}<div class="rn-row">${this.b("see", "rn_crux_see", { cls: "rn-go", send: true })}</div></section>`;
    if (x.step === "see") return `<section class="rn-card"><h3>${esc(x.q)}</h3><p>${esc(this.onServer() ? t("rn_crux_left", { n: n(String(this.cruxLeft() - 1)) }) : t("rn_crux_free"))}</p>${why}<div class="rn-row">${this.b("start", "rn_start", { cls: "rn-go" })}${this.b("cruxnew", "rn_back", { cls: "rn-plain" })}</div></section>`;
    if (x.step === "work") { const j = x.job!, at = !j.asks ? 0 : j.state === "reading" ? 1 : j.asks.some((a) => a.outcome === null && a.tries.length < 2) ? 2 : 3; return `<section class="rn-card"><h3>${esc(x.q)}</h3><ol class="rn-steps">${["plan", "read", "sum", "check"].map((s, i) => `<li class="${i < at ? "done" : i === at ? "now" : ""}"><i>${i < at ? this.ic("ui-check") : ""}</i><span>${esc(t(`rn_step_${s}`))}</span></li>`).join("")}</ol><div class="rn-row">${this.b("stop", "rn_stop")}</div></section>`; }
    const a = riAnswer(x.job!), got = a.asks.some((r) => r.outcome === "answered" || r.outcome === "not_in_documents");
    return `${a.asks.map((r) => `<section class="rn-card"><p class="rn-dim">${esc(r.ask)}</p>${r.outcome === "answered" && r.value !== undefined ? `<p class="rn-big">${esc(n(r.value))}${r.unit ? ` <small>${esc(r.unit)}</small>` : ""}</p>${r.facts!.length > 1 ? `<div class="rn-field"><span class="rn-lab">${esc(t("rn_how_worked"))}</span><span class="rn-sum" dir="ltr">${esc(r.sum!.replace(/F(\d+)/g, (m) => n(r.facts!.find((f) => f.id === m)!.value)).replace(/\*/g, "×").replace(/ - /g, " − ").replace(/\//g, "÷"))} = ${esc(n(r.value))}</span></div>` : ""}<div class="rn-field"><span class="rn-lab">${esc(t("rn_figures_from"))}</span><ul class="rn-figs">${r.facts!.map((f) => `<li><strong>${esc(f.name)}</strong><strong>${esc(n(f.value))}</strong><span>${esc(rnLine(x.job!.passages[f.passage - 1]!.text, f.value))}</span></li>`).join("")}</ul></div>${this.say(t("rn_agreed", { n: n(String(r.agreed)) }), "good", "ui-check")}`
      : r.outcome === "answered" ? `<p>${esc(r.say || r.quote!)}</p><span class="rn-sum">“${esc(r.quote!)}”</span>${this.say(t("rn_agreed", { n: n(String(r.agreed)) }), "good", "ui-check")}` : `<h3>${esc(t(r.outcome === "not_in_documents" ? "rn_not_in" : "rn_unsure"))}</h3><p>${esc(t(r.outcome === "not_in_documents" ? "rn_not_in_note" : r.why === "stopped" ? "rn_stopped" : r.why === "rate_side" ? "rn_rate_side" : r.why === "same_answer" ? "rn_twice" : "rn_unsure_note"))}</p>`}</section>`).join("")}${a.left_out.length ? this.say(t("rn_file_bad"), "warn", "ui-warning") : ""}${why}${got || !this.onServer() ? "" : this.say(t("rn_crux_none"))}<div class="rn-row">${this.b("cruxnew", "rn_ask_again", { cls: "rn-go" })}</div><p class="rn-dim">${esc(t("rn_can_be_wrong"))}</p>`;
  }
}
