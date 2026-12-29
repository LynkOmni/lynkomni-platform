/** LynkOmni's Control Center on screen (staff.lynkomni.com/control-center; build section 12), drawn only here: its parts, each open only
 *  for the roles of catalog/control.v1.json, the names people ask about, the words people looked for and did not find, and how things
 *  stand this week against the week before. The feedback part is ts/src/ideasdesk.ts. Totals only: nobody is ever named. Words cp_ and
 *  cc_ (the page's own pack). Acts are cp:part:<part>. */
import { CONTROL } from "./control.generated.js";
import { cwJudge, cwMay } from "./controlwatch.js";
import type { CwJudged, CwPart, CwRow } from "./controlwatch.js";
import { alertNoteHtml } from "./alertcard.js";
import { menuOrder } from "./navigation.js";

export interface CpLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; name: (id: string) => string; plain: (id: string) => string; language: (code: string) => string }
export interface CpData { names: { key: string; n: number }[]; /** key: language, a tab, the word. */ finds: { key: string; n: number }[]; rows: CwRow[]; min: number }
const CP_PART: Readonly<Record<CwPart, string>> = { adverts: "cp_adverts", apps: "cp_apps", articles: "cp_articles", assist: "cp_assist", checks: "cp_checks", feedback: "cp_feedback", finds: "cp_finds", health: "cp_health", layouts: "cp_layouts", legal: "cp_legal", looks: "cp_looks", medix: "cp_medix", names: "cp_names", senders: "cp_senders", switches: "cp_switches", safety: "cp_safety", status: "cp_status", trust: "cp_trust" };
const CP_KIND: Readonly<Record<string, string>> = { revenue: "cp_revenue", delivery: "cp_delivery", email: "cp_email", review: "cp_review" };
const cpNum = (L: CpLook, n: number): string => new Intl.NumberFormat(L.lang).format(n);
const cpFigure = (L: CpLook, x: CwJudged, v: number): string => x.kind === "revenue" ? new Intl.NumberFormat(L.lang, { style: "currency", currency: CONTROL.report_currency, maximumFractionDigits: 0 }).format(Math.trunc(v / 100))
  : new Intl.NumberFormat(L.lang, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.floor(v / 10) / 1000);
/** The parts this role may open, A to Z in the reader's language. */
export const cpParts = (role: string): CwPart[] => (Object.keys(CONTROL.parts) as CwPart[]).filter((p) => cwMay(role, p));
export function cpBarHtml(L: CpLook, role: string, now: CwPart): string {
  const xs = menuOrder(cpParts(role).map((p) => ({ id: p, label: L.t(CP_PART[p]) })), L.lang); if (xs.length < 2) return "";
  return `<nav class="cp-bar" aria-label="${L.esc(L.t("cp_parts"))}">${xs.map((x) => `<button type="button" class="cp-part" data-act="cp:part:${x.id}" aria-current="${x.id === now}">${L.esc(x.label)}</button>`).join("")}</nav>`;
}
const cpList = (L: CpLook, lead: string, rows: string[], min: number): string => `<section class="cc-block"><h2>${L.esc(L.t(lead))}</h2>${rows.length ? `<ol class="cc-rows" data-order="fixed" data-why="most_used">${rows.join("")}</ol>` : `<p class="cc-empty">${L.esc(L.t("cc_none"))}</p>`}<p class="cc-small">${L.esc(L.t("cp_min", { n: cpNum(L, min) }))}</p></section>`;
export const cpNamesHtml = (L: CpLook, d: CpData): string => cpList(L, "cp_names_lead", d.names.map((x) => `<li data-names="off"><span><strong>${L.esc(L.name(x.key))}</strong> · ${L.esc(L.plain(x.key))}</span><strong>${L.esc(L.t("cp_asked", { n: cpNum(L, x.n) }))}</strong></li>`), d.min);
export const cpFindsHtml = (L: CpLook, d: CpData): string => cpList(L, "cp_finds_lead", d.finds.map((x) => { const [lang = "", word = ""] = x.key.split("\t"); return `<li data-names="off"><span><strong lang="${L.esc(lang)}">${L.esc(word)}</strong> · ${L.esc(L.language(lang))}</span><strong>${L.esc(L.t("cp_looked", { n: cpNum(L, x.n) }))}</strong></li>`; }), d.min);
export function cpHealthHtml(L: CpLook, d: CpData): string {
  const { t, esc } = L, xs = d.rows.map(cwJudge), what = (x: CwJudged): string => (x.kind === "partner" ? x.id : t(CP_KIND[x.kind]!)), bad = xs.filter((x) => x.state === "look");
  const says = (x: CwJudged): string => x.before === null ? t("cp_a_now", { what: what(x), now: cpFigure(L, x, x.now!) }) : t("cp_a_low", { what: what(x), now: cpFigure(L, x, x.now!), before: cpFigure(L, x, x.before) });
  const row = (x: CwJudged): string => `<li class="cp-row"><span>${esc(what(x))}</span>${x.now === null ? `<span>${esc(t("cp_few"))}</span>` : `<strong>${esc(cpFigure(L, x, x.now))}</strong>${x.before === null ? "" : `<span>${esc(t("cp_before", { n: cpFigure(L, x, x.before) }))}</span>`}<span class="cp-state" data-state="${x.state}">${esc(t(x.state === "fine" ? "cp_fine" : "cp_look"))}</span>`}</li>`;
  const own = xs.filter((x) => x.kind !== "partner"), partners = xs.filter((x) => x.kind === "partner");
  return `${bad.length ? `<section class="cc-alerts" aria-label="${esc(t("cc_alerts"))}">${bad.map((x) => alertNoteHtml(t, { word: "please_check", text: says(x), how: t("cp_a_how") })).join("")}</section>` : ""}
    <div class="cc-cards"><section class="cc-block"><h2>${esc(t("cp_week"))}</h2><ul class="cc-rows">${own.map(row).join("")}</ul></section>${partners.length ? `<section class="cc-block"><h2>${esc(t("cp_partners"))}</h2><ul class="cc-rows">${partners.map(row).join("")}</ul></section>` : ""}</div><p class="cc-small">${esc(t("cp_totals"))}</p>`;
}
/** One press on a part: the part to show, or null when it is not one this role may open. */
export function cpAct(role: string, act: string): CwPart | null { const [a, w, p = ""] = act.split(":"); return a === "cp" && w === "part" && cpParts(role).includes(p as CwPart) ? (p as CwPart) : null; }
