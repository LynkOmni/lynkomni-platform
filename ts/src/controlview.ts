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
export interface CpData { names: { key: string; n: number }[]; /** key: language, a tab, the word. */ finds: { key: string; n: number }[]; rows: CwRow[]; min: number;
  /** LynkSaver's own revenue line, as services/control.py saver_line answers it: dollars in cents, null where too few sellers are behind it. */
  saver?: (view: CpView, by: CpBy) => CpSaver[];
  /** Customers by their number of plans (services/plans.py of_steps): dollars in cents, null where too few customers are behind it. */
  steps?: readonly CpStep[] }
export interface CpStep { plans: number; customers: number | null; pay: number | null; saved: number | null }
export type CpView = "day" | "week" | "month" | "year";
export type CpBy = "country" | "currency" | "service";
export interface CpSaver { period: string; group: string; own: number | null; earned: number | null; received: number | null; apart: { currency: string; minor: number }[] }
export interface CpSaverLook { view: CpView; by: CpBy }
const CP_PART: Readonly<Record<CwPart, string>> = { adverts: "cp_adverts", apps: "cp_apps", articles: "cp_articles", assist: "cp_assist", checks: "cp_checks", feedback: "cp_feedback", finds: "cp_finds", health: "cp_health", layouts: "cp_layouts", legal: "cp_legal", looks: "cp_looks", medix: "cp_medix", names: "cp_names", saver: "", senders: "cp_senders", switches: "cp_switches", safety: "cp_safety", status: "cp_status", trust: "cp_trust" };
const CP_KIND: Readonly<Record<string, string>> = { revenue: "cp_revenue", delivery: "cp_delivery", email: "cp_email", review: "cp_review" };
const cpNum = (L: CpLook, n: number): string => new Intl.NumberFormat(L.lang).format(n);
const cpFigure = (L: CpLook, x: CwJudged, v: number): string => x.kind === "revenue" ? new Intl.NumberFormat(L.lang, { style: "currency", currency: CONTROL.report_currency, maximumFractionDigits: 0 }).format(Math.trunc(v / 100))
  : new Intl.NumberFormat(L.lang, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.floor(v / 10) / 1000);
