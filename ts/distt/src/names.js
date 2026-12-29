/** Every Lynk name carries its plain word (owner, 21 November 2026; catalog/names.v1.json, core/names.py).
 *
 *  - nameLabel draws a name where the screen lists it (menus, launcher, search, pricing, cards, headers).
 *  - explainNames marks every name a screen shows: the first mention on a screen in running text gets its plain word in
 *    brackets; every other mention is marked and explains itself on hover, focus and long press. Receipts, printed paper,
 *    the copyright line, what people type, code and any area marked data-names="off" are left as they are.
 *  - watchNames runs explainNames whenever a screen redraws, so no screen has to remember to.
 *  Names are the same in every language; plain words (web/names, nm_<id>) and descriptions (web/nameinfo, nma_<id>) are
 *  translated. A person may choose plain words first; the owner may switch it on for the business's devices. */
import { wireMenus } from "./menuorder.js";
import { keptValue, keepValue } from "./storage.js";
import { watchChoosers } from "./chooser.js";
import { NAMES_EN, NAMES_REG } from "./names.generated.js";
const NM_REG = NAMES_REG;
const NM_BY_NAME = new Map(NM_REG.names.map((n) => [n.name, n]));
const NM_BY_ID = new Map(NM_REG.names.map((n) => [n.id, n]));
const NM_NOT_SHOWN = [...NM_REG.company, ...NM_REG.internal, ...NM_REG.retired];
const nmEsc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Longest names first, so no name is cut out of a longer one; a name never sits inside a longer word.
const NM_ALT = [...NM_BY_NAME.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const NM_RE = new RegExp(`(?<![A-Za-z])(${NM_ALT})(?![A-Za-z])`, "g"); // built once: matchAll works on its own copy, so sharing it is safe
const nmPattern = () => NM_RE;
const NM_ANY_LYNK = /(?<![A-Za-z])Lynk[A-Z][A-Za-z]*/g;
export const entryOf = (name) => NM_BY_NAME.get(name);
export const nameById = (id) => NM_BY_ID.get(id)?.name;
export const allNames = () => NM_REG.names;
/** The registered names in a text, in order, with where each starts and ends (the same answer as core/names.py find). */
export function findNames(text) {
    return [...text.matchAll(nmPattern())].map((m) => ({ name: m[1], start: m.index ?? 0, end: (m.index ?? 0) + m[1].length }));
}
/** Lynk words a person could see that the register does not know (the company name and internal or retired names aside). */
export function unknownNames(text) {
    return (text.match(NM_ANY_LYNK) ?? []).filter((w) => !NM_BY_NAME.has(w) && !NM_NOT_SHOWN.some((n) => w.startsWith(n)));
}
const nmSaid = (say, key) => { const v = say?.(key); return v && v !== key ? v : undefined; };
const nmFill = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
/** The plain word in the screen's language; English when a word is missing. */
export function plainOf(name, say) {
    const e = NM_BY_NAME.get(name);
    if (!e)
        return "";
    return nmSaid(say, `nm_${e.id}`) ?? NAMES_EN.plain[`nm_${e.id}`] ?? "";
}
/** The one-line description, in the screen's language, when the page carries the descriptions (it imports
 *  ts/src/nameinfo.ts, words in web/nameinfo); otherwise nothing, never English on a screen in another language.
 *  With no words at all (tests and tools) the English description. */
export function aboutOf(name, say) {
    const e = NM_BY_NAME.get(name);
    if (!e || e.about === false)
        return "";
    return say ? (nmSaid(say, `nma_${e.id}`) ?? "") : (NAMES_EN.about[`nma_${e.id}`] ?? "");
}
/** The product a service, feature or card group belongs to (its name). */
export function partOf(name) { const p = NM_BY_NAME.get(name)?.part_of; return p ? (NM_BY_ID.get(p)?.name ?? null) : null; }
/** The words of a label: "LynkStat (Analytics)", or "Analytics (LynkStat)" with plain words first (core/names.py label). */
export function labelText(name, say, mode = "brand_first") {
    const p = plainOf(name, say);
    return mode === "plain_first" ? `${p} (${name})` : `${name} (${p})`;
}
// ---------------------------------------------------------------- the person's and the device's choice
const NM_KEY = "lynkomni.names.v1", NM_DEVICE_KEY = "lynkomni.names.device.v1";
let nmMemory = null, nmDeviceMemory = null;
const nmRead = (k) => { const v = keptValue(k); return v === "plain_first" || v === "brand_first" ? v : null; };
const nmWrite = (k, v) => keepValue(k, v);
/** The person's own choice (their account, Language and region), remembered on every device they sign in on. */
export function personMode() { return nmRead(NM_KEY) ?? nmMemory ?? "brand_first"; }
export function setPersonMode(m) { nmMemory = m; nmWrite(NM_KEY, m); }
/** The owner's choice for this business device; when set it applies to everyone using the device. */
export function deviceMode() { return nmRead(NM_DEVICE_KEY) ?? nmDeviceMemory; }
export function setDeviceMode(m) { nmDeviceMemory = m; nmWrite(NM_DEVICE_KEY, m); }
/** What the screen shows: the owner's device choice first, otherwise the person's own. */
export function namesMode() { return deviceMode() ?? personMode(); }
/** A name with its plain word. label: beside it; header: a small line under it; compact: the name alone, explained on
 *  hover, focus and long press and to screen readers. */
export function nameLabel(name, say, place = "label", mode = namesMode(), icon) {
    const e = NM_BY_NAME.get(name);
    if (!e)
        return nmEsc(name);
    const p = plainOf(name, say);
    const mark = icon && e.icon ? `<span class="lic" aria-hidden="true">${icon(e.icon)}</span>` : "";
    const attrs = `class="lname lname-${place}${mode === "plain_first" ? " lname-pf" : ""}" data-lname="${nmEsc(name)}"`;
    if (place === "compact")
        return `<span ${attrs} title="${nmEsc(p)}">${mark}${nmEsc(name)}</span>`;
    const nm = `<span class="lnm">${nmEsc(name)}</span>`, pl = `<span class="lpl">${nmEsc(p)}</span>`;
    return `<span ${attrs}>${mark}${mode === "plain_first" ? `${pl} ${nm}` : `${nm} ${pl}`}</span>`;
}
/** Search entries for every name: found by its name, its plain word or its description, in the screen's language and in
 *  English (the shell's search() ranks them). */
export function nameEntries(say, mode = namesMode(), act) {
    const old = (id) => NM_REG.now_called.filter((x) => x.id === id).map((x) => x.old);
    const out = NM_REG.names.filter((n) => n.kind !== "device").map((n) => {
        const p = plainOf(n.name, say), a = aboutOf(n.name, say);
        return { id: `name:${n.id}`, kind: "help", title: mode === "plain_first" ? `${p} (${n.name})` : `${n.name} (${p})`, subtitle: a,
            keywords: [p, a, n.spoken, ...old(n.id), NAMES_EN.plain[`nm_${n.id}`] ?? "", NAMES_EN.about[`nma_${n.id}`] ?? ""].filter(Boolean), act: act ?? `open:name-${n.id}`, ...(n.icon ? { icon: n.icon } : {}) };
    });
    // An old name still finds the new one, with a short "now called" note (catalog/names.v1.json now_called).
    for (const x of NM_REG.now_called) {
        const n = NM_BY_ID.get(x.id);
        if (!n)
            continue;
        out.push({ id: `name-old:${x.old}`, kind: "help", title: nmFill(nmSaid(say, "nm_now_called") ?? "{old} is now {name}.", { old: x.old, name: n.name }), subtitle: labelText(n.name, say, mode), keywords: [x.old], act: act ?? `open:name-${n.id}` });
    }
    const title = nmSaid(say, "nm_compare_title") ?? "Which one do I need?";
    for (const g of NM_REG.similar) {
        const names = g.names.map((i) => NM_BY_ID.get(i)?.name ?? "");
        out.push({ id: `name-compare:${g.id}`, kind: "help", title, subtitle: names.join(", "), keywords: names.flatMap((n) => [n, plainOf(n, say)]), act: act ?? `open:compare-${g.id}` });
    }
    return out;
}
/** The answer to "What is LynkStat?", from the register (LynkAssist and the offline knowledge pack use the same words). */
export function whatIs(name, say) {
    const p = plainOf(name, say), a = aboutOf(name, say);
    const t = nmSaid(say, "nmi_what_a");
    if (!a)
        return `${name} (${p})`;
    return t ? t.replace("{name}", name).replace("{plain}", p).replace("{about}", a) : `${name} (${p}): ${a}`;
}
// ---------------------------------------------------------------- marking every name on a screen
const NM_SKIP = "script,style,textarea,input,select,option,code,pre,svg,title,[contenteditable],#paper,.receipt,.rtext,.fcopy,.shortfoot,.lname,[data-lname],.ltip,[data-names=\"off\"]";
const NM_RUNNING = "p,li,dd,dt,td,th,label,figcaption,blockquote,h1,h2,h3,h4,h5,h6,.muted,.note,.desc";
const NM_CONTROL = "button,a,[role=button],[role=tab],[role=option],[role=menuitem],summary,.chip";
const NM_SCREEN = "[data-screen],.screen,#display,#screen,main,body";
/** Mark every registered name inside root. Safe to run again: a marked name is never marked twice. */
export function explainNames(root, say, mode = namesMode()) {
    const doc = root.ownerDocument;
    if (!doc)
        return 0;
    const view = doc.defaultView;
    const walker = doc.createTreeWalker(root, 4 /* text */);
    const jobs = [];
    // Each lookup is made once per element and remembered for this pass (a launcher repeats the same screen, blocks and styles
    // for every name; looking them up again for each name cost a slow phone about 60 ms on the first tap). The result is the same.
    const styleOf = new Map(), textOf = new Map(), shownIn = new Map();
    const style = (e) => { if (!styleOf.has(e))
        styleOf.set(e, view?.getComputedStyle(e) ?? null); return styleOf.get(e) ?? null; };
    const text = (e) => { let v = textOf.get(e); if (v === undefined) {
        v = (e.textContent ?? "").toLowerCase();
        textOf.set(e, v);
    } return v; };
    const shown = (scr) => {
        let v = shownIn.get(scr);
        if (!v) {
            v = new Set(Array.from(scr.querySelectorAll(".lname-shown[data-lname]"), (x) => x.getAttribute("data-lname") ?? ""));
            shownIn.set(scr, v);
        }
        return v;
    };
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = n, el = t.parentElement;
        if (!el || !t.data.includes("Lynk") || el.closest(NM_SKIP))
            continue;
        const found = findNames(t.data);
        if (!found.length)
            continue;
        const cs = style(el);
        const row = !!cs && cs.whiteSpace.startsWith("nowrap") && cs.overflowX !== "visible"; // a one-line row that cuts its text: mark the row itself
        const block = row ? null : el.closest(NM_RUNNING), control = row ? null : el.closest(NM_CONTROL), screen = row ? doc.body : el.closest(NM_SCREEN) ?? doc.body;
        const bcs = block ? style(block) : null;
        const oneLine = !!bcs && (bcs.whiteSpace.startsWith("nowrap") || bcs.whiteSpace === "pre" || bcs.textOverflow === "ellipsis"); // no room to add words
        const hits = row ? found.map((f) => ({ ...f, block: null, control: null, screen: doc.body, nearby: "", oneLine: true, shownBefore: false }))
            : found.map((f) => ({ ...f, block, control, screen, nearby: text(control ?? block ?? el), oneLine, shownBefore: shown(screen).has(f.name) }));
        jobs.push({ t, el, row, hits });
    }
    const shownNow = new Map(); // first mentions shown in this pass, per screen
    const addedNow = new Map(); // plain words this pass added to a block or control
    let marked = 0;
    for (const { t, el, row, hits } of jobs) {
        if (row) {
            const words = hits.map((f) => `${f.name}: ${plainOf(f.name, say)}`).join("; ");
            el.setAttribute("data-lname", hits.map((f) => f.name).join(" "));
            if (!el.getAttribute("title"))
                el.setAttribute("title", words);
            if (!el.getAttribute("aria-description"))
                el.setAttribute("aria-description", words);
            marked += hits.length;
            continue;
        }
        const frag = doc.createDocumentFragment();
        let at = 0;
        for (const h of hits) {
            if (h.start > at)
                frag.append(t.data.slice(at, h.start));
            const where = h.control ?? h.block ?? el, p = plainOf(h.name, say).toLowerCase();
            const said = h.nearby.includes(p) || (addedNow.get(where) ?? []).some((w) => w.includes(p));
            const seen = shownNow.get(h.screen) ?? new Set();
            const show = !!h.block && !h.control && !said && !h.oneLine && !h.shownBefore && !seen.has(h.name) && !familiar(h.name);
            frag.append(nmMark(doc, h.name, say, mode, show, said, h.control));
            if (show) {
                seen.add(h.name);
                shownNow.set(h.screen, seen);
                addedNow.set(where, [...(addedNow.get(where) ?? []), p]);
            }
            at = h.end;
            marked += 1;
        }
        if (at < t.data.length)
            frag.append(t.data.slice(at));
        t.replaceWith(frag);
    }
    return marked;
}
function nmMark(doc, name, say, mode, show, said, control) {
    const p = plainOf(name, say), a = aboutOf(name, say);
    const span = doc.createElement("span");
    span.className = "lname lname-x";
    span.dataset["lname"] = name;
    span.title = a ? `${p}: ${a}` : p;
    // The first mention on a screen, in running text, shows its plain word; never when the words around already say it.
    if (show) {
        span.classList.add("lname-shown");
        const nm = doc.createElement("span");
        nm.className = "lnm";
        nm.textContent = name;
        const pl = doc.createElement("span");
        pl.className = "lpl";
        pl.textContent = mode === "plain_first" ? p : `(${p})`;
        if (mode === "plain_first") {
            nm.textContent = `(${name})`;
            span.append(pl, " ", nm);
        }
        else
            span.append(nm, " ", pl);
    }
    else {
        span.textContent = name;
        if (said)
            span.classList.add("lname-said");
        if (control && !control.getAttribute("aria-description"))
            control.setAttribute("aria-description", `${name}: ${p}`);
    }
    return span;
}
/** Run explainNames on root now and whenever anything inside it is drawn again. Returns a function that stops watching. */
export function watchNames(root, say, mode = namesMode) {
    const view = root.ownerDocument?.defaultView;
    const Obs = view?.MutationObserver;
    explainNames(root, say(), mode());
    nmWireTips(root, say);
    watchChoosers(root, say, (el) => { explainNames(el, say(), mode()); }); // every page runs this watcher, so every choice on every page becomes LynkOmni's own drop-down
    // MENU ORDER (owner 2026-12-18): every marked menu is put in the reader's alphabet as soon as it is drawn, in the same task
    // (a mutation observer runs before the screen is painted), so a list never shows in another order first and never jumps.
    wireMenus(root, say());
    if (Obs) {
        let sorting = false;
        const mo = new Obs((records) => {
            if (sorting)
                return;
            sorting = true;
            try {
                const boxes = new Set();
                for (const r of records)
                    for (const n of Array.from(r.addedNodes)) {
                        if (n.nodeType !== 1)
                            continue;
                        const el = n;
                        if (el.closest(".mo-part, .mo-strip, .mo-letter, .mo-dot, .mo-pinbtn"))
                            continue;
                        boxes.add(el);
                        const up = el.parentElement?.closest('[data-order="alpha"]');
                        if (up)
                            boxes.add(up.parentElement ?? up);
                    }
                for (const b of boxes)
                    if (b.isConnected)
                        wireMenus(b, say());
            }
            finally {
                mo.takeRecords();
                sorting = false;
            }
        });
        mo.observe(root, { childList: true, subtree: true });
    }
    if (!Obs)
        return () => undefined;
    // New text is marked just after the screen is shown, not while it is being drawn: checking whether a line has room for the
    // plain word needs the page's styles, and reading them in the middle of a redraw made the browser work the whole screen out
    // twice (about 45 ms of a launcher tap on a slow phone). Marking waits for the next frame, when the styles are already known,
    // and a timer catches a page that is not drawing frames. The marks are the same; they appear one frame later.
    let busy = false, due = false, lastInput = -Infinity;
    const pending = new Set();
    const doc = root.ownerDocument;
    for (const k of ["pointerdown", "keydown", "click"])
        doc?.addEventListener(k, () => { lastInput = view?.performance?.now() ?? 0; }, { capture: true, passive: true });
    const flush = () => {
        if (!due)
            return;
        due = false;
        const roots = [...pending].filter((e) => e.isConnected);
        pending.clear();
        busy = true;
        try {
            for (const e of roots)
                if (!roots.some((o) => o !== e && o.contains(e))) {
                    nmUnwrapEarly(e);
                    explainNames(e, say(), mode());
                }
        }
        finally {
            obs.takeRecords();
            busy = false;
        }
    };
    const obs = new Obs((records) => {
        if (busy)
            return;
        const fresh = [];
        for (const r of records) {
            for (const n of Array.from(r.addedNodes)) {
                if (n.nodeType === 1) {
                    pending.add(n);
                    fresh.push(n);
                }
                else if (n.nodeType === 3 && n.parentElement) {
                    pending.add(n.parentElement);
                    fresh.push(n.parentElement);
                }
            }
            if (r.type === "characterData" && r.target.parentElement) {
                pending.add(r.target.parentElement);
                fresh.push(r.target.parentElement);
            }
        }
        if (!pending.size)
            return;
        // Before the screen is painted, every new name gets a plain mark at once (its plain word on hover and for screen readers),
        // with no style read, so a page that draws itself again never shows a name without its plain word for a frame (seen as a
        // flicker on the betting counter, v0.210.2). The full marking, which may add the plain word in brackets, follows a frame later.
        // Right after a tap or a key the screen is new anyway, and the tap must stay fast: the early marks are for a page that draws
        // itself again on its own (a timer, an answer arriving), where an unmarked frame shows as a flicker.
        const quiet = (view?.performance?.now() ?? 0) - lastInput > NM_AFTER_INPUT_MS;
        if (quiet)
            busy = true;
        if (quiet)
            try {
                const live = [...new Set(fresh)].filter((e) => e.isConnected);
                for (const e of live)
                    if (!live.some((o) => o !== e && o.contains(e)) && (e.textContent ?? "").includes("Lynk"))
                        nmMarkEarly(e, say(), mode());
            }
            finally {
                obs.takeRecords();
                busy = false;
            }
        if (due)
            return;
        due = true;
        if (view?.requestAnimationFrame)
            view.requestAnimationFrame(() => view.requestAnimationFrame(flush));
        view?.setTimeout(flush, 250);
    });
    obs.observe(root, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
}
/** How long after a tap or key a redraw counts as part of it (no early marks then). */
const NM_AFTER_INPUT_MS = 250;
/** Plain marks at once, before a paint and without reading any style: each name in new text becomes a marked name with its plain
 *  word on hover and for screen readers (class lname-early). explainNames' full pass, a frame later, takes them back first. */
function nmMarkEarly(root, say, mode) {
    const doc = root.ownerDocument;
    if (!doc)
        return;
    if (root.closest(NM_SKIP))
        return;
    // Only text that holds a name is visited: the filter runs inside the browser's own walk.
    const walker = doc.createTreeWalker(root, 4 /* text */, { acceptNode: (n) => (n.data.includes("Lynk") ? 1 : 3) }), texts = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = n;
        if (t.parentElement && !t.parentElement.closest(NM_SKIP))
            texts.push(t);
    }
    for (const t of texts) {
        const found = findNames(t.data);
        if (!found.length)
            continue;
        const frag = doc.createDocumentFragment();
        let at = 0;
        for (const h of found) {
            if (h.start > at)
                frag.append(t.data.slice(at, h.start));
            const span = nmMark(doc, h.name, say, mode, false, false, null);
            span.classList.add("lname-early");
            frag.append(span);
            at = h.end;
        }
        if (at < t.data.length)
            frag.append(t.data.slice(at));
        t.replaceWith(frag);
    }
}
/** Takes the early marks inside root back to plain text, so the full pass decides each mark as if it were new. */
function nmUnwrapEarly(root) {
    const parents = new Set();
    for (const e of Array.from(root.querySelectorAll(".lname-early"))) {
        const p = e.parentNode;
        if (!p)
            continue;
        e.replaceWith(e.ownerDocument.createTextNode(e.getAttribute("data-lname") ?? e.textContent ?? ""));
        parents.add(p);
    }
    for (const p of parents)
        p.normalize?.();
}
/** A long press (or a tap outside a button or link) on a marked name shows its plain word and what it does, in a small
 *  note inside the screen; it closes on the next tap, Escape or after six seconds. Hover uses the name's own title. */
