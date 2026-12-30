/** LynkBlog's staff desk (staff.lynkomni.com/blog), kept apart from the public pages of ts/src/blogview.ts so that a reader never downloads it
 *  (LITE UPDATE 96). The rules of both are in catalog/blog.v1.json and ts/src/bloglive.ts. */
import { BLOG } from "./blog.generated.js";
import { blRivals, LiveBlog, blSlug, blChecks, blNeedsClaims } from "./bloglive.js";
import { BLOG_RIVALS } from "./blogrivals.generated.js";
import type { BlBlock, BlPost, BlProblem, BlTopic, BlSubscriber, BlState, BlKind } from "./bloglive.js";
import { esc } from "./shell.js";
import { blDeskList, blMore, blPostPanels, blPostPreview, blTools } from "./blogedit.js";
import type { BlogDeskMore } from "./blogedit.js";
import { letterIssuesHtml, letterDraw } from "./letterdesk.js";
import type { LetterDesk } from "./letterdesk.js";
import type { SiteData } from "./site.js";
import { hintFor } from "./hints.js";
import { BL_TOPICS } from "./blogview.js";

type BdT = (k: string, vars?: Record<string, string | number>) => string;
const BD = BLOG;
blRivals.names = BLOG_RIVALS;                  // the desk checks posts and letters for them; no public page brings this file in
// ---------------------------------------------------------------------------------------------------------------------------------
// The staff desk at staff.lynkomni.com/blog

