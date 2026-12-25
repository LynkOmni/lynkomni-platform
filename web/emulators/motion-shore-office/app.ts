/** LynkMotion Sea shore office (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.shore_office): the
 *  computer on land that watches every boat, in a browser on a LynkPC. The boats that need someone come first: a person overboard, a
 *  boat past its time, one that went silent, one over its weather limits, off its way or with an unanswered anchor alarm, each with what
 *  to do next. The real engine is ts/src/sealive.ts LiveSea. A late boat is told even when nobody on board says a word; a new time needs
 *  a reason; only who commands ends an overboard alarm. LynkOmni never calls a rescue service by itself: the screen says when people
 *  must, and keeps who called and when. Where a boat was last seen is shown only here, to the shore office, and is never in an event.
 *  Sample data only. */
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
import { VOYAGES } from "../../../ts/src/voyages.generated.js";
import { LiveSea } from "../../../ts/src/sealive.js";
import type { VoVoyage, VoWarn } from "../../../ts/src/sealive.js";
import type { LocKept, LocPlace } from "../../../ts/src/location.js";

declare const DATA: Build & { brand: { body: string } };
type View = "boats" | "crew" | "plan" | "report";
const VIEWS: readonly View[] = ["boats", "crew", "plan", "report"];
const S: PanelState & { view: View; pick: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "boats", pick: "", ticks: 0 };
const F = { hours: "", reason: "", who: "", ref: "", boat: "", skipper: "", route: "", leave: "2", back: "6", crew: [] as string[], msg: "", at: "", end: "", stop: false };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every step is theirs. 8642 is the sample duress
 *  PIN: the screen looks the same but shows no boat, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "sh1", name: "Rose", role: "staff", pin: "1357", duress: "8642" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-shore-office", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); }, onLock: () => { clear(); TRAIL?.clear("staff_lock"); } });

