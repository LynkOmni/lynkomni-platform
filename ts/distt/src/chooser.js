/**
 * LynkOmni's own drop-down for every choice on every page (owner, 2026-11-26: "Why is checker list empty and dropdown not
 * working?"). A phone's built-in picker opens full screen, ignores the theme and, inside some apps, does not open at all or
 * draws its items dark on dark, so a choice that is there looks empty. Every <select> stays in the page as the source of the
 * value, so every screen's own code keeps reading it and listening to it unchanged; it is only hidden behind LynkOmni's button
 * and list: the list opens in place (above the button when there is no room below), scrolls, follows the theme and the
 * reader's language and direction, finds by typing when the list is long, and works with arrows, Enter, Escape and a first
 * letter. Choosing sets the select's value and sends the same input and change events the built-in picker would.
 * A select marked data-native keeps the built-in picker (none does today). The phone field's country keeps its own
 * drop-down in ts/src/fields.ts.
 */
import { menuLetter } from "./navigation.js";
import { sortedOptions } from "./menuorder.js";
const LO_LONG = 10; // a list longer than this gets a Find box (catalog/navigation.v1.json menu_order find_over)
const LO_HEADINGS = 25; // and longer than this a heading at each first letter (headings_over)
let loSeq = 0;
/** MENU ORDER: the person's own choices for a select. data-own lists values; data-own-from="languages" takes the languages the
 *  device reports (matched to an option exactly or by its first part) and the one chosen; "country" and "currency" take the chosen one. */
function loOwn(sel, opts) {
    const listed = (sel.dataset["own"] ?? "").split(/\s+/).filter(Boolean);
    const from = sel.dataset["ownFrom"];
    if (!from)
        return listed;
    const values = new Set(opts.map((o) => o.value).filter(Boolean));
    const out = new Set(listed.filter((v) => values.has(v)));
    if (from === "languages") {
        const asked = [sel.value, ...(typeof navigator !== "undefined" ? navigator.languages ?? [] : [])];
        for (const a of asked) {
            if (!a)
                continue;
            if (values.has(a)) {
                out.add(a);
                continue;
            }
            const base = a.split("-")[0] ?? "";
            const hit = [...values].find((v) => v === base || v.split("-")[0] === base);
            if (hit)
                out.add(hit);
        }
    }
    else if (sel.value && values.has(sel.value))
        out.add(sel.value);
    return [...out].slice(0, 5);
}
/** Marks every Lynk name in a drop-down's button and list with its plain word, as everywhere else (ts/src/names.ts
 *  explainNames, handed over by watchNames). */
