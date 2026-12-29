/** LynkCheck's scanner (CHECK UPDATE, blueprint 117.5, 117.8 and 117.10): one answer card for every check code, drawn only here, and the
 *  scanner staff use at a till or a gate. A code is checked on the device by its signature (ts/src/checkcode.ts), so it works with no
 *  internet and says how old its news is. A name is never shown: whoever holds the paper types it and is told whether it matches. An answer
 *  is always in words, never by colour alone, and never an accusation. Words live in web/check (prefix kc_). */
import { CHECK_CODES } from "./checkcode.generated.js";
import { CcKeeper, ccTidy } from "./checkcode.js";
import type { CcAnswer, CcNews } from "./checkcode.js";
import { CHECK_SAMPLES } from "./checksamples.generated.js";
import { checkOutcome } from "./checks.js";
import { noticeHtml } from "./errorbox.js";
import { formatMoney } from "./pos.js";

export interface ScanCamera { state: "off" | "on" | "none"; video: string; toggle: () => void }
export interface ScanLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; now: () => number; day: (seconds: number) => string; online: () => boolean; lang: () => string; redraw: () => void;
  /** The host's camera, opened only through LynkOmni's own question first; without it people type the code. */ camera?: () => ScanCamera;
  /** Large words come with a tone and a vibration where the host has them switched on. */ signal?: (good: boolean) => void }
const kcEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The reader's language for dates and amounts; a test language falls back to English. */
const kcLang = (l: ScanLook): string => { try { return Intl.getCanonicalLocales(l.lang())[0] ?? "en"; } catch { return "en"; } };
const KC_ICON: Record<string, string> = { passed: "ui-check", not_passed: "ui-close", please_check: "ui-user", waiting: "ui-sync" };
const KC_WHAT: Record<string, string> = { receipt: "of_doc_receipt", invoice: "of_doc_invoice", quote: "of_doc_quote", credit_note: "of_doc_credit_note", statement: "pa_did_statement", payslip: "kc_w_payslip", certificate: "kc_w_certificate", result: "fa_col_result", lease: "fa_col_lease", contract: "gl_dim_contract", proof_of_exchange: "kc_w_exchange", proof_of_attendance: "kc_w_attendance", file: "of_send_file", ticket: "kc_w_ticket", label: "kc_w_label" };
const KC_FACT: Record<string, string> = { number: "of_ftype_number", total: "acl_col_total", day: "of_col_date", until: "wf_col_valid_until", title: "sc_f_title", batch: "kc_f_batch", serial: "wh_f_serial", seat: "kc_f_seat", zone: "wh_f_zone" };
/** Results that say what to do next. The good ones need nothing more. */
const KC_HOW = new Set(["replaced", "cancelled", "expired", "not_real", "not_found", "needs_internet", "used", "wrong_place", "wrong_day", "scanned_too_often", "recalled"]);

/** A calendar day in the reader's own way of writing it; anything else stays as it is. */
const kcDate = (l: ScanLook, v: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? new Intl.DateTimeFormat(kcLang(l), { dateStyle: "medium", timeZone: "UTC" }).format(Date.parse(v)) : v);
/** One answer, the same on every page and device. */
export function ckAnswerHtml(l: ScanLook, a: CcAnswer): string {
  const { t } = l, p = a.code, who = p?.name ?? "", isName = a.native === "altered" && a.differs.includes("name");
  const how = KC_HOW.has(a.native) ? t(`kc_h_${a.native}`, { name: who, place: p?.place ?? "", day: kcDate(l, p?.day ?? "") }) : "";
  const facts = p ? Object.entries(p.facts ?? {}).filter(([k]) => KC_FACT[k] && (k !== "total" || typeof p.facts?.["currency"] === "string")).map(([k, v]) => [t(KC_FACT[k]!), k === "total" ? formatMoney(Number(v), String(p.facts!["currency"]), kcLang(l)) : kcDate(l, String(v))] as const) : [];
  const used = a.native === "used" && a.news.used ? `<p>${kcEsc(t("kc_first", { place: a.news.used.where ?? a.news.used.device, time: new Intl.DateTimeFormat(kcLang(l), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(a.news.used.at * 1000) }))}</p>` : "";
  const news = a.news_days !== null && a.native !== "needs_internet" ? `<p class="note">${kcEsc(t("kc_news", { n: a.news_days }))}${a.stale ? ` ${kcEsc(t("kc_stale"))}` : ""}</p>` : "";
  return `<div class="kc-answer" data-result="${a.result}" role="status">${l.icon(KC_ICON[a.result]!)}<strong>${kcEsc(t(isName ? "kc_other" : `kc_r_${a.native}`))}</strong>${how ? `<p>${kcEsc(how)}</p>` : ""}${used}</div>
    ${p ? `<dl class="kc-facts"><div><dt>${kcEsc(t("of_col_what"))}</dt><dd>${kcEsc(t(KC_WHAT[p.what] ?? "of_col_what"))}</dd></div><div><dt>${kcEsc(t("acl_f_from"))}</dt><dd><bdi>${kcEsc(who)}</bdi></dd></div>${facts.map(([k, v]) => `<div><dt>${kcEsc(k)}</dt><dd><bdi>${kcEsc(v)}</bdi></dd></div>`).join("")}<div><dt>${kcEsc(t("kc_on"))}</dt><dd>${kcEsc(kcDate(l, l.day(p.at)))}</dd></div></dl>${facts.length && a.result === "passed" ? `<p class="note">${kcEsc(t("kc_compare"))}</p>` : ""}` : ""}${news}`;
}

