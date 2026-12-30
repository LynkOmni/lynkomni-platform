/** The one shared part for LynkFeedback (FEEDBACK UPDATE, owner 2026-12-17): Suggest an improvement and Rate this service in every
 *  service (the device shell's help and account menus, every app's service menu, the website) and the public ideas board on
 *  lynkomni.com/feedback. Rules come only from catalog/ideas.v1.json through ideaslive.ts; words fk_ in web/ideas. Always skippable:
 *  every form and rating has Not now or Skip, and nothing waits for it. Ratings are seen only by LynkOmni staff, never on the board. */
import { noticeHtml } from "./errorbox.js";
import { IDEAS, IDEA_SERVICES } from "./ideas.generated.js";
import { LiveIdeas, idStarWord } from "./ideaslive.js";
import type { Idea, IdKind, IdStatus, IdContext } from "./ideaslive.js";

type T = (key: string, vars?: Record<string, string | number>) => string;
type Icon = (id: string) => string;
const idEsc = (v: string): string => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export type IdMode = "" | "suggest" | "rate" | "sent" | "rated" | "fault";

/** The sample ideas a demo page shows on the board (labelled Sample), from words so they read in every language. */
/** The words for what went wrong; a person never meets a staff-only refusal, so anything else reads as "no longer on the board". */
const ID_ERR_WORDS = ["too_many", "signed_in_only", "empty", "no_screenshot_here", "not_found", "not_a_rating", "private_words", "already_moving"];
const idErrWord = (code: string): string => (ID_ERR_WORDS.includes(code) ? `fk_${code}` : "fk_not_found");
const ID_SAMPLES: { key: string; service: string; status: IdStatus; votes: number; country: string; kind: IdKind }[] = [
  { key: "fk_s1", service: "lynkpos", status: "in_progress", votes: 41, country: "RW", kind: "idea" },
  { key: "fk_s2", service: "lynkinv", status: "planned", votes: 27, country: "KE", kind: "missing" },
  { key: "fk_s3", service: "lynkchat", status: "done", votes: 63, country: "NG", kind: "hard_to_use" },
  { key: "fk_s4", service: "lynkacc", status: "under_review", votes: 12, country: "GH", kind: "idea" },
];

