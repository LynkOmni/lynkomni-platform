/** The voter's pages while people are put forward (LynkVote, every option on screen, piece 2): putting a name forward, and the person's own
 *  yes or no with what stands beside their name. The rules are ts/src/voteforward.ts and voteballot.ts; the page hands in how to draw an
 *  icon, a date and a number. Nothing here says who supports whom, or whether a name is on the voter list. Words: web/vote (vt_). */
import { fieldMsgHtml, noticeHtml } from "./errorbox.js";
import { pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { pfFix, pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { avatarHtml } from "./avatar.js";
import { VBALLOT } from "./voteballot.js";
import type { VbName } from "./voteballot.js";
import { VFORWARD, vfShownProblem } from "./voteforward.js";
import type { VfState } from "./voteforward.js";
import type { VtLook } from "./voteview.js";

const vnBtn = (o: VtLook, act: string, words: string, main = false, off = ""): string => `<button type="button" class="${main ? "primary" : "secondary"}" data-act="vn:${act}"${off}>${o.esc(words)}</button>`;
const VN_NO: Record<string, string> = { name: "vt_fw_e_name", twice: "vt_fw_e_twice", most: "vt_fw_e_most", own: "vt_fw_e_own" };
const vnNet = (o: VtLook): string => (o.online ? "" : ` disabled data-why="${o.esc(o.t("fd_go_online"))}"`);
const vnBox = (o: VtLook, id: string, label: string, value: string, hint: string, must: boolean, err = "", more = ""): string => `<div class="vt-field"><label for="${id}">${o.esc(label)}</label><input id="${id}" class="text"${must ? " data-must" : ""} data-in="vn:${id}" data-draft value="${o.esc(value)}" placeholder="${o.esc(hint)}" autocomplete="off"${more}${err ? ` aria-invalid="true" aria-describedby="${id}-msg"` : ""}>${err ? fieldMsgHtml(o.t, id, "error", err) : ""}</div>`;
const vnHead = (o: VtLook, from: string, title: string): string => `<header class="vt-head"><p class="vt-from" data-names="off"><span dir="auto">${o.esc(from)}</span></p><h1${title === "" ? "" : ' data-names="off"'}>${o.esc(title)}</h1></header>`;

// ---- putting somebody forward ----------------------------------------------------------------------------------------------------------
export interface VnPut { title: string; from: string; when: "early" | "open" | "answers" | "over"; starts: number; ends: number; each: number; needs: number; questions: readonly { id: string; title: string }[]; mine: readonly { id: number; q: string; name: string; asked: boolean }[]; typed: Readonly<Record<string, { name: string; ref: string }>>; bad: { q: string; why: string } | null; arrived: string }
export function vnPutHtml(v: VnPut, o: VtLook): string {
  const { t, esc } = o, head = `${vnHead(o, v.from, v.title)}<h2>${esc(t("vt_fw_title"))}</h2>`;
  if (v.when !== "open") return `<section class="vt-card">${head}${noticeHtml(t, { level: "info", text: v.when === "early" ? t("vt_fw_soon", { when: o.when(v.starts) }) : t("vt_fw_e_over") })}</section>`;
  const one = (q: { id: string; title: string }): string => {
    const mine = v.mine.filter((x) => x.q === q.id), left = Math.max(0, v.each - mine.length), x = v.typed[q.id] ?? { name: "", ref: "" }, bad = v.bad?.q === q.id ? t(VN_NO[v.bad.why] ?? "vt_fw_e_over") : "";
    return `<section class="vt-card" data-form><h2 class="vt-q" data-names="off">${esc(q.title || v.title)}</h2>${v.arrived === q.id ? noticeHtml(t, { level: "success", text: t("vt_fw_arrived") }) : ""}
      ${mine.length ? `<h3>${esc(t("vt_fw_mine"))}</h3><ul class="vt-list" role="list" data-order="fixed" data-why="steps">${mine.map((m) => `<li><div class="vt-row"><span class="vt-who" data-names="off">${esc(m.name)}</span>${m.asked ? "" : vnBtn(o, `back:${m.id}`, t("vt_fw_take"), false, `${vnNet(o)} aria-label="${esc(`${t("vt_fw_take")}: ${m.name}`)}"`)}</div></li>`).join("")}</ul>` : ""}
      ${left ? `${vnBox(o, `vnName-${q.id}`, t("vt_fw_name"), x.name, "Amina Keza", true, bad)}${vnBox(o, `vnRef-${q.id}`, t("vt_fw_ref"), x.ref, "M-0412", false, "")}<div class="vt-acts">${vnBtn(o, `put:${q.id}`, t("vt_fw_put"), true, vnNet(o))}</div>` : ""}<p class="vt-note"><span>${esc(t("vt_fw_left", { n: o.num(left) }))}</span></p></section>`;
  };
  return `<section class="vt-card">${head}<p class="vt-note">${o.icon("ui-info")}<span>${esc(t("vt_fw_open", { when: o.when(v.ends) }))}</span></p><p>${esc(t("vt_fw_rule"))}</p>${v.needs > 1 ? `<p class="vt-note"><span>${esc(t("vt_fw_needs", { n: o.num(v.needs) }))}</span></p>` : ""}</section>${v.questions.map(one).join("")}`;
}

// ---- the person's own answer ------------------------------------------------------------------------------------------------------------
export interface VnMe { title: string; from: string; question: string; supporters: number; state: VfState; answer_by: number; over: boolean; asks: readonly string[]; reason: string }
/** What the person types beside their own name; kept here until they send it. */
export class VnAnswer {
  open = false; about = ""; video = ""; photo = ""; paper: { name: string; file: string } | null = null; why: PfRead | null = null; asked = false; paperBad = false; big = false; tried = false;
  constructor(shown: VbName = {}) { this.about = shown.about ?? ""; this.video = shown.video ?? ""; this.photo = shown.photo ?? ""; this.paper = shown.paper ?? null; }
  shown(): VbName { return { ...(this.about.trim() ? { about: this.about.trim() } : {}), ...(this.video.trim() ? { video: this.video.trim() } : {}), ...(this.photo ? { photo: this.photo } : {}), ...(this.paper ? { paper: this.paper } : {}) }; }
  bad(): string | null { return vfShownProblem(this.shown()); }
  html(v: VnMe, o: VtLook): string {
    const { t, esc } = o, say = (level: "info" | "success" | "warning", text: string): string => noticeHtml(t, { level, text }), head = `${vnHead(o, v.from, v.title)}<h2>${esc(t("vt_me_title"))}</h2>${v.question ? `<p class="vt-q" data-names="off">${esc(v.question)}</p>` : ""}`, until = `<p class="vt-note">${o.icon("ui-info")}<span>${esc(t("vt_me_until", { when: o.when(v.answer_by) }))}</span></p>`;
    const yesNo = `<div class="vt-acts">${vnBtn(o, "yes", t("vt_me_yes"), true, vnNet(o))}${vnBtn(o, "no", t("vt_me_no"), false, vnNet(o))}</div>`;
    if (this.open && !v.over && v.state !== "listed" && v.state !== "refused") return `<section class="vt-card" data-form>${head}${this.form(v, o)}</section>`;
    const body = v.state === "listed" ? `${say("success", t("vt_me_listed"))}<div class="vt-acts">${vnBtn(o, "no", t("vt_me_back"), false, vnNet(o))}</div>` : v.state === "refused" ? `${say("info", t("vt_me_refused"))}<p><strong>${esc(t("vt_me_reason"))}</strong> <span data-names="off">${esc(v.reason)}</span></p>` : v.state === "withdrawn" || (v.state === "no" && v.over) ? say("info", t("vt_me_said_no")) : v.over ? say("info", t("vt_me_over"))
      : v.state === "yes" ? `${say("success", t("vt_me_said_yes", { when: o.when(v.answer_by) }))}${this.seen(o)}<div class="vt-acts">${vnBtn(o, "yes", t("vt_change"))}${vnBtn(o, "no", t("vt_me_no"), false, vnNet(o))}</div>` : v.state === "no" ? `${say("info", t("vt_me_said_no"))}${until}<div class="vt-acts">${vnBtn(o, "yes", t("vt_me_yes"), false, vnNet(o))}</div>` : `<p>${esc(t("vt_me_ask", { n: o.num(v.supporters) }))}</p>${until}${yesNo}<p class="vt-note"><span>${esc(t("vt_me_nobody"))}</span></p>`;
    return `<section class="vt-card">${head}${body}</section>`;
  }
  private seen(o: VtLook): string { return `<div class="vt-row">${this.photo ? `<span class="vt-face" aria-hidden="true">${avatarHtml({ name: "", src: this.photo, size: "l", label: "" })}</span>` : ""}<span class="vt-who">${this.about ? `<span class="vt-about" data-names="off">${o.esc(this.about)}</span>` : ""}${this.video ? `<bdi class="vt-about" data-names="off">${o.esc(this.video)}</bdi>` : ""}${this.paper ? `<bdi class="vt-about" data-names="off">${o.esc(this.paper.name)}</bdi>` : ""}</span></div>`; }
  private form(v: VnMe, o: VtLook): string {
    const { t, esc } = o, bad = this.tried ? this.bad() : null, L = VBALLOT.longest, pick = (id: string, words: string, accept: string): string => `<label class="secondary bd-upload" for="${id}">${o.icon("ui-plus")}<span>${esc(words)}</span></label><input class="bd-file" id="${id}" type="file" data-file="vn:${id}" accept="${accept}">`;
    return `<h3>${esc(t("vt_me_beside"))}</h3><p class="vt-note"><span>${esc(t("vt_me_optional"))}</span></p>
      ${v.asks.includes("about") ? `<div class="vt-field"><label for="vnAbout">${esc(t("vt_me_about"))}</label><textarea id="vnAbout" class="text" rows="4" data-in="vn:vnAbout" data-draft maxlength="${L.about}" placeholder="${esc(t("vt_me_h_about"))}">${esc(this.about)}</textarea></div>` : ""}
      ${v.asks.includes("photo") ? `<div class="vt-field"><span class="vt-lab">${esc(t("vt_me_photo"))}</span>${this.photo ? `<div class="vt-row"><span class="vt-face" aria-hidden="true">${avatarHtml({ name: "", src: this.photo, size: "l", label: "" })}</span>${vnBtn(o, "nophoto", t("vt_me_off"), false, ` aria-label="${esc(`${t("vt_me_off")}: ${t("vt_me_photo")}`)}"`)}</div>` : ""}${pick("vnPhoto", t("vt_me_pick"), ".png,.jpg,.jpeg,.webp")}${this.asked ? noticeHtml(t, { level: "info", text: t("bd_asked") }) : ""}${this.why ? pictureProblemsHtml(t, this.why.problems, "vn:fix", "vnPhoto") : ""}<details class="vg-rules"><summary>${esc(t("bd_rules"))}</summary>${pictureRulesHtml(t, "avatar")}</details></div>` : ""}
      ${v.asks.includes("video") ? vnBox(o, "vnVideo", t("vt_me_video"), this.video, "https://", false, bad?.startsWith("video") ? t("vt_me_e_video") : "", ' inputmode="url" dir="ltr"') : ""}
      ${v.asks.includes("paper") ? `<div class="vt-field"><span class="vt-lab">${esc(t("vt_me_paper"))}</span>${this.paper ? `<div class="vt-row"><bdi class="vt-who" data-names="off">${esc(this.paper.name)}</bdi>${vnBtn(o, "nopaper", t("vt_me_off"), false, ` aria-label="${esc(`${t("vt_me_off")}: ${this.paper.name}`)}"`)}</div>` : ""}${pick("vnPaper", t("vt_me_pick_pdf"), ".pdf")}${this.paperBad ? noticeHtml(t, { level: "error", text: t(this.big ? "vt_me_e_big" : "vt_me_e_paper"), field: "vnPaper", how: t("vt_me_pick_pdf") }) : ""}</div>` : ""}
      <div class="vt-acts">${vnBtn(o, "send", t("vt_me_send"), true, vnNet(o))}${vnBtn(o, "close", t("back"))}</div>`;
  }
  input(id: string, value: string): void { if (id === "vnAbout") this.about = value; if (id === "vnVideo") this.video = value; }
  private took(r: PfRead, draw: () => void): void { this.asked = false; this.why = r.problems.length ? r : null; if (!r.problems.length) this.photo = r.src; draw(); }
  /** A photo goes through every picture rule and a paper must be a PDF by its first bytes; the cloud scans both again before anybody sees them. */
  file(id: string, f: File, draw: () => void): void {
    if (id === "vnPhoto") { pfRead("avatar", f, f.name, [], (r) => this.took(r, draw)); return; }
    void f.arrayBuffer().then((buf) => { const b = new Uint8Array(buf); this.big = b.length > VBALLOT.paper_mb * 1048576; this.paperBad = this.big || !(b.length > 8 && String.fromCharCode(...b.slice(0, 5)) === "%PDF-"); if (!this.paperBad) { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); this.paper = { name: [...f.name.replace(/\.pdf$/i, "")].slice(0, VBALLOT.longest.paper).join(""), file: `data:application/pdf;base64,${btoa(s)}` }; } draw(); });
  }
  /** True when the press was one of this form's own. */
  act(k: string, x: string, draw: () => void): boolean {
    if (k === "nophoto") this.photo = ""; else if (k === "nopaper") this.paper = null; else if (k === "close") this.open = false; else if (k === "fix" && this.why) { if (x === "ask") { this.why = null; this.asked = true; } else { pfFix("avatar", x, this.why, [], (r) => this.took(r, draw)); return true; } } else return false; draw(); return true;
  }
}