function nmWireTips(root, say) {
    const doc = root.ownerDocument;
    if (!doc || root.dataset["namesTips"])
        return;
    root.dataset["namesTips"] = "1";
    let timer = null, closeTimer = null;
    const close = () => { doc.querySelectorAll(".ltip").forEach((x) => x.remove()); if (closeTimer)
        clearTimeout(closeTimer); };
    const open = (span) => {
        close();
        const name = span.dataset["lname"] ?? "";
        const s = say();
        const tip = doc.createElement("div");
        tip.className = "ltip";
        tip.setAttribute("role", "status");
        const part = partOf(name);
        const like = similarOf(name), sayIt = nmSaid(s, "nm_say");
        tip.innerHTML = `<b>${nmEsc(labelText(name, s, namesMode()))}</b>${aboutOf(name, s) ? `<span>${nmEsc(aboutOf(name, s))}</span>` : ""}${part ? `<small>${nmEsc((s?.("nm_part_of") ?? "Part of {name}").replace("{name}", part))}</small>` : ""}${sayIt ? `<small>${nmEsc(nmFill(sayIt, { spoken: spokenOf(name) }))}</small>` : ""}${like.length ? `<button class="lcmp" data-nmcompare="${nmEsc(name)}">${nmEsc(nmSaid(s, "nm_compare_title") ?? "Which one do I need?")}</button>` : ""}`;
        nameAsked(name, "note");
        const r = span.getBoundingClientRect(), view = doc.defaultView;
        const w = view?.innerWidth ?? 360, h = view?.innerHeight ?? 640;
        tip.style.insetInlineStart = `${Math.max(8, Math.min(r.left, w - 288))}px`;
        tip.style.top = `${r.bottom + 6 > h - 96 ? Math.max(8, r.top - 96) : r.bottom + 6}px`;
        doc.body.append(tip);
        closeTimer = setTimeout(close, 6000);
    };
    doc.addEventListener("click", (e) => {
        const b = e.target?.closest?.("[data-nmcompare]");
        const tip = b?.closest(".ltip");
        if (!b || !tip)
            return;
        e.stopPropagation();
        const name = b.dataset["nmcompare"] ?? "";
        tip.innerHTML = compareHtml(name, say());
        nameAsked(name, "compare");
        const h = doc.defaultView?.innerHeight ?? 640, r = tip.getBoundingClientRect();
        if (r.bottom > h - 8)
            tip.style.top = `${Math.max(8, h - r.height - 8)}px`;
        if (closeTimer)
            clearTimeout(closeTimer);
        closeTimer = setTimeout(close, 20000);
    }, true);
    root.addEventListener("pointerdown", (e) => {
        if (e.target?.closest?.(".ltip"))
            return;
        const span = e.target?.closest?.(".lname-x");
        if (timer)
            clearTimeout(timer);
        if (!span) {
            close();
            return;
        }
        timer = setTimeout(() => open(span), 450);
    });
    root.addEventListener("pointerup", () => { if (timer)
        clearTimeout(timer); });
    root.addEventListener("click", (e) => {
        const span = e.target?.closest?.(".lname-x");
        if (span && !span.closest(NM_CONTROL))
            open(span);
    });
    doc.addEventListener("keydown", (e) => { if (e.key === "Escape")
        close(); });
}
/** The choice of how names show, for a settings page: "Lynk names with plain words" or "Plain words first".
 *  scope person: the person's own choice (their account); scope device: the owner's choice for this business device,
 *  which others see but cannot change. The act on each button is `${act}:<mode>`. */
