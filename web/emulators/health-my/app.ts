/** My health on a person's own phone (MED, build section 9C; catalog/health.v1.json): free for everyone, for good. The person sees their
 *  medicines and how to take them, their tests, vaccines and allergies; carries an emergency card that anybody can read with no internet;
 *  decides which place may see the record and until when, and stops it in one tap; and sees everybody who has looked. A dangerous result is
 *  told by a clinician first. Everything runs on the real engine (ts/src/medcare.ts LiveMed). Sample data only, never medical advice. The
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
import { LiveCoverDesk } from "../../../ts/src/medcover.js";
import { LiveMed } from "../../../ts/src/medcare.js";
import type { MedRole } from "../../../ts/src/medcare.js";

import { medKeepOrder } from "../../../ts/src/medlab.js";
import { MED_SAMPLE_LIMITS, medSampleTest } from "../../../ts/src/medsample.js";

declare const DATA: Build;
type View = "records" | "card" | "cover" | "sharing" | "looks";
const S: PanelState & { view: View; days: number; place: string; said: string } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "records", days: 7, place: "lake", said: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;

const MY_DAY = 1440, now = (): number => Math.floor(Date.now() / 60_000);
const CARERS: { id: string; name: string; role: MedRole }[] = [{ id: "ama", name: "Ama", role: "doctor" }, { id: "nia", name: "Nia", role: "nurse" }, { id: "rosa", name: "Rosa", role: "reception" }, { id: "paul", name: "Paul", role: "pharmacist" }, { id: "leo", name: "Leo", role: "laboratory" }];
const PLACES = ["lake", "north"] as const, KEEP = [1, 7, 30] as const;
let M: LiveMed, P = "", BORN = 0, DESK: LiveCoverDesk;
const coverDay = (): number => Math.floor(Date.now() / 86_400_000), MEMBER = "M-1041";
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
  const d = coverDay(); DESK = new LiveCoverDesk([{ id: "Ines", insurer: "sample", role: "senior" }], coverDay); DESK.plan("Ines", { insurer: "sample", id: "std", pays_bp: { C1: 8_000, L1: 8_000 }, needs_yes: [], limit_cents: 150_000 }); DESK.L.issue("Ines", { insurer: "sample", member: MEMBER, plan: "std", from: d - 300, paid_to: d + 200, grace: 15 });
  for (const [id, code, cents, ago] of [["K-1", "C1", 5_000, 6], ["K-2", "L1", 9_000, 5], ["K-3", "C1", 5_000, 1]] as const) DESK.L.send({ id, insurer: "sample", member: MEMBER, place: "north", code, day: d - ago, cents }); DESK.decide("Ines", "K-1", "approved"); DESK.decide("Ines", "K-2", "refused", { why: t("mh_cv_why") });
  clock.on = false; M.share(P, "north", now() + 5 * MY_DAY, `person:${P}`);
}
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
/** A value with its unit, in the reader's own way of writing numbers. */
const val = (x: string, v: number): string => { const m = medSampleTest(x), n = new Intl.NumberFormat(C.locale(), { minimumFractionDigits: m.places, maximumFractionDigits: m.places }).format(v / 10 ** m.places); return medKeepOrder(`${n} ${m.unit}`, W.dir()); };
const day = (m: number): string => C.date(m * 60_000);
const placeWord = (p: string): string => t(p === "lake" ? "mh_p_lake" : "mh_p_north");
const roleWord = (r: MedRole): string => t(r === "doctor" ? "role_doctor" : r === "nurse" ? "role_nurse" : r === "reception" ? "role_reception" : r === "pharmacist" ? "role_pharmacist" : "role_laboratory");
const testWord = (x: string): string => t(x === "potassium" ? "mh_t_potassium" : "mh_t_glucose");
const vaccineWord = (x: string): string => t(x === "measles" ? "mh_v_measles" : "mh_v_tetanus");
const until = (p: string): number => Number(M.of(P, "share").filter((o) => o.d.place === p).at(-1)?.d.until ?? 0);
const row = (a: string, b: string, more = ""): string => `<li class="mrow"><div><strong>${esc(a)}</strong>${b ? `<span>${esc(b)}</span>` : ""}</div>${more}</li>`;
const card = (id: string, title: string, body: string): string => `<section class="mcard" aria-labelledby="m_${id}"><h3 id="m_${id}">${esc(title)}</h3>${body}</section>`;
const ul = (rows: string[], none: string): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="note">${esc(none)}</p>`);

function records(): string {
  const al = M.allergies(P);
  return `${al.length ? alertNoteHtml(t, { word: "allergy", text: al.join(", "), how: t("mh_allergic_how") }) : ""}
    ${card("meds", t("mh_medicines"), ul(M.rx(P).map((x) => row(`${x.item} · ${num(x.qty)}`, x.how ?? "")), t("mh_none")))}
    ${card("tests", t("mh_tests"), ul(M.orders(P).map((o) => row(testWord(o.test), o.result === null ? t("mh_waiting") : o.critical && !o.confirmed ? t("mh_talk_first") : `${t("mh_result")}: ${val(o.test, o.result)}`)), t("mh_none")))}
    ${card("vaccines", t("mh_vaccines"), ul(M.vaccineDates(P, BORN, DATES).map((v) => row(vaccineWord(v.vaccine), v.done ? "" : t("mh_due", { day: day(v.due) }), v.done ? `<span class="tag">${esc(t("mh_done"))}</span>` : "")), t("mh_none")))}`;
}
function emergency(): string {
  const c = LiveMed.readCard(M.card(P)); if (!c.ok) return "";
  const dl = [[t("mh_blood"), c.blood_group], [t("mh_allergies"), c.allergies.join(", ")], [t("mh_medicines"), c.medicines.join(", ")], [t("mh_contact"), c.contact]] as const;
  // Any phone's camera shows plain words first; the last line is for a clinic's own reader. The longest that still fits is used.
  const words = [t("mh_card"), ...dl.map(([a, b]) => `${a}: ${b || t("mh_none")}`)].join("\n");
  const code = qrSvg(`${words}\n${M.card(P)}`, t("mh_card"), esc) || qrSvg(words, t("mh_card"), esc) || qrSvg(M.card(P), t("mh_card"), esc);
  return `<p class="note">${esc(t("mh_card_note"))}</p><div class="qr">${code}</div><dl class="mdl">${dl.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b || t("mh_none"))}</dd>`).join("")}</dl>`;
}
/** The person's own cover, exactly as the insurer issued it, and every answer with the name of who gave it. */
function cover(): string {
  const m = DESK.L.members.get(`sample/${MEMBER}`)!, dt = (d: number): string => day(d * MY_DAY + 720), left = DESK.L.check("sample", MEMBER, "C1").left_cents ?? 0;
  const dl = [[t("mh_cv_number"), MEMBER], [t("mh_cv_left"), C.money(left)]] as const;
  const claims = DESK.claimsOf("sample").map((c) => { const look = DESK.appeals.get(c.id)?.open, w = look ? t("mh_cv_again") : c.state === "refused" ? t("mh_cv_no") : c.state === "sent" ? t("mh_cv_wait") : t("mh_cv_yes");
    return row(`${t(c.code === "C1" ? "mh_cv_visit" : "mh_tests")} · ${C.money(c.cents)}`, [dt(c.day), c.why ? `${c.by}: ${c.why}` : c.pays ? `${t("mh_cv_pays")} ${C.money(c.pays)}` : ""].filter(Boolean).join(" · "), c.state === "refused" && !look ? `<button class="secondary" data-act="look:${esc(c.id)}">${esc(t("mh_cv_look"))}</button>` : `<span class="tag">${esc(w)}</span>`); });
  return `${card("cover", t("mh_cv_insurer"), `<dl class="mdl">${dl.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl><p>${esc(t("mh_cv_until", { day: dt(m.paid_to) }))}</p>`)}${card("claims", t("mh_cv_claims"), ul(claims, t("mh_none")))}<p class="note">${esc(t("mh_cv_note"))}</p>`;
}
function sharing(): string {
  const on = PLACES.filter((p) => M.shared(P, p)), off = PLACES.filter((p) => !M.shared(P, p));
  return `<p class="note">${esc(t("mh_share_note"))}</p>${card("on", t("mh_can_see"), ul(on.map((p) => row(placeWord(p), t("mh_until", { day: day(until(p)) }), `<button class="secondary" data-act="stop:${p}">${esc(t("mh_stop"))}</button>`)), t("mh_nobody")))}
    ${off.length ? card("off", t("mh_let"), `<div class="days" role="group" aria-label="${esc(t("mh_let"))}">${KEEP.map((d) => `<button class="secondary" data-act="days:${d}" aria-pressed="${S.days === d}">${esc(t(d === 1 ? "mh_day" : d === 7 ? "mh_week" : "mh_month"))}</button>`).join("")}</div>${ul(off.map((p) => row(placeWord(p), "", `<button class="primary" data-act="share:${p}">${esc(t("mh_share"))}</button>`)), "")}`) : ""}
    <button class="secondary" data-act="view:looks">${icon("ui-user")}<span>${esc(t("mh_looks"))}</span></button>`;
}
function looks(): string {
  const l = [...M.looks(P)].reverse();
  return `${ul(l.map((x) => { const w = CARERS.find((c) => c.id === x.by); return row(`${w?.name ?? ""} · ${w ? roleWord(w.role) : ""}`, `${day(x.at)}, ${C.clock(x.at * 60_000)}`, x.odd ? `<span class="tag odd">${esc(t("mh_odd"))}</span>` : ""); }), t("mh_none"))}${l.some((x) => x.odd) ? `<button class="secondary" data-act="ask">${esc(t("mh_ask"))}</button>` : ""}`;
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
  el.innerHTML = `<header class="rtop"><strong>${esc(t("mh_title"))}</strong><span class="net${S.online ? "" : " off"}">${esc(t(S.online ? "online" : "offline"))}</span></header><div class="rbody" data-wait-area data-shape="list"><h2>${esc(tabWord(S.view))}</h2>${S.said ? noticeHtml(t, { level: "success", text: S.said }) : ""}${body}<p class="note">${esc(t("mh_sample"))}</p></div>
    <nav class="mtabs" aria-label="${esc(t("mh_title"))}" data-order="fixed" data-why="most_used">${MY_TABS.map(([v]) => `<button data-act="view:${v}" aria-current="${S.view === v ? "page" : v === "sharing" && S.view === "looks" ? "true" : "false"}">${icon(v === "records" ? "ui-doc" : v === "card" ? "ui-qr" : v === "cover" ? "ui-pay-card" : "ui-lock")}<span>${esc(tabWord(v))}</span></button>`).join("")}</nav>`;
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://account.lynkomni.com${PATH[S.view]}`;
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
function act(a: string): void {
  const [k = "", v = ""] = a.split(":"), who = `person:${P}`; S.said = "";
  if (k === "view") { S.view = v as View; const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; }
  else if (k === "days") S.days = Number(v);
  else if (k === "share") { if (M.share(P, v, now() + S.days * MY_DAY, who).ok) S.said = t("mh_shared", { place: placeWord(v), day: day(now() + S.days * MY_DAY) }); }
  else if (k === "stop") { if (M.stop(P, v, who).ok) S.said = t(S.online ? "mh_stopped" : "mh_stop_queued", { place: placeWord(v) }); }
  else if (k === "look") { if (DESK.askAppeal(v, t("mh_cv_look")).ok) S.said = t("mh_cv_again"); }
  else if (k === "ask") S.said = t("mh_asked");
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  stateButtons($("#stateButtons"), ["records", "card", "cover", "sharing", "looks"], (k) => { seed(); S.said = ""; S.view = k as View; draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (!DEV.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); if (c.dataset["ctl"] === "lang") seed(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  REFIT = fitRig($("#rig"), 400); turnNow();
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.view, path: PATH[S.view] }), state: S, keys: ["view"], draw: () => { S.said = ""; draw(); }, scroll: () => document.querySelector<HTMLElement>("#screen .rbody"), device: "phone" });
}
main();
watchNames(document.body, () => t);
