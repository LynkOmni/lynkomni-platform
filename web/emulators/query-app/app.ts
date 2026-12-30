/** LynkQuery on a person's own phone, tablet or computer: app.lynkomni.com/search-research. Every page is drawn by the shared view
 *  (ts/src/queryview.ts) on the working engines; this page only gives it the words, the figures' language and who is signed in.
 *  Sample data only: a made-up bakery. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { QyPut } from "../../../ts/src/queryput.js";
import { QY_PAGES, QueryView } from "../../../ts/src/queryview.js";
import type { QyPageId } from "../../../ts/src/queryview.js";
import { wireEmails } from "../../../ts/src/emailfield.js";
import { copyFieldHtml } from "../../../ts/src/copyfield.js";
import { wireSends } from "../../../ts/src/sendcheck.js";
import { qsNew, qsOther, qsWorld } from "../../../ts/src/querysample.js";

declare const DATA: Build;
type Body = "phone" | "tablet" | "computer";
/** Each device with its drawn width, held upright and sideways, and the shape the shared layout rules choose from. */
const BODY = {
  phone: { width: 400, sideways: 800, shape: { interface: "phone.touch", width: 390, height: 844 } },
  tablet: { width: 760, sideways: 1060, shape: { interface: "tablet.touch", width: 800, height: 1280 } },
  computer: { width: 1160, sideways: 1160, shape: { interface: "computer.pointer", width: 1440, height: 900 } },
} as const;
// the review states: every page on the phone, then the pages that change most on the wider screens, and the approvals as each person sees them
const STAGES: readonly [string, Body, QyPageId, string][] = [...QY_PAGES.map((p): [string, Body, QyPageId, string] => [p, "phone", p, "Ama"]),
  ["approve_manager", "phone", "approve", "Joel"], ["approve_staff", "phone", "approve", "Keza"],
  ["tablet_home", "tablet", "home", "Ama"], ["tablet_words", "tablet", "words", "Ama"], ["tablet_approve", "tablet", "approve", "Ama"], ["tablet_setup", "tablet", "setup", "Ama"], ["computer_tools", "computer", "tools", "Ama"],
  ["computer_home", "computer", "home", "Ama"], ["computer_site", "computer", "site", "Ama"], ["computer_visitors", "computer", "visitors", "Ama"], ["computer_answers", "computer", "answers", "Ama"], ["report", "phone", "report", "Ama"], ["invited", "phone", "invited", "Ama"], ["shown", "phone", "shown", "Ama"], ["locked", "phone", "shown", "Ama"], ["reading", "phone", "reading", "Ama"], ["computer_report", "computer", "report", "Ama"], ["shop", "phone", "shop", "Ama"], ["computer_shop", "computer", "shop", "Ama"], ["computer_tools", "computer", "tools", "Ama"], ["new_home", "phone", "home", "Ama"], ["new_ranks", "phone", "ranks", "Ama"], ["computer_new", "computer", "home", "Ama"], ["words_open", "phone", "words", "Ama"], ["tools_open", "phone", "tools", "Ama"], ["ranks_open", "phone", "ranks", "Ama"], ["answers_open", "phone", "answers", "Ama"], ["computer_words_open", "computer", "words", "Ama"], ["new_words_open", "phone", "words", "Ama"]];
