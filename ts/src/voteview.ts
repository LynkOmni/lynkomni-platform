/** Every page a voter sees (VOTE UPDATE 68.14, build section 7): the ballot, its review, the device test, the receipt, the code sheet, a
 *  lost code, reasons for and against, a problem at a polling place, petitions, contests and results. The rules are ts/src/votevoter.ts and
 *  services/vote_voter.py. No page here shows an advert, a suggestion or advice on what to choose, and none says that a ballot was replaced
 *  or set aside. Words: web/vote (prefix vt_); acts and inputs start with vt:. */
import { VOTE } from "./vote.generated.js";
import { avatarHtml } from "./avatar.js";
import { copyFieldHtml } from "./copyfield.js";
import { fieldMsgHtml, noticeHtml } from "./errorbox.js";
import { outLinkHtml } from "./outlink.js";
import { pictureHtml } from "./placeholder.js";
import { qrSvg } from "./qr.js";
import { VOTER, vvCost } from "./votevoter.js";
import type { VvBallot, VvLook } from "./votevoter.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface VtLook { t: Tf; esc: (s: string) => string; icon: (id: string) => string; when: (at: number) => string; num: (n: number) => string; pct: (bp: number) => string; online: boolean }
/** What stands beside a name: words, a photo, a video on another site and a paper (its own name and its file). */
export interface VtChoice { name: string; about?: string; photo?: string; video?: string; paper?: VtPaper; /** the people of a list, in their order */ people?: readonly string[]; /** stepped back after the opening: still shown, no longer to be chosen */ gone?: boolean; /** a place where the voter writes the name: what is typed, and why it cannot be cast */ write?: { typed: string; why: string } }
export interface VtPaper { name: string; file: string; as: string }
export interface VtBallotView { title: string; from: string; ballot: VvBallot; choices: readonly VtChoice[]; order: readonly number[]; picked: readonly number[]; given: Readonly<Record<number, number>>; top: number; points: number; look: VvLook; tried: boolean; large: boolean;
  /** which question of the ballot this is, its own title, words, picture and papers, how many may be chosen, and how the names stand */
  at?: number; of?: number; question?: string; words?: string; photo?: string; note?: string; papers?: readonly VtPaper[]; least?: number | null; most?: number | null; way?: string; blank?: boolean; /** whose vote this is, when somebody passed theirs on */ forWho?: string }

const vtBtn = (o: VtLook, act: string, word: string, main = false, more = ""): string => `<button type="button" class="${main ? "primary" : "secondary"}"${/^(pass|check|lost|sheet|argue)$/.test(act) ? " data-send" : ""} data-act="vt:${act}"${more}><span>${o.esc(word)}</span></button>`;
/** The organisation on top, on the first page and the results with its own logo; never on the ballot, and never its colours: this is where a
 *  private code is used, so it looks the same for every vote and an imitation stands out. */
const vtHead = (o: VtLook, from: string, title: string, logo?: string | null): string => `<header class="vt-head"><p class="vt-from" data-names="off">${logo ? `<span aria-hidden="true">${avatarHtml({ name: from, src: logo, shape: "square", size: "m", label: "" })}</span>` : ""}<span dir="auto">${o.esc(from)}</span></p><h1 data-names="off">${o.esc(title)}</h1></header>`;
const vtOff = (o: VtLook): string => (o.online ? "" : ` disabled data-why="${o.esc(o.t("fd_go_online"))}"`);
const vtCard = (inner: string, cls = ""): string => `<section class="vt-card${cls ? ` ${cls}` : ""}" data-form>${inner}</section>`;
const vtField = (o: VtLook, id: string, label: string, value: string, hint: string, extra = "", err: { text: string } | null = null): string =>
  `<div class="vt-field"><label for="${id}">${o.esc(label)}</label><input id="${id}" class="text"${id === "vtPlace" ? "" : " data-must"} data-in="vt:${id}" value="${o.esc(value)}" placeholder="${o.esc(hint)}" autocomplete="off"${err ? ` aria-invalid="true" aria-describedby="${id}-msg"` : ""}${extra}>${err ? fieldMsgHtml(o.t, id, "error", err.text) : ""}</div>`;
const vtSay = (o: VtLook, level: "info" | "success" | "warning", text: string): string => noticeHtml(o.t, { level, text });

