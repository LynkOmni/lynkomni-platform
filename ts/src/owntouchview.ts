/** Small things on a business's own help desk (SUPPORT, "rows H", 2026-12-30): pins, a note put right, an answer that waits some seconds, links to the business's other
 *  programs, an email a colleague sent on, one that did not arrive, solved tickets like this one, articles beside an article, and finding any action by typing. The rules are
 *  the engine's (ts/src/ownhelp.ts); this part only draws. Words: prefix otc_. Drawn inside ts/src/ownhelpview.ts and ts/src/ownpageview.ts. */
import { noticeHtml } from "./errorbox.js";
import { outLinkHtml } from "./outlink.js";
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import type { OhhKit } from "./ownhandview.js";
import type { OhArticle, OhMessage, OhTicket, OwnHelpDesk } from "./ownhelp.js";

interface OtcLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; num: (n: number) => string }
/** An action that can be found by typing: its words on the screen and its press. */
export interface OtcAct { label: string; act: string }
const otcSeconds = (L: OtcLook, n: number): string => new Intl.NumberFormat(L.lang, { style: "unit", unit: "second", unitDisplay: "long" }).format(n);
const OTC_FILES: Readonly<Record<string, string>> = { all: "olb_all", signed: "olb_signed", none: "otc_nobody" };

