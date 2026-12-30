/** The help articles of a business's own help desk (SUPPORT, "Bold rows" G, 2026-12-30): who may read one, when it is read again, what a helper says is wrong in it, pieces of
 *  text used in many, and files that go with it. The rules are the engine's (ts/src/ownhelp.ts); this part only draws. Words: prefix olb_. */
import { uploadHtml } from "./placeholder.js";
import { ohOldPath, ohSeen } from "./ownhelp.js";
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import type { Notice } from "./errorbox.js";
import type { OhhKit } from "./ownhandview.js";
import type { OhArticle, OhTicket, OwnHelpDesk } from "./ownhelp.js";

interface OlbLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; num: (n: number) => string; when: (at: number) => string }
const olbOwn = (r: Record<string, string>, lang: string): string => r[lang.split("-")[0]!] ?? Object.values(r)[0] ?? "";
const OLB_FOR: Readonly<Record<string, string>> = { "": "olb_all", signed: "olb_signed", link: "olb_link", team: "olb_team" };
const olbMonths = (L: OlbLook, n: number): string => new Intl.NumberFormat(L.lang, { style: "unit", unit: "month", unitDisplay: "long" }).format(n);
/** Who may read it, in the list of articles; "" for everybody. */
export const olbFor = (L: OlbLook, a: OhArticle): string => (a.for ? L.t(OLB_FOR[a.for]!) : "");