const S: PanelState & { body: Body; ticks: number } = { online: true, fail: false, type: "shop", tier: "pro", country: "", realUser: false, practice: false, dark: false, lang: "en", body: "phone", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const W2 = qsWorld(Math.floor(Date.now() / 1000));
const V = new QueryView({
  copy: (name, value) => copyFieldHtml(t, { name, value, long: true, cls: "qv-code" }), country: () => (S.country === "XX" ? "RW" : S.country),  accept: () => { V.page = "home"; }, open: (site) => { FRESH = false; V.load(site === W2.site ? W2 : qsOther(W2, site)); draw(); }, lang: () => S.lang, since: () => Math.floor(Date.now() / 1000), t: (k, v) => t(k, v), num: (n) => new Intl.NumberFormat(C.locale()).format(n), host: true, weekday: (n) => new Intl.DateTimeFormat(C.locale(), { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 11, 28 + n))), month: (m, y) => new Intl.DateTimeFormat(C.locale(), { month: "long", ...(y ? { year: "numeric" } : {}), calendar: "gregory", timeZone: "UTC" }).format(new Date(Date.UTC(y ?? 2026, m - 1, 1))), chip: (s) => chip(s), tongue: (x) => { try { return new Intl.DisplayNames([C.locale()], { type: "language" }).of(x) ?? x; } catch { return x; } }, land: (x) => { try { return new Intl.DisplayNames([C.locale()], { type: "region" }).of(x) ?? x; } catch { return x; } },
  money: (cents) => new Intl.NumberFormat(C.locale(), { style: "currency", currency: "USD", trailingZeroDisplay: "stripIfInteger" } as Intl.NumberFormatOptions).format(cents / 100),   // the sample bakery's figures are in dollars
  day: (d) => new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)),
}, W2);