/** The parts this role may open, A to Z in the reader's language. */
export const cpParts = (role: string): CwPart[] => (Object.keys(CONTROL.parts) as CwPart[]).filter((p) => cwMay(role, p));
export function cpBarHtml(L: CpLook, role: string, now: CwPart): string {
  const xs = menuOrder(cpParts(role).map((p) => ({ id: p, label: CP_PART[p] ? L.t(CP_PART[p]) : L.name(p) })), L.lang); if (xs.length < 2) return "";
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
const CP_VIEW: Readonly<Record<CpView, string>> = { day: "cp_sv_day", week: "cp_sv_week", month: "cp_sv_month", year: "cp_sv_year" };
const CP_BY: Readonly<Record<CpBy, string>> = { country: "cc_s_country", currency: "cp_sv_currency", service: "aq_service" };
/** A period in the reader's own words: a week shows its Monday and its Sunday. */
export function cpPeriod(lang: string, view: CpView, period: string): string {
  const f = (o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => new Intl.DateTimeFormat(lang, { ...o, timeZone: "UTC" }), at = (x: string): Date => new Date(`${x}T00:00:00Z`);
  if (view === "year") return f({ year: "numeric" }).format(at(`${period}-01-01`)); if (view === "month") return f({ year: "numeric", month: "long" }).format(at(`${period}-01`)); if (view === "day") return f({ dateStyle: "medium" }).format(at(period));
  const [y, w] = period.split("-W").map(Number), jan4 = new Date(Date.UTC(y!, 0, 4)), monday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86_400_000 + (w! - 1) * 7 * 86_400_000), d = f({ dateStyle: "medium" });
  return `${d.format(monday)} – ${d.format(new Date(monday.getTime() + 6 * 86_400_000))}`;
}
/** LynkSaver's own revenue line (SAVER everywhere, part 12): the share earned and received is new money; our own sales with it are already counted under plans and are never added. */
export function cpSaverHtml(L: CpLook, d: CpData, at: CpSaverLook): string {
  const { t, esc } = L, rows = d.saver?.(at.view, at.by) ?? [], money = (n: number, c: string = CONTROL.report_currency): string => { const f = new Intl.NumberFormat(L.lang, { style: "currency", currency: c }); return f.format(n / 10 ** (f.resolvedOptions().maximumFractionDigits ?? 2)); };
  const pick = (kind: "view" | "by", now: string, xs: readonly { id: string; label: string }[], why: string, word: string): string => `<div class="cp-bar" role="group" aria-label="${esc(word)}"${why}>${xs.map((x) => `<button type="button" class="cp-part" data-act="cp:${kind}:${x.id}" aria-pressed="${x.id === now}">${esc(x.label)}</button>`).join("")}</div>`;
  const called = (g: string): string => at.by === "country" ? new Intl.DisplayNames([L.lang], { type: "region" }).of(g) ?? g : at.by === "currency" ? g : g === "plans" ? t("cp_sv_plans") : L.name(g);
  const figure = (word: string, n: number | null): string => (n === null ? "" : `<div><dt>${esc(t(word))}</dt><dd>${esc(money(n))}</dd></div>`);
  const row = (x: CpSaver): string => `<section class="cp-sv"><h3 data-names="off">${esc(called(x.group))}</h3>${x.earned === null ? `<p class="cc-small">${esc(t("cp_few"))}</p>` : `<dl>${x.earned || x.received || !x.own ? figure("cp_sv_share", x.earned) + figure("cp_sv_received", x.received) : ""}${x.own ? figure("cp_sv_own", x.own) : ""}</dl>${x.apart.length ? `<p class="cc-small">${esc(t("cp_sv_apart", { list: x.apart.map((a) => money(a.minor, a.currency)).join(", ") }))}</p>` : ""}`}</section>`;
  const periods = [...new Set(rows.map((x) => x.period))].sort().reverse();
  return `${pick("view", at.view, (Object.keys(CP_VIEW) as CpView[]).map((v) => ({ id: v, label: t(CP_VIEW[v]) })), ' data-order="fixed" data-why="time_size"', t("cp_sv_period"))}${pick("by", at.by, menuOrder((Object.keys(CP_BY) as CpBy[]).map((v) => ({ id: v, label: t(CP_BY[v]) })), L.lang), "", t("cc_split"))}
    ${periods.length ? `<div class="cc-cards">${periods.map((p) => { const of = rows.filter((x) => x.period === p), known = of.filter((x) => x.earned !== null); return `<section class="cc-block"><h2>${esc(cpPeriod(L.lang, at.view, p))}</h2>${known.length === of.length && of.length > 1 ? `<p class="cp-total"><span>${esc(t("cp_sv_share"))}</span><strong>${esc(money(of.reduce((n, x) => n + x.earned!, 0)))}</strong></p>` : ""}${of.map(row).join("")}</section>`; }).join("")}</div>` : `<p class="cc-empty">${esc(t("cc_none"))}</p>`}<p class="cc-small">${esc(t("cp_sv_note"))}</p>${cpSteps(L, d, money)}`;
}
function cpSteps(L: CpLook, d: CpData, money: (n: number) => string): string {
  const { t, esc } = L, S = d.steps ?? [], num = (n: number): string => new Intl.NumberFormat(L.lang).format(n); if (!S.length) return "";
  const cell = (word: string, v: string): string => `<div><dt>${esc(t(word))}</dt><dd>${esc(v)}</dd></div>`;
  return `<section class="cc-block"><h2>${esc(t("cp_sv_steps"))}</h2>${S.map((x) => `<section class="cp-sv"><h3>${esc(t(x.plans === S[S.length - 1]!.plans && x.plans >= 5 ? "cp_sv_step_top" : x.plans === 1 ? "cp_sv_step_one" : "cp_sv_step", { n: num(x.plans) }))}</h3>${x.customers === null ? `<p class="cc-small">${esc(t("cp_few"))}</p>` : `<dl>${cell("cp_sv_customers", num(x.customers))}${cell("cp_sv_pay", money(x.pay!))}${cell("cp_sv_given", money(x.saved!))}</dl>`}</section>`).join("")}</section>`;
}
/** One press on the line's day, week, month or year, or on how it is split; null for anything else. */
export function cpSaverAct(at: CpSaverLook, act: string): CpSaverLook | null {
  const [a, w, v = ""] = act.split(":"); if (a !== "cp") return null;
  return w === "view" && v in CP_VIEW ? { ...at, view: v as CpView } : w === "by" && v in CP_BY ? { ...at, by: v as CpBy } : null;
}
/** One press on a part: the part to show, or null when it is not one this role may open. */
export function cpAct(role: string, act: string): CwPart | null { const [a, w, p = ""] = act.split(":"); return a === "cp" && w === "part" && cpParts(role).includes(p as CwPart) ? (p as CwPart) : null; }