// ---- the first page of a private link ------------------------------------------------------------------------------------------------
export interface VtDoor { title: string; from: string; logo?: string | null; when: "soon" | "early" | "open" | "closed"; opens: number | null; closes: number | null; voted: boolean; again: boolean; sheet: boolean; pressure: boolean; passing: boolean; pass: "" | "asked"; badCode: boolean; second: string; /** names are being collected for this vote */ names?: boolean; /** voters sign in with the organisation's own sign-in first */ signIn?: boolean; /** this person asked for a paper ballot */ onPaper?: boolean; /** votes other people passed to this voter */ passed?: readonly { id: number; from: string; state: "asked" | "accepted" | "voted" }[] }
export function vtDoorHtml(v: VtDoor, o: VtLook): string {
  if (v.onPaper) return vtCard(`${vtHead(o, v.from, v.title, v.logo)}${vtSay(o, "info", o.t("vt_on_paper"))}<div class="vt-acts">${vtBtn(o, "go:results", o.t("vt_results"))}</div>`);
  if (v.signIn) return vtCard(`${vtHead(o, v.from, v.title, v.logo)}<p>${o.esc(o.t("vt_si_note"))}</p><div class="vt-acts">${vtBtn(o, "signin", o.t("vt_si_go"), true, vtOff(o))}</div><p class="vt-note">${o.icon("ui-lock")}<span>${o.esc(o.t("vt_secret"))}</span></p>`);
  const { t } = o, may = !v.badCode && (v.when === "open" || v.when === "early") && (!v.voted || v.again);
  const state = v.badCode ? noticeHtml(t, { level: "error", text: t("vt_bad_code"), fix: { label: t("vt_lost"), act: "vt:go:lost" } }) : v.voted ? vtSay(o, "success", t("vt_voted")) : v.when === "closed" ? vtSay(o, "info", t("vt_closed")) : v.when === "soon" && v.opens !== null ? vtSay(o, "info", t("vt_opens", { when: o.when(v.opens) })) : v.when === "early" ? vtSay(o, "info", t("vt_early")) : "";
  const links = [["check", "vt_check"], ["talk", "vt_talk"], ["results", "vt_results"], ["problem", "vt_problem"], ...(v.badCode ? [] : [["lost", "vt_lost"]])] as [string, string][];
  return vtCard(`${vtHead(o, v.from, v.title, v.logo)}${state}${may && v.closes !== null ? `<p class="vt-note">${o.icon("ui-info")}<span>${o.esc(t("vt_closes", { when: o.when(v.closes) }))}</span></p>` : ""}${may && v.again ? `<p class="vt-note"><span>${o.esc(t("vt_again"))}</span></p>` : ""}
    ${v.names && !v.badCode ? `<div class="vt-acts">${vtBtn(o, "go:names", t("vt_fw_title"), !may)}</div>` : ""}${may ? `<div class="vt-acts">${vtBtn(o, "go:ballot", t("vt_begin"), true)}${v.sheet ? vtBtn(o, "go:sheet", t("vt_sheet")) : ""}</div>` : ""}<p class="vt-note">${o.icon("ui-lock")}<span>${o.esc(t("vt_secret"))}</span></p>`)
    + (!v.badCode && (v.when === "open" || v.when === "early") && v.passed?.length ? vtCard(`<h2>${o.esc(t("vt_pd_title"))}</h2><p class="vt-note"><span>${o.esc(t("vt_pd_rule"))}</span></p>${v.passed.map((p) => `<div class="vt-part"><p><strong data-names="off">${o.esc(p.from)}</strong></p>${p.state === "asked" ? `<div class="vt-acts">${vtBtn(o, `passyes:${p.id}`, t("vt_pd_yes"), false, vtOff(o))}${vtBtn(o, `passno:${p.id}`, t("vt_pd_no"), false, vtOff(o))}</div>` : p.state === "voted" ? vtSay(o, "success", t("vt_voted")) : `<div class="vt-acts">${vtBtn(o, `passcast:${p.id}`, t("vt_pd_vote", { name: p.from }))}${vtBtn(o, `passno:${p.id}`, t("vt_pd_no"), false, vtOff(o))}</div>`}</div>`).join("")}`) : "")
    + (may && v.passing ? vtCard(`<h2>${o.esc(t("vt_pass"))}</h2>${v.pass ? `${vtSay(o, "info", t("vt_pass_asked"))}<div class="vt-acts">${vtBtn(o, "unpass", t("vt_pass_back"), false, vtOff(o))}</div>` : `${vtField(o, "vtPass", t("vt_ref"), "", "M-0412")}<div class="vt-acts">${vtBtn(o, "pass", t("vt_pass_ask"), false, vtOff(o))}</div>`}`) : "")
    + (may && v.pressure ? vtCard(`<details class="vt-press"${v.second ? " open" : ""}><summary>${o.esc(t("vt_press"))}</summary><p>${o.esc(t("vt_press_note"))}</p>${v.second ? `<p class="vt-code" dir="ltr">${o.esc(v.second)}</p>${vtSay(o, "warning", t("vt_press_once"))}` : `<div class="vt-acts">${vtBtn(o, "second", t("vt_press_make"), false, vtOff(o))}</div>`}</details>`) : "")
    + `<nav class="vt-links" aria-label="${o.esc(v.title)}"><ul role="list" data-order="fixed" data-why="most_used">${links.map(([go, w]) => `<li><button type="button" class="vt-link" data-act="vt:go:${go}">${o.esc(t(w))}</button></li>`).join("")}</ul></nav>`;
}

