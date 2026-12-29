/** My health on a person's own phone (MED, build section 9C; catalog/health.v1.json): free for everyone, for good. The person sees their
 *  medicines and how to take them, their tests, vaccines and allergies; carries an emergency card that anybody can read with no internet;
 *  decides which place may see the record and until when, and stops it in one tap; and sees everybody who has looked. A dangerous result is
 *  told by a clinician first. What the phone knows it reads from the cloud and keeps, with its day (ts/src/medmine.ts). Sample data only, never medical advice. The
 *  product's name and mark wait for the lawyer (ledger item medix_name_clearance), so neither is shown here. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, Words, applyRoot, esc, fitRig, panelChange, panelHtml, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { watchNames } from "../../../ts/src/names.js";
import { qrSvg } from "../../../ts/src/qr.js";
import { LiveMed } from "../../../ts/src/medcare.js";
import { LiveMedMine, MedSandMine } from "../../../ts/src/medmine.js";
import type { MedMyClaim } from "../../../ts/src/meddoor.js";
import { medDrawSoon } from "../../../ts/src/medalert.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { randomBelow } from "../../../ts/src/emulator.js";
import type { MedRole } from "../../../ts/src/medcare.js";

import { medKeepOrder } from "../../../ts/src/medlab.js";
import { MED_SAMPLE_LIMITS, medSampleTest } from "../../../ts/src/medsample.js";

declare const DATA: Build;
type View = "records" | "card" | "cover" | "sharing" | "looks";
const S: PanelState & { view: View; days: number; place: string; said: string; code: string; msg: { text: string; how: string } | null; card: string } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "records", days: 7, place: "lake", said: "", code: "", msg: null, card: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;

const MY_DAY = 1440, now = (): number => Math.floor(Date.now() / 60_000);
const CARERS: { id: string; name: string; role: MedRole }[] = [{ id: "ama", name: "Ama", role: "doctor" }, { id: "nia", name: "Nia", role: "nurse" }, { id: "rosa", name: "Rosa", role: "reception" }, { id: "paul", name: "Paul", role: "pharmacist" }, { id: "leo", name: "Leo", role: "laboratory" }];
const PLACES = ["lake", "north"] as const, KEEP = [1, 7, 30] as const;
let M: LiveMed, P = "", BORN = 0, SAND: MedSandMine, MINE: LiveMedMine, WHOLE = new Set<string>();
const CODE = "K7P2M9QRT4", secs = (): number => Math.floor(Date.now() / 1000);
const coverDay = (): number => Math.floor(Date.now() / 86_400_000);
/** The ministry's own dates come from the country; here a sample of them. */
const DATES = [{ vaccine: "tetanus", dose: 1, day: 30 }, { vaccine: "measles", dose: 1, day: 270 }] as const;
function seed(): void {
  const start = now() - 6 * MY_DAY; let at = start; const clock = { on: true };
  M = new LiveMed("my", CARERS.map((x) => ({ id: x.id, role: x.role })), () => (clock.on ? at : now()), { list: { day: at, of: { Paracetamol: [] }, clash: [] }, limits: MED_SAMPLE_LIMITS });
  const r = M.register("rosa", { ref: "vault-1" }); if (!r.ok) return; P = r.p; BORN = now() - 200 * MY_DAY;
  M.setField("rosa", P, "blood_group", "O+"); M.setField("rosa", P, "contact", "Jean, +237 6 70 00 00 00"); M.allergy("nia", P, "penicillin");
  M.receive("paul", "Paracetamol", "P-220", 500, now() + 90 * MY_DAY); M.receive("paul", "tetanus", "T-1", 5, now() + 90 * MY_DAY); M.vaccinate("nia", P, "tetanus");
  at += 5; M.note("ama", P, "Cough"); const rx = M.prescribe("ama", P, "Paracetamol", 20, undefined, t("mh_take_hint")); at += 5; if (rx.ok) M.dispense("paul", rx.id);
  const a = M.order("ama", P, "glucose"), b = M.order("ama", P, "potassium"); at += MY_DAY; if (a.ok) { M.result("leo", a.id, 92); M.confirm("ama", a.id); } if (b.ok) M.result("leo", b.id, 68);
  at += 60; M.view("ama", P); at += 2 * MY_DAY; M.view("rosa", P);          // nobody treated her that day: an odd look
  clock.on = false;
  // the cloud, played here: this person's record at North Clinic, and a code that brings the one of Lake Hospital
  SAND = new MedSandMine(() => S.online, secs, () => Array.from({ length: 16 }, () => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[randomBelow(30)]).join(""));
  const told = new Set(M.orders(P).filter((o) => o.critical && !o.confirmed).map((o) => o.id));
  SAND.records = [{ place: "north", p: P, entries: M.of(P).filter((o) => o.kind !== "look").map((o) => (o.kind === "result" && told.has(String(o.d.order)) ? { ...o, d: { order: o.d.order, a_person_will_call: true } } : o)) }];
  SAND.seen = [...M.looks(P)].reverse().map((x) => { const w = CARERS.find((c) => c.id === x.by); return { place: "north", by: x.by, at: x.at * 60, what: "record" as const, why: null, role: w?.role ?? null, name: w?.name ?? null, odd: x.odd }; });
  const d = coverDay(), claim = (id: string, code: string, cents: number, ago: number, state: string, more: Partial<MedMyClaim> = {}): MedMyClaim => ({ place: "north", insurer: "sample", id, code, day: d - ago, cents, state, pays: null, why: null, name: null, asked: false, ...more });
  SAND.sure = { covers: [{ insurer: "sample", member: "M-1041", state: "covered", paid_to: d + 200, left_cents: 146_000 }],
    claims: [claim("K-3", "C1", 5_000, 1, "sent"), claim("K-2", "L1", 9_000, 5, "refused", { why: t("mh_cv_why"), name: "Ines" }), claim("K-1", "C1", 5_000, 6, "approved", { pays: 4_000, name: "Ines" })] };
  SAND.codes.set(CODE, { place: "lake", p: "L1", entries: [{ id: "lk:1", at: start - 90 * MY_DAY, by: "x", p: "L1", kind: "allergy", d: { to: "latex" } }] });
  MINE = new LiveMedMine(SAND, () => S.online, secs, { cover: structuredClone(SAND.sure), records: structuredClone(SAND.records), looks: structuredClone(SAND.seen), shares: [], at: secs() - 3 * 3600, out: [], asked: [] }); whole(); S.code = ""; S.msg = null; S.card = "";
}
/** All places together, as one record of one person: the page reads this and never the clinic's own tablet. */
function whole(): void { M = new LiveMed("my", [], now); WHOLE = new Set(); for (const x of MINE.records()) { for (const c of x.called) WHOLE.add(c); M.log.join(x.M.log.all().map((o) => ({ ...o, p: "me" }))); } P = "me"; }
/** Reads anew, and sends what waits. The page follows, never under a finger. */
async function round(): Promise<void> { if (await MINE.round()) { whole(); settled(); medDrawSoon(() => $("#screen"), draw); } }
let TOLD: { place: string; what: "share" | "stop" } | null = null;
/** The sentence that something is done, only once the cloud has it. */
function settled(): void {
  if (!TOLD || MINE.waits(TOLD.place)) return; const { place, what } = TOLD, on = MINE.shares().find((x) => x.place === place), no = MINE.no.get(place); TOLD = null;
  if (no) S.msg = { text: t(no === "soon" ? "mh_soon" : "mh_not_taken"), how: placeWord(place) }; else if (what === "share" && on) S.said = t("mh_shared", { place: placeWord(place), day: day(on.until / 60) }); else if (what === "stop" && !on) S.said = t("mh_stopped", { place: placeWord(place) });
}
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
/** A value with its unit, in the reader's own way of writing numbers. */
const val = (x: string, v: number): string => { const m = medSampleTest(x), n = new Intl.NumberFormat(C.locale(), { minimumFractionDigits: m.places, maximumFractionDigits: m.places }).format(v / 10 ** m.places); return medKeepOrder(`${n} ${m.unit}`, W.dir()); };
const day = (m: number): string => C.date(m * 60_000);
const placeWord = (p: string): string => t(p === "lake" ? "mh_p_lake" : "mh_p_north");
const roleWord = (r: MedRole): string => t(r === "doctor" ? "role_doctor" : r === "nurse" ? "role_nurse" : r === "reception" ? "role_reception" : r === "pharmacist" ? "role_pharmacist" : "role_laboratory");
const testWord = (x: string): string => t(x === "potassium" ? "mh_t_potassium" : "mh_t_glucose");
const vaccineWord = (x: string): string => t(x === "measles" ? "mh_v_measles" : "mh_v_tetanus");
const row = (a: string, b: string, more = ""): string => `<li class="mrow"><div><strong>${esc(a)}</strong>${b ? `<span>${esc(b)}</span>` : ""}</div>${more}</li>`;
const card = (id: string, title: string, body: string): string => `<section class="mcard" aria-labelledby="m_${id}"><h3 id="m_${id}">${esc(title)}</h3>${body}</section>`;
const ul = (rows: string[], none: string): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="note">${esc(none)}</p>`);

function records(): string {
  const al = M.allergies(P);
  return `${al.length ? alertNoteHtml(t, { word: "allergy", text: al.join(", "), how: t("mh_allergic_how") }) : ""}
    ${card("meds", t("mh_medicines"), ul(M.rx(P).map((x) => row(`${x.item} · ${num(x.qty)}`, x.how ?? "")), t("mh_none")))}
    ${card("tests", t("mh_tests"), ul(M.orders(P).map((o) => row(testWord(o.test), WHOLE.has(o.id) ? t("mh_talk_first") : o.result === null ? t("mh_waiting") : `${t("mh_result")}: ${val(o.test, o.result)}`)), t("mh_none")))}
    ${card("vaccines", t("mh_vaccines"), ul(M.vaccineDates(P, BORN, DATES).map((v) => row(vaccineWord(v.vaccine), v.done ? "" : t("mh_due", { day: day(v.due) }), v.done ? `<span class="tag">${esc(t("mh_done"))}</span>` : "")), t("mh_none")))}
    ${card("places", t("mh_places"), `${ul(MINE.records().map((x) => row(placeWord(x.place), "")), t("mh_none"))}<p class="note">${esc(t("mh_link"))}</p>
      <label class="mfield" for="f_code"><span>${esc(t("mh_code"))}</span><input id="f_code" data-field="code" data-sensitive value="${esc(S.code)}" maxlength="14" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
      <div class="macts"><button class="primary" data-act="link" data-saves>${esc(t("mh_add"))}</button><button class="secondary" data-act="sample">${esc(t("mh_sample_code"))}</button></div>`)}`;
}
/** The picture of the card is drawn once for what stands on it, while the phone has nothing else to do, so the card opens at once. */
let QR = { key: "", svg: "" };
function emergency(): string {
  const c = LiveMed.readCard(M.card(P)); if (!c.ok) return "";
  const dl = [[t("mh_blood"), c.blood_group], [t("mh_allergies"), c.allergies.join(", ")], [t("mh_medicines"), c.medicines.join(", ")], [t("mh_contact"), c.contact]] as const;
  // Any phone's camera shows plain words first; the last line is for a clinic's own reader. The longest that still fits is used.
  const words = [t("mh_card"), ...dl.map(([a, b]) => `${a}: ${b || t("mh_none")}`)].join("\n");
  const key = `${words}\n${M.card(P)}`; if (QR.key !== key) QR = { key, svg: qrSvg(key, t("mh_card"), esc) || qrSvg(words, t("mh_card"), esc) || qrSvg(M.card(P), t("mh_card"), esc) }; const code = QR.svg;
  return `<p class="note">${esc(t("mh_card_note"))}</p><div class="qr">${code}</div><dl class="mdl">${dl.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b || t("mh_none"))}</dd>`).join("")}</dl>
    ${card("code", t("mh_cc"), `<p class="note">${esc(t("mh_cc_old"))}</p>${S.card ? `<p class="bigcode" dir="ltr" data-sensitive>${esc(S.card.replace(/(.{4})(?=.)/g, "$1 "))}</p>` : ""}<button class="secondary" data-act="newcard">${esc(t("mh_cc_new"))}</button>`)}`;
}
/** The person's own cover as the insurer has it, and every answer with the name of who gave it. What is left is shown only while the
 *  plan counts, and "asked to look again" only once the clinic's billing really has it. */
