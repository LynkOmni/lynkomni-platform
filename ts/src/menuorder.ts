/**
 * MENU ORDER on screen (owner rule 2026-12-18, approved in full and locked; project doc claude/lynkomni-menu-order.md).
 *
 * Every menu and list of links a screen draws is marked with data-order: "alpha" (sorted in the reader's alphabet) or "fixed"
 * with data-why naming its reason from catalog/navigation.v1.json menu_order. wireMenus(root) runs after every draw, in the same
 * task as the draw, so a list is in its final order before the screen is painted and never jumps (part 6 point 16):
 *   - items are sorted with ts/src/navigation.ts menuOrder; data-place="first" (Home, a service's start page) and
 *     data-place="last" (Settings, Help, Sign out, Lock) keep their places; an item's label is its data-label or its own words;
 *   - a list longer than find_over gets a Find box (Lynk name, plain word and description in the reader's language; anchors are
 *     never hidden; a find that finds nothing is counted only as a total, services/menu_finds.py);
 *   - a list longer than headings_over gets a heading at each first letter and an A to Z strip on the end side with only the
 *     letters that have items;
 *   - typing letters jumps to the first item that starts with them (a second key within a second continues the word);
 *   - Pinned (at most pinned_max, kept with the person or the staff member's PIN on a shared device) and Recent (at most
 *     recent_max, in memory only, never on a customer screen or a shared device without a staff sign-in, cleared on sign-out and
 *     Lock) sit above the A to Z list in their own labelled groups, and the items stay in their A to Z place too;
 *   - every item says its place to a screen reader ("5 of 14"); right-to-left runs from the start side;
 *   - the one-time "Menus are now A to Z" notice, and a dot on the items that moved for moved_dot_days.
 * Words live in web/menuorder (prefix mo_); styles in web/shell/menuorder.css.
 */
import { menuKey, menuLetter, menuOrder } from "./navigation.js";
import type { MenuItem } from "./navigation.js";
import { keepValue, keptValue } from "./storage.js";
import { NAV } from "./navigation.generated.js";

type Say = (k: string, v?: Record<string, string | number>) => string;
const MO = NAV.menu_order;
/** Kept on the device only as listed in catalog/storage.v1.json (menu_pins, menu_seen, menu_recent). */
const MO_PINS_KEY = "lynkomni.menu.pins.v1", MO_SEEN_KEY = "lynkomni.menu.seen.v1", MO_RECENT_KEY = "lynkomni.menu.recent.v1";
const moEsc = (s: string): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Who is looking: pins follow the person (or the staff member on a shared device); recent is only for a signed-in person. */
export interface MenuViewer { id: string; recent: boolean }
let moViewer: MenuViewer | null = null;
export const setMenuViewer = (v: MenuViewer | null): void => { moViewer = v; if (!v) moRecent.clear(); };
/** Sign-out and Lock: what was used recently is forgotten at once. */
export const clearMenuRecent = (): void => { moRecent.clear(); };

/** The person's own switch for Recent (it follows them, like their pins): off forgets what was opened at once and keeps nothing. */
export const menuRecentOn = (): boolean => keptValue(MO_RECENT_KEY) !== "0";
export const setMenuRecentOn = (on: boolean): void => { keepValue(MO_RECENT_KEY, on ? "1" : "0"); if (!on) moRecent.clear(); };

const moRecent = new Map<string, string[]>();
const moMissed = new Map<string, number>();
/** Finds that found nothing, as totals by language and word (sent as the day's totals; services/menu_finds.py). */
export const menuFindsMissed = (): Record<string, Record<string, number>> => {
  const out: Record<string, Record<string, number>> = {};
  for (const [k, n] of moMissed) { const [lang = "en", w = ""] = k.split("\u0001"); (out[lang] ??= {})[w] = n; }
  return out;
};

const moLangOf = (el: Element): string => el.closest("[lang]")?.getAttribute("lang") || el.ownerDocument.documentElement.lang || "en";
const moItems = (box: Element): HTMLElement[] => Array.from(box.children).filter((c): c is HTMLElement =>
  c instanceof HTMLElement && !c.classList.contains("mo-part") && !c.hasAttribute("data-mo-extra"));