/** For the whole desk: how long an answer can be taken back, and who may send files. */
export function otcBasics(L: OtcLook, K: OhhKit, D: OwnHelpDesk): string {
  const B = SUPPORT_PLANS.desk.basics; return `<section class="sup-card">${K.pick("otcUndo", "u_undo", "otc_undo_for", String(D.basics.undo), B.undo.map((n) => ({ value: String(n), label: n ? otcSeconds(L, n) : L.t("otc_at_once") })), false)}${K.pick("otcFiles", "u_files", "otc_files", D.basics.files, B.files.map((x) => ({ value: x, label: L.t(OTC_FILES[x]!) })), false)}</section>`;
}
export function otcLinkForm(L: OtcLook, K: OhhKit, f: Readonly<Record<string, string>>): string {
  const n = SUPPORT_PLANS.desk.links.number; return `<p>${L.esc(L.t("otc_links_rule", { sign: n }))}</p>${K.box("ohvName", "name", "ohv_name", f["name"] ?? "", L.t("sud_t_orders"))}${K.box("otcUrl", "url", "gw_slug", f["url"] ?? "", `https://shop.example/orders?ticket=${n}`)}`;
}
/** Above the talk: an email that did not arrive, and one a colleague sent on. */
export function otcMail(L: OtcLook, D: OwnHelpDesk, me: string, x: OhTicket, may: boolean): string {
  const on = may ? D.sentOn(me, x.id) : null;
  return `${x.mail?.back !== undefined ? noticeHtml(L.t, { level: "warning", text: L.t("otc_back"), ...(may ? { fix: { label: L.t("ch_write"), focus: "chIn" } } : {}) }) : ""}${on && on.address ? noticeHtml(L.t, { level: "info", text: L.t("otc_sent_on", { name: on.name || on.address }), fix: { label: L.t("otc_make"), act: "ohv:writer" } }) : ""}`;
}
/** Under one message whose details are open: pin it for the team. */
export const otcPinHtml = (L: OtcLook, m: OhMessage, i: number): string => `<span class="sup-btns"><button type="button" data-act="ohv:pin:${i}" aria-pressed="${m.pin === true}">${L.esc(L.t(m.pin ? "otc_unpin" : "otc_pin"))}</button></span>`;
export function otcPins(L: OtcLook, K: OhhKit, x: OhTicket, says: (m: OhMessage) => string): string {
  const list = x.messages.map((m, i) => ({ m, i })).filter((y) => y.m.pin); if (!list.length) return "";
  return `<section class="sup-card"><h2>${L.esc(L.t("otc_pinned"))} ${L.esc(L.num(list.length))}</h2><ul class="sup-list" data-order="fixed" data-why="time_size">${list.map(({ m, i }) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${L.esc(says(m))}</span><div class="sup-btns">${K.btn(`ohv:pin:${i}`, "otc_unpin")}</div></li>`).join("")}</ul></section>`;
}
/** The notes of the team; one's own can be changed. edit: the note that is open. */
export function otcNotes(L: OtcLook, K: OhhKit, x: OhTicket, me: string, f: Readonly<Record<string, string>>, who: (m: OhMessage) => string): string {
  return x.messages.map((m, i) => ({ m, i })).filter((y) => y.m.from === "note").map(({ m, i }) => (f["note_n"] === String(i) ? `<div data-form>${K.must(K.box("otcNote", "note_t", "sud_note_only", f["note_t"] ?? m.text, L.t("sud_note_hint"), true), "otcNote")}<div class="sup-btns">${K.btn("ohv:notesave", "sow_save", "sup-primary", " data-send")}${K.btn("ohv:noteedit:", "sul_stay")}</div></div>`
    : `<div class="otc-note"><p dir="auto"><strong>${L.esc(who(m))}</strong> ${L.esc(m.text)}${m.edited !== undefined ? ` <small>${L.esc(L.t("ohp_changed"))}</small>` : ""}</p><div class="sup-btns">${m.who === me ? K.btn(`ohv:noteedit:${i}`, "ohv_change") : ""}<button type="button" data-act="ohv:pin:${i}" aria-pressed="${m.pin === true}">${L.esc(L.t(m.pin ? "otc_unpin" : "otc_pin"))}</button></div></div>`)).join("");
}
/** Beside a ticket: how others like it were solved, and the ways to the business's other programs. */
export function otcBeside(L: OtcLook, K: OhhKit, D: OwnHelpDesk, me: string, x: OhTicket, now: number, show: (text: string) => string): string {
  const like = x.step === "solved" ? [] : D.like(me, x.id, now).map((id) => D.find(id)!), links = D.linksFor(me, x.id);
  return `${like.length ? `<section class="sup-card"><h2>${L.esc(L.t("otc_like"))}</h2>${like.map((y) => { const last = y.messages.filter((m) => m.from === "helper" && m.text).at(-1); return `<details class="owp-may"><summary dir="auto">${L.esc(y.text)}</summary>${last ? show(last.text) : ""}<div class="sup-btns">${K.btn(`ohv:open:${y.id}`, "ohv_open")}</div></details>`; }).join("")}</section>` : ""}${links.length ? `<section class="sup-card"><h2>${L.esc(L.t("otc_links"))}</h2><ul class="sup-list" data-order="alpha">${K.sorted(links.map((y) => ({ value: y.url, label: y.name }))).map((y) => `<li class="sup-row otc-out">${outLinkHtml({ href: y.value, label: y.label })}</li>`).join("")}</ul></section>` : ""}`;
}
/** The words of a long article that are its headings, for the contents at its top; "" for a short one. */
export function otcContents(L: Pick<OtcLook, "t" | "esc">, text: string): string {
  const h = [...text.matchAll(/^#{1,3} +(.+)$/gm)].map((m) => m[1]!.replace(/\*\*|\[([^\]]+)\]\([^)]*\)/g, "$1").trim()); if (h.length < SUPPORT_PLANS.desk.library.contents_from) return "";
  return `<nav class="otc-toc" aria-label="${L.esc(L.t("otc_contents"))}"><h3>${L.esc(L.t("otc_contents"))}</h3><ol data-order="fixed" data-why="steps">${h.map((x, i) => `<li><button type="button" class="otc-to" data-act="owp:to:${i}" dir="auto">${L.esc(x)}</button></li>`).join("")}</ol></nav>`;
}
/** Below an article: others about the same thing. */
export function otcNear(L: Pick<OtcLook, "t" | "esc">, list: readonly OhArticle[], own: (r: Record<string, string>) => string): string {
  return list.length ? `<section class="sup-card"><h3>${L.esc(L.t("otc_near"))}</h3><ul class="sup-list" data-order="fixed" data-why="most_used">${list.map((a) => `<li><button type="button" class="owp-link" data-act="owp:read:${L.esc(a.id)}"><span dir="auto">${L.esc(own(a.title))}</span></button></li>`).join("")}</ul></section>` : "";
}
const otcPlain = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
/** Every action by its own words: typed in part, at most eight, the ones that begin with it first. */
export function otcFound(all: readonly OtcAct[], words: string): OtcAct[] {
  const w = otcPlain(words).trim(); if (!w) return []; const seen = new Set<string>();
  return all.filter((a) => otcPlain(a.label).includes(w) && !seen.has(a.label) && seen.add(a.label)).sort((a, b) => Number(otcPlain(b.label).startsWith(w)) - Number(otcPlain(a.label).startsWith(w)) || a.label.localeCompare(b.label)).slice(0, 8);
}
/** What was found, drawn again at every letter without touching the box. */
export function otcFoundHtml(L: Pick<OtcLook, "t" | "esc">, all: readonly OtcAct[], words: string): string {
  const list = otcFound(all, words); return list.length ? `<ul class="sup-list" data-order="fixed" data-why="most_used">${list.map((a) => `<li class="sup-row"><button type="button" class="sup-q" data-act="ohv:run:${L.esc(a.act)}">${L.esc(a.label)}</button></li>`).join("")}</ul>` : words.trim() ? `<p role="status">${L.esc(L.t("ohw_none"))}</p>` : "";
}
/** The button that opens the search; "" while it is open. */
export const otcFindBtn = (K: OhhKit, all: readonly OtcAct[] | null): string => (all ? "" : K.btn("ohv:actions:1", "otc_find"));
export function otcFindHtml(L: OtcLook, K: OhhKit, all: readonly OtcAct[] | null, words: string): string {
  if (!all) return "";
  return `<section class="sup-card" role="search"><label class="sup-field" for="otcFind"><span>${L.esc(L.t("otc_find"))}</span><input type="search" id="otcFind" data-in="ohv:actfind" data-suggest="actions" value="${L.esc(words)}" placeholder="${L.esc(L.t("ohv_hours"))}" autocomplete="off"></label><div id="otcFound">${otcFoundHtml(L, all, words)}</div><div class="sup-btns">${K.btn("ohv:actions:", "sul_stay")}</div></section>`;
}