function cover(): string {
  const { covers, claims } = MINE.cover(), dt = (d: number): string => day(d * MY_DAY + 720);
  const what = (c: MedMyClaim): string => (c.code === "C1" ? t("mh_cv_visit") : c.code === "L1" ? t("mh_tests") : c.code === "M1" ? t("mh_medicines") : c.code);
  const word = (c: MedMyClaim): string => t(c.state === "appealed" ? "mh_cv_again" : c.state === "refused" ? "mh_cv_no" : c.state === "paid" ? "mh_cv_paid" : c.state === "approved" || c.state === "part_approved" ? "mh_cv_yes" : "mh_cv_wait");
  const own = covers.map((x, n) => { const on = x.state === "covered" || x.state === "grace", dl = [[t("mh_cv_number"), x.member], ...(on && x.left_cents !== null ? [[t("mh_cv_left"), C.money(x.left_cents)]] : [])] as const;
    return card(`cover${n}`, t("mh_cv_insurer"), `${x.state ? `<p><span class="tag">${esc(t(x.state === "covered" ? "mh_cv_covered" : x.state === "grace" ? "mh_cv_late" : x.state === "unknown" ? "mh_cv_unknown" : "mh_cv_ended"))}</span></p>` : ""}<dl class="mdl">${dl.map(([a, b]) => `<dt>${esc(a!)}</dt><dd>${esc(b!)}</dd>`).join("")}</dl>${on && x.paid_to !== null ? `<p>${esc(t("mh_cv_until", { day: dt(x.paid_to) }))}</p>` : ""}`); }).join("");
  const rows = claims.map((c) => { const again = c.state === "refused" ? MINE.looksAgain(c.place, c.id) : null, open = c.state === "refused" && (again === null || again === "no");
    const said = [dt(c.day), c.why ? [c.name, c.why].filter(Boolean).join(": ") : c.pays ? `${c.name ? `${c.name}: ` : ""}${t("mh_cv_pays")} ${C.money(c.pays)}` : ""].filter(Boolean).join(" · ");
    return row(`${what(c)} · ${C.money(c.cents)}`, said, `<span class="tag">${esc(again === "waits" ? t("mh_waits") : again === "asked" ? t("mh_cv_again") : again === "no" ? t("mh_not_taken") : word(c))}</span>${open ? `<button class="secondary" data-act="look:${esc(c.id)}">${esc(t("mh_cv_look"))}</button>` : ""}`); });
  return `${own || `<p class="note">${esc(t("mh_none"))}</p>`}${card("claims", t("mh_cv_claims"), ul(rows, t("mh_none")))}<p class="note">${esc(t("mh_cv_note"))}</p>`;
}
function sharing(): string {
  const on = MINE.shares(), mine = new Set(MINE.records().map((x) => x.place)), off = PLACES.filter((p) => !mine.has(p) && !on.some((x) => x.place === p)), waits = `<span class="tag">${esc(t("mh_waits"))}</span>`;
  return `<p class="note">${esc(t("mh_share_note"))}</p>${card("on", t("mh_can_see"), ul(on.map((x) => row(placeWord(x.place), x.stopping ? t("mh_stop_queued", { place: placeWord(x.place) }) : t("mh_until", { day: day(x.until / 60) }), x.stopping ? waits : `<button class="secondary" data-act="stop:${x.place}">${esc(t("mh_stop"))}</button>`)), t("mh_nobody")))}
    ${off.length ? card("off", t("mh_let"), `<div class="days" role="group" aria-label="${esc(t("mh_let"))}">${KEEP.map((d) => `<button class="secondary" data-act="days:${d}" aria-pressed="${S.days === d}">${esc(t(d === 1 ? "mh_day" : d === 7 ? "mh_week" : "mh_month"))}</button>`).join("")}</div>${ul(off.map((p) => row(placeWord(p), "", MINE.waits(p) === "share" ? `${waits}<button class="secondary" data-act="stop:${p}">${esc(t("mh_stop"))}</button>` : `<button class="primary" data-act="share:${p}">${esc(t("mh_share"))}</button>`)), "")}`) : ""}
    <button class="secondary" data-act="view:looks">${icon("ui-user")}<span>${esc(t("mh_looks"))}</span></button>`;
}
function looks(): string {
  const l = MINE.looks(), ask = l.filter((x) => x.odd && !MINE.askedWhy(x));
  return `${ul(l.map((x) => row([x.name ?? "", x.role ? roleWord(x.role as MedRole) : ""].filter(Boolean).join(" · ") || placeWord(x.place), [`${day(x.at / 60)}, ${C.clock(x.at * 1000)}`, x.what === "emergency" ? `${t("mh_card_open")}${x.why ? `: ${x.why}` : ""}` : ""].filter(Boolean).join(" · "), x.odd ? `<span class="tag odd">${esc(t("mh_odd"))}</span>` : "")), t("mh_none"))}${ask.length ? `<button class="secondary" data-act="ask">${esc(t("mh_ask"))}</button>` : l.some((x) => x.odd) ? `<p class="note">${esc(t("mh_asked"))}${MINE.keep().out.some((x) => x.do === "why") ? ` ${esc(t("mh_waits"))}.` : ""}</p>` : ""}`;
}
const MY_TABS: readonly [View, string][] = [["records", "mh_records"], ["card", "mh_card"], ["cover", "mh_cover"], ["sharing", "mh_sharing"]];
const PATH: Record<View, string> = { records: "/health", card: "/health/card", cover: "/health/cover", sharing: "/health/sharing", looks: "/health/looks" };
const tabWord = (v: View): string => t(v === "records" ? "mh_records" : v === "card" ? "mh_card" : v === "cover" ? "mh_cover" : v === "sharing" ? "mh_sharing" : "mh_looks");

