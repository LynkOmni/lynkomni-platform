/** A school's own public page, on anyone's own phone (build section 9B; shop.lynkomni.com/(username)/school; rules in
 *  catalog/school.v1.json public). Looking needs no account. A whole year's cost comes with everything that must be paid; no learner, and
 *  not how many applied, is ever shown. Everything runs on the real engines (LiveSchoolPublic on LynkSchool's admissions, fees, letters
 *  and cards). Sample school only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { Country, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { watchNames } from "../../../ts/src/names.js";
import { SCHOOL } from "../../../ts/src/school.generated.js";
import { LiveSchool } from "../../../ts/src/schoollive.js";
import type { ScRes } from "../../../ts/src/schoollive.js";
import { LiveAdmissions } from "../../../ts/src/schooladmit.js";
import type { SaReason } from "../../../ts/src/schooladmit.js";
import { LiveFees } from "../../../ts/src/schoolfees.js";
import { LiveFamilies } from "../../../ts/src/schoolfamilies.js";
import { LiveSchoolWide } from "../../../ts/src/schoolwide.js";
import { SCHOOL_KIND } from "../../../ts/src/schoolkinds.js";
import { LiveSchoolPublic } from "../../../ts/src/schoolpublic.js";
import type { SpCode, SpReport } from "../../../ts/src/schoolpublic.js";

declare const DATA: Build;
type View = "school" | "apply" | "code";
const S: PanelState & { view: View; me: string; t: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "school", me: "", t: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const nowS = (): number => Math.floor(Date.now() / 1000) + S.t, TODAY = (): string => new Date(nowS() * 1000).toISOString().slice(0, 10);
const dayAt = (n: number): string => new Date((nowS() + n * 86_400) * 1000).toISOString().slice(0, 10);

const SPG_WHY: Record<SaReason, string> = { sibling: "sch_by_sibling", staff_child: "sch_by_staff", distance: "sch_by_distance", entrance_mark: "sch_by_mark", date_applied: "sch_by_date", special_need: "sch_by_need" };
const SPG_STATE: Record<string, string> = { applied: "sch_st_applied", waiting: "sd_col_waiting", offered: "cc_col_offered", accepted: "so_q_accepted", declined: "pt_col_declined", refused: "sc_f_refused", withdrawn: "gw_cs_withdrawn" };
const SPG_BAD: Record<SpReport, string> = { not_real: "scp_r_real", wrong_price: "scp_r_price", money_first: "scp_r_money", unsafe: "scp_r_unsafe" };
const SPG_CODE: Record<SpCode["what"], string> = { letter: "scp_letter", card: "scp_card", record: "scp_record" };
const F = { child: "", sib: false, code: "", why: "not_real" };
let NOTE: { ok: boolean; text: string } | null = null, FOUND: { ok: boolean; text: string } | null = null, E: LiveSchool, P: LiveSchoolPublic, A: LiveAdmissions, NO = 0;
function seed(k = ""): void {
  NOTE = null; FOUND = null; S.t = 0; Object.assign(F, { child: "", sib: false, code: "", why: "not_real" }); S.me = ["", "none", "unchecked", "letter", "wrong", "wait"].includes(k) ? "" : "Nadia"; NO = 0;
  E = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "bea", name: "Bea", role: "bursar" }], TODAY, nowS);
  const a = E.addTerm("ama", t("sch_term_1"), dayAt(-20), dayAt(70)).id!, b = E.addTerm("ama", t("scp_term_2"), dayAt(85), dayAt(160)).id!, one = E.addClass("omar", "1A", "tia", [{ subject: t("sch_maths"), teacher: "tia" }]).id!, four = E.addClass("omar", "4A", "tia", [{ subject: t("sch_maths"), teacher: "tia" }]).id!, zoe = E.enrol("omar", { name: "Zoe", adult: false, cls: four, since: dayAt(-20) }).id!; E.addGuardian("omar", zoe, "Nadia", "h1", "");
  A = new LiveAdmissions(E); const cur = C.pack().currency, unit = 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 0), fees = new LiveFees(E, cur), wide = new LiveSchoolWide(E, () => "K7QM-2XWP-9DRT"), kin = new LiveFamilies(E, () => "C4RD-7TNE-3HJK");
  P = new LiveSchoolPublic(E, A, fees, [{ what: "letter", look: (c) => { const r = wide.check(c); return r.real ? { valid: r.valid } : null; } }, { what: "card", look: (c) => { const r = kin.check(c); return r.real ? { valid: r.valid } : null; } }], () => `LORPT-${++NO}`);
  if (k !== "none") { P.write("omar", { about: t("sch_n_about_eg"), kinds: ["primary"], languages: t("sch_n_langs_eg").split(/[,\u060C\u3001\uFF0C]/).map((x) => x.trim()), phone: "" }); P.approve("ama"); if (k !== "unchecked") P.checked(true); }
  for (const [c, n] of [[one, 120], [four, 150]] as const) for (const [x, d] of [[a, 10], [b, 95]] as const) fees.setPlan("bea", { cls: c, term: x, items: [{ name: t("sch_fee_tuition"), amount: n * unit }, ...(x === a ? [{ name: t("scp_books"), amount: 25 * unit }] : [])], due: dayAt(d) });
  if (k !== "closed") A.open("ama", { name: "1A · 2027", cls: one, places: 2, from: dayAt(-3), to: dayAt(40), order: ["sibling", "date_applied"] });
  const r = A.rounds[0]?.id ?? ""; if (k === "applied" || k === "offered") { A.apply(r, "Bo", [{ name: "Ann" }], nowS() - 90); P.apply("Nadia", r, [{ name: "Leo", sibling: k === "offered" }]); for (const c of A.children) A.wait("ama", c.id); if (k === "offered") A.offer("ama", P.mine("Nadia")[0]!.id, 10); }
  const l = wide.letter("omar", { learner: zoe, kind: "enrolled", langs: ["en"], asked: "Nadia" }); wide.approveLetter("ama", l.id!); if (k === "letter") { F.code = "K7QM-2XWP-9DRT"; look(); } if (k === "wrong") { F.code = "K7QM-2XWP-9DRX"; look(); } if (k === "wait") for (let i = 0; i <= SCHOOL.public.wrong_codes; i++) { F.code = `K7QM-2XWP-${i}AAA`; look(); }
}
const date = (d: string): string => C.date(Date.parse(`${d}T12:00:00Z`)), money = (n: number): string => C.money(n);
const row = (a: string, b: string, more = ""): string => `<li class="mrow"><div><strong><bdi>${esc(a)}</bdi></strong>${b ? `<span><bdi>${esc(b)}</bdi></span>` : ""}</div>${more}</li>`;
const tag = (x: string): string => `<span class="tag">${esc(x)}</span>`;
const card = (id: string, title: string, body: string): string => `<section class="mcard" aria-labelledby="h_${id}"><h3 id="h_${id}" dir="auto">${esc(title)}</h3>${body}</section>`;
const ul = (rows: string[]): string => `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>`;
const btn = (a: string, word: string, kind = "secondary", off = false): string => `<button class="${kind}" data-act="${a}"${off ? " disabled" : ""}>${esc(word)}</button>`;
const note = (k: string, x?: Record<string, string | number>): string => `<p class="note">${esc(t(k, x))}</p>`;
const list = (a: string[]): string => { try { return new Intl.ListFormat(S.lang, { type: "unit", style: "short" }).format(a); } catch { return a.join(", "); } };
const says = (n: { ok: boolean; text: string } | null): string => (n ? noticeHtml(t, n.ok ? { level: "success", text: n.text } : { level: "warning", text: n.text, how: t("fd_check_retry") }) : "");
const offline = (): string => (S.online ? "" : note("fd_go_online"));
const signIn = (): string => `${note("scp_sign")}${btn("signin", t("sign_in"), "primary", !S.online)}${offline()}`;

function about(): string {
  const p = P.page(); if (!p) return `<p role="status">${esc(t("scp_gone"))}</p>`; const costs = P.costs();
  return `<div class="mcard"><p dir="auto">${esc(p.about)}</p><p><strong>${esc(list(p.kinds.map((k) => t(SCHOOL_KIND[k]!))))}</strong></p><p class="note"><bdi>${esc(t("scp_teach", { list: list(p.languages) }))}</bdi></p>${p.checked ? noticeHtml(t, { level: "success", text: t("scp_checked", { day: date(p.checked) }) }) : note("scp_unchecked")}</div>
    ${costs.length ? costs.map((c) => card(`c${c.cls}`, `${t("sch_class")} ${c.name}`, `<p class="big">${esc(t("scp_year", { amount: `\u2068${money(c.year)}\u2069` }))}</p>${note("scp_all")}${c.terms.map((x) => `<p class="note"><bdi>${esc(x.term)}</bdi> · ${esc(`${t("cs_f_due")}: ${date(x.due)}`)}</p>${ul(x.items.map((i) => row(i.name, "", tag(money(i.amount)))))}`).join("")}`)).join("") : `<p>${esc(t("scp_no_cost"))}</p>`}
    ${card("report", t("scp_report"), S.me ? (P.reports.length ? `<p role="status">${esc(t("scp_reported"))}</p>` : `<label class="mfield" for="why"><span>${esc(t("mk_f_wrong"))}</span><select id="why">${SCHOOL.public.reports.map((r) => `<option value="${r}"${F.why === r ? " selected" : ""}>${esc(t(SPG_BAD[r]))}</option>`).join("")}</select></label>${F.why === "unsafe" ? alertNoteHtml(t, { word: "urgent", text: t("scp_danger"), how: t("scp_danger_how") }) : ""}${btn("report", t("mk_report"), "secondary", !S.online)}${offline()}`) : signIn())}`;
}
function applying(): string {
  if (!P.page()) return `<p role="status">${esc(t("scp_gone"))}</p>`; const rounds = P.rounds(), day = TODAY(), mine = S.me ? P.mine(S.me) : [];
  return `${mine.map((c) => card(c.id, c.name, `<p>${tag(t(SPG_STATE[c.state] ?? "sch_st_applied"))}</p><p class="note"><bdi>${esc(c.round)}</bdi></p>${c.number ? `<p>${esc(t("scp_number", { n: c.number }))}</p>` : ""}${c.until ? `<p>${esc(t("scp_offer", { day: date(c.until) }))}</p><div class="days">${btn(`yes:${c.id}`, t("scp_yes"), "primary", !S.online)}${btn(`no:${c.id}`, t("scp_no"), "secondary", !S.online)}</div>` : c.state === "applied" || c.state === "waiting" ? btn(`back:${c.id}`, t("scp_back"), "secondary", !S.online) : ""}`)).join("")}
    ${rounds.length ? rounds.map((r) => card(r.id, r.name, `${ul([row(t("scp_places"), "", tag(String(r.places))), row(t(r.from > day ? "scp_from" : "scp_until", { day: date(r.from > day ? r.from : r.to) }), "")])}<p class="note">${esc(t("sch_order_is", { list: list(r.order.map((o) => t(SPG_WHY[o]))) }))}</p>${r.from > day ? "" : S.me ? `<label class="mfield" for="child"><span>${esc(t("scp_child"))}</span><input id="child" autocomplete="off" value="${esc(F.child)}" placeholder="${esc(t("of_grid_eg", { x: "Leo" }))}"></label><label class="tick"><input type="checkbox" id="sib"${F.sib ? " checked" : ""}><span>${esc(t("sch_by_sibling"))}</span></label>${note("scp_no_paper")}${btn(`apply:${r.id}`, t("scp_send"), "primary", !S.online)}${offline()}` : signIn()}`)).join("") : `<p role="status">${esc(t("scp_no_round"))}</p>`}`;
}
function look(): void { const r = P.check(F.code); FOUND = r.ok ? (r.found ? { ok: r.found.valid, text: t(r.found.valid ? SPG_CODE[r.found.what] : "scp_over") } : { ok: false, text: t("scp_unreal") }) : { ok: false, text: r.why === "wait" ? t("scp_wait", { n: Math.ceil(P.waitFor() / 60) }) : t("fd_type_again") }; }
function codes(): string { return `<div class="mcard"><p>${esc(t("scp_code_how"))}</p><label class="mfield" for="code"><span>${esc(t("sch_code_f"))}</span><input id="code" autocomplete="off" autocapitalize="characters" value="${esc(F.code)}" placeholder="${esc(t("of_grid_eg", { x: "K7QM-2XWP-9DRT" }))}"></label>${btn("look", t("sch_k_check"), "primary", !S.online)}${offline()}</div>${says(FOUND)}`; }

const SPG_TABS: readonly [View, string, string][] = [["school", "scp_about", "ui-home"], ["apply", "scp_apply", "ui-doc"], ["code", "scp_code", "ui-check"]];
const PATH: Record<View, string> = { school: "/school.of.fine.art/school", apply: "/school.of.fine.art/school?step=apply", code: "/school.of.fine.art/school?step=code" };
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { if (TRAIL?.canBack()) TRAIL.back(); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null, REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".phone"), screens: [$("#screen")], turn: S.turn, width: 400, sidewaysWidth: 800, shape: { width: 390, height: 844, device: "phone" } }, REFIT);
function draw(): void {
  const el = $("#screen"); if (!el) return; const keep = el.querySelector(".rbody")?.scrollTop ?? 0;
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  el.innerHTML = `<header class="rtop"><strong>${esc(t("scp_name"))}</strong><span class="net${S.online ? "" : " off"}">${esc(t(S.online ? "online" : "offline"))}</span></header><div class="rbody" data-wait-area data-shape="list"><h2>${esc(t(SPG_TABS.find((x) => x[0] === S.view)![1]))}</h2>${says(NOTE)}${S.view === "school" ? about() : S.view === "apply" ? applying() : codes()}<p class="note">${esc(t("scp_sample"))}</p></div>
    <nav class="mtabs" style="grid-template-columns:repeat(${SPG_TABS.length},1fr)" aria-label="${esc(t("scp_title"))}" data-order="fixed" data-why="most_used">${SPG_TABS.map(([v, k, i]) => `<button data-act="view:${v}" aria-current="${S.view === v ? "page" : "false"}">${icon(i)}<span>${esc(t(k))}</span></button>`).join("")}</nav>`;
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://shop.lynkomni.com${PATH[S.view]}`;
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
const top = (): void => { const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; };
function act(a: string): void {
  const [k = "", v = ""] = a.split(":"); NOTE = null;
  const said = (r: ScRes, word: string): void => { NOTE = { ok: r.ok, text: t(r.ok ? word : r.why === "already_applied" ? "sch_why_already" : r.why === "name" ? "crl_why_name" : r.why === "not_open" ? "scp_no_round" : "fd_type_again") }; top(); };
  if (k === "view") { S.view = v as View; FOUND = null; top(); }
  else if (!S.online) { /* nothing is sent, answered or checked with no internet */ }
  else if (k === "signin") S.me = "Nadia";
  else if (k === "apply") { const r = P.apply(S.me || null, v, [{ name: F.child, sibling: F.sib }]); said(r, "scp_sent"); if (r.ok) { F.child = ""; F.sib = false; } }
  else if (k === "yes" || k === "no") said(P.answer(S.me, v, k === "yes"), "acl_ok_kept");
  else if (k === "back") said(P.withdraw(S.me, v), "acl_ok_kept");
  else if (k === "look") look();
  else if (k === "report") said(P.report(S.me || null, F.why as SpReport), "scp_reported");
  draw();
}
const STATES = ["school", "unchecked", "none", "round", "applied", "offered", "closed", "letter", "wrong", "wait"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  stateButtons($("#stateButtons"), STATES, (k) => { seed(k === "school" ? "" : k); S.view = ["school", "unchecked", "none"].includes(k) ? "school" : ["letter", "wrong", "wait"].includes(k) ? "code" : "apply"; top(); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (!DEV.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement; if (i.id === "child") F.child = plain(i.value).slice(0, 80); else if (i.id === "code") F.code = plain(i.value).slice(0, 40); });
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; if (i.id === "why") { F.why = i.value; draw(); } else if (i.id === "sib") F.sib = i.checked; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); if (c.dataset["ctl"] === "lang" || c.dataset["ctl"] === "country") seed(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  REFIT = fitRig($("#rig"), 400); turnNow();
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.view, path: PATH[S.view] }), state: S, keys: ["view"], draw: () => { NOTE = null; draw(); }, scroll: () => document.querySelector<HTMLElement>("#screen .rbody"), device: "phone" });
}
main();
watchNames(document.body, () => t);
