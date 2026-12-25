/** Check-in on a kiosk (MED, build section 9C; catalog/health.v1.json "check_in"). The person who arrives does it alone: a code, a name with a
 *  day of birth, or no name at all, and one big button for help on every page. The screen never says whether somebody is known, never shows a
 *  name, never decides how ill anybody is, and clears by itself for the next person. Everything runs on the real engine
 *  (ts/src/medcheckin.ts) with no internet. Sample people only, never medical advice. The product's name and mark wait for the lawyer
 *  (ledger item medix_name_clearance), so neither is shown here. Nobody signs in to it, so it has no staff PIN: staff answer on the clinic's
 *  own tablet. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { watchNames } from "../../../ts/src/names.js";
import { LiveMed } from "../../../ts/src/medcare.js";
import type { MedOp } from "../../../ts/src/medcare.js";
import { HwSim, hardwareLineHtml, hardwarePanelHtml, intakeSheetHtml } from "../../../ts/src/hardware.js";
import { HEALTH_REG } from "../../../ts/src/health.generated.js";
import { medEvent } from "../../../ts/src/medreach.js";
import { LiveCheckIn } from "../../../ts/src/medcheckin.js";
import type { MedNeed, MedTicket } from "../../../ts/src/medcheckin.js";
import { ReadAloud, readAloudHtml, readAloudNote } from "../../../ts/src/readaloud.js";

declare const DATA: Build & { brand: { body: string } };
type Step = "start" | "code" | "name" | "signs" | "needs" | "done" | "help";
type Way = "code" | "name" | "none";
const S: PanelState & { step: Step; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", step: "start", ticks: 0 };
/** One person's visit to the screen. It lives in memory only and is gone the moment the screen clears. */
interface Visit { way: Way; lang: string; code: string; name: string; born: string; sign: boolean; needs: Set<MedNeed>; ticket: MedTicket | null; msg: { text: string; how: string; field?: string } | null; desk: boolean; touched: number; asking: boolean }
const empty = (): Visit => ({ way: "none", lang: "", code: "", name: "", born: "", sign: false, needs: new Set(), ticket: null, msg: null, desk: false, touched: Date.now(), asking: false });
let V = empty();
/** The person's own language for this visit only; the kiosk goes back to its own afterwards. */
const speak = (): string => V.lang || S.lang;
const W = new Words(DATA.i18n, speak); const t = W.t;
const C = new Country(DATA, () => S.country, speak);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const HW = new HwSim(["ticket_printer", "scanner"]), RA = new ReadAloud(() => draw());

// ---- the real engine, with sample people already waiting
const now = (): number => Math.floor(Date.now() / 60_000), num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
const midnight = (at: number): number => { const d = new Date(at * 60_000); d.setHours(0, 0, 0, 0); return Math.floor(d.getTime() / 60_000); };
let M: LiveMed, KI: LiveCheckIn, KNOWN: { p: string; name: string; born: string }[] = [], sent = 0, TRACK: Record<string, string> = {};
function seed(): void {
  let at = Math.max(midnight(now()), now() - 30); TRACK = {}; KNOWN = [];
  M = new LiveMed("ci", [{ id: "kiosk", role: "kiosk" }, { id: "rosa", role: "reception" }], () => (at || now())); KI = new LiveCheckIn(M, "kiosk", { section: "CLN", after: "A2K9P2", minutes: 12, rooms: () => 2, midnight });
  const add = (name: string, born: string): string => { const r = M.register("rosa", { ref: `vault-${name}` }); if (!r.ok) return ""; KNOWN.push({ p: r.p, name, born }); return r.p; };
  const alma = add("Alma", "1996-03-14"); add("Jean", "1961"); KI.giveCode("rosa", alma, Math.min(now() + 20, midnight(now()) + 1439), "K7P2M9"); for (let i = 0; i < 3; i++) { KI.withoutName({ lang: "en" }); at = Math.min(at + 5, now()); }
  at = 0; sent = M.log.size;
}
const match = (name: string, born: string): string[] => KNOWN.filter((k) => k.name.toLowerCase() === name.trim().toLowerCase() && k.born === born).map((k) => k.p);
/** What leaves the device: a kind, a time and a tracking number, never who with what (ts/src/medreach.ts medEvent). */
function tell(): void {
  const all = [...M.log.all()].sort((a, b) => Number(a.id.split(":")[1]) - Number(b.id.split(":")[1]));
  for (const o of all.slice(sent)) { const e = medEvent(o as MedOp, (p) => (TRACK[p] ??= `T${Object.keys(TRACK).length + 1}`)); LOG.emit(e.type, { ref: e.ref }); }
  sent = all.length;
}
const time = (at: number): string => `\u2068${C.clock(at * 60_000)}\u2069`;
const needWord = (n: MedNeed): string => t(n === "wheelchair" ? "ci_n_chair" : n === "sign_language" ? "ci_n_sign" : n === "reading" ? "ci_n_read" : "ci_n_quiet");
const SIGNS = ["ci_s_chest", "ci_s_breath", "ci_s_bleed", "ci_s_faint"] as const;   // sample signs: a real place's come from its clinical lead
const signWords = (): string[] => SIGNS.map((x) => t(x === "ci_s_chest" ? "ci_s_chest" : x === "ci_s_breath" ? "ci_s_breath" : x === "ci_s_bleed" ? "ci_s_bleed" : "ci_s_faint"));