/** One person's way in to LynkFeedback on a page or device: the open sheet, what is being typed, and a sandbox LiveIdeas with samples. */
export class IdeasHost {
  mode: IdMode = "";
  service = "";
  kind: IdKind = "idea";
  title = ""; text = ""; follow = "";
  pub = true; anon = false; ctxYes = false;
  stars = 0;
  error = "";
  ref = "";
  low = false;
  L = new LiveIdeas();
  /** A page that can take a picture sets these (ts/src/ideaspage.ts); everywhere else an idea is sent in words. */
  pictureBox: (() => string) | null = null;
  picture: (() => string | null) | null = null;
  /** The idea's own page, where the host has one. */
  ideaLink: ((id: string, label: string) => string) | null = null;
  /** A sample idea's word key, so it reads in the visitor's language whatever language it was made in. */
  samples = new Map<string, string>();
  constructor(public person = "you", public context: () => IdContext = () => ({ service: "" }), en?: (key: string) => string, at = 0) {
    this.L.staff.set("lynkomni-staff", "feedback_lead");
    if (en) this.seed(en, at);
  }
  /** Sample public ideas so the board and Similar ideas have something to show; each is labelled Sample on screen. */
  seed(en: (key: string) => string, at: number): void {
    if (this.L.ideas.length) return;
    const t = en;
    ID_SAMPLES.forEach((s, i) => {
      const r = this.L.suggest(`sample${i}`, { kind: s.kind, service: s.service, title: en(s.key), text: "", lang: "en", country: s.country, public: true }, at - (i + 1) * 86400000);
      if (!r.ok || !("id" in r.value)) return;
      const id = r.value.id; this.samples.set(id, s.key); this.L.moderate("lynkomni-staff", id, true, at);
      for (let v = 1; v < s.votes; v++) this.L.get(id)!.votes.add(`v${i}-${v}`);
      const path: IdStatus[] = s.status === "done" ? ["planned", "in_progress", "done"] : s.status === "in_progress" ? ["planned", "in_progress"] : s.status === "planned" ? ["planned"] : [];
      path.forEach((st, j) => this.L.setStatus("lynkomni-staff", id, st, { note: t("fk_note_sample"), version: st === "done" ? "0.200.0" : undefined }, at - (i + 1) * 86400000 + (j + 1) * 3600000));
    });
    this.L.told = []; this.L.credits = [];
  }
  open(mode: "suggest" | "rate", service: string): void { this.mode = mode; this.service = service || "lynkomni"; this.error = ""; this.stars = 0; this.low = false; }
  close(): void { this.mode = ""; this.error = ""; this.title = ""; this.text = ""; this.follow = ""; this.stars = 0; this.kind = "idea"; }
  /** fk:<what>[:<value>]. True when the action was LynkFeedback's (the page then just redraws). */
  act(a: string, at: number): boolean {
    if (!a.startsWith("fk:")) return false;
    const [, k = "", v = ""] = a.split(":");
    switch (k) {
      case "suggest": this.open("suggest", v || this.context().service); return true;
      case "rate": this.open("rate", v || this.context().service); return true;
      case "kind": this.kind = (IDEAS.kinds as readonly string[]).includes(v) ? v as IdKind : this.kind; this.error = ""; return true;
      case "wrong": this.mode = "fault"; return true;
      case "public": this.pub = !this.pub; return true;
      case "anon": this.anon = !this.anon; return true;
      case "ctx": this.ctxYes = !this.ctxYes; return true;
      case "star": this.stars = Number(v) || 0; this.error = ""; return true;
      case "skip": case "close": case "notnow": this.close(); return true;
      case "vote": { const r = this.L.vote(this.person, v, at); this.error = r.ok ? "" : idErrWord(r.error); return true; }
      case "follow": { const i = this.L.get(v); if (i) this.L.follow(this.person, v, !i.followers.has(this.person)); return true; }
      case "send": {
        if (!this.title.trim()) { this.error = "fk_need_title"; return true; }
        const c = this.context();
        const r = this.L.suggest(this.person, { kind: this.kind, service: this.service, title: this.title, text: this.text, lang: c.language ?? "en", country: c.country ?? "", public: this.pub, anonymous: this.anon, contextYes: this.ctxYes, context: { ...c, service: this.service }, picture: this.picture?.() ?? null }, at);
        if (!r.ok) { this.error = idErrWord(r.error); return true; }
        this.ref = "id" in r.value ? r.value.id : ""; this.mode = "sent"; this.title = ""; this.text = ""; this.error = ""; return true;
      }
      case "rated": {
        if (!this.stars) { this.error = "fk_need_star"; return true; }
        const c = this.context();
        const r = this.L.rate(this.person, this.service, this.stars, { ...c, service: this.service }, at, this.follow.trim() ? { text: this.follow, lang: c.language ?? "en", country: c.country ?? "" } : undefined);
        if (!r.ok) { this.error = idErrWord(r.error); return true; }
        this.low = r.value.low.length > 0; this.mode = "rated"; this.follow = ""; this.error = ""; return true;
      }
    }
    return true;
  }
  /** Typing: fk:title, fk:text, fk:follow. True when the box was LynkFeedback's (no redraw needed: the typing stays). */
  input(name: string, value: string): boolean {
    if (name === "fk:title") { this.title = value.slice(0, 120); return true; }
    if (name === "fk:text") { this.text = value.slice(0, 2000); return true; }
    if (name === "fk:follow") { this.follow = value.slice(0, 200); return true; }
    return false;
  }
}

/** The service a screen belongs to, by its app address word or family id (catalog/products.v1.json); LynkOmni as a whole otherwise. */
export function ideasService(word: string): { service: string; name: string } {
  const s = IDEA_SERVICES[word];
  return s ? { service: s.family, name: s.name } : { service: "lynkomni", name: "LynkOmni" };
}
/** The two ways in, for a service menu, the help panel or the account menu. */
export function ideasLinksHtml(t: T, icon: Icon, service: string, cls = "fk-links"): string {
  return `<div class="${cls}"><button type="button" class="fk-link" data-act="fk:suggest:${idEsc(service)}">${icon("ui-bolt")}<span>${idEsc(t("fk_suggest"))}</span></button><button type="button" class="fk-link" data-act="fk:rate:${idEsc(service)}">${icon("ui-chart")}<span>${idEsc(t("fk_rate"))}</span></button></div>`;
}

