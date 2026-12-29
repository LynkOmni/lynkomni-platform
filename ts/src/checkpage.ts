/** What anyone sees of a business's checks (CHECK UPDATE, blueprint 117.7 and 117.8): its check page at shop.lynkomni.com/(username)/check, the
 *  list of checked issuers at /explore/issuers and the business's own choice of what shows, drawn only here from ts/src/checktrustlive.ts and the
 *  scanner's one answer card (ts/src/scanview.ts). A mark always says what was checked and until when, never a bare tick, a number or a
 *  person, and nothing here is a score. Words live in web/check (prefix kt_). */
import type { KdRole, KdSaid } from "./checklive.js";
import { sniffType } from "./drivers.js";
import { noticeHtml } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import type { CkScan } from "./scanview.js";
import { KT_KINDS, ktFind, LiveCheckTrust } from "./checktrustlive.js";
import type { KtIssuer, KtMark, KtPage } from "./checktrustlive.js";

export interface KtLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; date: (iso: string) => string; prefix: string; btn: { primary: string; secondary: string } }
const ktEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ktBtn = (l: KtLook, act: string, word: string, main = false): string => `<button type="button" class="${main ? l.btn.primary : l.btn.secondary}" data-act="${l.prefix}${ktEsc(act)}">${ktEsc(l.t(word))}</button>`;
const ktMark = (l: KtLook, m: KtMark): string => `<li>${l.icon("ui-check")}<span><strong>${ktEsc(l.t(`mc_s_${m.what}`))}</strong><span class="kt-when">${ktEsc(l.t("kt_when", { day: l.date(m.checked), until: l.date(m.until) }))}</span></span></li>`;
const ktMarks = (l: KtLook, p: KtPage): string => p.marks.length || p.issuer
  ? `<ul class="kt-marks">${p.issuer ? `<li>${l.icon("ui-check")}<span><strong>${ktEsc(l.t("kt_listed"))}</strong><span class="kt-when">${ktEsc(`${l.t(`kt_k_${p.issuer.kind}`)} · ${l.t("kt_since", { day: l.date(p.issuer.since) })}`)}</span></span></li>` : ""}${p.marks.map((m) => ktMark(l, m)).join("")}</ul>` : `<p>${ktEsc(l.t("kt_what_none"))}</p>`;

