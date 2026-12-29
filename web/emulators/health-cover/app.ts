/** The insurer's own desk (MED, build section 9C; catalog/health.v1.json "cover_desk"): claims to decide, approval before treatment, members
 *  and paying the clinics. LynkOmni is only the middle link: a named person at the insurer decides, the insurer's own rule may only say yes,
 *  an appeal goes to somebody who did not say no, two people release a payment, and only the payment partner says that it is paid. A claim
 *  shows a member number, the kind of care, the day and the amount, never a name beside it and never the record. Everything runs on the real
 *  engine (ts/src/medcover.ts). Sample people and amounts only. The product's name and mark wait for the lawyer (ledger item
 *  medix_name_clearance), so neither is shown here. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { alertNoteHtml, alertTagHtml } from "../../../ts/src/alertcard.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { HEALTH_REG } from "../../../ts/src/health.generated.js";
import { LiveMedTodo, MedSandTasks, MedTodoView } from "../../../ts/src/medtodo.js";
import { medDrawSoon } from "../../../ts/src/medalert.js";
import { LiveCoverDesk } from "../../../ts/src/medcover.js";
import type { MedAsk, MedCoverRole, MedFlag } from "../../../ts/src/medcover.js";
import { LiveMedPost, MedCoverPost } from "../../../ts/src/medpost.js";
import { MedCoverBook, MedSandBook } from "../../../ts/src/medbook.js";
import { MedPostView, MedSandPost } from "../../../ts/src/medpostview.js";
import type { MedClaim } from "../../../ts/src/medlink.js";

declare const DATA: Build & { brand: { body: string } };
type View = "todo" | "claim" | "approvals" | "members" | "pay" | "report" | "tasks";
type Msg = { level: "error" | "warning" | "success" | "info"; text: string; how?: string; field?: string } | null;
const S: PanelState & { view: View; id: string; f: Record<string, string>; told: string[]; msg: Msg; ticks: number } =
  { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "todo", id: "", f: {}, told: [], msg: null, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });


/** Everyone has their own PIN (owner rule 2026-11-24). 8642 is Ines's sample duress PIN: the screen looks the same but shows nobody, while
 *  the alert leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const INS = "sample", TEAM: { id: string; name: string; role: MedCoverRole; pin: string; duress?: string }[] = [
  { id: "kofi", name: "Kofi", role: "senior", pin: "2580", duress: "8642" }, { id: "ines", name: "Ines", role: "claims", pin: "1357", duress: "9753" }, { id: "lea", name: "Lea", role: "senior", pin: "5937" }, { id: "mia", name: "Mia", role: "members", pin: "2468" }, { id: "paul", name: "Paul", role: "payments", pin: "3691" }];
const STAFF = new StaffLock(TEAM.map((x) => ({ person: x.id, name: x.name, role: x.role, pin: x.pin, ...(x.duress ? { duress: x.duress } : {}) })));
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "health-cover", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const me = (): string => GATE.me()?.person ?? "";
const who = (id: string): string => TEAM.find((x) => x.id === id)?.name ?? "";
const role = (): MedCoverRole => TEAM.find((x) => x.id === me())?.role ?? "claims";
const hidden = (): boolean => GATE.limited;               // the quiet duress view shows nobody

// ---- the real engine, with sample members; the insurer's own plan, rule and grace days
const today = (): number => Math.floor(Date.now() / 86_400_000), GRACE = 15, QUICK = 6_000;
const NAMES: Record<string, string> = { "M-1041": "Alma", "M-1042": "Omar", "M-1043": "Lina", "M-1044": "Jean", "M-1045": "Bea", "M-1046": "Sam", "M-1047": "Noor" };
let D: LiveCoverDesk, CLOUD: MedSandPost, POST: LiveMedPost, DESK: MedCoverPost, BOOK: MedCoverBook, sent = 0;
/** Sample tasks, as the automations of the cloud would write them. */
let TASKS = new MedSandTasks(() => null);
function taskSeed(): void {
  TASKS = new MedSandTasks((by) => (TEAM.some((x) => x.id === by) ? "insurer" : null)); const s = Math.floor(Date.now() / 1000);
  TASKS.add("approval_waits", "insurer", s - 86_400, { record: "Q-52" }); TASKS.add("same_treatment", "insurer", s - 3600); TASKS.add("network_licence", "insurer", s - 7200, { due: s + 30 * 86_400 }); TASKS.add("employer_change", "insurer", s - 1200);
  TODO.use(new LiveMedTodo(TASKS, () => S.online));
}
/** The desk works on the cloud's letters (ts/src/medpost.ts); in this demo a stand-in keeps them. */
function link(): void { CLOUD = new MedSandPost(() => S.online, () => Math.floor(Date.now() / 1000)); CLOUD.fromCover(D, INS); const door = CLOUD.door(INS); POST = new LiveMedPost(INS, door, (by) => TEAM.find((x) => x.id === by)?.role ?? "", () => S.online, CLOUD.kept(INS, ["claims", "senior", "members", "payments"])); DESK = new MedCoverPost(D, POST, door); DESK.sync(); const book = new MedSandBook(() => S.online, D); BOOK = new MedCoverBook(D, INS, book, () => S.online, book.start(INS)); }
function seed(): void {
  let back = 0; const n = today(); sent = 0; S.told = [];
  D = new LiveCoverDesk(TEAM.map((x) => ({ id: x.id, insurer: INS, role: x.role })), () => today() - back);
  D.plan("kofi", { insurer: INS, id: "std", pays_bp: { C1: 8_000, S1: 9_000, L1: 8_000, M1: 7_000 }, needs_yes: ["S1"], limit_cents: 150_000 }); D.rule("kofi", INS, ["C1"], QUICK);
  const add = (m: string, to: number, employer?: string): void => { D.L.issue("mia", { insurer: INS, member: m, plan: "std", from: n - 300, paid_to: n + to, grace: GRACE, ...(employer ? { employer } : {}) }); };
  add("M-1041", 200); add("M-1042", 5); add("M-1043", -4); add("M-1044", 90, "acme"); add("M-1045", 120);
  const claim = (id: string, member: string, code: string, ago: number, cents: number, place: string): void => { back = ago; D.L.send({ id, insurer: INS, member, place, code, day: n - ago, cents }); };
  claim("K-301", "M-1044", "C1", 20, 5_000, "north"); D.decide("ines", "K-301", "refused", { why: t("cv_f_day") }); back = 3; D.askAppeal("K-301", t("cv_day_right"));
  claim("K-302", "M-1041", "L1", 18, 12_000, "north"); D.decide("ines", "K-302", "approved"); claim("K-303", "M-1045", "S1", 16, 40_000, "lake"); D.decide("ines", "K-303", "approved"); claim("K-304", "M-1042", "C1", 15, 5_000, "north"); D.decide("ines", "K-304", "approved"); claim("K-305", "M-1045", "C1", 14, 6_000, "lake"); D.decide("ines", "K-305", "approved");
  claim("K-311", "M-1041", "M1", 9, 7_500, "north"); claim("K-312", "M-1043", "L1", 6, 9_000, "lake"); claim("K-313", "M-1043", "L1", 6, 9_000, "lake"); claim("K-314", "M-1042", "C1", 2, 5_000, "north"); claim("K-315", "M-1044", "X1", 1, 20_000, "lake"); claim("K-316", "M-1045", "C1", 1, 5_500, "north");
  back = 1; D.askApproval({ id: "Q-51", insurer: INS, member: "M-1041", place: "lake", code: "S1", cents: 40_000, emergency: false }); back = 0; D.askApproval({ id: "Q-52", insurer: INS, member: "M-1044", place: "lake", code: "S1", cents: 60_000, emergency: true });
  back = 4; D.ask({ id: "R-1", kind: "family", insurer: INS, member: "M-1046", plan: "std" }); back = 2; D.ask({ id: "R-2", kind: "join", insurer: INS, member: "M-1047", plan: "std" }); D.accept("mia", "R-2"); D.signed("R-2"); D.contribution(INS, "M-1047", n + 30); back = 1; D.ask({ id: "R-3", kind: "lost_card", insurer: INS, member: "M-1045" });
  back = 0; sent = D.log.length; taskSeed(); link();
}
/** What leaves the device: a kind and a tracking number, never who with what. */
function tell(): void { for (const l of D.log.slice(sent)) LOG.emit(l.kind, { ref: l.ref.startsWith("M-") ? "T" : l.ref }); sent = D.log.length; }
const CV_TABS: Record<MedCoverRole, View[]> = { claims: ["todo", "tasks", "approvals"], senior: ["todo", "tasks", "approvals", "members", "pay", "report"], members: ["members", "tasks", "report"], payments: ["pay", "tasks", "report"] };
const tabs = (): View[] => CV_TABS[role()];
const tabOf = (v: View): View => (v === "claim" ? "todo" : v);
const PATH: Record<View, string> = { todo: "/health/cover", claim: "/health/cover/claim", approvals: "/health/cover/approvals", members: "/health/cover/members", pay: "/health/cover/payments", report: "/health/cover/report", tasks: "/health/for-you" };
const tabWord = (v: View): string => v === "tasks" ? TODO.tab() : t(v === "todo" || v === "claim" ? "cv_claims" : v === "approvals" ? "cv_approvals" : v === "members" ? "cv_members" : v === "pay" ? "cv_pay" : "cv_report");
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n), money = (c: number): string => C.money(c), day = (d: number): string => C.date(d * 86_400_000 + 43_200_000);
const codeWord = (c: string): string => t(c === "C1" ? "cv_c_visit" : c === "S1" || c === "X1" ? "cv_c_scan" : c === "L1" ? "cv_c_tests" : "cv_c_medicines"), placeWord = (p: string): string => t(p === "north" ? "cv_north" : "cv_lake");
const flagWord = (f: MedFlag): string => t(f === "likely_double" ? "cv_f_double" : f === "not_in_plan" ? "cv_f_plan" : f === "not_covered_that_day" ? "cv_f_day" : "cv_f_limit");
const kindWord = (k: MedAsk["kind"]): string => t(k === "join" ? "cv_k_join" : k === "family" ? "cv_k_family" : k === "leave" ? "cv_k_leave" : k === "lost_card" ? "cv_k_lost" : "cv_k_died");