const idField = (id: string, name: string, label: string, hint: string, value: string, long: boolean | "search" = false): string => long === "search"
  ? `<label class="field fk-field" for="${id}"><span>${idEsc(label)}</span><input type="search" id="${id}" data-in="${name}" value="${idEsc(value)}" placeholder="${idEsc(hint)}" autocomplete="off" data-recents></label>`
  : long
  ? `<label class="field fk-field" for="${id}"><span>${idEsc(label)}</span><textarea id="${id}" data-in="${name}" rows="3" placeholder="${idEsc(hint)}" data-draft>${idEsc(value)}</textarea></label>`
  : `<label class="field fk-field" for="${id}"><span>${idEsc(label)}</span><input type="text" id="${id}" data-in="${name}" value="${idEsc(value)}" placeholder="${idEsc(hint)}" autocomplete="off"></label>`;
const idSwitch = (act: string, on: boolean, label: string): string => `<button type="button" class="fk-switch" role="switch" aria-checked="${on}" data-act="${act}"><span class="fk-sw" aria-hidden="true"></span><span>${idEsc(label)}</span></button>`;
/** What went wrong, through the one shared notice part: a missing title takes the person to the title box; the rest say in their
 *  own words what to do (choose a number or Skip, try again in an hour). */
const idErr = (t: T, key: string): string => !key ? ""
  : key === "fk_need_title" || key === "fk_empty" ? noticeHtml(t, { level: "error", text: t(key), field: "fkTitle", fix: { label: t("fk_title"), focus: "fkTitle" }, cls: "fk-notice" })
  : noticeHtml(t, { level: "warning", text: t(key), cls: "fk-notice" });