let loMark = () => undefined;
/** The same escaping as the shared parts (ts/src/emulator.ts esc): every attribute here is written in double quotes. */
function loEsc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
/** The words a person reads for a select: its label, or the first option when it has none. */
function loLabel(sel) {
    const byFor = sel.id ? sel.ownerDocument.querySelector(`label[for="${CSS.escape(sel.id)}"]`) : null;
    const wrap = sel.closest("label");
    const own = sel.getAttribute("aria-label");
    const text = (own ?? (byFor ?? wrap)?.textContent ?? "").replace(sel.textContent ?? "", "").replace(/\s+/g, " ").trim();
    return text;
}
function loShown(sel) {
    const o = sel.selectedOptions[0];
    return (o?.textContent ?? "").trim();
}
/** Turns every select under root into LynkOmni's drop-down, once each; refreshes the words of those already turned. */
export function enhanceChoosers(root, say) {
    for (const sel of Array.from(root.querySelectorAll("select:not([data-native])"))) {
        if (sel.multiple)
            continue;
        if (sel.classList.contains("lo-src"))
            continue; // already LynkOmni's drop-down; its change listener keeps it in step
        const wrap = sel.ownerDocument.createElement("span");
        wrap.className = "lo-sel";
        const id = `lo-${++loSeq}`;
        sel.parentElement.insertBefore(wrap, sel);
        wrap.appendChild(sel);
        sel.classList.add("lo-src");
        sel.tabIndex = -1;
        sel.setAttribute("aria-hidden", "true");
        const btn = sel.ownerDocument.createElement("button");
        btn.type = "button";
        btn.className = "lo-selbtn";
        btn.id = id;
        btn.setAttribute("aria-haspopup", "listbox");
        btn.setAttribute("aria-expanded", "false");
        btn.innerHTML = `<span class="lo-now"></span><span class="lo-caret" aria-hidden="true"></span>`;
        wrap.appendChild(btn);
        for (const k of ["why", "wait"])
            if (sel.dataset[k] !== undefined)
                btn.dataset[k] = sel.dataset[k];
        loSync(sel);
        sel.addEventListener("change", () => loSync(sel));
        btn.addEventListener("click", () => loToggle(sel, say));
        btn.addEventListener("keydown", (e) => {
            // On a buttons-only device the arrows move between controls (as the pad does) and OK opens the list.
            if (btn.closest('[data-touch="no"]'))
                return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (!wrap.querySelector(".lo-pop"))
                    loToggle(sel, say);
            }
        });
    }
}
/** Keeps the button's words and state in step with the select (a redraw or code may change it). */
function loSync(sel) {
    const btn = sel.parentElement?.querySelector(".lo-selbtn");
    if (!btn)
        return;
    const now = loShown(sel);
    const label = loLabel(sel);
    // Only what changed is written: the watcher below reacts to changes, so writing the same words again would wake it for ever.
    const box = btn.querySelector(".lo-now");
    if (box.dataset["was"] !== now) {
        box.dataset["was"] = now;
        box.textContent = now;
        loMark(box);
    }
    const name = label && label !== now ? `${label}: ${now}` : now;
    if (btn.getAttribute("aria-label") !== name)
        btn.setAttribute("aria-label", name);
    if (btn.disabled !== sel.disabled)
        btn.disabled = sel.disabled;
    if (btn.classList.contains("lo-empty") !== (sel.value === ""))
        btn.classList.toggle("lo-empty", sel.value === "");
}
function list0(pop) { return pop.querySelector(".lo-list") ?? pop; }
function loClose(wrap) {
    wrap.querySelector(".lo-pop")?.remove();
    wrap.querySelector(".lo-selbtn")?.setAttribute("aria-expanded", "false");
}
function loChoose(sel, value) {
    const wrap = sel.parentElement;
    loClose(wrap);
    const btn = wrap.querySelector(".lo-selbtn");
    if (sel.value !== value) {
        sel.value = value;
        sel.dispatchEvent(new Event("input", { bubbles: true }));
        sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    loSync(sel);
    if (btn?.isConnected)
        btn.focus();
}
function loToggle(sel, say) {
    const wrap = sel.parentElement;
    const btn = wrap.querySelector(".lo-selbtn");
    if (wrap.querySelector(".lo-pop")) {
        loClose(wrap);
        return;
    }
    for (const other of Array.from(sel.ownerDocument.querySelectorAll(".lo-sel")))
        if (other !== wrap)
            loClose(other);
    const t = say();
    const doc = sel.ownerDocument;
    const pop = doc.createElement("div");
    pop.className = "lo-pop";
    const listId = `${btn.id}-list`;
    const opts = Array.from(sel.options);
    const long = opts.length > LO_LONG;
    const rows = [];
    // MENU ORDER (owner 2026-12-18): the choices in the reader's alphabet unless the select keeps a fixed order (data-order="fixed"
    // with its reason in data-why: steps, tiers, dates, numbers by law); the empty choice stays first; the person's own country,
    // languages or currency (data-own, with data-own-word naming the heading) come first under their own heading and stay in their
    // A to Z place too; a list longer than headings_over gets a heading at each first letter.
    const lang = sel.closest("[lang]")?.getAttribute("lang") || doc.documentElement.lang || "en";
    const fixed = sel.dataset["order"] === "fixed" || opts.some((o) => o.parentElement instanceof HTMLOptGroupElement);
    const entries = opts.map((o, i) => ({ o, i, value: o.value, label: (o.textContent ?? "").trim() }));
    const own = loOwn(sel, opts);
    const { own: mine, rest } = fixed ? { own: [], rest: entries } : sortedOptions(entries, lang, own);
    const optRow = (e, dup = "") => `<li class="lo-opt" role="option" id="${listId}-${e.i}${dup}" data-v="${loEsc(e.value)}" data-find="${loEsc(e.label.toLowerCase())}"`
        + ` aria-selected="${e.o.selected && !dup}"${e.o.disabled ? ' aria-disabled="true"' : ""}>${loEsc(e.label)}</li>`;
    if (mine.length && t) {
        rows.push(`<li class="lo-group" role="presentation">${loEsc(t(sel.dataset["ownWord"] ?? "mo_yours"))}</li>`);
        for (const e of mine)
            rows.push(optRow(e, "-own"));
        rows.push(`<li class="lo-group" role="presentation">${loEsc(t("mo_az"))}</li>`);
    }
    let group = null;
    let letter = "";
    const heads = !fixed && rest.length > LO_HEADINGS;
    for (const e of rest) {
        const g = e.o.parentElement instanceof HTMLOptGroupElement ? e.o.parentElement : null;
        if (g && g !== group)
            rows.push(`<li class="lo-group" role="presentation">${loEsc(g.label)}</li>`);
        group = g;
        if (heads && e.value !== "") {
            const L = menuLetter(e.label, lang);
            if (L !== letter) {
                letter = L;
                rows.push(`<li class="lo-letter" role="presentation">${loEsc(L)}</li>`);
            }
        }
        rows.push(optRow(e));
    }
    pop.innerHTML = (long && t ? `<input class="lo-find" type="search" data-recents="choice" autocomplete="off" aria-label="${loEsc(t("fd_find"))}"`
        + ` placeholder="${loEsc((opts.find((o) => o.value !== "")?.textContent ?? "").trim())}" aria-controls="${listId}">` : "")
        + `<ul class="lo-list" role="listbox" id="${listId}" aria-labelledby="${btn.id}">${rows.join("")}</ul>`
        + (long && t ? `<p class="lo-none" hidden>${loEsc(t("fd_find_none"))}</p>` : "");
    wrap.appendChild(pop);
    loMark(list0(pop));
    btn.setAttribute("aria-expanded", "true");
    const room = (doc.defaultView?.innerHeight ?? 800) - btn.getBoundingClientRect().bottom;
    if (room < 260 && btn.getBoundingClientRect().top > room)
        pop.classList.add("lo-up");
    const list = pop.querySelector(".lo-list");
    const all = () => Array.from(list.querySelectorAll(".lo-opt:not([hidden]):not([aria-disabled])"));
    let active = list.querySelector('[aria-selected="true"]') ?? all()[0] ?? null;
    const mark = (el) => {
        list.querySelector(".lo-active")?.classList.remove("lo-active");
        active = el;
        if (!el)
            return;
        el.classList.add("lo-active");
        (pop.querySelector(".lo-find") ?? btn).setAttribute("aria-activedescendant", el.id);
        el.scrollIntoView({ block: "nearest" });
    };
    mark(active);
    list.addEventListener("click", (e) => {
        const li = e.target.closest(".lo-opt");
        if (li && !li.hasAttribute("aria-disabled"))
            loChoose(sel, li.dataset["v"] ?? "");
    });
    let typed = "", typedAt = 0;
    const keys = (e) => {
        const items = all();
        const i = active ? items.indexOf(active) : -1;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            mark(items[Math.min(items.length - 1, i + 1)] ?? null);
        }
        else if (e.key === "ArrowUp") {
            e.preventDefault();
            mark(items[Math.max(0, i - 1)] ?? null);
        }
        else if (e.key === "Home") {
            e.preventDefault();
            mark(items[0] ?? null);
        }
        else if (e.key === "End") {
            e.preventDefault();
            mark(items[items.length - 1] ?? null);
        }
        else if (e.key === "Enter" || (e.key === " " && !(e.target instanceof HTMLInputElement))) {
            e.preventDefault();
            if (active)
                loChoose(sel, active.dataset["v"] ?? "");
        }
        else if (e.key === "Escape" || e.key === "Tab") {
            if (e.key === "Escape")
                e.preventDefault();
            loClose(wrap);
            if (e.key === "Escape")
                btn.focus();
        }
        else if (e.key.length === 1 && !(e.target instanceof HTMLInputElement)) {
            // Type to jump: a second key within a second continues the word; after a pause it starts again.
            const now = Date.now();
            typed = now - typedAt < 1000 ? typed + e.key.toLowerCase() : e.key.toLowerCase();
            typedAt = now;
            const from = typed.length > 1 ? Math.max(0, i) : i + 1;
            const hit = [...items.slice(from), ...items.slice(0, from)].find((li) => (li.dataset["find"] ?? "").startsWith(typed));
            if (hit)
                mark(hit);
        }
    };
    btn.addEventListener("keydown", keys);
    const find = pop.querySelector(".lo-find");
    if (find) {
        find.addEventListener("keydown", keys);
        find.addEventListener("input", () => {
            const q = find.value.trim().toLowerCase();
            let first = null;
            for (const li of Array.from(list.querySelectorAll(".lo-opt"))) {
                const hit = !q || (li.dataset["find"] ?? "").split(/\s+/).some((w) => w.startsWith(q)) || (li.dataset["find"] ?? "").includes(q);
                li.hidden = !hit;
                if (hit && !first)
                    first = li;
            }
            pop.querySelector(".lo-none").hidden = first !== null;
            mark(first);
        });
        find.focus();
    }
    const outside = (e) => {
        // The navigation pad on a buttons-only device's body works the open list, so pressing it is not a tap outside.
        if (e.target?.closest?.(".padkey"))
            return;
        if (!wrap.contains(e.target)) {
            loClose(wrap);
            doc.removeEventListener("pointerdown", outside, true);
        }
    };
    doc.addEventListener("pointerdown", outside, true);
}
/** Every page: turns its selects now and after every redraw (called by ts/src/names.ts watchNames, which every page runs).
 *  Only what was just added is looked at, never the whole page again, so a tap stays fast. */
export function watchChoosers(root, say, mark) {
    if (mark)
        loMark = mark;
    const view = root.ownerDocument?.defaultView;
    enhanceChoosers(root, say);
    const Obs = view?.MutationObserver;
    if (!Obs)
        return;
    new Obs((records) => {
        for (const r of records) {
            for (const n of Array.from(r.addedNodes)) {
                if (n.nodeType !== 1)
                    continue;
                const el = n;
                if (el.tagName === "SELECT") {
                    if (el.parentElement)
                        enhanceChoosers(el.parentElement, say);
                }
                else if (!el.classList.contains("lo-pop") && !el.classList.contains("lo-sel") && el.getElementsByTagName("select").length)
                    enhanceChoosers(el, say);
            }
        }
    }).observe(root, { childList: true, subtree: true });
}
