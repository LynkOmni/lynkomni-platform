/** Changing a customer's name at a shop or agent point (REAL NAME UPDATE, blueprint 103.9; build section 9), the staff side; the rules and the
 *  record are services/name_help.py. The staff member types the code from the customer's own phone, sees only what everyone sees, and types the
 *  new name. Nothing changes before the customer says yes on their phone; a legal name then waits for the licensed partner's ID check.
 *  Online only, and nothing typed here stays on the device once the screen is left. */
import { noticeHtml } from "./errorbox.js";

type NhT = (k: string, v?: Record<string, string | number>) => string;
export type NhState = "asked" | "done" | "sent" | "refused" | "over";
export interface NhDoor {
  /** The code: what others see of the customer, or why not ("code", or the minutes to wait after too many wrong ones). */
  open: (code: string) => { shown: string; username: string } | "code" | number;
  /** False when the cloud says this name cannot be used. */
  propose: (kind: "legal" | "shown", name: string) => boolean;
}
export class NameHelpDesk {
  step: "code" | "name" | NhState = "code"; code = ""; name = ""; kind: "legal" | "shown" = "legal"; who: { shown: string; username: string } | null = null; bad: "" | "code" | "name" | number = "";
  constructor(private readonly o: { t: NhT; esc: (s: string) => string; icon: (id: string) => string; online: () => boolean; door: NhDoor }) {}
  reset(): void { this.step = "code"; this.code = this.name = ""; this.kind = "legal"; this.who = null; this.bad = ""; }
  input(field: string, value: string): void { if (field === "code") this.code = value; if (field === "name") this.name = value; }
  act(a: string): void {
    const [k = "", v = ""] = a.split(":");
    if (k === "again") this.reset();
    if (k === "kind" && this.step === "name") { this.kind = v === "shown" ? "shown" : "legal"; this.bad = ""; }
    if (!this.o.online()) return;                                              // nothing here is ever queued
    if (k === "code" && this.step === "code") {
      const got = this.o.door.open(this.code.replace(/\s/g, "").toUpperCase());
      if (typeof got === "object") { this.who = got; this.step = "name"; this.bad = ""; } else { this.bad = got; this.code = ""; }
    }
    if (k === "ask" && this.step === "name") {
      const name = this.name.trim().replace(/\s+/g, " ");
      if (name.length > 1 && name.length <= 100 && this.o.door.propose(this.kind, name)) { this.step = "asked"; this.bad = ""; } else this.bad = "name";
    }
  }
  /** The cloud's word on what the customer answered; anything that comes when nobody was asked changes nothing. */
  heard(x: Exclude<NhState, "asked">): boolean { if (this.step !== "asked") return false; this.step = x; this.name = ""; return true; }
  html(): string {
    const { t, esc } = this.o, wrong = (text: string): string => noticeHtml(t, { level: "error", text, how: t("fd_check_retry") });
    const off = this.o.online() ? "" : noticeHtml(t, { level: "warning", text: t("online_only"), how: t("fd_go_online") }), go = (label: string, act: string): string => `<div class="foot"><button type="button" class="primary" data-send data-act="${act}"${off ? ' disabled data-why="shown"' : ""}>${esc(label)}</button></div>`;
    if (this.step === "code") return `<div class="nh" data-form>${off}${this.bad === "" ? "" : wrong(typeof this.bad === "number" ? t("nh_wait", { n: this.bad }) : t("nh_bad_code"))}<label class="nh-f" for="nhCode"><span>${esc(t("nh_code"))}</span><input id="nhCode" data-must data-in="nh:code" data-sensitive value="${esc(this.code)}" autocomplete="off" autocapitalize="characters" maxlength="9" dir="ltr" placeholder="• • • • • •"></label><p class="hint">${esc(t("nh_code_how"))}</p>${go(t("next"), "nh:code")}</div>`;
    const who = this.who ? `<p class="nh-who"><strong dir="auto">${esc(this.who.shown)}</strong> <span dir="ltr">@${esc(this.who.username)}</span></p>` : "";
    if (this.step === "name") return `<div class="nh" data-form>${off}${who}<div class="nh-kind" role="group" aria-label="${esc(t("nh_which"))}"><span>${esc(t("nh_which"))}</span>${(["legal", "shown"] as const).map((k) => `<button type="button" class="ghost" data-act="nh:kind:${k}" aria-pressed="${this.kind === k}">${esc(t(`nh_k_${k}`))}</button>`).join("")}</div>
      ${this.bad === "name" ? wrong(t("nh_bad_name")) : ""}<label class="nh-f" for="nhName"><span>${esc(t("nh_new"))}</span><input id="nhName" data-must data-in="nh:name" data-sensitive value="${esc(this.name)}" autocomplete="off" dir="auto" maxlength="100" placeholder="${esc(t("nh_name_hint"))}"></label>${go(t("nh_ask"), "nh:ask")}</div>`;
    const good = this.step === "done" || this.step === "sent", text = esc(t(`nh_${this.step}`));
    return `<div class="nh">${who}<p class="nh-state" role="status">${this.o.icon(good ? "ui-check" : this.step === "asked" ? "ui-user" : "ui-info")}<span>${text}</span></p>${this.step === "asked" ? "" : `<div class="foot"><button type="button" class="primary" data-act="nh:again">${esc(t("nh_title"))}</button></div>`}</div>`;
  }
}