/** Where to report a fake, shown after the button. */
export const ktReportHtml = (l: KtLook): string => noticeHtml(l.t, { level: "info", text: l.t("kt_report_at") });
/** A business's check page: what was checked, a code to check, the list of issuers and a way to report. */
export function ckPageHtml(l: KtLook, p: KtPage, scan: CkScan, avatar = ""): string {
  const { t } = l;
  return `<div class="kt" data-item="check_page"><header class="kt-head">${avatar}<div><h1><bdi>${ktEsc(p.business)}</bdi></h1><p class="kt-when" dir="ltr">@${ktEsc(p.handle)}</p></div></header>
    <section class="kt-card" aria-labelledby="ktA"><h2 id="ktA">${ktEsc(t("kt_what_title"))}</h2>${ktMarks(l, p)}<p class="kt-when">${ktEsc(t("kt_means"))}</p></section>
    <section aria-labelledby="ktB"><h2 id="ktB">${ktEsc(t("kc_check"))}</h2>${scan.html()}</section>
    <div class="kt-acts">${ktBtn(l, "issuers", "kt_issuers")}${ktBtn(l, "report", "kt_report")}</div></div>`;
}
/** The list of checked issuers, by name and kind. */
export function ktIssuersHtml(l: KtLook, rows: readonly KtIssuer[], find: string, kind: string): string {
  const { t } = l, got = ktFind(rows, find, kind), p = l.prefix;
  return `<div class="kt" data-item="issuers"><h1>${ktEsc(t("kt_issuers"))}</h1><p>${ktEsc(t("kt_issuers_how"))}</p>
    <div class="kt-find"><label for="ktQ"><span>${ktEsc(t("fd_find"))}</span><input id="ktQ" type="search" data-in="${p}find" data-recents="issuers" autocomplete="off" value="${ktEsc(find)}" placeholder="Hill University"></label>
    <label for="ktK"><span>${ktEsc(t("crl_f_kind"))}</span><select id="ktK" data-in="${p}kind"><option value="">${ktEsc(t("kt_all"))}</option>${KT_KINDS.map((k) => `<option value="${k}"${k === kind ? " selected" : ""}>${ktEsc(t(`kt_k_${k}`))}</option>`).join("")}</select></label></div>
    ${got.length ? `<ul class="kt-marks kt-list" role="list" data-order="alpha" data-menu="issuers" data-label="strong">${got.map((r) => `<li>${l.icon("ui-check")}<span><strong data-names="off">${ktEsc(r.business)}</strong><span class="kt-when">${ktEsc(`${t(`kt_k_${r.kind}`)} · ${t("kt_since", { day: l.date(r.since) })}`)}</span></span></li>`).join("")}</ul>` : `<p class="kt-card">${ktEsc(t("kt_no_issuer"))}</p>`}
    <div class="kt-acts">${ktBtn(l, "report", "kt_report")}</div></div>`;
}
/** The business's own side: which of its passed checks show, a look at the page, and joining the list of issuers. */
export class KtDesk {
  note: KdSaid | null = null; private kind = KT_KINDS[0]!; private proof = "";
  constructor(readonly T: LiveCheckTrust) {}
  html(l: KtLook, role: KdRole): string {
    const { t } = l, T = this.T, n = this.note, i = T.issuer, p = l.prefix;
    const told = !n ? "" : n.ok ? noticeHtml(t, { level: "success", text: t(n.word) }) : noticeHtml(t, { level: "error", text: t(n.why), how: t(n.why === "ki_err_role" ? "fd_ask_manager" : "acl_fix_and_save") });
    const rows = T.mine().map((m) => `<label class="ki-sign"><input type="checkbox" data-act="${p}show:${m.what}"${T.shown.has(m.what) ? " checked" : ""}><span>${ktEsc(t(`mc_s_${m.what}`))} <span class="note">${ktEsc(t("mc_until", { day: l.date(m.until) }))}</span></span></label>`).join("");
    const join = i ? `<p><strong>${ktEsc(t(i.state === "listed" ? "kt_listed" : i.state === "asked" ? "kt_asked" : "kt_err_proof"))}</strong></p><p class="note">${ktEsc(t(`kt_k_${i.kind}`))}</p><div class="acl-acts">${ktBtn(l, "leave", "kt_leave")}</div>`
      : `<div class="acl-form"><label class="of-field" for="ktKind"><span>${ktEsc(t("crl_f_kind"))}</span><select id="ktKind" data-in="${p}kind">${KT_KINDS.map((k) => `<option value="${k}"${k === this.kind ? " selected" : ""}>${ktEsc(t(`kt_k_${k}`))}</option>`).join("")}</select></label><label class="of-field" for="ktProof"><span>${ktEsc(t("kt_proof"))}</span><input id="ktProof" type="file" data-file="${p}proof" accept=".pdf,.png,.jpg,.jpeg,.webp"></label></div>${this.proof ? uploadHtml(this.proof, 100, "queued", t) : ""}<div class="acl-acts">${ktBtn(l, "join", "kt_join", true)}</div>`;
    return `${told}<section class="of-form"><h2>${ktEsc(t("kt_show"))}</h2><p class="note">${ktEsc(t("kt_only_good"))}</p>${rows || `<p>${ktEsc(t("kt_what_none"))}</p>`}</section>
      <section class="of-form"><h2>${ktEsc(t("kt_preview"))}</h2><p class="note" dir="ltr">shop.lynkomni.com/${ktEsc(T.handle)}/check</p>${ktMarks(l, T.page())}<p class="note">${ktEsc(t("kt_means"))}</p></section>
      <section class="of-form"><h2>${ktEsc(t("kt_issuers"))}</h2><p class="note">${ktEsc(t("kt_issuers_how"))}</p>${join}</section>`;
  }
  act(role: KdRole, a: string): void { const [k, v = ""] = a.split(":"); this.note = null; if (k === "show") { const r = this.T.show(role, v); if (!r.ok) this.note = r; } else if (k === "join") this.note = this.T.ask(role, this.kind, !!this.proof); else if (k === "leave") this.note = this.T.leave(role); }
  input(k: string, v: string): void { if (k === "kind" && KT_KINDS.includes(v)) this.kind = v; }
  /** The proof is a document or a picture by its own bytes, never a program. */
  file(name: string, bytes: Uint8Array): void { const ok = ["pdf", "png", "jpeg", "webp"].includes(sniffType(bytes)); this.proof = ok ? name : ""; this.note = ok ? null : { ok: false, why: "kt_err_proof" }; }
}
