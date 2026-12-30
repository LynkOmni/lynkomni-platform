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
import { HEALTH_REG } from "../../../ts/src/health.generated.js";
import { deliverOutput, outputsHtml } from "../../../ts/src/outputs.js";
import type { DocSection, OutDoc, OutputKind } from "../../../ts/src/outputs.js";
import type { MedWrong } from "../../../ts/src/medmine.js";
import { LiveMedMine, MED_WRONG, MedSandMine } from "../../../ts/src/medmine.js";
import { medValueText } from "../../../ts/src/medlab.js";
import { medUsual } from "../../../ts/src/medmine.js";
import type { MedMyTest } from "../../../ts/src/medmine.js";
import type { MedFound } from "../../../ts/src/meddoor.js";
import type { MedMyClaim } from "../../../ts/src/meddoor.js";
import { medDrawSoon } from "../../../ts/src/medalert.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { randomBelow } from "../../../ts/src/emulator.js";
import type { MedRole } from "../../../ts/src/medcare.js";

import { medKeepOrder } from "../../../ts/src/medlab.js";
import { MED_SAMPLE_LIMITS, MED_SAMPLE_TESTS } from "../../../ts/src/medsample.js";

declare const DATA: Build;
type View = "records" | "visits" | "visit" | "test" | "card" | "cover" | "sharing" | "looks";
const S: PanelState & { view: View; days: number; place: string; said: string; code: string; id: string; find: string; found: MedFound[] | null; msg: { text: string; how: string } | null; card: string; who: string; child: boolean; wrong: boolean; show: boolean } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "records", days: 7, place: "lake", said: "", code: "", id: "", find: "", found: null, msg: null, card: "", who: "", child: false, wrong: false, show: false };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;

const MY_DAY = 1440, now = (): number => Math.floor(Date.now() / 60_000);
const CARERS: { id: string; name: string; role: MedRole }[] = [{ id: "ama", name: "Ama", role: "doctor" }, { id: "nia", name: "Nia", role: "nurse" }, { id: "rosa", name: "Rosa", role: "reception" }, { id: "paul", name: "Paul", role: "pharmacist" }, { id: "leo", name: "Leo", role: "laboratory" }];
const KEEP = [1, 7, 30] as const;
let ME: LiveMedMine, M: LiveMed, P = "", SAND: MedSandMine, MINE: LiveMedMine, WHOLE = new Set<string>(); const KIDS = new Map<string, LiveMedMine>();
const CODE = "K7P2M9QRT4", secs = (): number => Math.floor(Date.now() / 1000);
const coverDay = (): number => Math.floor(Date.now() / 86_400_000);
/** The ministry's own dates come from the country; here a sample of them. */
const DATES = [{ vaccine: "tetanus", dose: 1, day: 30 }, { vaccine: "measles", dose: 1, day: 270 }] as const;
function seed(): void {
  const start = now() - 6 * MY_DAY; let at = start; const clock = { on: true };
  M = new LiveMed("my", CARERS.map((x) => ({ id: x.id, role: x.role })), () => (clock.on ? at : now()), { list: { day: at, of: { Paracetamol: [] }, clash: [] }, limits: MED_SAMPLE_LIMITS, tests: MED_SAMPLE_TESTS });
  const r = M.register("rosa", { ref: "vault-1" }); if (!r.ok) return; P = r.p; M.setField("rosa", P, "born", new Date((now() - 200 * MY_DAY) * 60_000).toISOString().slice(0, 10));
  M.setField("rosa", P, "blood_group", "O+"); M.setField("rosa", P, "contact", "Jean, +237 6 70 00 00 00"); M.allergy("nia", P, "penicillin");
  M.receive("paul", "Paracetamol", "P-220", 500, now() + 90 * MY_DAY); M.receive("paul", "tetanus", "T-1", 5, now() + 90 * MY_DAY); M.vaccinate("nia", P, "tetanus");
  at += 5; M.signs("nia", P, { pulse: 84, breaths: 16 }, "green"); M.note("ama", P, t("mh_note_sample")); M.problem("ama", P, t("mh_ill_hint")); const rx = M.prescribe("ama", P, "Paracetamol", 20, undefined, t("mh_take_hint")); at += 5; if (rx.ok) M.dispense("paul", rx.id);
  const a = M.order("ama", P, "glucose"), b = M.order("ama", P, "potassium"); at += MY_DAY; if (a.ok) { M.result("leo", a.id, 92); M.confirm("ama", a.id); } if (b.ok) M.result("leo", b.id, 68);
  // the bill of that visit: the insurer paid its part, the rest is still open
  { const b = M.bill("rosa", P, [{ code: "C1", what: t("mh_cv_visit"), n: 1, cents: 5_000 }, { code: "L1", what: t("mh_t_glucose"), n: 1, cents: 2_000 }]); if (b.ok) M.put("cloud", P, "covered", { bill: b.id, line: 0, cents: 4_000, claim: "K-1" }); }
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
  SAND.codeName = "Zoe"; KIDS.clear(); S.who = ""; S.child = false; S.wrong = false; S.show = false; SAND.names = { north: t("mh_p_north"), lake: t("mh_p_lake"), sample: t("mh_cv_insurer") }; SAND.next = [{ place: "north", at: (coverDay() + 9) * 86_400 + 9 * 3600 }]; for (const w of CARERS) SAND.people[`north|${w.id}`] = { name: w.name, role: w.role };
  const old = start - 90 * MY_DAY, lab = MED_SAMPLE_TESTS[0]!;
  SAND.codes.set(CODE, { place: "lake", p: "L1", entries: [{ id: "lk:2", at: old, by: "x", p: "L1", kind: "order", d: { test: "glucose" } }, { id: "lk:3", at: old + 60, by: "y", p: "L1", kind: "result", d: { order: "lk:2", value: 108, critical: false, unit: lab.unit, places: lab.places, usual: [lab.usual.low, lab.usual.high] } }, { id: "lk:1", at: start - 90 * MY_DAY, by: "x", p: "L1", kind: "allergy", d: { to: "latex" } }] });
  ME = MINE = new LiveMedMine(SAND, () => S.online, secs, { family: [], coming: structuredClone(SAND.next), names: { north: SAND.names["north"]!, sample: SAND.names["sample"]! }, people: structuredClone(SAND.people), cover: structuredClone(SAND.sure), records: structuredClone(SAND.records), looks: structuredClone(SAND.seen), shares: [], at: secs() - 3 * 3600, out: [], asked: [] }); whole(); S.code = ""; S.msg = null; S.card = ""; S.find = ""; S.found = null; S.id = "";
}
/** All places together, as one record of one person: the page reads this and never the clinic's own tablet. */
function whole(): void { M = new LiveMed("my", [], now); WHOLE = new Set(); for (const x of MINE.records()) { for (const c of x.called) WHOLE.add(c); M.log.join(x.M.log.all().map((o) => ({ ...o, p: "me" }))); } P = "me"; }
/** Reads anew, and sends what waits. The page follows, never under a finger. */
/** A child that this person holds has a record, a card, shares and a cover of their own. When the child decides alone, or the parent signs
 *  out, that copy goes from the phone. */
