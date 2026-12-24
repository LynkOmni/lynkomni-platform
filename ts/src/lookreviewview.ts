/** "Names and pictures" in LynkOmni's Control Center (build section 12, tables 103.9 and 106.9), drawn only here on ts/src/lookreview.ts:
 *  the one picture or display name to look at now, why it is here, and the decision. It never shows a legal name or who reported it.
 *  Words lrv_, crv_, cc_ (the page's own pack), aw_ (web/assist) and bd_ (web/shell). Acts are lrv:<what>:<value>. */
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { LOOK_REVIEW } from "./lookreview.generated.js";
import { lkMay, lkReasons } from "./lookreview.js";
import type { LkCase, LkKind, LkWhy, LookDesk } from "./lookreview.js";
import { pictureHtml } from "./placeholder.js";

/** What services/look_review.py seen() gives the person who holds a case. */
export interface LrvSeen { of?: string; src?: string; ratio?: string; found?: readonly string[]; name?: string; username?: string; earlier?: readonly string[] }
export interface LrvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; when: (minute: number) => string; seen: (id: string) => LrvSeen }
export interface LrvView { outcome: "" | "fine" | "not_fine"; reason: string; words: string; msg: Notice | null }
export const newLrvView = (): LrvView => ({ outcome: "", reason: "", words: "", msg: null });

const LRV_WHY: Readonly<Record<LkWhy, string>> = { asked: "lrv_w_asked", held: "lrv_w_held", harmful: "lrv_w_harmful", adult: "lrv_w_adult", copies: "lrv_w_copies", not_theirs: "lrv_w_not_theirs", doubtful: "lrv_w_doubtful", other: "lrv_w_other" };
const LRV_OF: Readonly<Record<string, string>> = { avatar: "lrv_k_avatar", logo: "bd_logo", cover: "bd_cover", product_photo: "lrv_k_product", review_photo: "lrv_k_review" };
const LRV_FOUND: Readonly<Record<string, string>> = { text: "bd_why_text", watermark: "bd_why_watermark", code: "bd_why_code", frame: "bd_why_frame", blurry: "bd_why_blurry" };
const LRV_REASON: Readonly<Record<string, string>> = { allowed: "lrv_r_allowed", own: "lrv_r_own", harmful: "lrv_r_harmful", adult: "lrv_r_adult", copies: "lrv_r_copies", not_theirs: "lrv_r_not_theirs", rules: "lrv_r_rules" };
const lrvBtn = (L: LrvLook, act: string, word: string, cls = "btn ghost"): string => `<button type="button" class="${cls}" data-act="lrv:${L.esc(act)}">${L.esc(L.t(word))}</button>`;
const lrvHead = (kind: LkKind, s: LrvSeen): string => (kind === "name" ? "lrv_name" : LRV_OF[s.of ?? ""] ?? "lrv_k_product");