/** The open sheet's inside (the host page puts it in its own sheet or dialog): Suggest an improvement, Rate this service, or the thanks. */
export function ideasSheetHtml(H: IdeasHost, t: T, icon: Icon, serviceName: (s: string) => string): string {
  const svc = serviceName(H.service);
  if (H.mode === "suggest") {
    const kinds = IDEAS.kinds.map((k) => `<button type="button" class="fk-chip" aria-pressed="${k === H.kind}" data-act="fk:kind:${k}">${idEsc(t(`fk_kind_${k}`))}</button>`).join("");
    const simHtml = `<div id="fkSim" aria-live="polite">${ideasSimilarHtml(H, t, icon, serviceName)}</div>`;
    return `<section class="fk-sheet" aria-labelledby="fkT"><h2 id="fkT">${idEsc(t("fk_suggest"))}</h2><p class="fk-for">${idEsc(svc)}</p>
      <fieldset class="fk-kinds"><legend>${idEsc(t("fk_what"))}</legend>${kinds}</fieldset>
      <p class="fk-wrong"><button type="button" class="fk-textbtn" data-act="fk:wrong">${icon("ui-warning")}<span>${idEsc(t("fk_wrong"))}</span></button></p>
      ${idField("fkTitle", "fk:title", t("fk_title"), t("fk_title_hint"), H.title)}${idField("fkText", "fk:text", t("fk_text"), t("fk_text_hint"), H.text, true)}${simHtml}${H.pictureBox?.() ?? ""}
      <div class="fk-switches">${idSwitch("fk:public", H.pub, t("fk_public"))}${H.pub ? idSwitch("fk:anon", H.anon, t("fk_anon")) : ""}${idSwitch("fk:ctx", H.ctxYes, t("fk_ctx"))}</div>${idErr(t, H.error)}
      <div class="fk-actions"><button type="button" class="fk-primary" data-act="fk:send">${idEsc(t("fk_send"))}</button><button type="button" class="fk-secondary" data-act="fk:notnow">${idEsc(t("fk_not_now"))}</button></div></section>`;
  }
  if (H.mode === "rate") {
    const stars = IDEAS.rating.scale.map((s) => `<button type="button" class="fk-star" aria-pressed="${s <= H.stars && H.stars > 0}" data-act="fk:star:${s}" aria-label="${s}, ${idEsc(t(`fk_star_${idStarWord(s)}`))}"><strong aria-hidden="true">${s}</strong><span>${idEsc(t(`fk_star_${idStarWord(s)}`))}</span></button>`).join("");
    return `<section class="fk-sheet" aria-labelledby="fkT"><h2 id="fkT">${idEsc(t("fk_rate"))}</h2><p class="fk-for">${idEsc(t("fk_rate_q", { service: svc }))}</p>
      <div class="fk-stars" role="group" aria-label="${idEsc(t("fk_rate"))}">${stars}</div>${H.stars ? `<p class="fk-chosen">${idEsc(t(`fk_star_${idStarWord(H.stars)}`))}</p>` : ""}
      ${idField("fkFollow", "fk:follow", t("fk_follow"), t("fk_follow_hint"), H.follow)}<p class="fk-note">${icon("ui-lock")}<span>${idEsc(t("fk_private_note"))}</span></p>${idErr(t, H.error)}
      <div class="fk-actions"><button type="button" class="fk-primary" data-act="fk:rated">${idEsc(t("fk_send"))}</button><button type="button" class="fk-secondary" data-act="fk:skip">${idEsc(t("fk_skip"))}</button></div></section>`;
  }
  if (H.mode === "sent") return `<section class="fk-sheet fk-done" aria-labelledby="fkT"><h2 id="fkT">${icon("ui-check")}<span>${idEsc(t("fk_sent"))}</span></h2><p class="fk-ref">${idEsc(t("fk_sent_ref", { ref: H.ref }))}</p><div class="fk-actions"><button type="button" class="fk-primary" data-act="fk:close">${idEsc(t("fk_done"))}</button></div></section>`;
  if (H.mode === "rated") return `<section class="fk-sheet fk-done" aria-labelledby="fkT"><h2 id="fkT">${icon("ui-check")}<span>${idEsc(t("fk_rated"))}</span></h2>${H.low ? `<p>${idEsc(t("fk_low"))}</p><div class="fk-actions"><button type="button" class="fk-secondary" data-act="support:chat">${idEsc(t("fk_talk"))}</button><button type="button" class="fk-secondary" data-act="fk:suggest:${idEsc(H.service)}">${idEsc(t("fk_tell"))}</button></div>` : ""}<div class="fk-actions"><button type="button" class="fk-primary" data-act="fk:close">${idEsc(t("fk_done"))}</button></div></section>`;
  if (H.mode === "fault") return `<section class="fk-sheet" aria-labelledby="fkT"><h2 id="fkT">${idEsc(t("fk_wrong"))}</h2><p>${idEsc(t("fk_wrong_note"))}</p><div class="fk-actions"><button type="button" class="fk-primary" data-act="support:case">${idEsc(t("fk_open_case"))}</button><button type="button" class="fk-secondary" data-act="fk:suggest:${idEsc(H.service)}">${idEsc(t("fk_back"))}</button></div></section>`;
  return "";
}