export function namesChoice(say, o) {
    const current = o.scope === "device" ? (deviceMode() ?? "brand_first") : personMode();
    const one = (m, key) => `<li><button class="choice${m === current ? " current" : ""}" data-act="${nmEsc(o.act)}:${m}" aria-pressed="${m === current}"${o.canChange ? "" : " disabled"}>${nmEsc(say(key))}<span class="names-eg" aria-hidden="true">${nmEsc(labelText("LynkStat", say, m))}</span></button></li>`;
    const keep = o.scope === "person" ? `<label class="switch"><span>${nmEsc(say("nm_familiar"))}</span><input type="checkbox" data-act="${nmEsc(o.act)}:${keepBrackets() ? "fade" : "keep"}" ${keepBrackets() ? "checked" : ""}></label><p class="sub">${nmEsc(say("nm_familiar_note"))}</p>` : "";
    return `<section class="names-choice" data-names="off"><h3>${nmEsc(say("nm_pref_title"))}</h3><ul class="choices" data-order="alpha" data-menu="names-mode">${one("brand_first", "nm_pref_brand")}${one("plain_first", "nm_pref_plain")}</ul><p class="sub">${nmEsc(say("nm_pref_note"))}</p>${o.scope === "device" && !o.canChange ? `<p class="sub">${nmEsc(say("nm_pref_device"))}</p>` : ""}${keep}</section>`;
}
/** Apply a namesChoice act ("<act>:<mode>"); returns true when it was one. */
export function namesAct(a, prefix, scope) {
    if (!a.startsWith(`${prefix}:`))
        return false;
    const m = a.slice(prefix.length + 1);
    if (m === "keep" || m === "fade") {
        setKeepBrackets(m === "keep");
        return true;
    }
    if (m !== "brand_first" && m !== "plain_first")
        return false;
    if (scope === "device")
        setDeviceMode(m);
    else
        setPersonMode(m);
    return true;
}
/** The two lines a tile or row shows for a name, in the chosen order: { main, sub }. */
export function namePair(name, say, mode = namesMode()) {
    const p = plainOf(name, say);
    return mode === "plain_first" ? { main: p, sub: name } : { main: name, sub: p };
}
// ---------------------------------------------------------------- the 15 improvements (owner, 21 November 2026, v0.81.0)
/** The product mark a name shows beside it (brand icon id), or null (core/names.py icon_of). */
export const iconOf = (name) => NM_BY_NAME.get(name)?.icon ?? null;
/** How to say a name aloud: "Link Stat" (voice menus, LynkAssist's voice, screen readers' note). */
export const spokenOf = (name) => NM_BY_NAME.get(name)?.spoken ?? name;
/** A text ready to be read aloud: every name replaced by its spoken form (core/names.py speakable). */
export const speakable = (text) => text.replace(nmPattern(), (_m, n) => spokenOf(n));
/** The name a retired name is now called, or null. */
export function nowCalled(old) { const x = NM_REG.now_called.find((y) => y.old === old); return x ? (NM_BY_ID.get(x.id)?.name ?? null) : null; }
/** The registered name of a billing family, or null. */
export function forFamily(family) { return NM_REG.names.find((n) => n.family === family || (n.families ?? []).includes(family))?.name ?? null; }
/** The other names a name could be confused with (core/names.py similar). */
export function similarOf(name) {
    const id = NM_BY_NAME.get(name)?.id;
    const out = [];
    for (const g of NM_REG.similar)
        if (id && g.names.includes(id))
            for (const x of g.names) {
                const n = NM_BY_ID.get(x)?.name;
                if (x !== id && n && !out.includes(n))
                    out.push(n);
            }
    return out;
}
/** Why a plain word is not plain enough ([] when it is). */
export function checkPlain(word) {
    const c = NM_REG.plain_word_check;
    const bad = (word.match(/(?<![A-Za-z])[A-Z]{2,}(?![A-Za-z])/g) ?? []).filter((x) => !c.allowed_short.includes(x));
    for (const w of c.words_never)
        if (new RegExp(`(?<![A-Za-z])${w}(?![A-Za-z])`, "i").test(word))
            bad.push(w);
    if (word.includes("Lynk"))
        bad.push("Lynk");
    return [...new Set(bad)].sort();
}
/** A message or document text with the first mention of each name followed by its plain word (core/names.py explain_text).
 *  Pass the same seen set for a title and its lines so each name is explained once in the whole message. */
