/** LynkMotion Sea crew phone (build section 7B; LOCATION UPDATE, master blueprint section 91, emulator motion.crew_phone). A member of the
 *  crew sees their own watches and rest, the voyage, answers the anchor alarm, counts passengers, writes the catch and the logbook.
 *  The real engine is ts/src/sealive.ts LiveSea and it works with no connection. Man overboard is one press on every screen, the lock
 *  screen included: never refused, never behind a PIN, and only who commands says how it ended. It is advisory, and LynkOmni never
 *  calls a rescue service by itself. A position is shown only where a rescue needs it and is never in an event. Too little rest is
 *  shown against the organisation's own rule and never blamed on the person. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, plain, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { feelFor } from "../../../ts/src/notify.js";
import { VOYAGES } from "../../../ts/src/voyages.generated.js";
import { LiveSea } from "../../../ts/src/sealive.js";
import type { VoLogKind, VoLogLine } from "../../../ts/src/sealive.js";
import type { LocKept, LocPlace } from "../../../ts/src/location.js";

declare const DATA: Build;
type View = "home" | "catch" | "log" | "write";
const S: PanelState & { view: View; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", ticks: 0 };
const F = { species: "", kept: "", back: "", kind: "engine" as VoLogKind, note: "", msg: "", end: "", area: false };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
/** The staff lock (owner rule 2026-11-24): each person signs in with their own PIN, so every line is theirs. 8642 is the sample duress
 *  PIN: the phone looks the same but shows no voyage, while the alert leaves silently. Samples only. */
