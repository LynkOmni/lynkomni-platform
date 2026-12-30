/** Visitors invited before the day (LynkAttend, build section 13). Rules: catalog/visitors.v1.json; the Python reference is core/visitors.py
 *  (contract/vectors/visitors.v1.json, `python3 tools/visitors_vectors.py` after a change). The kiosk never refuses anybody and never says
 *  why someone waits; names, codes and signatures never go into an event. */
import { screenName } from "./screenname.js";
import type { NameHow } from "./screenname.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { VISITORS } from "./visitors.generated.js";

export type VpDocument = (typeof VISITORS.documents)[number];
export interface VpDraft { names: string[]; host: string; from: string; until: string; start: number; end: number; every?: number; group?: string; hosts?: string[]; tell?: string[] }
export type VpAnswers = Record<string, string>;
export interface VpQuestion { id: string; text: string; type: string; must: boolean; alert: string }
export interface VpKind { id: string; name: string; manager: boolean; questions: VpQuestion[] }
/** What a manager sets for visitors at the place. */
export interface VpSet { walk_in: boolean; fallback: string; welcome: string; bye: string; badge_on: boolean; badge: string[]; kinds: VpKind[] }
export interface VpLog { in: number; out: number | null; visitor?: string }
export interface VpRules { every?: number; walk?: boolean; from: string; until: string; start: number; end: number; paper: boolean; approved: string | null; refused: boolean; cancelled: boolean; log: VpLog[]; signed: { mark: string } | null }
export interface VpVisit extends VpRules { id: string; name: string; host: string; by: string; code: string; kind: string; group: string; hosts: string[]; tell: string[]; answers: VpAnswers }
export interface VpPaper { version: number; title: string; text: string; mark: string }
export interface VpName { id: string; name: string; reason: string; added: string }
export type VpState = "waiting" | "expected" | "inside" | "over" | "no_show" | "refused" | "cancelled";
export type VpSay = "ok" | "ask" | "inside" | "other_day" | "early" | "pause";

