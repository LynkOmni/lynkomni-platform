/** LynkQueue's Ask about my ticket (leader gap ai_assistant, section 6; core/queue_tickets.py ask_answer and ask_intent): the answer
 *  from the ticket alone, and the ask box on the person's phone. Kept apart from ts/src/queue.ts and ts/src/queuedesk.ts so its words
 *  (ppl_qa_*) travel only in the pages that offer it: the phone queue page and the basic phone. Never a name, never stored, never in
 *  an event; Running late and Leave only after Confirm. */
import { RUNNING_LATE_PLACES, ASK_INTENTS, askIntent } from "./queue.js";
import type { AskIntent } from "./queue.js";
import type { QueueDesk, QuTicket, QuLook } from "./queuedesk.js";
import { esc } from "./shell.js";
import type { T } from "./shell.js";

/** The counter's name for a called ticket (only types come from ts/src/queuedesk.ts, so the basic phone needs none of its code). */
const qaCounterName = (d: QueueDesk, tk: QuTicket, t: T): string => { const c = d.counter(tk.counter ?? ""); return c ? t("ppl_counter_n", { n: c.n }) : ""; };
export interface AskTicket { number: string; state: string; place: number | null; minutes: number | null; counter: string | null; late_used: boolean }
/** The answer from the ticket alone: [word key, values, act that needs the person's Confirm or null]. Never a guess. */
export function askAnswer(intent: string, tk: AskTicket): [string, Record<string, string | number>, string | null] {
  const st = tk.state;
  if (!(ASK_INTENTS as readonly string[]).includes(intent)) return ["ppl_qa_a_unknown", {}, null];
  if (st !== "waiting" && st !== "called") return ["ppl_qa_a_finished", {}, null];
  if (intent === "number") return ["ppl_qa_a_number", { number: tk.number }, null];
  if (intent === "counter") return st === "called" && tk.counter ? ["ppl_qa_a_counter", { counter: tk.counter }, null] : ["ppl_qa_a_not_called", {}, null];
  if (st === "called") return ["ppl_qa_a_called", { counter: tk.counter ?? "" }, null];
  if (intent === "where") return ["ppl_qa_a_where", { n: tk.place ?? 0 }, null];
  if (intent === "how_long") return tk.minutes !== null ? ["ppl_qa_a_how_long", { m: tk.minutes }, null] : ["ppl_qa_a_no_estimate", {}, null];
  if (intent === "running_late") return tk.late_used ? ["ppl_qa_a_late_used", {}, null] : ["ppl_qa_a_late_confirm", { n: RUNNING_LATE_PLACES }, "late"];
  return ["ppl_qa_a_leave_confirm", {}, "leave"];
}
/** The ticket holder's question, typed or said, answered from their own ticket (askIntent, askAnswer). */
export function quAsk(d: QueueDesk, tk: QuTicket, text: string, phrasings: Partial<Record<AskIntent, readonly string[]>>, counterName: string): { intent: AskIntent | null; key: string; vars: Record<string, string | number>; act: string | null } {
  const intent = askIntent(text, phrasings), place = tk.state === "waiting" ? d.placeOf(tk) : null;
  const [key, vars, act] = askAnswer(intent ?? "unknown", { number: d.number(tk), state: tk.state, place, minutes: tk.state === "waiting" ? d.waitOf(tk) : null, counter: counterName || null, late_used: tk.lateUsed });
  return { intent, key, vars, act };
}
/** The questions in the reader's language that a ticket holder may ask, by intent (words ppl_qa_q_*). */
const QA_Q: Record<AskIntent, string> = { where: "ppl_qa_q_where", how_long: "ppl_qa_q_how_long", counter: "ppl_qa_q_counter", number: "ppl_qa_q_number", running_late: "ppl_qa_q_running_late", leave: "ppl_qa_q_leave" };
export const quAskPhrasings = (t: T): Record<AskIntent, string[]> => Object.fromEntries(ASK_INTENTS.map((i) => [i, [t(QA_Q[i])]])) as Record<AskIntent, string[]>;
/** Ask about my ticket (LynkQueue leader gap ai_assistant): ready questions and the person's own words; every answer comes from the
 *  ticket alone (place, wait, counter, number), Running late and Leave only after Confirm. Never a name, never stored, never in an event. */
export function quAskBox(d: QueueDesk, tk: QuTicket, L: QuLook): string {
  const t = L.t, q = d.phone.asked;
  if (tk.state !== "waiting" && tk.state !== "called") return "";
  const text = q.startsWith("#") ? t(QA_Q[q.slice(1) as AskIntent] ?? "") : q;
  const a = q ? quAsk(d, tk, text, quAskPhrasings(t), tk.state === "called" ? qaCounterName(d, tk, t) : "") : null;
  const chips = `<div class="ph-choices small">${ASK_INTENTS.filter((i) => i !== "running_late" && i !== "leave").map((i) => `<button type="button" class="ph-choice" data-act="qu:askq:${i}">${esc(t(QA_Q[i]))}</button>`).join("")}</div>`;
  const box = `<label class="ph-ask" for="qaText"><span>${esc(t("ppl_qa_your_question"))}</span><input id="qaText" data-in="qu:typed" autocomplete="off" enterkeyhint="send" value="${esc(d.phone.typed)}" placeholder="${esc(t("ppl_qa_q_how_long"))}"></label>
    <div class="ph-row"><button type="button" class="primary small" data-act="qu:ask">${esc(t("ppl_qa_ask"))}</button></div>`;
  const answer = a ? `<div class="ph-answer" role="status" aria-live="polite"><p class="sub">${esc(text)}</p><p><strong>${esc(t(a.key, a.vars))}</strong></p>
    ${a.act ? `<div class="ph-row"><button type="button" class="primary" data-act="qu:qaok:${a.act}">${esc(t("ppl_at_confirm"))}</button><button type="button" class="ghost" data-act="qu:qano">${esc(t("ppl_qa_not_now"))}</button></div>` : ""}</div>` : "";
  return `<section class="ph-assist" aria-label="${esc(t("ppl_qa_title"))}"><h3>${esc(t("ppl_qa_title"))}</h3>${chips}${box}${answer}<p class="sub">${esc(t("ppl_qa_note"))}</p></section>`;
}
