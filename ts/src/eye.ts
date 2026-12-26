/** EYE (approved and locked by the owner, 25 December 2026; master blueprint section 130): the one eye that shows and hides what a
 *  field keeps private, inside the field at its end. The open eye means hidden now, tap to show; the eye with the bar means showing
 *  now, tap to hide. Every page uses this part; a screen never draws an eye, or a Show or Hide button, of its own
 *  (tests/test_eye.py). The drawing is the two icons ui-eye and ui-eye-bar of lynkomni-icons, taken apart here so that the lower lid
 *  and the dot can take the accessible violet and the bar can grow. Words: web/fields (prefix fd_eye_). Styles: web/shell/eye.css. */
import { keepValue, keptValue } from "./storage.js";

type EyT = (key: string, vars?: Record<string, string | number>) => string;
const eyEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const EYE_HIDES_AFTER_S = 30;
export const EYE_DOTS = "••••••";
const EYE_KEY = "lynk.eye";   // the amounts a person hid on this device (their names only, never an amount)

export const EYE_DRAWING = {
  open: ["M1.8 11.6C4.3 7.2 7.9 4.9 12 4.9C16.1 4.9 19.7 7.2 22.2 11.6", "M20.3 15.2C18 17.8 15.2 19.1 12 19.1C8.8 19.1 6 17.8 3.7 15.2"],
  cut: ["M1.8 11.6C2.36 10.61 2.98 9.73 3.65 8.95M10.34 5.03C10.88 4.94 11.44 4.9 12 4.9C16.1 4.9 19.7 7.2 22.2 11.6", "M13.67 18.98C13.13 19.06 12.57 19.1 12 19.1C8.8 19.1 6 17.8 3.7 15.2"],
  bar: ["M12 12L4.2 4.2", "M12 12L19.6 19.6"],
} as const;
/** The drawing itself, decorative: the button around it carries the words. */
export const eyeSvg = (): string => `<svg class="lo-eye-pic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="ey-open"><path d="${EYE_DRAWING.open[0]}"/><path class="ey-low" d="${EYE_DRAWING.open[1]}"/></g><g class="ey-cut"><path d="${EYE_DRAWING.cut[0]}"/><path class="ey-low" d="${EYE_DRAWING.cut[1]}"/></g><circle class="ey-pup" cx="12" cy="12" r="3.1"/><path class="ey-bar" pathLength="1" d="${EYE_DRAWING.bar[0]}"/><path class="ey-bar" pathLength="1" d="${EYE_DRAWING.bar[1]}"/><circle class="ey-dot" cx="20" cy="20" r="2.1"/></svg>`;

/** What each eye says: a whole phrase where there is one (Show password), otherwise the word and the thing it shows. */
export interface EyeWords { show: string; hide: string }
export const eyeWords = (t: EyT, name: string): EyeWords => ({ show: `${t("fd_eye_show")}: ${name}`, hide: `${t("fd_eye_hide")}: ${name}` });

// ---- what is showing now, kept through a redraw of the page ----------------------------------------------------------------
const eyOn = new Set<string>();
const eyTimer = new Map<string, number>();
const eyValue = new Map<string, string>();
let eyCaps = false;
const eyHidden = (): Set<string> => { try { const v: unknown = JSON.parse(keptValue(EYE_KEY) ?? "[]"); return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []); } catch { return new Set(); } };
export const eyeIsOn = (id: string): boolean => eyOn.has(id);
/** Start a value as showing (a code the person has just asked for); it hides itself like any other. */
export function eyeOpen(id: string): void { eyOn.add(id); eyWait(id); }

type EyKind = "field" | "value" | "money" | "host";
const eyButton = (id: string, kind: EyKind, on: boolean, w: EyeWords, extra = ""): string =>
  `<button type="button" class="lo-eye${on ? " on" : ""}" data-eye="${eyEsc(id)}" data-eye-kind="${kind}" data-show="${eyEsc(w.show)}" data-hide="${eyEsc(w.hide)}" aria-label="${eyEsc(on ? w.hide : w.show)}" title="${eyEsc(on ? w.hide : w.show)}" aria-pressed="${on}"${extra}>${eyeSvg()}</button>`;

