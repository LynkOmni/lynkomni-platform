/** The staff desk of LynkFAQ on screen (build section 12), a part of LynkOmni's Control Center, drawn only here on ts/src/helpdesk.ts: what waits
 *  for this person, every article with its state and its history, writing, checking and publishing, and what people looked for and did not find.
 *  Totals only: nobody who asked or answered is ever shown. Words hd_, cc_ and cp_ (the page's own pack). Acts are hd:<what>:<value>. */
import { HELP_RULES } from "./help.generated.js";
import { hdBody, hdProblems } from "./helpdesk.js";
import type { HdDid, HdDraft, HdWait, HelpDesk } from "./helpdesk.js";
import { hlpFill } from "./helplive.js";
import type { HlpAudience, HlpKind, HlpRole, HlpState } from "./helplive.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { menuOrder } from "./navigation.js";

export interface HdLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; /** The language of the searches shown. */ words: string; service: (id: string) => string; person: (id: string) => string; day: (d: string) => string }
export interface HdView { open: string; edit: { id: string; kind: HlpKind; audience: HlpAudience; service: string; title: string; summary: string; rest: string } | null; which: HlpState | ""; note: string; from: string; to: string; msg: Notice | null }
export const newHdView = (): HdView => ({ open: "", edit: null, which: "", note: "", from: "", to: "", msg: null });
const HD_STATE: Readonly<Record<HlpState, string>> = { draft: "hd_s_draft", in_review: "hd_s_in_review", approved: "hd_s_approved", published: "hd_s_published", retired: "hd_s_retired" };
const HD_DID: Readonly<Record<Exclude<HdDid, "given">, string>> = { written: "hd_d_written", submitted: "hd_d_sent", sent_back: "hd_d_back", approved: "hd_s_approved", published: "hd_s_published", still_right: "hd_d_still", retired: "hd_s_retired" };
const HD_WAIT: Readonly<Record<HdWait, string>> = { back: "hd_d_back", due: "hd_w_due", approve: "cp_look", publish: "hd_s_approved" };
const HD_KIND: Readonly<Record<HlpKind, string>> = { how_to: "hd_howto", account: "hd_k_account", money: "hd_k_money", safety: "hd_k_safety", names: "cp_names", about: "hd_k_about" };
const HD_AUD: Readonly<Record<HlpAudience, string>> = { everyone: "hd_a_everyone", signed_in: "hd_a_signed", business_staff: "hd_a_business", partners: "cp_partners", lynkomni_staff: "hd_a_staff" };
const HD_ROLE: Readonly<Record<HlpRole, string>> = { writer: "role_help_writer", editor: "role_help_editor", claims_reviewer: "role_claims_reviewer" };
const HD_WHY: Readonly<Record<string, string>> = { not_my_question: "hd_r_question", hard_to_follow: "hd_r_hard", out_of_date: "hd_r_old", did_not_work: "hd_r_work" };

const hdNum = (L: HdLook, n: number): string => new Intl.NumberFormat(L.lang).format(n);
const hdBtn = (L: HdLook, act: string, word: string, cls = "btn ghost", more = ""): string => `<button type="button" class="${cls}" data-act="hd:${L.esc(act)}"${more}>${L.esc(L.t(word))}</button>`;
const hdPick = (L: HdLook, id: string, word: string, k: string, now: string, xs: readonly { id: string; label: string }[], fixed: string): string => `<label class="field" for="${id}"><span>${L.esc(L.t(word))}</span><select id="${id}" data-in="hd:${k}"${fixed ? ` data-order="fixed" data-why="${fixed}"` : ""}>${xs.map((x) => `<option value="${L.esc(x.id)}"${x.id === now ? " selected" : ""}>${L.esc(x.label)}</option>`).join("")}</select></label>`;
const hdTitle = (D: HelpDesk, id: string): string => hlpFill(D.help.get(id)?.title ?? id, D.facts);
/** The services an article may be about: the ones the register already names, and all of LynkOmni. */
const hdServices = (L: HdLook): { id: string; label: string }[] => [{ id: "", label: L.t("hd_every") }, ...menuOrder([...new Set(HELP_RULES.articles.map((a) => a.service as string).filter((s) => s !== ""))].map((id) => ({ id, label: L.service(id) })), L.lang)];