/** A sample idea reads in the visitor's language; a real one as its author wrote it. */
export const ideaTitle = (H: IdeasHost, i: Idea, t: T): string => (H.samples.has(i.id) ? t(H.samples.get(i.id)!) : i.title);
export function ideaRow(H: IdeasHost, i: Idea, t: T, icon: Icon, serviceName: (s: string) => string, small = false, titled = true): string {
  const voted = i.votes.has(H.person), following = i.followers.has(H.person), last = i.notes[i.notes.length - 1];
  const sample = H.samples.has(i.id) ? `<span class="fk-sample">${idEsc(t("fk_sample"))}</span>` : "";
  const extra = last?.status === "done" && last.version ? `<span>${idEsc(t("fk_note_done", { version: last.version }))}</span>` : last?.status === "not_planned" && last.reason ? `<span>${idEsc(t("fk_reason", { reason: last.reason }))}</span>` : "";
  return `<li class="fk-idea${small ? " small" : ""}"><button type="button" class="fk-vote" aria-pressed="${voted}" data-act="fk:vote:${idEsc(i.id)}" aria-label="${idEsc(t(voted ? "fk_voted" : "fk_vote"))}, ${idEsc(t("fk_votes", { n: i.votes.size }))}">${icon("ui-plus")}<strong>${i.votes.size}</strong></button>
    <div class="fk-ideabody">${titled ? `<strong class="fk-ideat">${H.ideaLink ? H.ideaLink(i.id, ideaTitle(H, i, t)) : idEsc(ideaTitle(H, i, t))}</strong>` : ""}<span class="fk-meta"><span>${idEsc(serviceName(i.service))}</span><span class="fk-status st-${i.status}">${idEsc(t(`fk_status_${i.status}`))}</span>${extra}${sample}</span></div>
    ${small ? "" : `<button type="button" class="fk-follow" aria-pressed="${following}" data-act="fk:follow:${idEsc(i.id)}">${idEsc(t(following ? "fk_following" : "fk_follow_btn"))}</button>`}</li>`;
}

export interface BoardFilters { service: string; status: string; kind?: string; view?: "all" | "next"; sort: (typeof IDEAS.board.sorts)[number]; q: string }
/** Similar ideas for what has been typed so far: shown while typing, so a person votes instead of sending a copy. */
export function ideasSimilarHtml(H: IdeasHost, t: T, icon: Icon, serviceName: (s: string) => string): string {
  const sim = H.title.trim().length >= 3 ? H.L.similar(H.title + " " + H.text) : [];
  return sim.length ? `<section class="fk-similar" aria-labelledby="fkSimT"><h3 id="fkSimT">${idEsc(t("fk_similar"))}</h3><p class="fk-note">${idEsc(t("fk_similar_note"))}</p><ul>${sim.map((i) => ideaRow(H, i, t, icon, serviceName, true)).join("")}</ul></section>` : "";
}
/** After a key in the title or the text, only the similar list is drawn again: the boxes and the typing stay as they are. */
export function ideasTyped(root: ParentNode, H: IdeasHost, name: string, t: T, icon: Icon, serviceName: (s: string) => string): void {
  if (name !== "fk:title" && name !== "fk:text") return;
  const box = root.querySelector("#fkSim");
  if (box) box.innerHTML = ideasSimilarHtml(H, t, icon, serviceName);
}
/** The public ideas board (lynkomni.com/feedback): filters by service and status, search, sorts, Coming next, and every row with its
 *  status and dated outcome. Ratings are never on it. */
