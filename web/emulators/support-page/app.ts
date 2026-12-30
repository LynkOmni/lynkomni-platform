/** The support page (build section 6, LynkSupport): what a signed-in person sees at lynkomni.com/support. LynkAssist answers first and
 *  a person is one tap away; the promise is shown before anything is written; a request opens in place with its conversation; a helper
 *  sees something only after the person's own yes. Everything comes from the working engine (ts/src/supportlive.ts) and is drawn by the
 *  shared view (ts/src/supportview.ts); the page holds no rule of its own. The helper's side is played by sample helpers. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import { chatToEnd, prepareSend, setChatPictures } from "../../../ts/src/chatview.js";
import { LiveSupport } from "../../../ts/src/supportlive.js";
import type { SuTopic } from "../../../ts/src/supportlive.js";
import { newSvState, visitorAct, visitorHtml } from "../../../ts/src/supportvisit.js";
import { SupportSteps } from "../../../ts/src/supportcare.js";
import { SUPPORT_RULES } from "../../../ts/src/support.generated.js";
import { wireEmails } from "../../../ts/src/emailfield.js";
import { newSupMore, supportAct, supportInput, supportPageHtml } from "../../../ts/src/supportview.js";
import type { SupLook, SupState } from "../../../ts/src/supportview.js";
import { LiveCheckHelp } from "../../../ts/src/checkhelp.js";
import { callerHtml, checkHelpAct, checkHelpHtml, newSckState } from "../../../ts/src/checkhelpview.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
import { sfiJudge, sfiSave } from "../../../ts/src/supportfile.js";
import type { Notice } from "../../../ts/src/errorbox.js";
/** The files themselves stay on this device in the sample; a real one goes to the cloud's store. */
const FILES = new Map<string, Blob>();
const TYPED = (): boolean => ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName ?? "") && (document.activeElement as HTMLInputElement).type !== "file" && (document.activeElement as HTMLInputElement).value !== "";
/** Why the last chosen file cannot go. */
let FILE_SAID: Notice | null = null;
const STAGES = ["start", "assistant", "in_line", "next", "reading", "back", "lost", "closed", "danger", "with_person", "a_file", "a_file_held", "allow_facts", "allow_screen", "viewing", "known_problem", "passed", "refund", "solved", "tickets", "help_offered", "is_this_you", "caller_confirmed", "your_checks", "result_wrong", "result_checked", "identity_used", "steps_asked", "steps_done", "someone_added", "invited", "what_helps", "visitor", "visitor_sent", "shop_first", "shop_has_time", "choosing_a_time", "time_chosen"] as const;
type Stage = (typeof STAGES)[number];
const S: PanelState & { stage: Stage; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "start", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
/** The sample day: today, or Monday when today is Sunday and the desks are closed. Morning is 10:00 UTC, night is 21:00 UTC. */
const DAY = (() => { const d = Math.floor(Date.now() / 86_400_000); return (d + 4) % 7 === 0 ? d + 1 : d; })() * 1440;
const MORNING = DAY + 600, NIGHT = DAY + 1260;
const NAMES: Record<string, string> = { ana: "Ana", ben: "Ben", sam: "Sam", ama: "Ama", kofi: "Kofi" };
const fmt = (at: number, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(C.locale(), o).format(at * 60_000);
const look = (): SupLook => ({ t, esc, lang: W.htmlLang(), dir: W.dir(), reg: CHAT, first: (id) => NAMES[id] ?? id, when: (at) => fmt(at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }), day: (at) => fmt(at, { weekday: "short", day: "numeric", month: "short" }),
  chat: { t, icon: (id, cls) => icon(id, cls), chip: (s) => chip(s as UserState), clock: (at) => fmt(at, { hour: "numeric", minute: "2-digit" }), reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches } });

setChatPictures(DATA.brand.identity);   // LynkAssist's and LynkSupport's profile pictures (CHAT IDENTITY 119)
let H = new LiveSupport([]);
const V: SupState = { who: { account: "ama", side: "internal", asks: "person", service: "lynkpos", level: "help", lang: "en", country: "" }, now: MORNING, topic: "general", text: "", open: "", draft: "", warn: [], details: "", online: true, queued: 0, stops: "", same: "", words: "", show: "all", typing: false, offer: null, why: false, missing: false, facts: {}, ...newSupMore() };
/** Someone who is not signed in: only what happened and an email address. */
let GUEST = false, VS = newSvState();
/** LynkCheck's help: the caller check, results a person says are wrong, and someone using their identity (ts/src/checkhelp.ts). */
const two = (): number => { let v = 100; while (v >= 90) v = crypto.getRandomValues(new Uint8Array(1))[0]! & 127; return 10 + v; };
let CKH = new LiveCheckHelp(H, [], two);
const Q = newSckState("ama", MORNING);
/** Where a link leads, shown in the address bar: the account site is its own emulator. */
let GO = "";
/** What the other side does next, when the tester started the request: LynkAssist's answer or a helper joining. */
let NEXT: { run: () => void; ticks: number } | null = null;

function page(): string {
  V.online = Q.online = S.online; Q.now = V.now; V.facts = { app_version: "0.259.0", device_class: "LynkPOS", language: W.htmlLang(), ...(S.country === "XX" ? {} : { country: S.country }), online: t(S.online ? "sup_on" : "sup_off"), queued: 3, last_error_ref: "PRN-12" };
  const logo = brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96);
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">${esc(GO || "lynkomni.com/support")}</span></div><div class="tbody">
    <div class="thead">${logo}</div><h1>${esc(t("sup_heading"))}</h1>
    <div class="twait" data-wait-area data-shape="chat">${GUEST ? `<section class="sup-sec"><h2>${esc(t("sup_vis"))}</h2>${visitorHtml({ t, esc }, VS)}</section>` : `${FILE_SAID ? noticeHtml(t, FILE_SAID) : ""}${callerHtml(CKH, look(), Q)}${supportPageHtml(H, look(), V)}${checkHelpHtml(CKH, look(), Q)}`}</div>${appShortFooter(C)}</div>`;
}
function draw(): void {
  const el = $("#screen"), body = el.querySelector(".tbody"), top = body ? body.scrollTop : 0;
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = "lynkomni.com/support";
  const again = el.querySelector(".tbody"); if (again) again.scrollTop = top;
  for (const w of el.querySelectorAll(".ch-who")) w.setAttribute("data-names", "off");   // the chat part already says what LynkAssist is
  wireNotices(el); wireEmails(el, { t, onEmail: (_id, v) => { VS.email = v; } }); chatToEnd(el);
  pageWaiting(WAIT, S, el, t, draw);                                               // PLACEHOLDER UPDATE 83
}
const assistAnswers = (id: string): void => { const c = H.find(id); if (c && c.step === "assistant") H.assistSays(id, t(c.topic === "technical" ? "sup_x_assist" : "sup_x_assist_none"), c.topic === "technical" ? "printer" : "", V.now); };
/** A helper is found and reads first, then is online, then writes: each is its own moment, and "typing" shows only while they write. */
const helperJoins = (id: string): void => { for (const g of H.assign(V.now)) if (g.case === id) { V.typing = false; later(() => { H.opened(g.helper, id, V.now); V.typing = true; later(() => { V.typing = false; H.say(g.helper, id, t("sup_x_helper", { who: NAMES[g.helper] ?? "" }), V.now); }); }); } };
function later(run: () => void): void { NEXT = { run, ticks: 5 }; }
/** The next thing on the other side of the request that is open. */
/** LynkAssist does the step the person said yes to; here a sample device proves it, one step at a time. */
const goOn = (id: string): void => { const P = V.steps[id]; if (P?.state === "running" && P.step) { P.did(P.step.id, "sample"); if (P.state === "running") later(() => goOn(id)); } };
function follow(id: string): void { const c = H.find(id); if (!c || !S.online) return; if (V.steps[id]?.state === "running") { later(() => goOn(id)); return; } if (V.steps[id] && c.step === "assistant") return; if (c.step === "assistant") later(() => assistAnswers(id)); else if (c.step === "waiting") later(() => helperJoins(id)); }

function send(text: string, confirmed = false): void {
  const r = prepareSend(CHAT, t, text); if (r.text === "" || V.open === "") { document.getElementById("chIn")?.focus(); return; }
  if (r.found.length && !confirmed) { V.warn = r.found; draw(); return; }
  const w = H.write(V.open, r.text, V.now, V.who.account); if (w.ok && w.id) V.open = w.id; if (!S.online) V.queued += 1; V.draft = ""; V.warn = []; draw();
}
/** The person's or the helper's own file: judged here first, then checked (a sample of the cloud's check), and only then seen by the other side. */
async function sendFile(f: File): Promise<void> {
  const H0 = H, ticket = V.open; if (!ticket) return; const r = await sfiJudge(t, (n) => new Intl.NumberFormat(W.htmlLang()).format(n), f, "person", "free");
  if ("notice" in r) { FILE_SAID = r.notice; draw(); return; }
  const id = crypto.randomUUID(), x = H0.attach(V.who.account, ticket, { id, name: f.name, size: f.size }, V.now); if (!x.ok) { draw(); return; } FILES.set(id, f); const at = x.id!; if (ticket === V.open) V.open = at;
  const go = (): void => { if (!S.online) { window.setTimeout(go, 1000); return; } H0.fileChecked(at, id, r.state, V.now); if (H0 === H && !TYPED()) draw(); }; window.setTimeout(go, 1200); draw();
}
function act(a: string): void {
  const [area = "", what = "", id = ""] = a.split(":");
  if (area === "ch") {
    if (what === "person") { if (supportAct(H, V, `sup:person:${V.open}`)) { follow(V.open); draw(); } return; }
    if (what === "send") { send(V.draft); return; }
    if (what === "sendmasked") { send(V.draft, true); return; }
    if (what === "edit") { V.warn = []; draw(); document.getElementById("chIn")?.focus(); return; }
    if (what === "attach") { document.getElementById("sfiFile")?.click(); return; }
    if (what === "details") { V.details = V.details === id ? "" : id; draw(); return; }
    if (what === "closedetails") { V.details = ""; draw(); return; }
    return;
  }
  if (area === "sfi") { const b = FILES.get(id), m = H.find(V.open)?.messages.find((x) => x.file?.id === id); if (b && m) sfiSave(m.file!.name, b); return; }
  FILE_SAID = null; GO = "";
  if (a === "sck:lock" || a === "sck:allow") {                                      // both are done on the account site, after a fresh check of who you are
    GO = "account.lynkomni.com/security"; if (a === "sck:allow") later(() => { CKH.allowAgain("ama", true); GO = ""; }); draw(); return;
  }
  if (area === "sck") { if (checkHelpAct(CKH, Q, V.who, t("sck_stolen"), a)) { if (what === "stolen") V.open = ""; draw(); } return; }
  if (visitorAct(VS, a)) { draw(); return; }
  if (a === "sup:shop") { GO = "account.lynkomni.com/messages"; draw(); return; }                       // the shop's own chat, among the person's messages
  if (area !== "sup") return;
  if (supportAct(H, V, a, look())) { if ((what === "start" && !V.missing) || what === "stepyes" || what === "stepno") follow(V.open); draw(); }
}

/** A state of the page for review, made by the engine's own steps. */
function stage(k: Stage): void {
  S.stage = k; NEXT = null;
  H = new LiveSupport([{ id: "ana", desk: "technical", langs: ["en", S.lang], lead: false, online: true, last: 0 }, { id: "sam", desk: "safety", langs: ["en"], lead: true, online: true, last: 0 }]);
  Object.assign(V, { now: MORNING, topic: "general", text: "", open: "", draft: "", warn: [], details: "", queued: 0, offer: null, why: false, missing: false, stops: "", same: "", words: "", show: "all", typing: false, ...newSupMore() }); GUEST = k === "visitor" || k === "visitor_sent"; VS = newSvState(); V.who = { ...V.who, account: "ama", lang: S.lang, country: S.country };
  CKH = new LiveCheckHelp(H, ["sam", "ana"], two); Object.assign(Q, newSckState("ama", V.now)); GO = "";
  const at = V.now - 30, ask = (topic: SuTopic, when: number, account = "ama"): string => { const text = t("sup_text_hint"), id = H.open({ ...V.who, account, topic, text, at: when }).id!; return id; };
  if (k === "closed") V.now = NIGHT;
  if (k === "danger") V.topic = "safety"; if (k === "shop_first" || k === "shop_has_time") { V.topic = "orders"; V.shop = k === "shop_first" ? "" : "1"; draw(); return; }
  if (k === "help_offered") { H.offer("ama", "payout_failed", "p1"); V.offer = { kind: "payout_failed", record: "p1" }; }
  const checks = ["is_this_you", "caller_confirmed", "your_checks", "result_wrong", "result_checked", "identity_used"].includes(k);
  if (checks) {
    if (k === "is_this_you" || k === "caller_confirmed") {
      const id = ask("technical", at); H.person(id, at + 1); H.assign(at + 2); H.say("ana", id, t("sup_x_helper", { who: "Ana" }), at + 3);
      const q = CKH.askCaller("ana", id, V.now - 1).id; if (q && k === "caller_confirmed") CKH.answerCaller("ama", q, CKH.callers[0]!.number, V.now);
    } else {
      CKH.record({ account: "ama", kind: "account.phone_owner", native: "go", at: at - 4000, by: "partner" });
      const c = CKH.record({ account: "ama", kind: "account.identity", native: "failed", at: at - 3000, by: "partner" });
      if (k === "result_wrong") Q.wrong = c;
      if (k === "result_checked") { const d = CKH.dispute("ama", c, t("sck_hint"), at - 2000).id!; CKH.partnerAgain(d, "confirmed"); CKH.decide("sam", d, "changed", "confirmed", t("sck_hint"), at); CKH.decide("ana", d, "changed", "confirmed", t("sck_hint"), at + 1); }
      if (k === "identity_used") CKH.stolen({ ...V.who, text: t("sck_stolen"), at: V.now });
    }
  }
  if (GUEST) { if (k === "visitor_sent") { VS.text = t("sup_text_hint"); VS.email = { text: "name@example.com", valid: true }; visitorAct(VS, "sv:send"); } draw(); return; }
  if (k === "what_helps") H.setNeeds("ama", ["more_time", "simple_words"], true);
  if (k === "steps_asked" || k === "steps_done") {
    const id = ask("technical", at), P = new SupportSteps(H, id, SUPPORT_RULES.routing.procedures.printer); H.find(id)!.issue = "printer"; V.steps[id] = P; V.open = id;
    P.did("check_link", "sample"); if (k === "steps_done") for (const x of ["connect_again", "test_page"]) { P.answer(x, true, at); P.did(x, "sample"); }
  }
  if (k === "someone_added" || k === "invited") {
    const id = ask("technical", at); H.person(id, at + 1); H.assign(at + 2); H.say("ana", id, t("sup_x_helper", { who: "Ana" }), at + 3); H.invite("ama", id, "kofi", "colleague", at + 4);
    if (k === "invited") V.who = { ...V.who, account: "kofi" }; else { H.answerInvite("kofi", id, true, at + 5); H.write(id, t("sup_reply_hint"), at + 6, "kofi"); H.invite("ama", id, "grace.m", "for_me", at + 7); V.open = id; }
  }
  if (!checks && !["steps_asked", "steps_done", "someone_added", "invited", "what_helps"].includes(k) && k !== "start" && k !== "closed" && k !== "danger" && k !== "help_offered") {
    if (k === "tickets") {
      for (const [topic, when, end] of [["billing", at - 4000, true], ["payments", at - 3000, true], ["account", at - 60, false], ["technical", at - 20, false]] as const) { H.helpers[0]!.desk = topic; const x = ask(topic, when); H.person(x, when); H.assign(when); if (end) { H.say("ana", x, t("sup_x_done"), when + 5); H.resolve("ana", x, when + 6); } else H.opened("ana", x, when + 1); }
      H.helpers[0]!.desk = "technical"; draw(); return;
    }
    if (k === "refund") { H.helpers[0]!.desk = "payments"; const x = ask("payments", at); H.person(x, at); H.assign(at); H.say("ana", x, t("sup_x_helper", { who: "Ana" }), at + 1); H.askRefund("ana", x, at + 2); H.partnerSays(x, "sent_to_partner", at + 3); V.open = x; draw(); return; }
    if (k === "in_line") {                                                          // six people were answered in the last hour, two wait before this person
      [3, 4, 6, 9, 12].forEach((w, i) => { const x = ask("technical", at - w, `q${i}`); H.person(x, at - w); H.assign(at); const h = H.find(x)!.helper; if (h) { H.say(h, x, ".", at); H.resolve(h, x, at); } });
      H.offline("ana", at); for (let i = 0; i < 2; i += 1) H.person(ask("technical", at + i, `w${i}`), at + i);
    }
    const id = ask("technical", at + 5); V.open = id; H.assistSays(id, t("sup_x_assist"), "printer", at + 5);
    if (k !== "assistant") H.person(id, at + 8);
    if (k === "choosing_a_time" || k === "time_chosen") { for (const h of H.helpers) h.online = false; supportAct(H, V, "sup:time:pick"); if (k === "time_chosen") supportAct(H, V, `sup:time:take-${H.freeTimes(id, V.now)[0]}`); }
    if (k === "next") H.helpers[0]!.online = false;
    if (k === "reading" || k === "back" || k === "lost") H.assign(at + 10);
    if (k === "back" || k === "lost") { H.opened("ana", id, at + 10); H.say("ana", id, t("sup_x_helper", { who: "Ana" }), at + 11); H.dropped("ana", V.now); if (k === "lost") H.lostNow(V.now + 2); }
    if (k === "passed") { H.assign(at + 10); H.say("ana", id, t("sup_x_helper", { who: "Ana" }), at + 11); H.helpers.push({ id: "ben", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 }); H.pass("ana", id, { helper: "ben" }, "needs_skill", "-", at + 12); H.accept("ben", id, at + 13); H.say("ben", id, t("sup_x_helper", { who: "Ben" }), at + 14); }
    if (k === "with_person" || k === "allow_facts" || k === "allow_screen" || k === "viewing" || k === "solved") { H.assign(at + 10); H.say("ana", id, t("sup_x_helper", { who: "Ana" }), at + 11); }
    if (k === "a_file" || k === "a_file_held") { H.assign(at + 10); H.say("ana", id, t("sup_x_helper", { who: "Ana" }), at + 11); H.attach(V.who.account, id, { id: "f1", name: `${t("sup_x_photo")}.jpg`, size: 840_000 }, at + 12); H.fileChecked(id, "f1", k === "a_file" ? "safe" : "held", at + 12); H.attach("ana", id, { id: "f2", name: "printer-steps.pdf", size: 220_000 }, at + 13); H.fileChecked(id, "f2", "warned", at + 13); for (const f of ["f1", "f2"]) FILES.set(f, new Blob(["%PDF-1.7 sample"])); }
    if (k === "with_person") { H.planStep("ana", id, t("sup_x_assist"), at + 12); H.planStep("ana", id, t("sup_x_why"), at + 12); H.planDone("ana", id, 0, at + 13); }
    if (k === "allow_facts") H.askConsent("ana", id, "diagnostics", 30, t("sup_x_why"));
    if (k === "allow_screen" || k === "viewing") { const y = H.askConsent("ana", id, "screen", 15, t("sup_x_why")).id!; if (k === "viewing") { H.answerConsent("ama", y, true, V.now); H.startView("ana", id, V.now); } }
    if (k === "known_problem") { H.incident("inc1", ["lynkpos"], [], true); H.link("ana", id, "inc1", at + 12); H.incidentStep("inc1", "fixing", at + 20); }
    if (k === "solved") { const y = H.askConsent("ana", id, "diagnostics", 30, t("sup_x_why")).id!; H.answerConsent("ama", y, true, at + 12); H.say("ana", id, `**${t("sup_x_done")}**\n- ${t("sup_x_photo")}`, at + 20); H.resolve("ana", id, at + 21); H.rate("ama", id, 5, at + 22); }
  }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => stage((STAGES as readonly string[]).includes(k) ? (k as Stage) : "start"));
}
const typing = (): boolean => { const e = document.activeElement; return !!e && !!e.closest("#screen") && e.matches("input, textarea, select"); };
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); stage("start");
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (i.type === "checkbox" || i.tagName === "SELECT") return; if (k === "chat") V.draft = i.value; else if (k === "sck:why") Q.why = i.value; else if (k === "sv:text") VS.text = i.value; else supportInput(H, V, k, i.value); });
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (k === "sfi:file") { const f = i.files?.[0]; if (f) void sendFile(f); return; } if (supportInput(H, V, k, i.value, i.checked) === "chosen" || k === "sup:find") draw(); });
  document.addEventListener("keydown", (e) => { const i = e.target as HTMLInputElement; if (e.key === "Enter" && i.dataset?.["in"] === "sup:find") { V.words = i.value; draw(); } if (e.key === "Enter" && i.dataset?.["in"] === "chat") { e.preventDefault(); V.draft = i.value; send(V.draft); } });
  $("#panel").addEventListener("change", (e) => {
    const lang = S.lang, was = S.online; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel();
    if (!was && S.online) { V.queued = 0; follow(V.open); }                        // back online: what waited is sent, and the other side goes on
    if (S.lang !== lang) stage(S.stage); else draw();                               // the sample is made again in the new language
    fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400);
  });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (NEXT && S.online && !typing() && (NEXT.ticks -= 1) <= 0) { const n = NEXT; NEXT = null; n.run(); draw(); } }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
