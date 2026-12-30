/** What stands around a lesson in My learning (build section 7, blueprint 78.4 to 78.11; catalog/academy.v1.json): papers to keep, news from
 *  the teacher, classes with a place or the waiting list, paths of courses, the days a person chose to learn on, one certificate as a page
 *  to print or keep, checking somebody's certificate by its code, and a file handed in as work. Drawn only for ts/src/academylearn.ts,
 *  from ts/src/academylive.ts. Words: web/courses (prefix cl_) and web/academy (ac_). */
import { ACADEMY_RULES } from "./academy.generated.js";
import { acFileProblem } from "./academylive.js";
import type { AcCert, AcLesson, AcLive, AcLook, AcRes, AcWorkFile, LiveAcademy } from "./academylive.js";
import { copyFieldHtml } from "./copyfield.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";

type AmT = (k: string, v?: Record<string, string | number>) => string;
const amEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Where anyone checks a certificate. */
export const AM_CHECK_AT = "lynkomni.com/verify";
/** What a file is, told from its first bytes and never from its name: a PDF, a picture, plain text, or anything else (refused). */
export function amKind(b: Uint8Array): string {
  const at = (x: readonly number[], n = 0): boolean => b.length >= n + x.length && x.every((v, i) => b[n + i] === v);
  if (at([0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; if (at([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png"; if (at([0xff, 0xd8, 0xff])) return "jpeg"; if (at([0x52, 0x49, 0x46, 0x46]) && at([0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  if (!b.length || b.includes(0) || at([0x4d, 0x5a]) || at([0x23, 0x21]) || at([0x50, 0x4b])) return "other";
  try { const s = new TextDecoder("utf-8", { fatal: true }).decode(b.length >= 65536 ? b.slice(0, 65532) : b, { stream: true }); return /^\s*</.test(s) ? "other" : "csv"; } catch { return "other"; }
}
export interface AmLook { t: AmT; icon: (id: string) => string; lang: () => string; today: () => string; now: () => number; say: (s: string | undefined) => string; day: (d: string) => string; prefix: string; rtl: () => boolean; redraw: () => void }

export class LearnMore {
  /** A file chosen as work, before it is handed in; why the last one was refused. */
  file: AcWorkFile | null = null; fileWhy = ""; private days: number[] | null = null; private at = ""; private code = ""; private seen: string | null = null; private away: Record<string, string> = {}; private recOpen = false;
  constructor(private readonly c: AmLook) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get code2(): string { const l = this.c.lang(); return /^[a-z]{2,3}(-|$)/.test(l) && !l.startsWith("xx") ? l : "en"; }
  private btn(act: string, word: string, cls = "secondary", v?: Record<string, string | number>, more = ""): string { return `<button type="button" class="${cls}" data-act="${amEsc(this.c.prefix + act)}"${more}>${amEsc(this.t(word, v))}</button>`; }
  private part(word: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${amEsc(this.t(word))}</h2>${rule ? `<p class="note">${amEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private when(ms: number): string { return new Intl.DateTimeFormat(this.code2, { dateStyle: "full", timeStyle: "short" }).format(new Date(ms)); }
  /** The time of day a moment is, on this device. */
  time(ms: number): string { return new Intl.DateTimeFormat(this.code2, { timeStyle: "short" }).format(new Date(ms)); }
  reset(): void { this.file = null; this.fileWhy = ""; this.seen = null; this.away = {}; this.recOpen = false; }

  // ---- papers and work with a file ------------------------------------------------------------------------------------------------
  papers(l: AcLesson): string { return l.papers?.length ? this.part("cl_papers", `<ul class="rows">${l.papers.map((p) => `<li><span>${this.c.icon("ui-doc")} <strong>${amEsc(this.c.say(p.name))}</strong></span>${this.btn(`paper:${p.id}`, "cl_keep_paper", "secondary", undefined, ` aria-label="${amEsc(`${this.t("cl_keep_paper")}: ${this.c.say(p.name)}`)}"`)}</li>`).join("")}</ul>`) : ""; }
  private doc(title: string, about: string[], heading: string, lines: string[]): OutDoc { return { title, about, sections: [{ heading, lines }], lang: this.code2, dir: this.c.rtl() ? "rtl" : "ltr", file: title }; }
  keepPaper(l: AcLesson, id: string): OutDoc | null { const p = l.papers?.find((x) => x.id === id); if (!p) return null; const d = this.doc(this.c.say(p.name), [this.c.say(l.title)], "", p.lines.map((x) => this.c.say(x))); deliverOutput(d, "docx"); return d; }
  /** The box to choose a file as work. Its kind is told from what is inside it. */
  fileHtml(): string {
    const f = this.file, size = (b: number): string => new Intl.NumberFormat(this.code2, { style: "unit", unit: b < 1000000 ? "kilobyte" : "megabyte", maximumFractionDigits: 0 }).format(Math.ceil(b / (b < 1000000 ? 1000 : 1000000)));
    return `<div class="al-file"><p class="note">${amEsc(this.t("cl_file_rule", { size: size(ACADEMY_RULES.work_files.most_bytes) }))}</p><div class="acl-acts"><label class="secondary bd-upload" for="alFile">${this.c.icon("ui-plus")}<span>${amEsc(this.t("cl_file"))}</span></label><input class="bd-file" id="alFile" type="file" data-alfile accept=".pdf,.png,.jpg,.jpeg,.webp,.txt">${f ? this.btn("nofile", "bd_remove") : ""}</div>${f ? uploadHtml(`${f.name} · ${size(f.bytes)}`, 0, "queued", this.t) : ""}${this.fileWhy ? noticeHtml(this.t, { level: "error", text: this.t(`cl_e_${this.fileWhy}`), how: this.t("cl_file_how") }) : ""}</div>`;
  }
  take(name: string, bytes: Uint8Array, size = bytes.length): void { const f = { name: name.slice(0, 120), kind: amKind(bytes), bytes: size }, why = acFileProblem(f); this.fileWhy = why ?? ""; this.file = why ? null : f; if (Object.keys(this.away).length) this.recOpen = true; }

  // ---- news, classes and paths ----------------------------------------------------------------------------------------------------
  news(A: LiveAcademy, who: string, course: string): string { const l = A.newsFor(who, course); return l.length ? this.part("cl_news", `<ul class="rows">${l.map((n) => `<li><span><strong>${amEsc(this.c.day(n.day))} · ${amEsc(A.people.get(n.by)?.name ?? "")}</strong><br><span data-names="off">${amEsc(this.c.say(n.text))}</span></span></li>`).join("")}</ul>`) : ""; }
  private live(A: LiveAcademy, who: string, l: AcLive, title = ""): string {
    const going = l.going.includes(who), place = l.waiting.indexOf(who), left = l.seats - l.going.length, soon = this.c.now() >= l.start - ACADEMY_RULES.live.door_early_minutes * 60000;
    const state = going ? this.t("cl_going") : place >= 0 ? this.t("cl_waiting", { n: place + 1 }) : left > 0 ? this.t("cl_places", { n: left }) : this.t("cl_full");
    return `<li><span><strong>${amEsc(this.when(l.start))}</strong><br>${title ? `${amEsc(title)}<br>` : ""}<span class="note">${amEsc(`${this.t("ac_minutes", { n: l.minutes })} · ${A.people.get(l.teacher)?.name ?? ""}`)}</span><br>${amEsc(state)}</span><span class="acl-acts">${going && soon ? this.btn(`live:in:${l.id}`, "cl_go_in", "primary") : ""}${going || place >= 0 ? this.btn(`live:out:${l.id}`, "cl_give_up") : this.btn(`live:book:${l.id}`, left > 0 ? "cl_take_place" : "cl_join_wait", "primary")}</span></li>`;
  }
  classes(A: LiveAcademy, who: string, course: string): string { const l = A.lives.filter((x) => x.course === course && !x.over && x.start + x.minutes * 60000 > this.c.now()).sort((a, b) => a.start - b.start); return l.length ? this.part("cl_classes", `<ul class="rows">${l.map((x) => this.live(A, who, x)).join("")}</ul>`) : ""; }
  /** On My learning's first page: the classes the person has a place in or waits for. */
  mine(A: LiveAcademy, who: string): string { const l = A.lives.filter((x) => !x.over && x.start + x.minutes * 60000 > this.c.now() && (x.going.includes(who) || x.waiting.includes(who))).sort((a, b) => a.start - b.start); return l.length ? this.part("cl_classes", `<ul class="rows">${l.map((x) => this.live(A, who, x, this.c.say(A.course(x.course)!.title))).join("")}</ul>`) : ""; }
  paths(A: LiveAcademy, who: string): string {
    const day = this.c.today(), l = A.paths.filter((p) => p.steps.flat().some((x) => A.mayLearn(who, x, day))); if (!l.length) return "";
    return this.part("cl_paths", l.map((p) => { const s = A.onPath(who, p.id, day)!; return `<div class="al-path"><h3>${amEsc(this.c.say(p.title))}</h3><ol class="al-list" data-order="fixed" data-why="steps">${p.steps.map((courses, i) => { const now = i === s.step; return `<li class="al-row"><span class="al-n">${i < s.step ? this.c.icon("ui-check") : i + 1}</span><div class="al-t">${courses.map((x) => { const word = A.enrol(who, x) ? "ac_go_on" : "ac_start", name = this.c.say(A.course(x)!.title); return `<div class="al-choice"><strong>${amEsc(name)}</strong>${now && A.mayLearn(who, x, day) ? this.btn(`open:${x}`, word, courses.length > 1 ? "secondary" : "primary", undefined, ` aria-label="${amEsc(`${this.t(word)}: ${name}`)}"`) : ""}</div>`; }).join("")}${i < s.step ? `<span class="note">${amEsc(this.t("ac_l_done"))}</span>` : ""}</div></li>`; }).join("")}</ol></div>`; }).join(""));
  }

  // ---- days to learn on -----------------------------------------------------------------------------------------------------------
  study(A: LiveAcademy, who: string): string {
    const s = A.study.get(who), days = this.days ?? s?.days ?? [], at = this.at || s?.at || ACADEMY_RULES.study.times[2]!, name = (n: number): string => new Intl.DateTimeFormat(this.code2, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, n)));   // 1 January 2024 was a Monday
    const clock = (x: string): string => new Intl.DateTimeFormat(this.code2, { timeStyle: "short", timeZone: "UTC" }).format(new Date(`2024-01-01T${x}:00Z`));
    return `<details class="cp-more al-study"${this.days ? " open" : ""}><summary>${amEsc(s ? this.t("cl_study_on", { days: new Intl.ListFormat(this.code2, { type: "conjunction" }).format(s.days.map(name)), time: clock(s.at) }) : this.t("cl_study"))}</summary><p class="note">${amEsc(this.t("cl_study_rule"))}</p><div class="al-days" role="group" aria-label="${amEsc(this.t("cl_study"))}">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<button type="button" class="al-pick${days.includes(n) ? " on" : ""}" role="checkbox" aria-checked="${days.includes(n)}" data-act="${this.c.prefix}day:${n}"><i class="alq-tick checkbox"></i><span>${amEsc(name(n))}</span></button>`).join("")}</div>
      <label class="of-field" for="alAt"><span>${amEsc(this.t("cl_study_at"))}</span><select id="alAt" data-in="${this.c.prefix}m:at">${ACADEMY_RULES.study.times.map((x) => `<option value="${x}"${x === at ? " selected" : ""}>${amEsc(clock(x))}</option>`).join("")}</select></label><div class="acl-acts">${this.btn("study", "bd_save", "primary")}${s ? this.btn("nostudy", "cl_study_stop") : ""}</div></details>`;
  }
  today(A: LiveAcademy, who: string): string { return A.studyDay(who, this.c.today()) ? `<p class="al-state">${this.c.icon("ui-info")}<strong>${amEsc(this.t("cl_study_today"))}</strong></p>` : ""; }

  // ---- certificates ---------------------------------------------------------------------------------------------------------------
  private certDoc(A: LiveAcademy, x: AcCert): OutDoc { const s = A.check(x.code, this.c.today())!, name = A.people.get(x.person)?.name ?? ""; return { ...this.doc(this.t("cl_cert"), [A.org], this.c.say(s.course), [this.t("cl_cert_for", { name }), this.t("cl_cert_on", { day: this.c.day(s.day) }), ...(s.until ? [this.t("ac_cert_until", { day: this.c.day(s.until) })] : []), `${this.t("ac_cert_code")}: ${x.code}`, this.t("cl_cert_at", { address: AM_CHECK_AT }), ...[A.look.line, A.look.signer].filter(Boolean)]), file: `${this.t("cl_cert")} ${this.c.say(s.course)}` }; }
  cert(A: LiveAcademy, x: AcCert): string {
    const s = A.check(x.code, this.c.today())!, name = A.people.get(x.person)?.name ?? "", on = s.state === "valid" || s.state === "expiring";
    return `<div class="acl-acts">${this.btn("home", "ac_all_courses", "link")}</div>${amCertLook(A.look, `<p class="al-cert-org" data-names="off">${amEsc(A.org)}</p><h2>${amEsc(this.t("cl_cert"))}</h2><p>${amEsc(this.t("cl_cert_for", { name }))}</p><p class="al-cert-of">${amEsc(this.c.say(s.course))}</p><p>${amEsc(this.t("cl_cert_on", { day: this.c.day(s.day) }))}</p>${s.until ? `<p>${amEsc(this.t("ac_cert_until", { day: this.c.day(s.until) }))}</p>` : ""}<p class="al-state">${this.c.icon(on ? "ui-check" : "ui-info")}<strong>${amEsc(this.t(`ac_cert_${s.state}`))}</strong></p>`)}
      <section class="of-form"><p class="note">${amEsc(this.t("ac_cert_rule"))}</p><label class="of-field"><span>${amEsc(this.t("ac_cert_code"))}</span>${copyFieldHtml(this.c.t, { name: this.t("ac_cert_code"), value: x.code })}</label><p class="note">${amEsc(this.t("cl_cert_at", { address: AM_CHECK_AT }))}</p>${on ? outputsHtml(this.c.t, amEsc, `${this.c.prefix}certout`) : ""}</section>`;
  }
  certOut(A: LiveAcademy, x: AcCert, kind: string): void { deliverOutput(this.certDoc(A, x), kind as OutputKind); }
  checkBox(A: LiveAcademy): string {
    const s = this.seen === null ? undefined : A.check(this.seen, this.c.today());
    const out = s === undefined ? "" : s === null ? `<p class="al-state">${this.c.icon("ui-info")}<strong>${amEsc(this.t("cl_check_none"))}</strong></p>` : `<p class="al-state">${this.c.icon(s.state === "valid" || s.state === "expiring" ? "ui-check" : "ui-info")}<strong>${amEsc(this.t(`ac_cert_${s.state}`))}</strong></p><p>${amEsc(`${this.c.say(s.course)} · ${s.organisation}`)}</p><p class="note">${amEsc(s.until ? this.t("ac_cert_until", { day: this.c.day(s.until) }) : this.c.day(s.day))}</p>`;
    return `<details class="cp-more"${this.seen !== null || this.code ? " open" : ""}><summary>${amEsc(this.t("cl_check"))}</summary><label class="of-field" for="alCode2"><span>${amEsc(this.t("ac_cert_code"))}</span><input id="alCode2" autocomplete="off" dir="ltr" spellcheck="false" data-in="${this.c.prefix}m:code" value="${amEsc(this.code)}" placeholder="3f9a01c27be4d586"></label><div class="acl-acts">${this.btn("check", "cl_check")}</div><div aria-live="polite">${out}</div></details>`;
  }

  // ---- a person's whole record ----------------------------------------------------------------------------------------------------
  /** Everything I learned here and elsewhere, to keep, and what the organisation knows of me, with its reason. */
  record(A: LiveAcademy, who: string): string {
    const l = A.record(who, who, this.c.today()) ?? [], own = A.own.get(who) ?? {}, live = A.courses.filter((c) => c.versions.length && A.mayLearn(who, c.id, this.c.today())), wait = A.elsewhere.filter((x) => x.person === who && !x.by); if (!l.length && !live.length) return "";
    const text = (k: string, word: string, eg: string): string => `<label class="of-field" for="alAw-${k}"><span>${amEsc(this.t(word))}</span><input id="alAw-${k}" autocomplete="off" data-draft data-in="${this.c.prefix}m:aw-${k}" value="${amEsc(this.away[k] ?? "")}" placeholder="${amEsc(this.t("ac_eg_is", { x: eg }))}"></label>`;
    return `<details class="cp-more"${this.recOpen ? " open" : ""}><summary>${amEsc(this.t("ce_mine"))}</summary>${l.length ? `<ul class="rows">${l.map((r) => `<li><span><strong>${amEsc(this.c.say(A.course(r.course)!.title))}</strong><br><span class="note">${amEsc(this.recLine(r))}</span></span></li>`).join("")}</ul>${outputsHtml(this.c.t, amEsc, `${this.c.prefix}recout`)}` : ""}
      ${A.fields.length ? `<h3>${amEsc(this.t("ce_known"))}</h3><ul class="rows">${A.fields.map((f) => `<li><span data-names="off"><strong>${amEsc(f.name)}: ${amEsc(own[f.id] ?? "—")}</strong><br><span class="note">${amEsc(f.why)}</span></span></li>`).join("")}</ul>` : ""}
      ${live.length ? `<h3>${amEsc(this.t("ce_away"))}</h3><p class="note">${amEsc(this.t("ce_away_rule"))}</p>${wait.map((x) => `<p class="al-state">${this.c.icon("ui-info")}<span>${amEsc(`${this.c.say(A.course(x.course)!.title)} · ${this.c.day(x.day)} · ${this.t("ce_away_waits")}`)}</span></p>`).join("")}<label class="of-field" for="alAw-course"><span>${amEsc(this.t("ac_col_course"))}</span><select id="alAw-course" data-order="alpha" data-in="${this.c.prefix}m:aw-course">${live.map((c) => `<option value="${amEsc(c.id)}"${c.id === (this.away["course"] ?? live[0]!.id) ? " selected" : ""}>${amEsc(this.c.say(c.title))}</option>`).join("")}</select></label>${text("day", "ce_away_day", this.c.today())}${text("where", "ce_away_where", this.t("ce_away_eg"))}${this.fileHtml()}<div class="acl-acts">${this.btn("away", "ce_away_send", "primary")}</div>` : ""}</details>`;
  }
  private recLine(r: NonNullable<ReturnType<LiveAcademy["record"]>>[number]): string { return [this.t(`ac_d_${r.state}`), ...(r.done ? [this.t("cl_cert_on", { day: this.c.day(r.done) })] : r.started ? [`${this.t("ce_started")}: ${this.c.day(r.started)}`] : []), ...(r.until ? [this.t("ac_cert_until", { day: this.c.day(r.until) })] : []), ...(r.elsewhere ? [this.t("ce_away")] : [])].join(" · "); }
  recordOut(A: LiveAcademy, who: string, kind: string): void { const l = A.record(who, who, this.c.today()) ?? []; deliverOutput({ ...this.doc(this.t("ce_mine"), [A.org, A.people.get(who)?.name ?? ""], "", []), sections: l.map((r) => ({ heading: this.c.say(A.course(r.course)!.title), lines: [this.recLine(r), ...(r.code ? [`${this.t("ac_cert_code")}: ${r.code}`] : [])] })) }, kind as OutputKind); }

  /** What a press here does; answers what happened to say, or null when it was not one of these. */
  act(k: string, v: string, A: LiveAcademy, who: string, l: AcLesson | undefined): { r: AcRes; word: string } | true | null {
    if (k === "paper" && l) { this.keepPaper(l, v); return true; } if (k === "nofile") { this.file = null; this.fileWhy = ""; return true; }
    if (k === "live") { const [how, id = ""] = v.split(":"); if (how === "book") { const r = A.book(who, id); return r.why === "waiting" ? true : { r, word: "cl_going" }; } if (how === "out") { A.unbook(who, id); return { r: { ok: true }, word: "ac_settled" }; } return { r: A.enter(who, id, this.c.now()), word: "ac_live_ok" }; }
    if (k === "day") { const s = new Set(this.days ?? A.study.get(who)?.days ?? []), n = Number(v); if (s.has(n)) s.delete(n); else s.add(n); this.days = [...s].sort((a, b) => a - b); return true; }
    if (k === "study") { const days = this.days ?? A.study.get(who)?.days ?? []; if (!days.length) return { r: { ok: false, why: "study" }, word: "" }; const r = A.setStudy(who, days, this.at || A.study.get(who)?.at || ACADEMY_RULES.study.times[2]!); this.days = null; this.at = ""; return { r, word: "ac_settled" }; }
    if (k === "nostudy") { this.days = null; this.at = ""; return { r: A.setStudy(who, [], ""), word: "ac_settled" }; }
    if (k === "recout") { this.recOpen = true; this.recordOut(A, who, v); return true; }
    if (k === "away") { this.recOpen = true; const c = this.away["course"] ?? A.courses.find((x) => x.versions.length && A.mayLearn(who, x.id, this.c.today()))?.id ?? "", r = A.addElsewhere(who, { person: who, course: c, day: (this.away["day"] ?? "").trim(), where: this.away["where"] ?? "", file: this.file }, this.c.today()); if (r.ok) { this.away = {}; this.file = null; } return { r, word: "ac_sent" }; }
    if (k === "check") { this.seen = this.code.trim().replace(/[\s-]/g, "").toLowerCase(); return true; }
    return null;
  }
  input(k: string, v: string): void { if (k === "at") { this.at = v; this.days ??= null; } else if (k === "code") this.code = v; else if (k.startsWith("aw-")) { this.away[k.slice(3)] = v; this.recOpen = true; } }
}
/** The outside of a certificate in the business's own look, around what it says. Only the look differs; the words inside are the same for everybody. */
export function amCertLook(L: AcLook, inside: string): string { return `<article class="al-cert al-cert-${L.frame}">${L.logo ? `<div class="al-cert-logo">${pictureHtml(L.logo, "", "1 / 1")}</div>` : ""}${inside}${L.line ? `<p data-names="off">${amEsc(L.line)}</p>` : ""}${L.signer ? `<p class="al-cert-sign" data-names="off">${amEsc(L.signer)}</p>` : ""}</article>`; }