// ---- the screens
const field = (id: "code" | "name" | "born", label: string, hint: string, max: number): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><input id="f_${id}" data-field="${id}" value="${esc(V[id])}" placeholder="${esc(hint)}" aria-label="${esc(label)}" maxlength="${max}" autocomplete="off"></label>`;
const big = (a: string, word: string, more = "", ic = ""): string => `<button type="button" class="kchoice" data-act="${a}">${ic ? icon(ic) : ""}<span><strong>${esc(word)}</strong>${more ? `<span>${esc(more)}</span>` : ""}</span></button>`;
const ciTitle = (word: string): string => `<h2>${esc(word)}</h2>`;
const notice = (): string => (V.msg ? noticeHtml(t, { level: "error", text: V.msg.text, how: V.msg.how, ...(V.msg.field ? { field: V.msg.field } : {}) } as Parameters<typeof noticeHtml>[1]) : "");
/** What the page says, for whoever cannot read it. */
const spoken = (): string => (S.step === "start" ? [t("ci_welcome"), t("ci_w_code"), t("ci_w_name"), t("ci_w_none"), t("ci_help")] : S.step === "code" ? [t("ci_code")] : S.step === "name" ? [t("ci_name"), t("ci_born")] : S.step === "signs" ? [t("ci_signs_q"), ...signWords(), t("ci_yes_one"), t("ci_none")] : S.step === "needs" ? [t("ci_needs_q"), ...HEALTH_REG.check_in.needs.map(needWord)] : S.step === "help" ? [t("ci_coming")] : [t("ci_done"), t("ci_called")]).join(". ");
const langs = (): string => `<label class="field" for="f_lang"><span>${esc(t("ci_lang"))}</span><select id="f_lang" data-lang data-own-from="languages">${Object.entries(DATA.i18n).map(([k, v]) => `<option value="${esc(k)}" lang="${esc(k)}"${k === speak() ? " selected" : ""}>${esc(v.native)}</option>`).join("")}</select></label>`;
function start(): string { return `${ciTitle(t("ci_welcome"))}${notice()}${langs()}<div class="kways" data-order="fixed" data-why="steps">${V.desk ? "" : big("way:code", t("ci_w_code"), t("ci_w_code_sub"), "ui-qr")}${big("way:name", t("ci_w_name"), t("ci_w_name_sub"), "ui-user")}${big("way:none", t("ci_w_none"), t("ci_w_none_sub"), "ui-lock")}</div>`; }
function codePage(): string { return `${ciTitle(t("ci_w_code"))}${notice()}${field("code", t("ci_code"), "M4T8W3", 12)}<div class="acts"><button class="primary" data-act="codeok">${esc(t("ci_next"))}</button></div><p class="sub">${esc(t("ci_samples"))}</p><div class="acts" data-order="fixed" data-why="numbered">${["K7P2M9", "Q8R4X2"].map((c) => `<button class="secondary" data-act="scan:${c}">${icon("ui-qr")}${c}</button>`).join("")}</div>`; }
function namePage(): string { return `${ciTitle(t("ci_w_name"))}${notice()}${field("name", t("ci_name"), t("ci_name_hint"), 60)}${field("born", t("ci_born"), "1994-05-30", 10)}<div class="acts"><button class="primary" data-act="nameok">${esc(t("ci_next"))}</button></div>`; }
function signs(): string { return `${ciTitle(t("ci_signs_q"))}<ul class="signs" data-order="fixed" data-why="safety">${signWords().map((x) => `<li>${esc(x)}</li>`).join("")}</ul><div class="kways">${big("sign:1", t("ci_yes_one"), "", "ui-warning")}${big("sign:0", t("ci_none"), "", "ui-check")}</div>`; }
function needs(): string { return `${ciTitle(t("ci_needs_q"))}<div class="acts needs" data-order="fixed" data-why="safety">${HEALTH_REG.check_in.needs.map((n) => `<button class="secondary" data-act="need:${n}" aria-pressed="${V.needs.has(n)}">${esc(needWord(n))}</button>`).join("")}</div><div class="acts"><button class="primary" data-act="finish">${esc(t("ci_next"))}</button></div>`; }
const paperOut = (): boolean => !HW.down("ticket_printer");
function done(): string {
  const k = V.ticket; if (!k) return start(); const x = KI.ticket(k.number, k.again) ?? k;
  return `${ciTitle(t(k.again ? "ci_again" : "ci_done"))}<div class="knum"><span>${esc(t("ci_number"))}</span><strong>${esc(x.number)}</strong></div><p class="wait">${esc(t("ci_before", { n: num(x.before) }))}${x.wait ? ` · ${esc(t("ci_wait", { n: num(x.wait) }))}` : ""}</p>${x.visit_at !== null ? `<p>${esc(t("ci_visit_at", { time: time(x.visit_at) }))}</p>` : ""}<p>${esc(t("ci_called"))}</p><p class="sub">${esc(t("ci_danger_first"))}</p>${paperOut() ? `<p class="ok">${icon("ui-check")} ${esc(t("ci_take"))}</p>` : `<p><strong>${esc(t("ci_write"))}</strong></p>`}<div class="acts"><button class="primary" data-act="clear">${esc(t("ci_finish"))}</button></div>`;
}
function help(): string { return `${ciTitle(t("ci_coming"))}<div class="knum"><span>${esc(t("ci_number"))}</span><strong>${esc(V.ticket?.number ?? "")}</strong></div><p>${esc(t("ci_stay"))}</p><div class="acts"><button class="secondary" data-act="clear">${esc(t("ci_finish"))}</button></div>`; }

const DM = new DeviceMode(DEVICES, "self-order-kiosk");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let REFIT: () => void = () => undefined, TRAIL: ScreenTrail<Partial<typeof S>> | null = null, LAST = "";
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".kiosk"), screens: [$("#screen")], turn: S.turn, width: 420, sidewaysWidth: 680, shape: { width: 1080, height: 1920, device: "self-order-kiosk" } }, REFIT);
/** Back stays inside one person's visit; when the screen clears, the way back is gone too. */
function startTrail(): void { TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.step, path: "/health/check-in", step: S.step === "start" ? undefined : S.step }), state: S, keys: ["step"], draw: () => { if ((S.step === "done" || S.step === "help") && !V.ticket) S.step = "start"; V.msg = null; draw(); }, device: "tablet" }); }
function draw(): void {
  const el = $("#screen"); if (!el) return; const keep = LAST === S.step ? el.querySelector(".kbody")?.scrollTop ?? 0 : 0; LAST = S.step;
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const body = V.asking ? `${ciTitle(t("ci_still"))}<div class="acts"><button class="primary" data-act="still">${esc(t("ci_yes"))}</button><button class="secondary" data-act="clear">${esc(t("ci_finish"))}</button></div>` : { start, code: codePage, name: namePage, signs, needs, done, help }[S.step]();
  const back1 = !V.asking && ["code", "name", "signs", "needs"].includes(S.step);
  el.innerHTML = `<header class="kbar">${back1 ? `<button type="button" class="kback" data-act="back" aria-label="${esc(t("back"))}">${icon("ui-arrow-left")}</button>` : ""}<strong>${esc(t("ci_title"))}</strong>${readAloudHtml(t, esc, RA, "page").replace("<button ", '<button class="secondary" ')}</header><div class="kbody" data-wait-area data-shape="list">${readAloudNote(t, RA, "page")}${hardwareLineHtml(t, HW)}${intakeSheetHtml(t, HW)}${body}<p class="sub">${esc(t("ci_sample"))}</p></div>${S.step === "help" || S.step === "done" ? "" : `<footer class="khelp"><button type="button" class="helpnow" data-act="help">${icon("ui-warning")}<strong>${esc(t("ci_help"))}</strong></button></footer>`}`;
  const b = el.querySelector<HTMLElement>(".kbody"); if (b) b.scrollTop = keep;
  $("#mark").innerHTML = DATA.brand.body; const ad = document.getElementById("address"); if (ad) ad.textContent = "https://app.lynkomni.com/health/check-in";
  const paper = $("#paper"), k = S.step === "done" && paperOut() ? V.ticket : null; paper.hidden = !k; paper.innerHTML = k ? `<span>${esc(t("ci_place"))}</span><strong>${esc(k.number)}</strong><span>${esc(time(now()))}</span>` : "";
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); if (S.step === "start") TRAIL?.clear("visit_end"); else TRAIL?.seen();
}
function clear(): void { V = empty(); KI.clear(); RA.stop(); S.step = "start"; LAST = ""; }
function back(): void { V.msg = null; if (TRAIL?.canBack()) TRAIL.back(); else { S.step = "start"; draw(); } }
const ciSay = (text: string, how: string, field?: string): void => { V.msg = { text, how, ...(field ? { field } : {}) }; };
function tryCode(typed: string): void { const r = KI.codeOk(plain(typed)); if (r.ok) { V.way = "code"; V.code = plain(typed); V.msg = null; S.step = "signs"; } else if (r.why === "desk") { V.desk = true; V.code = ""; S.step = "start"; ciSay(t("ci_desk"), t("ci_other_way")); } else { V.code = ""; ciSay(t("ci_code_bad"), t("ci_code_how"), "f_code"); } }
function finish(): void {
  const o = { needs: [...V.needs], lang: speak(), sign: V.sign }, r = V.way === "code" ? KI.withCode(V.code, o) : V.way === "name" ? KI.withName(match, V.name, plain(V.born), `vault-${M.patients().length + 1}`, o) : KI.withoutName(o);
  if (r.ok) { V.ticket = r.ticket; V.name = ""; V.born = ""; V.code = ""; S.step = V.sign ? "help" : "done"; } else { S.step = "start"; ciSay(t("ci_desk"), t("ci_other_way")); }
}
function act(a: string): void {
  if (a.startsWith("emk:")) { const [, k, v] = a.split(":"); if (k === "intake") HW.open(v!, "file"); else if (k === "paper") HW.open(v!, "paper"); else if (k === "fisample") HW.sample(v === "program" ? "program" : "good"); else if (k === "fisend") HW.send(S.online); else if (k === "ficlose") HW.close(); draw(); return; }
  if (a === "ra:page") { V.touched = Date.now(); RA.press("page", spoken(), speak()); return; }
  const [k = "", v = ""] = a.split(":"); V.touched = Date.now(); V.asking = false; if (k !== "need") RA.stop();
  if (k === "back") { back(); return; }
  if (k === "clear") clear();
  else if (k === "help") { const r = KI.help(speak()); if (r.ok) { V.ticket = r.ticket; V.msg = null; S.step = "help"; } }
  else if (k === "way") { V.msg = null; V.way = v as Way; S.step = v === "none" ? "signs" : (v as Step); }
  else if (k === "codeok") { if (!V.code.trim()) ciSay(t("ci_need"), t("ci_need_how"), "f_code"); else tryCode(V.code); }
  else if (k === "scan") { if (HW.down("scanner")) V.code = v; else tryCode(v); }
  else if (k === "nameok") { if (!V.name.trim()) ciSay(t("ci_need"), t("ci_need_how"), "f_name"); else if (!KI.bornOk(plain(V.born).trim())) ciSay(t("ci_need"), t("ci_born_how"), "f_born"); else { V.msg = null; S.step = "signs"; } }
  else if (k === "sign") { V.sign = v === "1"; if (V.sign) finish(); else S.step = "needs"; }
  else if (k === "need") { const n = v as MedNeed; if (V.needs.has(n)) V.needs.delete(n); else V.needs.add(n); }
  else if (k === "finish") finish();
  tell(); draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwarePanelHtml(t, HW);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["start", "code", "name", "danger_signs", "needs", "checked_in", "help_called", "still_there"], (k) => {
    seed(); clear(); if (k === "code" || k === "name" || k === "needs") S.step = k; if (k === "danger_signs") S.step = "signs"; if (k === "checked_in") { V.way = "code"; V.code = "K7P2M9"; finish(); } if (k === "help_called") act("help"); if (k === "still_there") { S.step = "needs"; V.asking = true; }
    tell(); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { V.touched = Date.now(); DEV.key(e); });
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; V.touched = Date.now(); if (el.hasAttribute?.("data-lang")) { const lang = Object.keys(DATA.i18n).find((x) => x === el.value); if (e.type === "change" && lang) { V.lang = lang; draw(); } return; } const k = el.dataset?.["field"]; if (k === "code" || k === "name" || k === "born") V[k] = el.value.slice(0, 60); };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (c.dataset["kit"]?.startsWith("hw:")) { HW.set(c.dataset["kit"].slice(3), c.value); draw(); return; } if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); if (c.dataset["ctl"] === "lang") V.lang = ""; if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const el = document.getElementById("log"); if (el && S.ticks % 3 === 0) el.innerHTML = LOG.html(esc, chip, t("no_events"));
    const idle = (Date.now() - V.touched) / 1000, R = HEALTH_REG.check_in; if (S.step === "start" && !V.lang && !V.msg) return; if (idle > R.clear_after_seconds + R.ask_seconds) { clear(); draw(); } else if (idle > R.clear_after_seconds && !V.asking) { V.asking = true; draw(); } }, 400);
  new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  REFIT = fitRig($("#rig"), 420); turnNow();
}
main(); startTrail();
watchNames(document.body, () => t);