export function vpDayNo(d: string): number | null { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d); if (!m) return null; const x = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!); return new Date(x).toISOString().slice(0, 10) === d ? x / 86_400_000 : null; }
export function vpProblems(v: VpDraft, today: string): string[] {
  const names = v.names.map((n) => n.trim()).filter(Boolean), a = vpDayNo(v.from), z = vpDayNo(v.until), t = vpDayNo(today)!, out: string[] = [];
  if (!names.length || names.length > VISITORS.names_at_once || names.some((n) => [...n].length > VISITORS.name_max)) out.push("names");
  if (!v.host) out.push("host");
  if (a === null || z === null || a < t || z < a || z - a >= VISITORS.longest_days || a - t > VISITORS.ahead_days || (!!v.every && z - a < v.every)) out.push("days");
  if (!(v.start >= 0 && v.start < v.end && v.end <= 1439)) out.push("times");
  if (!(VISITORS.every as readonly number[]).includes(v.every ?? 0)) out.push("every");
  if ([...(v.group ?? "")].length > VISITORS.group_max) out.push("group");
  if (new Set([v.host, ...(v.hosts ?? [])]).size > VISITORS.hosts_max || new Set(v.tell ?? []).size > VISITORS.hosts_max) out.push("hosts");
  return out;
}
type VpDays = { from: string; until: string; every?: number };
const vpIso = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10);
/** True on a day of the visit: every day from the first to the last, or only the same weekday as the first. */
export const vpComing = (v: VpDays, day: string): boolean => { const n = vpDayNo(day)!, a = vpDayNo(v.from)!; return a <= n && n <= vpDayNo(v.until)! && (!v.every || (n - a) % v.every === 0); };
/** The next day the visitor is expected, today included; null when there is none. */
export function vpNextDay(v: VpDays, today: string): string | null { const a = vpDayNo(v.from)!, step = v.every || 1; let n = Math.max(a, vpDayNo(today)!); n += (step - ((n - a) % step)) % step; return n <= vpDayNo(v.until)! ? vpIso(n) : null; }
export function vpUnanswered(k: VpKind | null, answers: VpAnswers): string[] {
  const a = (q: VpQuestion): string => (answers[q.id] ?? "").trim();
  return k ? k.questions.filter((q) => (q.must && !a(q)) || [...a(q)].length > VISITORS.kinds.answer_max || (q.type === "yes_no" && !["", "yes", "no"].includes(a(q)))).map((q) => q.id) : [];
}
/** This kind always waits for a manager, or an answer asks for one. Never a refusal, and the visitor is not told why. */
export const vpAsksManager = (k: VpKind | null, answers: VpAnswers): boolean => k !== null && (k.manager || k.questions.some((q) => q.alert !== "" && (answers[q.id] ?? "").trim() === q.alert));
export const vpPassText = (code: string): string => VISITORS.pass_start + code;
/** The code on a pass held up to the camera; nothing when it is another code. */
export const vpPassRead = (text: string): string => { const c = text.startsWith(VISITORS.pass_start) ? text.slice(VISITORS.pass_start.length) : ""; return c.length === VISITORS.code_digits && /^[0-9]+$/.test(c) ? c : ""; };
/** The one person whose name holds every word that was typed; nothing when there is none or more than one. */
export function vpFindHost(typed: string, people: readonly { id: string; name: string }[]): string {
  const w = vpPlainName(typed).split(" ").filter(Boolean); if ([...w.join("")].length < VISITORS.host_letters) return "";
  const hit = people.filter((p) => { const n = vpPlainName(p.name).split(" "); return w.every((x) => n.includes(x)); }); return hit.length === 1 ? hit[0]!.id : "";
}
export const vpPlainName = (name: string): string => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, " ").split(/\s+/).filter(Boolean).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(" ");
export function vpOnList<R extends { name: string; added: string }>(name: string, rows: readonly R[], today: string): R | null {
  const n = vpPlainName(name), t = vpDayNo(today)!; return (n && rows.find((r) => vpPlainName(r.name) === n && t - vpDayNo(r.added)! <= VISITORS.list_kept_days)) || null;
}
export function vpState(v: VpRules, today: string): VpState {
  if (v.cancelled) return "cancelled"; if (v.refused) return "refused"; if (v.log.length && v.log[v.log.length - 1]!.out === null) return "inside";
  if (v.approved === null) return today <= v.until ? "waiting" : "over"; return today <= v.until ? "expected" : v.log.length ? "over" : "no_show";
}
export function vpDoor(v: VpRules, today: string, minute: number): VpSay {
  const s = vpState(v, today); if (s === "inside") return "inside"; if (s !== "expected") return "ask"; if (!vpComing(v, today)) return "other_day";
  if (minute < v.start - VISITORS.early_minutes) return "early"; return minute > v.end ? "ask" : "ok";
}
export const vpPaperMark = (title: string, text: string): string => shaHex(sha256(shaUtf8(`${title}\n${text}`)));
export function vpStep(v: VpRules, paper: { mark: string } | null, doc: string, listed: boolean, kind: VpKind | null = null, answers: VpAnswers = {}): "paper" | "questions" | "document" | "manager" | "in" {
  if (v.paper && paper && v.signed?.mark !== paper.mark) return "paper"; if (vpUnanswered(kind, answers).length) return "questions"; if (!(VISITORS.documents as readonly string[]).includes(doc)) return "document";
  return doc === "none" || listed || v.walk || vpAsksManager(kind, answers) ? "manager" : "in";
}
export const vpNewSet = (): VpSet => ({ walk_in: false, fallback: "", welcome: "", bye: "", badge_on: false, badge: [...VISITORS.badge.first], kinds: VISITORS.kinds.given.map((id) => ({ id, name: "", manager: false, questions: [] })) });