export function explainText(text, say, mode = "brand_first", seen = new Set()) {
    return text.replace(nmPattern(), (_m, n) => { if (seen.has(n))
        return n; seen.add(n); return labelText(n, say, mode); });
}
/** The lines printed paper ends with: one "LynkCart: Pay links & QR" line for each name it shows, wrapped to the width. */
export function paperLines(lines, say, width = 32) {
    const out = [];
    const names = [...new Set(lines.flatMap((l) => findNames(l).map((f) => f.name)))];
    for (const n of names) {
        let row = "";
        for (const w of `${n}: ${plainOf(n, say)}`.split(" ")) {
            if (row && row.length + 1 + w.length > width) {
                out.push(row);
                row = `  ${w}`;
            }
            else
                row = row ? `${row} ${w}` : w;
        }
        out.push(row);
    }
    return out;
}
// ---- how often a person has opened each service (on this device only, never sent), and the brackets stepping back
const NM_SEEN = "lynkomni.names.seen.v1", NM_KEEP = "lynkomni.names.keep.v1", NM_WELCOMED = "lynkomni.names.welcomed.v1", NM_RENAMED = "lynkomni.names.renamed.v1";
const nmMem = {};
const nmGet = (k) => keptValue(k) ?? nmMem[k] ?? null;
const nmSet = (k, v) => { nmMem[k] = v; keepValue(k, v); };
const nmJson = (k, d) => { try {
    return JSON.parse(nmGet(k) ?? "");
}
catch {
    return d;
} };
// Read once and kept in memory: marking a screen asks for every name it shows, so storage is never read per name.
let nmKeep = null, nmSeen = null;
export function keepBrackets() { if (nmKeep === null)
    nmKeep = nmGet(NM_KEEP) === "1"; return nmKeep; }
