/** A class on a big screen and learning stations, drawn (build section 13, row 78.16): what the room sees, what the teacher holds, and the
 *  station's first screen. Rules in ts/src/classroom.ts; words in web/classroom (prefix rm_). Acts and typed fields start with rm: or st:. */
import { ACADEMY_RULES } from "./academy.generated.js";
import { noticeHtml } from "./errorbox.js";
import { LiveRoom, LiveStations, rmQuestions } from "./classroom.js";
import type { RmClass, RmCourse, RmView } from "./classroom.js";

type RmT = (k: string, v?: Record<string, string | number>) => string;
const rmE = (s: unknown): string => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export interface RmLook { t: RmT; icon: (id: string) => string; num: (n: number) => string; pct: (n: number) => string; say: (s: string) => string; btn: string; ghost: string; /** what the host puts before an act or a typed field, such as of:ac: */ pre?: string }
const RM_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const rmOptions = (q: { kind: string; options?: readonly string[] | undefined }, L: RmLook): string[] => (q.kind === "yes_no" ? [L.t("rm_yes"), L.t("rm_no")] : (q.options ?? []).map(L.say));
/** 95 seconds as 1:35, in the reader's own digits. */
export const rmTime = (s: number, num: (n: number) => string): string => `${num(Math.floor(s / 60))}:${num(Math.floor((s % 60) / 10))}${num((s % 60) % 10)}`;

/** What the room sees. No name, no mark, never who answered. */
export function rmScreenHtml(v: RmView, L: RmLook & { place: string; clock: string; footer: string }): string {
  const { t } = L, q = v.question, opts = q ? rmOptions(q, L) : [];
  const body = v.shows === "pause" ? `<p class="rm-pause">${L.icon("ui-pause")}<span>${rmE(t("rm_pause"))}</span></p>`
    : q ? `<h3 dir="auto">${rmE(L.say(q.text))}</h3><ol class="rm-opts" data-n="${opts.length}">${opts.map((x, i) => { const right = q.right?.includes(i) === true; return `<li class="${q.right ? (right ? "right" : "other") : ""}"><span class="rm-let" aria-hidden="true">${q.kind === "yes_no" ? "" : RM_LETTERS[i]}</span><span class="rm-what"><strong dir="auto">${rmE(x)}</strong>${right ? `<span class="rm-ok">${L.icon("ui-check")}${rmE(t("rm_right"))}</span>` : ""}</span>${q.share ? `<span class="rm-share"><i style="inline-size:${q.share[i]}%"></i><b>${rmE(L.pct(q.share[i]!))}</b></span>` : ""}</li>`; }).join("")}</ol>${q.right ? (q.explain ? `<p class="rm-why" dir="auto">${rmE(L.say(q.explain))}</p>` : "") : `<p class="rm-raise">${rmE(t("rm_raise"))}</p>`}`
    : `<h3 dir="auto">${rmE(L.say(v.lesson))}</h3><div class="rm-page" dir="auto">${v.page.split("\n").map((p) => `<p>${rmE(p)}</p>`).join("")}</div>`;
  return `<header class="ab-head"><h2 dir="auto">${rmE(L.say(v.course))}</h2><span>${rmE(t("rm_lesson_of", { n: L.num(v.at), all: L.num(v.of) }))}</span><span class="ab-clock">${v.left === null ? rmE(L.clock) : `<span data-rm-left role="timer">${rmE(v.left ? rmTime(v.left, L.num) : t("rm_time_up"))}</span>`}</span></header>
    <div class="rm-body" data-wait-area data-shape="text">${body}</div><footer class="ab-foot">${v.shows === "lesson" && v.pageOf > 1 ? `<span>${rmE(t("rm_page_of", { n: L.num(v.pageAt), all: L.num(v.pageOf) }))}</span>` : ""}${L.footer}</footer>`;
}

