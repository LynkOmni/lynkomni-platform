/** LynkMotion Air flight operations (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.flight_ops): the
 *  desk that watches every flight, in a browser on a LynkPC. The flights that need someone come first: late, silent, or held back by the
 *  records, each with what to do next. The real engine is ts/src/airlive.ts LiveAir. A late flight is raised even when the aircraft is
 *  silent; a new time needs a reason and is never later than the fuel lasts; a serious fault keeps a flight from being started here, and
 *  the rest needs the operator's reason. LynkOmni never calls a rescue service by itself: the screen says when people must, and keeps who
 *  called and when. Where an aircraft was last seen is shown only here and is never in an event; a person a flight is shared with sees
 *  its progress, never a place. Sample data only. */
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { ScreenTrail, wireBrowserBar } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { turnFixedHtml } from "../../../ts/src/devicenote.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, plain, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { feelFor } from "../../../ts/src/notify.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { deliverOutput, outputsHtml, screenDoc } from "../../../ts/src/outputs.js";
import type { OutputKind } from "../../../ts/src/outputs.js";
import { FLIGHTS } from "../../../ts/src/flights.generated.js";
import { LiveAir } from "../../../ts/src/airlive.js";
import type { AvBlock, AvFlight } from "../../../ts/src/airlive.js";
import { locSilence } from "../../../ts/src/location.js";
import type { LocKept, LocPlace } from "../../../ts/src/location.js";

declare const DATA: Build & { brand: { body: string } };
type View = "flights" | "pilots" | "plan" | "report";
const VIEWS: readonly View[] = ["flights", "pilots", "plan", "report"];
const S: PanelState & { view: View; pick: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "flights", pick: "", ticks: 0 };
const BLANK = { minutes: "", why: "", reason: "", who: "", ref: "", craft: "", pilot: "", from: "", to: "", leave: "2", within: "3", fuel: "5", souls: "2", with: "", hours: "6", msg: "", at: "", ask: "" };
const F = { ...BLANK };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every step is theirs. 8642 is the sample duress
 *  PIN: the screen looks the same but shows no flight, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "op1", name: "Rose", role: "staff", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-flight-ops", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); }, onLock: () => { clear(); TRAIL?.clear("staff_lock"); } });