/** The board's list for the filters, with its empty state and a way to suggest the first idea. */
function ideasListHtml(H: IdeasHost, f: BoardFilters, t: T, icon: Icon, services: { id: string; name: string }[]): string {
  const name = (s: string): string => services.find((x) => x.id === s)?.name ?? s;
  const xs = H.L.board({ service: f.service || undefined, status: (f.status || undefined) as IdStatus | undefined, kind: (f.kind || undefined) as IdKind | undefined, sort: f.sort, q: f.q });
  return xs.length ? `<ul class="fk-list">${xs.map((i) => ideaRow(H, i, t, icon, name)).join("")}</ul>`
    : `<div class="fk-none"><p>${idEsc(t("fk_none"))}</p><button type="button" class="fk-primary" data-act="fk:suggest:${idEsc(f.service)}">${idEsc(t("fk_suggest"))}</button></div>`;
}
/** Typing in the board's search draws only the list again; the search box and its typing stay. */
export function ideasBoardTyped(root: ParentNode, H: IdeasHost, f: BoardFilters, t: T, icon: Icon, services: { id: string; name: string }[]): void {
  const box = root.querySelector("#fkList");
  if (box) box.innerHTML = ideasListHtml(H, f, t, icon, services);
}
export function ideasBoardHtml(H: IdeasHost, f: BoardFilters, t: T, icon: Icon, services: { id: string; name: string }[], heading = true): string {
  const name = (s: string): string => services.find((x) => x.id === s)?.name ?? s;
  const next = H.L.comingNext();
  const opt = (v: string, label: string, cur: string): string => `<option value="${idEsc(v)}"${v === cur ? " selected" : ""}>${idEsc(label)}</option>`;
  const sel = (id: string, name: string, label: string, opts: string): string => `<label class="field fk-field" for="${id}"><span>${idEsc(label)}</span><select id="${id}" data-in="${name}">${opts}</select></label>`;
  const filters = `<div class="fk-filters">${idField("fkQ", "fk:q", t("fk_search"), t("fk_search_hint"), f.q, "search")}
    ${sel("fkSvc", "fk:svc", t("fk_service"), opt("", t("fk_filter_all"), f.service) + services.map((s) => opt(s.id, s.name, f.service)).join(""))}
    ${sel("fkSt", "fk:st", t("fk_status"), opt("", t("fk_filter_all"), f.status) + IDEAS.board.statuses.map((s) => opt(s, t(`fk_status_${s}`), f.status)).join(""))}
    ${sel("fkKind", "fk:kindof", t("fk_what"), opt("", t("fk_filter_all"), f.kind ?? "") + IDEAS.kinds.map((k) => opt(k, t(`fk_kind_${k}`), f.kind ?? "")).join(""))}
    ${sel("fkSort", "fk:sort", t("fk_sort"), IDEAS.board.sorts.map((s) => opt(s, t(`fk_sort_${s}`), f.sort)).join(""))}</div>`;
  const list = ideasListHtml(H, f, t, icon, services);
  const coming = next.length ? `<section class="fk-coming" aria-labelledby="fkNext"><h3 id="fkNext">${idEsc(t("fk_coming"))}</h3><ul class="fk-list">${next.map((i) => ideaRow(H, i, t, icon, name, true)).join("")}</ul></section>` : "";
  const views = f.view ? `<nav class="fk-views" aria-label="${idEsc(t("fk_board"))}" data-order="fixed" data-why="most_used">${(["all", "next"] as const).map((v) => `<button type="button" class="fk-chip" aria-pressed="${f.view === v}" data-act="fk:view:${v}">${idEsc(t(v === "all" ? "fk_all_ideas" : "fk_coming"))}</button>`).join("")}</nav>` : "";
  if (f.view === "next") { const col = (s: IdStatus): string => { const xs = H.L.board({ status: s, sort: s === "done" ? "recently_done" : "most_voted" }).slice(0, 12); return `<section class="fk-col" aria-labelledby="fkC_${s}"><h3 id="fkC_${s}">${idEsc(t(`fk_status_${s}`))}</h3>${xs.length ? `<ul class="fk-list">${xs.map((i) => ideaRow(H, i, t, icon, name, true)).join("")}</ul>` : `<p class="fk-note">${idEsc(t("fk_col_none"))}</p>`}</section>`; }; return `<div class="fk-board">${views}<p class="fk-note">${idEsc(t("fk_plan_note"))}</p><div class="fk-next">${col("planned")}${col("in_progress")}${col("done")}</div></div>`; }
  const mine = H.L.mine(H.person).ideas;
  const mineHtml = mine.length ? `<section class="fk-mine" aria-labelledby="fkMine"><h3 id="fkMine">${idEsc(t("fk_mine"))}</h3><ul class="fk-list">${mine.map((i) => `<li class="fk-idea small"><div class="fk-ideabody"><strong class="fk-ideat">${H.ideaLink ? H.ideaLink(i.id, i.title) : idEsc(i.title)}</strong><span class="fk-meta"><span>${idEsc(name(i.service))}</span><span class="fk-status st-${i.status}">${idEsc(t(`fk_status_${i.status}`))}</span><code lang="en" dir="ltr">${idEsc(i.id)}</code></span></div></li>`).join("")}</ul></section>` : "";
  return `<div class="fk-board">${heading ? `<h2>${idEsc(t("fk_board"))}</h2>` : ""}${views}${filters}${idErr(t, H.error)}<div class="fk-cols"><div id="fkList" aria-live="polite">${list}</div><aside>${coming}${mineHtml}</aside></div></div>`;
}