export type DeskTab = "posts" | "review" | "letter" | "figures" | "log";
export interface DeskForm { title: string; description: string; slug: string; kind: BlKind; topic: BlTopic; blocks: BlBlock[] }
export interface Desk {
  t: BdT; en: BdT; icon: (id: string) => string; locale: string; blog: LiveBlog; site: SiteData; me: string; now: number;
  tab: DeskTab; open: string | null; form: DeskForm | null; reason: string; note: string; when: string; drafts: Record<string, string[]>;
  subs: BlSubscriber[]; msg: { level: "success" | "error" | "info" | "warning"; text: string } | null; addKind: BlBlock["k"];
  /** LynkLetter's issues and readers (ts/src/letterlive.ts), with the issue open in the Email tab. */
  letter?: LetterDesk;
  /** What the desk remembers around a post: finding, the preview, versions, notes, translations (ts/src/blogedit.ts). */
  more?: BlogDeskMore;
}
export const deskForm = (p: BlPost): DeskForm => ({ title: p.title, description: p.description, slug: p.slug, kind: p.kind, topic: p.topic, blocks: JSON.parse(JSON.stringify(p.blocks)) as BlBlock[] });
const stateChip = (D: Desk, s: BlState): string => `<span class="chip bl-st ${s}">${esc(D.t(`lb_state_${s}`))}</span>`;
const nameOfStaff = (D: Desk, id: string): string => D.blog.staff.find((s) => s.id === id)?.name ?? id;
const dday = (D: Desk, ms: number): string => { try { return new Intl.DateTimeFormat(D.locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(ms); } catch { return new Date(ms).toISOString(); } };
function deskList(D: Desk, ps: BlPost[]): string {
  if (!ps.length) return `<p class="bl-none">${esc(D.t("lb_none"))}</p>`;
  return `<ul class="bl-rows">${ps.map((p) => `<li><button type="button" class="bl-row" data-act="bd:open:${p.key}"><span class="bl-rowt"><strong>${esc(p.title)}</strong><span>${esc(D.t(`lb_kind_${p.kind}`))} · ${esc(D.t(`lb_topic_${p.topic}`))} · ${esc(nameOfStaff(D, p.writer))}${p.state === "scheduled" ? ` · ${esc(dday(D, p.scheduledAt ?? 0))}` : p.publishedAt ? ` · ${esc(dday(D, p.publishedAt))}` : ""}</span></span>${stateChip(D, p.state)}</button></li>`).join("")}</ul>`;
}
/** `ns` is bd for a post and bd:lt for a letter: the same parts, the same editor. */
function blockEditor(D: Desk, b: BlBlock, i: number, n: number, locked: boolean, ns = "bd"): string {
  const t = D.t, dis = locked ? ' disabled data-why="shown"' : "";   // the post's state chip beside the heading says why it is locked
  const area = (val: string): string => `<label class="field" for="blB${i}"><span>${esc(t("lb_text"))}</span><textarea id="blB${i}" data-in="${ns}:block:${i}" rows="3" placeholder="${esc(t("lb_hint_text"))}"${dis} data-draft>${esc(val)}</textarea></label>${locked || b.k === "code" || b.k === "heading" ? "" : blTools(D, i, ns)}`;
  let inner = "";
  if (b.k === "button" || b.k === "table" || b.k === "heading" || b.k === "image" || b.k === "fact") inner = blMore(D, b, i, dis, ns);
  if (b.k === "heading" || b.k === "paragraph" || b.k === "quote" || b.k === "callout" || b.k === "code") inner += area(b.text);
  else if (b.k === "list") inner = area(b.items.join("\n"));
  else if (b.k === "image") inner += `<label class="field" for="blA${i}"><span>${esc(t("lb_alt"))}</span><input type="text" id="blA${i}" data-in="${ns}:alt:${i}" value="${esc(b.alt)}" placeholder="${esc(t("lb_s_alt"))}"${dis}></label>`;
  else if (b.k === "product") inner = `<label class="field"><span>${esc(t("lb_block_product"))}</span><select data-in="${ns}:family:${i}"${dis}>${D.site.products.map((p) => `<option value="${esc(p.family)}"${p.family === b.family ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>`;
  else if (b.k === "fact") inner = `<label class="field"><span>${esc(t("lb_block_fact"))}</span><select data-in="${ns}:fact:${i}"${dis}>${[...BD.facts].map((f) => `<option value="${f}"${f === b.fact ? " selected" : ""}>${esc(f === "price" ? t("lb_price", { price: "…" }) : t(`lb_fact_${f}`, { n: "…" }))}</option>`).join("")}</select></label>${inner}`;
  const tools = locked ? "" : `<span class="bl-tools"><button type="button" class="btn ghost" data-act="${ns}:up:${i}"${i === 0 ? " disabled" : ""}>${esc(t("lb_up"))}</button><button type="button" class="btn ghost" data-act="${ns}:down:${i}"${i === n - 1 ? " disabled" : ""}>${esc(t("lb_down"))}</button><button type="button" class="btn ghost" data-act="${ns}:remove:${i}">${esc(t("lb_remove"))}</button></span>`;
  return `<li class="bl-block" id="blk-${i}" tabindex="-1"><div class="bl-blockhead"><strong>${esc(t(`lb_block_${b.k}`))}</strong>${tools}</div>${inner}</li>`;
}
function checksHtml(D: Desk, ps: BlProblem[]): string {
  if (!ps.length) return `<p class="bl-ok">${D.icon("ui-check")}<span>${esc(D.t("lb_checks_ok"))}</span></p>`;
  return `<ul class="bl-checks">${ps.map((x) => `<li class="${x.level}">${D.icon(x.level === "error" ? "ui-warning" : "ui-info")}<span>${esc(D.t(`lb_chk_${x.check}`))}</span>${x.block !== null ? `<button type="button" class="btn ghost" data-act="bd:goto:${x.block}">${esc(D.t("lb_fix"))}</button>` : ""}</li>`).join("")}</ul>`;
}
function actionsHtml(D: Desk, p: BlPost): string {
  const t = D.t, role = D.blog.staff.find((s) => s.id === D.me)?.role ?? "support", R = BD.roles[role], st = p.state;
  const b = (act: string, word: string, ghost = false): string => `<button type="button" class="btn${ghost ? " ghost" : ""}" data-act="${act}">${esc(t(word))}</button>`;
  const out: string[] = [];
  if ((st === "draft" || st === "changes_asked") && R.edits) out.push(b("bd:save", "lb_save", true), b("bd:submit", "lb_submit"));
  if (st === "in_review" && R.approves) out.push(b("bd:approve", "lb_approve"));
  if (st === "in_review" && R.claims && blNeedsClaims(p)) out.push(b("bd:claims", "lb_approve_claims"));
  if (st === "in_review" && (R.approves || R.claims)) out.push(`<label class="field" for="blReason"><span>${esc(t("lb_reason"))}</span><input type="text" id="blReason" data-in="bd:reason" value="${esc(D.reason)}" placeholder="${esc(t("lb_hint_reason"))}"></label>`, b("bd:back", "lb_send_back", true));
  if (st === "approved" && R.publishes) out.push(`<label class="field" for="blWhen"><span>${esc(t("lb_when"))}</span><input type="text" data-date="when" id="blWhen" data-in="bd:when" value="${esc(D.when)}" placeholder="${esc(hintFor("when", t, D.locale))}"></label>`, b("bd:schedule", "lb_schedule", true), b("bd:publish", "lb_publish"));
  if (st === "scheduled" && R.publishes) out.push(b("bd:unschedule", "lb_unschedule", true), b("bd:publish", "lb_publish"));
  if (st === "published" && R.edits && !p.pending) out.push(`<label class="field" for="blNote"><span>${esc(t("lb_note"))}</span><input type="text" id="blNote" data-in="bd:note" value="${esc(D.note)}" placeholder="${esc(t("lb_hint_note"))}"></label>`, b("bd:correct", "lb_correct", true));
  if (st === "published" && p.pending && R.approves) out.push(b("bd:approvefix", "lb_approve_correction"));
  if (st === "published" && R.publishes) out.push(b("bd:feature", "lb_feature", true), `<label class="field"><span>${esc(t("lb_forward"))}</span><select data-in="bd:to"><option value="" data-place="first">LynkBlog</option>${D.blog.published().filter((x) => x.key !== p.key).map((x) => `<option value="${esc(x.slug)}"${D.more?.to === x.slug ? " selected" : ""}>${esc(x.title)}</option>`).join("")}</select></label>`, b("bd:archive", "lb_archive", true));
  if (R.writes) out.push(b("bd:copy", "lb_lt_again", true));
  if ((st === "draft" || st === "changes_asked") && R.edits) out.push(b("bd:bin", "lb_bin", true));
  return out.length ? `<div class="bl-actions">${out.join("")}</div>` : "";
}
function editorHtml(D: Desk, p: BlPost): string {
  const t = D.t, f = D.form!, locked = !(p.state === "draft" || p.state === "changes_asked" || p.state === "published"), probs = blChecks({ ...p, ...f }, D.blog.posts, D.blog.facts);
  const sel = (key: string, label: string, opts: readonly string[], val: string, word: (o: string) => string): string => `<label class="field"><span>${esc(t(label))}</span><select data-in="bd:${key}"${locked ? ' disabled data-why="shown"' : ""}>${opts.map((o) => `<option value="${o}"${o === val ? " selected" : ""}>${esc(word(o))}</option>`).join("")}</select></label>`;
  const approvals = `<p class="bl-meta">${p.editor ? `<span>${esc(t("lb_approved_by", { name: nameOfStaff(D, p.editor.by) }))}</span>` : `<span>${esc(t("lb_waiting_for", { part: t("lb_part_editor") }))}</span>`}${blNeedsClaims(p) ? (p.claims ? `<span>${esc(t("lb_approved_by", { name: nameOfStaff(D, p.claims.by) }))}</span>` : `<span>${esc(t("lb_waiting_for", { part: t("lb_part_claims") }))}</span>`) : ""}</p>`;
  const sug = Object.entries(D.drafts).map(([k, xs]) => `<div class="bl-sug"><p class="bl-label">${D.icon("ui-bolt")}<span>${esc(t("lb_suggested"))} · ${esc(t(`lb_draft_${k}`))}</span></p><ul>${xs.map((x) => `<li><span>${esc(x)}</span>${(k === "titles" || k === "description") && !locked ? `<button type="button" class="btn ghost" data-act="bd:use:${k === "titles" ? "title" : "description"}:${xs.indexOf(x)}:${k}">${esc(t("lb_use"))}</button>` : ""}</li>`).join("")}</ul></div>`).join("");
  const trs = Object.entries(p.translations), panels = blPostPanels(D, p);
  return `<section class="bl-editor" aria-labelledby="blEd"><div class="bl-edhead"><button type="button" class="btn ghost" data-act="bd:close">${D.icon("ui-arrow-left")}<span>${esc(t("lb_back"))}</span></button><h2 id="blEd">${esc(p.title)}</h2>${stateChip(D, p.state)}</div>${approvals}
    ${p.state === "published" ? `<p class="bl-meta"><span>${esc(t("lb_published", { date: dday(D, p.publishedAt ?? 0) }))}</span><span><code lang="en" dir="ltr">lynkomni.com/blog/${esc(p.slug)}</code></span></p>` : ""}
    ${p.state === "scheduled" ? `<p class="bl-meta"><span>${esc(t("lb_ok_scheduled"))}</span><span>${esc(dday(D, p.scheduledAt ?? 0))}</span></p>` : ""}
    <div class="bl-fields"><label class="field" for="blTitle"><span>${esc(t("lb_f_title"))}</span><input type="text" id="blTitle" data-in="bd:title" value="${esc(f.title)}" placeholder="${esc(t("lb_hint_title"))}"${locked ? ' disabled data-why="shown"' : ""}></label>
    <label class="field" for="blDesc"><span>${esc(t("lb_f_desc"))}</span><textarea id="blDesc" data-in="bd:description" rows="2" placeholder="${esc(t("lb_hint_desc"))}"${locked ? ' disabled data-why="shown"' : ""} data-draft>${esc(f.description)}</textarea></label>
    <label class="field" for="blSlug"><span>${esc(t("lb_f_slug"))}</span><input type="text" id="blSlug" data-in="bd:slug" value="${esc(f.slug)}" placeholder="${esc(blSlug(t("lb_hint_title")) || "post")}" lang="en" dir="ltr"${locked || p.state === "published" ? ' disabled data-why="shown"' : ""}></label>
    ${sel("kind", "lb_f_kind", BD.kinds, f.kind, (o) => t(`lb_kind_${o}`))}${sel("topic", "lb_f_topic", BL_TOPICS, f.topic, (o) => t(`lb_topic_${o}`))}</div>
    <ol class="bl-blocks">${f.blocks.map((b, i) => blockEditor(D, b, i, f.blocks.length, locked)).join("")}</ol>
    ${locked ? "" : `<div class="bl-add"><label class="field"><span>${esc(t("lb_add"))}</span><select data-in="bd:addkind">${BD.blocks.map((k) => `<option value="${k}"${k === D.addKind ? " selected" : ""}>${esc(t(`lb_block_${k}`))}</option>`).join("")}</select></label><button type="button" class="btn ghost" data-act="bd:add">${esc(t("lb_add"))}</button></div>`}
    <div class="bl-side"><section class="bl-panel"><h3>${esc(t("lb_checks"))}</h3>${checksHtml(D, probs)}</section>
    <section class="bl-panel"><h3>${esc(t("lb_ask_assist"))}</h3><div class="bl-actions">${(["titles", "description", "summary", "outline", "social"] as const).map((k) => `<button type="button" class="btn ghost" data-act="bd:suggest:${k}">${esc(t(`lb_draft_${k}`))}</button>`).join("")}</div>${sug}</section>
    ${trs.length ? `<section class="bl-panel"><h3>${esc(t("lb_languages"))}</h3><ul class="bl-tr-list">${trs.map(([l, s]) => `<li><code lang="en" dir="ltr">${esc(l)}</code><span>${esc(t(`lb_tr_${s}`))}</span></li>`).join("")}</ul></section>` : ""}
    ${p.pending ? `<section class="bl-panel"><h3>${esc(t("lb_correct"))}</h3><p>${esc(p.pending.note)} · ${esc(nameOfStaff(D, p.pending.by))}</p></section>` : ""}${panels.side}</div>
    ${blPostPreview(D, { ...p, ...f })}${panels.main}${actionsHtml(D, p)}</section>`;
}
function letterHtml(D: Desk): string {
  const t = D.t, hide = (n: number): string => (n < BD.limits.min_group ? t("lb_hidden") : new Intl.NumberFormat(D.locale).format(n));
  const every = D.subs.filter((s) => s.consent && s.choice === "every_post").length, weekly = D.subs.filter((s) => s.consent && s.choice === "weekly").length;
  const dg = D.blog.digest(D.now, D.subs);
  return `<section class="bl-panel"><h2>${esc(t("lb_letter_people"))}</h2><dl class="bl-dl"><dt>${esc(t("lb_letter_every"))}</dt><dd>${esc(hide(every))}</dd><dt>${esc(t("lb_letter_weekly"))}</dt><dd>${esc(hide(weekly))}</dd></dl><p class="bl-meta"><span>${esc(t("lb_letter_rule"))}</span></p></section>
    <section class="bl-panel"><h2>${esc(t("lb_letter_next"))}</h2>${dg ? `<ul class="bl-rows">${dg.posts.map((k) => `<li><span>${esc(D.blog.get(k)?.title ?? "")}</span></li>`).join("")}</ul>` : `<p>${esc(t("lb_letter_none"))}</p>`}</section>
    ${D.letter ? letterIssuesHtml(D, D.letter) : ""}
    <section class="bl-panel"><h2>${esc(t("lb_draft_social"))}</h2>${D.blog.social.length ? `<ul class="bl-rows">${D.blog.social.map((s) => `<li><span lang="en" dir="ltr">${esc(s.text)}</span></li>`).join("")}</ul>` : `<p>${esc(t("lb_none"))}</p>`}<p class="bl-meta"><span>${esc(t("lb_social_note"))}</span></p></section>`;
}
function figuresHtml(D: Desk): string {
  const t = D.t, f = (n: number | null): string => (n === null ? t("lb_hidden") : new Intl.NumberFormat(D.locale).format(n));
  const rows = D.blog.published().map((p) => { const x = D.blog.figures(p.key); return `<tr><th scope="row">${esc(p.title)}</th><td data-tier="${esc(t("lb_fig_reads"))}">${esc(f(x.reads))}</td><td data-tier="${esc(t("lb_fig_finished"))}">${esc(f(x.finished))}</td><td data-tier="${esc(t("lb_fig_yes"))}">${esc(f(x.yes))}</td><td data-tier="${esc(t("lb_fig_no"))}">${esc(f(x.no))}</td></tr>`; }).join("");
  return `<section class="bl-panel"><h2>${esc(t("lb_tab_figures"))}</h2><table class="bl-table"><thead><tr><th scope="col">${esc(t("lb_f_title"))}</th><th scope="col">${esc(t("lb_fig_reads"))}</th><th scope="col">${esc(t("lb_fig_finished"))}</th><th scope="col">${esc(t("lb_fig_yes"))}</th><th scope="col">${esc(t("lb_fig_no"))}</th></tr></thead><tbody>${rows}</tbody></table><p class="bl-meta"><span>${esc(t("lb_fig_rule"))}</span></p></section>`;
}
function logHtml(D: Desk): string {
  const t = D.t;
  const ev = D.blog.events.slice(-30).reverse().map((e) => `<li><span>${esc(t(`lb_ev_${e.type}`))}</span><span>${esc(D.blog.get(String(e.payload["post"] ?? ""))?.title ?? "")}</span></li>`).join("");
  const au = D.blog.log.slice(-30).reverse().map((l) => `<li><span>${esc(dday(D, l.at))}</span><span>${esc(nameOfStaff(D, l.by === "flow" ? "flow" : l.by))}</span><span lang="en" dir="ltr"><code>${esc(l.what.split(":")[0]!)}</code></span><span>${esc(D.blog.get(l.post)?.title ?? "")}</span></li>`).join("");
  return `<section class="bl-panel"><h2>${esc(t("lb_flow"))}</h2><ul class="bl-log">${ev || `<li>${esc(t("lb_none"))}</li>`}</ul></section><section class="bl-panel"><h2>${esc(t("lb_audit"))}</h2><ul class="bl-log">${au}</ul></section>`;
}
export function deskHtml(D: Desk): string {
  const t = D.t, posts = D.blog.posts;
  const tabs = `<nav class="hub-tabs bl-tabs" aria-label="${esc(t("lb_desk"))}" data-order="alpha" data-menu="blog:desk">${(["posts", "review", "letter", "figures", "log"] as const).map((x) => `<button type="button" class="tab${D.tab === x ? " on" : ""}" aria-current="${D.tab === x ? "page" : "false"}" data-act="bd:tab:${x}">${esc(t(`lb_tab_${x}`))}</button>`).join("")}</nav>`;
  const msg = D.msg ? `<p class="bl-msg ${D.msg.level}" role="status">${D.icon(D.msg.level === "error" ? "ui-warning" : D.msg.level === "success" ? "ui-check" : "ui-info")}<span>${esc(D.msg.text)}</span></p>` : "";
  const p = D.open ? D.blog.get(D.open) : null;
  let body = "";
  if (D.tab === "posts") body = p && D.form ? editorHtml(D, p) : blDeskList(D, (l) => deskList(D, l));
  else if (D.tab === "review") body = deskList(D, posts.filter((x) => x.binned === null && (x.state === "in_review" || !!x.pending)));
  else if (D.tab === "letter") body = letterHtml(D);
  else if (D.tab === "figures") body = figuresHtml(D);
  else body = logHtml(D);
  return `${tabs}${msg}<div class="bl-desk">${body}</div>`;
}
/** What a letter shares with a post: the editor of its parts and the list of its checks. */
Object.assign(letterDraw, { blockEditor, checksHtml });