const STAFF = new StaffLock([
  { person: "cal", name: "Aline", role: "staff", pin: "1357", duress: "8642" },
  { person: "sky", name: "Paul", role: "staff", pin: "3690" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "motion-crew-phone", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, with a sample boat on the equator
const H = 3_600, LINE: LocPlace[] = [[0, 0], [0, 500_000]], SEA = VOYAGES;
const PEOPLE = [{ id: "sky", role: "skipper" }, { id: "cal", role: "crew" }, { id: "m1", role: "manager" }, { id: "o1", role: "owner" }];
const NAME: Record<string, string> = Object.fromEntries(STAFF.staff.map((p) => [p.person, p.name]));
let AGO = 0; const now = (): number => Math.floor(Date.now() / 1000), then = (): number => now() - AGO;
const me = (): string => GATE.me()?.person ?? "";
type Move = "sail" | "off" | "still" | "drag" | "blind";
let E = new LiveSea(PEOPLE, then), BOAT = "", TRIP = "", T0 = 0, MOVE: Move = "still", SINCE = 0, SEEN = new Set<string>(), RANG = "";
/** The boat's own positions, one a minute: sailing east at about 5 metres a second, off its way, still, dragging or lost. */
function kept(): LocKept[] {
  const out: LocKept[] = [], end = then(), from = MOVE === "sail" || MOVE === "off" ? T0 : Math.max(T0, SINCE - 120);
  for (let k = from; k <= end; k += 60) {
    if (MOVE === "blind" && k > SINCE) break;
    const run = MOVE === "sail" || MOVE === "off", lon = run ? (k - T0) * 45 : 200_000 + (MOVE === "drag" && k > SINCE ? 3_000 : (Math.floor(k / 60) % 2) * 40);
    out.push({ device: "p", seq: out.length + 1, t: k, lat: MOVE === "off" && k > end - 900 ? 20_000 : 0, lon, acc_m: 5, state: "ok" });
  }
  return out;
}
const here = (): LocPlace | null => { const k = kept().at(-1); return k && then() - k.t <= 300 ? [k.lat, k.lon] : null; };
function clear(): void { Object.assign(F, { species: "", kept: "", back: "", kind: "engine", note: "", msg: "", end: "", area: false }); }
function seed(k = ""): void {
  AGO = 0; clear(); SEEN = new Set(); RANG = ""; E = new LiveSea(PEOPLE, then);
  const n0 = now(), day = (n: number): string => new Date((n0 + n * 86_400) * 1000).toISOString().slice(0, 10), hour = n0 - (n0 % H);
  T0 = n0 - 6_000; MOVE = "still"; SINCE = n0;
  BOAT = E.addVessel({ name: "1", usual_mms: 5_000, capacity: 40, by: "o1" }).id!;
  E.addCertificate("sky", "master", day(200), "o1"); E.addCertificate("cal", "master", day(k === "certificate" ? -3 : 90), "o1");
  TRIP = E.plan({ vessel: BOAT, ref: "V-12", skipper: "sky", line: LINE, width_m: 2_000, leave: T0, deadline: T0 + 4 * H, crew: ["cal"], by: "sky" }).id!;
  if (k === "protected") E.addArea({ name: "1", kind: "protected", zone: { shape: "circle", lat: 0, lon: 270_000, radius_m: 5_000 }, source: "sample", by: "o1" });
  AGO = 6_000; E.depart(TRIP, T0, "sky"); AGO = 4_000; E.write({ vessel: BOAT, voyage: TRIP, t: then(), kind: "engine", note: t("crw_what_hint"), by: "cal" });
  if (k === "catch" || k === "protected" || k === "catch_wrong") E.addCatch({ voyage: TRIP, species: t("crw_species_hint"), kept_g: 42_500, returned_g: 3_000, by: "cal" });
  AGO = 0;
  E.count(TRIP, k === "too_many" ? 41 : 32, 0, "sky");
  if (k !== "no_rest_rule") E.setRestRule(10 * H, 77 * H, "sample", "o1");
  if (k === "rest_short") { E.addDuty("cal", hour - H, hour + 7 * H, "sky"); E.addDuty("cal", hour + 9 * H, hour + 17 * H, "sky"); }
  else if (k !== "no_watch") { E.addDuty("cal", hour + (k === "off_watch" ? 5 : -1) * H, hour + (k === "off_watch" ? 9 : 3) * H, "sky"); E.addDuty("cal", hour + 15 * H, hour + 19 * H, "sky"); }
  MOVE = k === "off_route" ? "off" : "sail";
  if (k === "dragged" || k === "no_position") {
    MOVE = "still"; SINCE = n0 - 600; AGO = 600; E.startWatch({ vessel: BOAT, kind: "anchor", place: [0, 200_000], radius_m: 100, by: "sky" }); AGO = 0;
    SINCE = k === "no_position" ? n0 - 400 : n0 - 180; MOVE = k === "dragged" ? "drag" : "blind";
  }
  if (k === "overboard") { AGO = 240; press(); AGO = 0; }
}
const clock = (s: number): string => C.clock(s * 1000);
const num = (n: number, d = 0): string => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: d }).format(n);
/** A position the way a radio operator reads it out: degrees and minutes, always left to right. */
const spot = (p: LocPlace): string => `<bdi dir="ltr">${([[p[0], "N", "S"], [p[1], "E", "W"]] as const).map(([v, a, b]) => { const u = Math.abs(v), g = Math.floor(u / 1_000_000); return `${g}° ${(((u - g * 1_000_000) * 60) / 1_000_000).toFixed(3)}′ ${v < 0 ? b : a}`; }).join("  ")}</bdi>`;
const mob = () => E.overboards.find((m) => m.closed === null);
const watch = () => E.watches.find((w) => w.vessel === BOAT && w.to === null);
const cloud = (type: string): UserState => LOG.events.find((e) => e.type === type)?.sync ?? "queued";
const PATH = "/motion/sea/crew";

/** One press by anyone, signed in or not. A second press is counted: it may be a second person. */
function press(): void {
  const r = E.overboard(BOAT, kept());
  if (r.ok && !r.again) { const m = mob()!; LOG.emit("ManOverboard", { incident_id: m.id, vessel_id: BOAT, spot_marked: !m.old }); }
}
/** The alarm tone of the shared critical alert (ts/src/notify.ts). A browser with no sound still shows everything in words. */
function ring(): void {
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return;
    const ac = new AC(), out = ac.createGain(); out.gain.value = EMULATOR_REGISTER.sounds.volume_gain[KIT.now().volume] ?? 0.06; out.connect(ac.destination);
    let at = ac.currentTime;
    for (const [f, ms] of feelFor("critical", { quiet: false, silent: false, lowData: false }).tones) { if (f) { const o = ac.createOscillator(); o.frequency.value = f; o.connect(out); o.start(at); o.stop(at + ms / 1000); } at += ms / 1000; }
    window.setTimeout(() => { void ac.close(); }, (at - ac.currentTime) * 1000 + 200);
  } catch { /* no sound on this device */ }
}
/** Reads the boat's positions: a new anchor alarm and a boat off its way are written once, and an open alarm sounds again. */
function look(): void {
  const w = watch(), v = E.voyage(TRIP)!, open = w ? E.readWatch(w.id, kept()) : [];
  for (const { alarm } of open) if (!SEEN.has(alarm.id)) { SEEN.add(alarm.id); LOG.emit("AnchorDragged", { watch_id: w!.id, vessel_id: BOAT, watch: w!.kind, what: alarm.what }); }
  if (v.state === "under_way") for (const m of E.offLine(TRIP, kept())) if (!SEEN.has(`${m.what}${m.t}`)) { SEEN.add(`${m.what}${m.t}`); LOG.emit("RouteDeviated", { plan_id: TRIP, subject_id: BOAT, what: m.what }); }
  const m = mob(), sound = m ? `m${m.id}.${Math.floor((then() - m.t) / SEA.overboard.remind_s)}` : open.length ? `a${open[0]!.alarm.id}.${open[0]!.reached.length}` : "";
  if (sound && sound !== RANG) ring();
  RANG = sound;
}