/** The words of an item: its data-label, else the first words it shows (a badge or count beside them is left out). */
export function moLabel(el: Element): string {
  const own = (el as HTMLElement).dataset?.["label"];
  if (own) return own;
  const inner = el.querySelector<HTMLElement>("[data-label]")?.dataset["label"];
  if (inner) return inner;
  const span = el.querySelector(".nm, .lname, span:not(.dot):not(.badge):not(.ic):not(.mo-dot):not([aria-hidden='true'])");
  return ((span ?? el).textContent ?? "").replace(/\s+/g, " ").trim();
}
const moPlace = (el: HTMLElement): "first" | "last" | undefined => {
  const p = el.dataset["place"] ?? el.querySelector<HTMLElement>("[data-place]")?.dataset["place"];
  return p === "first" || p === "last" ? p : undefined;
};

/** Sorts one marked list in place (no-op when it is already in order), then adds its long-list parts. */
function moSortBox(box: HTMLElement, say: Say | undefined): void {
  const lang = moLangOf(box);
  const items = moItems(box);
  if (items.length < 2) return;
  const before = items.map((el, i) => ({ el, i }));
  const order = menuOrder(before.map(({ el, i }) => ({ id: String(i).padStart(5, "0"), label: moLabel(el), place: moPlace(el), el } as MenuItem & { el: HTMLElement })), lang);
  const changed = order.some((x, i) => x.el !== items[i]);
  if (changed) for (const x of order) box.appendChild(x.el);
  const total = order.length;
  order.forEach((x, i) => {
    const pos = say ? say("mo_of", { n: i + 1, total }) : `${i + 1} / ${total}`;
    if (x.el.getAttribute("aria-description") !== pos) x.el.setAttribute("aria-description", pos);
    x.el.dataset["moKey"] = String(i);
  });
  box.dataset["moCount"] = String(total);
  if (box.dataset["menu"]) moMoved(box, before.map((b) => b.el), order.map((x) => x.el));
  // A footer or other link directory laid out in balanced columns stays A to Z but takes no Find box or strip (data-find="off"):
  // its columns are read at a glance and the page's own search covers it.
  if (say && total > MO.find_over && box.dataset["find"] !== "off") moLong(box, order.map((x) => x.el), lang, say);
}

