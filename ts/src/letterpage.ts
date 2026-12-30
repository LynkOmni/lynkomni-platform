/** LynkLetter on the website (catalog/letter.v1.json, engine ts/src/letterlive.ts): what each letter is about, joining with the lists a person chooses, the past
 *  letters, one letter's own page, and the reader's own choices behind the private link in every letter: lists, how often, language, a pause and leaving, without
 *  signing in. Drawn only here. Words lb_nl_ live in web/blog. Pages are plain strings (no DOM). */
import type { BlogPage } from "./blogview.js";
import { blockHtml, hero } from "./blogview.js";
import { emailFieldHtml } from "./emailfield.js";
import { noticeHtml } from "./errorbox.js";
import { LETTER } from "./letter.generated.js";
import type { LiveLetter, LtFreq, LtIssue, LtList } from "./letterlive.js";
import { esc } from "./shell.js";
import { link, reveal, SITE_ORIGIN } from "./site.js";

export const NEWS_PATH = "/blog/newsletter";
/** What a person chose on the page. `ref` is the reader of the private link; the cloud finds it by the code after the #, which is never sent in an address. */
export interface NewsPage { lt: LiveLetter; ref: string; lists: LtList[]; freq: LtFreq; email: string; valid: boolean; consent: boolean; tried: boolean; done: boolean; said: { ok: boolean; text: string } | null; langs: { code: string; name: string }[] }
export const newsPage = (lt: LiveLetter, ref: string, langs: NewsPage["langs"]): NewsPage => ({ lt, ref, lists: [], freq: "every_issue", email: "", valid: false, consent: false, tried: false, done: false, said: null, langs });
const NL_OFTEN: Record<LtFreq, string> = { every_issue: "lb_nl_every", weekly: "lb_sub_weekly", monthly: "lb_nl_month" };
const nlOpt = (P: BlogPage, type: "checkbox" | "radio", act: string, word: string, on: boolean, id = ""): string => `<label class="bl-opt"${id ? ` id="${id}"` : ""}>${type === "radio" ? '<input type="radio" name="nlOften"' : '<input type="checkbox"'} data-act="nl:${act}"${on ? " checked" : ""}><span>${esc(P.L.t(word))}</span></label>`;
const nlLists = (P: BlogPage, on: readonly LtList[]): string => `<fieldset class="bl-opts bl-grid"><legend>${esc(P.L.t("lb_nl_what"))}</legend>${LETTER.lists.map((l) => nlOpt(P, "checkbox", `list:${l}`, `lb_lt_list_${l}`, on.includes(l), l)).join("")}</fieldset>`;
const nlOften = (P: BlogPage, on: LtFreq): string => `<fieldset class="bl-opts"><legend>${esc(P.L.t("lb_sub_often"))}</legend>${LETTER.frequencies.map((f) => nlOpt(P, "radio", `often:${f}`, NL_OFTEN[f], f === on)).join("")}</fieldset>`;
const nlDate = (P: BlogPage, ms: number): string => new Intl.DateTimeFormat(P.L.locale, { dateStyle: "long", timeZone: "UTC" }).format(ms);

