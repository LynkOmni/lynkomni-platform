/** The page a person opens from the sign of a filmed place (LynkCCTV; shop.lynkomni.com/(username)/cctv): who films and why, asking for
 *  their own video or its removal, and the answer with their code. Rules and data: ts/src/camvisitor.ts. No account, no camera and no
 *  number of cameras is ever shown. Words live in web/cctv (prefix cv_v_); acts vz:…; typing and choices data-in vz:…. */
import type { CvSign, CvState, LiveVisitor } from "./camvisitor.js";
import { noticeHtml } from "./errorbox.js";

export interface VzLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; day: (at: number) => string; hour: (h: number) => string; span: (minutes: number) => string; btn: { primary: string; secondary: string } }
export const VZ_SPANS = [30, 60, 120, 240] as const, VZ_DAYS = 14;
export type VzAt = "sign" | "ask" | "code" | "type" | "answer" | "watch";
const vzEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export class VisitPage {
  at: VzAt = "sign"; kind: "see" | "remove" = "see"; code = ""; private f: Record<string, string> = {}; private places = new Set<string>(); private bad: { text: string; how: string; field: string } | null = null; private info = "";
  /** `midnight` is the start of today where the place is. */
  constructor(private readonly V: LiveVisitor, private readonly site: string, private readonly midnight: () => number, private readonly now: () => number, private readonly lang: () => string = () => "en") {}
  reset(): void { this.at = "sign"; this.code = ""; this.f = {}; this.places.clear(); this.bad = null; this.info = ""; }
  /** What the trail may keep of this page: where it is, never a code or what was typed. */
  where(): { at: VzAt; kind: "see" | "remove" } { return { at: this.at === "code" ? "answer" : this.at, kind: this.kind }; }
  goTo(x: { at: VzAt; kind: "see" | "remove" }): void { this.kind = x.kind; this.at = (x.at === "answer" || x.at === "watch") && !this.code ? "type" : x.at; this.bad = null; }
  /** Opens an answer whose code is known already. */
  open(code: string, at: VzAt): void { this.code = code; this.at = at; }
  /** Back: one step; false when the sign itself shows. */
  back(): boolean { if (this.at === "sign") return false; this.at = this.at === "watch" ? "answer" : "sign"; this.bad = null; return true; }

  html(l: VzLook): string {
    const { t } = l, s = this.V.sign(this.site), note = this.bad ? noticeHtml(t, { level: "error", text: t(this.bad.text), how: t(this.bad.how), ...(this.bad.field ? { field: this.bad.field } : {}) }) : this.info ? noticeHtml(t, { level: "info", text: t(this.info) }) : "";
    if (!s) return `<div class="vz"><h1>${vzEsc(t("cv_o_sign"))}</h1><p>${vzEsc(t("cv_o_ask"))}</p></div>`;
    const btn = (act: string, word: string, main = false): string => `<button type="button" class="${main ? l.btn.primary : l.btn.secondary}" data-act="vz:${act}">${vzEsc(t(word))}</button>`, body = this.at === "ask" ? this.askHtml(l, s, btn) : this.at === "code" ? this.codeHtml(l, btn) : this.at === "type" ? this.typeHtml(l, btn) : this.at === "answer" || this.at === "watch" ? this.answerHtml(l, btn) : this.signHtml(l, s, btn);
    return `<div class="vz" data-item="cctv_sign">${note}${body}</div>`;
  }
  private signHtml(l: VzLook, s: CvSign, btn: (a: string, w: string, m?: boolean) => string): string {
    const { t } = l, row = (word: string, x: string): string => `<div><dt>${vzEsc(t(word))}</dt><dd>${vzEsc(x)}</dd></div>`;
    return `<h1>${l.icon(s.films ? "product-cctv" : "product-gate")}<span>${vzEsc(t(s.films ? "cv_o_sign" : "sn_plates"))}</span></h1><dl class="vz-facts">${row(s.films ? "cv_v_who" : "sn_who", s.who)}${row("cv_v_why", s.why)}</dl>${s.films ? `<p>${vzEsc(t("cv_keeps", { n: s.keep_days }))}</p>${s.plates ? `<p>${vzEsc(t("sn_plates"))}</p>` : ""}` : `<p>${vzEsc(t("sn_gate_reads"))}</p><p class="vz-note">${vzEsc(t("cv_v_contact", { x: s.contact }))}</p>`}
      ${s.films ? `<div class="vz-acts">${btn("see", "cv_v_ask", true)}${btn("remove", "cv_v_remove")}${btn("type", "cv_v_have")}</div><p class="vz-note">${vzEsc(t("cv_v_contact", { x: s.contact }))}</p>` : ""}`;
  }
  private askHtml(l: VzLook, s: CvSign, btn: (a: string, w: string, m?: boolean) => string): string {
    const { t } = l, days = Math.min(VZ_DAYS, s.keep_days), pick = (k: string, id: string, word: string, opts: readonly (readonly [string, string])[]): string => { const v = (this.f[k] ??= opts[0]?.[0] ?? ""); return `<label class="vz-field" for="${id}"><span>${vzEsc(t(word))}</span><select id="${id}" data-in="vz:${k}">${opts.map(([a, b]) => `<option value="${a}"${a === v ? " selected" : ""}>${vzEsc(b)}</option>`).join("")}</select></label>`; };
    this.f["hour"] ??= String(Math.max(0, Math.floor((this.now() - this.midnight()) / 3600) - 1));
    return `<h1>${vzEsc(t(this.kind === "see" ? "cv_v_ask" : "cv_v_remove"))}</h1>${this.kind === "see" ? `<p>${vzEsc(t("cv_v_rule"))}</p>` : ""}
      <fieldset class="vz-field"><legend>${vzEsc(t("cv_v_where"))}</legend><div class="vz-places">${s.places.map((p) => `<label><input type="checkbox" data-act="vz:place:${vzEsc(p.id)}"${this.places.has(p.id) ? " checked" : ""}><span>${vzEsc(p.name)}</span></label>`).join("")}</div></fieldset>
      <div class="vz-when">${pick("day", "vzDay", "cv_v_day", Array.from({ length: days }, (_, i) => [String(i), l.day(this.midnight() - i * 86_400)] as const))}${pick("hour", "vzHour", "cv_v_time", Array.from({ length: 24 }, (_, i) => [String(i), l.hour(i)] as const))}${pick("span", "vzSpan", "cv_v_long", VZ_SPANS.map((m) => [String(m), l.span(m)] as const))}</div>
      <label class="vz-field" for="vzWear"><span>${vzEsc(t("cv_v_wear"))}</span><textarea id="vzWear" rows="2" maxlength="300" data-in="vz:wear" data-draft="vzwear" placeholder="${vzEsc(t("cv_v_wear_eg"))}">${vzEsc(this.f["wear"] ?? "")}</textarea></label><p class="vz-note">${vzEsc(t("cv_v_wear_why"))}</p><div class="vz-acts">${btn("send", "cv_v_send", true)}</div>`;
  }
  private codeHtml(l: VzLook, btn: (a: string, w: string, m?: boolean) => string): string {
    const { t } = l; return `<h1>${vzEsc(t("cv_v_sent", { date: l.day(this.V.look(this.code)?.due ?? this.now()) }))}</h1><p>${vzEsc(t("cv_v_code"))}</p><output class="vz-code" dir="ltr">${vzEsc(this.code.replace(/(.{4})(?=.)/g, "$1 "))}</output><p>${vzEsc(t("cv_v_code_how"))}</p><div class="vz-acts">${btn("wrote", "cv_v_wrote", true)}</div>`;
  }
  private typeHtml(l: VzLook, btn: (a: string, w: string, m?: boolean) => string): string {
    const { t } = l; return `<h1>${vzEsc(t("cv_v_have"))}</h1><label class="vz-field" for="vzCode"><span>${vzEsc(t("cv_v_code"))}</span><input id="vzCode" dir="ltr" data-in="vz:code" data-sensitive autocomplete="off" autocapitalize="characters" spellcheck="false" value="${vzEsc(this.f["code"] ?? "")}"></label><div class="vz-acts">${btn("look", "cv_v_look", true)}</div>`;
  }
  private answerHtml(l: VzLook, btn: (a: string, w: string, m?: boolean) => string): string {
    const { t } = l, a: CvState | null = this.V.look(this.code); if (!a) return this.typeHtml(l, btn);
    if (this.at === "watch") return `<h1>${vzEsc(t("cv_v_watch"))}</h1><div class="vz-film" role="img" aria-label="${vzEsc(t("cv_v_film"))}">${["", "me", "", ""].map((c) => `<i class="${c}"></i>`).join("")}</div><p>${vzEsc(t("cv_v_film"))}</p><p class="vz-note">${vzEsc(t("cv_v_until", { date: l.day(a.until) }))}</p>`;
    if (a.state === "asked") return `<h1>${vzEsc(t("cv_v_waiting", { date: l.day(a.due) }))}</h1><div class="vz-acts">${btn("takeback", "cv_v_back")}</div>`; if (a.state === "taken_back") return `<h1>${vzEsc(t("cv_v_taken"))}</h1><p>${vzEsc(t("cv_v_taken_how"))}</p>`;
    return `<h1>${vzEsc(t("cv_v_said"))}</h1><blockquote class="vz-said" dir="auto">${vzEsc(a.answer)}</blockquote>${a.left ? `<p>${vzEsc(t("cv_v_left"))}</p>` : ""}${a.video ? `<p>${vzEsc(t("cv_v_rule"))}</p><p class="vz-note">${vzEsc(t("cv_v_until", { date: l.day(a.until) }))}</p><div class="vz-acts">${btn("watch", "cv_v_watch", true)}</div>` : a.until ? `<p>${vzEsc(t("cv_v_over"))}</p>` : ""}`;
  }

  act(a: string): boolean {
    if (!a.startsWith("vz:")) return false; const [, k = "", v = ""] = a.split(":"); this.bad = null; this.info = "";
    if (k === "see" || k === "remove") { this.kind = k; this.at = "ask"; } else if (k === "type") this.at = "type"; else if (k === "wrote") { this.at = "answer"; }
    else if (k === "place") { if (!this.places.delete(v)) this.places.add(v); }
    else if (k === "send") {
      const start = this.midnight() - Number(this.f["day"] ?? 0) * 86_400 + Number(this.f["hour"] ?? 0) * 3600, r = this.V.ask(this.site, { kind: this.kind, places: [...this.places], start, end: start + Number(this.f["span"] ?? 30) * 60, wear: this.f["wear"] ?? "", lang: this.lang() });
      if (r.ok) { this.code = r.code!; this.at = "code"; this.f = {}; this.places.clear(); }
      else this.bad = r.why === "wear" ? { text: "cv_v_e_wear", how: "cv_v_wear_why", field: "vzWear" } : r.why === "no_camera" ? { text: "cv_v_e_place", how: "cv_v_where", field: "" } : r.why === "deleted" ? { text: "cv_v_e_deleted", how: "cv_no_video_how", field: "vzDay" } : { text: "cv_v_e_time", how: "cv_no_video_how", field: "vzHour" };
    } else if (k === "look") { const c = this.f["code"] ?? ""; if (this.V.look(c)) { this.code = c; this.f["code"] = ""; this.at = "answer"; } else this.bad = { text: "cv_v_e_code", how: "fd_type_again", field: "vzCode" }; }
    else if (k === "takeback") this.V.takeBack(this.code); else if (k === "watch") { if (this.V.watch(this.code).ok) this.at = "watch"; } else return false;
    return true;
  }
  /** True when the page must be drawn again. */
  input(k: string, v: string): boolean { if (!k.startsWith("vz:")) return false; this.f[k.slice(3)] = v; return false; }
}