/** A password box, or any other secret a person types: the eye sits inside it at its end, the Caps Lock note under it. attrs are
 *  the box's own attributes (data-in, autocomplete, value, aria-describedby), already escaped by the caller. */
export function eyeFieldHtml(t: EyT, o: { id: string; attrs: string; words: EyeWords; cls?: string }): string {
  const on = eyOn.has(o.id);
  return `<span class="lo-eyebox"><input${o.cls ? ` class="${o.cls}"` : ""} id="${eyEsc(o.id)}" type="${on ? "text" : "password"}" data-sensitive autocapitalize="off" spellcheck="false" ${o.attrs}>${eyButton(o.id, "field", on, o.words)}</span>`
    + `<span class="lo-caps" data-caps-for="${eyEsc(o.id)}" role="status"${eyCaps ? "" : " hidden"}>${eyEsc(t("fd_eye_caps"))}</span>`;
}
/** Something LynkOmni keeps and shows on purpose. With act the page itself decides and records the look (on is its own state);
 *  without it the part shows and hides the value by itself. valueHtml replaces the plain value where it is more than text. */
export function eyeValueHtml(o: { id: string; value: string; words: EyeWords; act?: string; on?: boolean; off?: string; dots?: string; ltr?: boolean }): string {
  const on = o.act ? !!o.on : eyOn.has(o.id), dots = o.dots ?? EYE_DOTS; if (!o.act) eyValue.set(o.id, o.value);
  return `<span class="lo-eyebox lo-eyeval"><output data-eye-of="${eyEsc(o.id)}" data-dots="${eyEsc(dots)}"${o.ltr === false ? ' dir="auto"' : ' dir="ltr"'} data-names="off">${eyEsc(on ? o.value : dots)}</output>${eyButton(o.id, o.act ? "host" : "value", on, o.words, `${o.act ? ` data-act="${eyEsc(o.act)}"` : ""}${o.off ? ` disabled data-why="${eyEsc(o.off)}"` : ""}`)}</span>`;
}
/** Only the eye, for something bigger than a line (a list, a card's details, a code to scan) that the page draws itself. */
export const eyeOnlyHtml = (o: { id: string; act: string; on: boolean; words: EyeWords; off?: string; expands?: boolean }): string =>
  eyButton(o.id, "host", o.on, o.words, ` data-act="${eyEsc(o.act)}"${o.expands ? ` aria-expanded="${o.on}"` : ""}${o.off ? ` disabled data-why="${eyEsc(o.off)}"` : ""}`);
/** An amount of money: shown until the person hides it, and their choice is remembered on this device. */
export function eyeMoneyHtml(t: EyT, o: { id: string; value: string; name: string }): string {
  const on = !eyHidden().has(o.id); eyValue.set(`money:${o.id}`, o.value);
  return `<span class="lo-eyebox lo-eyeval lo-eyemoney"><output data-eye-of="money:${eyEsc(o.id)}" data-dots="${EYE_DOTS}" dir="auto">${eyEsc(on ? o.value : EYE_DOTS)}</output>${eyButton(`money:${o.id}`, "money", on, eyeWords(t, o.name))}</span>`;
}
/** Show something hidden that is not private, such as a study card's answer: the same eye with its word beside it. */
export const eyeWordHtml = (cls: string, act: string, label: string): string => `<button type="button" class="${cls} lo-eyeword" data-act="${eyEsc(act)}">${eyeSvg()}<span>${eyEsc(label)}</span></button>`;

