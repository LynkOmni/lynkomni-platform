/** The LynkStock receiving station (build section 14; emulator stock.receiving_station): the tablet or computer on the bench where deliveries
 *  come in, with a scanner, a scale and a label printer. Every rule is ts/src/goodsin.ts LiveGoodsIn: each box says its lot, date or serial
 *  number, what is not right is set aside with its reason, and a delivery is received once, also without internet. Sample data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, newId, panelChange, panelHtml, plain, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock, staffPicker } from "../../../ts/src/devicekit.js";
import { pinPad } from "../../../ts/src/signin.js";
import { asciiDigits } from "../../../ts/src/codefield.js";
import { qrSvg } from "../../../ts/src/qr.js";
import { LiveGoodsIn, gdOwnList, type GdLine, type GdOrder, type GdVisit } from "../../../ts/src/goodsin.js";

declare const DATA: Build & { brand: { body: string } };
const S: PanelState & { view: string; visit: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "list", visit: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
/** Each person signs in with their own PIN (owner rule 2026-11-24). 8642 is the sample duress PIN: the screen shows no deliveries while the
 *  alert leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const STAFF = new StaffLock([{ person: "s1", name: "Aline", role: "stock_staff", pin: "2468", duress: "8642" }, { person: "m1", name: "Eric", role: "manager", pin: "2580" }, { person: "o1", name: "Grace", role: "owner", pin: "4719" }]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "goods-in", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });

// ---- the real engine, on its own list of two sample deliveries
const PATH = "/stock/arrivals/new", DAY_MS = 86_400_000, iso = (d: number): string => new Date(Date.now() + d * DAY_MS).toISOString().slice(0, 10), me = (): string => GATE.me()?.person ?? "";
const line = (sku: string, name: string, left: number, x: Partial<GdLine>): GdLine => ({ sku, name, code: sku, left, unit: "each", piece_g: 0, tracking: "none", expiry: false, bin: "", ...x });
const IDS: Record<string, string> = Object.fromEntries(["MILK", "RICE", "APPLES", "PHONE", "SOAP"].map((k) => [k, newId()]));
const sample = (): GdOrder[] => [
  { no: "PO-1042", supplier: "Green Valley Dairy", due: iso(-1), lines: [line("MILK", "p_milk", 48_000, { code: "4006381333931", piece_g: 520, tracking: "lot", expiry: true, bin: "C-01", warmest: 50 }), line("APPLES", "p_apples", 40_000, { code: "2000000002345", unit: "kg", tracking: "lot", bin: "F-02" })] },
  { no: "PO-1043", supplier: "Harbour Goods", due: iso(0), lines: [line("RICE", "p_rice", 60_000, { code: "6001234500017", piece_g: 1010, bin: "A-04" }), line("PHONE", "gin_s_phone", 3_000, { code: "6001234500209", tracking: "serial", bin: "S-01" })] }];
let G: LiveGoodsIn = station();
function station(): LiveGoodsIn { return new LiveGoodsIn(gdOwnList(sample()), STAFF.staff.map((p) => ({ id: p.person, role: p.role })), () => iso(0), () => Math.floor(Date.now() / 1000)); }
const F = { code: "", sku: "", lot: "", expiry: "", serial: "", qty: "", temp: "", box: "", msg: "", how: "", field: "", done: "", blind: false, grams: 0 };
const ASK = { on: "" as "" | "short" | "warm", who: "", pin: "" }; let printed: string[] = [], serials = 0;
const num = (n: number, d = 3): string => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: d }).format(n), grams = (g: number): string => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "gram" }).format(g);
const amount = (l: GdLine, q: number): string => (l.unit === "kg" ? new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilogram", maximumFractionDigits: 3 }).format(q / 1000) : num(q / 1000)), nameOf = (l: GdLine): string => t(l.name), day = (d: string): string => C.date(Date.parse(`${d}T12:00:00Z`));
const cur = (): GdVisit | null => G.visit(S.visit), lineOf = (sku: string): GdLine | undefined => G.order(cur()?.order ?? "")?.lines.find((l) => l.sku === sku);
const clean = (): void => { Object.assign(F, { sku: "", lot: "", expiry: "", serial: "", qty: "", box: "", msg: "", how: "", field: "" }); ASK.on = ""; ASK.who = ""; ASK.pin = ""; };
const WHY: Record<string, string> = { gd_why_lot: "gin_why_lot", gd_why_expiry: "gin_why_expiry", gd_why_serial: "gin_why_serial", gd_why_twice: "gin_why_twice", gd_why_weight: "gin_why_weight", gd_why_no_weight: "gin_why_no_weight", gd_why_amount: "gin_why_amount", gd_why_measure: "gin_why_measure", gd_why_nothing: "gin_why_nothing", gd_why_open: "gin_busy" }, FIELD: Record<string, string> = { gd_why_lot: "gLot", gd_why_expiry: "gExp", gd_why_serial: "gSer", gd_why_twice: "gSer", gd_why_weight: "gQty", gd_why_no_weight: "gQty", gd_why_amount: "gQty", gd_why_measure: "gTemp" };
const refuse = (why: string | undefined): void => { F.msg = t(WHY[why ?? ""] ?? "gin_why_state"); F.field = FIELD[why ?? ""] ?? "gCode"; KIT.press("error"); };
const btn = (a: string, word: string, main = false, off = false): string => `<button type="button" class="${main ? "primary" : "secondary"}" data-act="${a}"${off ? ` disabled data-why="${esc(t("gin_why_nothing"))}"` : ""}>${esc(t(word))}</button>`;
const error = (field: string): string => (F.msg && F.field === field ? noticeHtml(t, F.msg === t("gin_not_here") ? { level: "error", text: F.msg, field, how: t("gin_not_here_how") } : { level: "error", text: t("gin_not_yet"), field, how: F.msg }) : "");
const field = (id: string, key: string, word: string, value: string, eg: string, mode = "text", tail = ""): string => `${error(id)}<label class="field" for="${id}"><span>${esc(t(word) + tail)}</span><input id="${id}" data-field="${key}" inputmode="${mode}" autocomplete="off" value="${esc(value)}" placeholder="${esc(eg)}"></label>`;

function listView(): string {
  const L = G.expected();
  return `<h2>${esc(t("gin_head"))}</h2>${L.length ? `<label class="tick"><input type="checkbox" data-field="blind"${F.blind ? " checked" : ""}><span>${esc(t("gin_blind"))}</span></label>${L.map(({ order, late, open }) => `<section class="card" aria-labelledby="o_${esc(order.no)}"><div class="row"><div><h3 id="o_${esc(order.no)}">${esc(order.supplier)}</h3><span class="sub"><bdi>${esc(order.no)}</bdi> · ${esc(t("gin_due", { date: day(order.due) }))} · ${esc(t("gin_lines", { n: num(order.lines.filter((l) => l.left > 0).length) }))}</span>${late ? `<span class="tag">${esc(t("gin_late"))}</span>` : ""}</div><button type="button" class="primary" data-act="open:${esc(order.no)}" aria-label="${esc(`${t(open ? "gin_go_on" : "gin_open")}: ${order.supplier}`)}">${esc(t(open ? "gin_go_on" : "gin_open"))}</button></div></section>`).join("")}` : `<p class="sub">${esc(t("gin_none"))}</p>`}`;
}
/** The goods of this delivery with what is counted; a blind delivery shows only what was counted. */
function linesHtml(v: GdVisit): string {
  const seen = !v.blind || v.state === "done", aside = v.boxes.filter((b) => b.aside), rows = G.result(v.id).filter((r) => seen || r.got > 0).map((r) => `<div class="gline"><strong>${esc(nameOf(r.line))}</strong><span>${esc(seen ? t("gin_of", { a: amount(r.line, r.got), b: amount(r.line, r.line.left) }) : t("gin_counted", { a: amount(r.line, r.got) }))}</span>${seen ? `<progress max="${r.line.left}" value="${r.got}" aria-label="${esc(nameOf(r.line))}"></progress>` : ""}</div>`).join("");
  return `${rows ? `<section class="card" data-names="off">${rows}</section>` : ""}${aside.length ? `<section class="card" aria-labelledby="gAside"><h3 id="gAside">${esc(t("gin_aside"))}</h3>${aside.map((b) => { const l = lineOf(b.sku); return `<div class="row"><span>${esc(l ? `${nameOf(l)} · ${amount(l, b.qty)}` : b.sku)}</span><span class="tag">${esc(t(`gin_a_${b.aside}`))}</span></div>`; }).join("")}</section>` : ""}`;
}
/** What the scale shows for the goods in hand: the sample goods put on it, or nothing. */
function visitView(v: GdVisit): string {
  const o = G.order(v.order)!, l = lineOf(F.sku), stops = G.stops(v.id), warm = stops.find((x) => x.why === "too_warm"), measure = o.lines.find((x) => x.warmest !== undefined && G.counted(v.id, x.sku) > 0);
  const head = `<button type="button" class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(o.supplier)}</h2><p class="sub"><bdi>${esc(o.no)}</bdi></p>`;
  if (ASK.on) return `${head}${yesHtml()}`;
  if (l) { const kg = l.unit === "kg", w = F.grams ? G.weigh(v.id, l.sku, F.grams, Number(F.box) || 0) : null;
    return `${head}<section class="card" aria-labelledby="gItem"><h3 id="gItem">${esc(nameOf(l))}</h3>${l.tracking === "lot" ? `<div class="two">${field("gLot", "lot", "gin_lot", F.lot, "L118")}${l.expiry ? field("gExp", "expiry", "gin_expiry", F.expiry, iso(60), "numeric") : ""}</div>` : ""}${l.tracking === "serial" ? field("gSer", "serial", "gin_serial", F.serial, "SN-20481") : field("gQty", "qty", kg ? "gin_kg" : "gin_qty", F.qty, kg ? "12.5" : "12", "decimal")}
      ${F.grams && l.tracking !== "serial" ? `<div class="two"><p><strong>${esc(t("gin_scale", { g: grams(F.grams) }))}</strong>${w?.ok ? `<br><span class="sub">${esc(amount(l, w.qty!))}</span>` : ""}</p>${field("gBox", "box", "gin_box", F.box, "450", "numeric")}${btn("weight", "gin_use")}</div>` : ""}
      ${F.how ? noticeHtml(t, { level: "warning", text: t("gin_short"), fix: { act: "ask:short", label: t("gin_yes") } }) : ""}<div class="acts">${btn("add", "gin_add", true)}${btn("damaged", "gin_damaged")}${btn("drop", "gin_cancel")}</div></section>${linesHtml(v)}`; }
  return `${head}${F.done ? noticeHtml(t, { level: "success", text: F.done }) : ""}${error("gCode")}<section class="card" aria-labelledby="gScan"><h3 id="gScan">${esc(t("gin_scan"))}</h3><div class="two">${field("gCode2", "code", "gin_code", F.code, "4006381333931")}${btn("find", "gin_find")}</div><p class="sub">${esc(t("gin_try"))}</p><div class="acts">${o.lines.filter((x) => x.left > 0).map((x) => `<button type="button" class="secondary" data-act="try:${x.sku}">${esc(nameOf(x))}</button>`).join("")}<button type="button" class="secondary" data-act="try:SOAP">${esc(t("p_soap"))}</button></div></section>
    ${linesHtml(v)}${measure ? `<section class="card" aria-labelledby="gCold"><h3 id="gCold">${esc(nameOf(measure))}</h3><div class="two">${field("gTemp", "temp", "gin_temp", F.temp, "4.5", "decimal")}${btn("measure", "gin_save")}</div>${warm ? noticeHtml(t, { level: "warning", text: t("gin_warm", { t: `${num(measure.warmest! / 10)} °C` }), fix: { act: "ask:warm", label: t("gin_yes") } }) : v.warm[measure.sku] === undefined ? "" : `<p class="sub">${esc(`${num(v.warm[measure.sku]! / 10)} °C`)}</p>`}</section>` : ""}
    <div class="acts">${btn("finish", "gin_finish", true, !v.boxes.length)}${v.boxes.length ? btn("undo", "gin_undo") : ""}</div>${S.online ? "" : `<p class="sub">${esc(t("gin_offline"))}</p>`}`;
}
/** A manager's or the owner's yes, with their own PIN on this device. */
function yesHtml(): string {
  const why = `<p>${esc(ASK.on === "short" ? t("gin_short") : t("gin_warm", { t: `${num((lineOf(G.stops(S.visit)[0]?.sku ?? "")?.warmest ?? 0) / 10)} °C` }))}</p>`, no = `<div class="acts">${btn("ask:no", "gin_cancel")}</div>`;
  if (!ASK.who) return `${why}${staffPicker(STAFF.staff.filter((p) => ["manager", "owner"].includes(p.role)), t, (id) => icon(id))}${no}`;
  return `${why}<div data-fit-pin>${pinPad({ entered: ASK.pin.length, length: STAFF.lengthOf(ASK.who), wrong: STAFF.wrong.get(ASK.who) ?? 0, waitLeft: Math.max(0, Math.ceil(((STAFF.waitUntil.get(ASK.who) ?? 0) - Date.now()) / 1000)), pictures: false, sound: false, title: t("dk_pin_for", { name: STAFF.find(ASK.who)?.name ?? "" }) }, t, (id) => icon(id))}</div>${no}`;
}
function doneView(v: GdVisit): string {
  const R = G.result(v.id), missing = R.filter((r) => r.missing > 0), right = v.boxes.filter((b) => !b.aside).length;
  return `<h2>${esc(G.order(v.order)?.supplier ?? "")}</h2><p class="big">${esc(t("gin_done", { no: v.receipt }))}</p>${S.online ? "" : `<p class="sub">${esc(t("gin_offline"))}</p>`}${missing.length ? `<section class="card" aria-labelledby="gMiss"><h3 id="gMiss">${esc(t("gin_missing"))}</h3>${missing.map((r) => `<div class="row"><span>${esc(nameOf(r.line))}</span><span>${esc(amount(r.line, r.missing))}</span></div>`).join("")}</section>` : `<p>${esc(t("gin_all"))}</p>`}${linesHtml(v)}
    <div class="acts">${right ? btn("labels", "gin_labels", true) : ""}${btn("list", "gin_next")}</div>${printed.length ? `<p class="sub" role="status">${esc(t("gin_printed", { n: num(printed.length) }))}</p>` : ""}`;
}
/** The goods in front of the scanner, as their own labels say: the sample milk and apples carry a trade label, a phone its own serial number. */
function goods(sku: string): string { const e = (d: number): string => iso(d).slice(2).replace(/-/g, ""); return sku === "MILK" ? `(01)04006381333931(17)${e(45)}(10)L118(30)12` : sku === "PHONE" ? `(01)06001234500209(21)SN-2048${++serials}` : sku === "SOAP" ? "6001234500116" : lineOf(sku)?.code ?? sku; }
let NEXT = 0;
function scanNext(): void { const v = cur(), o = v && G.order(v.order); if (!GATE.open || GATE.limited || S.view !== "visit" || !o || ASK.on) return; const L = o.lines.filter((l) => l.left > 0); found(goods(L[NEXT++ % L.length]!.sku)); draw(); }
function found(text: string): void {
  clean(); F.done = ""; const v = cur(); if (!v || !text.trim()) return; const r = G.read(v.id, text.trim());
  if (!r) { const sku = asciiDigits(text).replace(/\D/g, "").slice(0, 20) || text.slice(0, 20); G.add(v.id, { sku, qty: 1000 }, me()); F.msg = t("gin_not_here"); F.field = "gCode"; KIT.press("error"); return; }
  const l = lineOf(r.sku)!; F.sku = r.sku; F.code = ""; F.lot = r.lot ?? (l.unit === "kg" ? "A77" : ""); F.expiry = r.expiry ?? ""; F.serial = r.serial ?? ""; F.qty = r.grams ? num(r.grams / 1000) : r.qty ? String(r.qty / 1000) : ""; F.grams = l.unit === "kg" ? 12_450 : l.piece_g ? l.piece_g * 12 + 40 : 0; KIT.press("confirm");
}
const typed = (s: string): number => { const x = asciiDigits(s).trim().replace(",", "."); return /^\d+(\.\d{1,3})?$/.test(x) ? Math.round(Number(x) * 1000) : NaN; };
function tally(yes = "", damaged = false): void {
  const l = lineOf(F.sku), v = cur(); if (!l || !v) return; const r = G.add(v.id, { sku: F.sku, qty: l.tracking === "serial" ? 1000 : typed(F.qty), lot: F.lot, expiry: asciiDigits(F.expiry), serial: F.serial, damaged }, me(), yes);
  if (r.needs) { F.how = "short"; F.msg = ""; return; } if (!r.ok) { refuse(r.why); return; } const said = r.aside ? `${nameOf(l)}: ${t(`gin_a_${r.aside}`)}` : t("gin_counted", { a: `${nameOf(l)} ${amount(l, v.boxes.at(-1)!.qty)}` }); clean(); F.done = said; KIT.press("confirm");
}
function pin(k: string): void {
  if (k === "clear") ASK.pin = ASK.pin.slice(0, -1); else if (/^\d$/.test(k)) ASK.pin = (ASK.pin + k).slice(0, STAFF.lengthOf(ASK.who)); if (ASK.pin.length < STAFF.lengthOf(ASK.who)) return;
  const r = STAFF.signIn(ASK.who, ASK.pin, Date.now()); ASK.pin = ""; if (!r.ok || r.view === "limited") return; const who = ASK.who, on = ASK.on; ASK.on = ""; ASK.who = ""; if (on === "short") { F.how = ""; tally(who); } else G.agree(S.visit, who);
}
function finish(): void {
  const v = cur(); if (!v) return; const r = G.finish(v.id, me()); if (!r.ok) { if (r.why !== "gd_why_warm") refuse(r.why); return; } clean(); F.done = ""; S.view = "done"; printed = []; const right = v.boxes.filter((b) => !b.aside);
  if (right.length) { const M = new Map<string, number>(); for (const b of right) M.set(b.sku, (M.get(b.sku) ?? 0) + b.qty); LOG.emit("StockReceived", { stock_receipt_id: newId(), lines: [...M].map(([sku, q]) => ({ product_id: IDS[sku], quantity_milli: q })) }); }
}
function work(k: string, v: string): void {
  F.msg = "";
  if (k === "open") { const r = G.open(v, me(), F.blind); if (r.ok) { clean(); F.done = ""; F.temp = ""; S.visit = r.id!; S.view = "visit"; } }
  else if (k === "try") found(goods(v)); else if (k === "find") found(F.code); else if (k === "add") tally(); else if (k === "damaged") { if (!F.qty) F.qty = "1"; tally("", true); } else if (k === "drop") clean();
  else if (k === "weight") { const l = lineOf(F.sku), r = G.weigh(S.visit, F.sku, F.grams, Number(asciiDigits(F.box)) || 0); if (r.ok) F.qty = String(r.qty! / 1000); else refuse(r.why); void l; }
  else if (k === "measure") { const o = G.order(cur()?.order ?? ""), l = o?.lines.find((x) => x.warmest !== undefined), x = asciiDigits(F.temp).trim().replace(",", ".").replace("−", "-"); const r = l && /^-?\d{1,2}(\.\d)?$/.test(x) ? G.warm(S.visit, l.sku, Math.round(Number(x) * 10)) : { ok: false, why: "gd_why_amount" }; if (!r.ok) { refuse(r.why); F.field = "gTemp"; } }
  else if (k === "ask") { ASK.on = v === "no" ? "" : (v as "short"); ASK.who = ""; ASK.pin = ""; }
  else if (k === "undo") { G.undo(S.visit); F.done = ""; } else if (k === "finish") finish(); else if (k === "labels") { const x = cur(); printed = x ? x.boxes.filter((b) => !b.aside).map((b) => b.id) : []; } else if (k === "list") { clean(); F.done = ""; S.view = "list"; S.visit = ""; printed = []; }
}
// ---- the shell parts on this device (41 B): search, help, account, connection chip, first-run card, the screen's address ----
const shellTitle = (): string => document.querySelector("#screen h1, #screen h2")?.textContent?.trim() || t("sample_shop");
const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: shellTitle(), path: PATH }), entries: (): Entry[] => [{ id: "list", kind: "action", title: t("gin_head"), act: "list" }],
  account: () => sampleAccount(t, GATE.role() || "stock_staff", ["stock_staff", "manager", "owner"], t("sample_shop"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "stock.receiving_station", "Receiving bench", { short_side: 768, touch: true, speaker: true, camera: true, hardware: ["scanner", "scale", "label_printer"] }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
/** The station is a tablet or a computer, with a touch screen or with keys and no touch (catalog/devices.v1.json: the tablet); the panel chooses. */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
function draw(): void { drawScreen(); KW.after($("#screen")); wireNotices($("#screen")); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen(); }
/** Back and Forward (NAVIGATION UPDATE 102): the list and one delivery; Lock clears them. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void { TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH, step: S.view === "list" ? undefined : S.view } : null), state: S, keys: ["view", "visit"], draw: () => draw(), scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" }); }
function back(): void { if (ASK.on) { ASK.on = ""; draw(); return; } if (F.sku) { clean(); draw(); return; } clean(); if (TRAIL?.canBack()) TRAIL.back(); else { S.view = "list"; S.visit = ""; draw(); } }
function drawScreen(): void {
  const el = $("#screen"); if (!el) return; DEV.draw(el);
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><span class="rmark">${icon("product-stock")}</span><strong>${esc(t("title"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${GATE.view()}</div>${DSH.overlay()}`;
  else { el.classList.toggle("lowlit", DSH.pictures); el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${body()}</div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body; const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address(); strip();
}
/** The label printer beside the station: one label for each box that is right. */
function strip(): void {
  const el = $("#strip"); applyRoot(el, W); el.innerHTML = GATE.open && S.view === "done" ? printed.map((id) => { const L = G.labelOf(S.visit, id), l = L && lineOf(cur()!.boxes.find((b) => b.id === id)!.sku); return L && l ? `<div class="glabel"><strong>${esc(nameOf(l))}</strong><span>${esc(amount(l, L.qty))}</span>${L.lot ? `<span>${esc(t("gin_lot"))} <bdi>${esc(L.lot)}</bdi></span>` : ""}${L.expiry ? `<span>${esc(t("gin_expiry"))} <bdi>${esc(L.expiry)}</bdi></span>` : ""}${L.serial ? `<span><bdi>${esc(L.serial)}</bdi></span>` : ""}<span>${esc(t("gin_bin"))} <bdi>${esc(L.bin)}</bdi></span>${qrSvg(L.code, L.code, esc)}</div>` : ""; }).join("") : "";
}
function body(): string { if (GATE.limited) return `<h2>${esc(t("gin_head"))}</h2><p class="sub">${esc(t("gin_none"))}</p>`; const v = cur(); return S.view === "visit" && v?.state === "open" ? visitView(v) : S.view === "done" && v ? doneView(v) : listView(); }
function act(a: string): void {
  const [k = "", v = ""] = a.split(":");
  if (ASK.on && GATE.open) { if (k === "staff" && v === "pick") { ASK.who = a.split(":")[2] ?? ""; ASK.pin = ""; draw(); return; } if (k === "pin") { pin(v); draw(); return; } }
  if (GATE.act(a)) { if (!GATE.open) { clean(); F.done = ""; S.view = "list"; S.visit = ""; printed = []; } return; }
  if (k === "back") { back(); return; } if (GATE.limited) { draw(); return; } work(k, v); draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "deliveries", "nothing_expected", "opened", "blind", "box", "lot_missing", "short_life", "yes", "by_weight", "serial", "set_aside", "too_warm", "finished", "labels", "offline"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); clean(); S.view = "list"; draw(); return; }   // for duress, type the sample duress PIN shown on the lock
    GATE.goAfterPin(() => { G = station(); clean(); F.done = ""; F.temp = ""; F.blind = k === "blind"; S.view = "list"; S.visit = ""; printed = []; S.online = k !== "offline"; const box = (n: string): void => { act("try:MILK"); F.qty = n; act("add"); };
      if (k === "nothing_expected") for (const { order } of G.expected()) for (const l of order.lines) l.left = 0;
      if (!["deliveries", "nothing_expected"].includes(k)) act(`open:${k === "serial" ? "PO-1043" : "PO-1042"}`); if (["blind", "set_aside", "too_warm", "finished", "labels", "offline"].includes(k)) { box("12"); box("24"); }
      if (k === "box") act("try:MILK"); if (k === "lot_missing") { act("try:MILK"); F.lot = ""; act("add"); } if (k === "short_life" || k === "yes") { act("try:MILK"); F.expiry = iso(10); act("add"); if (k === "yes") act("ask:short"); }
      if (k === "by_weight") { act("try:APPLES"); F.box = "450"; act("weight"); } if (k === "serial") act("try:PHONE"); if (k === "set_aside" || k === "finished" || k === "labels") { act("try:MILK"); F.qty = "2"; act("damaged"); act("try:SOAP"); } if (k === "too_warm") { F.temp = "7.5"; act("measure"); }
      if (["finished", "labels", "offline"].includes(k)) { F.temp = "4.2"; act("measure"); act("finish"); } if (k === "labels") act("labels"); panel(); draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  $("#gun").addEventListener("click", () => scanNext());
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (ASK.on && ASK.who && /^(\d|Backspace)$/.test(e.key)) { act(`pin:${e.key === "Backspace" ? "clear" : e.key}`); e.preventDefault(); return; } if (e.key === "Enter" && (e.target as HTMLElement).id === "gCode2") { act("find"); e.preventDefault(); return; } if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (DSH.input(el)) return; const f = el.dataset["field"] ?? ""; if (["code", "lot", "expiry", "serial", "qty", "temp", "box"].includes(f)) (F as unknown as Record<string, string>)[f] = plain(el.value).slice(0, 80); });
  document.addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["field"] === "blind") F.blind = el.checked; });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (GATE.tick()) draw(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