// ---- the real engine, with sample aircraft
const M = 60, H = 3_600, D = 86_400;
const PEOPLE = [{ id: "op1", role: "ops" }, { id: "m1", role: "manager" }, { id: "o1", role: "owner" }, { id: "pil", role: "pilot" }, { id: "pi2", role: "pilot" }, { id: "eng", role: "engineer" }];
const NAME: Record<string, string> = { ...Object.fromEntries(STAFF.staff.map((p) => [p.person, p.name])), pil: "Paul", pi2: "Marie", eng: "David" };
let AGO = 0; const now = (): number => Math.floor(Date.now() / 1000), then = (): number => now() - AGO;
const me = (): string => GATE.me()?.person ?? "";
const boss = (): boolean => me() === "m1" || me() === "o1";
let E = new LiveAir(PEOPLE, then), RANG = "";
/** What the cloud holds of an aircraft: one position a minute, flying east at about 50 metres a second, or gone quiet. */
const TRACK = new Map<string, { from: number; quiet: boolean }>();
function kept(craft: string): LocKept[] {
  const tr = TRACK.get(craft); if (!tr) return [];
  const out: LocKept[] = [], end = then();
  for (let k = tr.from; k <= end; k += 60) { if (tr.quiet && k > end - 2_700) break; out.push({ device: craft, seq: out.length + 1, t: k, lat: 0, lon: (k - tr.from) * 450, acc_m: 8, state: "ok" }); }
  return out;
}
const last = (f: AvFlight): { t: number; place: LocPlace } | null => { const p = kept(f.craft).filter((x) => x.t >= (f.off ?? 0)).at(-1); return p ? { t: p.t, place: [p.lat, p.lon] } : null; };
const quiet = (f: AvFlight): boolean => f.state === "airborne" && locSilence(last(f)?.t ?? f.off!, 60, then()) !== "reporting";
const clear = (): void => { Object.assign(F, BLANK); };
const iso = (s: number): string => new Date(s * 1000).toISOString().slice(0, 10);
function seed(k = ""): void {
  AGO = 0; clear(); TRACK.clear(); RANG = ""; E = new LiveAir(PEOPLE, then);
  const n0 = now(), a = t("fop_field", { n: 1 }), b = t("fop_field", { n: 2 }), craft = (n: number, h: number, l: number): string => E.addCraft({ name: String(n), kind: "aircraft", airframe_s: h * H, landings: l, engines: [402 * H], needs: ["medical"], by: "o1" }).id!;
  const [c1, c2, c3] = [craft(1, 1_204, 1_890), craft(2, 3_377, 5_120), craft(3, 812, 1_044)] as [string, string, string];
  E.addCertificate("pil", "medical", iso(n0 + 140 * D), "m1"); E.addCertificate("pi2", "medical", iso(n0 + (k === "needs_reason" || k === "pilots" ? -2 : 21) * D), "m1");
  E.setDutyRule({ flight_s: 8 * H, duty_s: 13 * H, rest_s: 10 * H, source: "sample", by: "o1" });
  for (const c of [c1, c2, c3]) E.addInspection({ craft: c, name: "1", measure: "airframe_seconds", every: (c === c2 ? 4 : 50) * H, by: "m1" });
  const plan0 = (c: string, ref: string, pilot: string, leave: number, deadline: number, souls: number, from = a, to = b): string => E.plan({ craft: c, ref, pilot, from, to, leave, deadline, endurance_s: 4 * H, souls, by: "m1" }).id!;
  for (let i = 4; i > 0; i--) {   // earlier flights: their logs, and the arrival time worked out from the organisation's own flights
    const off = n0 - i * D - 5 * H, air = 68 * M + i * M, c = i % 2 ? c1 : c2; AGO = i * D; const id = plan0(c, `A-${20 - i}`, i % 2 ? "pil" : "pi2", off, off + 2 * H, 3);
    E.start(id, off, "m1", "x"); E.land(id, off + air, "m1");
    if (i > 1) { E.writeLog(id, { off_stand: off - 6 * M, take_off: off, landing: off + air, on_stand: off + air + 5 * M, landings: 1, night_s: 0 }, "m1"); if (i > 2) E.confirmLog(id, E.flight(id)!.pilot); }
  }
  AGO = 0;
  const fly = (c: string, ref: string, pilot: string, ago: number, deadline: number, hush: boolean): string => { AGO = 4 * H; const id = plan0(c, ref, pilot, n0 - ago, deadline, 3); AGO = 0; E.start(id, n0 - ago, "m1", "x"); TRACK.set(c, { from: n0 - ago, quiet: hush }); return id; };
  fly(c1, "A-20", "pil", 40 * M, n0 + 80 * M, false);
  const late = k === "late" ? 10 * M : k === "contacts" ? 35 * M : ["rescue", "ask_rescue", "who", "handed"].includes(k) ? 70 * M : 0;
  const two = fly(c2, "A-21", "pi2", 2 * H + 30 * M, late ? n0 - late : n0 + 45 * M, ["silent", "contacts", "rescue", "handed"].includes(k));
  if (k === "handed") { E.called(two, t("fop_who_hint"), "op1"); E.handToRescue(two, "op1"); }
  AGO = 2 * D; const tyre = E.defect(c3, t("fop_fault"), k === "grounded", "pil").id!; AGO = 0; if (k !== "grounded" && k !== "report") { E.fix(tyre, "x", "eng"); E.release(tyre, "m1"); }
  plan0(c3, "A-22", k === "needs_reason" ? "pi2" : "pil", n0 + 5 * H, n0 + 7 * H, 2, b, a);
  if (k === "shared") E.share(E.flights.find((f) => f.ref === "A-20")!.id, ["Grace"], n0 + 6 * H, "m1");
  const ref = ["grounded", "needs_reason", "planned"].includes(k) ? "A-22" : late || k === "silent" ? "A-21" : "A-20"; S.pick = E.flights.find((f) => f.ref === ref)!.id;
}
const clock = (s: number): string => C.clock(s * 1000);
const day = (s: number): string => new Intl.DateTimeFormat(C.locale(), { weekday: "short", day: "numeric", month: "short", timeZone: C.pack().tz }).format(new Date(s * 1000));
const num = (n: number): string => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: 1 }).format(n);
/** Hours and minutes as pilots write them, 1:25. */
const hm = (s: number): string => `${num(Math.floor(s / H))}:${new Intl.NumberFormat(C.locale(), { minimumIntegerDigits: 2 }).format(Math.floor((s % H) / M))}`;
/** A position the way a radio operator reads it out: degrees and minutes, always left to right. */
const spot = (p: LocPlace): string => `<bdi dir="ltr">${([[p[0], "N", "S"], [p[1], "E", "W"]] as const).map(([v, a, b]) => { const u = Math.abs(v), g = Math.floor(u / 1_000_000); return `${g}° ${(((u - g * 1_000_000) * 60) / 1_000_000).toFixed(3)}′ ${v < 0 ? b : a}`; }).join("  ")}</bdi>`;
const PATH = "/motion/air/operations";
const craftName = (id: string): string => t("fop_craft", { n: E.craft(id)?.name ?? "" });

