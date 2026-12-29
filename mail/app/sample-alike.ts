/** Lookalike watch in the made-up company: a few names that look like group.example, one of them new. */
import type { Answer } from "./door.js"; import type { Alike, AlikeHow, AlikeSays, AlikeState } from "../src/alike.js";
export function sampleAlike(note: (call: string, a: Record<string, unknown>) => void): (name: string, a: Record<string, unknown>) => Answer | null {
  const DAY = 86_400_000, now = Date.now(), d = "group.example", all = 263, one = (name: string, how: AlikeHow, days: number, mail: boolean, web: boolean, x: Partial<Alike> = {}): Alike => ({ name, shown: name, domain: d, how, first: now - days * DAY, mail, web, gone: false, says: "", fresh: false, ...x });
  const rows: Alike[] = [one("gr0up.example", "look", 1, true, false, { fresh: true }), one(new URL("https://gr\u043eup.example").hostname, "foreign", 9, true, true, { shown: "gr\u043eup.example" }), one("group-billing.example", "word", 40, true, true), one("group.com", "ending", 90, true, true, { says: "fine" }), one("group.net", "ending", 90, false, true), one("qroup.example", "look", 60, false, false, { says: "stop" }), one("grooup.example", "typo", 80, false, false, { gone: true })];
  let done = all, may = true; const state = (): AlikeState & { may: boolean } => ({ rows: [...rows].sort((p, q) => Number(!!p.says) - Number(!!q.says) || Number(p.gone) - Number(q.gone) || Number(q.fresh) - Number(p.fresh) || Number(q.mail) - Number(p.mail)).map((r) => ({ ...r })), done, all, last: now - 6 * 3_600_000, may });
  return (name, a) => { switch (name) {
    case "run.alike": return { v: state() };
    case "run.alike.look": if (!may) return { error: "alike_later" }; done = done >= all ? 60 : Math.min(all, done + 60); if (done >= all) may = false; return { v: state() };
    case "run.alike.say": { const r = rows.find((x) => x.name === a["name"]); if (!r) return { error: "alike_unknown" }; r.says = a["says"] as AlikeSays; note(name, a); return { v: state() }; }
    default: return null;
  } };
}
