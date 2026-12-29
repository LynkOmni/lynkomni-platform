/** READY TO SEND (the owner, 29 December 2026: "all mandatory conditions must be fulfilled with alerts, warning, errors, attention given
 *  and what to do"): the one gate in front of every Send, Save and Submit. A form is any part with data-form; what must be filled in or
 *  chosen carries data-must (with data-must-if="other=value" when it depends on another answer, data-must-say for its own words); the
 *  button carries data-send. The button can always be pressed: with something missing nothing is sent, every missing field says so at
 *  its place with what to do, the list stands above the button and the cursor goes to the first. A second press of the same button
 *  within a moment is not a second sending. The service's own rules and the cloud check again. Messages are drawn only by errorbox.ts.
 *  Words: web/fields (prefix fd_must). Styles: web/shell/sendcheck.css. */
import { noticeHtml, summaryHtml } from "./errorbox.js";

type SfT = (key: string, vars?: Record<string, string | number>) => string;
export type SfKind = "type" | "choose" | "tick" | "file";
export interface SfField { id: string; label: string; kind: SfKind; empty: boolean; /** false: it does not apply now. */ applies: boolean; say?: string }
export interface SfMissing { id: string; label: string; text: string }
export const SEND_AGAIN_MS = 800;
const SF_WORD: Record<SfKind, string> = { type: "fd_must_type", choose: "fd_must_choose", tick: "fd_must_tick", file: "fd_must_file" };
/** What still stands between this form and sending it, in the order of the form. */
export const sendMissing = (t: SfT, fields: readonly SfField[]): SfMissing[] => fields.filter((f) => f.applies && f.empty).map((f) => ({ id: f.id, label: f.label, text: f.say ?? t(SF_WORD[f.kind]) }));
/** The list above the button: each line names its field and what to do, and takes the person there. */
export const sendListHtml = (t: SfT, missing: readonly SfMissing[]): string => summaryHtml(t, missing.map((m) => ({ field: m.id, text: `${m.label}: ${m.text}` })));

type SfBox = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const sfBox = (e: Element): e is SfBox => e.matches("input,select,textarea");
const sfEmpty = (e: Element): boolean => { if (!sfBox(e)) return !e.querySelector("input:checked,[aria-checked=true],[aria-pressed=true],[aria-selected=true]"); if (e instanceof HTMLInputElement && (e.type === "checkbox" || e.type === "radio")) return !e.checked; return !e.value.trim(); };
const sfKind = (e: Element): SfKind => (!sfBox(e) || e instanceof HTMLSelectElement || (e as HTMLInputElement).type === "radio" ? "choose" : (e as HTMLInputElement).type === "checkbox" ? "tick" : (e as HTMLInputElement).type === "file" ? "file" : "type");
function sfLabel(e: HTMLElement, root: ParentNode): string {
  const l = e.id ? [...root.querySelectorAll("label")].find((x) => x.htmlFor === e.id) : undefined, from = l ?? e.closest("label") ?? e.querySelector("legend"), own = from?.querySelector(":scope > span") ?? from, copy = own?.cloneNode(true) as Element | undefined;
  copy?.querySelectorAll(".sf-req,.nm-tip,small,select,input").forEach((x) => x.remove()); return (copy?.textContent ?? e.getAttribute("aria-label") ?? "").replace(/\s+/g, " ").trim().replace(/[:*]$/, "");
}
function sfApplies(e: HTMLElement, form: ParentNode): boolean {
  if ((e as SfBox).disabled || e.closest("[hidden]")) return false; const on = e.dataset["mustIf"]; if (!on) return true;
  const [id = "", want = ""] = on.split("="), other = form.querySelector<HTMLInputElement>(`#${CSS.escape(id)}`); return !!other && (other.type === "checkbox" ? String(other.checked) : other.value) === want;
}
let sfN = 0;
export function sendFields(form: ParentNode): SfField[] {
  return [...form.querySelectorAll<HTMLElement>("[data-must]")].map((e) => { if (!e.id) e.id = `sf-${++sfN}`; const say = e.dataset["mustSay"]; return { id: e.id, label: sfLabel(e, form), kind: sfKind(e), empty: sfEmpty(e), applies: sfApplies(e, form), ...(say ? { say } : {}) }; });
}
const sfAt = (id: string): HTMLElement | null => document.getElementById(`${id}-must`);
function sfClear(form: Element): void { form.querySelectorAll(".sf-note,.sf-list").forEach((x) => x.remove()); form.querySelectorAll("[data-sf-marked]").forEach((x) => { x.removeAttribute("data-sf-marked"); x.removeAttribute("aria-invalid"); }); }
/** Says before anybody starts which fields are required, in words, beside each label. Called after every draw. */
export function sendMarks(root: ParentNode, t: SfT): void {
  for (const e of root.querySelectorAll<HTMLElement>("[data-form] [data-must]")) {
    const l = (e.id ? [...root.querySelectorAll("label")].find((x) => x.htmlFor === e.id) : undefined) ?? e.closest("label") ?? e.querySelector("legend"); if (!l || l.querySelector(".sf-req")) continue;
    const s = document.createElement("span"); s.className = "sf-req"; s.textContent = t("fd_must"); (l.querySelector(":scope > span") ?? l).append(" ", s); if (sfBox(e)) e.setAttribute("aria-required", "true");
  }
}
/** Once per page. */
export function wireSends(root: HTMLElement | Document, t: () => SfT): void {
  let last = "", at = 0;
  root.addEventListener("click", (ev) => {
    const b = (ev.target as Element | null)?.closest?.<HTMLElement>("[data-send]"), form = b?.closest("[data-form]"); if (!b || !form) return;
    const stop = (): void => { ev.preventDefault(); ev.stopImmediatePropagation(); }, missing = sendMissing(t(), sendFields(form)); sfClear(form);
    if (missing.length) {
      stop(); for (const m of missing) { const f = document.getElementById(m.id)!; f.setAttribute("aria-invalid", "true"); f.setAttribute("data-sf-marked", ""); (f.closest("label,.lo-eyebox,.lf-phone") ?? f).insertAdjacentHTML("afterend", noticeHtml(t(), { level: "error", id: `${m.id}-must`, text: m.label, how: m.text, cls: "sf-note" })); }
      (b.parentElement ?? b).insertAdjacentHTML("beforebegin", `<div class="sf-list">${sendListHtml(t(), missing)}</div>`);
      const first = document.getElementById(missing[0]!.id)!; (sfBox(first) ? first : first.querySelector<HTMLElement>("input,button,[tabindex]") ?? first).focus(); return;
    }
    const key = b.dataset["act"] ?? b.id, now = Date.now(); if (key && key === last && now - at < SEND_AGAIN_MS) { stop(); return; } last = key; at = now;
  }, true);
  const mended = (ev: Event): void => {
    const e = (ev.target as Element | null)?.closest?.<HTMLElement>("[data-sf-marked]"); if (!e || sfEmpty(e)) return; const form = e.closest("[data-form]");
    e.removeAttribute("data-sf-marked"); e.removeAttribute("aria-invalid"); sfAt(e.id)?.remove(); const list = form?.querySelector(".sf-list"); if (!form || !list) return;
    const left = sendMissing(t(), sendFields(form)); if (left.length) list.innerHTML = sendListHtml(t(), left); else list.remove();
  };
  root.addEventListener("input", mended, true); root.addEventListener("change", mended, true);
}
