/** The desk for AI assistants' answers and the facts of a business: what a person noted down of an assistant's answer is compared with the
 *  business's own facts; a wrong one stays open until it was corrected and asked again. Every figure comes from noted answers, never made up. */
import { QUERY_REG } from "./query.generated.js";
import { qyAnswers } from "./queryrank.js";

export interface QyFact { name: string; value: string; /** The own page that shows it. */ source: string | null; /** Old answers that own pages still show. */ was?: { value: string; pages: string[]; n: number }[] }
export type QyNoted = { kind: "answer"; assistant: string; question: string; day: string; named: boolean; fact: string | null; said: string | null } | { kind: "corrected"; assistant: string; fact: string; day: string };
export type QyWrongState = "draft" | "sent" | "still_wrong" | "right_now";
export interface QyWrongRow { assistant: string; fact: string; question: string; said: string; right: string; state: QyWrongState; again: string | null }
/** Two ways of writing one value: 3,500 and 3500, "Open daily" and "open daily". */
export const qySameValue = (a: string, b: string): boolean => qdPlain(a) === qdPlain(b);
const qdPlain = (s: string): string => s.normalize("NFKC").toLowerCase().replace(/(\d)[\s,.'\u066c\u202f]+(?=\d{3}(?!\d))/g, "$1").replace(/\s+/g, " ").trim();
const qdDay = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Each assistant and fact once, from what was noted in order: wrong, corrected, still wrong when asked again, or right now. */
export function qyWrongDesk(noted: readonly QyNoted[], facts: readonly QyFact[]): QyWrongRow[] {
  const right = new Map(facts.map((f) => [f.name, f.value])), at = new Map<string, QyWrongRow>();
  for (const x of noted) {
    const k = `${x.assistant.toLowerCase()}\n${x.fact ?? ""}`, was = at.get(k);
    if (x.kind === "corrected") { if (was && was.state !== "right_now") at.set(k, { ...was, state: "sent", again: qdDay(x.day, QUERY_REG.answers.again_days) }); continue; }
    const r = x.fact === null ? undefined : right.get(x.fact); if (r === undefined || x.said === null) continue;
    if (qySameValue(x.said, r)) { if (was) at.set(k, { ...was, right: r, state: "right_now", again: null }); }
    else at.set(k, { assistant: x.assistant, fact: x.fact!, question: x.question, said: x.said, right: r, state: was?.state === "sent" || was?.state === "still_wrong" ? "still_wrong" : "draft", again: null });
  }
  const order: QyWrongState[] = ["still_wrong", "draft", "sent", "right_now"]; return [...at.values()].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
}
/** The own pages that carry a value, also when it is written another way. */
export const qyCarries = (value: string, pages: readonly { address: string; text: string }[]): string[] => { const v = qdPlain(value), num = /^\d+$/.test(v); return v ? pages.filter((p) => { const t = qdPlain(p.text); return num ? new RegExp(`(?<![\\d.,])${v}(?!\\d)`).test(t) : t.includes(v); }).map((p) => p.address) : []; };
/** How often each assistant names the business: lowest and highest day, only once it was asked on enough different days. */
export function qyNamed(noted: readonly QyNoted[]): ReturnType<typeof qyAnswers>["assistants"] {
  const days = [...new Set(noted.map((x) => x.day))].sort(); return qyAnswers(noted.flatMap((x) => (x.kind === "answer" ? [{ question: x.question, assistant: x.assistant, time: days.indexOf(x.day), named: x.named, cited: [], says: {}, paid_by: "customer" as const }] : []))).assistants;
}