export function setKeepBrackets(on) { nmKeep = on; nmSet(NM_KEEP, on ? "1" : "0"); }
const nmSeenNow = () => (nmSeen ??= nmJson(NM_SEEN, {}));
export function timesOpened(name) { const id = NM_BY_NAME.get(name)?.id; return id ? (nmSeenNow()[id] ?? 0) : 0; }
/** Count one opening of a service (its overview), for the brackets that step back. */
export function nameOpened(name) {
    const id = NM_BY_NAME.get(name)?.id;
    if (!id)
        return;
    const seen = nmSeenNow();
    seen[id] = (seen[id] ?? 0) + 1;
    nmSet(NM_SEEN, JSON.stringify(seen));
}
/** A name the person knows well: its brackets step back, its underline and note stay. */
export function familiar(name) { return !keepBrackets() && timesOpened(name) >= NM_REG.familiar_after; }
// ---- which names confuse people: counted as totals by name, sent without a person, device, account or time
const nmAsks = {};
export function nameAsked(name, _place) { const id = NM_BY_NAME.get(name)?.id; if (id)
    nmAsks[id] = (nmAsks[id] ?? 0) + 1; }
/** The totals since the last call, for the cloud (services/name_asks.py); clears them. */
export function takeNameAsks() { const out = { ...nmAsks }; for (const k of Object.keys(nmAsks))
    delete nmAsks[k]; return out; }
