/** The phone of a community health worker (MED, build section 9C; catalog/health.v1.json "homes"). The day's list says which home comes first
 *  and why; every danger sign is asked; danger ends only with a clinic or a written no; vaccines come from the worker's own cool box; the
 *  lead sees numbers, moves homes and says who arrived. Everything runs on the real engine (ts/src/medhomes.ts) with no internet. Sample
 *  people, signs and dates only, never medical advice, and no position is ever kept. The product's name and mark wait for the lawyer
 *  (ledger item medix_name_clearance), so neither is shown here. */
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
import { LiveMedTodo, MedSandTasks, MedTodoView } from "../../../ts/src/medtodo.js";
import { LiveMed } from "../../../ts/src/medcare.js";
import type { MedList, MedOp, MedRole } from "../../../ts/src/medcare.js";
import { HwSim, hardwareLineHtml, hardwarePanelHtml, intakeSheetHtml } from "../../../ts/src/hardware.js";
import { HEALTH_REG } from "../../../ts/src/health.generated.js";
import { medEvent } from "../../../ts/src/medreach.js";
import { LiveHomes } from "../../../ts/src/medhomes.js";
import type { MedDue, MedHome, MedHomeEnd, MedHomeWhy } from "../../../ts/src/medhomes.js";
import { MED_SAMPLE_HOMES } from "../../../ts/src/medsample.js";
import { ReadAloud, readAloudHtml, readAloudNote } from "../../../ts/src/readaloud.js";