/** A link to chosen filters, opened by a colleague. */
const byLink = (): boolean => /[#&]list=/.test(location.hash) && V.openLink(location.hash);
let FRESH = false;                       // the review states of a business that begins today
const el = (): HTMLElement => $("#screen");
const WAIT = new PageWait();
const PATH = "/search-research";
/** Back and Forward (NAVIGATION UPDATE 102): each page of LynkQuery is a place of its own. */
const N = { get at(): string { return V.page; }, set at(x: string) { V.page = x as QyPageId; V.note = null; } };
let TRAIL: ScreenTrail<Partial<typeof N>> | null = null;
const place = (): { id: string; path: string; step?: string } => ({ id: V.page, path: PATH, ...(V.page === "home" ? {} : { step: V.page }) });
const seen = (): void => { const a = document.getElementById("address"), p = place(); if (a) a.textContent = `app.lynkomni.com${p.path}${p.step ? `?step=${p.step}` : ""}`; TRAIL?.seen(); };
/** Draws the page again and keeps the menu, the reading place and the button in use where they were. */
const PUT = new QyPut(() => document.getElementById("said"), (k, v) => t(k, v));
/** What the sample owner typed earlier; a new business has typed nothing. */
const typedBefore = (): void => { for (const [k, n] of [["budget", 320], ["sales", 3]] as const) V.f[k] = FRESH ? "" : new Intl.NumberFormat(C.locale()).format(n); };
function draw(): void {
  const el = $("#screen"), turned = S.turn ?? "upright", b = BODY[S.body]; V.line(S.online); if (V.page === "shown" && W2.shown) W2.shown = { ...W2.shown, ...V.shownOf({ name: W2.shown.title, note: "", parts: ["health", "visits", "places", "goals"] }), lang: S.lang };   // the sample client reads it in the language chosen here
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const body = $("#body"); body.className = `qbody ${S.body}`; body.setAttribute("data-turn", S.body === "computer" ? "upright" : turned);
  applyLayout(el, layoutFor(DEVICES, S.body === "computer" ? b.shape : turnedShape(turned, b.shape)));
  PUT.put(el, V);
  wireEmails(el, { t, onEmail: (_id, v) => { V.f["sendto"] = v.text; } });
  pageWaiting(WAIT, S, el, t, draw); seen();
}
const width = (): number => (S.turn === "sideways" ? BODY[S.body].sideways : BODY[S.body].width);
function refit(): void { $("#rig").dataset["width"] = String(width()); fitToWidth($("#rig"), width()); }
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES.map((x) => x[0]), (k) => { const x = STAGES.find((y) => y[0] === k)!; S.body = x[1]; V.allOpen = k.endsWith("_open"); const fresh = k.includes("new"); if (fresh !== FRESH) { FRESH = fresh; V.load(fresh ? qsNew(Math.floor(Date.now() / 1000)) : W2); typedBefore(); } V.act(`go:${x[2]}`); W2.shut = k === "locked"; V.act(`who:${x[3]}`); if (x[2] === "tools" && !V.f["tbin"]) { V.f["tbin"] = "/cakes\n/rye\nbread kigali"; V.act("table"); V.note = null; } draw(); refit(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; typedBefore(); panel(); draw(); wireSends(document, () => t);
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("#screen [data-qy]"); if (!b || b.hasAttribute("disabled")) return;
    KEYS.hide(); if (V.out(b.dataset["qy"] ?? "", W.htmlLang(), el().getAttribute("dir") === "rtl" ? "rtl" : "ltr")) return; V.act(b.dataset["qy"] ?? ""); draw(); if (V.note) $("#screen").querySelector(".qv-said")?.scrollIntoView({ block: "nearest" }); });
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement, n = i.dataset?.["qin"]; if (n) V.f[n] = i.value; });
  document.addEventListener("keydown", (e) => { const i = e.target as HTMLElement, a = i.dataset?.["enter"]; if (e.key === "Enter" && a) { e.preventDefault(); document.querySelector<HTMLElement>(`#screen [data-qy="${a}"]`)?.click(); } });
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement & HTMLSelectElement;
    if (i.dataset?.["qcol"]) { V.column(i.dataset["qcol"] as "word" | "count" | "price" | "tags", Number(i.value)); draw(); }
    else if (i.dataset?.["qpick"]) { V.f[i.dataset["qpick"]] = i.value; if (i.dataset["qpick"] === "jdkind") V.note = null; if (["nspick", "nsriv", "erpage", "etq", "nbday", "ppkind", "sendway", "lkof", "anfact", "wwword", "htword", "htkind", "fiorder", "fitag", "filand", "tgword", "span", "jdkind", "zykind", "aione", "whwho", "whpart", "whdays", "svword", "sdkind", "skkind", "vosrc", "vodev", "afkind", "rlhow", "azshow", "plfront", "hoboard", "voname", "fitagtwo", "fitagno", "kwsite", "jsat", "xsq", "yfkind", "lraof"].includes(i.dataset["qpick"])) draw(); }
    else if (i.dataset?.["qfile"] === "log" && i.files?.[0]) void V.log(i.files[0]).then(draw);
    else if (i.hasAttribute?.("data-qfile") && i.files?.[0]) { const kind = i.dataset["qfile"] ?? ""; void i.files[0].arrayBuffer().then((b) => V.file(new Uint8Array(b), kind)).then(draw); } });
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined);
    // the sandbox cloud answers what was sent a moment ago; never in the middle of typing
    if (W2.report.running && S.online && S.ticks % 12 === 0) { const now = Math.floor(Date.now() / 1000); W2.report.running = false; W2.report.last = { ended: now, new: 0, fixed: 0, back: 0 }; W2.report.history.push({ at: now, health: W2.health ?? 0 }); if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "")) draw(); }   // the sandbox cloud ends its check
    if (S.online && S.ticks % 5 === 0) { const l = W2.live.send(); if (l.length) { W2.live.answered(l.map((c) => ({ seq: c.seq, state: "accepted" as const, why: null }))); if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "")) draw(); } }
    const sent = V.sends.items.find((x) => x.state === "sent"); if (sent && S.online && S.ticks % 5 === 0) { V.sends.cloudAnswer(sent.id, "accepted"); if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "")) draw(); } }, 400);
  refit(); window.addEventListener("resize", refit);
}
/** The device's own on-screen keyboard on the phone and the tablet; a computer types with its own keys. */
const KEYS = new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => S.body !== "computer");
main();
TRAIL = deviceTrail(HISTORY_RULES, { where: place, state: N, keys: ["at"], draw: () => draw(), scroll: () => document.querySelector<HTMLElement>("#screen .qscroll"), device: "phone" });
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
if (byLink()) draw();
addEventListener("hashchange", () => { if (byLink()) draw(); });