/** The Find box, Pinned, Recent, letter headings and the A to Z strip of a long list, drawn once beside it. */
const moWrapOf = new WeakMap<HTMLElement, HTMLElement>();
/** A heading at each first letter of a list longer than headings_over (old headings taken out first); returns the letters. */
function moHeadings(box: HTMLElement, items: HTMLElement[], lang: string): string[] {
  for (const old of Array.from(box.querySelectorAll(":scope > .mo-letter"))) old.remove();
  // Headings and the strip belong to long lists of things (countries, contacts, items, Names A to Z: a ul or ol); a side bar or
  // menu of links keeps its rows together and uses Find, Pinned and Recent.
  if (items.length <= MO.headings_over || (box.tagName !== "UL" && box.tagName !== "OL")) return [];
  // One letter for the whole list (every service starts with Lynk) helps nobody: no heading and no strip.
  if (new Set(items.filter((el) => !moPlace(el)).map((el) => menuLetter(moLabel(el), lang))).size < 2) return [];
  const doc = box.ownerDocument;
  let last = "";
  const letters: string[] = [];
  for (const el of items) {
    if (moPlace(el)) continue;
    const L = menuLetter(moLabel(el), lang);
    if (L !== last) {
      last = L; letters.push(L);
      const h = doc.createElement("li");
      h.className = "mo-letter"; h.setAttribute("data-mo-extra", ""); h.setAttribute("role", "presentation"); h.dataset["letter"] = L; h.textContent = L;
      box.insertBefore(h, el);
    }
  }
  return letters;
}
function moLong(box: HTMLElement, items: HTMLElement[], lang: string, say: Say): void {
  if (box.tagName === "SELECT") return;   // a drop-down has its own Find inside its list (ts/src/chooser.ts); a second one beside it would also uncover the select
  const id = box.dataset["menu"] ?? "";
  const doc = box.ownerDocument;
  const outer = box.parentElement;
  if (!outer) return;
  // The parts live in a wrapper of their own that takes the list's place, so a screen that redraws its children by position
  // or lays them out in a grid never meets an extra sibling. A list drawn again inside an old wrapper gets fresh parts.
  let parent: HTMLElement;
  if (outer.classList.contains("mo-wrap")) {
    parent = outer;
    if (moWrapOf.get(parent) === box) { moHeadings(box, items, lang); return; }   // the same list sorted again: fresh headings only
    for (const old of Array.from(parent.querySelectorAll(":scope > .mo-part, :scope > .mo-strip"))) old.remove();
  } else {
    parent = doc.createElement("div");
    parent.className = "mo-wrap";
    outer.insertBefore(parent, box);
    parent.appendChild(box);
  }
  moWrapOf.set(parent, box);
  // Letter headings and the strip for the longest lists.
  const letters = moHeadings(box, items, lang);
  if (letters.length) {
    {
      const strip = doc.createElement("nav");
      strip.className = "mo-strip"; strip.setAttribute("aria-label", say("mo_letters")); strip.dataset["order"] = "fixed"; strip.dataset["why"] = "anchors";
      strip.innerHTML = letters.map((L) => `<button type="button" class="mo-stripkey" data-mo-letter="${moEsc(L)}" aria-label="${moEsc(say("mo_jump", { letter: L }))}">${moEsc(L)}</button>`).join("");
      strip.addEventListener("click", (e) => {
        const L = (e.target as HTMLElement).closest<HTMLElement>("[data-mo-letter]")?.dataset["moLetter"];
        const h = L ? box.querySelector<HTMLElement>(`.mo-letter[data-letter="${CSS.escape(L)}"]`) : null;
        const first = h?.nextElementSibling as HTMLElement | null;
        h?.scrollIntoView({ block: "start" });
        (first?.matches("a,button,[tabindex]") ? first : first?.querySelector<HTMLElement>("a,button,[tabindex]"))?.focus({ preventScroll: true });
      });
      parent.classList.add("mo-hasstrip");
      // The strip shows only where the list has room beside it (at least 360 px); a narrow side bar keeps its width and uses
      // Find. Measured once after the frame is drawn, when the size is already known, so drawing never waits for it.
      const wrap = parent, view = doc.defaultView;
      view?.requestAnimationFrame(() => { if (wrap.isConnected) wrap.classList.toggle("mo-roomy", wrap.clientWidth >= 360); });
      parent.appendChild(strip);
    }
  }
  const tools = doc.createElement("div");
  tools.className = "mo-tools mo-part";
  const fid = `mo-find-${Math.random().toString(36).slice(2, 8)}`;
  tools.innerHTML = `<label class="mo-findlabel" for="${fid}">${moEsc(say("mo_find"))}</label><input id="${fid}" class="mo-find" type="search" autocomplete="off" data-recents="menu" placeholder="${moEsc(say("mo_find_hint"))}" aria-controls="${moEsc(box.id || "")}">`
    + `<p class="mo-none" hidden></p>`;
  parent.insertBefore(tools, box);
  // Pinned and Recent, above the A to Z list; items stay in their A to Z place too.
  const groups = doc.createElement("div");
  groups.className = "mo-groups mo-part";
  parent.insertBefore(groups, box);
  const drawGroups = (): void => {
    const pins = moPins(id);
    const rec = moViewer?.recent && menuRecentOn() ? (moRecent.get(id) ?? []) : [];
    const byKey = new Map(items.map((el) => [moKeyOf(el), el] as const));
    const part = (word: string, keys: string[], cls: string, extra: string): string => {
      const els = keys.map((k) => byKey.get(k)).filter((e): e is HTMLElement => !!e);
      if (!els.length) return "";
      return `<section class="mo-group ${cls}" aria-label="${moEsc(word)}"><h3 class="mo-ghead">${moEsc(word)}${extra}</h3><div class="mo-gitems" data-order="fixed" data-why="most_used">${els.map((e) => e.outerHTML.replace(/\sid="[^"]*"/g, "")).join("")}</div></section>`;
    };
    groups.innerHTML = part(say("mo_pinned"), pins, "mo-pins", ` <button type="button" class="mo-textbtn" data-mo-unpin-all>${moEsc(say("mo_pins_clear"))}</button>`)
      + part(say("mo_recent"), rec.filter((k) => !pins.includes(k)), "mo-recent", "");
    if (moViewer) groups.insertAdjacentHTML("beforeend", `<button type="button" class="mo-textbtn mo-pinmode" data-mo-pinmode aria-pressed="${box.dataset["moPinning"] === "on"}">${moEsc(say(box.dataset["moPinning"] === "on" ? "mo_pins_done" : "mo_pins_edit"))}</button>`);
    for (const el of items) {
      const k = moKeyOf(el);
      let b = el.querySelector<HTMLButtonElement>(":scope > .mo-pinbtn");
      if (box.dataset["moPinning"] !== "on") { b?.remove(); continue; }
      if (!b) { b = doc.createElement("button"); b.type = "button"; b.className = "mo-pinbtn"; b.dataset["moPin"] = k; el.appendChild(b); }
      const on = pins.includes(k);
      b.setAttribute("aria-pressed", String(on)); b.textContent = say(on ? "mo_unpin" : "mo_pin");
      b.setAttribute("aria-label", `${say(on ? "mo_unpin" : "mo_pin")}: ${moLabel(el)}`);
    }
  };
  drawGroups();
  groups.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-mo-unpin-all]")) { moSetPins(id, []); drawGroups(); }
    else if (t.closest("[data-mo-pinmode]")) { box.dataset["moPinning"] = box.dataset["moPinning"] === "on" ? "off" : "on"; drawGroups(); }
  });
  box.addEventListener("click", (e) => {
    const pin = (e.target as HTMLElement).closest<HTMLElement>("[data-mo-pin]");
    if (pin) {
      e.preventDefault(); e.stopPropagation();
      const k = pin.dataset["moPin"]!, cur = moPins(id);
      if (cur.includes(k)) moSetPins(id, cur.filter((x) => x !== k));
      else if (cur.length < MO.pinned_max) moSetPins(id, [...cur, k]);
      else { const none = tools.querySelector<HTMLElement>(".mo-none")!; none.hidden = false; none.textContent = say("mo_pins_full", { n: MO.pinned_max }); }
      drawGroups();
      return;
    }
    const item = (e.target as HTMLElement).closest<HTMLElement>("[data-mo-key]");
    if (item && moViewer?.recent && menuRecentOn()) {
      const k = moKeyOf(item), cur = (moRecent.get(id) ?? []).filter((x) => x !== k);
      moRecent.set(id, [k, ...cur].slice(0, MO.recent_max));
    }
  }, true);
  const find = tools.querySelector<HTMLInputElement>(".mo-find")!;
  find.addEventListener("input", () => {
    const q = find.value.trim();
    const qk = q ? JSON.stringify(menuKey(q, lang).slice(0, -1)).slice(1, -1) : "";
    let shown = 0;
    for (const el of items) {
      if (moPlace(el)) { el.hidden = false; continue; }   // Find never hides the anchors
      const hay = [moLabel(el), el.dataset["plain"] ?? "", el.dataset["about"] ?? ""];
      const hit = !q || hay.some((h) => moMatches(h, q, lang, qk));
      el.hidden = !hit;
      if (hit) shown++;
    }
    for (const h of Array.from(box.querySelectorAll<HTMLElement>(".mo-letter"))) {
      let n = h.nextElementSibling as HTMLElement | null, any = false;
      while (n && !n.classList.contains("mo-letter")) { if (!n.hidden) any = true; n = n.nextElementSibling as HTMLElement | null; }
      h.hidden = !any;
    }
    const none = tools.querySelector<HTMLElement>(".mo-none")!;
    none.hidden = shown > 0 || !q;
    if (!shown && q) {
      none.textContent = say("mo_find_none", { q });
      const k = `${lang}\u0001${q.toLowerCase()}`;
      moMissed.set(k, (moMissed.get(k) ?? 0) + 1);
    }
  });
}

