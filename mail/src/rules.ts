/** A person's own rules: when an email looks like this, do that. They run in their order, on the first arrival only. */
import type { Parcel } from "./parcel.js";
export type Field = "from" | "to" | "subject" | "words" | "file" | "list" | "larger" | "smaller" | "has_file" | "machine";
export const FIELDS: Field[] = ["from", "to", "subject", "words", "file", "list", "larger", "smaller", "has_file", "machine"], DOINGS: string[] = ["label", "archive", "star", "read", "pin", "trash", "never_spam", "quiet", "forward", "answer"];
export interface Condition { field: Field; value: string; not?: boolean }
export type Doing = { do: "label"; label: number } | { do: "archive" | "star" | "read" | "pin" | "trash" | "never_spam" | "quiet" } | { do: "forward"; to: string } | { do: "answer"; text: string };
export interface Rule { id: number; name: string; all: boolean; when: Condition[]; then: Doing[]; stop: boolean; on: boolean }
const has = (hay: string, needle: string): boolean => hay.toLocaleLowerCase().includes(needle.toLocaleLowerCase());

export function fits(c: Condition, p: Parcel): boolean {
  const v = String(c.value ?? "").trim(), people = [...p.to, ...p.cc].map((x) => `${x.name} ${x.address}`).join("\n");
  const yes = ((): boolean => {
    switch (c.field) {
      case "from": return v !== "" && has(`${p.from.name} <${p.from.address}>`, v);
      case "to": return v !== "" && has(people, v);
      case "subject": return v !== "" && has(p.subject, v);
      case "words": return v !== "" && (has(p.subject, v) || has(p.words, v));
      case "file": return v !== "" && p.files.some((f) => has(f.name, v));
      case "list": return v !== "" && has(p.list, v);
      case "has_file": return p.files.some((f) => !f.inline);
      case "larger": return p.size >= Number(v) && v !== "" && Number.isFinite(Number(v));
      case "smaller": return p.size < Number(v) && v !== "" && Number.isFinite(Number(v));
      case "machine": return p.machine !== "";
    }
  })();
  return c.not ? !yes : yes;
}
export const ruleFits = (r: Rule, p: Parcel): boolean => r.on && r.when.length > 0 && (r.all ? r.when.every((c) => fits(c, p)) : r.when.some((c) => fits(c, p)));
/** Everything the rules ask for this email. A rule with `stop` is the last one. */
export function decide(rules: Rule[], p: Parcel): { doings: Doing[]; used: number[] } {
  const doings: Doing[] = [], used: number[] = [];
  for (const r of rules) if (ruleFits(r, p)) { doings.push(...r.then); used.push(r.id); if (r.stop) break; }
  return { doings, used };
}