// ---- what each flight needs, most urgent first
type Need = "handed" | "rescue" | "contacts" | "late" | "silent" | "held";
const URGENCY: readonly Need[] = ["handed", "rescue", "contacts", "late", "silent", "held"];
function needs(f: AvFlight): Need[] {
  if (f.state === "handed_to_rescue") return ["handed"];
  if (f.state === "planned") return E.before(f.id).length ? ["held"] : [];
  if (f.state !== "airborne") return [];
  const late = then() - f.deadline, st = FLIGHTS.flight.late_steps_s, out: Need[] = late >= st[2]! ? ["rescue"] : late >= st[1]! ? ["contacts"] : late >= st[0]! ? ["late"] : [];
  if (quiet(f)) out.push("silent");
  return out;
}
const needWord = (n: Need): string => t(n === "handed" ? "fop_handed" : n === "silent" ? "fop_n_silent" : n === "held" ? "fop_n_held" : "fop_n_late");
const stateWord = (f: AvFlight): string => t(f.state === "planned" ? "fop_planned" : f.state === "airborne" ? "fop_flying" : f.state === "handed_to_rescue" ? "fop_handed" : "fop_landed");
const open = (): AvFlight[] => E.flights.filter((f) => f.state === "planned" || f.state === "airborne" || f.state === "handed_to_rescue").map((f, i) => ({ f, i, r: Math.min(...needs(f).map((n) => URGENCY.indexOf(n)), URGENCY.length + (f.state === "planned" ? 1 : 0)) })).sort((x, y) => x.r - y.r || x.i - y.i).map((x) => x.f);

/** The tone of the shared critical alert (ts/src/notify.ts) when a flight first needs someone badly. Everything is also in words. */
function ring(): void {
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return;
    const ac = new AC(), out = ac.createGain(); out.gain.value = EMULATOR_REGISTER.sounds.volume_gain[KIT.now().volume] ?? 0.06; out.connect(ac.destination);
    let at = ac.currentTime;
    for (const [f, ms] of feelFor("critical", { quiet: false, silent: false, lowData: false }).tones) { if (f) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(out); o.start(at); o.stop(at + ms / 1000); } at += ms / 1000; }
    window.setTimeout(() => { void ac.close(); }, (at - ac.currentTime) * 1000 + 200);
  } catch { /* no sound on this device */ }
}
function look(): void {
  E.overdue();   // the cloud's own watch: each step is told once
  const bad = open().map((f) => { const n = needs(f)[0]; return n && n !== "handed" && n !== "held" ? `${f.id}.${n}` : ""; }).filter(Boolean).join();
  if (bad && bad !== RANG) ring();
  RANG = bad;
}

// ---- the shell parts on this device (41 B)
const tab = (v: View): string => t(v === "flights" ? "fop_flights" : v === "pilots" ? "fop_pilots" : v === "plan" ? "fop_plan" : "fop_reports");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("sample_shop"), path: PATH }),
  entries: (): Entry[] => (GATE.limited ? [] : VIEWS.map((v): Entry => ({ id: v, kind: "action", title: tab(v), act: `view:${v}` }))),
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const field = (id: string, label: string, val: string, hint: string, extra = ""): string => `<label class="field" for="${id}"><span>${esc(label)}</span><input id="${id}" data-field="${id}" value="${esc(val)}" placeholder="${esc(hint)}" autocomplete="off"${extra}></label>`;
const err = (at: string, how: string): string => (F.msg && F.at === at ? noticeHtml(t, { level: "error", text: F.msg, field: at, how }) : "");
const card = (id: string, title: string, body: string, cls = ""): string => `<section class="card${cls}" aria-labelledby="${id}"><h3 id="${id}">${esc(title)}</h3>${body}</section>`;
const NUMBERS = ' inputmode="numeric"';
const sure = (word: string, a: string): string => `<div role="alertdialog" aria-labelledby="aSure"><h3 id="aSure">${esc(word)}</h3><div class="acts"><button class="primary" data-act="${a}:yes">${esc(t("ppl_sv_yes"))}</button><button class="secondary" data-act="${a}:no">${esc(t("ppl_sv_no"))}</button></div></div>`;