/** Does a label match what was typed: any word of it starts with it, in the reader's alphabet (case and accents ignored). */
function moMatches(label: string, q: string, lang: string, qk: string): boolean {
  if (label.toLowerCase().includes(q.toLowerCase())) return true;
  const words = label.split(/\s+/);
  return words.some((w) => JSON.stringify(menuKey(w, lang)).slice(1, -1).startsWith(qk)) || JSON.stringify(menuKey(label, lang)).slice(1, -1).startsWith(qk);
}

const moKeyOf = (el: HTMLElement): string => el.dataset["act"] ?? el.querySelector<HTMLElement>("[data-act]")?.dataset["act"] ?? el.getAttribute("href") ?? moLabel(el);
const moPinStore = (): Record<string, Record<string, string[]>> => { try { return JSON.parse(keptValue(MO_PINS_KEY) ?? "{}"); } catch { return {}; } };
const moPins = (menu: string): string[] => (moViewer ? moPinStore()[moViewer.id]?.[menu] ?? [] : []);
function moSetPins(menu: string, keys: string[]): void {
  if (!moViewer) return;
  const all = moPinStore();
  (all[moViewer.id] ??= {})[menu] = keys.slice(0, MO.pinned_max);
  keepValue(MO_PINS_KEY, JSON.stringify(all));
}