// ---- the real engine, with sample boats on the equator
const H = 3_600, D = 86_400, SEA = VOYAGES, LINE: LocPlace[] = [[0, 0], [0, 900_000]];
const PEOPLE = [{ id: "sh1", role: "shore" }, { id: "m1", role: "manager" }, { id: "o1", role: "owner" }, { id: "sky", role: "skipper" }, { id: "sk2", role: "skipper" }, { id: "cal", role: "crew" }, { id: "ca2", role: "crew" }];
const NAME: Record<string, string> = { ...Object.fromEntries(STAFF.staff.map((p) => [p.person, p.name])), sky: "Paul", sk2: "Marie", cal: "Aline", ca2: "David" };
const AFLOAT = ["sky", "sk2", "cal", "ca2"];
let AGO = 0; const now = (): number => Math.floor(Date.now() / 1000), then = (): number => now() - AGO;
const me = (): string => GATE.me()?.person ?? "";
const boss = (): boolean => me() === "m1" || me() === "o1";
type Move = "sail" | "off" | "still" | "quiet" | "drag";
let E = new LiveSea(PEOPLE, then), RANG = "";
const TRACK = new Map<string, { move: Move; from: number }>();
/** What the cloud holds of a boat: one position a minute, sailing east at about 5 metres a second, off its way, at anchor or gone quiet. */
function kept(boat: string): LocKept[] {
  const tr = TRACK.get(boat); if (!tr) return [];
  const out: LocKept[] = [], v = E.voyages.filter((x) => x.vessel === boat && x.left !== null).at(-1), end = Math.min(then(), v?.ended ?? Infinity);
  for (let k = tr.from; k <= end; k += 60) {
    if (tr.move === "quiet" && k > end - 2_700) break;
    const sailing = tr.move !== "still" && tr.move !== "drag", lon = sailing ? (k - tr.from) * 45 : 300_000 + (tr.move === "drag" && k > end - 420 ? 3_000 : (Math.floor(k / 60) % 2) * 40);
    out.push({ device: boat, seq: out.length + 1, t: k, lat: tr.move === "off" && k > end - 900 ? 20_000 : 0, lon, acc_m: 5, state: "ok" });
  }
  return out;
}
function clear(): void { Object.assign(F, { hours: "", reason: "", who: "", ref: "", boat: "", skipper: "", route: "", leave: "2", back: "6", crew: [], msg: "", at: "", end: "", stop: false }); }
const iso = (s: number): string => new Date(s * 1000).toISOString().slice(0, 10);
function seed(k = ""): void {
  AGO = 0; clear(); TRACK.clear(); RANG = ""; E = new LiveSea(PEOPLE, then);
  const n0 = now(), boat = (n: number, cap: number): string => E.addVessel({ name: String(n), usual_mms: 5_000, capacity: cap, needs: ["master"], wind_mms: 12_000, wave_mm: 1_500, by: "o1" }).id!;
  const [b1, b2, b3, b4] = [boat(1, 40), boat(2, 12), boat(3, 40), boat(4, 12)] as [string, string, string, string];
  for (const [p, days] of [["sky", 200], ["sk2", 21], ["cal", k === "crew" ? -3 : 90], ["ca2", 310]] as const) E.addCertificate(p, "master", iso(n0 + days * D), "o1");
  E.setRestRule(10 * H, 77 * H, "sample", "o1");
  const day0 = n0 - (n0 % D) + D; E.addDuty("ca2", day0, day0 + 9 * H, "m1"); E.addDuty("ca2", day0 + 12 * H, day0 + 18 * H, "m1"); E.addDuty("sky", day0, day0 + 8 * H, "m1");
  const sky = (id: string, over = false): void => { E.setForecast({ voyage: id, source: "sample", made: n0 - H, hours: Array.from({ length: 16 }, (_, i) => ({ t: n0 - H + i * H, wind_mms: over && i > 3 ? 15_000 : 7_000, wave_mm: 900 })) }); };
  const trip = (vessel: string, ref: string, skipper: string, crew: string[], ago: number, deadline: number, people: number, move: Move): string => {
    AGO = ago; const left = then(), id = E.plan({ vessel, ref, skipper, line: LINE, width_m: 2_000, leave: left, deadline, crew, by: "m1" }).id!;
    E.count(id, people, 0, "m1"); E.readFuel(vessel, left, 400_000, "sh1"); E.depart(id, left, "m1", "x"); TRACK.set(vessel, { move, from: left }); AGO = 0; return id;
  };
  // boat 4's voyage of yesterday is over: it is in the reports
  AGO = D + 5 * H; const y4 = trip(b4, "V-09", "sk2", ["ca2"], D + 5 * H, n0 - D - H, 8, "sail");
  AGO = D + 3 * H; E.addCatch({ voyage: y4, species: t("sho_fish"), kept_g: 84_000, returned_g: 6_000, by: "sk2" }); AGO = D; E.readFuel(b4, n0 - D, 290_000, "sh1"); E.arrive(y4, `${t("sho_port")} 1`, n0 - D, "sk2", true); E.land(y4, t("sho_fish"), 84_000, "sk2"); AGO = 0;
  // boat 1 sails on time; boat 2 is the one that needs someone; boat 3 is in port with its next voyage planned
  sky(trip(b1, "V-12", "sky", ["cal"], 2 * H, n0 + 5 * H, 31, "sail"));
  const late = k === "late" ? 20 * 60 : k === "contacts" ? 65 * 60 : k === "rescue" || k === "no_reason" || k === "who" ? 130 * 60 : 0, bad: Move = k === "silent" || k === "rescue" || k === "contacts" ? "quiet" : k === "off_route" ? "off" : k === "anchor" ? "drag" : "sail";
  const y2 = trip(b2, "V-13", "sk2", ["ca2"], 3 * H, late ? n0 - late : n0 + 4 * H, 9, bad); sky(y2, k === "return");
  if (k === "anchor") { AGO = 1_800; E.startWatch({ vessel: b2, kind: "anchor", place: [0, 300_000], radius_m: 100, by: "sk2" }); AGO = 0; }
  if (k === "overboard" || k === "overboard_end") { AGO = 240; E.overboard(b2, kept(b2)); AGO = 0; LOG.emit("ManOverboard", { incident_id: "m1", vessel_id: b2, spot_marked: true }, "server"); }
  E.plan({ vessel: b3, ref: "V-14", skipper: "sky", line: LINE, width_m: 2_000, leave: n0 + 20 * H, deadline: n0 + 26 * H, crew: ["ca2"], by: "m1" });
  S.pick = E.voyages.find((v) => v.ref === (k === "planned" ? "V-14" : ["", "signed_in", "crew", "plan", "report"].includes(k) ? "V-12" : "V-13"))!.id;
}
const clock = (s: number): string => C.clock(s * 1000);
const day = (s: number): string => new Intl.DateTimeFormat(C.locale(), { weekday: "short", day: "numeric", month: "short", timeZone: C.pack().tz }).format(new Date(s * 1000));
const num = (n: number, d = 0): string => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: d }).format(n);
const miles = (m: number): string => num(m / 1_852, 1), knots = (mms: number): string => num((mms * 36) / 18_520, 1);
const hoursOf = (s: number): string => num(s / H, 1);
/** A position the way a radio operator reads it out: degrees and minutes, always left to right. */
const spot = (p: LocPlace): string => `<bdi dir="ltr">${([[p[0], "N", "S"], [p[1], "E", "W"]] as const).map(([v, a, b]) => { const u = Math.abs(v), g = Math.floor(u / 1_000_000); return `${g}° ${(((u - g * 1_000_000) * 60) / 1_000_000).toFixed(3)}′ ${v < 0 ? b : a}`; }).join("  ")}</bdi>`;
const PATH = "/motion/sea/shore";
const boatName = (v: VoVoyage): string => t("sho_boat", { n: E.vessel(v.vessel)?.name ?? "" });