// ---- the ballot ----------------------------------------------------------------------------------------------------------------------
/** How many may be chosen, in words; empty when the voter is free. */
export function vtHowMany(v: Pick<VtBallotView, "least" | "most" | "choices">, t: Tf): string {
  const has = (x: number | null | undefined): x is number => x !== null && x !== undefined; if (!has(v.least) && !has(v.most)) return ""; const lo = v.least || 1, hi = v.most || v.choices.length;
  return lo === hi ? t("vt_exactly", { n: lo }) : lo > 1 && hi < v.choices.length ? t("vt_between", { a: lo, b: hi }) : lo > 1 ? t("vt_at_least", { n: lo }) : t("vt_up_to", { n: hi });
}
const vtLead = (v: VtBallotView, o: VtLook): string => {
  const used = Object.values(v.given).reduce((a, b) => a + b, 0), many = vtHowMany(v, o.t), chosen = many ? ` ${o.t("vt_chosen", { n: o.num(v.picked.length) })}` : "";
  return v.ballot === "choose" ? o.t("vt_pick_one") : v.ballot === "approve" ? (many || o.t("vt_pick_many")) + chosen : v.ballot === "rank" ? `${o.t("vt_pick_rank")}${many ? ` ${many}` : ""}${chosen}` : v.ballot === "points" ? o.t("vt_pick_points", { n: v.points, left: v.points - used }) : v.ballot === "credits" ? `${o.t("vt_pick_points", { n: v.top ** 2, left: v.top ** 2 - vvCost(Object.values(v.given)) })} · ${o.t("vt_cost")}` : o.t("vt_pick_scores", { n: v.top });
};
function vtStop(v: VtBallotView, o: VtLook): string {
  const s = v.look.stop; return s === "fewer" && (v.least || 1) === 1 ? o.t("vt_e_too_few") : s === "fewer" || s === "more" ? vtHowMany(v, o.t) : !s ? "" : s === "too_many" || s === "not_allowed" ? o.t("vt_e_too_many") : s === "too_few" ? o.t("vt_e_too_few") : o.t("vt_e_points", { n: v.points });
}
/** A paper to read: opened from this page, never from another site. */
const vtPaper = (p: VtPaper, o: VtLook): string => `<a class="vt-link" href="${o.esc(p.file)}" download="${o.esc(p.as)}">${o.icon("ui-doc")}<span data-names="off">${o.esc(p.name)}</span></a>`;
/** The words, video and paper of one name, closed until asked for, so every name takes the same room. */
function vtMore(c: VtChoice, o: VtLook): string {
  const links = `${c.video ? outLinkHtml({ href: c.video, label: o.t("vt_video", { name: c.name }), cls: "vt-link" }) : ""}${c.paper ? vtPaper(c.paper, o) : ""}`; return links ? `<div class="vt-more">${links}</div>` : "";
}
/** The people of a list or a team in their own order: as many as the list wins are in, from the top. */
const vtTeam = (l: readonly string[] | undefined, o: VtLook): string => (l?.length ? `<span class="vt-about" data-names="off">${l.map((p, i) => `<span class="vt-mate">${o.esc(o.num(i + 1))}. ${o.esc(p)}</span>`).join(" ")}</span>` : "");
const vtOf = (v: VtBallotView, o: VtLook): string => ((v.of ?? 1) > 1 ? `<p class="vt-of">${o.esc(o.t("vt_question", { n: o.num((v.at ?? 0) + 1), all: o.num(v.of!) }))}</p>` : "");
/** A place for a name that is not listed: chosen like any other, with the name typed right under it. */
function vtWriteRow(v: VtBallotView, i: number, w: { typed: string; why: string }, o: VtLook): string {
  const on = v.picked.includes(i), at = v.picked.indexOf(i), words = `<span class="vt-who"><span class="vt-name">${o.esc(o.t("vt_other"))}</span></span>`;
  const pick = v.ballot === "rank" ? `<button type="button" class="vt-row${on ? " on" : ""}" data-act="vt:pick:${i}" aria-pressed="${on}"><span class="vt-place">${on ? o.esc(o.num(at + 1)) : ""}</span>${words}</button>` : `<label class="vt-row${on ? " on" : ""}">${v.ballot === "choose" ? `<input type="radio" ` : `<input type="checkbox" `}name="vtPick" data-act="vt:pick:${i}"${on ? " checked" : ""}>${words}</label>`;
  return `<li>${pick}${on ? `<div class="vt-write">${vtField(o, `vtWrote${i}`, o.t("vt_other_name"), w.typed, "Grace Ineza", ` maxlength="${VOTE.written.name_longest}" dir="auto" spellcheck="false" data-sensitive`, v.tried && w.why ? { text: o.t(`vt_e_name_${w.why}`) } : null)}${v.choices.findIndex((c, k) => c.write && v.picked.includes(k)) === i ? `<p class="vt-note">${o.icon("ui-lock")}<span>${o.esc(o.t("vt_other_rule"))}</span></p>` : ""}</div>` : ""}</li>`;
}
export function vtBallotHtml(v: VtBallotView, o: VtLook): string {
  const { t, esc } = o, faces = v.choices.some((c) => c.photo), name = (i: number): string => `<span class="vt-name" data-names="off">${esc(v.choices[i]!.name)}</span>${v.choices[i]!.about ? `<span class="vt-about" data-names="off">${esc(v.choices[i]!.about!)}</span>` : ""}${vtTeam(v.choices[i]!.people, o)}`;
  const face = (i: number): string => (faces ? `<span class="vt-face" aria-hidden="true">${avatarHtml({ name: v.choices[i]!.name, src: v.choices[i]!.photo ?? null, size: "l", label: "" })}</span>` : "");
  const row = (i: number): string => {
    const w = v.choices[i]!.write; if (w) return vtWriteRow(v, i, w, o);
    if (v.choices[i]!.gone) return `<li><div class="vt-row vt-gone">${face(i)}<span class="vt-who">${name(i)}<span class="vt-about">${esc(t("vt_gone"))}</span></span></div></li>`;
    if (v.ballot === "choose" || v.ballot === "approve") return `<li><label class="vt-row${v.picked.includes(i) ? " on" : ""}">${v.ballot === "choose" ? `<input type="radio"` : `<input type="checkbox"`} name="vtPick" data-act="vt:pick:${i}"${v.picked.includes(i) ? " checked" : ""}>${face(i)}<span class="vt-who">${name(i)}</span></label>${vtMore(v.choices[i]!, o)}</li>`;
    if (v.ballot === "rank") { const at = v.picked.indexOf(i); return `<li><button type="button" class="vt-row${at >= 0 ? " on" : ""}" data-act="vt:pick:${i}" aria-pressed="${at >= 0}"><span class="vt-place">${at >= 0 ? esc(o.num(at + 1)) : ""}</span>${face(i)}<span class="vt-who">${name(i)}</span></button>${vtMore(v.choices[i]!, o)}</li>`; }
    const n = v.given[i], full = (n ?? 0) >= (v.ballot === "points" ? v.points : v.top) || (v.ballot === "credits" && vvCost(Object.values({ ...v.given, [i]: (n ?? 0) + 1 })) > v.top ** 2);
    return `<li><div class="vt-row${n ? " on" : ""}" role="group" aria-label="${esc(v.choices[i]!.name)}">${face(i)}<span class="vt-who">${name(i)}</span><span class="vt-step"><button type="button" class="secondary" data-act="vt:less:${i}" aria-label="${esc(v.choices[i]!.name)} −"${!n ? " disabled" : ""}>−</button><output aria-live="polite">${n === undefined ? "–" : esc(o.num(n))}</output><button type="button" class="secondary" data-act="vt:more:${i}" aria-label="${esc(v.choices[i]!.name)} +"${full ? " disabled" : ""}>+</button></span></div>${vtMore(v.choices[i]!, o)}</li>`;
  };
  const papers = v.papers?.length ? `<div class="vt-more">${v.papers.map((p) => vtPaper(p, o)).join("")}</div>` : "", order = v.way === "alphabet" ? "vt_order_abc" : v.way === "fixed" ? "vt_order_fixed" : "vt_order";
  return vtCard(`${vtHead(o, v.from, v.title)}${v.forWho ? vtSay(o, "info", t("vt_pd_for", { name: v.forWho })) : ""}${v.note ? `<p class="vt-between" data-names="off">${esc(v.note)}</p>` : ""}${vtOf(v, o)}${v.question ? `<h2 class="vt-q" data-names="off" tabindex="-1">${esc(v.question)}</h2>` : ""}${v.photo ? pictureHtml(v.photo, v.question || v.title) : ""}${v.words ? `<p class="vt-words" data-names="off">${esc(v.words)}</p>` : ""}${papers}<div class="vt-tools">${vtBtn(o, "read", t("vt_aloud"))}<label class="vt-large"><input type="checkbox" data-act="vt:large"${v.large ? " checked" : ""}><span>${esc(t("vt_large"))}</span></label></div><p class="vt-lead" id="vtLead" role="status">${esc(vtLead(v, o))}</p>
    <ul class="vt-list" role="list" aria-labelledby="vtLead" data-order="fixed" data-why="law">${v.order.map(row).join("")}</ul><p class="vt-note"><span>${esc(t(order))}</span></p>
    ${v.tried && v.look.stop ? noticeHtml(t, { level: "error", text: vtStop(v, o), how: v.look.stop === "fewer" || v.look.stop === "more" ? o.t("vt_chosen", { n: o.num(v.picked.length) }) : vtLead(v, o) }) : ""}<div class="vt-acts">${vtBtn(o, "go:review", t("vt_next"), true)}${(v.at ?? 0) > 0 ? vtBtn(o, `at:${v.at! - 1}`, t("back")) : ""}</div>`, v.large ? "vt-big" : "");
}
/** What the voter chose, in words, once more before anything is locked. */
export function vtPickedHtml(v: Pick<VtBallotView, "ballot" | "choices">, values: readonly number[], o: VtLook): string {
  const rows = values.map((n, i) => ({ n, i })).filter((x) => x.n > 0 || !["choose", "approve", "rank"].includes(v.ballot)).sort((a, b) => (v.ballot === "rank" ? a.n - b.n : b.n - a.n) || a.i - b.i);
  return rows.length && values.some((n) => n > 0) ? `<ul class="vt-picked" role="list" data-order="fixed" data-why="numbered">${rows.map(({ n, i }) => `<li><span class="vt-name" data-names="off">${o.esc(v.choices[i]!.name)}</span>${v.ballot === "choose" || v.ballot === "approve" ? o.icon("ui-check") : `<span class="vt-place">${o.esc(o.num(n))}</span>`}</li>`).join("")}</ul>` : "";
}
/** One comment for the organiser, never required: it is locked and mixed like everything else. */
function vtCommentHtml(v: { typed: string; bad: boolean }, o: VtLook, busy: boolean): string {
  const { t, esc } = o; if (busy) return v.typed ? `<p class="vt-between" data-names="off">${esc(v.typed)}</p>` : "";
  return `<div class="vt-field"><label for="vtComment">${esc(t("vt_comment"))}</label><textarea id="vtComment" class="text" rows="3" dir="auto" data-in="vt:vtComment" data-sensitive maxlength="${VOTE.written.comment.longest}" placeholder="${esc(t("vt_comment_h"))}"${v.bad ? ` aria-invalid="true" aria-describedby="vtComment-msg"` : ""}>${esc(v.typed)}</textarea>${v.bad ? fieldMsgHtml(t, "vtComment", "error", t("vt_e_name_long")) : ""}<p class="vt-note"><span>${esc(t("vt_comment_rule"))}</span></p></div>`;
}
/** Every question once more before anything is locked: what was chosen, what is left blank, and a way back to each. */
export function vtReviewHtml(v: VtBallotView | readonly VtBallotView[], o: VtLook, busy: boolean, comment: { typed: string; bad: boolean } | null = null): string {
  const { t } = o, all = Array.isArray(v) ? (v as readonly VtBallotView[]) : [v as VtBallotView], one = all.length === 1, a = all[0]!;
  const part = (x: VtBallotView, k: number): string => {
    const warn = x.look.warn === "blank" ? vtSay(o, "warning", t("vt_w_blank")) : x.look.warn ? vtSay(o, "info", t("vt_w_some")) : "", got = vtPickedHtml(x, x.look.values ?? [], o);
    return one ? `${got}${warn}` : `<div class="vt-part"><div class="vt-top"><h2 data-names="off">${o.esc(x.question || x.title)}</h2>${busy ? "" : `<button type="button" class="vt-link" data-act="vt:at:${k}" aria-label="${o.esc(`${t("vt_change")}: ${x.question || x.title}`)}">${o.esc(t("vt_change"))}</button>`}</div>${got}${warn}</div>`;
  };
  return vtCard(`${vtHead(o, a.title, t("vt_review"))}${all.map(part).join("")}${comment ? vtCommentHtml(comment, o, busy) : ""}${busy ? `<p class="vt-note" role="status">${o.icon("ui-lock")}<span>${o.esc(t("vt_locking"))}</span></p>` : `<div class="vt-acts">${vtBtn(o, "cast", t("vt_cast"), true)}${one ? vtBtn(o, "go:ballot", t("vt_change")) : ""}${vtBtn(o, "test", t("vt_test"), false, vtOff(o))}</div>`}<p class="vt-note">${o.icon("ui-lock")}<span>${o.esc(t("vt_secret"))}</span></p>`, a.large ? "vt-big" : "");
}