/** A dot beside each item that moved when menus became A to Z, for moved_dot_days after the person first saw the notice. */
function moMoved(box: HTMLElement, before: HTMLElement[], after: HTMLElement[]): void {
  const seen = moSeen();
  if (!seen.at || Date.now() - seen.at > MO.moved_dot_days * 86400000) return;
  const was = new Map(before.map((el, i) => [el, i] as const));
  after.forEach((el, i) => {
    const moved = was.get(el) !== i && !moPlace(el);
    const dot = el.querySelector(":scope > .mo-dot");
    if (moved && !dot && !seen.off) el.insertAdjacentHTML("beforeend", `<span class="mo-dot" aria-hidden="true"></span>`);
    else if ((!moved || seen.off) && dot) dot.remove();
  });
}
const moSeen = (): { at: number; off: boolean } => { try { return { at: 0, off: false, ...JSON.parse(keptValue(MO_SEEN_KEY) ?? "{}") }; } catch { return { at: 0, off: false }; } };

/** The one-time notice for a person who used LynkOmni before menus became A to Z (part 6 point 15). Shown once; Got it keeps the
 *  dots; Hide the dots takes them away. */
export function menuNoticeHtml(say: Say, usedBefore: boolean): string {
  const seen = moSeen();
  if (!usedBefore || seen.at) return "";
  return `<aside class="mo-notice" role="status" aria-labelledby="moNoticeT"><h2 id="moNoticeT">${moEsc(say("mo_notice_title"))}</h2><p>${moEsc(say("mo_notice_text"))}</p>`
    + `<div class="mo-noticeacts"><button type="button" class="mo-primary" data-act="mo:seen">${moEsc(say("mo_notice_ok"))}</button><button type="button" class="mo-secondary" data-act="mo:nodots">${moEsc(say("mo_notice_nodots"))}</button></div></aside>`;
}
/** mo:seen and mo:nodots; true when the action was the notice's. */
export function menuNoticeAct(a: string): boolean {
  if (a !== "mo:seen" && a !== "mo:nodots") return false;
  keepValue(MO_SEEN_KEY, JSON.stringify({ at: Date.now(), off: a === "mo:nodots" }));
  return true;
}

let moJump = { at: 0, typed: "" };
/** Typing letters inside a sorted list jumps to the first item that starts with them; a second key within jump_reset_ms continues
 *  the word, after a pause it starts again (part 6 point 1). Keys typed into a box, or with Ctrl, Alt or Meta, are left alone. */