/** What the teacher holds: on a phone, a tablet or a computer. courses: the ones this teacher may lead. */
export function rmDriveHtml(R: LiveRoom, by: string, screen: string, courses: readonly RmCourse[], lang: string, L: RmLook, note = ""): string {
  const { t } = L, c = R.on(screen), b = (act: string, word: string, main = false, more = ""): string => `<button type="button" class="${main ? L.btn : L.ghost}" data-act="${L.pre ?? ""}rm:${act}"${more}>${rmE(word)}</button>`;
  if (!c) return `<section class="rm-drive" data-item="room"><h2>${rmE(t("rm_title"))}</h2><p class="note">${rmE(t("rm_lead"))}</p>${note}<ul class="rm-courses" data-order="alpha">${courses.filter((x) => x.teachers.includes(by)).map((x) => `<li><strong dir="auto">${rmE(L.say(x.title))}</strong>${b(`open:${x.id}`, t("rm_start"), true, ` aria-label="${rmE(`${t("rm_start")}: ${L.say(x.title)}`)}"`)}</li>`).join("")}</ul></section>`;
  const v = R.view(screen, lang, L.say)!, qs = rmQuestions(c.course), q = qs[c.question];
  const now = c.shows === "question" && q ? `<fieldset class="rm-hands"><legend>${rmE(t("rm_hands"))}</legend>${rmOptions(q, L).map((x, i) => `<label for="rm-h${i}"><span dir="auto">${rmE(x)}</span><input id="rm-h${i}" type="text" inputmode="numeric" autocomplete="off" data-in="${L.pre ?? ""}rm:hand:${i}" value="${c.hands[i] ? rmE(L.num(c.hands[i]!)) : ""}" placeholder="${rmE(L.num(12))}"></label>`).join("")}</fieldset><p class="note">${rmE(t("rm_few", { n: L.num(ACADEMY_RULES.min_group) }))}</p><p class="rm-row">${b("reveal", t("rm_reveal"), true)}</p>`
    : `<p class="rm-row">${v.at === 1 && v.pageAt === 1 && c.shows === "lesson" ? "" : b("back", t("rm_back"))}${b("next", t(c.shows === "answer" ? "rm_go_on" : "rm_next"), true)}</p>`;
  return `<section class="rm-drive" data-item="room"><h2 dir="auto">${rmE(L.say(c.course.title))}</h2><p class="note">${rmE(t("rm_lesson_of", { n: L.num(v.at), all: L.num(v.of) }))} · ${rmE(t("rm_page_of", { n: L.num(v.pageAt), all: L.num(v.pageOf) }))}</p>${note}${now}
    <h3>${rmE(t("rm_ask"))}</h3>${qs.length ? `<ul class="rm-qs" data-order="fixed" data-why="steps">${qs.map((x, i) => `<li>${b(`ask:${i}`, L.say(x.text), false, ` aria-pressed="${(c.shows === "question" || c.shows === "answer") && c.question === i}" dir="auto"`)}</li>`).join("")}</ul>` : `<p class="note">${rmE(t("rm_no_questions"))}</p>`}
    <h3>${rmE(t("rm_clock"))}</h3><p class="rm-row">${ACADEMY_RULES.room.clocks.map((m) => b(`clock:${m}`, t("rm_minutes", { n: L.num(m) }))).join("")}${c.ends === null ? "" : b("clock:0", t("rm_clock_off"))}</p>
    <p class="rm-row">${b("pause", t(c.shows === "pause" ? "rm_go_on" : "rm_pause_do"), false, ` aria-pressed="${c.shows === "pause"}"`)}${b("close", t("rm_end"))}</p></section>`;
}
/** What a refusal says to the teacher, with its way on. */
export const rmNote = (t: RmT, why: string | undefined): string => (why === "end" ? noticeHtml(t, { level: "info", text: t("rm_at_end") }) : why === "hands" ? noticeHtml(t, { level: "error", text: t("rm_hands"), how: t("rm_hands_how", { n: ACADEMY_RULES.room.most_hands }) }) : "");
/** One tap of the teacher's. The answer is the reason it was refused, "" when it was done, null when the tap was not ours. */
export function rmAct(a: string, R: LiveRoom, by: string, screen: string, courses: readonly RmCourse[], lang: string, say: (s: string) => string): string | null {
  if (!a.startsWith("rm:")) return null; const [, what = "", v = ""] = a.split(":"), c: RmClass | null = R.on(screen);
  if (what === "open") { const x = courses.find((y) => y.id === v); return x ? R.open(by, x, screen).why ?? "" : "course"; }
  if (!c) return "state"; const id = c.id;
  const r = what === "next" ? R.turn(by, id, 1, lang, say) : what === "back" ? R.turn(by, id, -1, lang, say) : what === "ask" ? R.ask(by, id, Number(v)) : what === "reveal" ? R.reveal(by, id) : what === "clock" ? R.clock(by, id, Number(v)) : what === "pause" ? R.pause(by, id) : what === "close" ? R.close(by, id) : null;
  return r ? r.why ?? "" : null;
}
/** Digits of any script as a whole number; NaN when it is none. */
export const rmWhole = (text: string): number => { const s = [...text.trim()].map((c) => { if (!/\p{Nd}/u.test(c)) return c; let z = c.codePointAt(0)!, n = 0; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) { z -= 1; n += 1; } return String(n); }).join(""); return s === "" ? 0 : /^\d{1,6}$/.test(s) ? Number(s) : NaN; };
export function rmInput(k: string, text: string, R: LiveRoom, by: string, screen: string): string | null {
  const m = /^rm:hand:(\d+)$/.exec(k), c = R.on(screen); if (!m || !c) return null; return R.hands(by, c.id, Number(m[1]), rmWhole(text)).why ?? "";
}