const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { if (TRAIL?.canBack()) TRAIL.back(); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null, REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".phone"), screens: [$("#screen")], turn: S.turn, width: 400, sidewaysWidth: 800, shape: { width: 390, height: 844, device: "phone" } }, REFIT);
function draw(): void {
  const el = $("#screen"); if (!el) return; const keep = el.querySelector(".rbody")?.scrollTop ?? 0;
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const body = S.view === "card" ? emergency() : S.view === "cover" ? cover() : S.view === "sharing" ? sharing() : S.view === "looks" ? looks() : records();
  el.innerHTML = `<header class="rtop"><strong>${esc(t("mh_title"))}</strong><span class="net${S.online ? "" : " off"}">${esc(t(S.online ? "online" : "offline"))}</span></header><div class="rbody" data-wait-area data-shape="list"><h2>${esc(tabWord(S.view))}</h2>${S.online ? "" : `<p class="note" role="status">${esc(t("mh_read", { date: `${day(MINE.at / 60)}, ${C.clock(MINE.at * 1000)}` }))}</p>`}${S.said ? noticeHtml(t, { level: "success", text: S.said }) : ""}${S.msg ? noticeHtml(t, { level: "error", text: S.msg.text, how: S.msg.how }) : ""}${body}<p class="note">${esc(t("mh_sample"))}</p></div>
    <nav class="mtabs" aria-label="${esc(t("mh_title"))}" data-order="fixed" data-why="most_used">${MY_TABS.map(([v]) => `<button data-act="view:${v}" aria-current="${S.view === v ? "page" : v === "sharing" && S.view === "looks" ? "true" : "false"}">${icon(v === "records" ? "ui-doc" : v === "card" ? "ui-qr" : v === "cover" ? "ui-pay-card" : "ui-lock")}<span>${esc(tabWord(v))}</span></button>`).join("")}</nav>`;
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://account.lynkomni.com${PATH[S.view]}`;
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
function act(a: string): void {
  const [k = "", v = ""] = a.split(":"), at = secs(); S.said = ""; S.msg = null;
  if (k === "view") { S.view = v as View; S.card = ""; const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; }
  else if (k === "days") S.days = Number(v);
  else if (k === "share") { MINE.share(v, at + S.days * 86_400); TOLD = { place: v, what: "share" }; }
  else if (k === "stop") { MINE.stop(v); TOLD = { place: v, what: "stop" }; if (!MINE.waits(v)) TOLD = null; }
  else if (k === "sample") S.code = CODE;
  else if (k === "link") { if (!S.code.trim()) S.msg = { text: t("mh_code"), how: t("mh_link") }; else void MINE.link(S.code).then((r) => { if (r.ok) { S.code = ""; whole(); } else S.msg = no(r.why); draw(); }); }
  else if (k === "newcard") void MINE.card().then((r) => { if (r.ok) S.card = r.code; else S.msg = no(r.why); draw(); });
  else if (k === "look") { const c = MINE.cover().claims.find((x) => x.id === v); if (c) MINE.lookAgain(c.place, c.id); }
  else if (k === "ask") for (const x of MINE.looks()) if (x.odd) MINE.why(x);
  draw(); if (k !== "view" && k !== "days") void round();   // looking at another page never waits for the cloud
}
const no = (why: string): { text: string; how: string } => (why === "offline" ? { text: t("offline"), how: t("fd_go_online") } : why === "wait" ? { text: t("mh_code_bad"), how: t("fd_wait_retry") } : why === "unknown" ? { text: t("mh_code_bad"), how: t("mh_link") } : { text: t("mh_not_taken"), how: t("fd_try_again") });
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  stateButtons($("#stateButtons"), ["records", "card", "cover", "sharing", "cover_waits", "looks", "waits_to_go", "not_accepted"], (k) => { S.online = k !== "waits_to_go" && k !== "cover_waits"; panel(); seed(); S.said = ""; TOLD = null; S.view = k === "waits_to_go" || k === "not_accepted" ? "sharing" : k === "cover_waits" ? "cover" : k as View; if (k === "cover_waits") act("look:K-2"); if (k === "not_accepted") SAND.no.set("lake", "soon"); draw(); if (S.view === "sharing" && k !== "sharing") act("share:lake"); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (!DEV.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el.dataset?.["field"] === "code") S.code = el.value.slice(0, 14); });
  window.setInterval(() => { void round(); }, 5000); (window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200)))(() => { emergency(); });
  new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); if (c.dataset["ctl"] === "lang") seed(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  REFIT = fitRig($("#rig"), 400); turnNow();
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.view, path: PATH[S.view] }), state: S, keys: ["view"], draw: () => { S.said = ""; draw(); }, scroll: () => document.querySelector<HTMLElement>("#screen .rbody"), device: "phone" });
}
main();
watchNames(document.body, () => t);