/** What waits for whoever is signed in: the same list on every health screen (ts/src/medtodo.ts). */
const TODO = new MedTodoView({ t, esc, me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), who, name: () => "", num, date: (s) => C.date(s * 1000), money: (c) => C.money(c), f: () => S.f }, new LiveMedTodo(TASKS, () => S.online));

const doneWord = (to: string): string => t(to === "approved" || to === "yes" ? "cv_r_approved" : to === "part_approved" ? "cv_part" : to === "refused" || to === "no" ? "cv_r_refused" : "cv_ask_clinic");
/** What waits to go to the clinics, and what the cloud did not take. */
const PO = new MedPostView({ t, esc, me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), who, leads: () => role() === "senior",
  label: (x) => { const id = x.go.do === "answer" ? x.go.id : "", c = D.L.claims.get(id) ?? D.approvals.get(id); return [c ? `${codeWord(c.code)} · ${money(c.cents)}` : id, x.go.do === "answer" ? doneWord(x.go.to) : ""].filter(Boolean).join(": "); },
  sync: async () => { DESK.sync(); if (S.online && tabs().includes("pay")) await DESK.pays(me()); } }, () => POST);

/** Plans and members go to the cloud, so that a clinic can ask whether somebody is covered today (ts/src/medbook.ts). */
const mayBook = (): boolean => GATE.open && !hidden() && role() !== "payments";
function bookRound(): void { if (!mayBook()) return; const u = me(); BOOK.mark(u); if (S.online) void BOOK.round(u).then((moved) => { if (moved && me() === u) medDrawSoon(() => $("#screen"), draw); }); }
const bookCard = (): string => { const w = BOOK.waiting(), lost = [...new Set(BOOK.lost)]; return `${lost.length ? alertNoteHtml(t, { word: "please_check", text: `${t("cv_changed")} ${lost.map((k) => k.slice(k.indexOf("/") + 1)).join(", ")}`, how: t("cv_open_again") }) : ""}${w.length ? card("book", t("td_po_title"), list(w.map((k) => line(k.slice(k.indexOf("/") + 1), "", tag(t("td_po_waits")))), "")) : ""}`; };
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("cv_title"), path: PATH[S.view] }),
  entries: (): Entry[] => tabs().map((v): Entry => ({ id: v, kind: "action", title: tabWord(v), act: `view:${v}` })),
  account: () => sampleAccount(t, "manager", ["manager"], t("cv_insurer"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

// ---- the screens
const field = (id: string, label: string, hint: string, o: { whole?: boolean; max?: number } = {}): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><input id="f_${id}" data-field="${id}" value="${esc(S.f[id] ?? "")}" placeholder="${esc(hint)}" aria-label="${esc(label)}" maxlength="${o.max ?? 300}"${o.whole ? ' inputmode="numeric"' : ""} autocomplete="off"></label>`;
const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}" data-saves>${esc(word)}</button>`;
const card = (id: string, title: string, body: string): string => `<section class="card" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)}</h3>${body}</section>`;
const line = (a: string, b: string, more = ""): string => `<li class="row"><div><strong>${esc(a)}</strong>${b ? `<span class="sub">${esc(b)}</span>` : ""}</div>${more}</li>`;
const list = (rows: string[], none: string): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="sub">${esc(none)}</p>`);
const notice = (): string => (S.msg ? noticeHtml(t, { level: S.msg.level, text: S.msg.text, ...(S.msg.how ? { how: S.msg.how } : {}), ...(S.msg.field ? { field: S.msg.field } : {}) } as Parameters<typeof noticeHtml>[1]) : "");
const tag = (word: string): string => `<span class="tag">${esc(word)}</span>`;
const dl = (rows: readonly (readonly [string, string])[]): string => `<dl class="cvdl">${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>`;
const days = (n: number): string => t("cv_days", { n: num(n) });
const row = (c: MedClaim, more: string, d: number): string => `<li><button class="jb" data-act="claim:${esc(c.id)}"><strong>${esc(`${codeWord(c.code)} · ${money(c.cents)}`)}</strong><span>${esc([c.member, placeWord(c.place), day(today() - d)].join(" · "))}</span>${more}</button></li>`;
function todo(): string {
  const all = hidden() ? [] : D.todo(INS), ap = hidden() || role() !== "senior" ? [] : D.openAppeals(INS);
  return `<h2>${esc(t("cv_claims"))} <span class="count">${esc(num(all.length))}</span></h2>${notice()}${PO.html()}
    ${ap.length ? card("appeals", t("cv_appeals"), `<ul class="line" data-order="fixed" data-why="time_size">${ap.map((a) => row(a.claim, PO.tag("claim", a.claim.id), a.days)).join("")}</ul>`) : ""}
    ${all.length ? `<ul class="line" data-order="fixed" data-why="time_size">${all.map((x) => row(x.claim, `${PO.tag("claim", x.claim.id)}${x.flags.map((f) => alertTagHtml(t, "please_check", flagWord(f))).join("")}`, x.days)).join("")}</ul>` : `<p class="sub">${esc(t("cv_none"))}</p>`}
    ${all.length && role() === "senior" ? card("quick", t("cv_quick"), `<p class="sub">${esc(t("cv_quick_how", { amount: money(D.rules.get(INS)?.upto ?? 0) }))}</p><div class="acts">${btn("quick", t("cv_quick"))}</div>`) : ""}`;
}
function claim(): string {
  const c = D.L.claims.get(S.id); if (!c || hidden()) return todo(); const a = D.appeals.get(c.id), open = !!a?.open && role() === "senior", pays = D.share(c), left = D.L.check(INS, c.member, c.code).left_cents;
  const head = `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(`${codeWord(c.code)} · ${money(c.cents)}`)}</h2>${notice()}
    ${card("what", c.id, dl([[t("cv_member"), c.member], [t("cv_place"), placeWord(c.place)], [t("cv_day"), day(c.day)], [t("cv_asks"), money(c.cents)], [t("cv_plan_pays"), money(pays)], ...(left === null ? [] : [[t("cv_left"), money(left)] as const])]))}`;
  if (POST.waits("claim", c.id)) return `${head}${PO.html()}`;
  const reason = (hint: string): string => field("why", t("cv_reason"), hint, { max: 200 });
  if (open) return `${head}${c.by === me() ? alertNoteHtml(t, { word: "note", text: t("cv_other") }) : ""}${card("appeal", t("cv_appeals"), `${dl([[t("cv_refused_by"), `${who(c.by ?? "")}: ${c.why ?? ""}`], [t("cv_said"), a!.why]])}${c.by === me() ? "" : `${reason(t("cv_reason_hint"))}<p class="sub">${esc(t("cv_reason_note"))}</p><div class="acts">${pays ? btn("appeal:approved", t("cv_approve", { amount: money(pays) }), true) : ""}${btn("appeal:refused", t("cv_refuse"))}</div>`}`)}`;
  if (c.state !== "sent") return `${head}<p class="sub">${esc(t("cv_changed"))}</p>`;
  return `${head}${D.flags(c).map((f) => alertNoteHtml(t, { word: "please_check", text: flagWord(f), how: t("cv_f_how") })).join("")}
    ${pays ? `<div class="acts">${btn("decide:approved", t("cv_approve", { amount: money(pays) }), true)}</div>` : ""}
    ${card("else", t("cv_reason"), `<div class="two">${reason(t("cv_reason_hint"))}${field("pays", t("cv_how_much"), num(Math.max(1, Math.floor(pays / 200))), { max: 14 })}</div><p class="sub">${esc(t("cv_reason_note"))}</p><div class="acts">${btn("decide:asked", t("cv_ask_clinic"))}${btn("decide:part_approved", t("cv_part"))}${btn("decide:refused", t("cv_refuse"))}</div>`)}`;
}
function approvals(): string {
  const all = hidden() ? [] : D.waitingApprovals(INS);
  return `<h2>${esc(t("cv_approvals"))} <span class="count">${esc(num(all.length))}</span></h2>${notice()}${PO.html()}${all.map((q) => card(q.id, `${codeWord(q.code)} · ${money(q.cents)}`, `${q.emergency ? alertNoteHtml(t, { word: "note", text: t("cv_emergency") }) : ""}<p class="sub">${esc([q.member, placeWord(q.place), day(q.day)].join(" · "))}</p>${PO.tag("approval", q.id) || `${field(`n_${q.id}`, t("cv_reason"), t("cv_reason_hint"), { max: 200 })}<div class="acts">${btn(`yes:${q.id}`, t("cv_yes"), true)}${btn(`no:${q.id}`, t("cv_no"))}</div>`}`)).join("") || `<p class="sub">${esc(t("cv_none"))}</p>`}`;
}
function members(): string {
  const all = hidden() ? [] : D.openAsks(INS), late = hidden() ? [] : D.late(INS), nm = (m: string): string => `${NAMES[m] ?? ""} · ${m}`;
  return `<h2>${esc(t("cv_members"))}</h2>${notice()}${bookCard()}${all.length ? `${all.map((a) => card(a.id, nm(a.member), `<p>${esc(kindWord(a.kind))}</p>${a.state === "accepted" ? (a.signed && a.paid_to !== null ? `<div class="acts">${btn(`issue:${a.id}`, t("cv_issue"), true)}</div>` : tag(t(a.signed ? "cv_wait_money" : "cv_wait_sign"))) : `${field(`n_${a.id}`, t("cv_reason"), t("cv_reason_hint"), { max: 200 })}<div class="acts">${btn(`accept:${a.id}`, t("cv_accept"), true)}${btn(`refuse:${a.id}`, t("cv_refuse"))}</div>`}`)).join("")}` : `<p class="sub">${esc(t("cv_none"))}</p>`}
    ${late.length ? card("late", t("cv_ending"), list(late.map((m) => `<li class="row"><div><strong>${esc(nm(m.member))}</strong><span class="sub">${esc(t("cv_until", { day: day(m.ends) }))}</span>${m.grace ? alertTagHtml(t, "overdue", t("cv_late")) : ""}</div>${S.told.includes(m.member) ? tag(t("cv_sent")) : `<button class="secondary" data-act="remind:${esc(m.member)}">${esc(t("cv_remind"))}</button>`}</li>`), "")) : ""}`;
}
function pay(): string {
  const all = hidden() ? [] : D.toPay(INS), runs = hidden() ? [] : [...D.runs.values()].reverse();
  return `<h2>${esc(t("cv_pay"))}</h2>${notice()}${card("topay", t("cv_to_pay"), list(all.map((p) => line(`${placeWord(p.place)} · ${money(p.cents)}`, `${t("cv_claims")}: ${num(p.claims.length)}`, `<button class="secondary" data-act="prepare:${p.place}">${esc(t("cv_prepare"))}</button>`)), t("cv_none")))}
    ${runs.map((r) => card(r.id, `${placeWord(r.place)} · ${money(r.cents)}`, `<p class="sub">${esc([r.id, `${t("cv_claims")}: ${num(r.claims.length)}`, [who(r.by), r.released ? who(r.released) : ""].filter(Boolean).join(" + ")].join(" · "))}</p>${r.state === "prepared" ? (r.by === me() ? `<p class="sub">${esc(t("cv_other"))}</p>` : `<div class="acts">${btn(`release:${r.id}`, t("cv_release"), true)}</div>`) : r.state === "released" ? tag(t("cv_partner")) : r.state === "paid" ? `<p class="ok">${icon("ui-check")} ${esc(t("cv_paid"))}</p>` : alertNoteHtml(t, { word: "please_check", text: t("cv_failed") })}`)).join("")}`;
}
function report(): string {
  const r = D.report(INS, today() - 30), few = (n: number | null): string => (n === null ? t("cv_few") : num(n));
  return `<h2>${esc(t("cv_report"))}</h2>${hidden() ? `<p class="sub">${esc(t("cv_none"))}</p>` : card("figures", t("cv_insurer"), dl([[t("cv_members"), num(r.members)], [`${t("cv_claims")} · ${days(30)}`, num(r.claims)], [t("cv_r_waiting"), num(r.waiting)], [t("cv_r_approved"), few(r.approved)], [t("cv_r_refused"), few(r.refused)], [t("cv_r_days"), few(r.days)], [t("cv_paid"), money(r.paid)]]))}`;
}

const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
const fresh = (): void => { S.msg = null; S.f = {}; };
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "claim" ? "one" : undefined } : null), state: S, keys: ["view", "id"], draw: () => { fresh(); draw(); }, scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function draw(): void {
  const el = $("#screen"); if (!el) return;
  if (GATE.open && !tabs().includes(tabOf(S.view))) { S.view = tabs()[0]!; S.id = ""; }
  if (GATE.open && hidden() && S.view === "claim") S.view = tabOf(S.view);                       // the quiet view never opens a person or a pack
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><strong>${esc(t("cv_insurer"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { const T = tabs(), body = { todo, claim, approvals, members, pay, report, tasks: () => TODO.html() }[S.view]();
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${T.length > 1 ? `<nav class="acts" aria-label="${esc(t("cv_insurer"))}" data-order="fixed" data-why="most_used">${T.map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${tabOf(S.view) === v}">${esc(tabWord(v))}</button>`).join("")}</nav>` : ""}${body}<p class="sub">${esc(t("cv_sample"))}</p></div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body; const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  wireNotices(el); if (GATE.open) pageWaiting(WAIT, S, el, t, draw);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
function back(): void { fresh(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = tabOf(S.view); S.id = ""; draw(); } }
/** A typed amount in the money of the country, as whole minor units, never a guess. */
function amount(k: string): number | null { const v = plain(S.f[k] ?? "").trim(), p = new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2, m = /^(\d{1,9})(?:[.,](\d{1,3}))?$/.exec(v); if (!m || (m[2] ?? "").length > p) return null; const n = Number(m[1]) * 10 ** p + Number((m[2] ?? "").padEnd(p, "0") || 0); return n > 0 ? n : null; }
const need = (k: string): void => { S.msg = { level: "error", text: t("cv_need"), how: t("cv_need_how"), field: `f_${k}` }; };
const fail = (text: string, how: string): void => { S.msg = { level: "error", text, how }; };
const done = (): void => { S.f = {}; S.msg = { level: "success", text: t("cv_saved") }; };
/** Every refusal of the engine, in words and with what to do next. */
function go(r: { ok: boolean; why?: string }, k = "why"): boolean { if (r.ok) { done(); return true; } if (r.why === "reason") need(k); else if (r.why === "amount") need("pays"); else if (r.why === "over_the_limit") fail(t("cv_f_limit"), t("cv_part")); else if (r.why === "offline") S.msg = { level: "error", text: t("td_po_offline"), how: t("fd_go_online") }; else if (r.why === "another_person") fail(t("cv_changed"), t("cv_other")); else fail(t("cv_changed"), t("cv_open_again")); return false; }
function act(a: string): void {
  if (GATE.act(a)) { if (!GATE.open) { fresh(); S.id = ""; S.view = "todo"; } draw(); return; }
  if (!GATE.open || (hidden() && !a.startsWith("view:"))) { draw(); return; }
  if (TODO.act(a) || PO.act(a)) return;
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), u = me(), f = (x: string): string => (S.f[x] ?? "").trim();
  if (k === "back") { back(); return; }
  S.msg = null;
  if (k === "view") { S.view = v as View; S.id = ""; fresh(); BOOK.lost.length = 0; }
  else if (k === "claim") { S.view = "claim"; S.id = v; fresh(); }
  else if (k === "quick") { const r = DESK.runRule(); for (const id of r.yes) LOG.emit("claim_approved_by_rule", { ref: id }); S.msg = { level: r.yes.length ? "success" : "info", text: `${t("cv_r_approved")}: ${num(r.yes.length)}` }; }
  else if (k === "decide") { const part = v === "part_approved" ? amount("pays") : undefined; if (part === null) need("pays"); else if (go(DESK.decide(u, S.id, v as "approved", { why: f("why"), ...(part ? { pays: part } : {}) }))) { LOG.emit(`claim_${v}`, { ref: S.id }); S.view = "todo"; S.id = ""; } }
  else if (k === "appeal") { if (go(DESK.settleAppeal(u, S.id, v as "approved", f("why")))) { LOG.emit(`appeal_${v}`, { ref: S.id }); S.view = "todo"; S.id = ""; } }
  else if (k === "yes" || k === "no") { if (go(DESK.answerApproval(u, v, k === "yes", f(`n_${v}`)), `n_${v}`)) LOG.emit(`approval_${k}`, { ref: v }); }
  else if (k === "accept") go(D.accept(u, v)); else if (k === "refuse") go(D.refuse(u, v, f(`n_${v}`)), `n_${v}`); else if (k === "issue") go(D.issue(u, v, GRACE));
  else if (k === "remind") { if (!S.told.includes(v)) { S.told = [...S.told, v]; LOG.emit("member_reminded", { ref: "T" }); } done(); }
  else if (k === "prepare") void DESK.prepare(u, v).then((r) => { if (go(r)) LOG.emit("payment_prepared", { ref: v }); draw(); }); else if (k === "release") void DESK.release(u, v).then((r) => { if (go(r)) LOG.emit("payment_released", { ref: v }); draw(); });
  if (mayBook()) BOOK.mark(u);
  tell(); draw(); void PO.kick(); bookRound();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "claims", "claim", "to_look_at", "appeal", "before_treatment", "members", "payments", "payment_waits", "report", "for_you", "waits_to_go", "not_accepted"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); fresh(); S.view = "todo"; S.id = ""; draw(); return; }
    GATE.goAfterPin(() => { S.online = k !== "waits_to_go"; panel(); seed(); fresh(); S.id = ""; S.view = k === "waits_to_go" || k === "not_accepted" ? "todo" : k === "before_treatment" ? "approvals" : k === "members" ? "members" : k === "payments" || k === "payment_waits" ? "pay" : k === "report" ? "report" : k === "claims" ? "todo" : k === "for_you" ? "tasks" : "claim";
      if (k === "claim") S.id = "K-311"; if (k === "to_look_at") S.id = "K-312"; if (k === "appeal") S.id = "K-301"; if (k === "payment_waits") { D.prepare("paul", INS, "north"); link(); }
      if (k === "waits_to_go" || k === "not_accepted") { if (k === "not_accepted") CLOUD.no.set("K-314", "changed"); DESK.decide("ines", "K-314", "approved"); DESK.decide("ines", "K-313", "refused", { why: t("cv_f_double") }); void PO.kick(); }
      tell(); draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; if (e.type === "input" && DSH.input(el)) return; const k = el.dataset?.["field"]; if (k) S.f[k] = e.type === "input" && el.tagName === "INPUT" ? el.value.slice(0, 300) : el.value; };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); TODO.tick(Date.now()); PO.tick(Date.now()); if (S.ticks % 12 === 0) bookRound(); const el = document.getElementById("log"); if (el && S.ticks % 3 === 0) el.innerHTML = LOG.html(esc, chip, t("no_events")); if (GATE.tick()) draw();
    if (S.online && S.ticks % 12 === 0) { if (CLOUD.partner(!S.fail) && GATE.open && !hidden() && tabs().includes("pay")) void DESK.pays(me()).then(() => medDrawSoon(() => $("#screen"), draw)); } }, 400);   // the payment partner's answer, played here
  new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
watchNames(document.body, () => t);
