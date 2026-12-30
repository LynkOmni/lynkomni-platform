/** Making a course in full (build section 7, blueprint 78.3; catalog/academy.v1.json course and about): what it is about, for whom and
 *  what you need, a picture, first and last words, its languages and who teaches it; one lesson with everything about it: its part of the
 *  course, words in time or slides, simpler words, a paper to keep, when it opens, a free look, a time, a pass mark, somebody watching;
 *  codes for less money, extra time for a person, and a look at the whole course as a learner sees it. Drawn only for
 *  ts/src/academyview.ts, from ts/src/academylive.ts. Words: web/courses (prefix cm_) and web/academy (ac_). */
import { ACADEMY_RULES } from "./academy.generated.js";
import { acNumber } from "./academy.js";
import { LearnView } from "./academylearn.js";
import { acAbout, acCueLines, acCues, LiveAcademy } from "./academylive.js";
import type { AcCourse, AcLesson, AcRes } from "./academylive.js";
import type { LiveCourseShop } from "./academyshop.js";
import { pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";
import { pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";

type CmT = (k: string, v?: Record<string, string | number>) => string;
const cmkEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), CMK_RULES = ACADEMY_RULES;
export interface CmLook { t: CmT; icon: (id: string) => string; lang: () => string; say: (s: string | undefined) => string; today: () => string; online: () => boolean; redraw: () => void; X: () => LiveAcademy; who: () => string; shop: () => LiveCourseShop }

export class CourseMaker {
  /** The lesson that is being changed, and the course as a learner sees it. */
  lesson = ""; look: LearnView | null = null; private f: Record<string, string> = {}; private of = ""; private pic: PfRead | null = null; private reading = "";
  constructor(private readonly c: CmLook) { cmListen(this); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get code(): string { const l = this.c.lang(); return /^[a-z]{2,3}(-|$)/.test(l) && !l.startsWith("xx") ? l : "en"; }
  reset(): void { this.lesson = ""; this.look = null; this.f = {}; this.of = ""; this.pic = null; }
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="of:ac:cm:${cmkEsc(act)}"${more}>${cmkEsc(this.t(word))}</button>`; }
  private part(word: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${cmkEsc(this.t(word))}</h2>${rule ? `<p class="note">${cmkEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private v(key: string, was: string): string { return this.f[key] ?? was; }
  private field(key: string, label: string, was: string, eg: string, more = ""): string { return `<label class="of-field" for="cm-${key}"><span>${cmkEsc(this.t(label))}</span><input id="cm-${key}" autocomplete="off" data-draft data-in="of:ac:cm:${key}" value="${cmkEsc(this.v(key, was))}" placeholder="${cmkEsc(this.t("ac_eg_is", { x: /^[\d.:/-]+$|^[A-Z0-9]+$/.test(eg) ? eg : this.t(eg) }))}"${more}></label>`; }
  private area(key: string, label: string, was: string, eg: string, rows = 4, name = ""): string { return `<label class="of-field acl-wide al-wide" for="cm-${key}"><span>${cmkEsc(name || this.t(label))}</span><textarea id="cm-${key}" class="of-note" rows="${rows}" dir="auto" data-draft data-in="of:ac:cm:${key}" placeholder="${cmkEsc(this.t("ac_eg_is", { x: this.t(eg) }))}">${cmkEsc(this.v(key, was))}</textarea></label>`; }
  private select(key: string, label: string, opts: readonly [string, string][], was: string, fixed = ""): string { const v = this.v(key, was); return `<label class="of-field" for="cm-${key}"><span>${cmkEsc(this.t(label))}</span><select id="cm-${key}" data-in="of:ac:cm:${key}"${fixed ? ` data-order="fixed" data-why="${fixed}"` : ' data-order="alpha"'}>${opts.map(([a, b]) => `<option value="${cmkEsc(a)}"${a === v ? " selected" : ""}>${cmkEsc(b)}</option>`).join("")}</select></label>`; }
  private yes(key: string, label: string, was: boolean): string { return this.select(key, label, [["yes", this.t("ac_yes")], ["no", this.t("ac_no")]], was ? "yes" : "no", "anchors"); }
  private lines(key: string, was: readonly string[]): string[] { return this.v(key, was.map((x) => this.c.say(x)).join("\n")).split("\n").map((x) => x.trim()).filter(Boolean); }
  tongue(l: string): string { try { const n = new Intl.DisplayNames([this.code], { type: "language" }).of(l === "x" ? this.code : l) ?? l; return n.charAt(0).toLocaleUpperCase(this.code) + n.slice(1); } catch { return l; } }
  private open(c: AcCourse): void { if (this.of === c.id) return; const keep = Object.entries(this.f).filter(([k]) => ["coffer", "ccode", "coff", "cuntil", "cleft", "xwho", "xtra", "place"].includes(k)); this.reset(); this.of = c.id; this.f = Object.fromEntries(keep); }   // what is typed on the other pages stays

  // ---- the course itself ------------------------------------------------------------------------------------------------------------
  about(c: AcCourse): string {
    this.open(c); const a = acAbout(c), say = this.c.say, j = (l: readonly string[]): string => l.map((x) => say(x)).join("\n"), topics: [string, string][] = CMK_RULES.shop.topics.map((x) => [x, this.t(`cs_t_${x}`)]);
    const shown = this.reading ? uploadHtml(this.reading, 50, "queued", this.c.t) : this.pic?.problems.length ? pictureProblemsHtml(this.c.t, this.pic.problems, "of:ac:cm:pic", "cmPic") : a.picture ? `<div class="cm-pic">${pictureHtml(a.picture, say(c.title), "1 / 1")}</div>` : "";
    const X = this.c.X(), teach = [...X.people.values()].filter((p) => !p.left && CMK_RULES.roles[p.role].marks);
    return `${this.part("cm_about", `<div class="acl-form"><div>${this.field("title", "ac_f_title", say(c.title), "ac_eg_title")}</div>${this.field("months", "ac_f_months", c.months === null ? "" : String(c.months), "12", ' inputmode="numeric"')}${this.yes("openall", "ac_f_open", c.open)}${this.select("topic", "cm_topic", [["", "—"], ...topics], a.topic)}${this.select("level", "cs_level", [["", "—"], ...CMK_RULES.shop.levels.map((x): [string, string] => [x, this.t(`cs_l_${x}`)])], a.level, "steps")}</div>
      ${this.area("text", "cm_short", say(a.text), "ac_eg_about", 3)}${this.area("learn", "cs_learn", j(a.learn), "ac_eg_lesson", 3)}${this.area("needs", "cs_needs", j(a.needs), "ac_eg_title", 2)}${this.area("for", "cs_who", j(a.who), "ac_eg_job", 2)}<p class="note">${cmkEsc(this.t("cm_lines_rule"))}</p>
      ${this.area("teacher", "cm_teacher", say(a.teacher), "cm_teacher_eg", 2)}${this.area("welcome", "cm_welcome", say(a.welcome), "cm_welcome_eg", 2)}${this.area("bye", "cm_bye", say(a.bye), "cm_bye_eg", 2)}<div class="acl-acts">${this.btn("about", "bd_save", "primary")}</div>`)}
      ${this.part("cm_picture", `${pictureRulesHtml(this.c.t, "product_photo")}${shown}<div class="acl-acts"><label class="secondary bd-upload" for="cmPic">${this.c.icon("ui-plus")}<span>${cmkEsc(this.t("cm_picture_add"))}</span></label><input class="bd-file" id="cmPic" type="file" data-cmpic accept="image/png,image/jpeg,image/webp">${a.picture ? this.btn("nopic", "bd_remove") : ""}</div>`)}
      ${this.part("cm_langs", `<ul class="rows">${c.langs.map((l) => `<li><span>${cmkEsc(this.tongue(l))}</span>${c.langs.length > 1 ? this.btn(`nolang:${l}`, "bd_remove", "link", ` aria-label="${cmkEsc(`${this.t("bd_remove")}: ${this.tongue(l)}`)}"`) : ""}</li>`).join("")}</ul><div class="acl-form">${this.select("newlang", "cm_add_lang", [["", "—"], ...menuOrder(CM_LANGS.filter((l) => !c.langs.includes(l)).map((l) => ({ id: l, label: this.tongue(l) })), this.code).map((x): [string, string] => [x.id, x.label])], "")}</div><div class="acl-acts">${this.btn("lang", "cm_add_lang")}</div>`, "cm_langs_rule")}
      ${teach.length && X.may(this.c.who(), "approves") ? this.part("cm_teachers", `<div class="al-days" role="group" aria-label="${cmkEsc(this.t("cm_teachers"))}">${teach.map((p) => `<button type="button" class="al-pick${c.teachers.includes(p.id) ? " on" : ""}" role="checkbox" aria-checked="${c.teachers.includes(p.id)}" data-act="of:ac:cm:teach:${cmkEsc(p.id)}"><i class="alq-tick checkbox"></i><span data-names="off">${cmkEsc(p.name)}</span></button>`).join("")}</div>`, "cm_teachers_rule") : ""}`;
  }

  // ---- one lesson -------------------------------------------------------------------------------------------------------------------
  change(c: AcCourse): string {
    this.open(c); const l = c.lessons.find((x) => x.id === this.lesson); if (!l) return ""; const say = this.c.say, media = ["video", "audio", "slides"].includes(l.kind), test = l.kind === "quiz" || l.kind === "exam", timed = l.kind !== "slides", p = l.papers?.[0];
    const text = (g: string): string => (media ? acCueLines((l.media?.cues[g] ?? (l.text[g] ?? "").split("\n").filter(Boolean).map((x, i) => ({ at: i * 4, text: x }))).map((x) => ({ at: x.at, text: say(x.text) })), timed) : say(l.text[g] ?? "").split("\n").map((x) => say(x)).join("\n"));
    const words = ["quiz", "exam", "talk", "live"].includes(l.kind) ? "" : c.langs.map((g) => this.area(`w-${g}`, "ac_f_words", text(g), media ? (timed ? "cm_timed_eg" : "ac_eg_lesson") : "ac_eg_words", media ? 6 : 5, c.langs.length > 1 ? `${this.t(media ? (timed ? "cm_timed" : "cm_slides") : "ac_f_words")} · ${this.tongue(g)}` : media ? this.t(timed ? "cm_timed" : "cm_slides") : "")).join("") + (media && timed ? `<p class="note">${cmkEsc(this.t("cm_timed_rule"))}</p>` : "") + (l.kind === "text" ? c.langs.map((g) => this.area(`s-${g}`, "cm_simple", say(l.simple?.[g] ?? ""), "ac_eg_words", 3, c.langs.length > 1 ? `${this.t("cm_simple")} · ${this.tongue(g)}` : "")).join("") : "");
    const rel = this.v("rel", l.release.kind), when = `${this.select("rel", "ac_col_opens", CMK_RULES.course.releases.map((x): [string, string] => [x, x === "after_days" ? this.t("cm_after_days") : this.t(`ac_r_${x}`)]), l.release.kind, "steps")}${rel === "on_day" ? this.field("day", "ac_f_day", l.release.day ?? "", this.c.today()) : rel === "after_days" ? this.field("days", "cm_days", String(l.release.days ?? ""), "7", ' inputmode="numeric"') : ""}`;
    const exam = test ? `${this.field("pass", "ac_f_pass", String((l.pass ?? CMK_RULES.marks.pass_default) / 100), "80", ' inputmode="numeric"')}${this.field("tries", "ac_f_tries", String(l.attempts ?? CMK_RULES.marks.attempts_default), "3", ' inputmode="numeric"')}${this.field("many", "ac_f_how_many", String(l.picks?.[0]?.n ?? ""), "10", ' inputmode="numeric"')}${this.field("limit", "cm_limit", l.limit ? String(l.limit) : "", "60", ' inputmode="numeric"')}${l.kind === "exam" ? this.yes("watch", "cm_watch", !!l.supervised) : ""}` : l.kind === "assignment" ? this.field("points", "ac_f_points", String(l.points ?? ""), "20", ' inputmode="numeric"') : "";
    return this.part("cm_lesson", `<div class="acl-form">${this.field("ltitle", "ac_f_title", say(l.title), "ac_eg_lesson")}${this.field("minutes", "ac_f_minutes", String(l.minutes), "5", ' inputmode="numeric"')}${this.field("section", "cm_section", say(l.section), "cm_section_eg")}${when}${this.yes("free", "cm_free", !!l.preview)}${exam}</div>${words}${test || l.kind === "live" ? "" : `<div class="acl-form">${this.field("paper", "cm_paper", say(p?.name), "ac_eg_title")}</div>${this.area("plines", "cm_paper_lines", (p?.lines ?? []).map((x) => say(x)).join("\n"), "ac_eg_words", 4)}`}<div class="acl-acts">${this.btn("lsave", "bd_save", "primary")}${this.btn("lclose", "close")}</div>`);
  }
  private num(key: string, was: number | undefined, none: number | undefined): number | undefined { const s = this.v(key, was === undefined ? "" : String(was)).trim(); if (!s) return none; const n = acNumber(s); return n && n[0] % n[1] === 0n && n[0] >= 0n ? Number(n[0] / n[1]) : NaN; }
  /** Every box is looked at first; nothing is kept while one of them has a problem. */
  private keepLesson(c: AcCourse, l: AcLesson): AcRes {
    const title = this.v("ltitle", l.title).trim(), minutes = this.num("minutes", l.minutes, NaN)!, rel = this.v("rel", l.release.kind) as AcLesson["release"]["kind"], day = this.v("day", l.release.day ?? "").trim(), days = this.num("days", l.release.days, NaN)!, media = ["video", "audio", "slides"].includes(l.kind), test = l.kind === "quiz" || l.kind === "exam";
    if (!title) return { ok: false, why: "empty" }; if (!(minutes > 0)) return { ok: false, why: "points" }; if (rel === "on_day" && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)))) return { ok: false, why: "due" }; if (rel === "after_days" && !(days > 0)) return { ok: false, why: "due" };
    const x: Partial<AcLesson> = { title, minutes, release: rel === "on_day" ? { kind: rel, day } : rel === "after_days" ? { kind: rel, days } : { kind: rel }, preview: this.v("free", l.preview ? "yes" : "no") === "yes" }, section = this.v("section", l.section ?? "").trim(); if ([...section].length > CMK_RULES.about.section) return { ok: false, why: "long" }; x.section = section;
    if (test) { const pass = this.num("pass", (l.pass ?? CMK_RULES.marks.pass_default) / 100, NaN)!, tries = this.num("tries", l.attempts ?? CMK_RULES.marks.attempts_default, NaN)!, many = this.num("many", l.picks?.[0]?.n, NaN)!, limit = this.num("limit", l.limit, 0)!; if (!(pass >= 1 && pass <= 100) || !(tries > 0) || !(many > 0) || Number.isNaN(limit)) return { ok: false, why: "points" }; Object.assign(x, { pass: pass * 100, attempts: tries, picks: [{ bank: l.picks?.[0]?.bank ?? "main", level: l.picks?.[0]?.level ?? null, n: many }], limit: limit || undefined, supervised: l.kind === "exam" && this.v("watch", l.supervised ? "yes" : "no") === "yes" }); }
    if (l.kind === "assignment") { const p = this.num("points", l.points, undefined); if (p !== undefined && !(p > 0)) return { ok: false, why: "points" }; if (p !== undefined) x.points = p; }
    const text = { ...l.text }, simple = { ...l.simple }, cues = { ...l.media?.cues }; let seconds = l.media?.seconds ?? 0, bad = "";
    for (const g of c.langs) {
      const typed = this.f[`w-${g}`]; if (typed !== undefined) { if (!media) text[g] = typed.trim(); else if (l.kind === "slides") { const s = typed.split("\n").map((y) => y.trim()).filter(Boolean); if (s.some((y) => [...y].length > CMK_RULES.about.cue)) bad = "long"; cues[g] = s.map((y, i) => ({ at: i, text: y })); text[g] = s.join("\n"); } else { const r = acCues(typed); if (r.bad.length) bad = `cues:${r.bad.join(", ")}`; cues[g] = r.cues; seconds = Math.max(g === c.langs[0] ? 0 : seconds, r.seconds); text[g] = r.cues.map((y) => y.text).join("\n"); } }
      const s = this.f[`s-${g}`]; if (s !== undefined) { if (s.trim()) simple[g] = s.trim(); else delete simple[g]; }
    }
    if (bad) return { ok: false, why: bad }; x.text = text; if (l.kind === "text") x.simple = Object.keys(simple).length ? simple : undefined as never; if (media && Object.keys(cues).length) x.media = { seconds: l.kind === "slides" ? 0 : seconds, cues, sizes: l.media?.sizes ?? [{ id: l.kind === "audio" ? "sound" : l.kind === "slides" ? "full" : "words", bytes: Math.max(1000, new TextEncoder().encode(Object.values(text).join("")).length) }] };
    if (!test && l.kind !== "live") { const name = this.v("paper", l.papers?.[0]?.name ?? "").trim(), lines = this.lines("plines", l.papers?.[0]?.lines ?? []); if (!!name !== !!lines.length) return { ok: false, why: "empty" }; if (lines.length > CMK_RULES.about.paper_lines) return { ok: false, why: "long" }; x.papers = name ? [{ id: "p1", name, lines }, ...(l.papers ?? []).slice(1)] : (l.papers ?? []).slice(1); }
    return this.c.X().editLesson(this.c.who(), c.id, l.id, x);
  }

  // ---- as a learner, codes, and people ----------------------------------------------------------------------------------------------
  /** The draft on an academy of its own, with nobody in it but the person who looks: nothing done there is kept anywhere. */
  private see(c: AcCourse): void {
    const day = this.c.today(), A = new LiveAcademy(this.c.X().org, "max"), x = structuredClone(c); for (const [id, role] of [["maker", "author"], ["other", "lead"], ["you", "learner"]] as const) A.addPerson({ id, name: id === "you" ? this.c.X().people.get(this.c.who())?.name ?? "" : id, role }); x.id = "look"; x.lessons = x.lessons.map((l, i) => ({ ...l, id: `look.l${i + 1}`, release: { kind: "all" } })); x.versions = [{ n: 1, day, by: "other", print: "", lessons: x.lessons, retake: null }]; x.state = "published"; x.open = true; A.courses.push(x);
    if (A.start("you", "look", day).ok) { this.look = new LearnView({ t: this.c.t, icon: this.c.icon, today: this.c.today, lang: this.c.lang, prefix: "of:ac:pv:", online: this.c.online, now: () => Date.now(), redraw: this.c.redraw }, A, "you"); this.look.goto("look"); }
  }
  seeHtml(): string { return this.look ? `<div class="acl-acts">${this.btn("unsee", "cm_see_stop", "primary")}</div>${noticeHtml(this.c.t, { level: "info", text: this.t("cm_see_note") })}${this.look.html()}` : ""; }
  codes(): string {
    const S = this.c.shop(), mine = S.offers.filter((o) => o.seller === "marie" && o.price > 0); if (!mine.length) return ""; const num = (n: number): string => new Intl.NumberFormat(this.code).format(n), day = (d: string): string => new Intl.DateTimeFormat(this.code, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
    const have = S.codes.filter((x) => mine.some((o) => o.id === x.offer)).map((x) => `<li><span><strong>${cmkEsc(this.c.say(S.offer(x.offer)!.title))}</strong><br><span class="note">${cmkEsc(`${num(x.bp / 100)}% · ${day(x.until)} · ${this.t("cm_code_leftn", { n: num(x.left) })}`)}</span></span></li>`).join("");
    return this.part("cm_codes", `${have ? `<ul class="rows">${have}</ul>` : ""}<div class="acl-form">${this.select("coffer", "ac_col_course", mine.map((o): [string, string] => [o.id, this.c.say(o.title)]), mine[0]!.id)}${this.field("ccode", "tl_offer_code", "", "SPRING10", ' dir="ltr" autocapitalize="characters"')}${this.field("coff", "cm_code_off", "", "10", ' inputmode="numeric"')}${this.field("cuntil", "cm_code_until", "", this.c.today())}${this.field("cleft", "cm_code_left", "", "50", ' inputmode="numeric"')}</div><div class="acl-acts">${this.btn("code", "cm_code_make", "primary")}</div>`, "cm_codes_rule");
  }
  people(): string {
    const X = this.c.X(), l = [...X.people.values()].filter((p) => !p.left), places = X.places.map((p) => `<li>${cmkEsc(this.c.say(p.name))}</li>`).join("");
    return `${l.length && X.may(this.c.who(), "approves") ? this.part("cm_extra", `<div class="acl-form">${this.select("xwho", "of_col_who", menuOrder(l.map((p) => ({ id: p.id, label: p.name })), this.code).map((x): [string, string] => [x.id, x.label]), l[0]!.id)}${this.field("xtra", "cm_extra_in", "", "50", ' inputmode="numeric"')}</div><div class="acl-acts">${this.btn("xtra", "bd_save", "primary")}</div>`, "cm_extra_rule") : ""}${this.part("cm_places", `${places ? `<ul class="rows">${places}</ul>` : ""}<div class="acl-form">${this.field("place", "cm_place_new", "", "ac_eg_place")}</div><div class="acl-acts">${this.btn("place", "bd_save")}</div>`)}`;
  }

  /** What a press does; the answer is said by the page around it, with the word given. */
  act(a: string, c: AcCourse | undefined): { r: AcRes; word: string } | null {
    const [k = "", ...rest] = a.split(":"), v = rest.join(":"), X = this.c.X(), who = this.c.who(), done = "ac_settled"; if (c) this.open(c);
    if (k === "unsee") { this.look = null; return null; } if (k === "see" && c) { this.see(c); return null; }
    if (k === "change") { this.lesson = v; for (const x of Object.keys(this.f)) if (!["title", "text", "learn", "needs", "for", "teacher", "welcome", "bye", "topic", "level", "months", "openall"].includes(x)) delete this.f[x]; return null; } if (k === "lclose") { this.lesson = ""; return null; }
    if (k === "lsave" && c) { const l = c.lessons.find((x) => x.id === this.lesson); if (!l) return null; const r = this.keepLesson(c, l); if (r.ok) { this.lesson = ""; this.f = {}; } return { r, word: done }; }
    if (k === "about" && c) { const b = acAbout(c), months = this.num("months", c.months ?? undefined, 0)!; if (Number.isNaN(months)) return { r: { ok: false, why: "due" }, word: "" }; const r = X.describe(who, c.id, { text: this.v("text", b.text).trim(), topic: this.v("topic", b.topic), level: this.v("level", b.level), learn: this.lines("learn", b.learn), needs: this.lines("needs", b.needs), who: this.lines("for", b.who), teacher: this.v("teacher", b.teacher).trim(), welcome: this.v("welcome", b.welcome).trim(), bye: this.v("bye", b.bye).trim() }, { title: this.v("title", c.title), months: months || null, open: this.v("openall", c.open ? "yes" : "no") === "yes" }); if (r.ok) this.f = {}; return { r, word: done }; }
    if (k === "nopic" && c) return { r: X.describe(who, c.id, { picture: "" }), word: done }; if (k === "pic") { this.pic = null; return null; }
    if (k === "lang" && c) { const g = this.f["newlang"] ?? ""; if (!g) return { r: { ok: false, why: "empty" }, word: "" }; delete this.f["newlang"]; return { r: X.setLangs(who, c.id, [...c.langs, g]), word: done }; } if (k === "nolang" && c) return { r: X.setLangs(who, c.id, c.langs.filter((x) => x !== v)), word: done };
    if (k === "teach" && c) return { r: X.setTeachers(who, c.id, c.teachers.includes(v) ? c.teachers.filter((x) => x !== v) : [...c.teachers, v]), word: done };
    if (k === "xtra") { const r = X.setExtra(who, this.f["xwho"] ?? [...X.people.values()].find((p) => !p.left)?.id ?? "", this.num("xtra", undefined, 0)!); if (r.ok) delete this.f["xtra"]; return { r, word: done }; } if (k === "place") { const r = X.addPlace(who, this.f["place"] ?? ""); if (r.ok) delete this.f["place"]; return { r, word: "ac_added" }; }
    if (k === "code") { const S = this.c.shop(), id = this.f["coffer"] ?? S.offers.find((o) => o.seller === "marie" && o.price > 0)?.id ?? "", r = S.addCode("marie", id, this.f["ccode"] ?? "", this.num("coff", undefined, NaN)! * 100, (this.f["cuntil"] ?? "").trim() || "x", this.num("cleft", undefined, NaN)!, this.c.today()); if (r.ok) for (const x of ["ccode", "coff", "cuntil", "cleft"]) delete this.f[x]; return { r: r.ok ? { ok: true } : { ok: false, why: r.why === "same" ? "same" : "code" }, word: "ac_added" }; }
    return null;
  }
  /** Answers whether the page has to be drawn again: a choice that shows another box does. */
  input(k: string, v: string): boolean { this.f[k] = v; return k === "rel"; }
  took(f: File): void { const X = this.c.X(), c = X.course(this.of); if (!c) return; this.reading = f.name; this.c.redraw(); pfRead("product_photo", f, f.name, [], (r) => { this.reading = ""; this.pic = r; if (!r.problems.length) { X.describe(this.c.who(), c.id, { picture: r.src }); this.pic = null; } this.c.redraw(); }); }
}
/** The languages a course may be taught in: the most used first languages and working languages of the world, named in the reader's own. */
const CM_LANGS = ["am", "ar", "bn", "de", "el", "en", "es", "fa", "fil", "fr", "ha", "he", "hi", "id", "it", "ja", "ko", "nl", "pl", "pt", "ro", "ru", "rw", "sv", "sw", "ta", "th", "tr", "uk", "ur", "vi", "yo", "zh-Hans", "zu"] as const;
const CM_LIVE: { maker: CourseMaker | null; heard: boolean } = { maker: null, heard: false };
function cmListen(m: CourseMaker): void {
  CM_LIVE.maker = m; if (CM_LIVE.heard || typeof document === "undefined") return; CM_LIVE.heard = true;
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; if (!i.matches?.("[data-cmpic]")) return; const f = i.files?.[0]; if (f) CM_LIVE.maker?.took(f); i.value = ""; });
}
