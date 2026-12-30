/** A LynkSentry message as people meet it: on the phone of somebody who works there, and on a screen in the building (section 7B).
 *  Words: sy_ in web/safetysay; the rules are in ts/src/safetysay.ts. */
import type { SyMsg, SyWords } from "./safetysay.js";

type SyT = (k: string, v?: Record<string, string | number>) => string;

/** A message on the phone of somebody who works there. `said`: the answer they gave; `waits`: it has not left the phone yet. */
export function sfyPhoneHtml(o: { t: SyT; esc: (s: unknown) => string; shop: string; words: SyWords; practice: boolean; said: number | null; read: boolean; waits: boolean; note: (level: "success" | "warning", text: string) => string }): string {
  const { t, esc, words: w } = o, acts = w.answers.length ? w.answers.map((a, i) => (i === o.said ? "" : `<button class="primary" data-act="syans:${i}" dir="auto">${esc(a)}</button>`)).join("") : o.read ? "" : `<button class="primary" data-act="syread">${esc(t("sy_i_read"))}</button>`, done = o.said !== null || (o.read && !w.answers.length);
  return `<section class="mcard ask" aria-labelledby="syq"><h2 id="syq">${esc(t("sy_from", { shop: o.shop }))}</h2>${o.practice ? `<p><strong>${esc(t("sy_practice_tag"))}</strong></p>` : ""}<p dir="auto"><strong>${esc(w.text)}</strong></p>${done ? o.note(o.waits ? "warning" : "success", o.waits ? t("sy_waits") : o.said !== null ? t("sy_you_said", { answer: w.answers[o.said]! }) : t("sy_thanks")) : ""}<p class="note">${esc(t("sy_total_only", { shop: o.shop }))}</p>${acts ? `<div class="mgrid">${acts}</div>` : ""}</section>`;
}
/** The same message on a screen in the building: large, and always saying when it is practice. */
export function sfyScreenHtml(m: SyMsg, o: { t: SyT; esc: (s: unknown) => string; lang: string; when: string }): string {
  const w = [m.words[o.lang] ?? m.words[m.main]!, ...Object.entries(m.words).filter(([l]) => l !== (m.words[o.lang] ? o.lang : m.main)).map(([, x]) => x)].slice(0, 3);
  return `<section class="sy-screen${m.practice ? " sy-practice" : ""}" aria-live="assertive">${m.practice ? `<p class="sy-tag">${o.esc(o.t("sy_practice_tag"))}</p>` : ""}${w.map((x, i) => `<p class="${i ? "sy-also" : "sy-main"}" dir="auto">${o.esc(x.text)}</p>`).join("")}<p class="sy-when">${o.esc(o.when)}</p></section>`;
}