function family(): void { for (const c of ME.family()) if (!KIDS.has(c.who)) KIDS.set(c.who, new LiveMedMine(SAND.of(c.who), () => S.online, secs)); for (const k of KIDS.keys()) if (!ME.family().some((c) => c.who === k)) KIDS.delete(k); if (S.who && !KIDS.has(S.who)) S.who = ""; MINE = S.who ? KIDS.get(S.who)! : ME; }
const kidName = (who: string): string => ME.family().find((c) => c.who === who)?.name ?? t("mh_child");
const switcher = (): string => (ME.family().length ? `<div class="days" role="group" aria-label="${esc(t("mh_whose"))}">${[{ who: "", name: t("mh_me") }, ...ME.family().map((c) => ({ who: c.who, name: kidName(c.who) }))].map((c) => `<button class="secondary" data-act="who:${esc(c.who)}" aria-pressed="${S.who === c.who}">${esc(c.name)}</button>`).join("")}</div>` : "");
async function round(): Promise<void> { const moved = await ME.round(); family(); if ((S.who && await MINE.round()) || moved) { whole(); settled(); medDrawSoon(() => $("#screen"), draw); } }
let TOLD: { place: string; what: "share" | "stop" } | null = null;
/** The sentence that something is done, only once the cloud has it. */
function settled(): void {
  if (!TOLD || MINE.waits(TOLD.place)) return; const { place, what } = TOLD, on = MINE.shares().find((x) => x.place === place), no = MINE.no.get(place); TOLD = null;
  if (no) S.msg = { text: t(no === "soon" ? "mh_soon" : "mh_not_taken"), how: placeWord(place) }; else if (what === "share" && on) S.said = t("mh_shared", { place: placeWord(place), day: day(on.until / 60) }); else if (what === "stop" && !on) S.said = t("mh_stopped", { place: placeWord(place) });
}
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
/** A value with its unit as the laboratory gave them, in the reader's own way of writing numbers. Without a unit the bare number shows. */
const dec = (v: number, places: number): string => new Intl.NumberFormat(C.locale(), { minimumFractionDigits: places, maximumFractionDigits: places }).format(Number(medValueText(v, places)));
const val = (x: MedMyTest): string => (x.value === null ? "" : x.range ? medKeepOrder(`${dec(x.value, x.range.places)} ${x.range.unit}`, W.dir()) : num(x.value));
const usualTag = (x: MedMyTest): string => { const u = medUsual(x); return u === "below" || u === "above" ? `<span class="tag">${`<span class="ic${u === "above" ? " up" : ""}" aria-hidden="true">${DATA.icons["ui-chevron-down"] ?? ""}</span>`} ${esc(t(u === "below" ? "mh_below" : "mh_above"))}</span>` : ""; };
const usual = (x: MedMyTest): string => (x.range ? t("mh_usual", { low: dec(x.range.low, x.range.places), high: dec(x.range.high, x.range.places) }) : "");
const testRow = (x: MedMyTest): string => row(testWord(x.test), x.called ? t("mh_talk_first") : x.value === null ? t("mh_waiting") : [`${t("mh_result")}: ${val(x)}`, usual(x), day(x.at)].filter(Boolean).join(" · "), `${usualTag(x)}${x.range ? `<button class="secondary" data-act="test:${esc(x.id)}" aria-label="${esc(`${testWord(x.test)}, ${t("mh_open")}`)}">${esc(t("mh_open"))}</button>` : ""}`);
/** Which vaccines come next needs the birth day; without it only those that were given show. */
const vaccineList = (): { vaccine: string; done: boolean; due: number }[] => { const b = Date.parse(M.field(P, "born").value ?? ""); return Number.isNaN(b) ? [...new Set(M.of(P, "vaccine").map((o) => String(o.d["vaccine"])))].map((vaccine) => ({ vaccine, done: true, due: 0 })) : M.vaccineDates(P, Math.floor(b / 60_000), DATES); };
/** The person's own day of a minute, so a visit late in the evening belongs to that evening. */
const dayOf = (m: number): number => { const d = new Date(m * 60_000); return Math.floor((m - d.getTimezoneOffset()) / 1440); };
const day = (m: number): string => C.date(m * 60_000);
const placeWord = (p: string): string => MINE.nameOf(p) ?? t("mh_place_no_name");
const roleWord = (r: MedRole): string => t(r === "doctor" ? "role_doctor" : r === "nurse" ? "role_nurse" : r === "reception" ? "role_reception" : r === "pharmacist" ? "role_pharmacist" : "role_laboratory");
const testWord = (x: string): string => (x === "potassium" ? t("mh_t_potassium") : x === "glucose" ? t("mh_t_glucose") : x);
const vaccineWord = (x: string): string => (x === "measles" ? t("mh_v_measles") : x === "tetanus" ? t("mh_v_tetanus") : x);
const row = (a: string, b: string, more = ""): string => `<li class="mrow"><div><strong>${esc(a)}</strong>${b ? `<span>${esc(b)}</span>` : ""}</div>${more}</li>`;
const card = (id: string, title: string, body: string): string => `<section class="mcard" aria-labelledby="m_${id}"><h3 id="m_${id}">${esc(title)}</h3>${body}</section>`;
const ul = (rows: string[], none: string): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="note">${esc(none)}</p>`);

function records(): string {
  const al = M.allergies(P), due = MINE.bills().reduce((n, x) => n + Math.max(0, x.bill.left), 0);
  return `${al.length ? alertNoteHtml(t, { word: "allergy", text: al.join(", "), how: t("mh_allergic_how") }) : ""}${due ? `<ul class="mdue" data-order="fixed" data-why="most_used">${row(t("mb_bills"), `${t("mb_due")}: ${C.money(due)}`, `<button class="secondary" data-act="view:cover">${esc(t("mh_open"))}</button>`)}</ul>` : ""}
    ${card("meds", t("mh_medicines"), ul(MINE.medicines().map((x) => row(`${x.item} · ${num(x.qty)}`, [x.how ?? "", x.more === "no" ? x.why ?? "" : ""].filter(Boolean).join(" · "), x.more === "may" || x.more === "not_taken" ? `<button class="secondary" data-act="more:${esc(x.place)}|${esc(x.id)}">${esc(t("mh_more"))}</button>` : x.more && x.more !== "yes" ? `<span class="tag">${esc(t(x.more === "waits" ? "mh_waits" : x.more === "asked" ? "mh_more_wait" : "mh_cv_no"))}</span>` : "")), t("mh_none")))}
    ${card("tests", t("mh_tests"), ul(MINE.tests().map(testRow), t("mh_none")))}
    ${card("ill", t("mh_ill"), ul(MINE.problems().map((x) => row(x.what, [placeWord(x.place), t("mh_since", { day: day(x.since) })].join(" · "), x.over === null ? "" : `<span class="tag">${esc(t("mh_ill_over"))}</span>`)), t("mh_none")))}
    ${card("vaccines", t("mh_vaccines"), ul(vaccineList().map((v) => row(vaccineWord(v.vaccine), v.done ? "" : t("mh_due", { day: day(v.due) }), v.done ? `<span class="tag">${esc(t("mh_done"))}</span>` : "")), t("mh_none")))}
    ${card("places", t("mh_places"), `${ul(MINE.records().map((x) => row(placeWord(x.place), "")), t("mh_none"))}<p class="note">${esc(t("mh_link"))}</p>
      <label class="mfield" for="f_code"><span>${esc(t("mh_code"))}</span><input id="f_code" data-field="code" data-sensitive value="${esc(S.code)}" maxlength="14" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
      ${S.who ? "" : `<label class="tick"><input type="checkbox" data-field="child" ${S.child ? "checked" : ""}><span>${esc(t("mh_child_tick"))}</span></label>`}<div class="macts"><button class="primary" data-act="link" data-saves>${esc(t("mh_add"))}</button><button class="secondary" data-act="sample">${esc(t("mh_sample_code"))}</button></div>`)}${outputsHtml(t, esc, "all")}`;
}
/** Coming visits as LynkBooking told the place, and every past one put together from what was written that day. */
const when = (at: number): string => `${day(at / 60)}, ${C.clock(at * 1000)}`;
function visits(): string {
  const next = MINE.coming(), past = MINE.visits(dayOf);
  return `${card("next", t("mh_vi_next"), ul(next.map((x) => row(when(x.at), placeWord(x.place))), t("mh_none")))}
    ${card("past", t("mh_vi_past"), ul(past.map((x) => row(day(x.at), [placeWord(x.place), x.people.map((w) => w.name).filter(Boolean).join(", ")].filter(Boolean).join(" · "), `<button class="secondary" data-act="visit:${esc(x.id)}" aria-label="${esc(`${day(x.at)}, ${t("mh_open")}`)}">${esc(t("mh_open"))}</button>`)), t("mh_none")))}`;
}
const back = (v: View): string => `<button class="secondary" data-act="view:${v}">${esc(t("mh_back"))}</button>`;
function visit(): string {
  const x = MINE.visits(dayOf).find((y) => y.id === S.id); if (!x) return `<p class="note">${esc(t("mh_none"))}</p>${back("visits")}`;
  const part = (id: string, title: string, rows: string[]): string => (rows.length ? card(id, title, ul(rows, "")) : ""), sg = x.signs;
  return `<p><strong>${esc(day(x.at))}</strong> · ${esc(placeWord(x.place))}</p>
    ${x.people.length ? `<p class="note">${esc(x.people.map((w) => [w.name, w.role ? roleWord(w.role as MedRole) : ""].filter(Boolean).join(", ")).join(" · "))}</p>` : ""}
    ${part("vnotes", t("mh_notes"), x.notes.map((n) => row(n.text, n.by ?? "")))}
    ${part("vmeds", t("mh_medicines"), x.medicines.map((m) => row(`${m.item} · ${num(m.qty)}`, m.how ?? "")))}
    ${part("vtests", t("mh_tests"), x.tests.map(testRow))}
    ${sg ? part("vsigns", t("mh_signs"), [...(sg["pulse"] ? [row(t("mh_pulse"), num(sg["pulse"]))] : []), ...(sg["breaths"] ? [row(t("mh_breaths"), num(sg["breaths"]))] : []), ...HEALTH_REG.chart.signs.filter((y) => y.unit && sg[y.id]).map((y) => row(t(`mh_${y.id}`), `\u2066${new Intl.NumberFormat(C.locale(), { minimumFractionDigits: y.places }).format(sg[y.id]! / 10 ** y.places)} ${y.unit}\u2069`))]) : ""}
    ${part("vvac", t("mh_vaccines"), x.vaccines.map((v) => row(vaccineWord(v), "")))}${part("vref", t("mh_refer"), x.referrals.map((v) => row(v, "")))}${wrongPart(x.place, x.entry)}${outputsHtml(t, esc, "one")}${back("visits")}`;
}
/** Something here is wrong: one of three ways, nothing typed. The clinic's clinical lead looks; the old entry always stays readable. */
const wrongWord = (w: MedWrong): string => t(w === "somebody_else" ? "mh_wrong_who" : w === "day" ? "mh_wrong_day" : "mh_wrong_words");
function wrongPart(place: string, entry: string): string {
  const st = MINE.mending(place, entry); if (st === "waits" || st === "asked") return `<p class="note" role="status">${esc(t("mh_wrong_asked"))}${st === "waits" ? ` ${esc(t("mh_waits"))}.` : ""}</p>`;
  return S.wrong ? card("wrong", t("mh_wrong"), `<div class="macts">${MED_WRONG.map((w) => `<button class="secondary" data-act="wrong:${w}|${esc(place)}|${esc(entry)}">${esc(wrongWord(w))}</button>`).join("")}</div>`) : `<button class="secondary" data-act="wrong">${esc(t("mh_wrong"))}</button>`;
}
/** The record, or one visit, as a file or on paper: the same facts as on the page, made on this phone and sent nowhere. */
function paper(one: boolean): OutDoc {
  const v = MINE.visits(dayOf).filter((x) => !one || x.id === S.id), lines = (heading: string, l: string[]): DocSection[] => (l.length ? [{ heading, lines: l }] : []), test = (x: MedMyTest): string => [testWord(x.test), x.called ? t("mh_talk_first") : x.value === null ? t("mh_waiting") : val(x), usual(x), day(x.at)].filter(Boolean).join(" · ");
  const all: DocSection[] = one ? [] : [...lines(t("mh_allergies"), M.allergies(P)), ...lines(t("mh_ill"), MINE.problems().map((x) => `${x.what} · ${t("mh_since", { day: day(x.since) })}${x.over === null ? "" : ` · ${t("mh_ill_over")}`}`)), ...lines(t("mh_medicines"), MINE.medicines().map((x) => [`${x.item} · ${num(x.qty)}`, x.how ?? "", day(x.at)].filter(Boolean).join(" · "))), ...lines(t("mh_tests"), MINE.tests().map(test)), ...lines(t("mh_vaccines"), vaccineList().filter((x) => x.done).map((x) => vaccineWord(x.vaccine)))];
  return { title: S.who ? `${t("mh_title")} · ${kidName(S.who)}` : t("mh_title"), about: [t("mh_read", { date: when(MINE.at) }), t("mh_sample")], lang: S.lang, dir: W.dir(), file: `${t(one ? "mh_cv_visit" : "mh_title")}-${new Date().toISOString().slice(0, 10)}`,
    sections: [...all, ...v.map((x) => ({ heading: `${day(x.at)} · ${placeWord(x.place)}`, lines: [...x.people.map((w) => [w.name, w.role ? roleWord(w.role as MedRole) : ""].filter(Boolean).join(", ")), ...x.notes.map((n) => n.text), ...x.medicines.map((m) => [`${m.item} · ${num(m.qty)}`, m.how ?? ""].filter(Boolean).join(" · ")), ...x.tests.map(test)] }))] };
}
/** One test over time: the laboratory's own usual range as a band, each result with its day and place. The same facts stand below in words. */
function oneTest(): string {
  const x = MINE.tests().find((y) => y.id === S.id); if (!x?.range) return `<p class="note">${esc(t("mh_none"))}</p>${back("records")}`;
  const l = MINE.overTime(x), r = x.range, lo = Math.min(r.low, ...l.map((y) => y.value!)), hi = Math.max(r.high, ...l.map((y) => y.value!)), y = (v: number): number => Math.round(110 - (v - lo) * 90 / Math.max(1, hi - lo)), px = (i: number): number => (l.length < 2 ? 150 : Math.round(20 + i * 260 / (l.length - 1))), rtl = W.dir() === "rtl";
  const pts = l.map((z, i) => ({ x: rtl ? 300 - px(i) : px(i), y: y(z.value!) }));
  const pic = l.length ? `<svg class="mline" viewBox="0 0 300 130" role="img" aria-label="${esc(`${testWord(x.test)}: ${l.map((z) => `${day(z.at)} ${val(z)}`).join("; ")}. ${usual(x)}`)}"><rect class="band" x="0" y="${y(r.high)}" width="300" height="${Math.max(2, y(r.low) - y(r.high))}"/><polyline points="${pts.map((p) => `${p.x},${p.y}`).join(" ")}"/>${pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="5"/>`).join("")}</svg>` : "";
  return `${card("line", testWord(x.test), `${pic}<p class="note">${esc(usual(x))}</p>${ul([...l].reverse().map((z) => row(val(z), [day(z.at), placeWord(z.place)].join(" · "), usualTag(z))), t("mh_none"))}`)}${back("records")}`;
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
    return card(`cover${n}`, MINE.nameOf(x.insurer) ?? t("mh_cover"), `${x.state ? `<p><span class="tag">${esc(t(x.state === "covered" ? "mh_cv_covered" : x.state === "grace" ? "mh_cv_late" : x.state === "unknown" ? "mh_cv_unknown" : "mh_cv_ended"))}</span></p>` : ""}<dl class="mdl">${dl.map(([a, b]) => `<dt>${esc(a!)}</dt><dd>${esc(b!)}</dd>`).join("")}</dl>${on && x.paid_to !== null ? `<p>${esc(t("mh_cv_until", { day: dt(x.paid_to) }))}</p>` : ""}`); }).join("");
  const rows = claims.map((c) => { const again = c.state === "refused" ? MINE.looksAgain(c.place, c.id) : null, open = c.state === "refused" && (again === null || again === "no");
    const said = [dt(c.day), c.why ? [c.name, c.why].filter(Boolean).join(": ") : c.pays ? `${c.name ? `${c.name}: ` : ""}${t("mh_cv_pays")} ${C.money(c.pays)}` : ""].filter(Boolean).join(" · ");
    return row(`${what(c)} · ${C.money(c.cents)}`, said, `<span class="tag">${esc(again === "waits" ? t("mh_waits") : again === "asked" ? t("mh_cv_again") : again === "no" ? t("mh_not_taken") : word(c))}</span>${open ? `<button class="secondary" data-act="look:${esc(c.id)}">${esc(t("mh_cv_look"))}</button>` : ""}`); });
  const c0 = covers.find((x) => x.state === "covered" || x.state === "grace");
  if (S.show && c0) return `${card("mycard", MINE.nameOf(c0.insurer) ?? t("mh_cover"), `<p class="bigcode" dir="ltr">${esc(c0.member)}</p><div class="qr">${qrSvg(`${MINE.nameOf(c0.insurer) ?? ""}\n${c0.member}`, `${t("mh_cv_number")}: ${c0.member}`, esc)}</div>${c0.paid_to === null ? "" : `<p>${esc(t("mh_cv_until", { day: dt(c0.paid_to) }))}</p>`}<p class="note">${esc(t("mh_read", { date: when(MINE.at) }))}</p>`)}<button class="secondary" data-act="showcard">${esc(t("mh_back"))}</button>`;
  return `${own || `<p class="note">${esc(t("mh_none"))}</p>`}${`${c0 ? `<button class="secondary" data-act="showcard">${esc(t("mh_cv_card"))}</button>` : ""}`}${card("claims", t("mh_cv_claims"), ul(rows, t("mh_none")))}<p class="note">${esc(t("mh_cv_note"))}</p>`;
}
/** Bills of every place, with what the insurer pays and what is left. The person pays the place, through its payment partner, never LynkOmni. */
function bills(): string {
  const l = MINE.bills(); if (!l.length) return "";
  return card("bills", t("mb_bills"), `<ul data-order="fixed" data-why="time_size">${l.map(({ key, place, bill: b, page }) => {
    const rows: [string, string][] = [...b.lines.map((x): [string, string] => [`${x.what || (x.code === "C1" ? t("mh_cv_visit") : x.code)}${x.n > 1 ? ` × ${num(x.n)}` : ""}`, C.money(x.cents)]), ...(b.covered ? [[t("mb_insurer", { amount: "" }).replace(/[\s:：]+$/, ""), C.money(-b.covered)] as [string, string]] : []), ...b.paid.map((x): [string, string] => [`${t(x.how === "cash" ? "mb_cash" : "mb_el")} · ${day(x.at)}`, C.money(-x.cents)])];
    const left = b.off !== null ? "" : b.left < 0 ? t("mb_back", { amount: C.money(-b.left) }) : b.left > 0 ? `${t("mb_due")}: ${C.money(b.left)}` : "";
    return `<li class="mbill"><strong>${esc(`${placeWord(place)} · ${day(b.at)}`)}</strong><dl>${rows.map(([a, x]) => `<div><dt>${esc(a)}</dt><dd>${esc(x)}</dd></div>`).join("")}</dl><div class="mrow"><div><strong>${esc(left)}</strong></div>${b.left > 0 ? `<span class="tag">${esc(t(page ? (page.ready ? "mb_wait" : "mh_soon") : "mb_unpaid"))}</span>${page ? "" : `<button class="primary" data-act="pay:${esc(key)}">${esc(t("mb_pay"))}</button>`}` : `<span class="tag">${esc(t(b.off !== null ? "mb_off" : "mh_cv_paid"))}</span>`}</div></li>`;
  }).join("")}</ul><p class="note">${esc(t("mb_how"))}</p>`);
}
function sharing(): string {
  const on = MINE.shares(), waits = `<span class="tag">${esc(t("mh_waits"))}</span>`, mine = new Set([...MINE.records().map((x) => x.place), ...on.map((x) => x.place)]);
  const ids = [...new Set([...MINE.keep().out.filter((x) => x.do === "share").map((x) => x.place), ...[...MINE.no.keys()].filter((x) => !x.includes("|")), ...(S.found ?? []).map((x) => x.place)])].filter((x) => !mine.has(x));
  return `<p class="note">${esc(t("mh_share_note"))}</p>${card("on", t("mh_can_see"), ul(on.map((x) => row(placeWord(x.place), x.stopping ? t("mh_stop_queued", { place: placeWord(x.place) }) : t("mh_until", { day: day(x.until / 60) }), x.stopping ? waits : `<button class="secondary" data-act="stop:${esc(x.place)}">${esc(t("mh_stop"))}</button>`)), t("mh_nobody")))}
    ${card("off", t("mh_let"), `<label class="mfield" for="f_find"><span>${esc(t("mh_find_name"))}</span><input id="f_find" type="search" data-field="find" data-recents value="${esc(S.find)}" placeholder="${esc(t("mh_p_lake"))}" maxlength="60" autocomplete="off"></label><div class="macts"><button class="${ids.length ? "secondary" : "primary"}" data-act="find">${esc(t("mh_find"))}</button></div>
      ${ids.length ? `<div class="days" role="group" aria-label="${esc(t("mh_let"))}">${KEEP.map((d) => `<button class="secondary" data-act="days:${d}" aria-pressed="${S.days === d}">${esc(t(d === 1 ? "mh_day" : d === 7 ? "mh_week" : "mh_month"))}</button>`).join("")}</div>${ul(ids.map((p) => row(placeWord(p), "", MINE.waits(p) === "share" ? `${waits}<button class="secondary" data-act="stop:${esc(p)}">${esc(t("mh_stop"))}</button>` : `<button class="primary" data-act="share:${esc(p)}">${esc(t("mh_share"))}</button>`)), "")}` : S.found ? `<p class="note" role="status">${esc(t("mh_find_none"))}</p>` : ""}`)}
    <button class="secondary" data-act="view:looks">${icon("ui-user")}<span>${esc(t("mh_looks"))}</span></button>`;
}
function looks(): string {
  const l = MINE.looks(), ask = l.filter((x) => x.odd && !MINE.askedWhy(x));
  return `${ul(l.map((x) => row([x.name ?? "", x.role ? roleWord(x.role as MedRole) : ""].filter(Boolean).join(" · ") || placeWord(x.place), [`${day(x.at / 60)}, ${C.clock(x.at * 1000)}`, x.what === "emergency" ? `${t("mh_card_open")}${x.why ? `: ${x.why}` : ""}` : ""].filter(Boolean).join(" · "), x.odd ? `<span class="tag odd">${esc(t("mh_odd"))}</span>` : "")), t("mh_none"))}${ask.length ? `<button class="secondary" data-act="ask">${esc(t("mh_ask"))}</button>` : l.some((x) => x.odd) ? `<p class="note">${esc(t("mh_asked"))}${MINE.keep().out.some((x) => x.do === "why") ? ` ${esc(t("mh_waits"))}.` : ""}</p>` : ""}`;
}
const MY_TABS: readonly [View, string][] = [["records", "mh_records"], ["visits", "mh_visits"], ["card", "mh_card"], ["cover", "mh_cover"], ["sharing", "mh_sharing"]];
/** Which record is open is never part of the address: it stays on this phone. */
const PATH: Record<View, string> = { records: "/health", visits: "/health/visits", visit: "/health/visits", test: "/health", card: "/health/card", cover: "/health/cover", sharing: "/health/sharing", looks: "/health/looks" };
const tabWord = (v: View): string => t(v === "records" ? "mh_records" : v === "visits" ? "mh_visits" : v === "visit" ? "mh_cv_visit" : v === "test" ? "mh_tests" : v === "card" ? "mh_card" : v === "cover" ? "mh_cover" : v === "sharing" ? "mh_sharing" : "mh_looks");