export interface VpPort {
  now: () => number; tz: () => string; id: () => string; digits: (n: number) => string;
  people: () => { id: string; name: string }[];
  /** The sign-in itself stays LynkAttend's: it writes the event, tells the host and keeps the fire list. Gives the visitor's own id. */
  signIn: (v: VpVisit, doc: VpDocument, waits: boolean, more: { with: number; answers: VpAnswers }) => string;
  /** The visitor signs out by themselves. */
  signOut?: (visitor: string) => void;
  emit: (type: string, payload: Record<string, unknown>) => void;
}
export class LiveVisits {
  visits: VpVisit[] = []; list: VpName[] = []; paper: VpPaper | null = null; note: string[] = []; shown: { id: string; code: string }[] = [];
  set: VpSet = vpNewSet(); /** a paper of its own for a kind, by the kind's id */ papers: Record<string, VpPaper> = {};
  /** The kiosk's own steps; forgotten when the visitor leaves it. */
  kiosk: { step: "code" | "who" | "paper" | "ask" | "doc" | "done" | "out" | "bye"; typed: string; say: VpSay | ""; visit: string; sign: string; agree: boolean; waits: boolean; name: string; host: string; kind: string; miss: string[]; answers: VpAnswers; asked: boolean; with: number; print: boolean } = LiveVisits.fresh();
  /** A visitor without an invitation, while they are still at the kiosk; nothing is kept when they walk away. */
  private draft: VpVisit | null = null;
  private wrong = 0; private until = 0;
  constructor(private p: VpPort) {}
  static fresh(): LiveVisits["kiosk"] { return { step: "code", typed: "", say: "", visit: "", sign: "", agree: false, waits: false, name: "", host: "", kind: "guest", miss: [], answers: {}, asked: false, with: 0, print: false }; }
  today(): string { return new Intl.DateTimeFormat("en-CA", { timeZone: this.p.tz(), year: "numeric", month: "2-digit", day: "2-digit" }).format(this.p.now()); }
  private minute(): number { const x = new Intl.DateTimeFormat("en-GB", { timeZone: this.p.tz(), hour: "2-digit", minute: "2-digit", hour12: false }).format(this.p.now()).split(":").map(Number); return (x[0]! % 24) * 60 + x[1]!; }
  get(id: string): VpVisit { const v = this.draft?.id === id ? this.draft : this.visits.find((x) => x.id === id); if (!v) throw new Error("there is no such visit"); return v; }
  private newCode(): string { for (;;) { const c = this.p.digits(VISITORS.code_digits); if (!this.visits.some((v) => v.code === c)) return c; } }
  private said(v: VpVisit, state: string): void { this.p.emit("VisitPlanned", { visit_id: v.id, state, host_id: v.host }); }

  kindOf(v: { kind: string }): VpKind | null { return this.set.kinds.find((k) => k.id === v.kind) ?? null; }
  /** The paper of the visitor's own kind, or the place's general one. */
  paperOf(v: { kind: string }): VpPaper | null { return this.papers[v.kind] ?? this.paper; }
  private blank(name: string, host: string, who: string): VpVisit { const d = this.today(); return { id: this.p.id(), name, host, by: who, code: this.newCode(), kind: "guest", group: "", hosts: [], tell: [], answers: {}, every: 0, from: d, until: d, start: 0, end: 1439, paper: false, approved: null, refused: false, cancelled: false, log: [], signed: null }; }
  invite(d: VpDraft & { paper: boolean; kind?: string; answers?: VpAnswers }, who: { id: string; boss: boolean }): string[] {
    const why = vpProblems(d, this.today()); if (why.length) return why; this.shown = [];
    for (const n of d.names.map((x) => x.trim()).filter(Boolean)) {
      const kind = d.kind ?? "guest", v: VpVisit = { ...this.blank(n, d.host, who.id), kind, group: (d.group ?? "").trim(), hosts: (d.hosts ?? []).filter((x) => x !== d.host), tell: (d.tell ?? []).filter((x) => x !== d.host && !(d.hosts ?? []).includes(x)), answers: { ...d.answers }, every: d.every ?? 0, from: d.from, until: d.until, start: d.start, end: d.end, paper: d.paper && this.paperOf({ kind }) !== null, approved: who.boss ? who.id : null };
      this.visits.push(v); this.shown.push({ id: v.id, code: v.code }); this.said(v, who.boss ? "expected" : "waiting");
    }
    return [];
  }
  decide(id: string, yes: boolean, boss: string): void { const v = this.get(id); if (vpState(v, this.today()) !== "waiting") return; if (yes) v.approved = boss; else v.refused = true; this.said(v, yes ? "expected" : "refused"); }
  cancel(id: string): void { const v = this.get(id), s = vpState(v, this.today()); if (s !== "waiting" && s !== "expected") return; v.cancelled = true; this.said(v, "cancelled"); }
  again(id: string): void { const v = this.get(id); v.code = this.newCode(); this.shown = [{ id, code: v.code }]; }
  setPaper(title: string, text: string, kind = ""): boolean {
    title = title.trim(); text = text.trim(); if (!title || !text || [...title].length > VISITORS.paper.title_max || [...text].length > VISITORS.paper.text_max) return false;
    const mark = vpPaperMark(title, text); const was = kind ? this.papers[kind] : this.paper, next = { version: (was?.version ?? 0) + 1, title, text, mark }; if (was?.mark !== mark) { if (kind) this.papers[kind] = next; else this.paper = next; } return true;
  }
  checkName(name: string, reason: string): boolean { if (!vpPlainName(name) || !reason.trim() || [...reason].length > VISITORS.reason_max || [...name].length > VISITORS.name_max) return false; this.list.push({ id: this.p.id(), name: name.trim(), reason: reason.trim(), added: this.today() }); return true; }

