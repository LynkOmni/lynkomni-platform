/** What the look for leaks found, as the writer, whoever looks first and the settings show it. */
import { esc } from "./app.js"; import type { Word } from "./words.js"; import type { LeakFound } from "../src/leaks.js";
type T = (w: Word, x?: Record<string, string | number>) => string;
/** What was found, line by line: which kind, a few signs of it and where it stands. Never the whole of it. */
export function foundHtml(l: LeakFound[], t: T): string { return `<span class="leaks" role="list">${l.map((f) => `<span role="listitem"><b>${t(`rz_${f.what}` as Word)}</b>${f.said ? ` <bdi dir="auto">${esc(f.said)}</bdi>` : ""}${f.n > 1 ? ` <span>${t("rz_n", { n: f.n })}</span>` : ""}<small>${f.where ? t("rz_in", { x: `<bdi dir="auto">${esc(f.where)}</bdi>` }) : t("rz_in_words")}</small></span>`).join("")}</span>`; }
