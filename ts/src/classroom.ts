/** LynkAcademy in a room (build section 13, blueprint 78.5 and 78.16; catalog/academy.v1.json room and station): a class on a big screen that its
 *  teacher leads from their own device, and learning stations many learners use one after another. It works on what it is handed (RmCourse,
 *  StDoor), so a screen never carries the whole academy. */
import { ACADEMY_RULES } from "./academy.generated.js";
import type { AcQuestion } from "./academy.js";
import type { LiveAcademy } from "./academylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const RM_R = ACADEMY_RULES.room, ST_R = ACADEMY_RULES.station;
export interface RmLesson { id: string; title: string; text: Readonly<Record<string, string>> }
/** One published course as the room needs it. exam: the banks an exam of this course draws from. */
export interface RmCourse { id: string; title: string; version: number; teachers: readonly string[]; lessons: readonly RmLesson[]; questions: readonly AcQuestion[]; exam: readonly string[] }
/** The published courses of an academy as a room needs them; words only, so a film or a recording is shown by its own player. */
export function rmCourses(A: LiveAcademy): RmCourse[] {
  return A.courses.filter((c) => c.state === "published" && c.versions.length).map((c) => { const v = A.version(c)!, words = v.lessons.filter((l) => Object.values(l.text).some((x) => x.trim())); return { id: c.id, title: c.title, version: v.n, teachers: c.teachers, lessons: words.map((l) => ({ id: l.id, title: l.title, text: l.text })), questions: c.bank, exam: v.lessons.filter((l) => l.kind === "exam").flatMap((l) => (l.picks ?? []).map((p) => p.bank)) }; }).filter((c) => c.lessons.length);
}
export interface RmRes { ok: boolean; why?: string; id?: string }
const rmNo = (why: string): RmRes => ({ ok: false, why }), rmYes = (id = ""): RmRes => ({ ok: true, id });
export type RmShows = "lesson" | "question" | "answer" | "pause";

