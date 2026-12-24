/** The pay page (SERVICES UPDATE, blueprint 67.9 and 67.10; section 7): what a person sees when they open a pay link, with no
 *  account (pay.lynkomni.com/link), then the Fix my payment page (/fix) and the download page (/download). The rules are
 *  ts/src/checkout.ts (the port of core/checkout.py), the pages ts/src/checkoutview.ts, and the payment step is the one shared
 *  pay focus frame (ts/src/personframe.ts payHtml). A payment counts only on the provider's answer, which the cloud writes; the
 *  sandbox provider here answers after a moment. A link's code travels after the # of its address and is never shown or logged. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { CHECKOUT } from "../../../ts/src/checkout.generated.js";
import { CK_DAY, ckBasketTotal, ckDownloadState, ckEqualShares, ckFixOpen, ckParseAmount, ckReceiptKind, ckState } from "../../../ts/src/checkout.js";
import type { CkKind } from "../../../ts/src/checkout.js";
import { ckAmountOf, ckDownloadHtml, ckFixHtml, ckLinkHtml, ckProblem } from "../../../ts/src/checkoutview.js";
import type { CkLinkView, CkLook } from "../../../ts/src/checkoutview.js";
import { focusHeadHtml, payHtml } from "../../../ts/src/personframe.js";
import type { PayStep } from "../../../ts/src/personscan.js";
import { payMove } from "../../../ts/src/personscan.js";
import { paymentOptions } from "../../../ts/src/payments.js";
import { hintFor } from "../../../ts/src/hints.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
const SAMPLES = ["pay_link", "part_paid", "basket", "collect", "donation", "digital", "paid", "ended", "stopped", "fix", "fix_no_retry", "fix_ended", "download", "download_used", "pay_review", "pay_waiting", "pay_done", "pay_failed"] as const;
type Sample = (typeof SAMPLES)[number];
const S: PanelState & { sample: Sample; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", sample: "pay_link", ticks: 0 };
/** One sample link, as the cloud would hold it; the page only ever shows what open() gives (never who made it or who paid). */
const L = { kind: "pay_link" as CkKind, total: 12000 as number | null, paid: 0, stopped: false, endsIn: 30, minePaid: false, membersPaid: 1, amount: null as number | null, typed: "", tried: false, receipt: false,
  view: "link" as "link" | "pay", step: "review" as PayStep, way: "", payId: "", tries: 1, fixUsed: false, used: 0, delivered: false, at: 0, notified: false };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const LINK = newId();
const money = (minor: number): string => C.money(minor);
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
/** Sample amounts are written in the currency's own smallest unit, so a currency with no decimals shows no decimals. */
const unit = (major: number): number => major * 10 ** decimals();
const look = (): CkLook => ({ t, esc, icon, chip, money, btn: { primary: "primary", secondary: "secondary" }, amountHint: hintFor("amount", t, W.htmlLang()) });
const ITEMS = [{ name: "p_rice", price: 3, qty: 2000 }, { name: "p_oil", price: 5, qty: 1000 }, { name: "p_soap", price: 1, qty: 1500 }];
const MEMBERS = ["a", "b", "c"];
const what = (): string => t("pn_sample", { what: L.kind === "donation" ? t("pp_fund") : L.kind === "digital" ? t("pp_book") : L.kind === "collect" ? t("pp_gift") : L.kind === "basket" ? t("products") : t("p_chicken") });
const ready = (): boolean => !S.realUser || (C.pack().ready["paylinks"]?.ok ?? false);
const ways = () => paymentOptions(C.pack(), C.pack().sample).map((m) => ({ id: m.id, label: m.label, icon: m.icon }));
const address = (): string => `pay.lynkomni.com${S.sample.startsWith("fix") ? CHECKOUT.fix.path : S.sample.startsWith("download") ? CHECKOUT.digital.download_path : CHECKOUT.link.path}`;

