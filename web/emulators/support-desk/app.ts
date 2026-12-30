/** The support team's desk (build section 6, LynkSupport): LynkOmni's own staff screen at staff.lynkomni.com/support, in a browser on a
 *  staff laptop. Each person signs in with their own staff PIN; what they see is their own desk only. The page holds no rule of its own:
 *  the work, the clocks, joining and reopening are the working engine (ts/src/supportlive.ts), drawn by ts/src/supportdesk.ts. */
import { PageWait } from "../../../ts/src/placeholder.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { hardwareNoneHtml, turnFixedHtml } from "../../../ts/src/devicenote.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { DeviceMode, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { brandMark } from "../../../ts/src/brand.js";
import { watchNames } from "../../../ts/src/names.js";
import { LeaveGuard, ScreenTrail, wireBrowserBar } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import { chatToEnd, prepareSend, setChatPictures } from "../../../ts/src/chatview.js";
import { scBlank } from "../../../ts/src/supportcare.js";
import { srNeeds } from "../../../ts/src/supportroute.js";
import { LiveSupport } from "../../../ts/src/supportlive.js";
import type { SuAsk } from "../../../ts/src/supportlive.js";
import { SupportAutomations } from "../../../ts/src/supportauto.js";
import { LiveHelp } from "../../../ts/src/helplive.js";
import { LiveStatus } from "../../../ts/src/statuslive.js";
import { newSudState, sudMine, sudSay, supportDeskAct, supportDeskHtml } from "../../../ts/src/supportdesk.js";
import { supportKey } from "../../../ts/src/supportquick.js";
import { supportLeadAct, supportLeadInput } from "../../../ts/src/supportleadview.js";
import { LiveWrongs } from "../../../ts/src/wronglive.js";
import { newWrDesk, wrongDeskAct, wrongDeskHtml } from "../../../ts/src/wrongview.js";
import { moreInput, smHold, smRelease } from "../../../ts/src/supportmore.js";
import { supportTeamInput } from "../../../ts/src/supportteam.js";
import { ticketBoardInput } from "../../../ts/src/ticketboard.js";
import type { SudLook } from "../../../ts/src/supportdesk.js";
import { AdDesk } from "../../../ts/src/addesk.js";
import { adDeskAct, adDeskHtml, adDeskInput, adkMineHtml, newAdkView } from "../../../ts/src/addeskview.js";
import type { AdkLook } from "../../../ts/src/addeskview.js";

declare const DATA: Build;
import { sfiJudge, sfiSave } from "../../../ts/src/supportfile.js";
import { newSasState, supportAsideAct, supportAsideHtml } from "../../../ts/src/supportaside.js";
import { wireEmails } from "../../../ts/src/emailfield.js";
import { SUPPORT_RULES } from "../../../ts/src/support.generated.js";
/** The files themselves stay on this device in the sample; a real one goes to the cloud's store. */
const FILES = new Map<string, Blob>();
const TYPED = (): boolean => ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName ?? "") && (document.activeElement as HTMLInputElement).type !== "file" && (document.activeElement as HTMLInputElement).value !== "";
const STAGES = ["signed_in", "lock_screen", "duress", "morning", "at_risk", "overdue", "waiting_for_person", "same_person", "opened_again", "came_by_email", "written_down", "emails_set_aside", "a_file", "evening", "wrong_answers", "adverts", "offered", "end_of_shift", "ticket_board", "linked_tickets", "team_board", "covered", "resting", "practice", "practice_to_read", "change_tried", "new_problem", "new_problem_lead", "in_danger", "several_at_once", "on_a_break", "ready_answers", "aside_and_followed", "answer_taken_back", "article_from_ticket", "lead_sets_up"] as const;
type Stage = (typeof STAGES)[number];
const S: PanelState & { stage: Stage } = { online: true, fail: false, type: "shop", tier: "max", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "morning" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
/** Sample staff (a real staff laptop keeps a slow salted hash). 1590 is the duress PIN: the screen looks the same while the alert leaves silently. */
const STAFF = new StaffLock([
  { person: "ana", name: "Ana", role: "support_agent", pin: "2468", duress: "1590" },
  { person: "lea", name: "Lea", role: "support_lead", pin: "1357" },
  { person: "sam", name: "Sam", role: "support_safety", pin: "8024" },
]);
const NAMES: Readonly<Record<string, string>> = { ana: "Ana", lea: "Lea", sam: "Sam", ama: "Ama", kofi: "Kofi", bilal: "Bilal", grace: "Grace", juma: "Juma", dora: "Dora Beds" };
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "support-desk", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); }, onLock: () => { release(); TRAIL?.clear("staff_lock"); } });
const DM = new DeviceMode(DEVICES, "computer", "non_touch");
const DAY = ((): number => { let d = Math.floor(Date.now() / 86_400_000); while (new Date(d * 86_400_000).getUTCDay() !== 1) d -= 1; return d * 1440; })();      // the Monday of this week, 00:00 UTC
let H = new LiveSupport([]), A: SupportAutomations;
/** What the duress PIN opens: a quiet desk with no requests, so nobody's details are shown while the alert leaves silently. */
const QUIET = new LiveSupport([]);
const V = newSudState("ana", DAY + 600);
/** Answers people said are wrong, and the version of each source readers have now (from LynkFAQ in real use). */
let WR = new LiveWrongs([]), WD = newWrDesk("ana");
let NEWEST: Record<string, number> = {};
let SAS = newSasState();
const lead = (): boolean => H.helpers.some((h) => h.id === V.me && h.lead);
/** Reported adverts and advertisers' own adverts (samples; services/ads.py in real use). */
let AD = new AdDesk(), AV = newAdkView("ana");
const AD_TEXT: Readonly<Record<string, string>> = { money: "adk_x_money", bread: "adk_x_bread", beds: "adk_x_beds" }, ADVERTISER: Readonly<Record<string, string>> = { quick: "QuickGain", mama: "Mama's Kitchen", dora: "Dora Beds" };
const alook = (): AdkLook => ({ t, esc, when: wlook().when, name: (id) => ADVERTISER[id] ?? id, text: (id) => t(AD_TEXT[id] ?? id) });
const wlook = () => ({ t, esc, when: (at: number): string => fmt(at, { weekday: "short", hour: "numeric", minute: "2-digit" }) });
const fmt = (at: number, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(C.locale(), { ...o, timeZone: "UTC" }).format(at * 60_000);
setChatPictures(DATA.brand.identity);   // the two pictures (CHAT IDENTITY 119)
const look = (): SudLook => ({ t, esc, lang: W.htmlLang(), reg: CHAT, name: (id) => NAMES[id] ?? id, when: (at) => fmt(at, { weekday: "short", hour: "numeric", minute: "2-digit" }),
  chat: { t, icon: (id, cls) => icon(id, cls), chip: (s) => chip(s as UserState), clock: (at) => fmt(at, { hour: "numeric", minute: "2-digit" }), reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches } });

/** The desk's day up to a stage, made by the engine's own steps. */
function stage(k: Stage): void {
  S.stage = k; const m = (h: number, min = 0): number => DAY + h * 60 + min;
  H = new LiveSupport([{ id: "ana", desk: "technical", langs: ["en", S.lang], lead: false, online: true, last: 0 }, { id: "lea", desk: "technical", langs: ["en"], lead: true, online: false, last: 0 }, { id: "sam", desk: "safety", langs: ["en"], lead: true, online: true, last: 0 }]);
  const help = new LiveHelp({ wren: "writer", eda: "editor", ana: "writer", bilal: "writer", lea: "editor" }, {}), today = "2026-01-01";
  help.write("wren", { id: "printer", kind: "how_to", service: "pos", audience: "everyone", title: t("sud_x_printer"), summary: t("sud_x_fix"), body: [t("sud_x_fix")] }); help.submit("wren", "printer"); help.approve("eda", "printer"); help.publish("eda", "printer", today);
  A = new SupportAutomations(H, help, new LiveStatus({}, 0), (account) => ({ account, signedIn: true, businessStaff: false, partner: false, staff: false }));
  Object.assign(V, newSudState(V.me, m(10)));
  const ask = (account: string, text: string, at: number, x: Partial<SuAsk> = {}): string => { const id = H.open({ account, topic: "technical", side: "internal", asks: "business", service: "lynkpos", level: "help", lang: S.lang, country: S.country, text: t(text), at, ...x }).id!; if (H.find(id)!.step === "assistant") H.person(id, at); return id; };
  const a = ask("ama", "sud_x_printer", m(9)), b = ask("kofi", "sud_x_drawer", m(9, 30), { level: "priority" });
  if (k === "same_person") ask("ama", "sud_x_same", m(9, 40));
  ask("juma", "sup_is_in_danger", m(9, 50), { topic: "safety", issue: "in_danger" }); H.assign(m(9, 55));
  if (k !== "same_person") { H.helpers[0]!.online = false; ask("grace", "sud_x_drawer", m(9, 58)); H.helpers[0]!.online = true; }
  V.open = a;
  if (k === "at_risk") { V.now = m(12, 45); V.open = b; H.raise(V.now); }                                       // priority: 240 minutes from 09:30; 195 used
  if (k === "overdue") { V.now = m(14); V.open = b; H.raise(V.now); }                                          // and at 13:30 the promise has passed
  if (k === "waiting_for_person") { H.say("ana", a, t("sud_x_fix"), m(9, 57), true); V.now = m(15); }
  if (k === "opened_again") { H.say("ana", a, t("sud_x_fix"), m(9, 57)); H.resolve("ana", a, m(10)); H.write(a, t("sud_x_same"), m(13)); V.now = m(13, 5); }
  WR = new LiveWrongs(["ana", "lea", "sam"]); WD = newWrDesk(V.me); NEWEST = { printer: 2, drawer: 1 };
  if (k === "wrong_answers") {
    const said = (source: string, title: string): { source: string; version: number; lang: string; title: string; sentences: string[] } => ({ source, version: 1, lang: S.lang, title: t(title), sentences: [t("sud_x_fix")] });
    WR.report("kofi", said("printer", "sud_x_printer"), "old", t("sud_x_printer"), m(8)); WR.report("grace", said("printer", "sud_x_printer"), "hard", "", m(8, 20));
    WR.report("juma", said("drawer", "sud_x_drawer"), "unsafe", t("sud_x_drawer"), m(9));
  }
  SAS = newSasState([{ id: 2, from: "news@example.com", subject: t("ohm_w_list"), text: t("sud_x_fix"), why: "list", at: m(9, 40) }, { id: 1, from: "jean@example.com", subject: t("sud_x_printer"), text: t("sud_x_same"), why: "too_many", at: m(8, 10) }]);
  if (k === "emails_set_aside") { SAS.shows = true; H.helpers.find((h) => h.id === "lea")!.online = true; } if (k === "written_down") SAS.ask = { email: { text: "", valid: false }, text: "", tried: false };
  AD = new AdDesk(); AV = newAdkView(V.me);
  if (k === "adverts") {
    AD.add("money", "quick", "sam"); AD.add("bread", "mama", V.me); AD.add("beds", "dora", "sam");
    for (const [ad, shop, reason, at] of [["money", "s1", "scam", m(7)], ["money", "s2", "scam", m(8)], ["money", "s3", "untrue", m(9)], ["bread", "s1", "untrue", m(8, 30)], ["beds", "s4", "untrue", m(6)]] as const) AD.report(ad, shop, reason, at);
    AD.decide("lea", "beds", "stop", "untrue", t("adk_hint"), m(7)); if (V.me !== "lea") AD.appeal("beds", m(9, 10));
    H.helpers[0]!.desk = "advertisers"; V.open = ask("dora", "adk_x_ask", m(9, 15), { topic: "general", asks: "advertiser" }); H.assign(m(9, 16));
  }
  H.opened("ana", a, m(9, 56));
  if (k === "a_file") { H.attach("ama", a, { id: "f1", name: `${t("sud_x_photo")}.jpg`, size: 840_000 }, m(9, 57)); H.fileChecked(a, "f1", "safe", m(9, 57)); H.attach("ama", a, { id: "f3", name: "notes.docx", size: 90_000 }, m(9, 57)); H.fileChecked(a, "f3", "held", m(9, 57)); H.attach("ana", a, { id: "f2", name: "printer-steps.pdf", size: 220_000 }, m(9, 58)); for (const f of ["f1", "f2", "f3"]) FILES.set(f, new Blob(["%PDF-1.7 sample"])); }
  if (k === "several_at_once" && V.me === "ana") V.quick.pick = [a]; if (k === "on_a_break") H.takeBreak("ana", "lunch");
  if (k === "came_by_email") H.find(a)!.mail = { sure: true };
  if (k === "ticket_board") { H.helpers.push({ id: "bilal", desk: "technical", langs: ["en", S.lang], lead: false, online: true, last: 0 }); for (const [who, text, h] of [["grace", "sud_x_same", 7], ["dora", "sud_x_printer", 8]] as const) { const x = ask(who, text, m(h)); H.assign(m(h)); const by = H.find(x)!.helper; if (h === 7 && by) { H.say(by, x, t("sud_x_fix"), m(h, 5)); H.resolve(by, x, m(h, 6)); } } V.board2.on = true; }
  if (k === "linked_tickets") { H.split("ana", a, [{ topic: "payments", text: t("sud_x_drawer") }, { topic: "billing", text: t("sud_x_same") }], m(9, 57)); H.helpers.push({ id: "bilal", desk: "payments", langs: ["en"], lead: false, online: true, last: 0 }); H.assign(m(9, 58)); H.askExpert("ana", a, "bilal", 30, m(9, 58)); H.giveWord("ana", a, m(11), m(9, 58)); H.planStep("ana", a, t("sup_plan_hint"), m(9, 58)); }
  if (k === "covered" || k === "resting") { H.say("ana", a, t("sud_x_fix"), m(9, 57)); H.setNeeds("ama", ["more_time", "simple_words"], true); H.invite("ama", a, "kofi", "for_me", m(9, 57)); H.answerInvite("kofi", a, true, m(9, 57)); H.write(a, t("sud_x_same"), m(9, 58), "kofi"); H.cover("ana", a, H.find(a)!.messages.length - 1, m(9, 58)); if (k === "resting") H.rest("ana", m(9, 59)); }
  if (k === "practice" || k === "practice_to_read" || k === "change_tried") {
    const lea = H.helpers.find((h) => h.id === "lea")!; H.helpers.push({ id: "bilal", desk: "technical", langs: ["en", S.lang], lead: true, online: true, last: 0 });
    for (const who of ["w1", "w2", "w3"]) { const x = ask(who, "sud_x_printer", m(7), { issue: "printer", level: "help" }), c = H.find(x)!; c.helper = "bilal"; c.step = "assigned"; H.say("bilal", x, t("sud_x_fix"), m(7, 5)); H.resolve("bilal", x, m(7, 6)); H.review("lea", x, true, t("sud_review_hint"), m(7, 9)); }
    H.helpers[0]!.skills = [srNeeds("technical", "lynkpos").skill]; const blank = (x: string): string => scBlank(x), s = (): string => H.sample("ana", "devices", blank).id!; const p1 = s(); H.sendSample("ana", p1, t("sud_x_fix"));
    if (k === "practice") { H.judge("lea", p1, true); s(); V.care.practice = V.me === "ana"; V.care.issue = "printer"; } else { lea.online = true; V.board = V.me === "lea"; if (k === "change_tried") { V.care.tryIssue = "printer"; V.care.tryTo = "billing"; V.care.tried = true; } }
  }
  if (k === "new_problem" || k === "new_problem_lead") { H.release({ change: [{ id: "printer" }, { id: "sync_stuck" }] }); if (k === "new_problem") { H.writeSample("lea", "printer", t("sud_x_printer")); H.sampleFresh("ana", "printer"); V.care.practice = V.me === "ana"; } else { H.helpers.find((h) => h.id === "lea")!.online = true; V.board = V.me === "lea"; } }
  if (k === "ready_answers" || k === "aside_and_followed" || k === "answer_taken_back" || k === "article_from_ticket" || k === "lead_sets_up") {
    H.helpers.push({ id: "bilal", desk: "technical", langs: ["en", S.lang], lead: false, online: true, last: 0 }); const lea = H.helpers.find((h) => h.id === "lea")!; for (const x of ["sud_t_technical", "sud_t_orders", "sud_t_complaint"]) H.addLabel("lea", t(x));
    H.addReady("lea", t("sud_x_printer"), t("ohv_ready_hint", { name: "{name}", number: "{number}" }), true); H.addReady("lea", t("sud_x_photo"), `${t("sud_x_fix")}\n- ${t("sud_x_photo")}`, true); H.addReady("ana", t("sud_x_same"), t("sud_x_fix"), false);
    const old = ask("grace", "sud_x_printer", m(7), { issue: "printer" }), o = H.find(old)!; o.helper = "bilal"; o.step = "assigned"; H.say("bilal", old, `**${t("sud_x_fix")}**`, m(7, 5)); H.resolve("bilal", old, m(7, 6)); H.rate("grace", old, 5, m(7, 8)); H.rateSay("grace", old, t("sud_x_fix"), m(7, 8));
    const other = ask("dora", "sud_x_same", m(9, 40)), x = H.find(other)!; x.helper = "bilal"; x.step = "assigned"; H.follow("ana", other); H.say("bilal", other, t("sud_x_fix"), m(9, 50)); H.label("ana", a, t("sud_t_technical"));
    if (k === "ready_answers") V.more.tool = "ready"; if (k === "answer_taken_back") smHold(H, V, t, `**${t("sud_x_fix")}**\n- ${t("sud_x_photo")}`, {}, Date.now() + 3_600_000);
    if (k === "article_from_ticket") { H.say("ana", a, t("sud_x_fix"), m(9, 57)); const x = A.articleFrom("ana", a, NAMES["ama"]!)!; V.more.article = { ...x, tried: "" }; }
    if (k === "aside_and_followed") { H.say("ana", b, t("sud_x_fix"), m(9, 57)); H.setAside("ana", b, m(9) + 2 * 1440, m(9, 58)); H.say("ana", a, t("sud_x_fix"), m(9, 57)); V.more.tool = "aside"; }
    if (k === "lead_sets_up") { A.saveArticle("bilal", old, t("sud_x_printer"), t("sud_x_fix")); for (let d = 1; d < 8; d++) for (let i = 0; i < (d * 5) % 7; i++) { const y = H.find(ask(`d${d}-${i}`, "sud_x_drawer", m(8) - d * 1440))!; y.answered = y.asked; y.step = "closed"; y.resolved = m(9) - d * 1440 + (i > 3 ? 1440 : 0); } lea.online = true; V.board = V.me === "lea"; }
  }
  if (k === "evening") V.now = m(19, 50);
  if (k === "offered" || k === "end_of_shift" || k === "team_board") teamDay(k, a, b);
  if (GATE.open && V.me === "sam") V.open = sudMine(H, "sam")[0]?.id ?? "";
}
/** The team's own day: a colleague offers a request, a shift ends, or the lead looks at the board (the same weekday's past requests make the estimate). */
function teamDay(k: Stage, mine: string, other: string): void {
  const m = (h: number, min = 0): number => DAY + h * 60 + min, lea = H.helpers.find((h) => h.id === "lea")!;
  H.helpers.push({ id: "bilal", desk: "technical", langs: ["en", S.lang], lead: false, online: true, last: 0 }); lea.online = true;
  if (k === "end_of_shift") { V.shift = {}; V.now = m(13); return; }
  H.say("ana", mine, t("sud_x_fix"), m(9, 57)); H.pass("ana", other, { helper: k === "offered" && V.me === "ana" ? "bilal" : "lea" }, "needs_skill", t("sul_note_hint"), m(9, 58));
  if (k === "offered") { V.open = other; if (V.me === "ana") { H.accept("bilal", other, m(9, 59)); H.pass("bilal", other, { helper: "ana" }, "needs_skill", t("sul_note_hint"), m(9, 59)); V.open = mine; } return; }
  H.accept("lea", other, m(9, 59)); H.setHelper("lea", "bilal", { learner: true });
  for (let w = 1; w <= 3; w++) for (const [h, n] of [[6, 2], [9, 7], [12, 4], [17, 9]] as const) for (let i = 0; i < n * 3; i++) {
    const at = m(h) - w * 10_080 + i, id = H.open({ account: `x${w}-${h}-${i}`, topic: "technical", side: "internal", asks: "person", service: "lynkpos", level: "help", lang: "en", country: "", text: t("sud_x_drawer"), at }).id!; H.person(id, at); H.find(id)!.answered = at + 5; H.find(id)!.step = "closed"; H.find(id)!.resolved = at + 20;
  }
  V.board = V.me === "lea"; V.now = m(10, 5);
}
function signedIn(): void { const p = GATE.me()?.person ?? "ana"; if (p !== V.me) { V.me = p; stage(S.stage); V.open = sudMine(H, p)[0]?.id ?? ""; } }

/** The words stay on this screen for some seconds and can be taken back; then they go. */
let GOES = 0;
function release(): void { window.clearTimeout(GOES); if (!V.more.hold) return; const id = V.more.hold.id; if (smRelease(H, V, t)) LOG.emit("ConversationReplied", { conversation: id }, "server"); }
function send(text: string, confirmed = false, wait = false, solve = false): void {
  const r = prepareSend(CHAT, t, text); if (r.found.length && !confirmed) { V.warn = r.found; draw(); return; }
  release(); if (smHold(H, V, t, r.text, { wait, solve }, Date.now())) { const due = (): void => { release(); if (!TYPED()) draw(); }; GOES = window.setTimeout(due, V.more.hold!.until - Date.now()); } draw();
}
/** The person's or the helper's own file: judged here first, then checked (a sample of the cloud's check), and only then seen by the other side. */
async function sendFile(f: File): Promise<void> {
  const H0 = H, ticket = V.open; if (!ticket) return; const r = await sfiJudge(t, (n) => new Intl.NumberFormat(W.htmlLang()).format(n), f, "staff", "free", H.find(ticket)?.mail ? SUPPORT_RULES.automations.email.out_mb : Infinity);
  if ("notice" in r) { V.msg = r.notice; draw(); return; }
  const id = crypto.randomUUID(), x = H0.attach(V.me, ticket, { id, name: f.name, size: f.size }, V.now); if (!x.ok) { draw(); return; } FILES.set(id, f); const at = x.id!; if (ticket === V.open) V.open = at;
  const go = (): void => { if (!S.online) { window.setTimeout(go, 1000); return; } H0.fileChecked(at, id, r.state, V.now); if (H0 === H && !TYPED()) draw(); }; window.setTimeout(go, 1200); draw();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [area = "", what = "", id = ""] = a.split(":");
  if (area === "ch") {
    if (what === "send" || what === "sendmasked") { send(V.draft, what === "sendmasked"); return; }
    if (what === "edit") { V.warn = []; draw(); document.getElementById("chIn")?.focus(); return; }
    if (what === "attach") { V.msg = null; if (!S.online) { sudSay(H, V, t, " "); draw(); return; } document.getElementById("sfiFile")?.click(); return; }
    if (what === "details") { V.details = V.details === id ? "" : id; draw(); return; }
    if (what === "closedetails") { V.details = ""; draw(); }
    return;
  }
  if (area === "sfi") { const b = FILES.get(id), c = H.find(V.open), m = c?.messages.find((x) => x.file?.id === id); if (what === "open") { if (b && m) sfiSave(m.file!.name, b); } else if (c) { H.fileChecked(c.id, id, what === "let" ? "warned" : "refused", V.now, V.me); draw(); } return; }
  if (area === "aw") { WD.me = V.me; if (wrongDeskAct(WR, WD, t, S.online, (s) => NEWEST[s] ?? 0, V.now, a)) draw(); return; }
  if (area === "adk") { AV.me = V.me; if (adDeskAct(AD, AV, t, S.online, V.now, a)) draw(); return; }
  if (area === "sas") { const n = H.cases.length; if (supportAsideAct(H, SAS, { t, esc, when: wlook().when }, V.me, S.online, S.lang, V.now, a)) { if (H.cases.length > n) LOG.emit("CustomerAsked", { conversation: H.cases.at(-1)!.id }, "server"); draw(); } return; }
  if (area !== "sud" && area !== "stc") return;
  AV.msg = null;
  WD.msg = null;
  if (area === "sud" && (what === "wait" || what === "saysolve")) { send(V.draft, false, what === "wait", what === "saysolve"); return; }
  const before = H.cases.flatMap((c) => c.lines).length;
  if (supportLeadAct(H, V, t, a) || supportDeskAct(H, A, V, t, a, Object.keys(DATA.i18n), look())) { if (H.cases.flatMap((c) => c.lines).length > before) LOG.emit("ConversationHandedOver", { from: "helper", to: "helper" }, "server"); draw(); }
}
function screen(): string {
  const head = `<header class="hub-head">${brandMark(DATA.brand.places, "web-header", S.dark, "hub-logo", 110)}<strong>${esc(t("sud_title"))}</strong></header>`;
  if (!GATE.open) return `${head}<main class="hub-main">${GATE.view("dk-gate dk-scroll")}</main>`;
  if (GATE.limited) return `${head}<main class="hub-main" id="main" tabindex="-1">${GATE.whoRow()}<div data-wait-area data-shape="list">${supportDeskHtml(QUIET, A, look(), newSudState("ana", V.now))}</div></main>`;
  signedIn(); V.online = S.online;
  return `${head}<main class="hub-main" id="main" tabindex="-1">${GATE.whoRow()}<div data-wait-area data-shape="list">${wrongDeskHtml(WR, wlook(), { ...WD, me: V.me })}${adDeskHtml(AD, alook(), { ...AV, me: V.me }, V.now)}${adkMineHtml(AD, alook(), H.find(V.open)?.asks === "advertiser" ? H.find(V.open)!.account : "")}${V.board || V.board2.on ? "" : supportAsideHtml({ t, esc, when: wlook().when }, SAS, lead())}${supportDeskHtml(H, A, look(), V)}</div></main>`;
}
function draw(): void {
  const el = $("#screen"); DM.apply(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const keep = document.querySelector<HTMLElement>("#screen .hub-main")?.scrollTop ?? 0;
  el.innerHTML = `<div class="bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${navButtons()}<span class="url">${icon("ui-lock")}<span>staff.lynkomni.com${place()}</span></span></div>${screen()}`;
  const m = el.querySelector<HTMLElement>(".hub-main"); if (m) m.scrollTop = keep;
  for (const w of el.querySelectorAll(".ch-who")) w.setAttribute("data-names", "off");      // the chat part already says what LynkAssist is
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://staff.lynkomni.com${place()}`;
  wireNotices(el); wireEmails(el, { t, onEmail: (_id, v) => { if (SAS.ask) SAS.ask.email = v; } }); chatToEnd(el); pageWaiting(WAIT, { online: S.online, firstOpen: S.firstOpen }, el, t, draw);
  TRAIL?.seen(); BAR?.();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang"], S, W, C) + deviceChoiceHtml(DM, t) + turnFixedHtml(t, "turn_fixed_laptop") + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); GATE.open = false; draw(); return; }
    // the board is the team lead's own and a safety request is the safety desk's: the lock asks for Lea's or Sam's PIN there, and for Ana's again after it
    const LEADS = ["lead_sets_up", "emails_set_aside", "team_board", "practice_to_read", "change_tried", "new_problem_lead"], own = (x: string): string => (LEADS.includes(x) ? "lea" : x === "in_danger" ? "sam" : ""), who = own(k), swap = who ? GATE.me()?.person !== who : own(S.stage) !== "" && k !== "signed_in"; if (swap) GATE.lockNow();
    if (k !== "signed_in") stage(k as Stage);
    if (swap) { GATE.open = false; GATE.who = who || "ana"; }
    GATE.goAfterPin(() => draw()); draw();                                            // the PIN is never skipped
  });
}
/** Back and Forward (NAVIGATION UPDATE 102): the open request is a step of the one address. A staff Lock clears the trail. */
const place = (): string => "/support";
type Place = { open: string };
let TRAIL: ScreenTrail<Place> | null = null;
let BAR: (() => void) | null = null;
const navButtons = (): string => `<span class="navbtns">${(["back", "forward", "reload"] as const).map((w) => `<button type="button" class="navb${w === "forward" ? " fwd" : ""}" id="${w === "back" ? "hBack" : w === "forward" ? "hFwd" : "hReload"}" data-hist="${w}" aria-label="${esc(t(`key_${w}`))}" title="${esc(t(`key_${w}`))}"${w === "back" && !TRAIL?.canBack() ? " disabled" : w === "forward" && !TRAIL?.canForward() ? " disabled" : ""}>${icon(w === "reload" ? "ui-sync" : "ui-arrow-left")}</button>`).join("")}</span>`;
function startTrail(): void {
  TRAIL = new ScreenTrail<Place>(HISTORY_RULES, {
    address: () => (GATE.open && !GATE.limited ? `${place()}?step=${V.open || "list"}` : ""),
    snapshot: () => ({ open: V.open }),
    restore: (c) => { V.open = c.open; V.msg = null; draw(); },
    view: () => ({ scroll: document.querySelector<HTMLElement>("#screen .hub-main")?.scrollTop ?? 0 }),
  }, { device: "computer", keys: true, guard: new LeaveGuard(HISTORY_RULES, () => document.getElementById("screen"), (k) => t(k)) });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  BAR();
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; stage("morning"); panel(); draw(); startTrail();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"]; if (k === "chat") V.draft = i.value; else if (k && moreInput(V, k, i.value)) return; else if (k === "sas:text") { if (SAS.ask) SAS.ask.text = i.value; } else if (k && k.startsWith("stc:") && i.tagName === "TEXTAREA") supportTeamInput(V, k, i.value); else if (k && i.tagName === "INPUT" && ticketBoardInput(V, k, i.value)) return; else if (k && i.tagName === "INPUT" && supportLeadInput(H, V, k, i.value)) return; else if (k === "sud:qtext") V.quick.text = i.value; else if (k === "sud:note") V.note = i.value; else if (k === "sud:why") V.why = i.value; else if (k && adDeskInput(AV, k, i.value)) return; else if (k?.startsWith("aw:why:")) WD.whys[k.slice(7)] = i.value; });
  document.addEventListener("keydown", (e) => { const i = e.target as HTMLInputElement; if (e.key === "Enter" && i.dataset?.["in"] === "chat") { e.preventDefault(); V.draft = i.value; send(V.draft); return; } if (GATE.open && !GATE.limited && !e.ctrlKey && !e.metaKey && !e.altKey && !i.matches("input, textarea, select, button, summary, [contenteditable]")) { const k = supportKey(V, e.key); if (k) { e.preventDefault(); if (k.startsWith("#")) document.querySelector<HTMLElement>(k)?.focus(); else if (document.querySelector(`[data-act="${k}"]:not([disabled])`)) act(k); return; } } GATE.key(e); });
  document.addEventListener("change", (e) => { const i = e.target as HTMLSelectElement, k = i.dataset?.["in"]; if (k === "sfi:file") { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void sendFile(f); return; } if (k && i.tagName === "SELECT" && supportTeamInput(V, k, i.value) === "chosen") { draw(); return; } if (k && i.tagName === "SELECT" && ticketBoardInput(V, k, i.value) === "chosen") { draw(); return; } if (k && i.tagName === "SELECT" && supportLeadInput(H, V, k, i.value) === "chosen") { draw(); return; } if (k) adDeskInput(AV, k, i.value); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["ctl"] === "version") { DM.version = el.value === "touch" ? "touch" : "non_touch"; panel(); draw(); return; } const lang = S.lang; if (panelChange(el as unknown as HTMLSelectElement, S, DATA)) panel(); if (S.lang !== lang) stage(S.stage); draw(); });
  window.setInterval(() => { if (GATE.tick()) draw(); }, 1000);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 1180);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