/** A lesson in pages a whole room can read: whole paragraphs or sentences where they fit, never a word cut where the language has spaces. */
export function rmPages(text: string, most: number = RM_R.page_letters): string[] {
  const out: string[] = [], size = (x: string): number => [...x.trim()].length; let page = "";
  const put = (part: string): void => { if (page && size(page + part) > most) { out.push(page.trim()); page = ""; } page += part; };
  for (const para of text.split(/\n+/).map((x) => x.trim()).filter(Boolean)) {
    if (page) page += "\n"; if (size(para) <= most) { put(para); continue; }
    for (const s of para.match(/[\s\S]+?(?:[.!?…۔։।።]+["'»”’)]*(?=\s|$)\s*|[。！？]+|$)/gu) ?? [para]) {         // 3.5 is one number, not the end of a sentence
      let rest = s;
      while (size(rest) > most) { const cut = [...rest].slice(0, most).join(""), at = cut.lastIndexOf(" "), take = at > most / 3 ? cut.slice(0, at + 1) : cut; put(take); rest = rest.slice(take.length); }
      if (rest) put(rest);
    }
  }
  if (page.trim()) out.push(page.trim()); return out;
}
/** The questions a class may see: chosen with a raised hand, not taken out, and never one an exam of the course may draw. */
export const rmQuestions = (c: RmCourse): AcQuestion[] => c.questions.filter((q) => (RM_R.kinds as readonly string[]).includes(q.kind) && !q.retired && !c.exam.includes(q.bank));

export interface RmClass { id: string; screen: string; by: string; course: RmCourse; lesson: number; page: number; question: number; shows: RmShows; hands: number[]; ends: number | null; touched: number; over: boolean }
/** What the screen draws. Nothing in it says who is in the room. */
export interface RmView {
  course: string; lesson: string; at: number; of: number; page: string; pageAt: number; pageOf: number; shows: RmShows; left: number | null;
  question: { text: string; options: readonly string[]; kind: string; right: readonly number[] | null; explain: string; share: number[] | null; hands: number } | null;
}
export class LiveRoom {
  classes: RmClass[] = []; private n = 0;
  constructor(private now: () => number) {}
  on(screen: string): RmClass | null { this.tick(); return this.classes.find((c) => c.screen === screen && !c.over) ?? null; }
  /** A teacher of the course starts it on a screen of the room. A screen holds one class at a time. */
  open(by: string, course: RmCourse, screen: string): RmRes {
    if (!course.teachers.includes(by)) return rmNo("teacher"); if (!course.lessons.length) return rmNo("lessons"); if (this.on(screen)) return rmNo("busy");
    this.n += 1; const id = `room-${this.n}`; this.classes.push({ id, screen, by, course, lesson: 0, page: 0, question: 0, shows: "lesson", hands: [], ends: null, touched: this.now(), over: false }); return rmYes(id);
  }
  /** Only the teacher who started it leads it. */
  private mine(by: string, id: string): RmClass | string { this.tick(); const c = this.classes.find((x) => x.id === id); if (!c || c.over) return "state"; if (c.by !== by) return "teacher"; c.touched = this.now(); return c; }
  private pages(c: RmClass, lang: string, say: (s: string) => string): string[] { const m = c.course.lessons[c.lesson]!.text; return rmPages(say(m[lang] ?? m[lang.split("-")[0]!] ?? m["x"] ?? Object.values(m)[0] ?? "")); }
  /** The next or the last page, on into the next or the last lesson. */
  turn(by: string, id: string, way: 1 | -1, lang: string, say: (s: string) => string = (s) => s): RmRes {
    const c = this.mine(by, id); if (typeof c === "string") return rmNo(c); if (c.shows !== "lesson") { c.shows = "lesson"; return rmYes(id); }
    const all = this.pages(c, lang, say).length, p = Math.min(c.page, all - 1) + way;
    if (p >= 0 && p < all) c.page = p; else { const l = c.lesson + way; if (l < 0 || l >= c.course.lessons.length) return rmNo("end"); c.lesson = l; c.page = way === 1 ? 0 : Math.max(0, this.pages(c, lang, say).length - 1); }
    return rmYes(id);
  }
  lessonAt(by: string, id: string, i: number): RmRes { const c = this.mine(by, id); if (typeof c === "string") return rmNo(c); if (!Number.isInteger(i) || !c.course.lessons[i]) return rmNo("lesson"); c.lesson = i; c.page = 0; c.shows = "lesson"; return rmYes(id); }
  ask(by: string, id: string, i: number): RmRes { const c = this.mine(by, id); if (typeof c === "string") return rmNo(c); const q = rmQuestions(c.course)[i]; if (!q) return rmNo("question"); c.question = i; c.shows = "question"; c.hands = (q.kind === "yes_no" ? [0, 1] : q.options ?? []).map(() => 0); return rmYes(id); }
  /** How many raised a hand for one answer, as the teacher counted them. */
  hands(by: string, id: string, option: number, n: number): RmRes { const c = this.mine(by, id); if (typeof c === "string") return rmNo(c); if (c.shows !== "question") return rmNo("state"); if (c.hands[option] === undefined) return rmNo("question"); if (!Number.isInteger(n) || n < 0 || n > RM_R.most_hands) return rmNo("hands"); c.hands[option] = n; return rmYes(id); }
  reveal(by: string, id: string): RmRes { const c = this.mine(by, id); if (typeof c === "string") return rmNo(c); if (c.shows !== "question") return rmNo("state"); c.shows = "answer"; c.ends = null; return rmYes(id); }
  pause(by: string, id: string): RmRes { const c = this.mine(by, id); if (typeof c === "string") return rmNo(c); c.shows = c.shows === "pause" ? "lesson" : "pause"; return rmYes(id); }
  /** A clock for the whole room; 0 takes it away. When it ends, the screen says so and nothing else happens. */
  clock(by: string, id: string, minutes: number): RmRes { const c = this.mine(by, id); if (typeof c === "string") return rmNo(c); if (minutes !== 0 && !(RM_R.clocks as readonly number[]).includes(minutes)) return rmNo("clock"); c.ends = minutes ? this.now() + minutes * 60_000 : null; return rmYes(id); }
  close(by: string, id: string): RmRes { const c = this.mine(by, id); if (typeof c === "string") return rmNo(c); c.over = true; return rmYes(id); }
  /** A class nobody leads any more leaves the screen by itself. */
  tick(): void { for (const c of this.classes) if (!c.over && this.now() - c.touched >= RM_R.idle_minutes * 60_000) c.over = true; }
  view(screen: string, lang: string, say: (s: string) => string = (s) => s): RmView | null {
    const c = this.on(screen); if (!c) return null; const all = this.pages(c, lang, say), p = Math.min(c.page, Math.max(0, all.length - 1)), q = rmQuestions(c.course)[c.question], open = c.shows === "answer", sum = c.hands.reduce((a, b) => a + b, 0);
    return {
      course: c.course.title, lesson: c.course.lessons[c.lesson]!.title, at: c.lesson + 1, of: c.course.lessons.length, page: all[p] ?? "", pageAt: p + 1, pageOf: Math.max(1, all.length), shows: c.shows, left: c.ends === null ? null : Math.max(0, Math.ceil((c.ends - this.now()) / 1000)),
      question: (c.shows === "question" || open) && q ? { text: q.text, options: q.options ?? [], kind: q.kind, right: open ? q.right ?? [] : null, explain: open ? q.explain ?? "" : "", share: open && sum >= ACADEMY_RULES.min_group ? c.hands.map((n) => Math.floor((n * 100) / sum)) : null, hands: sum } : null,
    };
  }
}

// ---- learning stations ------------------------------------------------------------------------------------------------------------
/** The academy as the stations need it: who may open one, and who belongs to the class. */
export interface StDoor { may: (by: string, person: string) => boolean; teaches: (by: string) => boolean }
export interface StOpen { station: string; by: string; people: string[]; until: number }
export class LiveStations {
  private codes = new Map<string, string>(); private open_ = new Map<string, StOpen>(); private wrong = new Map<string, { n: number; until: number }>();
  /** pick: a whole number below its argument, never guessable (the page's randomBelow). salt: this organisation's own secret. */
  constructor(private door: StDoor, private now: () => number, private pick: (below: number) => number, private salt: string) {}
  private print(code: string): string { return shaHex(sha256(shaUtf8(`${this.salt}|${code}`))); }
  /** A learner's own number, shown to the teacher once. A new one ends the old one. */
  give(by: string, person: string): RmRes & { code?: string } {
    if (!this.door.may(by, person)) return rmNo("role"); this.drop(person); const top = 10 ** ST_R.digits; if (this.codes.size >= top / 10) return rmNo("full"); let code = "";
    do code = String(this.pick(top)).padStart(ST_R.digits, "0"); while (/^(\d)\1+$/.test(code) || "0123456789".includes(code) || "9876543210".includes(code) || this.codes.has(this.print(code)));
    this.codes.set(this.print(code), person); return { ok: true, id: person, code };
  }
  drop(person: string): void { for (const [k, p] of this.codes) if (p === person) this.codes.delete(k); }
  has(person: string): boolean { return [...this.codes.values()].includes(person); }
  /** Opens a station for a class, for a time. Only learners the teacher may see come in. */
  open(by: string, station: string, people: readonly string[], minutes: number): RmRes {
    if (!this.door.teaches(by)) return rmNo("teacher"); if (!people.length || people.some((p) => !this.door.may(by, p))) return rmNo("team"); if (!Number.isInteger(minutes) || minutes < 1 || minutes > ST_R.most_minutes) return rmNo("clock");
    this.open_.set(station, { station, by, people: [...people], until: this.now() + minutes * 60_000 }); this.wrong.delete(station); return rmYes(station);
  }
  close(by: string, station: string): RmRes { const o = this.at(station); if (!o) return rmNo("state"); if (o.by !== by) return rmNo("teacher"); this.open_.delete(station); return rmYes(station); }
  at(station: string): StOpen | null { const o = this.open_.get(station); if (!o) return null; if (this.now() >= o.until) { this.open_.delete(station); return null; } return o; }
  /** Seconds until the station listens again after too many wrong numbers. */
  waits(station: string): number { const w = this.wrong.get(station); return w && w.until > this.now() ? Math.ceil((w.until - this.now()) / 1000) : 0; }
  /** The learner behind a number, only for the class this station is open for. A number of another class sounds exactly like a wrong one. */
  enter(station: string, code: string): RmRes {
    const o = this.at(station); if (!o) return rmNo("closed"); if (this.waits(station)) return rmNo("wait"); const p = this.codes.get(this.print(code));
    if (p && o.people.includes(p)) { this.wrong.delete(station); return rmYes(p); }
    const w = this.wrong.get(station), n = (w && w.until === 0 ? w.n : 0) + 1; this.wrong.set(station, { n, until: n >= ST_R.tries ? this.now() + ST_R.wait_seconds * 1000 : 0 }); return rmNo(n >= ST_R.tries ? "wait" : "code");
  }
}