const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { if (TRAIL?.canBack()) TRAIL.back(); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null, REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".phone"), screens: [$("#screen")], turn: S.turn, width: 400, sidewaysWidth: 800, shape: { width: 390, height: 844, device: "phone" } }, REFIT);
function draw(): void {
  const el = $("#screen"); if (!el) return; const keep = el.querySelector(".rbody")?.scrollTop ?? 0;
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const body = S.view === "card" ? emergency() : S.view === "cover" ? bills() + cover() : S.view === "sharing" ? sharing() : S.view === "looks" ? looks() : S.view === "visits" ? visits() : S.view === "visit" ? visit() : S.view === "test" ? oneTest() : records();
  el.innerHTML = `<header class="rtop"><strong>${esc(t("mh_title"))}</strong><span class="net${S.online ? "" : " off"}">${esc(t(S.online ? "online" : "offline"))}</span></header><div class="rbody" data-wait-area data-shape="list"><h2>${esc(tabWord(S.view))}</h2>${switcher()}${S.online ? "" : `<p class="note" role="status">${esc(t("mh_read", { date: `${day(MINE.at / 60)}, ${C.clock(MINE.at * 1000)}` }))}</p>`}${S.said ? noticeHtml(t, { level: "success", text: S.said }) : ""}${S.msg ? noticeHtml(t, { level: "error", text: S.msg.text, how: S.msg.how }) : ""}${body}<p class="note">${esc(t("mh_sample"))}</p></div>
    <nav class="mtabs" aria-label="${esc(t("mh_title"))}" data-order="fixed" data-why="most_used">${MY_TABS.map(([v]) => `<button data-act="view:${v}" aria-current="${S.view === v ? "page" : (v === "sharing" && S.view === "looks") || (v === "visits" && S.view === "visit") || (v === "records" && S.view === "test") ? "true" : "false"}">${icon(v === "records" ? "ui-doc" : v === "visits" ? "ui-clock" : v === "card" ? "ui-qr" : v === "cover" ? "ui-pay-card" : "ui-lock")}<span>${esc(tabWord(v))}</span></button>`).join("")}</nav>`;
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://account.lynkomni.com${PATH[S.view]}`;
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
let KEYS: DeviceKeyboard | null = null;
function act(a: string): void {
  const n = a.indexOf(":"), k = n < 0 ? a : a.slice(0, n), v = n < 0 ? "" : a.slice(n + 1), at = secs(); S.said = ""; S.msg = null; KEYS?.hide(); if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();   // a button ends the typing, so the answer shows at once
  if (k === "view") { S.view = v as View; S.card = ""; S.wrong = false; S.show = false; const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; }
  else if (k === "who") { S.who = v; S.card = ""; S.found = null; S.show = false; S.wrong = false; if (S.view === "visit" || S.view === "test") S.view = "records"; family(); whole(); }
  else if (k === "more") MINE.askMore(v.slice(0, v.indexOf("|")), v.slice(v.indexOf("|") + 1));
  else if (k === "wrong") { if (!v) S.wrong = true; else { const [w, place, entry] = v.split("|") as [MedWrong, string, string]; MINE.mend(place, entry, w); S.wrong = false; } }
  else if (k === "showcard") S.show = !S.show;
  else if (k === "all" || k === "one") deliverOutput(paper(k === "one"), v as OutputKind);
  else if (k === "visit" || k === "test") { S.wrong = false; S.view = k; S.id = v; const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; }
  else if (k === "find") void MINE.find(S.find).then((r) => { S.found = r.ok ? r.places : null; if (!r.ok) S.msg = r.why === "name" ? { text: t("mh_find_name"), how: t("mh_find_short") } : no(r.why); draw(); });
  else if (k === "days") S.days = Number(v);
  else if (k === "share") { MINE.share(v, at + S.days * 86_400); TOLD = { place: v, what: "share" }; }
  else if (k === "stop") { MINE.stop(v); TOLD = { place: v, what: "stop" }; if (!MINE.waits(v)) TOLD = null; }
  else if (k === "sample") S.code = CODE;
  else if (k === "link") { if (!S.code.trim()) S.msg = { text: t("mh_code"), how: t("mh_link") }; else void ME.link(S.code, S.child).then((r) => { if (r.ok) { S.code = ""; family(); if (S.child) { S.child = false; S.who = ME.family().at(-1)?.who ?? ""; family(); void round(); } whole(); } else S.msg = no(r.why); draw(); }); }
  else if (k === "newcard") void MINE.card().then((r) => { if (r.ok) S.card = r.code; else S.msg = no(r.why); draw(); });
  else if (k === "look") { const c = MINE.cover().claims.find((x) => x.id === v); if (c) MINE.lookAgain(c.place, c.id); }
  else if (k === "pay") void MINE.pay(v).then((r) => { if (!r.ok) S.msg = r.why === "wait" ? { text: t("mb_wait"), how: t("fd_wait_retry") } : no(r.why); draw(); });   // in the real app the place's pay page opens here
  else if (k === "ask") for (const x of MINE.looks()) if (x.odd) MINE.why(x);
  draw(); if (!["view", "days", "visit", "test", "find", "showcard", "all", "one"].includes(k)) void round();   // looking at another page never waits for the cloud
}
const no = (why: string): { text: string; how: string } => (why === "offline" ? { text: t("offline"), how: t("fd_go_online") } : why === "wait" ? { text: t("mh_code_bad"), how: t("fd_wait_retry") } : why === "decides_alone" ? { text: t("mh_alone"), how: t("mh_link") } : why === "unknown" ? { text: t("mh_code_bad"), how: t("mh_link") } : { text: t("mh_not_taken"), how: t("fd_try_again") });
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  stateButtons($("#stateButtons"), ["records", "visits", "visit", "test", "card", "cover", "bills", "sharing", "cover_waits", "cover_card", "child", "looks", "waits_to_go", "not_accepted"], (k) => { S.online = k !== "waits_to_go" && k !== "cover_waits"; panel(); seed(); S.said = ""; TOLD = null; S.view = k === "waits_to_go" || k === "not_accepted" ? "sharing" : k === "bills" || k === "cover_waits" || k === "cover_card" ? "cover" : k === "child" ? "records" : k as View; if (k === "cover_waits") act("look:K-2"); if (k === "not_accepted") SAND.no.set("lake", "soon"); if (k === "cover_card") S.show = true; if (k === "child") { S.code = CODE; S.child = true; act("link"); } if (k === "visit") S.id = MINE.visits(dayOf)[0]?.id ?? ""; if (k === "test") { SAND.records.push(SAND.codes.get(CODE)!); void round(); S.id = MINE.tests().find((x) => x.test === "glucose")?.id ?? ""; } draw(); if (S.view === "sharing" && k !== "sharing") act("share:lake"); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (!DEV.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el.dataset?.["field"] === "code") S.code = el.value.slice(0, 14); if (el.dataset?.["field"] === "find") S.find = el.value.slice(0, 60); if (el.dataset?.["field"] === "child") S.child = el.checked; });
  window.setInterval(() => { void round(); }, 5000); (window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200)))(() => { emergency(); });
  KEYS = new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); if (c.dataset["ctl"] === "lang") seed(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  REFIT = fitRig($("#rig"), 400); turnNow();
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.view, path: PATH[S.view] }), state: S, keys: ["view", "id", "who"], draw: () => { S.said = ""; family(); whole(); draw(); }, scroll: () => document.querySelector<HTMLElement>("#screen .rbody"), device: "phone" });
}
main();
watchNames(document.body, () => t);