const KC_PLACES = ["Gate 1", "Gate 2", "Gate 3", "Gate 4"] as const;   // a business's own names, never translated
export class CkScan {
  answer: CcAnswer | null = null; mode: "check" | "gate" = "check"; place: string = KC_PLACES[0]; count = { yes: 0, no: 0 }; private code = ""; private name = ""; private text = ""; private bad = false; private run = 0;
  private readonly K: CcKeeper;
  /** `prefix`: the host's own for data-act and data-in; `gates`: false on a public page, where nobody is let in. */
  constructor(readonly l: ScanLook, private readonly S = CHECK_SAMPLES, private readonly prefix = "of:kd:scan:", private readonly gates = true) { this.K = new CcKeeper("this-device", S.roots, l.now() - 2 * 86400); }
  /** With the internet the device first hears what changed; without it, it goes by what it last heard. */
  private hear(): void { if (this.l.online()) { this.K.hear(1, this.S.rows.filter((r) => Object.keys(r.news).length).map((r) => ({ code: r.code, news: r.news as CcNews })), this.l.now(), this.S.newer); const n = this.K.waiting().length; if (n) this.K.sent(n); } }
  /** What the camera read, or what a person typed. A typed code has no signature, so it is looked up and needs the internet. */
  async read(text: string): Promise<void> {
    const n = ++this.run, short = ccTidy(text), on = this.l.online(); this.hear(); this.bad = false;
    const token = short ? (on ? this.S.rows.find((r) => r.code === short)?.token : undefined) : text;
    const say = (native: string): CcAnswer => { const x = checkOutcome("document.code", native); return { result: x.result, native, person_decides: x.person_decides, code: null, news: {}, differs: [], news_days: null, stale: false }; };
    const a = !token ? say(on ? "not_found" : "needs_internet") : this.mode === "gate" ? await this.K.use(token, this.place, this.l.now(), this.l.day(this.l.now())) : await this.K.check(token, this.l.now(), { today: this.l.day(this.l.now()) });
    if (n !== this.run) return;   // a newer scan has taken its place
    this.text = token ?? ""; this.name = ""; this.answer = on ? { ...a, news_days: null, stale: false } : a;
    if (this.mode === "gate") { if (a.result === "passed") this.count.yes++; else this.count.no++; this.hear(); }
    this.l.signal?.(a.result === "passed"); this.l.redraw();
  }
  private async compare(): Promise<void> { const n = ++this.run, a = await this.K.check(this.text, this.l.now(), { seen: { name: this.name } }); if (n !== this.run) return; this.answer = { ...(this.l.online() ? { ...a, news_days: null, stale: false } : a), native: a.native === "real" ? "name_same" : a.native }; this.l.redraw(); }
  private b(act: string, word: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="${this.prefix}${kcEsc(act)}"${more}>${kcEsc(this.l.t(word))}</button>`; }
  html(): string {
    const { t } = this.l, a = this.answer, cam = this.l.camera?.(), wait = this.K.waiting().length;
    const modes = !this.gates ? "" : `<div class="pk-chips" role="group" aria-label="${kcEsc(t("of_page_ck_scan"))}">${(["check", "gate"] as const).map((m) => `<button type="button" class="pk-chip" data-act="${this.prefix}mode:${m}" aria-pressed="${this.mode === m}">${kcEsc(t(m === "check" ? "kc_check" : "kc_gate"))}</button>`).join("")}</div>`;
    const gate = this.mode === "gate" ? `<div class="acl-form"><label class="of-field" for="kcPlace"><span>${kcEsc(t("wh_col_where"))}</span><select id="kcPlace" data-in="${this.prefix}place">${KC_PLACES.map((p) => `<option${p === this.place ? " selected" : ""}>${p}</option>`).join("")}</select></label></div><p class="note" role="status">${kcEsc(t("kc_count", this.count))}${wait ? ` ${kcEsc(t("kc_wait", { n: wait }))}` : ""}</p>` : "";
    const named = a?.code?.holder && a.result !== "waiting" ? `<div class="acl-form"><label class="of-field" for="kcName"><span>${kcEsc(t("kc_name"))}</span><input id="kcName" data-in="${this.prefix}name" data-sensitive autocomplete="off" value="${kcEsc(this.name)}" placeholder="${kcEsc(t("of_grid_eg", { x: "Ana K." }))}"></label></div><div class="acl-acts">${this.b("compare", "of_col_check")}</div>` : "";
    const camera = cam ? `${cam.state === "on" ? `<div class="kc-cam"><video id="${cam.video}" muted playsinline aria-label="${kcEsc(t("pn_camera_on"))}"></video></div>` : ""}<div class="acl-acts">${this.b("camera", cam.state === "on" ? "pn_stop_camera" : "pn_open_camera", a ? "secondary" : "primary")}</div>${cam.state === "none" ? noticeHtml(t, { level: "info", text: t("pm_in_scan_or_type") }) : ""}` : "";
    const typed = `<div class="acl-form"><label class="of-field" for="kcCode"><span>${kcEsc(t("kc_code"))}</span><input id="kcCode" data-in="${this.prefix}code" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${kcEsc(this.code)}" placeholder="AB23-CD45-EF67"${this.bad ? ' aria-invalid="true" aria-describedby="kcCode-msg"' : ""}></label></div>${this.bad ? noticeHtml(t, { level: "error", text: t("kc_r_not_found"), how: t("kc_h_not_found"), field: "kcCode" }) : ""}<div class="acl-acts">${this.b("go", "of_col_check", cam ? "secondary" : "primary", " data-wait")}</div>`;
    const list = this.S.rows.map((r) => ({ r, what: this.what(r.token) })), tries = `<details class="kc-try"${a ? "" : " open"}><summary>${kcEsc(t("kc_sample"))}</summary><div class="kc-samples" data-order="fixed" data-why="most_used">${list.map(({ r, what }) => `<button type="button" class="secondary" data-act="${this.prefix}try:${r.id}"><span class="kc-one"><span>${kcEsc(t(KC_WHAT[what] ?? "of_col_what"))}</span><bdi dir="ltr">${r.code}</bdi></span></button>`).join("")}</div></details>`;
    return `${modes}${gate}<section class="of-form kc" data-item="scan">${a ? `${this.shown(a)}${named}<div class="acl-acts">${this.b("next", "kc_next", "primary")}</div>` : ""}${camera}${typed}</section>${tries}`;
  }
  private shown(a: CcAnswer): string { return a.native === "name_same" ? ckAnswerHtml(this.l, { ...a, native: "real" }).replace(kcEsc(this.l.t("kc_r_real")), () => kcEsc(this.l.t("kc_same"))) : ckAnswerHtml(this.l, a); }
  private what(token: string): string { try { return (JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split(".")[0]!.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))) as { what: string }).what; } catch { return ""; } }
  act(a: string): void {
    const [k, v = ""] = a.split(":");
    if (k === "mode") { this.mode = v === "gate" ? "gate" : "check"; this.answer = null; }
    else if (k === "go") { if (!this.code.trim()) this.bad = true; else if (!ccTidy(this.code) && this.code.split("#").pop()!.split(".").length < 2) this.bad = true; else { const c = this.code; this.code = ""; void this.read(c); } }
    else if (k === "try") { const r = this.S.rows.find((x) => x.id === v); if (r) void this.read(r.token); }
    else if (k === "next") { this.answer = null; this.name = ""; if (this.l.camera && this.l.camera().state === "off" && this.mode === "gate") this.l.camera().toggle(); }
    else if (k === "camera") this.l.camera?.().toggle();
    else if (k === "compare" && this.name.trim()) void this.compare();
  }
  input(k: string, v: string): void { if (k === "code") { this.code = v; this.bad = false; } else if (k === "name") this.name = v; else if (k === "place" && (KC_PLACES as readonly string[]).includes(v)) { this.place = v; this.answer = null; } }
  reset(): void { this.answer = null; this.code = this.name = ""; this.bad = false; }
}
/** The big screen in a hall or a shop: the business's own check page as a code to scan, and the last answer given at the counter in
 *  large words. Only the answer shows there: never a figure, a code or anyone's name. */
export function ckBoardHtml(l: Pick<ScanLook, "t" | "icon">, qr: string, address: string, native: string | null): string {
  const r = native ? checkOutcome("document.code", native).result : null;
  return `<div class="kc-board"><div class="kc-qr">${qr}</div><div class="kc-words"><h2>${kcEsc(l.t("kc_board"))}</h2><p>${kcEsc(l.t("kc_board_sub"))}</p><p><bdi dir="ltr">${kcEsc(address)}</bdi></p>${r ? `<div class="kc-answer" data-result="${r}" role="status">${l.icon(KC_ICON[r]!)}<strong>${kcEsc(l.t(`kc_r_${native!}`))}</strong></div>` : ""}</div></div>`;
}
/** A code's page address, for a QR on a paper. */
export const ckAddress = (token: string): string => `${CHECK_CODES.page}#${token}`;
