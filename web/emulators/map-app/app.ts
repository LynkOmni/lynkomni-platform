/** LynkMap on a person's own phone, tablet or computer (MAP): app.lynkomni.com/map. Everything is drawn by the shared view
 *  (ts/src/mapview.ts) on the working engine; this page only gives it the words, the countries, the prices and the sample map. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { whatYouGetHtml } from "../../../ts/src/plans.js";
import type { TierFeatures } from "../../../ts/src/plans.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { sampleQuote } from "../../../ts/src/samplefx.js";
import { MS_NAMES, MS_PICTURES, MS_ROADS, MS_STREETS, MS_TOWNS, MS_WORLD } from "../../../ts/src/mapsample.generated.js";
import { keepValue, keptValue } from "../../../ts/src/storage.js";
import { loadPrefs } from "../../../ts/src/soundprefs.js";
import { MapView } from "../../../ts/src/mapview.js";

declare const DATA: Build & { map: { currency: string; tiers: string[]; cents: number[]; features: TierFeatures[] | null; yearMonths: number; best: string; apiFree: number; api: [string, number][] } };
const STAGES = ["explore", "place", "style", "route", "when", "nextweek", "traffic", "shops", "border", "located", "noplace", "guide", "lost", "arrived", "track", "unit", "team", "areas", "day", "copy", "promise", "sales", "files", "shop", "inside", "indoor", "visit", "check", "changes", "plans", "sharedlist", "sharedplace", "person", "ended"] as const;
type Stage = (typeof STAGES)[number];
const S: PanelState & { stage: Stage; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "explore", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const usd = (cents: number): string => new Intl.NumberFormat(C.locale(), { style: "currency", currency: DATA.map.currency }).format(cents / 100), num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
/** The person's own choices for the map (colours, distances, voice), remembered on this device: catalog/storage.v1.json map. */
const KEPT: Record<string, string | null> = (() => { try { return JSON.parse(keptValue("lynkomni.map.v1") ?? "{}") as Record<string, string | null>; } catch { return {}; } })();
const keepMap = (k: string, v: string | null): void => { KEPT[k] = v; keepValue("lynkomni.map.v1", JSON.stringify(KEPT)); };
/** The device's own voice in the person's language; false when it has none, and then the screen says so. */
const voices = (): SpeechSynthesisVoice[] => ("speechSynthesis" in window ? window.speechSynthesis.getVoices().filter((x) => x.lang.toLowerCase().startsWith(W.htmlLang().slice(0, 2).toLowerCase())) : []);
const sayAloud = (text: string): boolean => { if (!("speechSynthesis" in window)) return false; const own = voices(), v = own.find((x) => x.name === KEPT["who"]) ?? own[0]; if (!v) return false; const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.volume = { low: 0.4, medium: 0.7, high: 1 }[loadPrefs().volume]; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); return true; };
const OPENED = Math.floor(Date.now() / 1000);   // sample rates count as fetched when this page was opened
const V = new MapView({
  t: (k, v) => t(k, v), esc, locale: () => C.locale(), lang: () => `${S.lang}/${S.country}`, dark: () => S.dark, online: () => S.online, now: () => Math.floor(Date.now() / 1000), pictures: MS_PICTURES, font: "Inter, sans-serif",
  still: () => matchMedia("(prefers-reduced-motion: reduce)").matches, home: () => { const p = C.pack(); return { country: p.sample ? "" : p.code, zone: p.tz }; },
  facts: (cc) => { const p = DATA.packs[cc]; return p ? { currency: p.currency, tz: p.tz, name: p.name, locale: p.locale } : null; },
  rate: (from, to) => { const num = sampleQuote(from, to, 1_000_000); return num ? { num, den: 1_000_000, t: OPENED, source: t("mp_x_sample") } : null; }, keep: keepMap, voice: { on: () => KEPT["voice"] !== "0", set: (on) => { keepMap("voice", on ? "1" : "0"); if (!on && "speechSynthesis" in window) window.speechSynthesis.cancel(); }, say: sayAloud, list: () => [...new Set(voices().map((x) => x.name))], which: () => KEPT["who"] ?? "", pick: (n) => { keepMap("who", n || null); } }, kept: (k) => KEPT[k] ?? null, store: (k, v) => keepValue(`lynkomni.map.${k}.v1`, v === "[]" ? null : v), stored: (k) => keptValue(`lynkomni.map.${k}.v1`),
  plans: () => ({ currency: DATA.map.currency, best: DATA.map.best, year_months: DATA.map.yearMonths, list: DATA.map.tiers.map((tier, i) => ({ tier, name: t(`ws_tier_${tier}`), cents: DATA.map.cents[i]!, gives: DATA.map.features ? whatYouGetHtml(DATA.map.features, DATA.map.tiers, i, t, C.locale(), icon) : "" })),
    api: [{ name: t("mp_dev_free"), price: t("mp_dev_calls", { n: num(DATA.map.apiFree) }) }, ...DATA.map.api.map(([k, c]) => ({ name: t(k === "tiles" ? "mp_dev_tiles" : k === "find" ? "mp_dev_find" : "mp_dev_route"), price: t("mp_per", { price: usd(c), n: num(1000) }) }))] }),
}, { world: MS_WORLD, towns: MS_TOWNS, names: MS_NAMES, roads: MS_ROADS, streets: MS_STREETS, made: "2026-12-24" });