// ---- the shell parts on this device (41 B)
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("sample_shop"), path: PATH }),
  entries: (): Entry[] => (GATE.limited ? [] : [["home", "crw_watch"], ["catch", "crw_catch"], ["log", "crw_log"]].map(([v, k]): Entry => ({ id: v!, kind: "action", title: t(k!), act: `view:${v}` }))),
  account: () => sampleAccount(t, GATE.role() || "staff", ["staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
const backLink = (): string => `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button>`;
const field = (id: string, label: string, val: string, hint: string, extra = ""): string => `<label class="field" for="${id}"><span>${esc(label)}</span><input id="${id}" data-field="${id}" value="${esc(val)}" placeholder="${esc(hint)}" autocomplete="off"${extra}></label>`;

const ending = (o: string): string => t(o === "recovered" ? "crw_mob_recovered" : o === "handed_to_rescue" ? "crw_mob_handed" : "crw_mob_false");
function mobView(): string {
  const m = mob(); if (!m) return "";
  const p = here(), back = p ? E.wayBack(m.id, p) : null, may = GATE.open && !GATE.limited && ["sky", "m1", "o1"].includes(me());
  return `<section class="mcard mob" aria-live="assertive" aria-labelledby="mTitle"><h2 id="mTitle">${esc(t("crw_mob"))}</h2><p>${esc(t("crw_mob_at", { time: clock(m.t) }))} ${chip(cloud("ManOverboard"))}</p>
    ${back && m.place ? `<p class="big">${esc(t("crw_mob_go", { n: num(back.distance_m), deg: `${String(back.bearing).padStart(3, "0")}°` }))}</p>` : ""}
    ${m.place ? `<p>${esc(t("crw_mob_spot"))}: <strong>${spot(m.place)}</strong></p>${m.old ? `<p><strong>${esc(t("crw_mob_old"))}</strong></p>` : ""}` : `<p><strong>${esc(t("crw_mob_none"))}</strong></p>`}
    <p><strong>${esc(t("crw_mob_call"))}</strong></p><p>${esc(t("crw_mob_told"))}</p>
    ${!may ? `<p>${esc(t("crw_mob_who"))}</p>` : F.end ? `<div role="alertdialog" aria-labelledby="mSure"><h3 id="mSure">${esc(ending(F.end))}: ${esc(t("crw_sure"))}</h3><div class="stack"><button class="primary" data-act="mobend:yes">${esc(t("ppl_sv_yes"))}</button><button class="secondary" data-act="mobend:no">${esc(t("ppl_sv_no"))}</button></div></div>`
      : `<h3>${esc(t("crw_mob_how"))}</h3><div class="stack">${SEA.overboard.outcomes.map((o) => `<button class="secondary" data-act="mobend:${o}">${esc(ending(o))}</button>`).join("")}</div>`}</section>`;
}
/** My own watches and rest, against the organisation's own rule; nobody else's are shown here. */
function watchCard(): string {
  const n = then(), who = me(), mine = E.duties.filter((d) => d.person === who && d.to > n).sort((a, b) => a.from - b.from), on = mine.find((d) => d.from <= n), next = mine.find((d) => d.from > n);
  const short = E.restShort(who), day = short?.find((x) => x.window_s === SEA.crew.windows_s[0]), cert = E.certificates.filter((c) => c.person === who).map((c) => c.ends).sort().at(-1);
  const date = (d: string): string => C.date(Date.parse(`${d}T12:00:00Z`)), today = new Date(n * 1000).toISOString().slice(0, 10);
  return `<section class="mcard" aria-labelledby="wT"><h3 id="wT">${esc(t("crw_watch"))}</h3>${on ? `<p class="big">${esc(t("crw_on", { time: clock(on.to) }))}</p>` : ""}${next ? `<p>${esc(t("crw_next", { day: C.date(next.from * 1000), a: clock(next.from), b: clock(next.to) }))}</p>` : on ? "" : `<p>${esc(t("crw_no_watch"))}</p>`}
    ${short === null ? `<p class="sub">${esc(t("crw_rest_none"))}</p>` : day ? noticeHtml(t, { level: "warning", text: t("crw_rest_short", { n: num(Math.floor(day.rest_s / H)), m: num(day.needs_s / H) }) }) : `<p class="sub">${esc(t("crw_rest_ok"))}</p>`}
    ${!cert ? "" : cert < today ? noticeHtml(t, { level: "warning", text: t("crw_cert_ended") }) : `<p class="sub">${esc(t("crw_cert", { day: date(cert) }).replace(/\.\.$/, "."))}</p>`}</section>`;
}
function homeView(): string {
  const v = E.voyage(TRIP)!, k = kept(), a = E.arrival(TRIP, k), off = v.state === "under_way" ? E.offLine(TRIP, k).at(-1) : undefined, b = E.vessel(BOAT)!;
  return `${watchCard()}<section class="mcard" aria-labelledby="vT"><h3 id="vT">${esc(t("crw_voyage", { ref: v.ref }))}</h3><p>${esc(t("crw_boat", { n: 1 }))} · <strong>${esc(t(v.state === "under_way" ? "crw_under_way" : v.state === "in_port" ? "crw_in_port" : v.state === "planned" ? "crw_planned" : "crw_ended"))}</strong></p>${a ? `<p>${esc(t("crw_eta", { time: clock(a.at) }))}</p>` : ""}${off?.what === "left" ? noticeHtml(t, { level: "warning", text: t("crw_off_line", { time: clock(off.t) }) }) : `<p>${esc(t("crw_on_line"))}</p>`}</section>
    <section class="mcard" aria-labelledby="pT"><h3 id="pT">${esc(t("crw_people", { n: num(v.passengers), max: num(b.capacity ?? 0) }))}</h3>${v.over ? noticeHtml(t, { level: "warning", text: t("crw_b_over") }) : ""}<div class="acts"><button class="secondary" data-act="count:on">${esc(t("crw_one_on"))}</button><button class="secondary" data-act="count:off"${v.passengers ? "" : " disabled"}>${esc(t("crw_one_off"))}</button></div></section>
    <div class="stack"><button class="secondary" data-act="view:catch">${esc(t("crw_catch"))}</button><button class="secondary" data-act="view:log">${esc(t("crw_log"))}</button></div>`;
}
/** Kilograms as typed, to the gram, with a comma or a point; null when it is not a weight. Never a decimal number in between. */
const grams = (x: string): number | null => { const m = /^(\d{1,6})(?:[.,](\d{1,3}))?$/.exec(x.trim()); return x.trim() === "" ? 0 : m ? Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0")) : null; };
const kg = (g: number): string => num(g / 1000, 3);
function catchView(): string {
  const all = E.catches.filter((c) => c.voyage === TRIP).slice(-6).reverse();
  return `${backLink()}<h2>${esc(t("crw_catch"))}</h2>${F.area ? noticeHtml(t, { level: "warning", text: t("crw_area") }) : ""}${F.msg ? noticeHtml(t, { level: "error", text: F.msg, field: "species", how: t("fd_type_again") }) : ""}
    ${field("species", t("crw_species"), F.species, t("crw_species_hint"))}${field("kept", t("crw_kept"), F.kept, "12.5", ' inputmode="decimal"')}${field("back", t("crw_back"), F.back, "2", ' inputmode="decimal"')}
    <button class="primary" data-act="add">${esc(t("crw_add"))}</button><section class="mcard">${all.length ? all.map((c) => `<div class="row"><strong>${esc(c.name)}</strong><span>${esc(t("crw_line", { a: kg(c.kept_g), b: kg(c.returned_g) }))}</span><span class="sub">${esc(NAME[c.by] ?? "")} · ${esc(clock(c.t))}</span></div>`).join("") : `<p class="sub">${esc(t("crw_none"))}</p>`}</section>`;
}
/** What stood against leaving when the line was written; never worked out again from today's forecast. */
const stood = (x: string): string => (x === "certificate_expired" ? t("crw_b_expired") : x === "certificate_missing" ? t("crw_b_missing") : x === "over_capacity" ? t("crw_b_over") : x === "rest_short" ? t("crw_b_rest") : `${t("crw_weather")}.`);
/** What a logbook line says. The engine's own words for a warning or an outcome are shown in the reader's language. */
function said(e: VoLogLine): string {
  const over = /^man overboard: (\w+)$/.exec(e.note), m = /^([a-z_]+(?:, [a-z_]+)*): (.*)$/s.exec(e.note);
  if (e.kind === "incident" && over) return `${t("crw_mob")}: ${ending(over[1]!)}`;
  if (e.kind === "departure" && m && m[1]!.split(", ").every((x) => (SEA.before.needs_reason as readonly string[]).includes(x))) return `${m[1]!.split(", ").map(stood).join(" ")} ${m[2]}`;
  return e.note;
}
const kindWord = (k: string): string => (k === "departure" ? t("crw_k_departure") : k === "arrival" ? t("crw_k_arrival") : k === "engine" ? t("crw_k_engine") : k === "watch" ? t("crw_k_watch") : k === "drill" ? t("crw_k_drill") : k === "fuel" ? t("crw_k_fuel") : k === "weather" ? t("crw_weather") : k === "incident" ? t("crw_k_incident") : t("crw_k_other"));
function logView(): string {
  const mine = E.log.filter((x) => x.vessel === BOAT).slice(-8).reverse();
  return `${backLink()}<h2>${esc(t("crw_log"))}</h2><button class="primary" data-act="view:write">${esc(t("crw_write"))}</button><section class="mcard">${mine.length ? mine.map((e) => `<div class="row"><strong>${esc(kindWord(e.kind))} · ${esc(clock(e.t))}</strong><span>${esc(said(e))}</span><span class="sub">${esc(NAME[e.by] ?? "")}${e.corrects ? ` · ${esc(t("crw_corrects"))}` : ""}</span></div>`).join("") : `<p class="sub">${esc(t("crw_none"))}</p>`}</section><p class="sub">${esc(t("crw_sealed"))}</p>`;
}
const KINDS: VoLogKind[] = ["engine", "weather", "watch", "drill", "incident", "other"];
function writeView(): string {
  return `${backLink()}<h2>${esc(t("crw_write"))}</h2>${F.msg ? noticeHtml(t, { level: "error", text: F.msg, field: "note", how: t("fd_type_again") }) : ""}<label class="field" for="kind"><span>${esc(t("crw_kind"))}</span><select id="kind" data-field="kind" data-order="alpha">${KINDS.map((k) => `<option value="${k}"${k === F.kind ? " selected" : ""}${k === "other" ? ' data-place="last"' : ""}>${esc(kindWord(k))}</option>`).join("")}</select></label>${field("note", t("crw_what"), F.note, t("crw_what_hint"))}<button class="primary" data-act="write">${esc(t("save"))}</button><p class="sub">${esc(t("crw_sealed"))}</p>`;
}
function anchorCard(): string {
  const w = watch(); if (!w) return "";
  return E.readWatch(w.id, kept()).map(({ alarm: a }) => `<section class="mcard">${noticeHtml(t, { level: "warning", text: t(a.what === "outside" ? "crw_outside" : "crw_blind", { time: clock(a.what === "outside" ? a.t : a.t - SEA.watch.blind_s) }), how: t("crw_ladder") })}${GATE.open ? `<div class="stack"><button class="secondary" data-act="answer:${a.id}:checked_holding">${esc(t("crw_holding"))}</button><button class="secondary" data-act="answer:${a.id}:moving_on_purpose">${esc(t("crw_moving"))}</button><button class="secondary" data-act="answer:${a.id}:dragging_acted">${esc(t("crw_dragging"))}</button></div>` : ""}</section>`).join("");
}
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "motion.crew_phone", "Crew phone", { short_side: 390, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** A crew member's phone has a touch screen or a keypad with no touch (catalog/devices.v1.json: the staff phone); the panel chooses. */
const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
function draw(): void { if (!TRIP) return; drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): my watch, the catch and the logbook; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: "home", path: PATH, step: S.view === "home" ? undefined : S.view } : null),
    state: S, keys: ["view"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "phone" });
}
function back(): void { F.msg = ""; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = S.view === "write" ? "log" : "home"; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return;
  DEV.draw(el);
  const turned = DM.touch() ? S.turn ?? "upright" : "upright";      // TURN UPDATE 76.8: the phone is tried both ways
  document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: DM.touch() ? "phone.touch" : "phone.keypad", width: 390, height: 844 })));
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-motion")}</span><strong>${esc(t("title"))}</strong>${bar}</header><div class="mobbar"><button class="mobbtn" data-act="mob">${icon("ui-warning")}<span>${esc(t("crw_mob"))}</span></button></div>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${mobView()}${anchorCard()}${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures);
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
}
function body(): string {
  const page = GATE.limited ? `<p class="sub">${esc(t("crw_none"))}</p>` : `${anchorCard()}${S.view === "catch" ? catchView() : S.view === "log" ? logView() : S.view === "write" ? writeView() : homeView()}`;
  return `${mobView()}${page}<p class="sub">${esc(t("crw_rule"))}</p>`;
}
function add(): void {
  const a = grams(F.kept), b = grams(F.back), r = F.species.trim() && a !== null && b !== null ? E.addCatch({ voyage: TRIP, species: F.species, kept_g: a, returned_g: b, place: here() ?? undefined, by: me() }) : { ok: false };
  if (!r.ok) { F.msg = t("crw_bad"); return; }
  const area = "check" in r && !!r.check; clear(); F.area = area;
}
function act(a: string): void {
  if (a === "mob") { press(); draw(); look(); return; }                              // before the lock: one press by anyone, never refused
  if (GATE.act(a)) return;
  const [k = "", v = "", x = ""] = a.split(":");
  if (k === "back") { back(); return; }
  if (k === "mobend" && GATE.open && !GATE.limited) { const m = mob(); if (v === "no") F.end = ""; else if (v !== "yes") F.end = v; else if (m && F.end) { E.closeOverboard(m.id, F.end, me()); F.end = ""; } draw(); return; }   // ending a search is asked twice
  if (!GATE.open || GATE.limited) { draw(); return; }
  if (k === "view") { clear(); S.view = v as View; }
  else if (k === "count") E.count(TRIP, v === "on" ? 1 : 0, v === "off" ? 1 : 0, me());
  else if (k === "add") add();
  else if (k === "write") { if (!F.note.trim()) F.msg = t("crw_what"); else { E.write({ vessel: BOAT, voyage: TRIP, t: then(), kind: F.kind, note: F.note, by: me() }); clear(); S.view = "log"; } }
  else if (k === "answer") E.answerAlarm(watch()?.id ?? "", v, x, me());
  draw();
}
const STATES = ["lock_screen", "duress", "home", "off_watch", "no_watch", "rest_short", "no_rest_rule", "certificate", "too_many", "off_route", "catch", "protected", "catch_wrong", "logbook", "write", "dragged", "no_position", "overboard"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STATES, (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); seed(); S.view = "home"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { seed(k); S.view = ["catch", "protected", "catch_wrong"].includes(k) ? "catch" : k === "logbook" ? "log" : k === "write" ? "write" : "home"; if (k === "protected") { F.species = t("crw_species_hint"); F.kept = "8"; add(); } if (k === "catch_wrong") add(); look(); draw(); }); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const k = el.dataset["field"], v = plain(el.value).slice(0, 200); if (k === "kind") { F.kind = v as VoLogKind; draw(); } else if (k === "species" || k === "kept" || k === "back" || k === "note") F[k] = v; };
  document.addEventListener("input", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; }
    if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); if (c.dataset["ctl"] === "turn") (window as unknown as { __refit: () => void }).__refit(); });
  window.setInterval(() => { S.ticks += 1; const typing = (document.activeElement as HTMLElement | null)?.matches("#screen input, #screen select"); LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); if (S.ticks % 25 === 0) { look(); if (mob() && !typing) draw(); } }, 400);
  const base = Number($("#rig").dataset["width"]) || 400;
  (window as unknown as { __refit: () => void }).__refit = () => { const r = $("#rig"); document.documentElement.style.setProperty("--fit", String(Math.min(1, (r.clientWidth - 8) / (S.turn === "sideways" ? 800 : base)))); };
  addEventListener("resize", () => (window as unknown as { __refit: () => void }).__refit());
  (window as unknown as { __refit: () => void }).__refit();
}
void fitToWidth;
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