/** In the form of one article: its readers, when to read it again, what is wrong in it and its files. */
export function olbForm(L: OlbLook, K: OhhKit, f: Readonly<Record<string, string>>, a: OhArticle | undefined): string {
  const { t, esc } = L;
  return `${K.pick("olbFor", "areaders", "olb_for", f["areaders"] ?? "", SUPPORT_PLANS.desk.library.for.map((x) => ({ value: x, label: t(OLB_FOR[x]!) })), false)}${K.pick("olbCheck", "acheck", "olb_check", f["acheck"] ?? "0", SUPPORT_PLANS.desk.library.check_months.map((n) => ({ value: String(n), label: n ? olbMonths(L, n) : t("ohx_never") })), false)}${K.pick("otcQuiet", "aquiet", "otc_quiet", f["aquiet"] ?? "", [{ value: "", label: t("otc_q_yes") }, { value: "1", label: t("otc_q_no") }], false)}${a?.flags?.length ? olbFlags(L, K, a) : ""}
    ${a ? `<fieldset class="sow-set" id="olbFiles" tabindex="-1"><legend>${esc(t("olb_files"))}</legend>${(a.files ?? []).map((x) => (x.state === "checking" ? uploadHtml(x.name, 100, "sent", t) : `<p><bdi>${esc(x.name)}</bdi>${ohSeen(x) ? "" : ` · ${esc(t(x.state === "held" ? "ohv_f_held" : "ohv_f_refused"))}`}</p>`) + `<div class="sup-btns">${K.btn(`ohv:unfile:${esc(x.id)}`, "olv_remove", "", ` aria-label="${esc(`${t("olv_remove")}: ${x.name}`)}"`)}</div>`).join("")}<div class="sup-btns">${K.btn("ohv:artfile", "ohv_f_add")}</div><input type="file" id="olbFile" class="ohv-file" data-in="ohv:artfile" tabindex="-1" aria-label="${esc(t("olb_files"))}"></fieldset>` : ""}`;
}
const olbFlags = (L: OlbLook, K: OhhKit, a: OhArticle): string => `<ul class="sup-list" data-order="fixed" data-why="time_size">${a.flags!.map((x) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${L.esc(x.text)}</span><span dir="auto">${L.esc(K.name(x.by))} · ${L.esc(L.when(x.at))}</span></li>`).join("")}</ul>`;
/** A page of the business's own website for the search of its help page. */
export function olbPageForm(L: OlbLook, K: OhhKit, f: Readonly<Record<string, string>>): string { return `<p>${L.esc(L.t("olp_rule"))}</p>${K.box("ohvName", "name", "ohv_name", f["name"] ?? "", L.t("sud_t_orders"))}${K.box("otcUrl", "url", "gw_slug", f["url"] ?? "", "https://shop.example/delivery")}${K.box("olpAbout", "pabout", "ohv_words", f["pabout"] ?? "", L.t("ohv_words_hint"), true)}`; }
/** Shown articles whose time has come, or that a helper says are wrong: read again, changed, or still right with one press. */
export function olbDue(L: OlbLook, K: OhhKit, D: OwnHelpDesk, now: number): string {
  const list = D.toCheck(now).map((id) => D.articles.find((a) => a.id === id)!); if (!list.length) return ""; const { t, esc } = L;
  return `<section class="sup-card"><h2>${esc(t("olb_due"))} ${esc(L.num(list.length))}</h2>${list.map((a) => `<div class="sup-row"><p dir="auto"><strong>${esc(olbOwn(a.title, L.lang))}</strong></p>${D.poor(a) ? `<p>${esc(t("olb_poor"))} · ${esc(t("owp_yes"))}: ${esc(L.num(a.yes))} · ${esc(t("owp_no"))}: ${esc(L.num(a.no))}</p>` : ""}${a.flags?.length ? olbFlags(L, K, a) : ""}<div class="sup-btns">${K.btn(`ohv:edit:${a.id}`, "ohv_change")}${K.btn(`ohv:stillright:${a.id}`, "olb_right")}</div></div>`).join("")}</section>`;
}
export function olbBlockForm(L: OlbLook, K: OhhKit, f: Readonly<Record<string, string>>): string {
  const name = (f["name"] ?? "").trim() || L.t("ohv_hours"); return `<p>${L.esc(L.t("olb_blocks_rule", { sign: `{{${name}}}` }))}</p>${K.box("ohvName", "name", "ohv_name", f["name"] ?? "", L.t("ohv_hours"))}${K.box("ohvText", "text", "ohv_text", f["text"] ?? "", L.t("ohv_article_hint"), true)}`;
}
/** Beside a ticket: the articles that speak of the same thing, those for helpers only too; and one press to say something in one is wrong. show: draws an article's words. */
export function olbFound(L: OlbLook, K: OhhKit, D: OwnHelpDesk, x: OhTicket, f: Readonly<Record<string, string>>, show: (a: OhArticle) => string): string {
  const list = D.search(x.text, x.lang.split("-")[0]!, "team"); if (!list.length) return ""; const { t, esc } = L;
  return `<section class="sup-card"><h2>${esc(t("olb_found"))}</h2>${list.map((a) => `<details class="owp-may"${f["flag_id"] === a.id ? " open" : ""}><summary dir="auto">${esc(olbOwn(a.title, L.lang))}${a.for === "team" ? ` · ${esc(t("olb_team"))}` : ""}</summary>${show(a)}${f["flag_id"] === a.id ? `<div data-form>${K.must(K.box("olbFlag", "flag_text", "olb_flag_what", f["flag_text"] ?? "", t("sul_note_hint"), true), "olbFlag")}<div class="sup-btns">${K.btn(`ohv:flagsend:${a.id}`, "sup_start", "sup-primary", " data-send")}${K.btn("ohv:flag:", "sul_stay")}</div></div>` : `<div class="sup-btns">${K.btn(`ohv:flag:${a.id}`, "olb_flag")}</div>`}</details>`).join("")}</section>`;
}
/** Under an article on the help page: what goes with it, once it passed its check. */
export function olbFilesHtml(L: Pick<OlbLook, "t" | "esc">, a: OhArticle): string { const list = (a.files ?? []).filter(ohSeen); return list.length ? `<h3>${L.esc(L.t("olb_files"))}</h3><div class="sup-btns">${list.map((x) => `<button type="button" data-act="owp:artfile:${L.esc(x.id)}"><bdi>${L.esc(x.name)}</bdi></button>`).join("")}</div>` : ""; }
// ---- sections inside sections, the addresses an article had elsewhere, and when it was last changed (rows K, 2026-12-30) ------
/** The articles by section, each section inside the one it stands in, with its few words; a section with nothing in it or below it is not shown. */
export function olbShelf(L: Pick<OlbLook, "t" | "esc" | "lang">, D: OwnHelpDesk, live: readonly OhArticle[], list: (a: readonly OhArticle[]) => string, other: string): string {
  const { esc } = L, kept = new Set(D.sections.map((s) => s.id)), none = live.filter((a) => !kept.has(a.section ?? ""));
  const level = (up: string, h: number): string => D.sections.filter((s) => (s.in ?? "") === up).map((s) => ({ s, name: olbOwn(s.name, L.lang) })).sort((x, y) => x.name.localeCompare(y.name, L.lang)).map(({ s, name }) => {
    const own = live.filter((a) => a.section === s.id || a.also?.includes(s.id)), below = level(s.id, h + 1), about = s.about ? olbOwn(s.about, L.lang) : ""; if (!own.length && !below) return "";
    return `<section class="olb-shelf"><h${h} dir="auto">${esc(name)}</h${h}>${about ? `<p dir="auto">${esc(about)}</p>` : ""}${own.length ? list(own) : ""}${below}</section>`;
  }).join("");
  return level("", 3) + (none.length ? `${none.length < live.length ? `<h3>${esc(other)}</h3>` : ""}${list(none)}` : "");
}
/** The name of a section with those it stands in, for a list or a choice. */
export const olbWhere = (D: OwnHelpDesk, id: string, lang: string): string => [...D.above(id).reverse(), id].map((x) => olbOwn(D.sections.find((s) => s.id === x)?.name ?? {}, lang)).filter(Boolean).join(" / ");
/** In the form of a section: a few words about it, and where it stands. */
export function olbSection(L: OlbLook, K: OhhKit, D: OwnHelpDesk, f: Readonly<Record<string, string>>, id: string): string {
  const may = D.sections.filter((s) => s.id !== id && !D.above(s.id).includes(id)).map((s) => ({ value: s.id, label: olbWhere(D, s.id, L.lang) })).sort((x, y) => x.label.localeCompare(y.label, L.lang));
  return `${K.box("olbAbout", "sabout", "olb_about", f["sabout"] ?? "", L.t("sup_is_order_wrong"), true)}${may.length ? K.pick("olbIn", "sin", "olb_in", f["sin"] ?? "", [{ value: "", label: L.t("ohb_nothing") }, ...may], false) : ""}`;
}
/** In the form of an article: the addresses it had on another help desk, one on each line. */
export const olbOlds = (L: OlbLook, K: OhhKit, f: Readonly<Record<string, string>>): string => `${K.box("olbOlds", "aolds", "olb_olds", f["aolds"] ?? "", "/hc/articles/12", true)}<p>${L.esc(L.t("olb_olds_rule"))}</p>`;
/** What is wrong with the addresses or the place of a section, with its way out; null when all is well. */
export function olbBad(L: OlbLook, D: OwnHelpDesk, r: { ok: boolean; why?: string; by?: string; limit?: number }): Notice | null {
  if (r.ok) return null; const { t } = L, olds = { label: t("olb_olds"), focus: "olbOlds" };
  if (r.why === "link") return { level: "error", text: t("olb_e_old", { address: r.by ?? "" }), fix: olds }; if (r.why === "in_use") return { level: "error", text: t("olb_e_taken", { title: olbOwn(D.articles.find((a) => a.id === r.by)?.title ?? {}, L.lang) }), fix: olds };
  if (r.why === "step") return { level: "error", text: t("olb_e_deep", { n: L.num(SUPPORT_PLANS.desk.articles.levels) }), fix: { label: t("olb_in"), focus: "olbIn" } }; return null;
}
/** The old addresses as they are typed. */
export const olbLines = (text: string): string[] => [...new Set(text.split("\n").filter((x) => x.trim()).map((x) => ohOldPath(x) ?? x.trim()))];