const WAIT = new PageWait();
/** Back and Forward (NAVIGATION UPDATE 102): each tab, a chosen place and a followed vehicle are places; being guided happens in place on Navigate and is never brought back. */
const N = { get at(): string { return V.spot(); }, set at(x: string) { V.toSpot(x); } };
let TRAIL: ScreenTrail<Partial<typeof N>> | null = null;
const place = (): { id: string; path: string; step?: string } => { const x = V.where(), w = x === "guide" || x === "arrived" ? "route" : x; return { id: w, path: w === "visit" ? "/safi.shop/map" : w === "shop" ? "/e/map" : "/map", ...(["explore", "visit", "shop"].includes(w) ? {} : { step: w }) }; };
const address = (): void => { const a = document.getElementById("address"), p = place(); if (a) a.textContent = `${p.id === "visit" ? "shop" : "app"}.lynkomni.com${p.path}${p.step ? `?step=${p.step}` : ""}`; };
const seen = (): void => { address(); TRAIL?.seen(); };

function draw(): void {
  const el = $("#screen"); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned); applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  if (!el.querySelector(".mp")) { el.innerHTML = `<div id="lynkmap"></div>`; V.mount($("#lynkmap")); if (location.hash.length > 1) V.open_link(location.hash); } else V.words();
  pageWaiting(WAIT, S, el, t, draw); seen();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => { S.stage = k as Stage; V.show(k); seen(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) { V.act(b.dataset["act"] ?? ""); seen(); if (!document.activeElement?.matches("input, textarea")) KEYS.hide(); } });
  document.addEventListener("keydown", (e) => { const k = e.key === "Enter" ? { "map:ask": "map:asked", "map:w-draft": "map:w-drafted" }[(e.target as HTMLElement).dataset?.["in"] ?? ""] : undefined; if (k) { e.preventDefault(); V.act(k); seen(); } });
  document.addEventListener("submit", (e) => { if ((e.target as HTMLElement).matches("[data-map-find]")) { e.preventDefault(); V.act("map:find"); } });
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement; if (i.matches("[data-in]:not(select)")) V.input(i.dataset["in"] ?? "", i.value); });
  document.addEventListener("change", (e) => { const i = e.target as HTMLSelectElement; if (i.matches("select[data-in]")) V.input(i.dataset["in"] ?? "", i.value); else if (i.matches("[data-map-photo]")) { const p = i as unknown as HTMLInputElement, f = p.files?.[0]; if (f) V.photo(f, f.name); p.value = ""; } else if (i.matches("[data-map-review]")) { const p = i as unknown as HTMLInputElement, f = p.files?.[0]; if (f) V.reviewPicture(f, f.name); p.value = ""; } else if (i.matches("[data-map-inside]")) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void f.text().then((x) => V.layout(x)); } else if (i.matches("[data-map-own]")) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void f.text().then((x) => V.ownFile(x, f.name)); } else if (i.matches("[data-map-file]")) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void f.text().then((x) => V.file(x, f.name)); } });
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
TRAIL = deviceTrail(HISTORY_RULES, { where: place, state: N, keys: ["at"], draw: () => draw(), scroll: () => document.querySelector<HTMLElement>("#screen .mp-body"), device: "phone" });
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
/** The device's own on-screen keyboard: typing opens the keyboard drawn inside the device screen, never the tester's own. */
const KEYS = new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