// ---- what each boat needs, most urgent first
type Need = "mob" | "rescue" | "contacts" | "late" | "silent" | "return" | "off" | "anchor" | "over";
const URGENCY: readonly Need[] = ["mob", "rescue", "contacts", "late", "anchor", "silent", "return", "off", "over"];
const lateBy = (v: VoVoyage): number => (v.state === "under_way" ? then() - v.deadline : -1);
const mobOf = (v: VoVoyage) => E.overboards.find((m) => m.vessel === v.vessel && m.closed === null);
const silentOf = (v: VoVoyage) => E.silent(new Map([[v.vessel, kept(v.vessel)]]), 60, me()).find((x) => x.vessel === v.vessel);
const anchorOf = (v: VoVoyage) => E.watches.filter((w) => w.vessel === v.vessel && w.to === null).flatMap((w) => E.readWatch(w.id, kept(v.vessel)).filter((a) => a.reached.includes("shore")).map((a) => ({ w, alarm: a.alarm })))[0];
function needs(v: VoVoyage): Need[] {
  const out: Need[] = [], late = lateBy(v), steps = SEA.voyage.late_steps_s;
  if (mobOf(v)) out.push("mob");
  if (late >= steps[2]!) out.push("rescue"); else if (late >= steps[1]!) out.push("contacts"); else if (late >= steps[0]!) out.push("late");
  if (v.state !== "under_way") return v.over ? [...out, "over"] : out;
  if (anchorOf(v)) out.push("anchor");
  if (silentOf(v)) out.push("silent");
  if (E.weather(v.id).answer === "return_to_port") out.push("return");
  if (E.offLine(v.id, kept(v.vessel)).at(-1)?.what === "left") out.push("off");
  if (v.over) out.push("over");
  return out;
}
const needWord = (n: Need): string => t(n === "mob" ? "sho_mob" : n === "rescue" || n === "contacts" || n === "late" ? "sho_n_late" : n === "silent" ? "sho_n_silent" : n === "return" ? "sho_n_return" : n === "off" ? "sho_n_off" : n === "anchor" ? "sho_n_anchor" : "sho_b_over");
const stateWord = (v: VoVoyage): string => t(v.state === "planned" ? "sho_planned" : v.state === "under_way" ? "sho_under_way" : v.state === "in_port" ? "sho_in_port" : "sho_ended");
const open = (): VoVoyage[] => E.voyages.filter((v) => v.state === "planned" || v.state === "under_way" || v.state === "in_port").map((v, i) => ({ v, i, r: Math.min(...needs(v).map((n) => URGENCY.indexOf(n)), URGENCY.length + (v.state === "planned" ? 1 : 0)) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.v);

/** The tone of the shared critical alert (ts/src/notify.ts) when a boat first needs someone badly. Everything is also in words. */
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
  const bad = open().map((v) => { const n = needs(v)[0]; return n && URGENCY.indexOf(n) <= 4 ? `${v.id}.${n}.${n === "mob" ? Math.floor((then() - mobOf(v)!.t) / SEA.overboard.remind_s) : 0}` : ""; }).filter(Boolean).join();
  if (bad && bad !== RANG) ring();
  RANG = bad;
}

// ---- the shell parts on this device (41 B)
const tab = (v: View): string => t(v === "boats" ? "sho_boats" : v === "crew" ? "sho_crew" : v === "plan" ? "sho_plan" : "sho_reports");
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
const ending = (o: string): string => t(o === "recovered" ? "sho_mob_recovered" : o === "handed_to_rescue" ? "sho_mob_handed" : "sho_mob_false");

function listPane(): string {
  const all = open(), asking = all.filter((v) => needs(v).length).length;
  return `<div class="pane"><h2>${esc(t("sho_boats"))}</h2><p aria-live="polite"><strong>${esc(asking ? t("sho_asking", { n: num(asking) }) : t("sho_calm"))}</strong></p>${all.map((v) => {
    const n = needs(v), hot = n.length > 0 && URGENCY.indexOf(n[0]!) <= 4;
    return `<button class="boat${hot ? " urgent" : ""}" data-act="pick:${v.id}" aria-pressed="${v.id === S.pick}"><strong>${esc(boatName(v))} · ${esc(v.ref)}</strong><span>${n.length ? `${icon("ui-warning")} <strong>${esc(n.map(needWord).join(" · "))}</strong>` : esc(stateWord(v))}</span></button>`;
  }).join("")}</div>`;
}
/** Who was called and what they said, kept in the boat's own logbook, so the next person on shift sees it. */
function called(v: VoVoyage): string {
  const lines = E.log.filter((l) => l.voyage === v.id && l.kind === "incident" && !/^man overboard: \w+$/.test(l.note)).slice(-5).reverse();
  return `${lines.map((l) => `<p>${esc(clock(l.wrote))} · ${esc(NAME[l.by] ?? "")}: ${esc(l.note)}</p>`).join("")}${err("who", t("fd_type_again"))}${field("who", t("sho_who"), F.who, t("sho_who_hint"))}<div class="acts"><button class="primary" data-act="called">${esc(t("sho_keep"))}</button></div>`;
}
function mobCard(v: VoVoyage): string {
  const m = mobOf(v); if (!m) return "";
  return card("mT", t("sho_mob"), `<p>${esc(t("sho_mob_at", { time: clock(m.t) }))}</p>${m.place ? `<p>${esc(t("sho_mob_spot"))}: <strong>${spot(m.place)}</strong></p>${m.old ? `<p><strong>${esc(t("sho_mob_old"))}</strong></p>` : ""}` : `<p><strong>${esc(t("sho_mob_none"))}</strong></p>`}<p><strong>${esc(t("sho_mob_call"))}</strong></p>${called(v)}
    ${!boss() ? `<p>${esc(t("sho_mob_who"))}</p>` : F.end ? `<div role="alertdialog" aria-labelledby="mSure"><h3 id="mSure">${esc(ending(F.end))}: ${esc(t("sho_sure"))}</h3><div class="acts"><button class="primary" data-act="mobend:yes">${esc(t("ppl_sv_yes"))}</button><button class="secondary" data-act="mobend:no">${esc(t("ppl_sv_no"))}</button></div></div>`
      : `<h3>${esc(t("sho_mob_how"))}</h3><div class="acts">${SEA.overboard.outcomes.map((o) => `<button class="secondary" data-act="mobend:${o}">${esc(ending(o))}</button>`).join("")}</div>`}`, " mob");
}
function lateCard(v: VoVoyage): string {
  const n = needs(v), step = (["rescue", "contacts", "late"] as const).find((x) => n.includes(x)), quiet = silentOf(v); if (!step && !quiet) return "";
  const seen = quiet ? `<p>${esc(quiet.last ? t("sho_seen", { time: clock(quiet.last) }) : t("sho_n_silent"))}</p>${quiet.place ? `<p>${esc(t("sho_last_spot"))}: <strong>${spot(quiet.place)}</strong></p>` : ""}` : "";
  const what = step === "rescue" ? t("sho_do_rescue") : step === "contacts" ? t("sho_do_contacts") : step === "late" ? t("sho_do_late") : t("sho_do_late");
  return card("lT", step ? t("sho_late", { time: clock(v.deadline), n: num(Math.floor(lateBy(v) / 60)) }) : t("sho_n_silent"), `${alertNoteHtml(t, { word: step ? "urgent" : "please_check", text: what })}${seen}${n.includes("mob") ? "" : called(v)}`, step ? " mob" : "");
}
function anchorCard(v: VoVoyage): string {
  const a = anchorOf(v); if (!a) return "";
  const b = (k: string, w: string): string => `<button class="secondary" data-act="answer:${a.w.id}:${a.alarm.id}:${k}">${esc(t(w))}</button>`;
  return card("aT", t("sho_n_anchor"), `${alertNoteHtml(t, { word: "urgent", text: t(a.alarm.what === "outside" ? "sho_outside" : "sho_blind", { time: clock(a.alarm.what === "outside" ? a.alarm.t : a.alarm.t - SEA.watch.blind_s) }), how: t("sho_do_anchor") })}<div class="acts">${b("checked_holding", "sho_holding")}${b("moving_on_purpose", "sho_moving")}${b("dragging_acted", "sho_dragging")}</div>`);
}
const warnText = (x: VoWarn, v: VoVoyage): string => (x === "certificate_expired" ? t("sho_b_expired") : x === "certificate_missing" ? t("sho_b_missing") : x === "over_capacity" ? t("sho_b_over") : x === "rest_short" ? t("sho_b_rest") : x === "weather_over_limits" ? t("sho_w_over", { time: clock(E.weather(v.id).at ?? then()) }) : t("sho_w_unknown"));
function voyagePane(): string {
  const v = E.voyage(S.pick); if (!v) return `<div class="pane"><p class="sub">${esc(t("sho_none"))}</p></div>`;
  const k = kept(v.vessel), a = E.arrival(v.id, k), n = needs(v), w = E.weather(v.id), off = E.offLine(v.id, k).at(-1), port = v.calls.at(-1)?.port, moored = E.watches.some((x) => x.vessel === v.vessel && x.to === null), cap = E.vessel(v.vessel)?.capacity ?? 0, fact = (x: string): string => `<li>${esc(x)}</li>`;
  const facts = v.state === "planned" ? [t("sho_leaves", { day: day(v.leave), time: clock(v.leave) }), t("sho_back_by", { day: day(v.deadline), time: clock(v.deadline) })]
    : [t("sho_back_by", { day: day(v.deadline), time: clock(v.deadline) }), ...(a && !n.includes("silent") && !moored ? [t("sho_eta", { time: clock(a.at) }), t("sho_left", { n: miles(a.left_m) }), t("sho_speed", { n: knots(a.speed_mms) })] : []), ...(port ? [port] : []), t("sho_people", { n: num(v.passengers), max: num(cap) })];
  const crew = [v.skipper, ...v.crew].map((p) => NAME[p] ?? "").join(", ");
  const extend = v.state === "under_way" || v.state === "in_port" ? card("xT", t("sho_new_time"), `<p>${esc(t("sho_new_rule"))}</p>${err("hours", t("sho_hours_how"))}<div class="pair">${field("hours", t("sho_hours"), F.hours, "2", ' inputmode="numeric"')}${field("reason", t("sho_reason"), F.reason, t("sho_reason_hint"))}</div>${err("reason", t("sho_reason_hint"))}<div class="acts"><button class="${n.length ? "secondary" : "primary"}" data-act="extend">${esc(t("sho_new_time"))}</button></div>${v.deadlines.length ? `<p class="sub">${esc(NAME[v.deadlines.at(-1)!.by] ?? "")}: ${esc(v.deadlines.at(-1)!.reason)}</p>` : ""}`) : "";
  const before = v.state === "planned" ? card("bT", t("sho_before"), `${E.before(v.id).map((x) => ((SEA.before.needs_reason as readonly string[]).includes(x) ? alertNoteHtml(t, { word: "please_check", text: warnText(x, v) }) : noticeHtml(t, { level: "info", text: warnText(x, v) }))).join("") || `<p>${esc(t("sho_b_none"))}</p>`}${boss() ? (F.stop ? `<div role="alertdialog" aria-labelledby="sSure"><h3 id="sSure">${esc(`${t("sho_cancel")}: ${v.ref}`)}</h3><div class="acts"><button class="primary" data-act="cancel:yes">${esc(t("ppl_sv_yes"))}</button><button class="secondary" data-act="cancel:no">${esc(t("ppl_sv_no"))}</button></div></div>` : `<div class="acts"><button class="secondary" data-act="cancel:ask">${esc(t("sho_cancel"))}</button></div>`) : ""}`) : "";
  const weather = v.state === "under_way" ? card("wT", t("sho_weather"), `${w.answer === "return_to_port" ? alertNoteHtml(t, { word: "please_check", text: t("sho_w_over", { time: clock(w.at!) }), how: t("sho_do_late") }) : `<p>${esc(t(w.answer === "within_limits" ? "sho_w_in" : "sho_w_unknown"))}</p>`}${w.made ? `<p class="sub">${esc(t("sho_w_from", { time: clock(w.made) }))}</p>` : ""}`) : "";
  return `<div class="pane"><h2>${esc(boatName(v))} · ${esc(t("sho_voyage", { ref: v.ref }))}</h2>${mobCard(v)}${lateCard(v)}${anchorCard(v)}${card("fT", stateWord(v), `<ul class="facts">${facts.map(fact).join("")}</ul><p>${esc(t("sho_crew"))}: ${esc(crew)}</p>${off?.what === "left" && v.state === "under_way" ? alertNoteHtml(t, { word: "please_check", text: t("sho_off_line", { time: clock(off.t) }) }) : v.state === "under_way" && !n.includes("silent") ? `<p>${esc(t("sho_on_line"))}</p>` : ""}${v.over ? alertNoteHtml(t, { word: "please_check", text: t("sho_b_over") }) : ""}`)}${before}${weather}${extend}</div>`;
}
function crewView(): string {
  const today = iso(then()), row = (p: string): string => {
    const c = E.certificates.filter((x) => x.person === p).sort((a, b) => (a.ends < b.ends ? 1 : -1))[0], left = c ? Math.round((Date.parse(c.ends) - Date.parse(today)) / 86_400_000) : 0, r = E.restShort(p);
    const cert = !c ? t("sho_b_missing") : left < 0 ? t("sho_b_expired") : t("sho_c_ok", { day: new Intl.DateTimeFormat(C.locale(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(c.ends)) });
    const bad = !c || left < 0, rest = r?.length ? t("sho_r_short", { n: hoursOf(r[0]!.rest_s), m: hoursOf(r[0]!.needs_s) }) : t("sho_r_ok");
    return `<section class="card" aria-labelledby="p_${p}"><h3 id="p_${p}">${esc(NAME[p] ?? "")} · ${esc(t(PEOPLE.find((x) => x.id === p)!.role === "skipper" ? "sho_skipper" : "sho_crew"))}</h3>${bad ? alertNoteHtml(t, { word: "please_check", text: cert }) : left <= SEA.crew.remind_days[0]! ? noticeHtml(t, { level: "info", text: cert }) : `<p>${esc(cert)}</p>`}${r?.length ? alertNoteHtml(t, { word: "please_check", text: rest }) : `<p>${esc(rest)}</p>`}</section>`;
  };
  return `<h2>${esc(t("sho_crew"))}</h2><div class="two">${AFLOAT.map(row).join("")}</div>`;
}
function planView(): string {
  if (!boss()) return `<h2>${esc(t("sho_plan"))}</h2>${noticeHtml(t, { level: "info", text: t("fd_ask_manager") })}`;
  const opt = (v: string, w: string, on: boolean): string => `<option value="${esc(v)}"${on ? " selected" : ""}>${esc(w)}</option>`, sel = (id: "boat" | "skipper" | "route", label: string, items: [string, string][], order = 'data-order="alpha"'): string => { if (!F[id]) F[id] = items[0]?.[0] ?? ""; return `<label class="field" for="${id}"><span>${esc(label)}</span><select id="${id}" data-field="${id}" ${order}>${items.map(([v, w]) => opt(v, w, F[id] === v)).join("")}</select></label>`; };
  const people = (r: string): [string, string][] => AFLOAT.filter((p) => PEOPLE.find((x) => x.id === p)!.role === r).map((p) => [p, NAME[p]!]);
  return `<h2>${esc(t("sho_plan"))}</h2>${`<section class="card" aria-label="${esc(t("sho_plan"))}">${err("ref", t("sho_ref_how"))}<div class="pair">${field("ref", t("sho_ref"), F.ref, "V-15")}${sel("boat", t("sho_t_boat"), E.vessels.map((b) => [b.id, t("sho_boat", { n: b.name })]))}${sel("skipper", t("sho_skipper"), people("skipper"))}${sel("route", t("sho_route"), E.voyages.map((v) => [v.id, t("sho_voyage", { ref: v.ref })]))}${field("leave", t("sho_in_hours"), F.leave, "2", ' inputmode="numeric"')}${field("back", t("sho_away"), F.back, "6", ' inputmode="numeric"')}</div>${err("leave", t("sho_hours_how"))}
    <fieldset class="field"><legend>${esc(t("sho_crew"))}</legend><div class="acts">${people("crew").map(([p, w]) => `<label class="tick"><input type="checkbox" data-crew="${p}"${F.crew.includes(p) ? " checked" : ""}> <span>${esc(w)}</span></label>`).join("")}</div></fieldset><div class="acts"><button class="primary" data-act="plan">${esc(t("save"))}</button></div></section>`}`;
}
function reportView(): string {
  const done = E.voyages.filter((v) => v.state === "ended"), rep = done.map((v) => ({ v, r: E.voyageReport(v.id, kept(v.vessel))! })), broken = E.vessels.find((b) => E.logBroken(b.id) !== null);
  const th = (text: number, ...k: string[]): string => `<thead><tr>${k.map((x, i) => `<th scope="col"${i < text ? "" : ' class="of-num"'}>${esc(t(x))}</th>`).join("")}</tr></thead>`, td = (x: string, label: string, cls = ""): string => `<td data-label="${esc(t(label))}"${cls ? ` class="${cls}"` : ""}>${esc(x)}</td>`;
  const sail = rep.length ? `<div class="of-table-wrap"><table class="of-table">${th(3, "sho_t_voyage", "sho_t_boat", "sho_arrival", "sho_t_miles", "sho_t_hours", "sho_t_fuel", "sho_t_late", "sho_t_alarms")}<tbody>${rep.map(({ v, r }) => `<tr>${td(v.ref, "sho_t_voyage")}${td(boatName(v), "sho_t_boat")}${td(`${day(v.ended!)}, ${clock(v.ended!)}`, "sho_arrival")}${td(miles(r.distance_m), "sho_t_miles", "of-num")}${td(hoursOf(r.sailing_s), "sho_t_hours", "of-num")}${td(r.fuel_ml === null ? t("sho_used_none") : num(r.fuel_ml / 1000), "sho_t_fuel", "of-num")}${td(num(Math.ceil(r.late_s / 60)), "sho_t_late", "of-num")}${td(num(r.alarms + r.overboards), "sho_t_alarms", "of-num")}</tr>`).join("")}</tbody></table></div>` : `<p class="sub">${esc(t("sho_none"))}</p>`;
  const fish = done.flatMap((v) => E.catchReport(v.id).map((c) => ({ v, c }))), catches = fish.length ? `<h3>${esc(t("sho_catches"))}</h3><div class="of-table-wrap"><table class="of-table">${th(2, "sho_t_voyage", "sho_t_fish", "sho_t_kept", "sho_t_back", "sho_t_landed")}<tbody>${fish.map(({ v, c }) => `<tr>${td(v.ref, "sho_t_voyage")}${td(E.catches.find((x) => x.species === c.species)?.name ?? c.species, "sho_t_fish")}${td(num(c.kept_g / 1000), "sho_t_kept", "of-num")}${td(num(c.returned_g / 1000), "sho_t_back", "of-num")}${td(num(c.landed_g / 1000), "sho_t_landed", "of-num")}</tr>`).join("")}</tbody></table></div>` : "";
  return `<h2>${esc(t("sho_reports"))}</h2><section class="card" aria-labelledby="rT"><h3 id="rT">${esc(t("sho_ended_all"))}</h3>${sail}${catches}${rep.length ? outputsHtml((x) => t(x), esc, "sho:out") : ""}</section>${broken ? noticeHtml(t, { level: "warning", text: t("sho_log_broken") }) : `<p>${esc(t("sho_log_whole"))}</p>`}`;
}
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.shore_office", "Shore office", { short_side: 800, touch: true, keys: true, speaker: true }, "windows"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
const DM = new DeviceMode(DEVICES, "computer", "non_touch");   // a computer: mouse and keyboard, or a touch screen

// ---- Back and Forward (NAVIGATION UPDATE 102): the browser bar, the keys and the mouse's buttons; Lock clears the trail
const place = (): string => `${PATH}${S.view === "boats" ? "" : `?view=${S.view}`}`;
type Place = { view: View; pick: string };
let TRAIL: ScreenTrail<Place> | null = null, BAR: (() => void) | null = null;
const navButtons = (): string => `<span class="navbtns">${(["back", "forward", "reload"] as const).map((w) => `<button type="button" class="navb${w === "forward" ? " fwd" : ""}" id="${w === "back" ? "hBack" : w === "forward" ? "hFwd" : "hReload"}" data-hist="${w}" aria-label="${esc(t(`key_${w}`))}" title="${esc(t(`key_${w}`))}"${w === "back" && !TRAIL?.canBack() ? " disabled" : w === "forward" && !TRAIL?.canForward() ? " disabled" : ""}>${icon(w === "reload" ? "ui-sync" : "ui-arrow-left")}</button>`).join("")}</span>`;
function startTrail(): void {
  TRAIL = new ScreenTrail<Place>(HISTORY_RULES, {
    address: () => (GATE.open ? `${place()}${S.view === "boats" ? `?boat=${S.pick}` : ""}` : ""),
    snapshot: () => ({ view: S.view, pick: S.pick }), restore: (c) => { Object.assign(S, c); F.msg = ""; draw(); },
    view: () => ({ scroll: document.querySelector<HTMLElement>("#screen .rbody")?.scrollTop ?? 0 }),
  }, { device: "computer", keys: true });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  BAR();
}
function draw(): void {
  if (!E.vessels.length) return;
  const el = $("#screen"), keep = el.querySelector<HTMLElement>(".rbody")?.scrollTop ?? 0;
  DM.apply(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const bar = `<div class="bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${navButtons()}<span class="url">${icon("ui-lock")}<span>app.lynkomni.com${esc(place())}</span></span></div>`;
  const top = (x: string): string => `${bar}<header class="shead"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("title"))}</strong>${x}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    const tabs = GATE.limited ? "" : `<div class="tabs" role="group" data-order="fixed" data-why="most_used">${VIEWS.map((v) => `<button class="secondary" data-act="view:${v}"${S.view === v ? ' aria-current="page"' : ""}>${esc(tab(v))}</button>`).join("")}</div>`;
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${GATE.limited ? `<p class="sub">${esc(t("sho_none"))}</p>` : `${S.online ? "" : noticeHtml(t, { level: "warning", text: t("sho_offline") })}${tabs}${S.view === "crew" ? crewView() : S.view === "plan" ? planView() : S.view === "report" ? reportView() : `<div class="split">${listPane()}${voyagePane()}</div>`}`}<p class="sub">${esc(t("sho_rule"))}</p></div>${DSH.overlay()}`; }
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  $("#mark").innerHTML = DATA.brand.body;
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  KW.after(el); wireNotices(el);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
  BAR?.();
}
const top0 = (): void => { const b = document.querySelector<HTMLElement>("#screen .rbody"); if (b) b.scrollTop = 0; };
const warn0 = (at: string, msg: string): void => { F.at = at; F.msg = msg; };
const wholeHours = (x: string): number => (/^\d{1,3}$/.test(x.trim()) ? Number(x.trim()) : 0);
function extend(v: VoVoyage): void {
  const h = wholeHours(F.hours);
  if (!h) { warn0("hours", t("sho_hours")); return; }
  const r = E.extend(v.id, Math.max(then(), v.deadline) + h * H, F.reason, me());
  if (!r.ok) { warn0("reason", t("sho_reason")); return; }
  clear();
}
function plan(): void {
  const from = E.voyage(F.route), l = wholeHours(F.leave), b = wholeHours(F.back), leave = then() + l * H;
  if (!F.ref.trim()) { warn0("ref", t("sho_ref")); return; }
  if (!l || !b || !from) { warn0("leave", t("sho_in_hours")); return; }
  const r = E.plan({ vessel: F.boat, ref: F.ref, skipper: F.skipper, line: from.line, width_m: from.width_m, leave, deadline: leave + b * H, crew: F.crew, by: me() });
  if (!r.ok) { warn0(r.why === "ref" ? "ref" : "leave", t(r.why === "ref" ? "sho_ref" : "sho_in_hours")); return; }
  clear(); S.pick = r.id!; S.view = "boats"; top0();
}
function act(a: string): void {
  if (GATE.act(a)) return;
  const [k = "", v = "", x = "", y = ""] = a.split(":"), now1 = E.voyage(S.pick);
  if (!GATE.open || GATE.limited) { draw(); return; }
  if (k === "view") { clear(); S.view = v as View; draw(); top0(); return; }
  if (k === "pick") { clear(); S.pick = v; }
  else if (k === "extend" && now1) extend(now1);
  else if (k === "called" && now1) { if (E.write({ vessel: now1.vessel, voyage: now1.id, t: then(), kind: "incident", note: F.who, by: me() }).ok) clear(); else warn0("who", t("sho_who")); }
  else if (k === "mobend" && now1) { const m = mobOf(now1); if (v === "no") F.end = ""; else if (v !== "yes") F.end = v; else if (m && F.end) { E.closeOverboard(m.id, F.end, me()); clear(); } }   // ending a search is asked twice
  else if (k === "answer") E.answerAlarm(v, x, y, me());
  else if (k === "cancel" && now1) { if (v === "yes") { E.cancel(now1.id, me()); clear(); S.pick = open()[0]?.id ?? ""; } else F.stop = v === "ask"; }
  else if (k === "plan") plan();
  else if (k === "sho" && v === "out") { const d = screenDoc("sho:out", t("sho_reports"), [t("of_out_made", { date: C.date(then() * 1000) })]); if (d) deliverOutput(d, x as OutputKind); return; }
  look(); draw();
}
const STATES = ["lock_screen", "duress", "all_well", "overboard", "overboard_end", "late", "contacts", "rescue", "who", "silent", "return", "off_route", "anchor", "planned", "no_reason", "crew", "plan", "report"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang"], S, W, C) + deviceChoiceHtml(DM, t) + turnFixedHtml(t, "turn_fixed_laptop");
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STATES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); seed(); S.view = "boats"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(k === "all_well" ? "" : k); S.view = k === "crew" || k === "plan" || k === "report" ? k : "boats"; if (k === "no_reason") { F.hours = "2"; act("extend"); } if (k === "who") act("called"); if (k === "overboard_end") F.end = "false_alarm"; look(); draw(); top0(); }); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw(); startTrail();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; DSH.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const k = el.dataset["field"], v = plain(el.value).slice(0, 200), c = el.dataset["crew"];
    if (c) F.crew = el.checked ? [...F.crew, c] : F.crew.filter((x) => x !== c);
    else if (k === "hours" || k === "reason" || k === "who" || k === "ref" || k === "boat" || k === "skipper" || k === "route" || k === "leave" || k === "back") F[k] = v; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement; if (c.dataset["ctl"] === "version") { DM.version = c.value === "touch" ? "touch" : "non_touch"; panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw();
    if (S.ticks % 75 === 0 && GATE.open) { look(); if (!(document.activeElement as HTMLElement | null)?.matches("#screen input, #screen select") && !F.who && !F.reason && !F.hours) draw(); } }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 1180);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
