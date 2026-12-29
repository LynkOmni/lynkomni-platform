/** Is it real, on a shared screen (build section 13, row 117.16): a person holds a code up to the device's reader or types a link, an email
 *  address, a message or a LynkOmni code, and the device says what it is, by the same rules as lynkomni.com/verify (ts/src/verify.ts, the
 *  one check engine). It works without internet, keeps nothing, sends nothing and never opens what was checked. */
import { verifyText } from "./verify.js";
import type { VfFound } from "./verify.js";
import { noticeHtml } from "./errorbox.js";

export const RH_MAX = 512;
const RH_ICON: Record<string, string> = { passed: "ui-check", not_passed: "ui-warning", please_check: "ui-info", waiting: "ui-clock" };
export interface RhLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; /** the device has a reader */ scanner: boolean }
export class RealHere {
  typed = ""; found: VfFound[] | null = null;
  clear(): void { this.typed = ""; this.found = null; }
  look(raw: string): void { const s = raw.normalize("NFKC").trim().slice(0, RH_MAX); if (!s) return; this.found = verifyText(s); this.typed = this.found.length ? "" : s; }
  act(a: string): boolean { if (!a.startsWith("rh:")) return false; if (a === "rh:go") this.look(this.typed); else if (a === "rh:again") this.clear(); return true; }
  input(k: string, v: string): boolean { if (k !== "rh:n") return false; this.typed = v.slice(0, RH_MAX); return true; }
  html(L: RhLook): string {
    const { t, esc } = L, btn = (a: string, w: string, cls: string): string => `<button type="button" class="${cls}" data-act="${a}">${esc(w)}</button>`;
    if (this.found?.length) return `<div class="th"><ul class="rh-list" role="status" data-order="fixed" data-why="safety">${this.found.map((f) => `<li data-result="${f.result}"><p class="rh-r">${L.icon(RH_ICON[f.result] ?? "ui-info")}<strong>${esc(t(`rh_r_${f.result}`))}</strong></p><p>${esc(t(`rh_${f.native}`))}</p><p class="sub"><bdi dir="ltr">${esc(f.what)}</bdi></p></li>`).join("")}</ul><p class="sub">${esc(t("rh_private"))}</p>${btn("rh:again", t("rh_another"), "ghost")}</div>`;
    return `<div class="th">${L.scanner ? `<p class="th-how">${L.icon("ui-qr")}<span>${esc(t("rh_how"))}</span></p>` : ""}<label class="fld" for="rh-n"><span>${esc(t("rh_box"))}</span><input id="rh-n" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" dir="auto" data-in="rh:n" aria-label="${esc(t("rh_box"))}" placeholder="lynkomni.com/pricing" value="${esc(this.typed)}"></label>${this.found ? noticeHtml(t, { level: "error", field: "rh-n", text: t("rh_none"), how: t("rh_none_how") }) : ""}${btn("rh:go", t("rh_go"), "primary")}<p class="sub">${esc(t("rh_private"))}</p></div>`;
  }
}