// ---- the test on a second device, and the receipt ------------------------------------------------------------------------------------
export const vtTestAddress = (id: string, seed: string): string => `https://vote.lynkomni.com${VOTER.address.check}#${id}.${seed}`;
export function vtTestHtml(address: string, o: VtLook): string {
  return vtCard(`<h1>${o.esc(o.t("vt_test"))}</h1><p>${o.esc(o.t("vt_test_note"))}</p><div class="vt-qr">${qrSvg(address, o.t("vt_test"), o.esc)}</div><div class="vt-acts">${vtBtn(o, "go:second", VOTER.address.host + VOTER.address.check)}${vtBtn(o, "fresh", o.t("vt_test_fresh"), true)}</div>`);
}
export function vtSecondHtml(v: { title: string; asked: readonly Pick<VtBallotView, "ballot" | "choices" | "question">[]; read: readonly (readonly number[])[] | null; comment?: string }, o: VtLook): string {
  return vtCard(`${vtHead(o, v.title, o.t("vt_test_read"))}${(v.read ?? []).map((n, k) => `${v.asked.length > 1 ? `<h2 data-names="off">${o.esc(v.asked[k]!.question ?? "")}</h2>` : ""}${vtPickedHtml(v.asked[k]!, n, o) || `<p>${o.esc(o.t("vt_blank_one"))}</p>`}`).join("")}${v.read && v.comment ? `<h2>${o.esc(o.t("vt_comment"))}</h2><p class="vt-between" data-names="off">${o.esc(v.comment)}</p>` : ""}${v.read ? vtSay(o, "info", o.t("vt_test_same")) : noticeHtml(o.t, { level: "error", text: o.t("vt_bad_code"), how: o.t("vt_test_same") })}<div class="vt-acts">${vtBtn(o, "fresh", o.t("vt_test_fresh"), true)}</div>`);
}
export function vtDoneHtml(v: { title: string; receipt: string; queued: boolean; kept: boolean; again: boolean; check: string; signedIn: boolean }, o: VtLook): string {
  const { t } = o; if (v.queued) return vtCard(`${vtHead(o, v.title, t("st_queued"))}${vtSay(o, "info", t("vt_saved"))}`);
  return vtCard(`${vtHead(o, v.title, t("vt_voted"))}${v.check ? vtSay(o, "success", t("vt_sheet_ok", { n: v.check })) : vtSay(o, "success", t("vt_done"))}<h2>${o.esc(t("vt_receipt"))}</h2>${copyFieldHtml(t, { name: t("vt_receipt"), value: v.receipt, shown: v.receipt.replace(/(.{8})/g, "$1 ").trim() })}<p class="vt-note"><span>${o.esc(t("vt_receipt_note"))}</span></p>${v.again ? `<p class="vt-note"><span>${o.esc(t("vt_again"))}</span></p>` : ""}
    <div class="vt-acts">${v.signedIn ? (v.kept ? `<p class="vt-note" role="status">${o.icon("ui-check")}<span>${o.esc(t("vt_kept"))}</span></p>` : vtBtn(o, "keep", t("vt_keep"), false, vtOff(o))) : ""}${vtBtn(o, "print", t("vt_print"))}${vtBtn(o, "badge", t("vt_badge"))}${vtBtn(o, "go:check", t("vt_check"))}</div>`);
}
/** The receipt on paper: the vote, the code and what it proves; never a choice, and no time. */
export const vtReceiptPage = (v: { title: string; from: string; receipt: string; lang: string; dir: string }, o: VtLook): string =>
  `<!doctype html><html lang="${o.esc(v.lang)}" dir="${o.esc(v.dir)}"><head><meta charset="utf-8"><title>${o.esc(o.t("vt_receipt"))}</title><style>body{font:14pt sans-serif;margin:20mm}h1{font-size:20pt}code{font:14pt monospace;overflow-wrap:anywhere}svg{inline-size:45mm;block-size:45mm;display:block;margin-block:6mm}</style></head><body><p>${o.esc(v.from)}</p><h1>${o.esc(v.title)}</h1><p>${o.esc(o.t("vt_receipt"))}</p><p><code dir="ltr">${o.esc(v.receipt.replace(/(.{8})/g, "$1 ").trim())}</code></p>${qrSvg(v.receipt, o.t("vt_receipt"), o.esc)}<p>${o.esc(o.t("vt_receipt_note"))}</p><p dir="ltr">${o.esc(VOTER.address.host + VOTER.address.check)}</p></body></html>`;