// ---- Which one do I need?
/** The names a name could be confused with, side by side with their plain words and what each does. */
export function compareHtml(name, say, icon) {
    const all = [name, ...similarOf(name)];
    return `<section class="lcompare" data-names="off"><b>${nmEsc(nmSaid(say, "nm_compare_title") ?? "Which one do I need?")}</b><ul>${all.map((n) => `<li>${nameLabel(n, say, "label", namesMode(), icon)}<span>${nmEsc(aboutOf(n, say))}</span></li>`).join("")}</ul></section>`;
}
/** The comparison of one similar group by its id (search's "open:compare-<id>"). */
export function compareGroupHtml(groupId, say, icon) {
    const g = NM_REG.similar.find((x) => x.id === groupId);
    const first = g ? NM_BY_ID.get(g.names[0] ?? "")?.name : undefined;
    return first ? compareHtml(first, say, icon) : "";
}
// ---- the first-time welcome card
export function welcomed(name) { return nmJson(NM_WELCOMED, []).includes(NM_BY_NAME.get(name)?.id ?? ""); }
export function setWelcomed(name) { const id = NM_BY_NAME.get(name)?.id; if (!id)
    return; const w = nmJson(NM_WELCOMED, []); if (!w.includes(id))
    nmSet(NM_WELCOMED, JSON.stringify([...w, id])); }
