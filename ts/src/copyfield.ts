/** COPY (the owner, 29 December 2026: "Same like the eye icon style, the copy should not be a button but rather the copy icon position on
 *  the tab"): the one copy icon, inside the field at its end. Two sheets and the dot of what is taken; once copied, the tick takes the
 *  dot's place for two seconds and Copied stands beside it. Every page uses this part; a screen never draws a Copy button of its own and
 *  never touches the clipboard itself (tests/test_copy.py). Never on a password, a PIN, card details, a ballot or anything shown masked.
 *  The drawing is the icons ui-copy and ui-copy-done of lynkomni-icons. Words: web/fields (prefix fd_cop). Styles: web/shell/copyfield.css. */
type CfT = (key: string, vars?: Record<string, string | number>) => string;
<<<<<<< HEAD
const cpEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
=======
const cyEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
>>>>>>> origin/t17c
export const COPIED_FOR_MS = 2000;
export const COPY_DRAWING = {
  back: "M5 15.3A2.4 2.4 0 0 1 3.4 13V6A2.6 2.6 0 0 1 6 3.4H13A2.4 2.4 0 0 1 15.3 5",
  front: "M11.2 8.6H18A2.6 2.6 0 0 1 20.6 11.2V18A2.6 2.6 0 0 1 18 20.6H11.2A2.6 2.6 0 0 1 8.6 18V11.2A2.6 2.6 0 0 1 11.2 8.6Z",
  tick: "M11.7 14.7L13.7 16.7L17.5 12.6",
} as const;
const cfPic = (): string => `<svg class="lo-copy-pic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="cp-back" d="${COPY_DRAWING.back}"/><path d="${COPY_DRAWING.front}"/><circle class="cp-dot" cx="14.6" cy="14.6" r="1.7"/><path class="cp-tick" pathLength="1" d="${COPY_DRAWING.tick}"/></svg>`;

// What each icon gives stays in the page's own memory and never in its code, so a hidden value is not written into the screen.
const cfGives = new Map<string, string>(), cfUntil = new Map<string, number>();
const cfId = (name: string, value: string): string => { let h = 2166136261; for (const c of `${name}\n${value}`) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0; return `cp${h.toString(36)}`; };
export interface CopyWhat { /** What it is, in the person's words: Tracking code. */ name: string; /** Exactly what is taken: ready to use, without a label. */ value: string }
/** What the first copy icon of a piece of a page gives: for tests, which read it as a person would paste it. */
export const copyGives = (html: string): string | undefined => cfGives.get(/data-copy="([^"]+)"/.exec(html)?.[1] ?? "");
/** Only the icon, for a line, a table or a larger thing the page draws itself. */
export function copyIconHtml(t: CfT, o: CopyWhat): string {
  const id = cfId(o.name, o.value), on = (cfUntil.get(id) ?? 0) > Date.now(); cfGives.set(id, o.value);
<<<<<<< HEAD
  return `<span class="lo-copywrap"><button type="button" class="lo-copy${on ? " on" : ""}" data-copy="${id}" data-done="${cpEsc(t("fd_copied"))}" data-hold="${cpEsc(t("fd_copy_hold"))}" aria-label="${cpEsc(`${t("fd_copy")}: ${o.name}`)}" title="${cpEsc(t("fd_copy"))}">${cfPic()}</button><span class="lo-copysay" role="status">${on ? cpEsc(t("fd_copied")) : ""}</span></span>`;
=======
  return `<span class="lo-copywrap"><button type="button" class="lo-copy${on ? " on" : ""}" data-copy="${id}" data-done="${cyEsc(t("fd_copied"))}" data-hold="${cyEsc(t("fd_copy_hold"))}" aria-label="${cyEsc(`${t("fd_copy")}: ${o.name}`)}" title="${cyEsc(t("fd_copy"))}">${cfPic()}</button><span class="lo-copysay" role="status">${on ? cyEsc(t("fd_copied")) : ""}</span></span>`;
>>>>>>> origin/t17c
}
/** A value in its box with the icon at the end. shown is what the box says when that is shorter than what is taken (a link without its
 *  https); long puts the icon in the top corner of a longer text or a piece of code. */