/** The badge is drawn on the device: two words and a tick, never a choice, a receipt or a time. */
export const vtBadgeSvg = (words: string, colours: { bg: string; ink: string }, esc: (s: string) => string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 480" role="img" aria-label="${esc(words)}"><circle cx="240" cy="240" r="228" fill="${colours.bg}"/><path d="M150 190l62 62 118-118" fill="none" stroke="${colours.ink}" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/><text x="240" y="352" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${Math.min(64, Math.floor(620 / Math.max(6, words.length)))}" fill="${colours.ink}">${esc(words)}</text></svg>`;
export function vtCheckHtml(v: { typed: string; found: null | boolean; tried: boolean }, o: VtLook): string {
  const err = v.tried && v.found === false ? { text: `${o.t("vt_check_no")} ${o.t("fd_check_retry")}` } : null;
  return vtCard(`<h1>${o.esc(o.t("vt_check"))}</h1>${vtField(o, "vtReceipt", o.t("vt_receipt"), v.typed, "3f9a0c2e 81bd…", ' dir="ltr" spellcheck="false" autocapitalize="none"', err)}${v.found ? vtSay(o, "success", o.t("vt_done")) : ""}<p class="vt-note"><span>${o.esc(o.t("vt_receipt_note"))}</span></p><div class="vt-acts">${vtBtn(o, "check", o.t("vt_check"), true, vtOff(o))}</div>`);
}

// ---- a lost code and the code sheet --------------------------------------------------------------------------------------------------
export function vtLostHtml(v: { ref: string; contact: string; sent: boolean }, o: VtLook): string {
  return vtCard(`<h1>${o.esc(o.t("vt_lost"))}</h1>${v.sent ? vtSay(o, "info", o.t("vt_lost_done")) : `${vtField(o, "vtRef", o.t("vt_ref"), v.ref, "M-0412")}${vtField(o, "vtContact", o.t("vt_contact"), v.contact, "name@example.com", ' data-sensitive')}<div class="vt-acts">${vtBtn(o, "lost", o.t("vt_lost_ask"), true, vtOff(o))}</div>`}`);
}
export function vtSheetHtml(v: { title: string; typed: string; bad: boolean }, o: VtLook): string {
  return vtCard(`${vtHead(o, v.title, o.t("vt_sheet"))}${vtField(o, "vtSheet", o.t("vt_sheet_label"), v.typed, "", ' dir="ltr" data-sensitive data-secret autocapitalize="characters" spellcheck="false"', v.bad ? { text: `${o.t("vt_sheet_bad")} ${o.t("fd_type_again")}` } : null)}<div class="vt-acts">${vtBtn(o, "sheet", o.t("vt_cast"), true, vtOff(o))}</div>`);
}

// ---- for and against -------------------------------------------------------------------------------------------------------------------
export interface VtReason { id: string; text: string; helped: boolean }
export function vtTalkHtml(v: { title: string; sides: Record<"for" | "against", readonly VtReason[]>; side: "for" | "against"; typed: string; bad: boolean; sent: boolean; may: boolean }, o: VtLook): string {
  const { t, esc } = o, side = (d: "for" | "against"): string => `<div class="vt-side"><h2>${esc(t(`vt_${d}`))}</h2><ul role="list" data-order="fixed" data-why="law">${v.sides[d].map((r) => `<li><p data-names="off">${esc(r.text)}</p><button type="button" class="vt-link" data-act="vt:helped:${esc(r.id)}" aria-pressed="${r.helped}">${r.helped ? o.icon("ui-check") : ""}<span>${esc(t("vt_helped"))}</span></button></li>`).join("")}</ul></div>`;
  return vtCard(`${vtHead(o, v.title, t("vt_talk"))}<div class="vt-sides">${side("for")}${side("against")}</div>`)
    + (v.may ? vtCard(`<h2>${esc(t("vt_talk_add"))}</h2>${v.sent ? vtSay(o, "success", t("vt_talk_sent")) : `<div class="vt-seg" role="group" aria-label="${esc(t("vt_talk"))}">${(["for", "against"] as const).map((d) => `<button type="button" class="secondary" data-act="vt:side:${d}" aria-pressed="${v.side === d}">${esc(t(`vt_${d}`))}</button>`).join("")}</div>${vtField(o, "vtReason", t("vt_talk_text"), v.typed, v.sides[v.side][0]?.text ?? "", ` maxlength="${VOTER.talk.most_letters}" data-draft`, v.bad ? { text: t("vt_talk_bad") } : null)}<div class="vt-acts">${vtBtn(o, "argue", t("vt_send"), true, vtOff(o))}</div>`}`) : "");
}

// ---- a problem at a polling place --------------------------------------------------------------------------------------------------------
export function vtProblemHtml(v: { kind: string; place: string; sent: boolean; hint: string }, o: VtLook): string {
  const { t, esc } = o; return vtCard(`<h1>${esc(t("vt_problem"))}</h1>${vtSay(o, "warning", t("vt_pr_danger"))}${v.sent ? vtSay(o, "success", t("vt_pr_sent")) : `<div class="vt-field"><label for="vtKind">${esc(t("vt_pr_what"))}</label><select id="vtKind" data-in="vt:vtKind">${VOTER.problem.kinds.map((k) => `<option value="${k}"${k === v.kind ? " selected" : ""}>${esc(t(`vt_pr_${k}`))}</option>`).join("")}</select></div>${vtField(o, "vtPlace", t("vt_pr_where"), v.place, v.hint)}<div class="vt-acts">${vtBtn(o, "report", t("vt_send"), true, vtOff(o))}</div>`}`);
}

// ---- results, petitions and contests ------------------------------------------------------------------------------------------------------
export interface VtResults { title: string; from: string; logo?: string | null; ready: boolean; certified: boolean; rows: readonly { name: string; votes: number; share_bp: number; won: boolean; gone?: boolean; people?: readonly string[] }[]; /** the organiser took the results back, and why */ taken?: string; blank: number | null; /** votes for written names that fewer than five people wrote */ other?: number; turnout_bp: number; not_counted: number; groups: readonly { name: string; turnout_bp: number }[]; hidden: number }
const vtBar = (o: VtLook, bp: number): string => `<span class="vt-bar" aria-hidden="true"><i style="inline-size:${(bp / 100).toFixed(2)}%"></i></span>`;
export function vtResultsHtml(v: VtResults, o: VtLook): string {
  const { t, esc } = o; if (v.taken) return vtCard(`${vtHead(o, v.from, v.title, v.logo)}${vtSay(o, "warning", t("vt_taken"))}<p data-names="off">${esc(v.taken)}</p>`); if (!v.ready) return vtCard(`${vtHead(o, v.from, v.title, v.logo)}${vtSay(o, "info", t("vt_wait"))}`);
  return vtCard(`${vtHead(o, v.from, v.title, v.logo)}${v.certified ? `<p class="vt-note">${o.icon("ui-check")}<span>${esc(t("vt_certified"))}</span></p>` : ""}<ul class="vt-res" role="list" data-order="fixed" data-why="numbered">${v.rows.map((r) => `<li><span class="vt-name" data-names="off">${esc(r.name)}</span><span class="vt-n">${esc(o.num(r.votes))} · ${esc(o.pct(r.share_bp))}${r.won ? ` · <strong>${esc(t("vt_won"))}</strong>` : r.gone ? ` · ${esc(t("vt_gone"))}` : ""}</span>${r.people?.length ? vtTeam(r.people, o) : ""}${vtBar(o, r.share_bp)}</li>`).join("")}</ul>
    <dl class="vt-facts"><div><dt>${esc(t("vt_turnout"))}</dt><dd>${esc(o.pct(v.turnout_bp))}</dd></div>${v.blank === null ? "" : `<div><dt>${esc(t("vt_blank"))}</dt><dd>${esc(o.num(v.blank))}</dd></div>`}${v.other ? `<div><dt>${esc(t("vt_other_names"))}</dt><dd>${esc(o.num(v.other))}</dd></div>` : ""}</dl><p class="vt-note"><span>${esc(t("vt_not_counted", { n: o.num(v.not_counted) }))}</span></p>`)
    + (v.groups.length || v.hidden ? vtCard(`<h2>${esc(t("vt_by_group"))} · ${esc(t("vt_turnout"))}</h2><ul class="vt-res" role="list" data-order="fixed" data-why="numbered">${v.groups.map((g) => `<li><span class="vt-name" data-names="off">${esc(g.name)}</span><span class="vt-n">${esc(o.pct(g.turnout_bp))}</span>${vtBar(o, g.turnout_bp)}</li>`).join("")}</ul>${v.hidden ? `<p class="vt-note"><span>${esc(t("vt_hidden"))}</span></p>` : ""}`) : "");
}
export function vtPetitionHtml(v: { title: string; text: string; signed: number; goal: number; mine: boolean; name: boolean; open: boolean }, o: VtLook): string {
  const { t, esc } = o; return vtCard(`${vtHead(o, t("vt_petition"), v.title)}<p data-names="off">${esc(v.text)}</p><p class="vt-lead">${esc(t("vt_signed", { n: o.num(v.signed), goal: o.num(v.goal) }))}</p>${vtBar(o, Math.min(10000, Math.floor(v.signed * 10000 / v.goal)))}${v.signed >= v.goal ? vtSay(o, "success", t("vt_reached")) : ""}
    ${!v.open ? vtSay(o, "info", t("vt_closed")) : v.mine ? `${vtSay(o, "success", t("vt_you_signed"))}<div class="vt-acts">${vtBtn(o, "unsign", t("vt_unsign"), false, vtOff(o))}</div>` : `<label class="vt-large"><input type="checkbox" data-act="vt:name"${v.name ? " checked" : ""}><span>${esc(t("vt_show_name"))}</span></label><div class="vt-acts">${vtBtn(o, "sign", t("vt_sign"), true, vtOff(o))}</div>`}`);
}
export function vtContestHtml(v: { title: string; choices: readonly VtChoice[]; picked: number; free: boolean; count: number; price: string; pay: "" | "sent" | "confirmed" | "failed"; soon: string }, o: VtLook): string {
  const { t, esc } = o; return vtCard(`${vtHead(o, t("vt_contest"), v.title)}<ul class="vt-list" role="list" data-order="fixed" data-why="law">${v.choices.map((c, i) => `<li><label class="vt-row${v.picked === i ? " on" : ""}"><input type="radio" name="vtStall" data-act="vt:stall:${i}"${v.picked === i ? " checked" : ""}><span class="vt-who"><span class="vt-name" data-names="off">${esc(c.name)}</span></span></label></li>`).join("")}</ul>
    ${v.free ? `<div class="vt-acts">${vtBtn(o, "free", t("vt_free"), true, v.picked < 0 ? ` disabled data-why="${esc(t("vt_e_too_few"))}"` : vtOff(o))}</div>` : vtSay(o, "success", t("vt_free_done"))}`)
    + vtCard(`<h2>${esc(t("vt_buy", { n: v.count }))}</h2>${v.soon || `<p class="vt-lead">${esc(v.price)}</p>${v.pay ? `<p class="vt-note" role="status">${o.icon(`status-${v.pay}`)}<span>${esc(t(`st_${v.pay}`))}</span></p>` : ""}${v.pay === "sent" ? "" : `<div class="vt-acts">${vtBtn(o, "buy", t("vt_buy", { n: v.count }), false, v.picked < 0 ? ` disabled data-why="${esc(t("vt_e_too_few"))}"` : vtOff(o))}</div>`}`}<p class="vt-note"><span>${esc(t("vt_paid_note"))}</span></p>`);
}

// ---- in a room, in a meeting, and the organisation's own page ---------------------------------------------------------------------------
/** The square code on a meeting's screen leads here: a person on the voter list asks for their own link. The answer is the same for everybody. */
export function vtMeetHtml(v: { title: string; from: string; closes: number | null; ref: string; contact: string; sent: boolean }, o: VtLook): string {
  const { t, esc } = o; return vtCard(`${vtHead(o, v.from, v.title)}${v.closes === null ? "" : `<p class="vt-note">${o.icon("ui-info")}<span>${esc(t("vt_closes", { when: o.when(v.closes) }))}</span></p>`}<h2>${esc(t("vt_meet"))}</h2><p>${esc(t("vt_meet_rule"))}</p>${v.sent ? vtSay(o, "info", t("vt_lost_done")) : `${vtField(o, "vtRef", t("vt_ref"), v.ref, "M-0412")}${vtField(o, "vtContact", t("vt_contact"), v.contact, "name@example.com", " data-sensitive")}<div class="vt-acts">${vtBtn(o, "lost", t("vt_meet_ask"), true, vtOff(o))}</div>`}`);
}
/** The organisation's own page: only the votes it chose to show, open ones first. It never shows who may vote. */
export function vtHomeHtml(v: { from: string; logo?: string | null; votes: readonly { id: string; title: string; is: "open" | "soon" | "results"; opens: number; closes: number }[] }, o: VtLook): string {
  const { t, esc } = o; return vtCard(`${vtHead(o, t("vt_votes_all"), v.from, v.logo)}${v.votes.length ? "" : `<p>${esc(t("vt_home_none"))}</p>`}`) + v.votes.map((x) => vtCard(`<h2 data-names="off">${esc(x.title)}</h2><p class="vt-note">${o.icon(x.is === "results" ? "ui-check" : "ui-info")}<span>${esc(x.is === "open" ? t("vt_closes", { when: o.when(x.closes) }) : x.is === "soon" ? t("vt_opens", { when: o.when(x.opens) }) : t("vt_certified"))}</span></p>${x.is === "soon" ? "" : `<div class="vt-acts">${x.is === "open" ? vtBtn(o, `ask:${x.id}`, t("vt_meet_ask"), true) : vtBtn(o, "go:results", t("vt_mine_results"))}</div>`}`)).join("")
    + (v.votes.some((x) => x.is === "open") ? `<p class="vt-note"><span>${esc(t("vt_meet_rule"))}</span></p>` : "");
}
/** The start of a tablet in a room: only a code from the helper opens a ballot. */
export function vtRoomCodeHtml(v: { title: string; from: string; room: string; typed: string; why: "" | "code" | "wait" }, o: VtLook): string {
  const { t, esc } = o; return vtCard(`${vtHead(o, v.from, v.title)}<p class="vt-note"><span data-names="off">${esc(v.room)}</span></p>${vtField(o, "vtRoom", t("vt_rm_code"), v.typed, "K7Q 2M9", ' dir="ltr" data-sensitive data-secret autocapitalize="characters" spellcheck="false" maxlength="9"', v.why ? { text: t(v.why === "wait" ? "vt_rm_wait" : "vt_rm_bad") } : null)}<div class="vt-acts">${vtBtn(o, "room", t("vt_begin"), true, v.why === "wait" ? ` disabled data-why="${esc(t("vt_rm_wait"))}"` : vtOff(o))}</div><p class="vt-note">${o.icon("ui-lock")}<span>${esc(t("vt_secret"))}</span></p>`);
}
/** The end of a vote on a tablet in a room: the receipt as a square code for the voter's own phone, and nothing stays behind. */
export function vtRoomDoneHtml(v: { title: string; receipt: string }, o: VtLook): string {
  const { t, esc } = o; return vtCard(`${vtHead(o, v.title, t("vt_voted"))}${vtSay(o, "success", t("vt_rm_done"))}<h2>${esc(t("vt_receipt"))}</h2><div class="vt-qr">${qrSvg(v.receipt, t("vt_receipt"), esc)}</div><p dir="ltr" class="vt-code">${esc(v.receipt.slice(0, 16).replace(/(.{8})/g, "$1 ").trim())} …</p><p class="vt-note"><span>${esc(t("vt_receipt_note"))}</span></p><div class="vt-acts">${vtBtn(o, "print", t("vt_print"))}${vtBtn(o, "next", t("vt_rm_next"), true)}</div>`);
}
