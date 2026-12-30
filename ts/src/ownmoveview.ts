/** Bringing articles, helpers and old tickets over from another help desk (SUPPORT, 2026-12-29): choose what it is, choose the file, see what is wrong in which row, change
 *  a column when it was not found, then let it join. Rules and reading: ts/src/ownmove.ts. Nothing joins before the report was seen, and the file is not kept. */
import { sortedOptions } from "./menuorder.js";
import { uploadHtml } from "./placeholder.js";
import { noticeHtml } from "./errorbox.js";
import type { OwnHelpDesk } from "./ownhelp.js";
import { OldTickets, omCheck, omFields, omJoin, omKept, omMatch, omMust, omRows } from "./ownmove.js";
import type { OmBad, OmKind, OmLeft, OmReport, OmTicket } from "./ownmove.js";
import { SUPPORT_PLANS } from "./supportplans.generated.js";

export interface OmvState { kind: OmKind; file: string; rows: string[][]; cols: Record<string, number>; dayFirst: boolean; team: string; wrong: boolean; left: OmLeft[]; done: number | null; past: OldTickets; /** The account behind a username; answered by the cloud. */ account: (username: string) => string; /** The usernames of the helpers who are here. */ here: () => string[] }
export const newOmvState = (): OmvState => ({ kind: "articles", file: "", rows: [], cols: {}, dayFirst: true, team: "", wrong: false, left: [], done: null, past: new OldTickets(), account: () => "", here: () => [] });
export interface OmvLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; num: (n: number) => string; when: (at: number) => string }
const OMV_KIND: Readonly<Record<OmKind, { label: string; about?: string }>> = { articles: { label: "sow_l_articles", about: "ohk_r_articles" }, people: { label: "sow_l_helpers", about: "ohk_r_people" }, tickets: { label: "ohk_old" } };
const OMV_FIELD: Readonly<Record<string, string>> = { title: "ohv_title", text: "ohv_text", section: "ohd_section", lang: "sud_lang", username: "sup_mate_name", name: "ohv_name", team: "ohv_team", role: "ohv_role", number: "ohd_number", answer: "ohk_answer", step: "ohw_step", made: "ohf_asked", solved: "sup_s_resolved", labels: "ohd_labels" };
const OMV_WHY: Readonly<Record<string, string>> = { column: "ohk_e_column", empty: "ohk_e_empty", username: "ohk_e_account", account: "ohk_e_account", date: "ohk_e_date", old: "ohk_e_old", twice: "ohk_e_twice", same: "ohk_e_twice", rows: "ohk_e_file" };
const omvKnown = (D: OwnHelpDesk, m: OmvState): string[] => (m.kind === "articles" ? D.articles.flatMap((a) => Object.values(a.title)) : m.kind === "people" ? m.here() : m.past.known());
export const omvReport = (D: OwnHelpDesk, m: OmvState, now: number): OmReport<unknown> => omCheck(m.kind, m.rows, m.cols, m.dayFirst, omvKnown(D, m), now, omKept(D.tier, D.strict.keep_days));

