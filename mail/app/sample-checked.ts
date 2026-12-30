/** The mark of a checked business in the made-up company. */
import type { Answer } from "./door.js"; import type { MarkAnswer } from "../src/checked.js";
export function sampleChecked(note: (call: string, a: Record<string, unknown>) => void): (name: string, a: Record<string, unknown>) => Answer | null {
  const until = Date.now() + 214 * 86_400_000, name = "Group Mail", rows: ({ domain: string } & MarkAnswer)[] = [{ domain: "group.example", state: "good", name, until }, { domain: "group-shop.example", state: "none", name, until: 0 }];
  return (call, a) => { switch (call) {
    case "run.checked": return { v: { may: true, rows, link: "https://app.lynkomni.com/check" } };
    case "run.checked.put": { const r = rows.find((x) => x.domain === a["domain"])!; r.state = a["on"] ? "good" : "none"; r.until = a["on"] ? until : 0; note(call, a); return { v: { state: r.state, name, until: r.until } }; }
    default: return null;
  } };
}
