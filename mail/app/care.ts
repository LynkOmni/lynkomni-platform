/** What takes care of the person beside an open email: an account that changed, an answer that never came, and the last questions before an email leaves. */
import { esc } from "./app.js";
import type { Conv, Msg } from "./door.js";
import type { Question } from "../src/letter.js";
import type { Word } from "./words.js"; import { foundHtml } from "./found.js"; import { markAsk } from "./classed.js";
type T = (w: Word, x?: Record<string, string | number>) => string; type I = (name: string) => string;
const DAY = 86_400_000;

/** Where this email asks to be paid. `by` is who checked it here, as a name, or nothing. */
export function moneyHtml(m: Msg, t: T, i: I, when: (at: number) => string, by = ""): string {
  const g = m.money; if (!g) return ""; const ends = (l: string[]): string => l.map((x) => `<bdi dir="ltr">${esc(x)}</bdi>`).join(", ");
  if (g.state === "first") return `<p class="note">${i("info")}<span>${t("mo_first", { x: ends(g.now) })}</span></p>`; if (g.state === "sure") return `<p class="note">${i("check")}<span>${by ? t("mo_sure", { n: esc(by), x: when(g.at ?? 0) }) : t("mo_sure_one", { x: when(g.at ?? 0) })}</span></p>`;
  if (g.state === "bad") return `<p class="note bad" role="alert">${i("warning")}<span><b>${t("mo_bad")}</b></span><button class="btn" data-act="money" data-v="${m.id}:1">${t("mo_right")}</button></p>`;
  return `<section class="note bad money" role="alert" aria-label="${t("mo_changed")}">${i("warning")}<div><b>${t("mo_changed")}</b><dl><div><dt>${t("mo_now")}</dt><dd>${ends(g.now)}</dd></div>${g.was.length ? `<div><dt>${t("mo_was")}</dt><dd>${ends(g.was)}</dd></div>` : ""}</dl><span>${t("mo_how")}</span><span class="adds"><button class="btn" data-act="money" data-v="${m.id}:1">${t("mo_right")}</button><button class="btn main" data-act="money" data-v="${m.id}:0">${t("mo_trick")}</button></span></div></section>`;
}
/** An email whose account nobody has checked: its files are asked about before they open. */
export const doubtful = (m: Msg | undefined): boolean => m?.money?.state === "changed" || m?.money?.state === "bad";
export function waitsHtml(c: Conv, t: T, i: I, when: (at: number) => string): string {
  const w = c.waits; if (!w) return ""; return `<p class="note ${w.late ? "bad" : ""}">${i("clock")}<span>${w.late ? t("wt_late", { x: when(w.since) }) : t("wt_until", { x: when(w.due) })}</span><button class="btn" data-act="nudge_off">${t("wt_stop")}</button></p>`;
}
export const waitsChip = (c: Conv, t: T, i: I): string => c.waits ? `<span class="chip soft ${c.waits.late ? "late" : ""}">${i("clock")}${t(c.waits.late ? "wt_late_chip" : "wt_chip")}</span>` : "";
/** How long to wait for an answer, in days. */
export const WAITS: [number, Word, number][] = [[1, "wt_day", 1], [2, "wt_days", 2], [3, "wt_days", 3], [5, "wt_days", 5], [7, "wt_week", 1], [14, "wt_weeks", 2], [30, "wt_days", 30]];
export const waitsPick = (now: number, t: T): string => `<label class="choice"><span>${t("wt_title")}</span><select data-act="nudge" data-order="fixed" data-why="time_size"><option value="">${t("wt_never")}</option>${WAITS.map(([d, w, n]) => `<option value="${d * DAY}" ${d * DAY === now ? "selected" : ""}>${t(w, { n })}</option>`).join("")}</select></label>`;
export const waitsMenu = (c: Conv, t: T, i: I): string => `<div class="menu" role="menu" aria-label="${t("wt_title")}" data-order="fixed" data-why="time_size"><h2>${t("wt_title")}</h2>${WAITS.map(([d, w, n]) => `<button role="menuitem" data-act="nudge_on" data-v="${d}">${i("clock")}<span>${t(w, { n })}</span></button>`).join("")}${c.waits ? `<button role="menuitem" data-act="nudge_off">${i("close")}<span>${t("wt_stop")}</span></button>` : ""}</div>`;

/** What is asked before an email leaves. A first email to somebody is only said while it can still be taken back; people outside are asked about only when the email starts, not in every answer. */
export function asksOf(l: Question[], t: T, answers: boolean): { asks: string[]; say: string; /** Set when something in it may not simply leave: whether the writer may go on, somebody looks first, or it stays here. */ leak: "" | "ask" | "check" | "stop"; /** Somebody else has answered already, or has it in their hands. */ other: boolean } {
  const b = (x = ""): string => `<bdi dir="ltr">${esc(x)}</bdi>`, asks: string[] = []; let say = "", leak: "" | "ask" | "check" | "stop" = "", other = false;
  for (const q of l) switch (q.ask) {
    case "went": other = true; asks.unshift(t("qs_went")); break; case "answered": case "given": other = true; asks.unshift(t(q.ask === "answered" ? "qs_answered" : "qs_given", { x: b(q.near) })); break;
    case "leak": { const how = q.how || "ask", rank = ["", "ask", "check", "stop"]; if (rank.indexOf(how) > rank.indexOf(leak)) leak = how; asks.unshift(`<b>${t(`rz_g_${how}` as Word)}</b> ${t(`rz_g_${how}_say` as Word)}${foundHtml(q.found ?? [], t)}`); break; }
    case "mark": if (q.marked) { const m = markAsk(q.marked, t), rank = ["", "ask", "check", "stop"]; asks.push(m.say); if (rank.indexOf(m.how) > rank.indexOf(leak)) leak = m.how; } break;
    case "hole": asks.push(t("qs_hole", { x: b(q.near) })); break; case "money": asks.push(t("qs_money", { x: b(q.near) })); break; case "fake_answer": asks.push(t("qs_fake_answer")); break; case "look_alike": asks.push(t("qs_look_alike", { a: b(q.address), b: b(q.near) })); break; case "other_for_name": asks.push(t("qs_other_for_name", { a: b(q.address), b: b(q.near) })); break;
    case "outside": if (!answers) asks.push(q.count === 1 ? t("qs_outside", { a: b(q.address) }) : t("qs_outside_n", { n: q.count ?? 0 })); break; case "reply_all": asks.push(t("qs_reply_all", { n: q.count ?? 0 })); break; case "open_line": asks.push(q.count === 1 ? t("qs_open_line", { a: b(q.address) }) : t("qs_open_line_n", { n: q.count ?? 0, a: b(q.address) })); break; case "empty": asks.push(t("qs_empty")); break; case "subject_empty": asks.push(t("qs_subject")); break; case "file_forgotten": asks.push(t("qs_file")); break; case "first_time": say ||= t("qs_new", { x: b(q.address) });
  }
  return { asks, say, leak, other };
}