export function omvHtml(L: OmvLook, D: OwnHelpDesk, m: OmvState, me: string, now: number): string {
  const { t: w, esc } = L, may = (Object.keys(OMV_KIND) as OmKind[]).filter((k) => D.may(me, k === "people" ? "people" : "set_up")), btn = (act: string, key: string, cls = "", more = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="ohv:${esc(act)}"${more}>${esc(w(key))}</button>`;
  const pick = (id: string, box: string, label: string, now_: string, list: readonly { value: string; label: string }[]): string => `<label class="sup-field" for="${esc(id)}"><span>${esc(label)}</span><select id="${esc(id)}" data-in="ohv:${esc(box)}">${list.map((o) => `<option value="${esc(o.value)}"${o.value === now_ ? " selected" : ""}>${esc(o.label)}</option>`).join("")}</select></label>`;
  const head = `<section class="sup-card"><h2>${esc(w("ohk_title"))}</h2><p>${esc(w("ohk_rule"))}</p><div class="ohv-days ohr-wide" role="group" aria-label="${esc(w("ohk_title"))}">${may.map((k) => ({ k, label: w(OMV_KIND[k].label) })).sort((a, b) => a.label.localeCompare(b.label, L.lang)).map(({ k, label }) => `<button type="button" class="ohv-day" data-act="ohv:mvkind:${k}" aria-pressed="${m.kind === k}">${esc(label)}</button>`).join("")}</div>${OMV_KIND[m.kind].about ? `<p>${esc(w(OMV_KIND[m.kind].about!))}</p>` : ""}
    ${m.wrong ? noticeHtml(w, { level: "error", text: w("ohk_e_file"), fix: { label: w("ohk_file"), act: "ohv:mvpick" } }) : ""}${m.done === null ? "" : `<p role="status"><strong>${esc(w("ohk_ready", { n: L.num(m.done), m: L.num(m.done + m.left.length) }))}</strong></p>${m.left.length ? `<ul class="sup-list" data-order="fixed" data-why="numbered">${m.left.slice(0, 50).map((x) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${esc(x.name)}</span><span>${esc(OMV_WHY[x.why] ? w(OMV_WHY[x.why]!) : w("ohk_e_full"))}</span></li>`).join("")}</ul>` : ""}`}
    <div class="sup-btns">${btn("mvpick", "ohk_file", m.rows.length ? "" : "sup-primary")}</div><input type="file" id="ohvMove" class="ohv-file" accept=".csv,.tsv,.txt,text/csv" data-in="ohv:movefile" tabindex="-1" aria-label="${esc(w("ohk_file"))}"></section>`;
  if (!m.rows.length) return head;
  const r = omvReport(D, m, now), header = m.rows[0]!, none = { value: "-1", label: w("ohk_none") }, must = omMust(m.kind), fields = omFields(m.kind), dates = m.kind === "tickets";
  const row = (b: OmBad): string => `<li class="sup-row sup-k"><span class="sup-title">${esc(b.row ? w("ohk_row", { n: L.num(b.row) }) : m.file)}</span><span>${esc(b.field ? `${w(OMV_FIELD[b.field] ?? "ohv_text")}: ` : "")}${esc(w(OMV_WHY[b.why]!))}</span></li>`;
  return `${head}<section class="sup-card">${uploadHtml(m.file, 100, "queued", w)}${fields.map((f) => pick(`omv_${f}`, `mvcol_${f}`, w(OMV_FIELD[f]!), String(m.cols[f] ?? -1), [...(must.includes(f) && (m.cols[f] ?? -1) >= 0 ? [] : [none]), ...header.map((h, i) => ({ value: String(i), label: h || L.num(i + 1) }))])).join("")}
    ${dates ? pick("omvDay", "mvday", w("ohr_day"), m.dayFirst ? "1" : "", [{ value: "1", label: "31/01/2026" }, { value: "", label: "01/31/2026" }]) : ""}${m.kind === "people" && D.teams.length > 1 ? pick("omvTeam", "mvteam", w("ohv_team"), m.team || D.teams[0]!.id, sortedOptions(D.teams.map((x) => ({ value: x.id, label: x.name })), L.lang).rest) : ""}</section>
    <section class="sup-card"><p role="status"><strong>${esc(w("ohk_ready", { n: L.num(r.good.length), m: L.num(r.count) }))}</strong></p>${r.bad.length ? `<ul class="sup-list" data-order="fixed" data-why="numbered">${r.bad.slice(0, 50).map(row).join("")}</ul>` : ""}<div class="sup-btns">${btn("mvgo", "sow_save", "sup-primary", r.good.length ? "" : ` disabled data-why="${esc(w("ohk_e_column"))}"`)}${btn("mvstop", "sul_stay")}</div></section>`;
}
/** One press; true: draw again. */
export function omvAct(L: OmvLook, D: OwnHelpDesk, m: OmvState, me: string, now: number, what: string, a: string): boolean {
  if (what === "mvpick") { document.getElementById("ohvMove")?.click(); return false; }
  if (what === "mvkind") { m.kind = a as OmKind; m.done = null; m.left = []; if (m.rows.length) m.cols = omMatch(m.kind, m.rows[0]!); return true; }
  if (what === "mvstop") { m.rows = []; m.file = ""; m.done = null; m.left = []; return true; }
  if (what !== "mvgo" || !D.may(me, m.kind === "people" ? "people" : "set_up")) return false; const r = omvReport(D, m, now); if (!r.good.length) return true;
  if (m.kind === "tickets") { const good = r.good as OmTicket[]; m.done = m.past.bring(good); m.left = good.slice(m.done).map((x) => ({ name: x.number || x.title, why: "limit" })); }
  else { const x = omJoin(D, me, m.kind, r.good as never[], now, m.team, L.lang.split("-")[0]!, m.account); m.done = x.done; m.left = x.left; }
  m.rows = []; m.file = ""; return true;
}
/** The chosen file as text. A spreadsheet that is no text, an empty one or one with too many rows is said at once. */
export function omvFile(m: OmvState, name: string, text: string, size = text.length): void {
  const rows = size > SUPPORT_PLANS.desk.move.mb * 1048576 || /[\u0000-\u0008]/.test(text.slice(0, 4000)) ? [] : omRows(text); m.done = null; m.left = []; m.wrong = rows.length < 2 || rows.length - 1 > SUPPORT_PLANS.desk.move.rows; m.rows = m.wrong ? [] : rows; m.file = m.wrong ? "" : name; m.cols = m.wrong ? {} : omMatch(m.kind, rows[0]!);
}
export function omvInput(m: OmvState, k: string, value: string): boolean {
  if (k === "mvday") m.dayFirst = value === "1"; else if (k === "mvteam") m.team = value; else if (k.startsWith("mvcol_")) m.cols[k.slice(6)] = Number(value); else return false; return true;
}
/** Tickets of the help desk before this one that hold the words, for whoever leads the desk. */
export function omvPast(L: OmvLook, m: OmvState, words: string, lead: boolean): string {
  const list = lead ? m.past.search(words) : [], { t: w, esc } = L; if (!list.length) return "";
  return `<section class="sup-sec"><h2>${esc(w("ohk_old"))} ${esc(L.num(list.length))}</h2>${list.map((x) => `<details class="owp-may"><summary><bdi>${esc([x.number, x.title || x.text.slice(0, 60)].filter(Boolean).join(" · "))}</bdi></summary><p dir="auto">${esc([x.name, x.made === null ? "" : L.when(x.made), w(x.done ? "sup_s_resolved" : "ohw_open")].filter(Boolean).join(" · "))}</p><p class="ohk-words" dir="auto">${esc(x.text)}</p>${x.answer ? `<p class="ohk-words" dir="auto"><strong>${esc(w("ohk_answer"))}</strong> ${esc(x.answer)}</p>` : ""}${x.labels.length ? `<p dir="auto">${esc(x.labels.join(", "))}</p>` : ""}${x.number ? `<div class="sup-btns"><button type="button" data-act="ohv:mvdrop:${esc(x.number)}">${esc(w("olv_remove"))}</button></div>` : ""}</details>`).join("")}</section>`;
}