/** The card shown the first time a person opens a service: its name and plain word, what it does, its first three places to
 *  start and Got it (act "<act>:<id>"). Nothing once it has been closed on this device. */
export function welcomeCard(name, say, steps, o) {
    const e = NM_BY_NAME.get(name);
    if (!e || welcomed(name))
        return "";
    const title = nmFill(nmSaid(say, "nm_welcome_title") ?? "Welcome to {name}", { name: "\u0000" });
    const [before, after] = title.split("\u0000");
    return `<section class="card lwelcome" data-item="name_welcome" data-names="off"><h2>${nmEsc(before ?? "")}${nameLabel(name, say, "label", namesMode(), o.icon)}${nmEsc(after ?? "")}</h2><p>${nmEsc(aboutOf(name, say))}</p>${steps.length ? `<p class="sub">${nmEsc(nmSaid(say, "nm_welcome_start") ?? "Start here")}</p><ol class="lsteps">${steps.slice(0, 3).map((s) => `<li>${s.act ? `<button class="secondary" data-act="${nmEsc(s.act)}">${nmEsc(s.label)}</button>` : nmEsc(s.label)}</li>`).join("")}</ol>` : ""}<div class="actions"><button class="primary" data-act="${nmEsc(o.act)}:${e.id}">${nmEsc(nmSaid(say, "nm_got_it") ?? "Got it")}</button></div></section>`;
}
/** Apply a welcome act ("<prefix>:<id>"); returns true when it was one. */
export function welcomeAct(a, prefix) {
    if (!a.startsWith(`${prefix}:`))
        return false;
    const n = NM_BY_ID.get(a.slice(prefix.length + 1))?.name;
    if (n)
        setWelcomed(n);
    return !!n;
}
// ---- Names A to Z
/** Every name with its plain word, what it does and the names it could be confused with, A to Z. */
export function namesIndexHtml(say, icon, publicOnly = false) {
    // publicOnly (the website's Names A to Z): LynkOmni's internal payment engines are never promoted to the public (billing ENGINES)
    const all = [...NM_REG.names].filter((n) => !publicOnly || n.kind !== "engine").sort((a, b) => a.name.localeCompare(b.name, "en"));
    return `<section class="lindex" data-names="off"><h2>${nmEsc(nmSaid(say, "nm_az_title") ?? "Names A to Z")}</h2><p class="sub">${nmEsc(nmSaid(say, "nm_az_note") ?? "")}</p><ul class="list card" data-order="alpha" data-menu="names">${all.map((n) => `<li id="name-${n.id}" data-label="${nmEsc(namesMode() === "plain_first" ? plainOf(n.name, say) || n.name : n.name)}" data-plain="${nmEsc(plainOf(n.name, say))}" data-about="${nmEsc(aboutOf(n.name, say))}"><div class="rowbtn static"><span class="main"><span class="nm">${nameLabel(n.name, say, "label", namesMode(), icon)}</span>${aboutOf(n.name, say) ? `<span class="sub">${nmEsc(aboutOf(n.name, say))}</span>` : ""}</span></div></li>`).join("")}</ul></section>`;
}
// ---- "now called": a one-time notice for people whose account is older than a name change
/** The notices of name changes made after the account's first day (YYYY-MM-DD) and not yet closed; act "<act>:<old>". */
export function renameNotices(say, accountSince, o) {
    const closed = nmJson(NM_RENAMED, []);
    return NM_REG.now_called.filter((x) => x.since > accountSince && !closed.includes(x.old)).map((x) => {
        const n = NM_BY_ID.get(x.id)?.name ?? "";
        return `<section class="card lrenamed" data-item="name_renamed" data-names="off" data-names-old="${nmEsc(x.old)}"><p>${nmEsc(nmFill(nmSaid(say, "nm_renamed") ?? "{old} has a new name: {name}. Nothing else changes.", { old: x.old, name: labelText(n, say, namesMode()) }))}</p><div class="actions"><button class="secondary" data-act="${nmEsc(o.act)}:${nmEsc(x.old)}">${nmEsc(nmSaid(say, "nm_got_it") ?? "Got it")}</button></div></section>`;
    }).join("");
}
export function renameAct(a, prefix) {
    if (!a.startsWith(`${prefix}:`))
        return false;
    const old = a.slice(prefix.length + 1);
    if (!NM_REG.now_called.some((x) => x.old === old))
        return false;
    const c = nmJson(NM_RENAMED, []);
    if (!c.includes(old))
        nmSet(NM_RENAMED, JSON.stringify([...c, old]));
    return true;
}
/** The Names A to Z sheet (search, help and LynkAssist open it): a comparison first when focus is "compare-<group>", then every
 *  name A to Z; focus "name-<id>" is scrolled to by the page after drawing (focusName). */