function listPane(): string {
  const all = open(), asking = all.filter((f) => needs(f).length).length;
  return `<div class="pane"><h2>${esc(t("fop_flights"))}</h2><p aria-live="polite"><strong>${esc(asking ? t("fop_asking", { n: num(asking) }) : t("fop_calm"))}</strong></p>${all.map((f) => {
    const n = needs(f), hot = n.length > 0 && URGENCY.indexOf(n[0]!) <= 4;
    return `<button class="boat${hot ? " urgent" : ""}" data-act="pick:${f.id}" aria-pressed="${f.id === S.pick}"><strong>${esc(f.ref)} · ${esc(craftName(f.craft))}</strong><span>${n.length ? `${icon("ui-warning")} <strong>${esc(n.map(needWord).join(" · "))}</strong>` : esc(stateWord(f))}</span></button>`;
  }).join("")}</div>`;
}
/** Who was called and what they said, so the next person on shift sees it. */
function called(f: AvFlight): string {
  return `${E.calls.filter((c) => c.flight === f.id).slice(-5).reverse().map((l) => `<p>${esc(clock(l.t))} · ${esc(NAME[l.by] ?? "")}: ${esc(l.note)}</p>`).join("")}${err("who", t("fd_type_again"))}${field("who", t("fop_who"), F.who, t("fop_who_hint"))}<div class="acts"><button class="primary" data-act="called">${esc(t("fop_keep"))}</button></div>`;
}
function alarmCard(f: AvFlight): string {
  const n = needs(f), step = (["rescue", "contacts", "late"] as const).find((x) => n.includes(x)), hush = n.includes("silent"), handed = f.state === "handed_to_rescue"; if (!step && !hush && !handed) return "";
  const seen = last(f), what = step === "rescue" ? t("fop_do_rescue") : step === "contacts" ? t("fop_do_contacts") : t("fop_do_late");
  const hand = handed || !step ? "" : F.ask === "hand" ? sure(`${t("fop_handed")}: ${f.ref}`, "hand") : `<div class="acts"><button class="secondary" data-act="hand:ask">${esc(t("fop_handed"))}</button></div>`;
  return card("lT", handed ? t("fop_handed") : step ? t("fop_late", { time: clock(f.deadline), n: num(Math.floor((then() - f.deadline) / M)) }) : t("fop_n_silent"), `${handed ? "" : alertNoteHtml(t, { word: step ? "urgent" : "please_check", text: what })}${then() > f.off! + f.endurance_s ? `<p><strong>${esc(t("fop_fuel_out"))}</strong></p>` : ""}${seen && (hush || handed) ? `<p>${esc(t("fop_seen", { time: clock(seen.t) }))}</p><p>${esc(t("fop_last_spot"))}: <strong>${spot(seen.place)}</strong></p>` : ""}${called(f)}${hand}`, step || handed ? " mob" : "");
}
const blockWord = (b: AvBlock): string => t(b === "grounding_defect" ? "fop_b_grounded" : b === "inspection_due" ? "fop_b_inspection" : b === "certificate_expired" ? "fop_b_expired" : b === "certificate_missing" ? "fop_b_missing" : "fop_b_duty");
/** What stands against leaving; the operator's reason lets it go, except past a serious fault. */
function beforeCard(f: AvFlight): string {
  const blocks = E.before(f.id), go = blocks.includes("grounding_defect") ? "" : `${blocks.length ? `${err("reason", t("fop_reason_hint"))}${field("reason", t("fop_reason"), F.reason, t("fop_reason_hint"))}` : ""}<div class="acts"><button class="primary" data-act="start">${esc(t("fop_up"))}</button></div>`;
  return card("bT", t("fop_before"), `${blocks.map((b) => alertNoteHtml(t, { word: "please_check", text: blockWord(b) })).join("") || `<p>${esc(t("fop_b_none"))}</p>`}${go}${F.ask === "cancel" ? sure(`${t("fop_cancel")}: ${f.ref}`, "cancel") : `<div class="acts"><button class="secondary" data-act="cancel:ask">${esc(t("fop_cancel"))}</button></div>`}`);
}
function moreCard(f: AvFlight): string {
  const was = f.deadlines.at(-1);
  return card("xT", t("fop_more"), `<p>${esc(t("fop_new_rule"))}</p>${err("minutes", t("fop_whole"))}<div class="pair">${field("minutes", t("fop_minutes"), F.minutes, "30", NUMBERS)}${field("why", t("fop_reason"), F.why, t("fop_why_hint"))}</div>${err("why", t("fop_why_hint"))}<div class="acts"><button class="secondary" data-act="extend">${esc(t("fop_more"))}</button></div>${was ? `<p class="sub">${esc(NAME[was.by] ?? "")}: ${esc(was.reason)}</p>` : ""}`);
}
function shareCard(f: AvFlight): string {
  const sh = E.shares.find((x) => x.flight === f.id && x.stopped === null && x.until > then());
  return card("sT", t("fop_share"), `<p>${esc(t("fop_share_rule"))}</p>${sh ? `<p><strong>${esc(t("fop_share_on", { who: sh.to.join(", "), time: clock(sh.until) }))}</strong></p><div class="acts"><button class="secondary" data-act="unshare:${sh.id}">${esc(t("fop_share_stop"))}</button></div>` : `${err("with", t("fop_share_how"))}<div class="pair">${field("with", t("fop_share_who"), F.with, "Grace")}${field("hours", t("fop_share_for"), F.hours, "6", NUMBERS)}</div><div class="acts"><button class="secondary" data-act="share">${esc(t("fop_share"))}</button></div>`}`);
}
function flightPane(): string {
  const f = E.flight(S.pick); if (!f) return `<div class="pane"><p class="sub">${esc(t("fop_none"))}</p></div>`;
  const a = E.arrival(f.id), up = f.state === "airborne", planned = f.state === "planned";
  const facts = [...(planned ? [t("fop_leaves", { day: day(f.leave), time: clock(f.leave) })] : []), t("fop_land_by", { time: clock(f.deadline) }), ...(a && up && a.at > then() && then() <= f.deadline ? [t("fop_eta", { time: clock(a.at) })] : []), t("fop_fuel", { time: clock((f.off ?? f.leave) + f.endurance_s) }), t("fop_souls", { n: num(f.souls) }), `${t("fop_pilot")}: ${NAME[f.pilot] ?? ""}`];
  const land = planned ? "" : `<div class="acts"><button class="secondary" data-act="land">${esc(t("fop_down"))}</button></div>`;
  return `<div class="pane"><h2>${esc(t("fop_flight", { ref: f.ref }))}</h2>${alarmCard(f)}${card("fT", stateWord(f), `<p>${esc(craftName(f.craft))} · ${esc(t("fop_way", { a: f.from, b: f.to }))}</p><ul class="facts">${facts.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${land}`)}${planned ? beforeCard(f) : ""}${up ? moreCard(f) : ""}${boss() && (planned || up) ? shareCard(f) : ""}</div>`;
}
function pilotsView(): string {
  const today = iso(then()), row = (p: string): string => {
    const c = E.certificates.filter((x) => x.person === p).sort((a, b) => (a.ends < b.ends ? 1 : -1))[0], left = c ? Math.round((Date.parse(c.ends) - Date.parse(today)) / 86_400_000) : 0, next = E.flights.find((f) => f.pilot === p && f.state === "planned"), over = E.dutyCheck(p, next?.leave ?? then(), next?.deadline ?? then() + 2 * H, next?.id ?? ""), b = E.logbook(p);
    const cert = !c ? t("fop_b_missing") : left < 0 ? t("fop_b_expired") : t("fop_c_ok", { day: new Intl.DateTimeFormat(C.locale(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(c.ends)) });
    return card(`p_${p}`, NAME[p] ?? "", `${!c || left < 0 ? alertNoteHtml(t, { word: "please_check", text: cert }) : left <= FLIGHTS.certificates.remind_days[0]! ? noticeHtml(t, { level: "info", text: cert }) : `<p>${esc(cert)}</p>`}${over?.length ? alertNoteHtml(t, { word: "please_check", text: t("fop_b_duty") }) : `<p>${esc(t("fop_r_ok"))}</p>`}<p>${esc(t("fop_air", { n: hm(b.air_s) }))}</p><p>${esc(t("fop_landings"))}: ${esc(num(b.landings))}</p>${next ? `<p>${esc(t("fop_flight", { ref: next.ref }))} · ${esc(t("fop_leaves", { day: day(next.leave), time: clock(next.leave) }))}</p>` : ""}`);
  };
  return `<h2>${esc(t("fop_pilots"))}</h2><div class="two">${PEOPLE.filter((p) => p.role === "pilot").map((p) => row(p.id)).join("")}</div>`;
}
function planView(): string {
  const sel = (id: "craft" | "pilot", label: string, items: [string, string][]): string => { if (!F[id]) F[id] = items[0]?.[0] ?? ""; return `<label class="field" for="${id}"><span>${esc(label)}</span><select id="${id}" data-field="${id}" data-order="alpha">${items.map(([v, w]) => `<option value="${esc(v)}"${F[id] === v ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`; };
  return `<h2>${esc(t("fop_plan"))}</h2><section class="card" aria-label="${esc(t("fop_plan"))}">${err("ref", t("fop_ref_how"))}${err("from", t("fd_type_again"))}${err("leave", t("fop_whole"))}<div class="pair">${field("ref", t("fop_ref"), F.ref, "A-23")}${sel("craft", t("fop_t_craft"), E.crafts.map((c) => [c.id, craftName(c.id)]))}${sel("pilot", t("fop_pilot"), PEOPLE.filter((p) => p.role === "pilot").map((p) => [p.id, NAME[p.id]!]))}${field("from", t("fop_from"), F.from, t("fop_field", { n: 1 }))}${field("to", t("fop_to"), F.to, t("fop_field", { n: 2 }))}${field("souls", t("fop_aboard"), F.souls, "2", NUMBERS)}${field("leave", t("fop_in_hours"), F.leave, "2", NUMBERS)}${field("within", t("fop_within"), F.within, "3", NUMBERS)}${field("fuel", t("fop_fuel_h"), F.fuel, "5", NUMBERS)}</div><div class="acts"><button class="primary" data-act="plan">${esc(t("save"))}</button></div></section>`;
}
function reportView(): string {
  const done = E.flights.filter((f) => f.state === "landed").slice().sort((a, b) => b.down! - a.down!), dash = "–";
  const th = (text: number, ...k: string[]): string => `<thead><tr>${k.map((x, i) => `<th scope="col"${i < text ? "" : ' class="of-num"'}>${esc(t(x))}</th>`).join("")}</tr></thead>`, td = (x: string, label: string, cls = ""): string => `<td data-label="${esc(t(label))}"${cls ? ` class="${cls}"` : ""}>${esc(x)}</td>`;
  const logs = `<div class="of-table-wrap"><table class="of-table">${th(5, "fop_t_flight", "fop_t_craft", "fop_pilot", "fop_landed", "fop_t_log", "fop_t_air", "fop_t_block", "fop_landings")}<tbody>${done.map((f) => { const l = E.current(f.id); return `<tr>${td(f.ref, "fop_t_flight")}${td(craftName(f.craft), "fop_t_craft")}${td(NAME[f.pilot] ?? "", "fop_pilot")}${td(`${day(f.down!)}, ${clock(f.down!)}`, "fop_landed")}${td(t(!l ? "fop_l_none" : l.confirmed ? "fop_l_ok" : "fop_l_wait"), "fop_t_log")}${td(l ? hm(l.air_s) : dash, "fop_t_air", "of-num")}${td(l ? hm(l.block_s) : dash, "fop_t_block", "of-num")}${td(l ? num(l.landings) : dash, "fop_landings", "of-num")}</tr>`; }).join("")}</tbody></table></div>`;
  const crafts = `<h3>${esc(t("fop_craft_all"))}</h3><div class="of-table-wrap"><table class="of-table">${th(1, "fop_t_craft", "fop_t_air", "fop_landings", "fop_t_next", "fop_t_open")}<tbody>${E.crafts.map((c) => { const h = E.hours(c.id), d = E.due(c.id)[0]; return `<tr>${td(craftName(c.id), "fop_t_craft")}${td(hm(h.airframe_s), "fop_t_air", "of-num")}${td(num(h.landings), "fop_landings", "of-num")}${td(d ? hm(Math.max(0, d.left)) : dash, "fop_t_next", "of-num")}${td(num(E.defects.filter((x) => x.craft === c.id && !x.released_by).length), "fop_t_open", "of-num")}</tr>`; }).join("")}</tbody></table></div>`;
  return `<h2>${esc(t("fop_reports"))}</h2><section class="card" aria-labelledby="rT"><h3 id="rT">${esc(t("fop_landed_all"))}</h3>${logs}${crafts}${outputsHtml((x) => t(x), esc, "fop:out")}</section>`;
}
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.flight_ops", "Flight operations", { short_side: 800, touch: true, keys: true, speaker: true }, "windows"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
const DM = new DeviceMode(DEVICES, "computer", "non_touch");   // a computer: mouse and keyboard, or a touch screen

// ---- Back and Forward (NAVIGATION UPDATE 102): the browser bar, the keys and the mouse's buttons; Lock clears the trail
const place = (): string => `${PATH}${S.view === "flights" ? "" : `?view=${S.view}`}`;
type Place = { view: View; pick: string };
let TRAIL: ScreenTrail<Place> | null = null, BAR: (() => void) | null = null;
const navButtons = (): string => `<span class="navbtns">${(["back", "forward", "reload"] as const).map((w) => `<button type="button" class="navb${w === "forward" ? " fwd" : ""}" id="${w === "back" ? "hBack" : w === "forward" ? "hFwd" : "hReload"}" data-hist="${w}" aria-label="${esc(t(`key_${w}`))}" title="${esc(t(`key_${w}`))}"${w === "back" && !TRAIL?.canBack() ? " disabled" : w === "forward" && !TRAIL?.canForward() ? " disabled" : ""}>${icon(w === "reload" ? "ui-sync" : "ui-arrow-left")}</button>`).join("")}</span>`;
function startTrail(): void {
  TRAIL = new ScreenTrail<Place>(HISTORY_RULES, {
    address: () => (GATE.open ? `${place()}${S.view === "flights" ? `?flight=${S.pick}` : ""}` : ""),
    snapshot: () => ({ view: S.view, pick: S.pick }), restore: (c) => { Object.assign(S, c); F.msg = ""; draw(); },
    view: () => ({ scroll: document.querySelector<HTMLElement>("#screen .rbody")?.scrollTop ?? 0 }),
  }, { device: "computer", keys: true });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  BAR();
}
function draw(): void {
  if (!E.crafts.length) return;
  const el = $("#screen"), keep = el.querySelector<HTMLElement>(".rbody")?.scrollTop ?? 0;
  DM.apply(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const bar = `<div class="bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${navButtons()}<span class="url">${icon("ui-lock")}<span>app.lynkomni.com${esc(place())}</span></span></div>`;
  const top = (x: string): string => `${bar}<header class="shead"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("title"))}</strong>${x}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    const tabs = GATE.limited ? "" : `<div class="tabs" role="group" data-order="fixed" data-why="most_used">${VIEWS.map((v) => `<button class="secondary" data-act="view:${v}"${S.view === v ? ' aria-current="page"' : ""}>${esc(tab(v))}</button>`).join("")}</div>`;
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${GATE.limited ? `<p class="sub">${esc(t("fop_none"))}</p>` : `${S.online ? "" : noticeHtml(t, { level: "warning", text: t("fop_offline") })}${tabs}${S.view === "pilots" ? pilotsView() : S.view === "plan" ? planView() : S.view === "report" ? reportView() : `<div class="split">${listPane()}${flightPane()}</div>`}`}<p class="sub">${esc(t("fop_rule"))}</p></div>${DSH.overlay()}`; }
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  KW.after(el); wireNotices(el);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
  BAR?.();
}
const top0 = (): void => { const b = document.querySelector<HTMLElement>("#screen .rbody"); if (b) b.scrollTop = 0; };
const warn0 = (at: string, msg: string): void => { F.at = at; F.msg = msg; };
const wholeOf = (x: string): number => (/^\d{1,3}$/.test(x.trim()) ? Number(x.trim()) : 0);
function extend(f: AvFlight): void {
  const n = wholeOf(F.minutes); if (!n) { warn0("minutes", t("fop_minutes")); return; }
  const r = E.extend(f.id, Math.max(then(), f.deadline) + n * M, F.why, me());
  if (!r.ok) { if (r.why === "beyond_fuel") warn0("minutes", t("fop_no_fuel")); else warn0("why", t("fop_reason")); return; }
  clear();
}
function plan(): void {
  const l = wholeOf(F.leave), w = wholeOf(F.within), u = wholeOf(F.fuel), p = wholeOf(F.souls), leave = then() + l * H;
  if (!F.ref.trim()) { warn0("ref", t("fop_ref")); return; }
  if (!F.from.trim() || !F.to.trim()) { warn0("from", t(F.from.trim() ? "fop_to" : "fop_from")); return; }
  if (!l || !w || !u || !p) { warn0("leave", t(!l ? "fop_in_hours" : !w ? "fop_within" : !u ? "fop_fuel_h" : "fop_aboard")); return; }
  const r = E.plan({ craft: F.craft, ref: F.ref, pilot: F.pilot, from: F.from, to: F.to, leave, deadline: leave + w * H, endurance_s: u * H, souls: p, by: me() });
  if (!r.ok) { if (r.why === "ref") warn0("ref", t("fop_ref")); else warn0("leave", t(r.why === "beyond_fuel" ? "fop_no_fuel" : r.why === "craft_taken" ? "fop_taken" : "fop_in_hours")); return; }
  clear(); S.pick = r.id!; S.view = "flights"; top0();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = "", x = ""] = a.split(":"), f = E.flight(S.pick);
  if (!GATE.open || GATE.limited) { draw(); return; }
  if (k === "view") { clear(); S.view = v as View; draw(); top0(); return; }
  if (k === "pick") { clear(); S.pick = v; }
  else if (k === "called" && f) { if (E.called(f.id, F.who, me()).ok) clear(); else warn0("who", t("fop_who")); }
  else if (k === "extend" && f) extend(f);
  else if (k === "hand" && f) { if (v === "yes") E.handToRescue(f.id, me()); F.ask = v === "ask" ? "hand" : ""; }   // asked twice: it changes who leads the search
  else if (k === "cancel" && f) { if (v === "yes") { E.cancel(f.id, me()); clear(); S.pick = open()[0]?.id ?? ""; } else F.ask = v === "ask" ? "cancel" : ""; }
  else if (k === "start" && f) { const r = E.start(f.id, then(), me(), F.reason); if (r.ok) { clear(); TRACK.set(f.craft, { from: then(), quiet: false }); LOG.emit("TripStarted", { trip_id: f.id, unit_id: f.craft }); } else if (r.why === "needs_operator_reason") warn0("reason", t("fop_reason")); }
  else if (k === "land" && f) { if (E.land(f.id, then(), me()).ok) { clear(); S.view = "report"; draw(); top0(); return; } }   // TripEnded carries the distance, so the cloud writes it from the positions
  else if (k === "share" && f) { const r = E.share(f.id, F.with.trim() ? [F.with.trim()] : [], then() + wholeOf(F.hours) * H, me()); if (r.ok) clear(); else warn0("with", t(r.why === "nobody" ? "fop_share_who" : "fop_share_for")); }
  else if (k === "unshare") E.stopShare(v, me());
  else if (k === "plan") plan();
  else if (k === "fop" && v === "out") { const d = screenDoc("fop:out", t("fop_reports"), [t("of_out_made", { date: C.date(then() * 1000) })]); if (d) deliverOutput(d, x as OutputKind); return; }
  look(); draw();
}
const STATES = ["lock_screen", "duress", "all_well", "late", "contacts", "rescue", "who", "ask_rescue", "handed", "silent", "extend_error", "planned", "grounded", "needs_reason", "shared", "pilots", "plan", "report"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang"], S, W, C) + deviceChoiceHtml(DM, t) + turnFixedHtml(t, "turn_fixed_laptop");
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STATES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); seed(); S.view = "flights"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(k === "all_well" ? "" : k); S.view = k === "pilots" || k === "plan" || k === "report" ? k : "flights"; if (k === "needs_reason") act("start"); if (k === "who") act("called"); if (k === "ask_rescue") act("hand:ask"); if (k === "extend_error") { F.minutes = "200"; F.why = "x"; act("extend"); F.why = ""; } look(); draw(); top0(); }); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw(); startTrail();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; DSH.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const k = el.dataset["field"], v = plain(el.value).slice(0, 200);
    if (k && k in BLANK && k !== "msg" && k !== "at" && k !== "ask") F[k as keyof typeof BLANK] = v; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement; if (c.dataset["ctl"] === "version") { DM.version = c.value === "touch" ? "touch" : "non_touch"; panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw();
    if (S.ticks % 75 === 0 && GATE.open) { look(); if (!(document.activeElement as HTMLElement | null)?.matches("#screen input, #screen select") && !F.who && !F.reason && !F.why && !F.minutes && !F.with) draw(); } }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 1180);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