function nlJoin(P: BlogPage, N: NewsPage): string {
  const t = P.L.t, why = !N.tried ? "" : !N.lists.length ? noticeHtml(t, { level: "error", text: t("lb_nl_need_list"), how: t("lb_nl_what") }) : !N.valid ? noticeHtml(t, { level: "error", text: t("lb_sub_need_email"), field: "nlEmail", fix: { label: t("lb_sub_email"), focus: "nlEmail" } }) : !N.consent ? noticeHtml(t, { level: "error", text: t("lb_sub_need_consent"), fix: { label: t("lb_sub_consent_short"), focus: "nlConsent" } }) : "";
  return `<article class="ws-panel bl-sub">${N.done ? `<p class="ws-soon" role="status">${P.L.icon("ui-check")}<span>${esc(t("lb_sub_done"))}</span></p>` : `${nlLists(P, N.lists)}${nlOften(P, N.freq)}${emailFieldHtml({ t }, { id: "nlEmail", label: t("lb_sub_email"), text: N.email, submitted: N.tried })}
    <label class="bl-opt bl-consent"><input type="checkbox" id="nlConsent" data-act="nl:consent"${N.consent ? " checked" : ""}><span>${esc(t("lb_nl_consent"))}</span></label>${why}<p class="ws-ctas"><button type="button" class="ws-primary" data-act="nl:join" data-needs-email>${esc(t("lb_sub_btn"))}</button></p><p class="bl-meta"><span>${esc(t("lb_sub_note"))}</span></p>`}</article>`;
}
function nlPast(P: BlogPage, N: NewsPage): string {
  const t = P.L.t, l = N.lt.archive(); return `<h2 class="bl-h2">${esc(t("lb_nl_past"))}</h2>${l.length ? `<ul class="bl-rows" data-order="fixed" data-why="time_size">${l.map((i) => `<li>${link(`${NEWS_PATH}/${i.key}`, `<span class="bl-rowt"><strong>${esc(nlSay(P, i.subject))}</strong><span>${esc(t(`lb_lt_list_${i.list}`))} · ${esc(nlDate(P, i.sentAt ?? 0))}</span></span>`, "bl-row")}</li>`).join("")}</ul>` : `<p>${esc(t("lb_nl_none"))}</p>`}`;
}
/** A letter's words as the page shows any post: in the reader's language where a translation is there. */
const nlSay = (P: BlogPage, s: string): string => { const h = blockHtml(P, { k: "paragraph", text: s }); return h.slice(3, -4).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"); };
function nlOne(P: BlogPage, i: LtIssue): string { const t = P.L.t; return `${hero(P, [["/", t("ws_home")], ["/blog", "LynkBlog"], [NEWS_PATH, "LynkLetter"], [`${NEWS_PATH}/${i.key}`, nlSay(P, i.subject)]], nlSay(P, i.subject), nlSay(P, i.preheader))}${reveal(`<div class="bl-main"><p class="bl-meta"><span>${esc(t(`lb_lt_list_${i.list}`))}</span><span>${esc(nlDate(P, i.sentAt ?? 0))}</span><span class="chip">${esc(t("lb_sample"))}</span></p><article class="bl-body">${i.blocks.map((b) => blockHtml(P, b)).join("")}</article></div>`)}`; }
/** The reader's own page: no name and no address on it, because whoever holds the link can open it. */
function nlChoices(P: BlogPage, N: NewsPage): string {
  const t = P.L.t, r = N.lt.reader(N.ref), top = hero(P, [["/", t("ws_home")], ["/blog", "LynkBlog"], [NEWS_PATH, "LynkLetter"], [`${NEWS_PATH}/choices`, t("lb_nl_choices")]], t("lb_nl_choices"), t("lb_nl_private")), said = N.said ? noticeHtml(t, N.said.ok ? { level: "success", text: t(N.said.text) } : { level: "error", text: t(N.said.text), how: t("lb_nl_what") }) : "";
  if (!r || (r.state !== "confirmed" && r.state !== "paused")) return `${top}${reveal(`<article class="ws-panel bl-sub"><p role="status">${esc(t("lb_nl_left"))}</p><p class="ws-ctas">${link(NEWS_PATH, esc(t("lb_sub_btn")), "ws-ghost")}</p></article>`)}`;
  const paused = r.state === "paused", num = (n: number): string => new Intl.NumberFormat(P.L.locale).format(n);
  return `${top}${reveal(`${said}<article class="ws-panel bl-sub">${nlLists(P, r.lists)}${nlOften(P, r.freq)}<label class="field"><span>${esc(t("lb_nl_lang"))}</span><select data-in="nl:lang" data-order="fixed" data-why="anchors">${N.langs.map((x) => `<option value="${esc(x.code)}" lang="${esc(x.code)}"${x.code === r.lang ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
    ${paused ? `<p role="status">${esc(t("lb_nl_paused", { date: nlDate(P, r.pausedUntil ?? 0) }))}</p>` : ""}<p class="ws-ctas">${paused ? `<button type="button" class="ws-primary" data-act="nl:resume">${esc(t("cw_start_again"))}</button>` : LETTER.limits.pause_days.map((n) => `<button type="button" class="ws-ghost" data-act="nl:pause:${n}">${esc(t("lb_nl_pause", { n: num(n) }))}</button>`).join("")}<button type="button" class="ws-ghost" data-act="nl:leave">${esc(t("lb_nl_leave"))}</button></p></article>`)}`;
}
/** The page for a LynkLetter address, or null when there is none. */
export function newsHtml(P: BlogPage, N: NewsPage, path: string): string | null {
  const t = P.L.t; if (path === `${NEWS_PATH}/choices`) return nlChoices(P, N);
  if (path === NEWS_PATH) return `${hero(P, [["/", t("ws_home")], ["/blog", "LynkBlog"], [NEWS_PATH, "LynkLetter"]], "LynkLetter", t("lb_nl_lead"))}${reveal(nlJoin(P, N))}${reveal(nlPast(P, N))}`;
  const i = N.lt.archive().find((x) => path === `${NEWS_PATH}/${x.key}`); return i ? nlOne(P, i) : null;
}
export function newsFacts(P: BlogPage, N: NewsPage, path: string): { title: string; description: string; canonical: string; data: null } { const i = N.lt.archive().find((x) => path === `${NEWS_PATH}/${x.key}`), t = P.L.t; return { title: i ? nlSay(P, i.subject) : path.endsWith("/choices") ? t("lb_nl_choices") : "LynkLetter", description: i ? nlSay(P, i.preheader) : t("lb_nl_lead"), canonical: `${SITE_ORIGIN}${path}`, data: null }; }
/** A list chosen by the page a person came from, such as the documentation for developers. */
export function newsPick(N: NewsPage, list: string): void { if ((LETTER.lists as readonly string[]).includes(list) && !N.lists.includes(list as LtList)) N.lists.push(list as LtList); }
/** One press. `here` is the page it is on: on the choices page each press is kept at once. True when the page is drawn again. */
export function newsAct(N: NewsPage, here: string, act: string, now: number, o: { lang: string; tzMin: number }): boolean {
  const [, k = "", v = ""] = act.split(":"), own = here === `${NEWS_PATH}/choices`, r = N.lt.reader(N.ref), say = (x: { ok: boolean; why?: string }): boolean => { N.said = { ok: x.ok, text: x.ok ? "lb_ok_saved" : x.why === "lists" ? "lb_nl_need_list" : "lb_err_state" }; return true; }, flip = (l: readonly LtList[]): LtList[] => (l.includes(v as LtList) ? l.filter((x) => x !== v) : [...l, v as LtList]);
  if (k === "list") { if (own && r) return say(N.lt.prefs(N.ref, now, { lists: flip(r.lists) })); N.lists = flip(N.lists); return true; }
  if (k === "often") { if (own && r) return say(N.lt.prefs(N.ref, now, { freq: v as LtFreq })); N.freq = v as LtFreq; return true; }
  if (k === "consent") { N.consent = !N.consent; return false; }
  if (k === "join") { N.tried = true; if (N.lists.length && N.valid && N.consent) { const ref = `new${N.lt.readers.size}`; if (N.lt.subscribe(ref, N.lists, o.lang, o.tzMin, true, now).ok) N.lt.reader(ref)!.freq = N.freq; N.done = true; } return true; }
  if (!own) return false;
  if (k === "lang") return say(N.lt.prefs(N.ref, now, { lang: v })); if (k === "pause") return say(N.lt.pause(N.ref, now, Number(v))); if (k === "resume") { N.lt.resume(now, N.ref); return say({ ok: true }); } if (k === "leave") { N.lt.unsubscribe(N.ref, now); N.said = null; return true; } return false;
}
