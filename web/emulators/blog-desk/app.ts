/** LynkBlog's staff desk (owner 2026-12-17; catalog/blog.v1.json, engine ts/src/bloglive.ts, pages ts/src/blogview.ts): LynkOmni's
 *  own staff screen at staff.lynkomni.com/blog, in a browser on a staff laptop. Each person signs in with their own staff PIN; a
 *  writer writes a post in parts with live facts and sees every check at once, LynkAssist drafts titles, a description, a summary,
 *  an outline and the social text (labelled, used only when a person chooses), the editor and the claims reviewer approve (never
 *  their own post, never the same person for both parts), the owner schedules or publishes, and a published post changes only by
 *  a dated correction a second editor approves. The Email tab shows LynkLetter's subscribers by choice (groups under 5 hidden) and
 *  the next weekly digest, never empty; Figures hide groups under 5; Log shows the automations and the audit with who and when. */
import { PageWait } from "../../../ts/src/placeholder.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { hardwareNoneHtml, turnFixedHtml } from "../../../ts/src/devicenote.js";
import { DeviceMode, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { brandMark } from "../../../ts/src/brand.js";
import { watchNames } from "../../../ts/src/names.js";
import { LeaveGuard, ScreenTrail, wireBrowserBar } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import type { SiteData } from "../../../ts/src/site.js";
import { blogFactsFrom, sampleBlog } from "../../../ts/src/blogview.js";
import { deskForm, deskHtml } from "../../../ts/src/blogdesk.js";
import { blMarkText, blNewPart, blPageName, blogEditAct, blogEditTyped } from "../../../ts/src/blogedit.js";
import { letterAct, letterTyped } from "../../../ts/src/letterdesk.js";
import { LiveLetter } from "../../../ts/src/letterlive.js";
import type { Desk, DeskTab } from "../../../ts/src/blogdesk.js";
import type { BlBlock, BlKind, BlSubscriber, BlTopic } from "../../../ts/src/bloglive.js";

declare const DATA: Build & { site: SiteData; blogArt: { light: string; dark: string } };
const S: PanelState & { fail: boolean } = { online: true, fail: false, type: "shop", tier: "max", country: "", realUser: false, practice: false, dark: false, lang: "en" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, () => "", t("no_events")); });
const WAIT = new PageWait();
/** The desk's staff (samples only: a real staff laptop keeps a slow salted hash of each PIN). 1590 is Johnny's duress PIN: the
 *  screen looks the same while the alert leaves silently. */