declare const DATA: Build & { brand: { body: string } };
type View = "today" | "homes" | "home" | "one" | "box" | "team" | "tasks";
type Msg = { level: "error" | "warning" | "success" | "info"; text: string; how?: string; field?: string } | null;
const S: PanelState & { view: View; id: string; f: Record<string, string>; says: Record<string, boolean>; again: boolean; alike: string; msg: Msg; ticks: number } =
  { online: false, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "today", id: "", f: {}, says: {}, again: false, alike: "", msg: null, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

/** Everyone has their own PIN (owner rule 2026-11-24). 8642 is Ada's sample duress PIN: the screen looks the same but shows no home, while the
 *  alert leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const TEAM: { id: string; name: string; role: MedRole; pin: string; duress?: string }[] = [
  { id: "ada", name: "Ada", role: "community", pin: "1357", duress: "8642" }, { id: "ben", name: "Ben", role: "community", pin: "2469" }, { id: "nia", name: "Nia", role: "nurse", pin: "3680" }];
const STAFF = new StaffLock(TEAM.map((x) => ({ person: x.id, name: x.name, role: x.role, pin: x.pin, ...(x.duress ? { duress: x.duress } : {}) })));
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "health-community", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const me = (): string => GATE.me()?.person ?? "";
const who = (id: string): string => TEAM.find((x) => x.id === id)?.name ?? "";
const HW = new HwSim(["scanner"]);
const RA = new ReadAloud(() => draw());

// ---- the real engine, with sample homes, people and rules
const HV_DAY = 1440, now = (): number => Math.floor(Date.now() / 60_000);
const LIST = (): MedList => ({ day: now() - 3 * HV_DAY, of: {}, clash: [], two_people: [] });
const iso = (at: number): string => new Date(at * 60_000).toISOString().slice(0, 10);
let M: LiveMed, H: LiveHomes, NAMES: Record<string, string> = {}, sent = 0, TRACK: Record<string, string> = {};
/** Sample tasks, as the automations of the cloud would write them. */
let TASKS = new MedSandTasks(() => null);
function taskSeed(): void {
  TASKS = new MedSandTasks((by) => M.roleOf(by)); const s = Math.floor(Date.now() / 1000), pid = (n: string): string => Object.keys(NAMES).find((x) => NAMES[x] === n) ?? "";
  TASKS.add("date_passed", "community", s - 7200, { p: pid("Alma") }); TASKS.add("date_passed", "community", s - 3600, { p: pid("Jean") }); TASKS.add("recall_list", "nurse", s - 9000, { p: pid("Omar") }); TASKS.add("school_consent", "nurse", s - 1200, { due: s + 9 * 86_400 });
  TODO.use(new LiveMedTodo(TASKS, () => S.online));
}
function seed(): void {
  const end = now(); let at = end - 40 * HV_DAY; NAMES = {}; TRACK = {};
  M = new LiveMed("hv", [...TEAM.map((x) => ({ id: x.id, role: x.role })), { id: "pia", role: "pharmacist" }], () => (at || now()), { list: LIST() }); H = new LiveHomes(M, MED_SAMPLE_HOMES);
  const home = (by: string, place: string): string => { at += 1; const r = H.addHome(by, place); return r.ok ? r.home : ""; }, add = (h: string, by: string, n: string, born: string): string => { at += 1; const r = H.addPerson(by, h, `vault-${n}`, born); if (!r.ok) return ""; NAMES[r.p] = n; return r.p; };
  const fine = (by: string, p: string): void => { H.check(by, p, Object.fromEntries(MED_SAMPLE_HOMES.signs.map((x) => [x.id, false]))); };
  const a = home("ada", t("hv_place_hint")), b = home("ada", t("hv_p_school")), c = home("ada", t("hv_p_river")), d = home("ben", t("hv_p_bakery"));
  const alma = add(a, "ada", "Alma", "1996-03-14"), omar = add(a, "ada", "Omar", iso(end - 300 * HV_DAY)), jean = add(b, "ada", "Jean", "1961"), lina = add(d, "ben", "Lina", "1988-07-02"); add(c, "ada", "Bea", "1990-05-21"); add(c, "ada", "Sam", iso(end - 900 * HV_DAY)); H.setPregnant("ada", alma, true);
  M.receive("pia", "Measles", "MV-204", 8, end + 60 * HV_DAY); M.receive("pia", "Tetanus", "TT-118", 5, end + 200 * HV_DAY);
  at = end - 32 * HV_DAY; fine("ada", alma); fine("ada", omar); H.finish("ada", a, "seen");
  const says = { wake: false, breath: true, feed: false, fits: false, bleed: false, head: false };
  at = end - 3 * HV_DAY; H.check("ada", jean, says); H.send("ada", jean, t("hv_place")); H.finish("ada", b, "seen");
  at = end - 1600; H.check("ben", lina, says); H.saidNo("ben", lina, t("hv_no_hint")); H.finish("ben", d, "seen"); at = 0; sent = M.log.size; taskSeed();
}
/** What leaves the device: a kind, a time and a tracking number, never who with what (ts/src/medreach.ts medEvent). */
function tell(): void {
  const all = [...M.log.all()].sort((a, b) => Number(a.id.split(":")[1]) - Number(b.id.split(":")[1]));
  for (const o of all.slice(sent)) { const e = medEvent(o as MedOp, (p) => (TRACK[p] ??= `T${Object.keys(TRACK).length + 1}`)); LOG.emit(e.type, { ref: e.ref }); }
  sent = all.length;
}
const role = (): MedRole => M.roleOf(me()) ?? "community";
const lead = (): boolean => M.can(me(), "assign");
const hidden = (): boolean => GATE.limited;               // the quiet duress view shows no home
const tabs = (): View[] => (role() === "community" ? ["today", "tasks", "homes", "box"] : ["team", "tasks", "homes"]);
const shown = (): MedHome[] => (hidden() ? [] : H.homes(lead() ? undefined : me()).filter((h) => !h.gone));
const HOME: Partial<Record<View, View>> = { home: "homes", one: "homes" };
const tabOf = (v: View): View => HOME[v] ?? v;
const PATH: Record<View, string> = { today: "/health/homes/today", homes: "/health/homes", home: "/health/homes/home", one: "/health/homes/person", box: "/health/homes/box", team: "/health/homes/team", tasks: "/health/for-you" };
const tabWord = (v: View): string => v === "tasks" ? TODO.tab() : t(v === "today" ? "hv_today" : v === "box" ? "hv_box" : v === "team" ? "hv_team" : "hv_homes");
const name = (p: string): string => NAMES[p] ?? NAMES[M.id(p)] ?? "";
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
const day = (at: number): string => new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "short", year: "numeric" }).format(new Date(at * 60_000));
const signWord = (x: string): string => t(x === "wake" ? "hv_s_wake" : x === "breath" ? "hv_s_breath" : x === "feed" ? "hv_s_feed" : x === "fits" ? "hv_s_fits" : x === "bleed" ? "hv_s_bleed" : "hv_s_head");
const whyWord = (x: MedHomeWhy): string => t(x === "danger" ? "hv_r_danger" : x === "not_arrived" ? "hv_r_back" : x === "never" ? "hv_r_never" : x === "visit" ? "hv_r_visit" : "hv_r_vaccine");
const endWord = (x: MedHomeEnd): string => t(x === "nobody" ? "hv_e_nobody" : x === "not_wanted" ? "hv_e_no" : x === "moved" ? "hv_e_moved" : "hv_finish");
const vacWord = (x: string): string => (x === "Measles" ? t("hv_v_measles") : x === "Tetanus" ? t("hv_v_tetanus") : x);