  /** A code at the kiosk. A wrong one and one that opens nothing now say the same, so nobody learns who is expected. */
  enter(code: string): void {
    const k = this.kiosk, t = this.p.now(); if (t < this.until) { k.say = "pause"; k.typed = ""; return; }
    const v = this.visits.find((x) => x.code === code); k.typed = "";
    if (!v) { this.wrong += 1; const stop = this.wrong >= VISITORS.wrong_tries; if (stop) { this.wrong = 0; this.until = t + VISITORS.pause_seconds * 1000; } k.say = stop ? "pause" : "ask"; return; }
    this.wrong = 0; k.say = vpDoor(v, this.today(), this.minute()); k.visit = k.say === "ask" ? "" : v.id;
    if (k.say === "ok") { k.answers = { ...v.answers }; this.on(v); } else if (k.say === "inside") k.step = "out";
  }
  /** The questions of this visitor that nobody has answered before the visit. */
  open(): VpQuestion[] { const v = this.get(this.kiosk.visit); return this.kindOf(v)?.questions.filter((q) => !(v.answers[q.id] ?? "").trim()) ?? []; }
  private on(v: VpVisit): void { const k = this.kiosk; k.step = vpStep(v, this.paperOf(v), "official", false) === "paper" ? "paper" : !k.asked && this.open().length ? "ask" : "doc"; }
  /** Without an invitation: the visitor says who they are and whom they visit. The kiosk never says whether it knows the name. */
  walk(): boolean {
    const k = this.kiosk; if (!this.set.walk_in) return false; k.miss = []; if (!k.name.trim() || [...k.name.trim()].length > VISITORS.name_max) k.miss.push("name"); if (!k.host.trim()) k.miss.push("host"); if (k.miss.length) return false;
    const v = (this.draft = { ...this.blank(k.name.trim(), vpFindHost(k.host, this.p.people()) || this.set.fallback, "kiosk"), walk: true, approved: "kiosk", kind: k.kind, paper: this.paperOf(k) !== null }); k.visit = v.id; this.on(v); return true;
  }
  answer(): boolean { const k = this.kiosk; k.miss = vpUnanswered(this.kindOf(this.get(k.visit)), k.answers); if (k.miss.length) return false; k.asked = true; this.on(this.get(k.visit)); return true; }
  sign(): boolean {
    const k = this.kiosk, v = this.get(k.visit), p = this.paperOf(v); if (!p || !k.agree || !k.sign.trim() || [...k.sign].length > VISITORS.name_max) return false;
    v.signed = { mark: p.mark }; this.p.emit("VisitorPaperSigned", { visit_id: v.id, mark: p.mark }); k.sign = ""; this.on(v); return true;
  }
  arrive(doc: VpDocument): void {
    const k = this.kiosk, v = this.get(k.visit), s = vpStep(v, this.paperOf(v), doc, vpOnList(v.name, this.list, this.today()) !== null, this.kindOf(v), k.answers); if (s !== "manager" && s !== "in") return;
    if (this.draft === v) { this.visits.push(v); this.draft = null; }
    v.log.push({ in: this.p.now(), out: null, visitor: this.p.signIn(v, doc, s === "manager", { with: k.with, answers: { ...k.answers } }) }); k.waits = s === "manager"; k.step = "done";
  }
  /** At the kiosk with their own code: signed out by themselves. */
  leave(): void { const k = this.kiosk, v = this.get(k.visit), l = v.log[v.log.length - 1]; if (!l || l.out !== null) return; l.out = this.p.now(); if (l.visitor) this.p.signOut?.(l.visitor); k.step = "bye"; }
  /** LynkAttend says a visitor left, or was not let in. */
  left(visitor: string): void { for (const v of this.visits) for (const l of v.log) if (l.visitor === visitor && l.out === null) l.out = this.p.now(); }
}