function moKeys(e: KeyboardEvent): void {
  if (e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1 || /\s/.test(e.key)) return;
  const t = e.target as HTMLElement;
  if (t.closest("input, textarea, select, [contenteditable]")) return;
  const box = t.closest<HTMLElement>('[data-order="alpha"]');
  if (!box) return;
  const now = Date.now();
  moJump = { at: now, typed: now - moJump.at < MO.jump_reset_ms ? moJump.typed + e.key : e.key };
  const lang = moLangOf(box);
  const qk = JSON.stringify(menuKey(moJump.typed, lang).slice(0, -1)).slice(1, -1);
  const tail = JSON.stringify(menuKey(moJump.typed, lang)).slice(1, -1);
  const hit = moItems(box).find((el) => !el.hidden && !moPlace(el) && (JSON.stringify(menuKey(moLabel(el), lang)).slice(1, -1).startsWith(tail) || (qk && JSON.stringify(menuKey(moLabel(el), lang)).slice(1, -1).startsWith(qk))));
  if (!hit) return;
  e.preventDefault();
  (hit.matches("a,button,[tabindex]") ? hit : hit.querySelector<HTMLElement>("a,button,[tabindex]") ?? hit).focus();
}

const moWired = new WeakSet<Document>();
/** Every page, after every draw (the device kit's after(), the shells' draw): sorts every [data-order="alpha"] list under root and
 *  adds its long-list parts. Lists marked data-order="fixed" are left as they are; they carry data-why with their reason. */
export function wireMenus(root: ParentNode, say?: Say): void {
  const boxes = Array.from(root.querySelectorAll<HTMLElement>('[data-order="alpha"]'));
  if (root instanceof HTMLElement && root.matches('[data-order="alpha"]')) boxes.unshift(root);
  for (const box of boxes) moSortBox(box, say);
  const doc = (root as Node).ownerDocument ?? (root as Document);
  if (doc && !moWired.has(doc)) { moWired.add(doc); doc.addEventListener("keydown", moKeys); }
}

/** LynkAssist's "Where is …?" (part 6 point 4): finds the item by its name, plain word or description in any marked list under
 *  root, opens it to view and highlights it once. Returns the item's words, or null when nothing matches. */
export function menuWhereIs(root: ParentNode, thing: string): string | null {
  const q = thing.trim();
  if (!q) return null;
  for (const box of Array.from(root.querySelectorAll<HTMLElement>("[data-order]"))) {
    const lang = moLangOf(box);
    const qk = JSON.stringify(menuKey(q, lang).slice(0, -1)).slice(1, -1);
    for (const el of moItems(box)) {
      if ([moLabel(el), el.dataset["plain"] ?? "", el.dataset["about"] ?? ""].some((h) => moMatches(h, q, lang, qk))) {
        el.hidden = false;
        el.scrollIntoView({ block: "nearest" });
        el.classList.add("mo-found");
        setTimeout(() => el.classList.remove("mo-found"), 2400);
        (el.matches("a,button") ? el : el.querySelector<HTMLElement>("a,button"))?.focus({ preventScroll: true });
        return moLabel(el);
      }
    }
  }
  return null;
}

/** Drop-downs (ts/src/chooser.ts): the options in the reader's alphabet, the empty choice and data-place items first, and the
 *  person's own country, languages or currency first under their own heading when the select names them in data-own (they stay
 *  in their A to Z place as well). */
export function sortedOptions<T extends { value: string; label: string; place?: "first" | "last" }>(opts: readonly T[], lang: string, own: readonly string[] = []): { own: T[]; rest: T[] } {
  const items = opts.map((o, i) => ({ ...o, id: `${String(i).padStart(5, "0")}`, place: o.place ?? (o.value === "" ? "first" as const : undefined), o }));
  const sorted = menuOrder(items, lang).map((x) => x.o);
  const mine = own.map((v) => sorted.find((o) => o.value === v && o.value !== "")).filter((o): o is T => !!o);
  return { own: mine, rest: sorted };   // the person's own stay in their A to Z place too
}