function load(sample: Sample): void {
  S.sample = sample;
  Object.assign(L, { kind: "pay_link", total: unit(120), paid: 0, stopped: false, endsIn: 30, minePaid: false, membersPaid: 1, amount: null, typed: "", tried: false, receipt: false, view: "link", step: "review", way: "", payId: "", tries: 1, fixUsed: false, used: 0, delivered: false, at: 0 });
  if (sample === "part_paid") L.paid = unit(45);
  if (sample === "basket") { L.kind = "basket"; L.total = ckBasketTotal(ITEMS.map((i) => ({ price: unit(i.price), qty: i.qty }))); }
  if (sample === "collect") { L.kind = "collect"; L.total = unit(100); L.paid = ckEqualShares(unit(100), MEMBERS)!["b"]!; }
  if (sample === "donation") { L.kind = "donation"; L.total = null; L.paid = unit(1350); }
  if (sample === "digital" || sample.startsWith("download")) { L.kind = "digital"; L.total = unit(12); }
  if (sample === "paid") L.paid = L.total ?? 0;
  if (sample === "ended") L.endsIn = 0;
  if (sample === "stopped") L.stopped = true;
  if (sample === "fix_no_retry") L.tries = 3;
  if (sample === "download_used") L.used = CHECKOUT.digital.most_downloads;
  if (sample.startsWith("pay_") && sample !== "pay_link") {   // the pay step's own screens, so every check walks them
    L.view = "pay"; L.step = sample === "pay_review" ? "review" : sample === "pay_waiting" ? "waiting" : sample === "pay_done" ? "done" : "failed";
    if (sample === "pay_done") L.at = Date.now();
  }
}
function linkView(): CkLinkView {
  const now = Date.now() / 1000, many = CHECKOUT.kinds[L.kind].payers === "many";
  const state = ckState(L.kind, many ? null : L.total, L.paid, now + L.endsIn * CK_DAY - (L.endsIn ? 0 : 1), L.stopped, now);
  const shares = L.kind === "collect" ? ckEqualShares(L.total!, MEMBERS)! : null;
  return { kind: L.kind, state, shop: t("sample_shop"), what: what(), total: L.total, paid: L.paid, due: L.total === null ? null : many ? L.total : L.total - L.paid, payReady: ready(), online: S.online,
    ...(L.kind === "basket" ? { items: ITEMS.map((i) => ({ name: t(i.name), qty: String(i.qty / 1000), amount: ckBasketTotal([{ price: unit(i.price), qty: i.qty }])! })) } : {}),
    ...(shares ? { share: { mine: shares["a"]!, minePaid: L.minePaid, members: MEMBERS.length, membersPaid: L.membersPaid + (L.minePaid ? 1 : 0) } } : {}),
    ...(L.kind === "donation" ? { suggested: [unit(5), unit(10), unit(25)], goal: unit(5000), receipt: L.receipt, receiptKind: ckReceiptKind(C.pack() as { checkout?: { donor_receipts?: string } }) } : {}),
    amount: L.amount, typed: L.typed, tried: L.tried, comingSoonHtml: L.notified ? noticeHtml(t, { level: "success", text: t("ck_soon_done") }) : noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } }) };
}
/** Asks the provider (the sandbox here): the request waits, and only the provider's answer makes it paid or failed. */
function send(): void {
  const v = linkView(), amount = ckAmountOf(v);
  if (L.step !== "review" || !S.online || amount === null) return;
  L.step = payMove("review", "waiting"); L.payId = newId(); const id = L.payId;
  LOG.emit("CheckoutPaymentAsked", { payment_id: id, link: LINK, amount, currency: C.pack().currency }, "server");
  window.setTimeout(() => {
    if (L.payId !== id || L.step !== "waiting") return;
    const ok = !S.fail; L.step = payMove("waiting", ok ? "done" : "failed"); L.at = Date.now();
    LOG.emit("PaymentStatusChanged", { payment_id: id, from_status: "pending_confirmation", to_status: ok ? "confirmed" : "failed", source: "provider_callback" }, "server");
    if (ok) { if (L.kind === "collect") L.minePaid = true; L.paid += amount; if (L.kind === "digital") { L.delivered = true; LOG.emit("DigitalGoodsDelivered", { payment_id: id, link: LINK, grant: newId() }, "server"); }
      if (L.kind === "donation" && L.receipt) LOG.emit("DonorReceiptSent", { payment_id: id, link: LINK, receipt_kind: ckReceiptKind(C.pack() as { checkout?: { donor_receipts?: string } }) }, "server"); }
    else { L.tries += 1; LOG.emit("PaymentFailed", { payment_id: id, link: LINK, reason: "declined" }, "server"); }
    draw();
  }, 1200);
}
function body(): string {
  const o = look();
  if (S.sample.startsWith("fix") && L.view === "link") {
    const made = Date.now() / 1000 - (S.sample === "fix_ended" ? CHECKOUT.fix.hours * 3600 : 600);
    return ckFixHtml({ state: L.fixUsed ? "used" : ckFixOpen(made, L.tries, "insufficient_funds", Date.now() / 1000), reason: "insufficient_funds", shop: t("sample_shop"), amount: L.total ?? 0, triesLeft: Math.max(0, CHECKOUT.fix.most_tries - L.tries), online: S.online }, o);
  }
  if (S.sample.startsWith("download") && L.view === "link")
    return ckDownloadHtml({ state: ckDownloadState(Date.now() / 1000 - 3600, L.used, Date.now() / 1000), shop: t("sample_shop"), files: 2, left: CHECKOUT.digital.most_downloads - L.used, online: S.online }, o);
  if (L.view === "pay") {
    const v = linkView(), w = ways();
    const after = L.step === "done" && L.kind === "digital" && L.delivered ? `<div class="ck-acts"><button type="button" class="primary" data-act="ck:files">${esc(t("ck_open_files"))}</button></div>` : "";
    const head = L.step === "review" ? focusHeadHtml({ t, icon, lang: W.htmlLang() }, { chip: "", act: "pay:close", cancel: true }) : "";   // the pay focus frame: only Cancel above the payment
    return head + payHtml({ t, icon, lang: W.htmlLang() }, { step: L.step, name: t("sample_shop"), handle: "mamas.kitchen", what: what(), amount: money(ckAmountOf(v) ?? 0), ways: w, way: L.way || w[0]?.id || "", online: S.online,
      ...(L.at ? { when: C.clock(L.at) } : {}) }) + after;
  }
  return ckLinkHtml(linkView(), o);
}
function page(): string {
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">${esc(address())}</span></div><div class="pbody"><div>${brandMark(DATA.brand.places, "web-header", S.dark, "plogo", 96)}</div>
    <div class="pwait" data-wait-area data-shape="form">${body()}</div>${appShortFooter(C)}</div>`;
}
function draw(): void {
  const el = $("#screen"); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = address();
  wireNotices(el);
  pageWaiting(WAIT, S, el, t, draw);                                  // PLACEHOLDER UPDATE 83: the page waits well on a first open
}
function act(a: string): void {
  const [k = "", v = "", x = ""] = a.split(":");
  if (k === "notify") L.notified = true;
  if (k === "ck") {
    if (v === "pick") { L.amount = Number(x); L.typed = ""; L.tried = false; }
    if (v === "continue") { L.tried = true; if (ckProblem(linkView()) === null) { L.view = "pay"; L.step = "review"; } }
    if (v === "retry" && S.online) { L.fixUsed = true; L.view = "pay"; L.step = "review"; send(); }
    if (v === "open" && S.online && L.used < CHECKOUT.digital.most_downloads) { L.used += 1; LOG.emit("DownloadOpened", { file: Number(x) + 1 }, "server"); }
    if (v === "files") { S.sample = "download"; L.view = "link"; L.used = 0; }
  }
  if (k === "pay") {
    if (v === "send") send();
    if (v === "again") L.step = payMove("failed", "review");
    if (v === "close") { L.view = "link"; L.step = "review"; L.amount = null; L.typed = ""; L.tried = false; }
  }
  if (k === "toggle" && v === "payway") L.way = x;
  if (k === "toggle" && v === "ck" && x === "receipt") L.receipt = !L.receipt;
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "real", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), SAMPLES, (k) => { load(k as Sample); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  load("pay_link"); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled") && b.tagName !== "INPUT") act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["act"]?.startsWith("toggle:")) act(el.dataset["act"]); });
  $("#screen").addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset["in"] === "ck:amount") { L.typed = el.value; L.amount = el.value.trim() ? ckParseAmount(el.value, decimals()) ?? 0 : null; }   // typing never redraws: nothing typed is lost
  });
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA)) { panel(); load(S.sample); } draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