type VpT = (k: string, vars?: Record<string, string | number>) => string;
export interface VpLook { t: VpT; icon: (id: string) => string; day: (d: string) => string; time: (minutes: number) => string; boss: boolean; /** what a shared screen shows of a name */ names?: NameHow; /** the place's own name, for a badge */ place?: string; /** the camera of the kiosk, opened only after LynkOmni's own question */ camera?: () => { state: string; video: string } }
export const vpE = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const vpWhen = (v: VpRules, L: VpLook): string => `${L.day(v.from)}${v.until === v.from ? "" : ` – ${L.day(v.until)}`}, ${L.time(v.start)} – ${L.time(v.end)}`;
const vpBtn = (act: string, text: string, cls = "ghost small", attrs = ""): string => `<button type="button" class="${cls}" data-act="${act}" ${attrs}>${vpE(text)}</button>`;
const vpField = (id: string, label: string, input: string): string => `<label class="fld" for="${id}"><span>${vpE(label)}</span>${input}</label>`;
const VP_GIVEN: Record<string, string> = { guest: "ppl_vk_k_guest", contractor: "ppl_vk_k_contractor", interview: "ppl_vk_k_interview", delivery: "ppl_vk_k_delivery" };
export const vpKindName = (k: VpKind | null, t: VpT): string => (k ? k.name || t(VP_GIVEN[k.id] ?? "ppl_vk_k_guest") : "");
/** The lines of a badge: only what the place chose, and never a photo. */
export function vpBadge(v: VpVisit, s: LiveVisits, more: { with: number; place: string; day: string; host: string }, t: VpT): string[] {
  const part: Record<string, string> = { name: v.name, group: v.group, kind: vpKindName(s.kindOf(v), t), host: more.host ? t("ppl_at_visiting", { name: more.host }) : "", day: more.day, with: more.with ? t("ppl_vk_with_n", { n: more.with }) : "", place: more.place };
  return VISITORS.badge.parts.filter((x) => s.set.badge.includes(x)).map((x) => part[x]!).filter(Boolean);
}
/** What comes out of the kiosk's printer: the paper the visitor asked for, or their badge once they may go in. */
export function vpSlip(s: LiveVisits, people: { id: string; name: string }[], L: VpLook): string[] | null {
  const k = s.kiosk; if (k.step !== "done" || !k.visit) return null; const v = s.get(k.visit), p = s.paperOf(v);
  if (k.print && p) return [p.title, p.text, `${v.name}, ${L.day(s.today())}`];
  return s.set.badge_on && !k.waits ? vpBadge(v, s, { with: k.with, place: L.place ?? "", day: L.day(s.today()), host: screenName(people.find((x) => x.id === v.host) ?? { name: "" }, L.names) }, L.t) : null;
}
/** The kiosk: the code, the paper, the document, then welcome or please wait. */
export function vpKioskHtml(s: LiveVisits, people: { id: string; name: string }[], L: VpLook): string {
  const { t } = L, k = s.kiosk, v = k.visit ? s.get(k.visit) : undefined, host = (id = ""): string => screenName(people.find((p) => p.id === id) ?? { name: "" }, L.names), kiosk = (body: string, attrs = ""): string => `<div class="vp-kiosk" ${attrs}>${body}</div>`;
  const missing = (id: string): string => (k.miss.includes(id) ? `<p class="notice" role="status">${vpE(t("ppl_vk_need"))}</p>` : ""), text = (id: string, label: string, val: string, hint: string): string => vpField(`vp-k-${id}`, label, `<input id="vp-k-${id}" aria-label="${vpE(label)}" type="text" autocomplete="off" data-in="vp:k${id}" placeholder="${vpE(hint)}" value="${vpE(val)}">`);
  if (k.step === "code") {
    const why = !k.say || k.say === "ok" ? "" : k.say === "pause" ? t("ppl_door_paused") : (k.say === "early" || k.say === "other_day") && v ? t("vp_k_when", { when: vpWhen(v, L) }) : t("vp_k_no"), cam = L.camera?.();
    return kiosk(`${s.set.welcome ? `<h3 dir="auto">${vpE(s.set.welcome)}</h3>` : ""}${cam?.state === "on" ? `<video id="${cam.video}" class="vp-cam" muted playsinline aria-label="${vpE(t("ppl_vk_camera"))}"></video>` : ""}<h3>${vpE(t("vp_k_type"))}</h3><p class="vp-dots" dir="ltr" role="status" aria-label="${k.typed.length}">${Array.from({ length: VISITORS.code_digits }, (_, i) => `<span>${vpE(k.typed[i] ?? "")}</span>`).join("")}</p>${why ? `<p class="notice" role="status">${vpE(why)}</p>` : ""}
      <div class="ph-keys" dir="ltr">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-act="vp:d:${n}">${n}</button>`).join("")}<button type="button" data-act="vp:back" aria-label="${vpE(t("ppl_at_delete_key"))}">${L.icon("ui-arrow-left")}</button><button type="button" data-act="vp:d:0">0</button><span></span></div>${cam ? vpBtn("vc:cam", t(cam.state === "on" ? "close" : "ppl_vk_camera"), "ghost") : ""}${cam?.state === "none" ? `<p class="sub" role="status">${vpE(t("pm_in_scan_or_type"))}</p>` : ""}${s.set.walk_in ? vpBtn("vp:walk", t("ppl_vk_no_code"), "ghost") : ""}`);
  }
  if (k.step === "who") return kiosk(`<h3>${vpE(t("ppl_vk_no_code"))}</h3>${s.set.kinds.length > 1 ? `<div class="vp-kinds">${s.set.kinds.map((x) => vpBtn(`vp:kkind:${x.id}`, vpKindName(x, t), "ghost", `aria-pressed="${k.kind === x.id}"`)).join("")}</div>` : ""}
      ${text("name", t("ppl_vk_your_name"), k.name, t("hint_name"))}${missing("name")}${text("host", t("ppl_vk_whom"), k.host, t("hint_name"))}${missing("host")}${vpBtn("vp:walkon", t("ppl_sv_next"), "primary")}`);
  const paper = v ? s.paperOf(v) : null;
  if (k.step === "paper" && paper) return kiosk(`<h3 dir="auto">${vpE(paper.title)}</h3><div class="vp-text" dir="auto" tabindex="0">${vpE(paper.text)}</div>
      <button type="button" class="ghost vp-agree" data-act="vp:agree" aria-pressed="${k.agree}">${k.agree ? L.icon("ui-check") : ""}<span>${vpE(t("vp_k_agree"))}</span></button>${vpField("vp-sign", t("vp_k_sign"), `<input id="vp-sign" aria-label="${vpE(t("vp_k_sign"))}" type="text" autocomplete="off" data-in="vp:sign" placeholder="${vpE(t("hint_name"))}" value="${vpE(k.sign)}">`)}${vpBtn("vp:signed", t("vp_sign"), "primary")}`);
  if (k.step === "ask") return kiosk(`${s.open().map((q) => (q.type === "yes_no" ? `<div class="fld" role="group" aria-label="${vpE(q.text)}"><span dir="auto">${vpE(q.text)}</span><div class="vp-kinds">${(["yes", "no"] as const).map((x) => vpBtn(`vp:ka:${q.id}:${x}`, t(x === "yes" ? "ppl_sv_yes" : "ppl_sv_no"), "ghost", `aria-pressed="${k.answers[q.id] === x}"`)).join("")}</div></div>`
      : vpField(`vp-q-${q.id}`, q.text, `<input id="vp-q-${q.id}" aria-label="${vpE(q.text)}" type="text" autocomplete="off" data-in="vp:kq:${q.id}" placeholder="${vpE(t("ppl_vk_answer"))}" value="${vpE(k.answers[q.id] ?? "")}">`)) + missing(q.id)).join("")}${vpBtn("vp:asked", t("ppl_sv_next"), "primary")}`);
  if (k.step === "doc") return kiosk(`<div class="vp-with" role="group" aria-label="${vpE(t("ppl_vk_with_you"))}"><span>${vpE(t("ppl_vk_with_you"))}</span><button type="button" class="ghost" data-act="vp:with:-1" aria-label="−1">−</button><strong role="status">${k.with}</strong><button type="button" class="ghost" data-act="vp:with:1" aria-label="+1">+</button></div><h3>${vpE(t("vp_k_id"))}</h3>${VISITORS.documents.map((d) => vpBtn(`vp:doc:${d}`, t(`ppl_at_doc_${d}`), "kchoice")).join("")}`);
  if (k.step === "out") return kiosk(`<h3>${vpE(t("ppl_vk_leaving"))}</h3>${vpBtn("vp:leave", t("ppl_at_sign_out"), "primary")}${vpBtn("go:home", t("vp_cancel"), "ghost")}`);
  if (k.step === "bye") return kiosk(`<span class="bigcheck">${L.icon("ui-check")}</span><h3 dir="auto">${vpE(s.set.bye || t("ppl_vk_bye"))}</h3>${vpBtn("go:home", t("ppl_at_done"), "primary")}`, 'role="status"');
  return kiosk(`<span class="bigcheck">${L.icon(k.waits ? "ui-clock" : "ui-check")}</span><h3>${vpE(k.waits ? t("vp_k_hold") : t("vp_k_done", { host: host(v?.host) }))}</h3>${v?.walk ? `<p class="vp-code">${vpE(t("ppl_vk_out_code", { code: v.code }))}</p>` : ""}${v?.signed && paper ? vpBtn("vp:print", t("ppl_vk_print_paper"), "ghost") : ""}${vpBtn("go:home", t("ppl_at_done"), "primary")}`, 'role="status"');
}
/** The kiosk's own buttons; the business's side is ts/src/visitdesk.ts. */
export function vpAct(a: string, s: LiveVisits): boolean {
  const [x, what = "", id = "", val = ""] = a.split(":"); if (x !== "vp") return false; const k = s.kiosk;
  if (what === "d") { if (k.typed.length < VISITORS.code_digits) k.typed += id; if (k.typed.length === VISITORS.code_digits) s.enter(k.typed); else k.say = ""; }
  else if (what === "back") k.typed = k.typed.slice(0, -1); else if (what === "agree") k.agree = !k.agree; else if (what === "signed") s.sign(); else if (what === "doc") s.arrive(id as VpDocument);
  else if (what === "walk") { if (s.set.walk_in) k.step = "who"; } else if (what === "walkon") s.walk(); else if (what === "kkind") k.kind = id; else if (what === "ka") k.answers[id] = val; else if (what === "asked") s.answer();
  else if (what === "with") k.with = Math.min(VISITORS.with_max, Math.max(0, k.with + Number(id))); else if (what === "leave") s.leave(); else if (what === "print") k.print = true; else return false;
  return true;
}
/** What is typed at the kiosk. True: it was ours. */
export function vpInput(key: string, value: string, s: LiveVisits): boolean {
  if (!key.startsWith("vp:")) return false; const x = key.slice(3), k = s.kiosk;
  if (x === "sign") k.sign = value; else if (x === "kname") k.name = value; else if (x === "khost") k.host = value; else if (x.startsWith("kq:")) k.answers[x.slice(3)] = value; else return false;
  return true;
}