const STAFF = new StaffLock([
  { person: "johnny", name: "Johnny", role: "writer", pin: "2468", duress: "1590" },
  { person: "ana", name: "Ana", role: "editor", pin: "1357" },
  { person: "ben", name: "Ben", role: "claims_reviewer", pin: "3691" },
  { person: "grace", name: "Grace", role: "owner", pin: "4719" },
  { person: "sam", name: "Sam", role: "support", pin: "8024" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "blog-desk", online: () => S.online, redraw: () => draw(),
  emit: (type, payload, origin) => { LOG.emit(type, payload, origin); }, onLock: () => { D.open = null; D.form = null; D.msg = null; TRAIL?.clear("staff_lock"); } });
const DM = new DeviceMode(DEVICES, "computer", "non_touch");
/** The sample blog: two posts published through the engine from the English words, and a draft Johnny is writing. */
const BLOGS = sampleBlog(blogFactsFrom(DATA.site), (k) => W.english(k));
const NOW = Date.UTC(2026, 11, 17, 10, 0);
for (const p of BLOGS.published()) BLOGS.translate(p.key, Object.keys(DATA.i18n), (l) => l !== "xx");
const draftKey = BLOGS.create("johnny", NOW - 3_600_000, { kind: "guide", topic: "guides", title: W.english("lb_hint_title"), description: W.english("lb_hint_desc"),
  blocks: [{ k: "heading", level: 2, text: W.english("lb_s1_h1") }, { k: "paragraph", text: W.english("lb_s1_p2") }] }).id!;
/** LynkLetter's sample subscribers: references only (the addresses stay in the vault). */
const SUBS: BlSubscriber[] = Array.from({ length: 23 }, (_, i): BlSubscriber => ({ ref: `s${i}`, choice: i < 9 ? "every_post" : i < 21 ? "weekly" : "off", topics: i % 4 === 0 ? ["sell"] : [], lang: "en", consent: i !== 5 }));
/** LynkLetter's sample: 30 readers who confirmed (references only), 2 waiting for their click, 1 who left; a letter made from the
 *  newest post, approved by Ana, tested to staff and sent; its results are the engine's own totals (no opens). */
const LETTERS = new LiveLetter([{ id: "johnny", role: "writer" }, { id: "ana", role: "editor" }, { id: "ben", role: "writer" }, { id: "grace", role: "owner" }, { id: "sam", role: "support" }], BLOGS.facts);
LETTERS.testList = ["johnny", "ana", "grace"];
for (let k = 1; k <= 33; k++) { const ref = `r${k}`; LETTERS.subscribe(ref, ["blog", "product"], "en", 0, true, NOW - 9 * 86_400_000); if (k <= 31) LETTERS.confirm(ref, NOW - 9 * 86_400_000 + 600_000); }
LETTERS.unsubscribe("r31", NOW - 8 * 86_400_000);
{
  const p = BLOGS.published()[0]!;
  const id = LETTERS.create("johnny", NOW - 2 * 86_400_000, { list: "blog", subject: p.title, preheader: W.english("lb_lead"), blocks: p.blocks }).id!;
  LETTERS.submit("johnny", NOW - 2 * 86_400_000, id); LETTERS.review("ana", NOW - 2 * 86_400_000, id, true); LETTERS.test("johnny", NOW - 2 * 86_400_000, id, ["ana", "grace"]);
  LETTERS.send("grace", NOW - 2 * 86_400_000, id);
  for (let k = 0; k < 7; k++) LETTERS.visit(id, "a");
}
/** The sample texts of this page and the word each one is, so a preview shows them in the reader's language. */
const KEYS = new Map(["lb_hint_title", "lb_hint_desc", "lb_s_alt", ...["title", "desc", "h1", "h2", "h3", "p1", "p2", "p3", "l1", "l2", "l3"].flatMap((x) => [`lb_s1_${x}`, `lb_s2_${x}`])].map((k) => [W.english(k), k]));
const D: Desk = { t, en: (k) => W.english(k), icon, locale: C.locale(), blog: BLOGS, site: DATA.site, me: "", now: NOW, tab: "posts", open: null, form: null, reason: "", note: "", when: "2026-12-18T09:00", drafts: {}, subs: SUBS, msg: null, addKind: "paragraph", more: { langs: W.all().filter((x) => !x.code.startsWith("xx")).map((x) => ({ ...x, locale: x.code })), wordsIn: (lang) => (k, v) => W.at(lang, k, v), art: DATA.blogArt?.light ?? "" }, letter: { lt: LETTERS, open: null, when: "2026-12-18T09:00", langs: W.all().filter((x) => !x.code.startsWith("xx")), inLang: (lang, s) => { const k = KEYS.get(s); return k ? W.at(lang, k) : s; } } };

const OK: Record<string, string> = { save: "lb_ok_saved", submit: "lb_ok_submitted", approve: "lb_ok_approved", claims: "lb_ok_approved", back: "lb_ok_sent_back", schedule: "lb_ok_scheduled",
  publish: "lb_ok_published", correct: "lb_ok_correction", approvefix: "lb_ok_corrected", archive: "lb_ok_archived", feature: "lb_ok_featured", unschedule: "lb_ok_saved" };
const WHY = new Set(["role", "own_post", "same_person", "checks", "approvals", "state", "reason", "note", "time", "use_correction", "slug"]);
function deskAnswer(r: { ok: boolean; why?: string }, k: string): void {
  D.msg = r.ok ? { level: "success", text: t(OK[k] ?? "lb_ok_saved") } : { level: "error", text: t(WHY.has(r.why ?? "") ? `lb_err_${r.why}` : "lb_err_state") };
  if (r.ok) LOG.emit(`LynkBlog:${k}`, { post: D.open ?? "" }, "server");
}
function open(key: string | null): void { D.open = key; D.form = key ? deskForm(BLOGS.get(key)!) : null; D.drafts = {}; D.msg = null; D.reason = ""; D.note = ""; }
const moveBlock = (i: number, d: number): void => { const b = D.form!.blocks; const j = i + d; if (j < 0 || j >= b.length) return; [b[i], b[j]] = [b[j]!, b[i]!]; };
/** Puts a mark or a link into a text box of the editor, around the words chosen there; the box keeps its place. */
function markBox(ns: string, i: number, how: string): void {
  const box = document.getElementById(`blB${i}`) as HTMLTextAreaElement | null; if (!box || !how) return;
  box.value = blMarkText(box.value, box.selectionStart, box.selectionEnd, how, blPageName(D, how)); typed(box); box.focus(); void ns;
}
function act(a: string): void {
  if (GATE.act(a)) return;
  if (!a.startsWith("bd:")) return;
  const [, k = "", v = "", x = "", y = ""] = a.split(":");
  const me = GATE.me()?.person ?? "", at = D.now, key = D.open ?? "";
  D.me = me;
  if (k === "mark") { markBox("bd", Number(v), x); return; }
  if (k === "lt" && v === "mark") { markBox("bd:lt", Number(x), y); return; }
  if (k === "lt") { const r = letterAct(D, v, x); D.msg = r ? { level: r.ok ? "success" : "error", text: r.text } : null; if (r?.ok) LOG.emit(`LynkLetter:${v}`, { letter: D.letter?.open ?? "" }, "server"); draw(); return; }
  if (k === "tab") { D.tab = (["posts", "review", "letter", "figures", "log"] as const).includes(v as DeskTab) ? v as DeskTab : "posts"; open(null); }
  else if (k === "open") { D.tab = D.tab === "review" ? "review" : "posts"; open(v); D.tab = "posts"; }
  else if (k === "close") open(null);
  else if (k === "new") { const r = BLOGS.create(me, at, { kind: "article", topic: "guides", title: "" }); if (r.ok) open(r.id!); else deskAnswer(r, "new"); }
  else if (k === "add" && D.form) D.form.blocks.push(blNewPart(D, D.addKind));
  else if (k === "remove" && D.form) D.form.blocks.splice(Number(v), 1);
  else if (k === "up" && D.form) moveBlock(Number(v), -1);
  else if (k === "down" && D.form) moveBlock(Number(v), 1);
  else if (k === "goto") { document.getElementById(`blk-${v}`)?.focus(); return; }
  else if (k === "suggest") D.drafts[v] = BLOGS.suggest(key, v as never);
  else if (k === "use" && D.form) { const txt = D.drafts[y]?.[Number(x)] ?? ""; if (v === "title") D.form.title = txt; else D.form.description = txt; const r = BLOGS.accept(me, at, key, v as "title" | "description", txt); deskAnswer(r, "save"); }
  else if (k === "save" && D.form) deskAnswer(BLOGS.edit(me, at, key, D.form), "save");
  else if (k === "submit" && D.form) { const r = BLOGS.edit(me, at, key, D.form); deskAnswer(r.ok ? BLOGS.submit(me, at, key) : r, "submit"); }
  else if (k === "approve") deskAnswer(BLOGS.review(me, at, key, "editor", true), "approve");
  else if (k === "claims") deskAnswer(BLOGS.review(me, at, key, "claims", true), "claims");
  else if (k === "back") deskAnswer(BLOGS.review(me, at, key, GATE.role() === "claims_reviewer" ? "claims" : "editor", false, D.reason), "back");
  else if (k === "schedule") deskAnswer(BLOGS.schedule(me, at, key, Date.parse(`${D.when}:00Z`)), "schedule");
  else if (k === "unschedule") deskAnswer(BLOGS.unschedule(me, at, key), "unschedule");
  else if (k === "publish") { const r = BLOGS.publish(me, at, key); deskAnswer(r, "publish"); if (r.ok) BLOGS.translate(key, Object.keys(DATA.i18n), (l) => l !== "xx"); }
  else if (k === "correct" && D.form) deskAnswer(BLOGS.correct(me, at, key, D.note, { title: D.form.title, description: D.form.description, blocks: D.form.blocks }), "correct");
  else if (k === "approvefix") deskAnswer(BLOGS.approveCorrection(me, at, key), "approvefix");
  else if (k === "feature") deskAnswer(BLOGS.feature(me, at, key), "feature");
  else if (k === "archive") deskAnswer(BLOGS.archive(me, at, key, D.more?.to || null), "archive");
  else { const r = blogEditAct(D, k, v); if (!r) return; if (r.res) deskAnswer(r.res, "save"); else D.msg = null; if (r.keep) { draw(); return; } }
  if (D.open && BLOGS.get(D.open)) { const p = BLOGS.get(D.open)!; if (k !== "add" && k !== "remove" && k !== "up" && k !== "down" && k !== "suggest") D.form = deskForm(p); }
  draw();
}
function screen(): string {
  const head = `<header class="hub-head">${brandMark(DATA.brand.places, "web-header", S.dark, "hub-logo", 110)}<strong>LynkBlog · ${esc(t("lb_desk"))}</strong></header>`;
  if (!GATE.open) return `${head}<main class="hub-main">${GATE.view("dk-gate dk-scroll")}</main>`;
  D.me = GATE.me()?.person ?? ""; D.locale = C.locale();
  return `${head}<main class="hub-main" id="main" tabindex="-1">${GATE.whoRow()}${deskHtml(D)}</main>`;
}
const place = (): string => (D.open ? `/blog/${BLOGS.get(D.open)?.slug ?? ""}` : D.tab === "posts" ? "/blog" : `/blog?view=${D.tab}`);
function draw(): void {
  const el = $("#screen"); DM.apply(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const keep = document.querySelector<HTMLElement>("#screen .hub-main")?.scrollTop ?? 0;
  el.innerHTML = `<div class="bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${navButtons()}<span class="url">${icon("ui-lock")}<span>staff.lynkomni.com${esc(place())}</span></span></div>${screen()}`;
  const m = el.querySelector<HTMLElement>(".hub-main"); if (m) m.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://staff.lynkomni.com${place()}`;
  pageWaiting(WAIT, { online: S.online, firstOpen: S.firstOpen }, el, t, draw);
  TRAIL?.seen(); BAR?.();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang"], S, W, C) + deviceChoiceHtml(DM, t) + turnFixedHtml(t, "turn_fixed_laptop") + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, () => "", t("no_events"));
  stateButtons($("#stateButtons"), ["signed_in", "lock_screen", "duress", "posts", "draft", "published", "review", "letter", "letter_sent", "figures", "log"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); GATE.open = false; draw(); return; }
    if (k === "draft") { D.tab = "posts"; open(draftKey); }
    else if (k === "published") { D.tab = "posts"; open(BLOGS.published()[0]?.key ?? null); }
    else if (k === "letter_sent") { D.tab = "letter"; open(null); if (D.letter) D.letter.open = LETTERS.archive()[0]?.key ?? null; }
    else if (k === "posts" || k === "review" || k === "letter" || k === "figures" || k === "log") { D.tab = k; open(null); if (D.letter) D.letter.open = null; }
    GATE.goAfterPin(() => draw()); draw();                         // the PIN is never skipped
  });
}
/** Back and Forward (NAVIGATION UPDATE 102): a post has its own address; a tab is a view of the desk. A staff Lock clears the trail. */
type Place = { tab: DeskTab; open: string | null };
let TRAIL: ScreenTrail<Place> | null = null;
let BAR: (() => void) | null = null;
const navButtons = (): string => `<span class="navbtns">${(["back", "forward", "reload"] as const).map((w) => `<button type="button" class="navb${w === "forward" ? " fwd" : ""}" id="${w === "back" ? "hBack" : w === "forward" ? "hFwd" : "hReload"}" data-hist="${w}" aria-label="${esc(t(`key_${w}`))}" title="${esc(t(`key_${w}`))}"${w === "back" && !TRAIL?.canBack() ? " disabled" : w === "forward" && !TRAIL?.canForward() ? " disabled" : ""}>${icon(w === "reload" ? "ui-sync" : "ui-arrow-left")}</button>`).join("")}</span>`;
function startTrail(): void {
  TRAIL = new ScreenTrail<Place>(HISTORY_RULES, {
    address: () => (GATE.open ? place() : ""),
    snapshot: () => ({ tab: D.tab, open: D.open }),
    restore: (c) => { D.tab = c.tab; open(c.open); draw(); },
    view: () => ({ scroll: document.querySelector<HTMLElement>("#screen .hub-main")?.scrollTop ?? 0 }),
  }, { device: "computer", keys: true, guard: new LeaveGuard(HISTORY_RULES, () => document.getElementById("screen"), (k) => t(k)) });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  BAR();
}
function typed(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): void {
  const k = el.dataset["in"] ?? "", f = D.form; if (!k.startsWith("bd:")) return;
  const [, what = "", i = ""] = k.split(":"), n = Number(i), b = f?.blocks[n];
  const mine = what === "linkto" ? null : what === "lt" || what === "block" ? null : blogEditTyped(D, what, n, el.value);
  if (what === "linkto" || (what === "lt" && i === "linkto")) { markBox("bd", what === "lt" ? Number(k.split(":")[3]) : n, el.value); el.value = ""; return; }
  if (mine !== null) { if (mine === "draw") draw(); else if (mine === "list" && el.tagName !== "SELECT") { const l = document.getElementById("blList"), box = document.createElement("div"); box.innerHTML = deskHtml(D); if (l) l.innerHTML = box.querySelector("#blList")?.innerHTML ?? ""; } return; }
  if (what === "lt") { if (letterTyped(D, k.slice(6), el.value, (el as HTMLInputElement).checked)) draw(); return; }
  if (what === "reason") D.reason = el.value;
  else if (what === "note") D.note = el.value;
  else if (what === "when") D.when = el.value;
  else if (what === "addkind") D.addKind = el.value as BlBlock["k"];
  else if (!f) return;
  else if (what === "title") f.title = el.value;
  else if (what === "description") f.description = el.value;
  else if (what === "slug") f.slug = el.value;
  else if (what === "kind") f.kind = el.value as BlKind;
  else if (what === "topic") f.topic = el.value as BlTopic;
  else if (what === "block" && b) { if (b.k === "list") b.items = el.value.split("\n").map((x) => x.trim()).filter(Boolean); else if ("text" in b) (b as { text: string }).text = el.value; }
  else if (what === "alt" && b?.k === "image") b.alt = el.value;
  else if (what === "family" && b?.k === "product") b.family = el.value;
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw(); startTrail();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("input", (e) => typed(e.target as HTMLInputElement));      // kept as typed; the checks follow on the next step
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.closest("#screen") && el.dataset["in"]) { typed(el); if (el.tagName === "SELECT") draw(); } });
  document.addEventListener("keydown", (e) => { GATE.key(e); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["ctl"] === "version") { DM.version = el.value === "touch" ? "touch" : "non_touch"; panel(); draw(); return; } if (panelChange(el as unknown as HTMLSelectElement, S, DATA)) panel(); draw(); });
  window.setInterval(() => { if (GATE.tick()) draw(); }, 1000);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 1180);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