export function copyFieldHtml(t: CfT, o: CopyWhat & { shown?: string; long?: boolean; ltr?: boolean; id?: string; cls?: string }): string {
<<<<<<< HEAD
  const text = cpEsc(o.shown ?? o.value), at = `data-copy-of="${cfId(o.name, o.value)}" data-names="off" ${o.ltr === false ? 'dir="auto"' : 'dir="ltr"'}${o.id ? ` id="${cpEsc(o.id)}"` : ""}`;
  return `<div class="lo-copybox${o.long ? " long" : ""}">${o.long ? `<pre${o.cls ? ` class="${cpEsc(o.cls)}"` : ""} tabindex="0" aria-label="${cpEsc(o.name)}" ${at}>${text}</pre>` : `<output ${at}>${text}</output>`}${copyIconHtml(t, o)}</div>`;
}
/** Lines that belong together, such as the account details to pay to: an icon for each line and one for all, with the lines' names. */
export function copyLinesHtml(t: CfT, name: string, lines: readonly CopyWhat[]): string {
  return `<div class="lo-copylines"><div class="lo-copyhead"><strong>${cpEsc(name)}</strong>${copyIconHtml(t, { name, value: lines.map((l) => `${l.name}: ${l.value}`).join("\n") })}</div>${lines.map((l) => `<div class="lo-copyline"><span>${cpEsc(l.name)}</span>${copyFieldHtml(t, l)}</div>`).join("")}</div>`;
=======
  const text = cyEsc(o.shown ?? o.value), at = `data-copy-of="${cfId(o.name, o.value)}" data-names="off" ${o.ltr === false ? 'dir="auto"' : 'dir="ltr"'}${o.id ? ` id="${cyEsc(o.id)}"` : ""}`;
  return `<div class="lo-copybox${o.long ? " long" : ""}">${o.long ? `<pre${o.cls ? ` class="${cyEsc(o.cls)}"` : ""} tabindex="0" aria-label="${cyEsc(o.name)}" ${at}>${text}</pre>` : `<output ${at}>${text}</output>`}${copyIconHtml(t, o)}</div>`;
}
/** Lines that belong together, such as the account details to pay to: an icon for each line and one for all, with the lines' names. */
export function copyLinesHtml(t: CfT, name: string, lines: readonly CopyWhat[]): string {
  return `<div class="lo-copylines"><div class="lo-copyhead"><strong>${cyEsc(name)}</strong>${copyIconHtml(t, { name, value: lines.map((l) => `${l.name}: ${l.value}`).join("\n") })}</div>${lines.map((l) => `<div class="lo-copyline"><span>${cyEsc(l.name)}</span>${copyFieldHtml(t, l)}</div>`).join("")}</div>`;
>>>>>>> origin/t17c
}

// ---- working ------------------------------------------------------------------------------------------------------------------
/** The older way, for a browser that keeps its clipboard closed to this page. */
function cfOldWay(text: string): boolean {
  const had = document.activeElement as HTMLElement | null, f = document.createElement("textarea"); f.value = text; f.readOnly = true; f.className = "lo-copyold"; f.setAttribute("aria-hidden", "true"); f.setAttribute("inputmode", "none"); document.body.append(f); f.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch { /* refused: the person is told how */ } f.remove(); had?.focus?.({ preventScroll: true }); return ok;
}
/** Takes a text to the clipboard and says honestly whether it is there. For something the person asked for with another control. */
export async function takeCopy(text: string): Promise<boolean> {
  try { if (navigator.clipboard) { await navigator.clipboard.writeText(text); return true; } } catch { /* refused: the older way */ }
  return cfOldWay(text);
}
function wireCopies(): void {
  document.addEventListener("click", (e) => {
    const b = (e.target as Element | null)?.closest?.<HTMLButtonElement>(".lo-copy[data-copy]"); if (!b || b.disabled) return;
    e.preventDefault(); e.stopImmediatePropagation();                     // taking a copy is never also a press on the row behind it
    const id = b.dataset["copy"] ?? "", text = cfGives.get(id); if (text === undefined) return;
    void takeCopy(text).then((ok) => {
      if (ok) cfUntil.set(id, Date.now() + COPIED_FOR_MS);
      const all = [...document.querySelectorAll<HTMLButtonElement>(".lo-copy[data-copy]")].filter((x) => x.dataset["copy"] === id), say = (word: string): void => { for (const x of all) { x.classList.toggle("on", ok && !!word); const s = x.parentElement?.querySelector(".lo-copysay"); if (s) s.textContent = word; } };
      say((ok ? b.dataset["done"] : b.dataset["hold"]) ?? "");
      if (!ok) { const from = [...document.querySelectorAll("[data-copy-of]")].find((x) => (x as HTMLElement).dataset["copyOf"] === id), sel = window.getSelection(); if (from && sel) { const r = document.createRange(); r.selectNodeContents(from); sel.removeAllRanges(); sel.addRange(r); } }
      window.setTimeout(() => { for (const x of document.querySelectorAll<HTMLButtonElement>(".lo-copy[data-copy]")) if (x.dataset["copy"] === id && (cfUntil.get(id) ?? 0) <= Date.now()) { x.classList.remove("on"); const s = x.parentElement?.querySelector(".lo-copysay"); if (s) s.textContent = ""; } }, ok ? COPIED_FOR_MS : 6000);
    });
  }, true);
}
if (typeof document !== "undefined" && typeof window !== "undefined") wireCopies();