export function namesSheet(say, focus, o) {
    const compare = focus.startsWith("compare-") ? compareGroupHtml(focus.slice(8), say, o.icon) : "";
    return `<div class="sheet names-sheet" role="dialog" aria-label="${nmEsc(nmSaid(say, "nm_az_title") ?? "Names A to Z")}">${compare}${namesIndexHtml(say, o.icon)}<button class="secondary" data-act="${nmEsc(o.close)}">${nmEsc(nmSaid(say, "nm_got_it") ?? "Got it")}</button></div>`;
}
/** What a search, help or LynkAssist act asks the Names sheet to show ("" for the list, "name-<id>", "compare-<group>"), or null. */
export function namesFocusOf(a) {
    if (a === "open:names-az" || a === "help:article:names")
        return "";
    const m = /^open:((?:name|compare)-[a-z_]+)$/.exec(a);
    if (!m)
        return null;
    const f = m[1];
    const id = f.startsWith("name-") ? f.slice(5) : null;
    if (id && NM_BY_ID.get(id))
        nameAsked(NM_BY_ID.get(id)?.name ?? "", "search");
    return f;
}
/** Scroll the Names sheet to the name in focus, once it is drawn. */
export function focusName(doc, focus) { if (focus.startsWith("name-"))
    doc.getElementById(focus)?.scrollIntoView({ block: "center" }); }
/** The groups of names that sound alike, and the old names now called something else (for LynkAssist's pack). */
export const similarGroups = () => NM_REG.similar;
export const renamedNames = () => NM_REG.now_called;