/** What waits for whoever is signed in: the same list on every health screen (ts/src/medtodo.ts). */
const TODO = new MedTodoView({ t, esc, me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), who, name, num, date: (s) => C.date(s * 1000), money: (c) => C.money(c), f: () => S.f }, new LiveMedTodo(TASKS, () => S.online));

const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("hv_title"), path: PATH[S.view] }),
  entries: (): Entry[] => [...tabs().map((v): Entry => ({ id: v, kind: "action", title: tabWord(v), act: `view:${v}` })),
    ...(hidden() ? [] : shown().flatMap((h): Entry[] => [{ id: h.home, kind: "customer", title: h.place, act: `home:${h.home}` }, ...h.people.map((p): Entry => ({ id: p, kind: "customer", title: name(p), act: `one:${p}` }))]))],
  account: () => sampleAccount(t, "manager", ["manager"], t("hv_place"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

const field = (id: string, label: string, hint: string, o: { whole?: boolean; max?: number } = {}): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><input id="f_${id}" data-field="${id}"${id === "born" ? " data-year" : ""} value="${esc(S.f[id] ?? "")}" placeholder="${esc(hint)}" aria-label="${esc(label)}" maxlength="${o.max ?? 300}"${o.whole ? ' inputmode="numeric"' : ""} autocomplete="off"></label>`;
const choice = (id: string, label: string, all: readonly string[], word: (x: string) => string): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><select id="f_${id}" data-field="${id}">${all.map((x) => `<option value="${esc(x)}"${(S.f[id] ?? all[0]) === x ? " selected" : ""}>${esc(word(x))}</option>`).join("")}</select></label>`;
const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}" data-saves>${esc(word)}</button>`;
const card = (id: string, title: string, body: string): string => `<section class="card" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)}</h3>${body}</section>`;
const line = (a: string, b: string, more = ""): string => `<li class="row"><div><strong>${esc(a)}</strong>${b ? `<span class="sub">${esc(b)}</span>` : ""}</div>${more}</li>`;
const list = (rows: string[], none: string): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="sub">${esc(none)}</p>`);
const notice = (): string => (S.msg ? noticeHtml(t, { level: S.msg.level, text: S.msg.text, ...(S.msg.how ? { how: S.msg.how } : {}), ...(S.msg.field ? { field: S.msg.field } : {}) } as Parameters<typeof noticeHtml>[1]) : "");
const tag = (word: string): string => `<span class="tag">${esc(word)}</span>`;
const pill = (c: "red" | "orange" | "yellow" | "green" | "plain", word: string): string => `<span class="tri${c === "plain" ? "" : ` tri-${c}`}">${c === "red" || c === "orange" ? icon("ui-warning") : c === "green" ? icon("ui-check") : ""}${esc(word)}</span>`;
const whyTags = (w: readonly MedHomeWhy[]): string => w.map((x) => (x === "danger" ? alertTagHtml(t, "urgent", whyWord(x)) : x === "not_arrived" ? alertTagHtml(t, "overdue", whyWord(x)) : pill("plain", whyWord(x)))).join("");
const homeRow = (h: MedHome, w: readonly MedHomeWhy[], more = ""): string => `<li><button class="jb" data-act="home:${esc(h.home)}"><strong>${esc(h.place)}</strong><span>${esc(h.people.map(name).join(", "))}${more ? ` · ${esc(more)}` : ""}</span>${w.length ? `<span class="tags">${whyTags(w)}</span>` : ""}</button></li>`;
function today(): string {
  const l: MedDue[] = hidden() ? [] : H.today(me());
  return `<h2>${esc(t("hv_today"))} <span class="count">${esc(num(l.length))}</span></h2>${notice()}${l.length ? `<ul class="line" data-order="fixed" data-why="safety">${l.map((d) => homeRow(d.home, d.why)).join("")}</ul>` : `<p class="sub">${esc(t("hv_all_done"))}</p>`}`;
}
function homes(): string {
  const l = shown();
  return `<h2>${esc(t("hv_homes"))} <span class="count">${esc(num(l.length))}</span></h2>${notice()}${l.length ? `<ul class="line" data-order="fixed" data-why="time_size">${l.map((h) => homeRow(h, [], lead() ? who(h.worker) : "")).join("")}</ul>` : `<p class="sub">${esc(t("hv_none"))}</p>`}
    ${hidden() || lead() ? "" : card("new", t("hv_add_home"), `${field("place", t("hv_place_label"), t("hv_place_hint"), { max: 120 })}<div class="acts">${btn("addhome", t("hv_add"), true)}</div>`)}`;
}
const ST_PILL = (p: string): string => { const s = H.state(p); return s === "danger" ? alertTagHtml(t, "urgent", t("hv_r_danger")) : s === "sent" ? pill("orange", t("hv_sent")) : s === "said_no" ? pill("orange", t("hv_said_no")) : s === "checked" ? pill("green", t("hv_checked")) : s === "away" ? tag(t("hv_away")) : tag(t("hv_not_checked")); };
function home(): string {
  const h = hidden() ? undefined : H.home(S.id); if (!h || h.gone) return homes();
  const mine = h.worker === me(), due = H.today(h.worker).find((d) => d.home.home === h.home), workers = TEAM.filter((x) => x.role === "community").map((x) => x.id);
  return `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(h.place)}</h2>${notice()}<p class="sub">${esc([h.last ? t("hv_last", { day: day(h.last.at) }) : "", lead() ? who(h.worker) : ""].filter(Boolean).join(" · "))}</p>${due ? `<p class="acts">${whyTags(due.why)}</p>` : ""}
    ${card("people", t("hv_people"), `${mine ? `<p class="sub">${esc(t("hv_ask_first"))}</p>` : ""}${h.people.length ? `<ul class="line" data-order="fixed" data-why="time_size">${h.people.map((p) => `<li><button class="jb" data-act="one:${esc(p)}"><strong>${esc(name(p))}</strong><span class="tags">${ST_PILL(p)}</span></button></li>`).join("")}</ul>` : ""}`)}
    ${mine ? `${card("finish", t("hv_end"), `${btn("finish:seen", t("hv_finish"), true)}<div class="inline">${choice("end", t("hv_not_seen"), ["nobody", "not_wanted", "moved"], (x) => endWord(x as MedHomeEnd))}${btn("finish:", t("hv_save"))}</div>`)}
    ${card("add", t("hv_add_person"), `${S.alike ? noticeHtml(t, { level: "warning", text: t("hv_alike", { name: S.alike }), fix: { label: t("hv_other"), act: "addanyway" } }) : ""}${field("name", t("hv_name"), t("hv_name_hint"), { max: 60 })}${field("born", t("hv_born"), "1994-05-30", { max: 10 })}<div class="acts">${btn("addperson", t("hv_add"), true)}</div>`)}` : ""}
    ${lead() ? card("assign", t("hv_worker"), `<div class="inline">${choice("to", t("hv_worker"), workers, who)}${btn("assign", t("hv_save"))}</div>`) : ""}`;
}
const yesNo = (id: string, q: string): string => `<li class="ask"><p>${esc(q)}</p><div class="acts" data-order="fixed" data-why="safety"><button class="secondary" data-act="says:${id}=1" aria-pressed="${S.says[id] === true}">${esc(t("hv_yes"))}</button><button class="secondary" data-act="says:${id}=0" aria-pressed="${S.says[id] === false}">${esc(t("hv_no"))}</button></div></li>`;
function one(): string {
  const p = S.id, h = hidden() ? undefined : H.homes().find((x) => x.people.includes(M.id(p))); if (!h) return homes();
  const mine = h.worker === me(), st = H.state(p), b = H.born(p), last = M.of(p, "home_check").at(-1), ask = H.signsFor(p), meds = M.rx(p).some((r) => !r.stopped), way = H.onTheWay().find((o) => o.p === M.id(p)), al = M.allergies(p), vac = H.vaccines(p);
  const questions = [...ask.map((x) => signWord(x.id)), ...(meds ? [t("hv_takes")] : [])];
  return `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(name(p))}</h2>${notice()}<p class="acts">${ST_PILL(p)}</p><p class="sub">${esc([h.place, b ? (b.exact ? day(b.at + 720) : M.field(p, "born").value ?? "") : ""].filter(Boolean).join(" · "))}</p>${al.length ? alertNoteHtml(t, { word: "allergy", text: al.join(", ") }) : ""}
    ${mine ? `<div class="acts">${H.child(p) ? "" : `<button class="secondary" data-act="pregnant" aria-pressed="${H.pregnant(p)}">${esc(t("hv_pregnant"))}</button>`}${st === "to_check" ? btn("away", t("hv_away")) : ""}</div>` : ""}
    ${st === "danger" && last ? card("danger", t("hv_r_danger"), `${alertNoteHtml(t, { word: "urgent", text: t("hv_needs_clinic") })}<ul data-order="fixed" data-why="safety">${(last.d.danger as string[]).map((x) => `<li>${esc(signWord(x))}</li>`).join("")}</ul>${mine ? `<div class="inline">${choice("clinic", t("hv_where"), [t("hv_place"), t("hv_lake")], (x) => x)}${btn("send", t("hv_send"), true)}</div><div class="inline">${field("nowhy", t("hv_said_no"), t("hv_no_hint"), { max: 200 })}${btn("saidno", t("hv_save"))}</div>` : ""}`) : ""}
    ${way ? card("way", t("hv_sent"), `<p class="sub">${esc(t("hv_write_number"))}</p><div class="rxlabel"><strong>${esc(way.number)}</strong><span>${esc(day(way.at))}</span></div>`) : ""}
    ${mine && (st === "to_check" || st === "away" || S.again) ? card("ask", t("hv_signs"), `<div class="acts">${readAloudHtml(t, esc, RA, "signs").replace("<button ", '<button class="secondary" ')}</div>${readAloudNote(t, RA, "signs")}<ul data-order="fixed" data-why="safety">${ask.map((x) => yesNo(x.id, signWord(x.id))).join("")}${meds ? yesNo("takes", t("hv_takes")) : ""}</ul><div class="acts">${btn("check", t("hv_save"), true)}</div>`) : mine && st !== "danger" ? `<div class="acts">${btn("again", t("hv_again"))}</div>` : ""}
    ${vac.length ? card("vac", t("hv_vaccines"), `<ul data-order="fixed" data-why="time_size">${vac.map((v) => { const due = H.dueVaccines(p).some((x) => x.vaccine === v.vaccine && x.dose === v.dose); return line(`${vacWord(v.vaccine)} ${num(v.dose)}`, v.done ? "" : v.due <= now() ? day(v.due) : t("hv_next", { day: day(v.due) }), v.done ? pill("green", t("hv_given")) : due && mine && st === "checked" ? btn(`vac:${v.vaccine}`, t("hv_give"), true) : due ? tag(t("hv_r_vaccine")) : ""); }).join("")}</ul>`) : ""}`;
}
const ask = (p: string): string => [...H.signsFor(p).map((x) => signWord(x.id)), ...(M.rx(p).some((r) => !r.stopped) ? [t("hv_takes")] : [])].join("? ");
function box(): string {
  const l = hidden() ? [] : M.stock().filter((b) => b.left > 0);
  return `<h2>${esc(t("hv_box"))}</h2>${notice()}${list(l.map((b) => line(vacWord(b.item), [t("hv_left", { n: num(b.left) }), t("hv_until", { day: day(b.expiry) }), b.batch].join(" · "), b.hold ? pill("orange", t("hv_held")) : "")), t("hv_none"))}${l.some((b) => !b.hold) ? `<div class="acts">${btn("warm", t("hv_warm"))}</div>` : ""}${l.some((b) => b.hold) ? `<p class="sub">${esc(t("hv_warm_how"))}</p>` : ""}`;
}
function team(): string {
  const l = hidden() ? [] : H.team(now() - 30 * HV_DAY), way = hidden() ? [] : H.onTheWay();
  return `<h2>${esc(t("hv_team"))}</h2>${notice()}${l.map((x) => card(`w_${x.worker}`, who(x.worker), `<p class="sub">${esc(`${t("hv_homes")}: ${num(x.homes)} · ${t("hv_seen_month", { n: num(x.visits) })}`)}</p>${x.danger ? `<p class="acts">${alertTagHtml(t, "urgent", t("hv_open_danger", { n: num(x.danger) }))}</p>` : ""}`)).join("")}
    ${hidden() ? "" : card("way", t("hv_sent"), list(way.map((o) => line(name(o.p), `${o.number} · ${day(o.at)}`, `${o.late ? pill("orange", t("hv_r_back")) : ""}${btn(`arrived:${o.id}`, t("hv_arrived"))}`)), t("hv_none")))}`;
}

const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".phone"), screens: [$("#screen")], turn: S.turn, width: 400, sidewaysWidth: 800, shape: { width: 390, height: 844, device: "phone" } }, REFIT);
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
const fresh = (): void => { S.msg = null; S.f = {}; S.says = {}; S.again = false; S.alike = ""; RA.stop(); };
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: HOME[S.view] ? "one" : undefined } : null), state: S, keys: ["view", "id"], draw: () => { fresh(); draw(); }, scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
let LASTV = "";
function draw(): void {
  const el = $("#screen"); if (!el) return;
  if (GATE.open && (!tabs().includes(tabOf(S.view)) || (hidden() && HOME[S.view]))) { S.view = tabs()[0]!; S.id = ""; }
  const at = `${S.view}${S.id}${GATE.open}`, keep = at === LASTV ? el.querySelector(".rbody")?.scrollTop ?? 0 : 0; LASTV = at;
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><strong>${esc(t("hv_title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { const T = tabs(), body = { today, homes, home, one, box, team, tasks: () => TODO.html() }[S.view](), n = hidden() || lead() ? 0 : H.today(me()).length;
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${hardwareLineHtml(t, HW)}${intakeSheetHtml(t, HW)}${body}<p class="sub">${esc(t("hv_sample"))}</p></div><nav class="mtabs" aria-label="${esc(t("hv_title"))}" data-order="fixed" data-why="most_used">${T.map((v) => `<button data-act="view:${v}" aria-current="${tabOf(S.view) === v ? "page" : "false"}">${icon(v === "today" ? "ui-check" : v === "box" ? "ui-lock" : v === "team" ? "ui-user" : v === "tasks" ? "ui-bell" : "ui-doc")}<span>${esc(tabWord(v))}${v === "today" && n ? ` · ${esc(num(n))}` : ""}</span></button>`).join("")}</nav>${DSH.overlay()}`; }
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  wireNotices(el); if (GATE.open) pageWaiting(WAIT, S, el, t, draw);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
function toTop(): void { const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; }
function back(): void { fresh(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = tabOf(S.view); S.id = ""; draw(); } }
const need = (k: string, text = t("hv_need"), how = t("hv_need_how")): void => { S.msg = { level: "error", text, how, field: `f_${k}` }; };
const fail = (text: string, how: string): void => { S.msg = { level: "error", text, how }; };
const done = (...k: string[]): void => { for (const x of k) delete S.f[x]; S.msg = { level: "success", text: t("hv_saved") }; };
/** Every refusal of the engine, in words and with what to do next. */
function refused(why: string, left: readonly string[] = []): void {
  if (why === "not_finished") fail(t("hv_not_finished"), left.map(name).join(", ")); else if (why === "nobody_yet") fail(t("hv_not_finished"), t("hv_add_person")); else if (why === "danger_first") fail(t("hv_danger_first"), t("hv_send")); else if (why === "check_first") fail(t("hv_not_checked"), t("hv_signs"));
  else if (why === "not_enough") fail(t("hv_not_enough"), t("hv_box")); else if (why === "too_soon") fail(t("hv_too_soon"), t("hv_ask")); else if (why === "warning") fail(t("hv_allergic", { list: M.allergies(S.id).join(", ") }), t("hv_ask")); else fail(t("hv_changed"), t("hv_open_again"));
}
function addPerson(anyway: boolean): void {
  const n = (S.f["name"] ?? "").trim(), b = plain(S.f["born"] ?? "").trim(); if (!n) { need("name"); return; } if (!H.bornOk(b)) { S.alike = ""; need("born", t("hv_born_how")); return; } const same = H.alike(n, b, NAMES)[0]; if (same && !anyway) { S.alike = name(same); S.msg = null; return; }
  const r = H.addPerson(me(), S.id, `vault-${M.patients().length + 1}`, b); if (r.ok) { NAMES[r.p] = n; S.alike = ""; done("name", "born"); } else refused(r.why);
}
function act(a: string): void {
  if (a.startsWith("emk:")) { const [, k, v] = a.split(":"); if (k === "intake") HW.open(v!, "file"); else if (k === "paper") HW.open(v!, "paper"); else if (k === "fisample") HW.sample(v === "program" ? "program" : "good"); else if (k === "fisend") HW.send(S.online); else if (k === "ficlose") HW.close(); draw(); return; }
  if (GATE.act(a)) { if (!GATE.open) { fresh(); S.id = ""; S.view = "today"; HW.close(); } draw(); return; }
  if (!GATE.open || (hidden() && !a.startsWith("view:"))) { draw(); return; }
  if (TODO.act(a)) return;
  if (a === "ra:signs") { RA.press("signs", ask(S.id), S.lang); return; }
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), u = me(), f = (x: string): string => (S.f[x] ?? "").trim();
  const go = (r: { ok: boolean; why?: string; left?: string[] }, ...clear: string[]): boolean => { if (r.ok) done(...clear); else refused(r.why ?? "", r.left); toTop(); return r.ok; };
  if (k === "back") { back(); return; }
  if (k === "view") { fresh(); S.view = v as View; S.id = ""; }
  else if (k === "home") { fresh(); S.view = "home"; S.id = v; }
  else if (k === "one") { fresh(); S.view = "one"; S.id = v; }
  else if (k === "addhome") { if (!f("place")) need("place"); else { const r = H.addHome(u, f("place")); if (go(r, "place") && r.ok) { S.view = "home"; S.id = r.home; } } }
  else if (k === "addperson") addPerson(false);
  else if (k === "addanyway") addPerson(true);
  else if (k === "assign") { if (go(H.assign(u, S.id, f("to") || TEAM.find((x) => x.role === "community")!.id))) delete S.f["to"]; }
  else if (k === "finish") { const end = (v || f("end") || "nobody") as MedHomeEnd; if (go(H.finish(u, S.id, end), "end")) { S.view = "today"; S.id = ""; } }
  else if (k === "pregnant") go(H.setPregnant(u, S.id, !H.pregnant(S.id)));
  else if (k === "away") go(H.away(u, S.id));
  else if (k === "again") { S.again = true; S.says = {}; S.msg = null; }
  else if (k === "says") { const [id = "", y] = v.split("="); S.says[id] = y === "1"; S.msg = null; }
  else if (k === "check") { const meds = M.rx(S.id).some((r) => !r.stopped); if (H.signsFor(S.id).some((x) => S.says[x.id] === undefined) || (meds && S.says["takes"] === undefined)) { fail(t("hv_ask_all"), `${t("hv_yes")} / ${t("hv_no")}`); toTop(); } else if (go(H.check(u, S.id, S.says, meds ? S.says["takes"] : undefined))) { S.says = {}; S.again = false; if (H.state(S.id) === "danger") S.msg = null; } }
  else if (k === "send") go(H.send(u, S.id, f("clinic") || t("hv_place")), "clinic");
  else if (k === "saidno") { if (!f("nowhy")) need("nowhy"); else go(H.saidNo(u, S.id, f("nowhy")), "nowhy"); }
  else if (k === "vac") go(H.vaccinate(u, S.id, v));
  else if (k === "warm") go(H.tooWarm(u));
  else if (k === "arrived") go(H.arrived(u, v));
  tell(); draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwarePanelHtml(t, HW);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "today", "homes", "home", "person", "danger", "sent_to_clinic", "cool_box", "team", "for_you"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); fresh(); S.view = "today"; S.id = ""; draw(); return; }
    GATE.goAfterPin(() => { if (k === "for_you") S.online = true; seed(); fresh(); const p = (n: string): string => Object.entries(NAMES).find(([, x]) => x === n)![0]; S.id = ""; S.view = k === "homes" ? "homes" : k === "cool_box" ? "box" : k === "team" ? "team" : k === "for_you" ? "tasks" : "today";
      if (k === "home") { S.view = "home"; S.id = H.homes("ada").find((h) => h.people.includes(p("Alma")))!.home; } if (k === "person" || k === "danger" || k === "sent_to_clinic") { S.view = "one"; S.id = p(k === "person" ? "Omar" : "Sam"); }
      if (k === "danger" || k === "sent_to_clinic") { H.check("ada", S.id, { wake: true, breath: false, feed: true, fits: false }); if (k !== "danger") H.send("ada", S.id, t("hv_place")); }
      tell(); draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; if (e.type === "input" && DSH.input(el)) return; const k = el.dataset?.["field"]; if (k) S.f[k] = e.type === "input" && el.tagName === "INPUT" ? el.value.slice(0, 300) : el.value; };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (c.dataset["kit"]?.startsWith("hw:")) { HW.set(c.dataset["kit"].slice(3), c.value); draw(); return; } if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); TODO.tick(Date.now()); const el = document.getElementById("log"); if (el && S.ticks % 3 === 0) el.innerHTML = LOG.html(esc, chip, t("no_events")); if (GATE.tick()) draw(); }, 400);
  new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  REFIT = fitRig($("#rig"), 400); turnNow();
}
main(); startTrail();
watchNames(document.body, () => t);