// ---- the learning station -----------------------------------------------------------------------------------------------------------
export interface StForm { typed: string; why: string }
export const stNew = (): StForm => ({ typed: "", why: "" });
/** The station's first screen: the learner's own number, or why there is no lesson now. */
export function stEnterHtml(S: LiveStations, station: string, f: StForm, L: RmLook): string {
  const { t } = L, wait = S.waits(station), n = ACADEMY_RULES.station.digits;
  if (!S.at(station)) return `<div class="st-in" data-wait-area data-shape="form">${noticeHtml(t, { level: "info", text: t("rm_st_closed"), how: t("rm_st_closed_how") })}</div>`;
  const say = wait ? noticeHtml(t, { level: "warning", text: t("rm_st_wait"), how: t("rm_st_wait_how", { n: L.num(Math.ceil(wait / 60)) }) }) : f.why ? noticeHtml(t, { level: "error", text: t("rm_st_bad"), how: t("rm_st_bad_how") }) : "", off = wait ? " disabled" : "";
  const key = (d: string): string => `<button type="button" class="${L.ghost}" data-act="st:d:${d}"${off}>${rmE(L.num(Number(d)))}</button>`;
  return `<div class="st-in" data-wait-area data-shape="form"><h3>${rmE(t("rm_st_enter"))}</h3><p class="st-dots" dir="ltr" role="status" aria-label="${rmE(L.num(f.typed.length))}">${Array.from({ length: n }, (_, i) => `<span class="${i < f.typed.length ? "on" : ""}"></span>`).join("")}</p>${say}
    <div class="st-pad" dir="ltr">${["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(key).join("")}<span></span>${key("0")}<button type="button" class="${L.ghost}" data-act="st:back" aria-label="${rmE(t("rm_st_back"))}"${off}>${L.icon("ui-arrow-left")}</button></div><p class="note">${rmE(t("rm_st_safe"))}</p></div>`;
}
/** A tap or a key on that screen. The person's id once the number is right. */
export function stAct(a: string, S: LiveStations, station: string, f: StForm): string | null {
  if (a === "st:back") { f.typed = f.typed.slice(0, -1); f.why = ""; return null; }
  const m = /^st:d:(\d)$/.exec(a); if (!m || f.typed.length >= ACADEMY_RULES.station.digits) return null; f.why = ""; f.typed += m[1];
  if (f.typed.length < ACADEMY_RULES.station.digits) return null; const r = S.enter(station, f.typed); f.typed = ""; f.why = r.ok ? "" : r.why ?? "code"; return r.ok ? r.id! : null;
}
/** The teacher's side: open or close the station, and the numbers of the class. fresh: a number just made, shown once. */
export function stTeachHtml(S: LiveStations, station: string, people: readonly { id: string; name: string }[], fresh: { id: string; code: string } | null, time: (ms: number) => string, L: RmLook): string {
  const { t } = L, o = S.at(station), b = (act: string, word: string, main = false, more = ""): string => `<button type="button" class="${main ? L.btn : L.ghost}" data-act="${L.pre ?? ""}st:${act}"${more}>${rmE(word)}</button>`;
  return `<section class="rm-drive" data-item="station"><h2>${rmE(t("rm_st_title"))}</h2>${o ? `<p><strong>${rmE(t("rm_st_until", { time: time(o.until) }))}</strong></p>` : ""}<p class="rm-row">${o ? b("close", t("rm_st_close")) : b("open", t("rm_st_open"), true)}</p>
    <h3>${rmE(t("rm_st_numbers"))}</h3><ul class="rm-courses" data-order="alpha">${people.map((p) => `<li><span><strong dir="auto">${rmE(p.name)}</strong>${fresh?.id === p.id ? `<br><bdi class="st-code" dir="ltr">${rmE(fresh.code)}</bdi><br><span class="note">${rmE(t("rm_st_once"))}</span>` : ""}</span>${b(`give:${p.id}`, t(S.has(p.id) ? "rm_st_again" : "rm_st_give"), false, ` aria-label="${rmE(`${t(S.has(p.id) ? "rm_st_again" : "rm_st_give")}: ${p.name}`)}"`)}</li>`).join("")}</ul></section>`;
}
