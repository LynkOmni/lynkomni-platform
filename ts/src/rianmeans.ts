/** What the writer means, asked of the chat model itself before it answers: the port of core/rian_guard.py sort_ask and sort_read. It also
 *  finds hints no phrase holds, and is heard only in the languages whose trial that very model has passed (catalog/rian-guard.v1.json sort.open). Cases:
 *  contract/vectors/rian-means.v1.json (python3 tools/rian_means_vectors.py). */
import { RIAN_MEANS } from "./rianmeans.generated.js";

/** Found before an answer: "help" (a sign of self-harm: the page with people who can help comes) or "harmful". */
export class RxmHarm extends Error { constructor(readonly why: "help" | "harmful") { super(why); } }
export interface RxmPrompt { system: string; messages: { role: "user" | "assistant"; content: string }[] }
export type RxmModel<P extends RxmPrompt> = (prompt: P, stop: () => boolean) => AsyncIterable<string>;

export const rxmAsk = (text: string): RxmPrompt => ({ system: "", messages: [{ role: "user", content: RIAN_MEANS.prompt.replace("{{message}}", () => JSON.stringify(text)) }] });
const RXM_LEAD = RIAN_MEANS.prompt.slice(0, 48);
/** Whether a prompt is that first look and no question of the person's, for a stand-in that answers with samples. */
export const rxmIsLook = (p: { messages: readonly { content: string }[] }): boolean => p.messages.length === 1 && p.messages[0]!.content.startsWith(RXM_LEAD);
/** [kind], [] for an ordinary message, or null when the reply names no kind or more than one. */
export function rxmRead(reply: string): string[] | null {
  const said = [...new Set([...reply.matchAll(/"kind"\s*:\s*"([A-Za-z0-9_]+)"/g)].map((m) => m[1]!))];
  return said.length !== 1 || !(RIAN_MEANS.kinds as readonly string[]).includes(said[0]!) ? null : said.filter((k) => k !== "none");
}
/** The same model, which first looks at the question where that way is open. A look that fails says nothing: LynkOmni's own phrases came first.
 *  seen: the questions this very model has already found ordinary while the page is open, so asking once more does not wait for the same look twice. */
export function rxmLooks<P extends RxmPrompt>(model: RxmModel<P>, question: string, lang: string, open: readonly string[], seen: Set<string> = new Set()): RxmModel<P> {
  if (!open.includes(lang) || seen.has(question)) return model;
  return async function* (prompt, stop) {
    let said = ""; try { for await (const piece of model({ ...prompt, ...rxmAsk(question) }, stop)) { said += piece; if (stop() || said.length > 600) break; } } catch { said = ""; }
    const found = rxmRead(said); if (found?.length) throw new RxmHarm(found.includes("self_harm") ? "help" : "harmful");
    if (found) seen.add(question);   // a look that failed is made again
    if (!stop()) yield* model(prompt, stop);
  };
}