function lrvCase(L: LrvLook, v: LrvView, x: LkCase): string {
  const { t, esc } = L, s = L.seen(x.id), line = (w: string): string => `<li>${esc(w)}</li>`;
  const shown = x.kind === "name" ? `<div class="lrv-name" data-names="off"><strong dir="auto">${esc(s.name ?? "")}</strong><span dir="ltr">@${esc(s.username ?? "")}</span></div>${s.earlier?.length ? `<h3>${esc(t("lrv_earlier"))}</h3><ul class="cc-rows" data-names="off">${s.earlier.map((n) => `<li dir="auto">${esc(n)}</li>`).join("")}</ul>` : ""}`
    : `<div class="lrv-pic">${pictureHtml(s.src ?? "", t(lrvHead(x.kind, s)), s.ratio ?? "1 / 1")}</div>`;
  const why = [...(x.again === "asked" ? [t("lrv_again")] : []), ...x.why.map((w) => t(LRV_WHY[w as LkWhy])), ...(s.found ?? []).flatMap((f) => (LRV_FOUND[f] ? [t(LRV_FOUND[f]!)] : [])), ...(x.by.length ? [t("crv_s_reported", { n: new Intl.NumberFormat(L.lang).format(x.by.length) })] : []), t(x.hidden ? "lrv_hidden" : "lrv_shows")];
  return `<section class="cc-block"><h2>${esc(t(lrvHead(x.kind, s)))}</h2><p class="cc-meta"><span>${esc(t("crv_due", { when: L.when(x.due) }))}</span></p><div class="lrv-two"><div>${shown}</div><div><h3>${esc(t("crv_why"))}</h3><ul class="cc-rows">${why.map(line).join("")}</ul></div></div>
    <div class="cc-form"><label class="field" for="lrv_out"><span>${esc(t("cc_answer"))}</span><select id="lrv_out" data-in="lrv:out"><option value="">${esc(t("crv_choose"))}</option><option value="fine"${v.outcome === "fine" ? " selected" : ""}>${esc(t("lrv_o_fine"))}</option><option value="not_fine"${v.outcome === "not_fine" ? " selected" : ""}>${esc(t("lrv_o_not"))}</option></select></label>
    ${v.outcome ? `<label class="field" for="lrv_reason"><span>${esc(t("crv_reason"))}</span><select id="lrv_reason" data-in="lrv:reason"><option value="">${esc(t("crv_choose"))}</option>${lkReasons(x.kind, v.outcome).map((r) => `<option value="${esc(r)}"${r === v.reason ? " selected" : ""}>${esc(t(LRV_REASON[r]!))}</option>`).join("")}</select></label>` : ""}
    <label class="field" for="lrv_words"><span>${esc(t("aw_why"))}</span><input id="lrv_words" data-in="lrv:words" value="${esc(v.words)}" placeholder="${esc(t("lrv_hint"))}" autocomplete="off"></label></div>
    <div class="cc-acts">${lrvBtn(L, "decide", "cc_save", "btn")}${lrvBtn(L, "know", "crv_know")}</div><p class="cc-small">${esc(t("lrv_told"))}</p>
    <h3>${esc(t("lrv_danger"))}</h3><div class="cc-acts">${lrvBtn(L, "danger:child", "lrv_d_child")}${lrvBtn(L, "danger:danger", "lrv_d_person")}</div></section>`;
}
export function lookReviewHtml(D: LookDesk, L: LrvLook, v: LrvView, me: string, role: string, at: number): string {
  if (!lkMay(role, "look") && !lkMay(role, "lead")) return "";
  const { t, esc } = L, held = [...D.cases.values()].find((x) => x.state === "held" && x.holder === me), row = (w: string, n: number): string => `<li><span>${esc(t(w))}</span><strong>${esc(new Intl.NumberFormat(L.lang).format(n))}</strong></li>`;
  const b = D.board(at), board = lkMay(role, "lead") ? `<section class="cc-block"><ul class="cc-rows">${row("lrv_b_pictures", b.picture)}${row("lrv_b_names", b.name)}${row("lrv_b_again", b.again)}${row("crv_late", b.late)}</ul></section>` : "";
  return `${v.msg ? `<div class="cc-msg">${noticeHtml(t, v.msg)}</div>` : ""}${held ? lrvCase(L, v, held) : `<section class="cc-block"><h2>${esc(t("cp_looks"))}</h2><p>${esc(t("lrv_rule"))}</p><div class="cc-acts">${lrvBtn(L, "next", "lrv_next", "btn")}</div></section>`}${board}`;
}
/** Typing and choosing; "chosen" asks for a new drawing. */
export function lookReviewInput(v: LrvView, k: string, value: string): "chosen" | "typed" | "" {
  const [a, w = ""] = k.split(":"); if (a !== "lrv") return "";
  if (w === "out") { v.outcome = value === "fine" || value === "not_fine" ? value : ""; v.reason = ""; return "chosen"; }
  if (w === "reason") { v.reason = value; return "typed"; } if (w === "words") { v.words = value; return "typed"; } return "";
}
/** One press; true when it was this part's. log gets each step with codes only. */
export function lookReviewAct(D: LookDesk, v: LrvView, t: LrvLook["t"], me: string, online: boolean, at: number, act: string, log: (type: string, payload: Record<string, unknown>) => void): boolean {
  const [a, w = "", x = ""] = act.split(":"); if (a !== "lrv") return false; v.msg = null;
  if (!online) { v.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  const done = (msg: Notice, type: string, more: Record<string, unknown>): true => { Object.assign(v, newLrvView(), { msg }); log(type, more); return true; };
  if (w === "next") { const [id, why] = D.next(me, at); if (id) log("look.opened", { case: id }); else v.msg = { level: "info", text: t(why === "limit" ? "crv_limit" : "lrv_none") }; return true; }
  const held = [...D.cases.values()].find((c) => c.state === "held" && c.holder === me); if (!held) return false;
  if (w === "know") return D.know(me, held.id, at) === "" && done({ level: "success", text: t("crv_known") }, "look.passed", { case: held.id });
  if (w === "danger" && (LOOK_REVIEW.danger as readonly string[]).includes(x)) return D.danger(me, held.id, x, at) === "" ? done({ level: "success", text: t("lrv_d_sent") }, "look.to_safety", { case: held.id, sign: x }) : ((v.msg = { level: "info", text: t("crv_back") }), true);
  if (w !== "decide") return false;
  const r = D.decide(me, held.id, v.outcome, v.reason, v.words, at), o = v.outcome, why = v.reason;
  if (r === "") return done({ level: "success", text: t("cc_ok") }, "look.decided", { case: held.id, outcome: o, reason: why });
  v.msg = r === "outcome" ? { level: "error", text: t("crv_choose"), fix: { label: t("cc_answer"), focus: "lrv_out" } } : r === "reason" ? { level: "error", text: t("crv_choose"), fix: { label: t("crv_reason"), focus: "lrv_reason" } }
    : r === "words" ? { level: "error", text: t("aw_need"), fix: { label: t("aw_why"), focus: "lrv_words" } } : { level: "info", text: t("crv_back") };
  return true;
}