function hdForm(D: HelpDesk, L: HdLook, st: HdView): string {
  const { t, esc } = L, e = st.edit!, p = hdProblems({ title: e.title, summary: e.summary, body: hdBody(e.rest) }, D.facts);
  const line = (id: string, word: string, k: string, v: string, hint: string): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><input id="${id}" data-in="hd:${k}" value="${esc(v)}" placeholder="${esc(t(hint))}" autocomplete="off"></label>`;
  return `<section class="cc-block"><h2>${esc(e.id ? hdTitle(D, e.id) : t("hd_new"))}</h2>
    ${line("hdTitle", "hd_question", "title", e.title, "hd_x_t")}${line("hdShort", "hd_short", "summary", e.summary, "hd_x_s")}
    <label class="field" for="hdRest"><span>${esc(t("hd_rest"))}</span><textarea id="hdRest" class="hd-text" rows="6" data-in="hd:rest" data-draft placeholder="${esc(t("hd_x_b"))}">${esc(e.rest)}</textarea></label><p class="cc-small">${esc(t("hd_rest_how"))}</p>
    <div class="cc-form">${hdPick(L, "hdKind", "hd_kind", "kind", e.kind, menuOrder((Object.keys(HD_KIND) as HlpKind[]).map((id) => ({ id, label: t(HD_KIND[id]) })), L.lang), "")}${hdPick(L, "hdAud", "hd_aud", "audience", e.audience, HELP_RULES.audiences.map((id) => ({ id, label: t(HD_AUD[id]) })), "steps")}${hdPick(L, "hdServ", "aq_service", "service", e.service, hdServices(L), "")}</div>
    ${p.typed ? noticeHtml(t, { level: "warning", text: t("hd_e_typed"), how: t("hd_again_how") }) : ""}${p.unknown.length ? noticeHtml(t, { level: "warning", text: t("hd_e_fact", { names: p.unknown.join(", ") }), how: t("hd_again_how") }) : ""}
    <div class="cc-acts">${hdBtn(L, "save", "cc_save", "btn", " data-saves")}${hdBtn(L, "stop", "close")}</div></section>`;
}
function hdArticle(D: HelpDesk, L: HdLook, st: HdView, me: string, at: number): string {
  const { t, esc } = L, a = D.help.get(st.open)!, d = D.due(at).find((x) => x.id === a.id), need = D.missing(a.id), mine = D.wroteIt(me, a.id), both = [...need.filter((r) => r === "editor"), ...need.filter((r) => r !== "editor")];
  const role = (HELP_RULES.desk.staff as Readonly<Record<string, string>>)[D.staff[me] ?? ""] ?? "", yes = a.state === "in_review" && D.can(me, "approve") && (need as string[]).includes(role), edits = D.can(me, "write"), runs = D.can(me, "publish");
  const fact = (w: string, v: string): string => `<li><span>${esc(t(w))}</span><strong>${esc(v)}</strong></li>`;
  const who = menuOrder(Object.keys(D.staff).filter((p) => D.can(p, "write")).map((id) => ({ id, label: L.person(id) })), L.lang);
  const acts: string[] = [];
  if (yes && !mine) acts.push(hdBtn(L, "yes", "ctv_yes", "btn"), hdBtn(L, "back", "hd_back"));
  if (a.state === "approved" && runs) acts.push(hdBtn(L, "publish", "hd_publish", "btn"));
  if (a.state === "approved" && D.can(me, "approve") && !mine) acts.push(hdBtn(L, "back", "hd_back"));
  if (a.state === "draft" && edits) acts.push(hdBtn(L, "send", "hd_send", "btn"));
  if (a.state === "published" && runs && d) acts.push(hdBtn(L, "right", "hd_confirm", "btn"));
  if (edits && a.state !== "in_review") acts.push(hdBtn(L, "edit", "hd_edit"));
  if (a.state === "published" && runs) acts.push(hdBtn(L, "down", "hd_down", "btn danger"));
  const day = (id: string, word: string, k: string, v: string): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><input type="date" id="${id}" data-in="hd:${k}" value="${esc(v)}" placeholder="2027-01-15" min="${new Date(at).toISOString().slice(0, 10)}"></label>`;
  const last = D.moves.get(a.id)?.at(-1);
  return `<section class="cc-block"><p class="cc-meta"><span class="cc-chip">${esc(t(HD_STATE[a.state]))}</span><span>${esc(t("hd_version", { n: hdNum(L, a.version) }))}</span><span>${esc(t(HD_KIND[a.kind]))}</span></p>
    ${last?.did === "sent_back" ? noticeHtml(t, { level: "warning", text: `${t("hd_note")}: ${last.note}`, how: t("hd_edit") }) : ""}${d && d.days > 0 ? noticeHtml(t, { level: "warning", text: `${t("hd_days")}: ${hdNum(L, d.days)}`, how: t("hd_w_due") }) : ""}
    <h2>${esc(hdTitle(D, a.id))}</h2><p><strong>${esc(hlpFill(a.summary, D.facts))}</strong></p>${a.body.map((p) => `<p>${esc(hlpFill(p, D.facts))}</p>`).join("")}
    <ul class="cc-rows">${fact("hd_aud", t(HD_AUD[a.audience]))}${fact("aq_service", a.service ? L.service(a.service) : t("hd_every"))}${runs ? "" : fact("hd_keeper", L.person(D.keeperOf(a.id)))}${a.publish ? fact("hd_from", L.day(a.publish)) : ""}${a.end ? fact("hd_to", L.day(a.end)) : ""}${d ? fact("hd_next_look", L.day(d.due)) : ""}</ul>
    ${need.length ? `<p>${esc(t("hd_needs", { who: both.map((r) => t(HD_ROLE[r])).join(", ") }))}</p>` : ""}${a.state === "in_review" && mine && D.can(me, "approve") ? `<p>${esc(t("hd_e_own"))}</p>` : ""}
    ${a.state === "approved" && runs ? `<div class="cc-form">${day("hdFrom", "hd_from", "from", st.from)}${day("hdTo", "hd_to", "to", st.to)}</div>` : ""}
    ${acts.some((x) => x.includes("hd:back")) ? `<label class="field" for="hdNote"><span>${esc(t("hd_note"))}</span><input id="hdNote" data-in="hd:note" value="${esc(st.note)}" placeholder="${esc(t("hd_note_hint"))}" autocomplete="off"></label>` : ""}
    ${acts.length ? `<div class="cc-acts">${acts.join("")}</div>` : ""}</section>
    ${runs ? `<section class="cc-block"><div class="cc-form">${hdPick(L, "hdKeep", "hd_keeper", "keep", D.keeperOf(a.id), who, "")}</div></section>` : ""}
    <section class="cc-block"><h3>${esc(t("cc_history"))}</h3><ol class="cc-log" data-order="fixed" data-why="time_size">${[...(D.moves.get(a.id) ?? [])].reverse().map((m) => `<li data-names="off">${esc(m.did === "given" ? t("hd_d_given", { name: L.person(m.to) }) : t(HD_DID[m.did]))} · ${esc(L.person(m.who))} · ${esc(L.day(new Date(m.at).toISOString().slice(0, 10)))} · ${esc(t("hd_version", { n: hdNum(L, m.version) }))}${m.note ? `<br>${esc(m.note)}` : ""}</li>`).join("")}</ol></section>`;
}
function hdBoards(D: HelpDesk, L: HdLook, me: string, at: number): string {
  const { t, esc } = L, gaps = D.gaps(L.words, at), no = D.notHelping(), due = D.due(at), none = `<p class="cc-empty">${esc(t("cc_none"))}</p>`, may = D.can(me, "write");
  const box = (word: string, rows: string[], foot = ""): string => `<section class="cc-block"><h2>${esc(t(word))}</h2>${rows.length ? `<ol class="cc-rows hd-rows" data-order="fixed" data-why="most_used">${rows.join("")}</ol>` : none}${foot}</section>`;
  const go = (id: string): string => `<button type="button" class="hd-go" data-act="hd:open:${esc(id)}">${esc(hdTitle(D, id))}</button>`, few = `<p class="cc-small">${esc(t("cp_min", { n: hdNum(L, HELP_RULES.gaps.show_from) }))}</p>`;
  return `<div class="cc-cards">${box("hd_gaps", gaps.map((g) => `<li data-names="off"><span><strong>${esc(g.words)}</strong><br>${esc(t("cp_looked", { n: hdNum(L, g.n) }))}${g.by ? ` · ${esc(L.person(g.by))}` : ""}</span>${may && (!g.by || g.by === me) ? hdBtn(L, `take:${g.words}`, g.by ? "hd_give_back" : "hd_take") : ""}</li>`), few)}
    ${box("hd_nohelp", no.map((x) => `<li>${go(x.id)}<span>${esc(t("hd_no_of", { n: hdNum(L, x.no), of: hdNum(L, x.n) }))}${x.reason ? ` · ${esc(t(HD_WHY[x.reason]!))}` : ""}</span></li>`), few)}
    ${box("hd_again", due.map((x) => `<li>${go(x.id)}<span>${esc(x.days > 0 ? `${t("hd_days")}: ${hdNum(L, x.days)}` : L.day(x.due))} · ${esc(L.person(x.by))}</span></li>`))}</div>`;
}
export function helpDeskHtml(D: HelpDesk, L: HdLook, st: HdView, me: string, at: number): string {
  const { t, esc } = L, wait = D.waits(me, at), shown = D.help.articles.filter((a) => st.which === "" || a.state === st.which), may = D.can(me, "write");
  const item = (id: string, sub: string): string => `<li><button type="button" class="cc-item" data-act="hd:open:${esc(id)}" aria-current="${st.open === id}"><strong>${esc(hdTitle(D, id))}</strong><span>${esc(sub)}</span></button></li>`;
  const all = menuOrder(shown.map((a) => ({ id: a.id, label: hdTitle(D, a.id) })), L.lang);
  return `${st.msg ? `<div class="cc-msg">${noticeHtml(t, st.msg)}</div>` : ""}<div class="cc-grid"><div class="cc-side">
    ${may ? hdBtn(L, "new", "hd_new", "btn") : ""}
    <h2 class="hd-h">${esc(t("hd_waits"))}</h2>${wait.length ? `<ul class="cc-list" data-order="fixed" data-why="most_used">${wait.map((x) => item(x.id, t(HD_WAIT[x.why]))).join("")}</ul>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}
    ${hdPick(L, "hdWhich", "cp_articles", "which", st.which, [{ id: "", label: t("hd_all") }, ...HELP_RULES.states.map((id) => ({ id, label: t(HD_STATE[id]) }))], "steps")}
    ${all.length ? `<ul class="cc-list" data-order="alpha">${all.map((x) => item(x.id, t(HD_STATE[D.help.get(x.id)!.state]))).join("")}</ul>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}</div>
    <div class="cc-main">${st.edit ? hdForm(D, L, st) : st.open && D.help.get(st.open) ? `${hdArticle(D, L, st, me, at)}<div class="cc-acts">${hdBtn(L, "stop", "close")}</div>` : hdBoards(D, L, me, at)}<p class="cc-small">${esc(t("hd_rule"))}</p></div></div>`;
}
/** Typing and choosing; "chosen" asks for a new drawing. */
export function helpDeskInput(D: HelpDesk, st: HdView, me: string, at: number, k: string, v: string, note: (id: string) => void = () => {}): "chosen" | "typed" | "" {
  if (!k.startsWith("hd:")) return ""; const w = k.slice(3), e = st.edit;
  if (w === "which") { st.which = v as HdView["which"]; return "chosen"; }
  if (w === "keep") { if (v !== D.keeperOf(st.open) && D.give(me, st.open, v, at).ok) note(st.open); return "chosen"; }
  if (w === "note" || w === "from" || w === "to") { st[w] = v; return "typed"; }
  if (!e) return "";
  if (w === "kind") e.kind = v as HlpKind; else if (w === "audience") e.audience = v as HlpAudience; else if (w === "service") e.service = v; else if (w === "title" || w === "summary" || w === "rest") { e[w] = v; return "typed"; } else return "";
  return "chosen";
}
/** One press; true when it was the desk's. moved is told each step that was kept, by its article, what was done and the version. */
export function helpDeskAct(D: HelpDesk, st: HdView, L: HdLook, me: string, online: boolean, at: number, act: string, moved: (id: string, did: HdDid, version: number) => void): boolean {
  const m = /^hd:([a-z]+)(?::(.*))?$/s.exec(act); if (!m) return false; const { t } = L, w = m[1]!, id = m[2] ?? ""; st.msg = null;
  const clear = (): void => { st.note = ""; st.from = ""; st.to = ""; };
  if (w === "open") { st.open = id; st.edit = null; clear(); return true; }
  if (w === "stop") { if (st.edit) st.edit = null; else st.open = ""; return true; }
  if (w === "new") { st.edit = { id: "", kind: "how_to", audience: "everyone", service: "", title: "", summary: "", rest: "" }; return true; }
  if (w === "edit") { const a = D.help.get(st.open); if (a) st.edit = { id: a.id, kind: a.kind, audience: a.audience, service: a.service, title: a.title, summary: a.summary, rest: a.body.join("\n\n") }; return true; }
  if (!online) { st.msg = { level: "error", text: t("offline"), how: t("fd_go_online") }; return true; }
  if (w === "take") { const r = D.take(me, L.words, id); st.msg = r.ok ? { level: "success", text: t("cc_ok") } : { level: "info", text: t("crv_known") }; return true; }
  let r: { ok: boolean; why?: string }, on = st.open;
  if (w === "save") {
    const e = st.edit; if (!e) return true; const x: HdDraft = { id: e.id || D.newId(e.title), kind: e.kind, audience: e.audience, service: e.service, title: e.title, summary: e.summary, body: hdBody(e.rest) };
    r = D.write(me, x, at); if (r.ok) { on = x.id; st.edit = null; st.open = x.id; }
  } else if (w === "send") r = D.submit(me, on, at); else if (w === "yes") r = D.approve(me, on, at); else if (w === "back") r = D.sendBack(me, on, st.note, at);
  else if (w === "publish") r = D.publish(me, on, at, st.from, st.to); else if (w === "right") r = D.stillRight(me, on, at); else if (w === "down") r = D.retire(me, on, at); else return false;
  if (r.ok) { const z = D.moves.get(on)!.at(-1)!; moved(on, z.did, z.version); clear(); st.msg = { level: "success", text: t("cc_ok") }; return true; }
  const field = (word: string, focus: string, how?: string): Notice => ({ level: "error", text: t(word), ...(how ? { how: t(how) } : { fix: { label: t(focus === "hdNote" ? "hd_note" : focus === "hdFrom" ? "hd_from" : "hd_question"), focus } }) });
  st.msg = r.why === "text" ? field("hd_e_text", st.edit!.title.trim() ? st.edit!.summary.trim() ? "hdRest" : "hdShort" : "hdTitle") : r.why === "note" ? field("cc_need_note", "hdNote") : r.why === "day" ? field("hd_e_day", "hdFrom")
    : r.why === "typed" ? { level: "error", text: t("hd_e_typed"), how: t("hd_again_how") } : r.why === "fact" ? { level: "error", text: t("hd_e_fact", { names: hdProblems(D.help.get(on)!, D.facts).unknown.join(", ") }), how: t("hd_again_how") } : { level: "info", text: t(r.why === "own" ? "hd_e_own" : "crv_known") };
  return true;
}