// ---- working ------------------------------------------------------------------------------------------------------------------
function eyWait(id: string): void {
  if (typeof window === "undefined") return;
  window.clearTimeout(eyTimer.get(id)); eyTimer.set(id, window.setTimeout(() => eyHide(id), EYE_HIDES_AFTER_S * 1000));
}
function eySet(b: HTMLButtonElement, on: boolean): void {
  const id = b.dataset["eye"] ?? "", kind = b.dataset["eyeKind"] as EyKind, say = (on ? b.dataset["hide"] : b.dataset["show"]) ?? "";
  b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", say); b.title = say;
  const box = b.closest(".lo-eyebox");
  if (kind === "field") {
    const f = box?.querySelector("input"); if (!f) return;
    const had = document.activeElement === f, a = f.selectionStart, z = f.selectionEnd; f.type = on ? "text" : "password";
    // the browser may put the caret back at the start a moment later (seen on a slow machine), so the place is given once more, unless the person has moved on
    const keep = (): void => { try { f.setSelectionRange(a, z); } catch { /* this kind of box keeps no caret */ } };
    if (had) { keep(); requestAnimationFrame(() => { if (document.activeElement === f && f.selectionStart === 0 && f.selectionEnd === 0) keep(); }); }
  } else { const out = box?.querySelector("output"); if (out) out.textContent = on ? eyValue.get(id) ?? "" : out.dataset["dots"] ?? EYE_DOTS; }
  if (kind === "money") { const h = eyHidden(); if (on) h.delete(id.slice(6)); else h.add(id.slice(6)); keepValue(EYE_KEY, h.size ? JSON.stringify([...h].sort()) : null); return; }
  if (on) { eyOn.add(id); eyWait(id); } else { eyOn.delete(id); window.clearTimeout(eyTimer.get(id)); eyTimer.delete(id); }
}
const eyAll = (id: string): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>(".lo-eye[data-eye]")].filter((b) => b.dataset["eye"] === id);
function eyHide(id: string): void {
  eyOn.delete(id); window.clearTimeout(eyTimer.get(id)); eyTimer.delete(id);
  for (const b of eyAll(id)) if (b.classList.contains("on")) { if (b.dataset["eyeKind"] === "host") b.click(); else eySet(b, false); }
}
/** Hide everything that is showing, amounts excepted: when the person goes on, and when they leave the app. */
export function eyeHideAll(typedOnly = false): void {
  for (const id of new Set([...eyOn, ...eyTimer.keys()])) { if (typedOnly && !eyAll(id).some((b) => b.dataset["eyeKind"] === "field")) continue; eyHide(id); }
}
function wireEyes(): void {
  document.addEventListener("click", (e) => {
    const n = e.target as HTMLElement, b = n.closest?.<HTMLButtonElement>(".lo-eye[data-eye]");
    if (!b) { if (n.closest?.("button,[role=button],a[href]") && !n.closest(".lkb")) eyeHideAll(true); return; }   // Continue, Next, Save: what was typed is dots again (the device's own keyboard excepted)
    if (b.disabled) return;
    const id = b.dataset["eye"] ?? "", on = !b.classList.contains("on");
    if (b.dataset["eyeKind"] === "host") { if (on) eyWait(id); else { window.clearTimeout(eyTimer.get(id)); eyTimer.delete(id); } return; }   // the page draws it
    e.preventDefault(); eySet(b, on);
  }, true);
  // pressing the eye never takes the caret, the choice of text or the keyboard from the box
  for (const k of ["pointerdown", "mousedown"]) document.addEventListener(k, (e) => { if ((e.target as HTMLElement).closest?.(".lo-eye[data-eye-kind=field]")) e.preventDefault(); }, true);
  document.addEventListener("input", (e) => {
    const f = e.target as HTMLElement, b = f.closest?.(".lo-eyebox")?.querySelector<HTMLButtonElement>(".lo-eye"); if (!b) return;
    if (b.classList.contains("on")) eyWait(b.dataset["eye"] ?? "");   // thirty seconds without typing
    b.classList.add("look"); window.setTimeout(() => b.classList.remove("look"), 600);
  }, true);
  const caps = (e: KeyboardEvent): void => {
    const on = !!e.getModifierState?.("CapsLock"); if (on === eyCaps) return; eyCaps = on;
    document.querySelectorAll<HTMLElement>("[data-caps-for]").forEach((p) => { p.hidden = !on; });
  };
  document.addEventListener("keydown", caps, true); document.addEventListener("keyup", caps, true);
  document.addEventListener("visibilitychange", () => { if (document.hidden) eyeHideAll(); }); window.addEventListener("pagehide", () => eyeHideAll());
}
if (typeof document !== "undefined" && typeof window !== "undefined") wireEyes();
