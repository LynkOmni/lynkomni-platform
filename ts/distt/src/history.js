// Back and Forward everywhere (NAVIGATION UPDATE, master blueprint section 102).
// The one shared history part: the same rules as core/history.py (contract/vectors/history.v1.json decides), and
// BrowserTrail, which runs them on the browser's own history. No screen writes the browser's history itself.
// Every rule comes from catalog/navigation.v1.json "history" through history.generated.ts.
export const TRAIL_DEVICES = ["phone", "tablet", "computer"];
export function moveKind(R, kind, device = "computer") {
    const how = R.moves[kind];
    if (how === undefined)
        throw new Error(`unknown move ${kind}`);
    if (typeof how === "object")
        return how[device] ?? how.computer;
    return how;
}
function isSecret(R, name) {
    const n = name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().replace(/-/g, "_"); // staffPin and staff-pin read as staff_pin
    return R.never_in_address.some((w) => n === w || n.endsWith("_" + w) || n.startsWith(w + "_"));
}
/** Names in an address that would put a secret into history. Empty is safe. */
export function addressProblems(R, address) {
    const hash = address.indexOf("#");
    const frag = hash >= 0 ? address.slice(hash + 1) : "";
    const noFrag = hash >= 0 ? address.slice(0, hash) : address;
    const q = noFrag.indexOf("?");
    const query = q >= 0 ? noFrag.slice(q + 1) : "";
    const found = [];
    for (const [k] of new URLSearchParams(query))
        if (isSecret(R, k))
            found.push(k);
    if (frag.includes("="))
        for (const [k, v] of new URLSearchParams(frag))
            if (v !== "" && isSecret(R, k))
                found.push(k);
    return [...new Set(found)].sort();
}
/** Which way a key or mouse button goes: back, forward or null. The same on every device and in every direction. */
export function keyAction(R, k) {
    const name = k.button !== undefined && k.button !== null ? `mouse:${k.button}`
        : (k.alt ? "Alt+" : "") + (k.meta ? "Meta+" : "") + (k.ctrl ? "Control+" : "") + (k.key ?? "");
    if (R.keys.back.includes(name))
        return "back";
    if (R.keys.forward.includes(name))
        return "forward";
    return null;
}
/** The headers for a page on a host (NAVIGATION UPDATE 102.5): private (not indexed, or unknown) is never cached, so Back
 *  after sign-out or Lock never shows it from memory; public may be kept and is checked again before reuse. */
export function cacheHeaders(R, publicHosts, host) {
    return { ...R.cache[publicHosts.includes((host ?? "").toLowerCase()) ? "public" : "private"] };
}
/** Whether typing in a field counts as unsaved work: never a search, filter or field already kept as a draft, never a secret. */
export function unsavedField(R, name, kind = "text", kept = false) {
    if (kept || R.unsaved.skip_kinds.includes(kind))
        return false;
    const words = (name ?? "").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().split(/[^a-z0-9]+/); // any word of the name, not only its ends
    return !(isSecret(R, name ?? "") || words.some((w) => R.never_in_address.includes(w)));
}
/** Before leaving a page: null to go, or what to ask (a focus screen mid-way, or unsaved changes). */
export function leaveCheck(R, screen = null, dirty = false) {
    if (screen !== null && R.focus_screens.includes(screen))
        return { ask: "focus", choices: ["leave", "stay"] };
    if (dirty)
        return { ask: "unsaved", choices: [...R.unsaved_choices] };
    return null;
}
/** One person's trail on one device, the same as core/history.py History. */
export class Trail {
    R;
    entries;
    index = 0;
    /** How many entries have left the start of the trail at max_entries: a browser mark keeps its place as dropped + index. */
    dropped = 0;
    popups = [];
    recentList = [];
    device;
    shared;
    outside;
    parent;
    constructor(R, s) {
        this.R = R;
        this.device = s.device ?? "computer";
        if (!TRAIL_DEVICES.includes(this.device))
            throw new Error(`unknown device ${this.device}`);
        this.shared = s.shared ?? false;
        this.outside = s.outside ?? false;
        this.parent = s.parent ?? null;
        this.entries = [{ address: s.address, kind: "page", flow: null, state: {} }];
        this.seen(s.address, "page");
    }
    get here() { return this.entries[this.index]; }
    canBack() { return this.popups.length > 0 || this.index > 0 || (this.outside && this.parent !== null); }
    canForward() { return this.popups.length === 0 && this.index < this.entries.length - 1; }
    recent() { return this.shared && !this.R.recent.shared_devices ? [] : [...this.recentList]; }
    snapshot() { return { index: this.index, addresses: this.entries.map((e) => e.address), popups: [...this.popups], recent: this.recent() }; }
    seen(address, kind) {
        if (this.shared || (kind !== "page" && kind !== "record"))
            return;
        this.recentList = [address, ...this.recentList.filter((a) => a !== address)].slice(0, this.R.recent.max);
    }
    move(kind, address, state, flow) {
        const bad = addressProblems(this.R, address);
        if (bad.length)
            return { did: "refused", why: "secret_in_address", names: bad };
        const how = moveKind(this.R, kind, this.device);
        if (how === "none")
            return { did: "none" };
        const entry = { address, kind, flow: flow ?? null, state: { ...(state ?? {}) } };
        if (how === "replace") {
            entry.kind = this.here.kind;
            entry.flow = flow === undefined || flow === null ? this.here.flow : flow;
            entry.state = { ...this.here.state, ...entry.state };
            this.entries[this.index] = entry;
        }
        else {
            this.entries.splice(this.index + 1);
            this.entries.push(entry);
            this.index += 1;
            const over = this.entries.length - this.R.max_entries;
            if (over > 0) {
                this.entries.splice(0, over);
                this.index -= over;
                this.dropped += over;
            }
            this.popups = [];
        }
        this.seen(address, entry.kind);
        return { did: how };
    }
    saveState(state) {
        const keep = {};
        for (const [k, v] of Object.entries(state))
            if (this.R.restore.includes(k))
                keep[k] = v;
        this.here.state = keep;
        return keep;
    }
    openPopup(name) { this.popups.push(name); return { did: moveKind(this.R, "popup", this.device) }; }
    closePopup() { const p = this.popups.pop(); return p === undefined ? { did: "none" } : { did: "close_popup", popup: p }; }
    back(screen = null, dirty = false, confirmed = false) {
        if (this.popups.length)
            return this.closePopup();
        if (!confirmed) {
            const ask = leaveCheck(this.R, screen, dirty);
            if (ask)
                return { did: "ask", ...ask };
        }
        if (this.index > 0) {
            this.index -= 1;
            return { did: "back", to: this.here.address, state: { ...this.here.state } };
        }
        if (this.outside && this.parent !== null) {
            this.entries.unshift({ address: this.parent, kind: "page", flow: null, state: {} });
            this.outside = false;
            this.parent = null;
            this.seen(this.entries[0].address, "page");
            return { did: "up", to: this.here.address, state: {} };
        }
        return { did: "none" };
    }
    forward() {
        if (!this.canForward())
            return { did: "none" };
        this.index += 1;
        return { did: "forward", to: this.here.address, state: { ...this.here.state } };
    }
    /** Where a finished flow's steps start (the entries complete() takes away). */
    flowStart(flow) {
        const i = this.entries.slice(0, this.index + 1).findIndex((e) => e.flow === flow);
        return i < 0 ? this.index + 1 : i;
    }
    complete(flow, address) {
        if (!this.R.done_replaces.includes(flow))
            throw new Error(`${flow} is not a flow that replaces its steps`);
        this.entries.splice(this.flowStart(flow));
        this.entries.push({ address, kind: "page", flow: null, state: {} });
        this.index = this.entries.length - 1;
        this.popups = [];
        this.seen(address, "page");
        return { did: "done", to: address, removed_steps: true };
    }
    clear(reason, landing) {
        if (!this.R.clear_on.includes(reason))
            throw new Error(`unknown reason ${reason}`);
        this.entries = [{ address: landing, kind: "page", flow: null, state: {} }];
        this.index = 0;
        this.popups = [];
        this.outside = false;
        this.parent = null;
        if (this.R.recent.cleared_on.includes(reason) || this.shared)
            this.recentList = [];
        return { did: "cleared", to: landing };
    }
}
/** Runs a Trail on the browser's history: one entry per place, replace for views, pop-ups that Back closes on phones,
 *  finished flows taken out, cleared trails that never lead back into a private page, and the keys and mouse buttons. */
export class BrowserTrail {
    R;
    win;
    host;
    trail;
    gen = 1;
    pending = null;
    quiet = 0;
    /** keys: listen to Alt with the arrows, Cmd with [ and ] and the mouse's own buttons. Only where there is no real browser bar
     *  (a framed emulator, an installed app, a kiosk): a real browser already does this itself. */
    constructor(R, win, host, start = {}) {
        this.R = R;
        this.win = win;
        this.host = host;
        globalThis.__lynkTrail = this; // browser checks read probe() (tests/test_history_walk.py)
        const address = win.location.pathname + win.location.search + win.location.hash;
        this.trail = new Trail(R, { ...start, address });
        if (this.trail.outside && this.trail.parent !== null) { // came from outside: build the path behind the page
            const parent = this.trail.parent;
            this.trail.back();
            win.history.replaceState(this.mark(), "", parent);
            this.trail.forward();
            win.history.pushState(this.mark(), "", address);
        }
        else
            win.history.replaceState(this.mark(), "", address);
        win.addEventListener("popstate", ((e) => this.onPop(e.state)));
        if (start.keys)
            this.listenKeys();
    }
    listenKeys() {
        const R = this.R, win = this.win;
        win.addEventListener("keydown", ((e) => {
            const way = keyAction(R, { key: e.key === "[" ? "BracketLeft" : e.key === "]" ? "BracketRight" : e.key, alt: e.altKey, meta: e.metaKey, ctrl: e.ctrlKey });
            if (way && !e.target?.closest?.("input,textarea,[contenteditable]")) {
                e.preventDefault?.();
                way === "back" ? this.back() : this.forward();
            }
        }));
        win.addEventListener("mouseup", ((e) => {
            const way = keyAction(R, { button: e.button });
            if (way) {
                e.preventDefault?.();
                way === "back" ? this.back() : this.forward();
            }
        }));
    }
    /** For checks: where the trail is. */
    probe() {
        const t = this.trail;
        return { here: t.here.address, shown: t.here.address, index: t.index, entries: t.entries.map((e) => e.address), canBack: t.canBack(), canForward: t.canForward() };
    }
    mark(popup) { const lo = this.trail.dropped + this.trail.index; return popup ? { lo, gen: this.gen, popup } : { lo, gen: this.gen }; }
    keepView() { if (this.host.view)
        this.trail.saveState(this.host.view()); }
    /** Go somewhere inside the app. Refuses an address that would hold a secret. */
    go(kind, address, state, flow) {
        this.keepView();
        const popupStep = this.trail.popups.length > 0 && moveKind(this.R, "popup", this.trail.device) === "push";
        const r = this.trail.move(kind, address, state, flow);
        if (r.did === "push" && popupStep)
            this.win.history.replaceState(this.mark(), "", address); // a link in an open menu: the menu's step becomes the page
        else if (r.did === "push")
            this.win.history.pushState(this.mark(), "", address);
        else if (r.did === "replace")
            this.win.history.replaceState(this.mark(), "", address);
        return r;
    }
    /** The place gone back to is no longer there (an offer that ended, an answer already cleared) and the page shows the nearest one: this
     *  step takes that place's address, so the address always says what is on screen. */
    settle(address) { this.trail.here.address = address; this.win.history.replaceState(this.mark(), "", address); }
    openPopup(name) {
        const r = this.trail.openPopup(name);
        if (r.did === "push")
            this.win.history.pushState(this.mark(name), "", this.trail.here.address);
        return r;
    }
    /** The pop-up was closed by its own button: take its step out so Back is never wasted. */
    closedPopup() {
        const top = this.trail.popups[this.trail.popups.length - 1];
        if (top === undefined)
            return;
        this.trail.closePopup();
        if (moveKind(this.R, "popup", this.trail.device) === "push") {
            this.quiet += 1;
            this.win.history.go(-1);
        }
    }
    back() { this.win.history.go(-1); }
    forward() { this.win.history.go(1); }
    /** A payment, refund, vote, signature or sign-up is done: its steps leave the browser's history too. */
    complete(flow, address) {
        const steps = this.trail.index - this.trail.flowStart(flow);
        const r = this.trail.complete(flow, address);
        const land = () => this.win.history.replaceState(this.mark(), "", address);
        if (steps > 0) {
            this.pending = land;
            this.quiet += 1;
            this.win.history.go(-steps);
        }
        else if (steps === 0)
            land();
        else
            this.win.history.pushState(this.mark(), "", address);
        return r;
    }
    /** Sign-out, Lock everything, a staff Lock, the end of a visit: nothing behind leads back into what was shown. */
    clear(reason, landing) {
        const r = this.trail.clear(reason, landing);
        this.gen += 1;
        this.win.history.replaceState(this.mark(), "", landing);
        return r;
    }
    onPop(m) {
        if (this.pending) {
            const p = this.pending;
            this.pending = null;
            this.quiet = Math.max(0, this.quiet - 1);
            p();
            return;
        }
        if (this.quiet > 0) {
            this.quiet -= 1;
            return;
        }
        if (!m || m.gen !== this.gen) { // an entry from before a sign-out or Lock: never shown again
            this.win.history.replaceState(this.mark(), "", this.trail.here.address);
            this.host.show(this.trail.here.address, { ...this.trail.here.state }, "go");
            return;
        }
        const t = this.trail;
        m = { ...m, lo: Math.max(0, m.lo - t.dropped) }; // the mark's place in the trail as it is kept now (older entries left at max_entries)
        if (t.popups.length && m.lo === t.index && !m.popup) { // Back closed the top pop-up
            const r = t.closePopup();
            this.host.closePopup?.(r.popup);
            return;
        }
        if (m.lo < t.index) {
            const leave = this.host.leaving?.() ?? { screen: null, dirty: false };
            const ask = leaveCheck(this.R, leave.screen, leave.dirty);
            if (ask && this.host.ask) {
                this.quiet += 1;
                this.win.history.go(t.index - m.lo); // stay put while the person decides
                void this.host.ask(ask).then((choice) => {
                    if (choice === "leave" || choice === "save_draft") {
                        this.keepView();
                        this.quiet += 1;
                        this.win.history.go(m.lo - t.index);
                        this.step(m.lo, "back");
                    }
                });
                return;
            }
            this.keepView();
            this.step(m.lo, "back");
        }
        else if (m.lo > t.index) {
            this.keepView();
            this.step(m.lo, "forward");
        }
    }
    step(to, how) {
        const t = this.trail;
        t.popups = [];
        t.index = Math.max(0, Math.min(to, t.entries.length - 1));
        this.host.show(t.here.address, { ...t.here.state }, how);
    }
}
/** A browser history kept in memory: for a framed emulator, whose browser bar is drawn inside the page and must not
 *  move the page that holds it. Behaves like the browser's: pushState drops the forward trail, go() fires popstate. */
export class MemoryWindow {
    list;
    at = 0;
    on = {};
    constructor(address) { this.list = [{ s: null, u: address }]; }
    get cur() { return this.list[this.at]; }
    split() {
        const u = this.cur.u, h = u.indexOf("#"), noH = h >= 0 ? u.slice(0, h) : u, q = noH.indexOf("?");
        return [q >= 0 ? noH.slice(0, q) : noH, q >= 0 ? noH.slice(q) : "", h >= 0 ? u.slice(h) : ""];
    }
    history = {
        pushState: (s, _t, u) => { this.list.splice(this.at + 1); this.list.push({ s, u: u ?? this.cur.u }); this.at += 1; },
        replaceState: (s, _t, u) => { this.list[this.at] = { s, u: u ?? this.cur.u }; },
        go: (n) => {
            const to = this.at + n;
            if (n === 0 || to < 0 || to >= this.list.length)
                return;
            this.at = to;
            const state = this.cur.s;
            queueMicrotask(() => (this.on["popstate"] ?? []).forEach((f) => f({ state })));
        },
        get state() { return null; },
    };
    get location() { const [pathname, search, hash] = this.split(); return { pathname, search, hash }; }
    canGo(n) { const to = this.at + n; return to >= 0 && to < this.list.length; }
    addEventListener(type, fn) {
        if (type === "popstate")
            (this.on[type] ??= []).push(fn);
        else
            globalThis.document?.addEventListener(type, fn); // keys and mouse buttons inside the page
    }
}
/** The real browser's history for a page that is one file (the full-screen website): the address lives after the #,
 *  so reloading, sharing the link and the browser's own Back and Forward land on the same place. */
export class HashWindow {
    win;
    constructor(win) {
        this.win = win;
    }
    wrap = (u) => (u === undefined ? undefined : "#" + u);
    history = {
        pushState: (s, t, u) => this.win.history.pushState(s, t, this.wrap(u)),
        replaceState: (s, t, u) => this.win.history.replaceState(s, t, this.wrap(u)),
        go: (n) => this.win.history.go(n),
        get state() { return null; },
    };
    get location() {
        const raw = this.win.location.hash.startsWith("#/") ? this.win.location.hash.slice(1) : "/";
        const q = raw.indexOf("?");
        return { pathname: q >= 0 ? raw.slice(0, q) : raw, search: q >= 0 ? raw.slice(q) : "", hash: "" };
    }
    addEventListener(type, fn) { this.win.addEventListener(type, fn); }
}
/** Moves a screen-based emulator onto the shared history part (NAVIGATION UPDATE 102): call seen() at the end of every draw.
 *  A new address is a new step, the same address with another view replaces it, a finished flow takes its steps out,
 *  and Back or Forward put the earlier copy of the state back. */
export class ScreenTrail {
    R;
    host;
    nav;
    copies = new Map();
    restoring = false;
    lastPopup = null;
    /** Nothing real is behind yet (the trail began, or was cleared, on a lock or splash that is not a page): the first place
     *  seen becomes the start, so Back never brings the lock screen back. */
    blank;
    guard;
    constructor(R, host, opts = {}) {
        this.R = R;
        this.host = host;
        const start = host.address() || "/";
        this.guard = opts.guard ?? null;
        const g = this.guard;
        if (g && !host.leaving) { // Leave without saving? on Back, from what was typed on this place (NAVIGATION UPDATE 102.5)
            host = { ...host, leaving: () => ({ screen: null, dirty: g.dirty }), ask: (q) => g.ask(q, this.nav.trail.here.address) };
            this.host = host;
        }
        this.blank = !host.address();
        this.copies.set(start, host.snapshot());
        this.nav = new BrowserTrail(R, opts.win ?? new MemoryWindow(start), {
            show: (address, state, how) => this.show(address, state, how),
            // The place's scroll as last seen while the person scrolled (kept by the scroll listener below), never read again after the
            // next screen is drawn: that read would force a second layout on every move and keep the new screen's scroll (v0.210.2).
            view: () => this.lastView,
            leaving: host.leaving ? () => host.leaving() : undefined,
            ask: host.ask ? (q) => host.ask(q) : undefined,
            closePopup: () => { this.restoring = true; try {
                host.closePopup?.();
            }
            finally {
                this.restoring = false;
            } this.lastPopup = null; },
        }, { device: opts.device ?? "phone", keys: opts.keys ?? true });
        this.nav.trail.here.flow = host.flowOf?.(start) ?? null;
        const doc = globalThis.document;
        if (host.view && doc?.addEventListener)
            doc.addEventListener("scroll", () => { if (!this.restoring)
                this.lastView = host.view(); }, { capture: true, passive: true });
        globalThis.__lynkTrail = this; // a first screen inside a flow (sign-in) leaves history when it is done
    }
    /** The current place's view, as kept by the scroll listener; a new place starts with nothing kept. */
    lastView = {};
    show(address, state, how) {
        this.lastView = state;
        const copy = this.copies.get(address);
        if (copy === undefined)
            return;
        this.restoring = true;
        try {
            this.host.restore(structuredClone(copy), how);
            this.host.putView?.(state);
        }
        finally {
            this.restoring = false;
        }
        const now = this.host.address();
        if (now && now !== address) {
            this.copies.set(now, this.host.snapshot());
            this.nav.settle(now);
            address = now;
        }
        this.lastPopup = this.host.popup?.() ?? null;
        this.guard?.arrived(address);
    }
    /** For checks: where the trail is, and the place the screen shows now (they must be the same after Back or Forward). */
    probe() {
        const t = this.nav.trail; // a lock before any place is not a place: it reads as the trail's start
        return { here: t.here.address, shown: this.host.address() || (this.blank ? t.here.address : ""), index: t.index, entries: t.entries.map((e) => e.address), canBack: t.canBack(), canForward: t.canForward() };
    }
    /** Call at the end of every draw. */
    seen() {
        if (this.restoring)
            return;
        const address = this.host.address();
        if (!address)
            return;
        const t = this.nav.trail, here = t.here.address;
        const pop = this.host.popup?.() ?? null;
        if (pop !== this.lastPopup) {
            if (pop && !this.lastPopup)
                this.nav.openPopup(pop);
            else if (!pop && this.lastPopup)
                this.nav.closedPopup();
            this.lastPopup = pop;
        }
        const flowHere = t.here.flow, flowNew = this.host.flowOf?.(address) ?? null;
        if (this.blank) {
            this.blank = false;
            this.copies.clear();
            this.copies.set(address, this.host.snapshot());
            this.nav.clear("next_pin", address);
            this.guard?.arrived(address);
            return;
        } // the first place after a PIN starts the trail
        if (address === here) {
            this.copies.set(address, this.host.snapshot());
            return;
        }
        this.guard?.moved(here, address); // an in-app move never loses typing: it is kept as a draft and put back on return
        if (flowHere && flowNew !== flowHere && this.R.done_replaces.includes(flowHere) && t.flowStart(flowHere) <= t.index && this.isEnd(address)) {
            this.copies.set(address, this.host.snapshot());
            this.nav.complete(flowHere, address);
            this.lastView = {};
            return;
        }
        this.copies.set(address, this.host.snapshot());
        this.nav.go(flowNew ? "step" : "page", address, {}, flowNew ?? undefined);
        this.lastView = {};
    }
    /** A flow ends when the person lands on its result (a receipt, a done page, home), not when they step back out of it. */
    isEnd(address) { return !this.nav.trail.entries.slice(0, this.nav.trail.index).some((e) => e.address === address); }
    back() { this.nav.back(); }
    forward() { this.nav.forward(); }
    canBack() { return this.nav.trail.canBack(); }
    canForward() { return this.nav.trail.canForward(); }
    /** Sign-out, Lock everything, a staff Lock, the end of a visit: nothing behind is left to go back to. */
    clear(reason) { this.guard?.clear(); const a = this.host.address() || "/"; this.blank = !this.host.address(); this.copies.clear(); this.copies.set(a, this.host.snapshot()); this.nav.clear(reason, a); }
}
/** Leave without saving? (NAVIGATION UPDATE 102.5). Watches typing on the place on screen (catalog/navigation.v1.json
 *  history.unsaved: never searches, filters, fields already kept as a draft, or secrets). Back asks Save draft, Leave or
 *  Stay (a focus screen asks Leave or Stay); an in-app move keeps the typing as a draft so nothing is ever lost; a kept draft
 *  is typed back in when the person returns; sign-out and Lock forget every draft. */
export class LeaveGuard {
    R;
    root;
    t;
    typed = new Map();
    originals = new Map(); // what each field held before the typing, so Leave puts it back
    kept = new Map();
    putting = false;
    constructor(R, root, t, doc = typeof document === "undefined" ? null : document) {
        this.R = R;
        this.root = root;
        this.t = t;
        doc?.addEventListener("input", (e) => this.onInput(e.target));
        doc?.addEventListener("change", (e) => this.onInput(e.target));
        // the place's main button (a form's primary button, the save bar, or one marked data-saves) saves or sends what was typed
        doc?.addEventListener("click", (e) => {
            const b = e.target?.closest?.("button.primary, .pk-save button.primary, [data-saves]");
            const r = this.root();
            if (b && r && r.contains(b) && !b.closest(".hi-ask"))
                this.saved();
        }, true);
    }
    onInput(el) {
        if (this.putting || !el || !("value" in el))
            return;
        const r = this.root();
        if (!r || !r.contains(el) || el.closest(".hi-ask"))
            return;
        const kind = el.tagName === "TEXTAREA" ? "textarea" : el.tagName === "SELECT" ? "select" : el.type;
        const kept = !!el.closest("[data-draft],[data-filter],[data-recents],[data-sensitive],[data-unsaved=\"off\"]");
        const name = el.id || el.getAttribute("name") || "";
        if (!name || !unsavedField(this.R, name, kind, kept))
            return;
        if (!this.originals.has(name))
            this.originals.set(name, el.tagName === "SELECT" ? ([...el.options].find((o) => o.defaultSelected)?.value ?? "") : el.defaultValue);
        this.typed.set(name, el.value);
    }
    get dirty() { return this.typed.size > 0; }
    /** What was typed on this place was saved or sent: nothing to ask about. Call it from the save or send handler. */
    saved() { this.typed.clear(); this.originals.clear(); }
    /** The person moved to another place inside the app: keep what they typed as a draft for the place they left. */
    moved(from, _to) { if (this.typed.size)
        this.kept.set(from, new Map(this.typed)); this.typed.clear(); this.originals.clear(); }
    /** A place is on screen again: type its kept draft back in, through the page's own input handlers. */
    arrived(address) {
        this.typed.clear();
        this.originals.clear();
        const d = this.kept.get(address), r = this.root();
        if (!d || !r)
            return;
        this.putting = true;
        try {
            for (const [id, v] of d) {
                const el = r.querySelector(`[id="${id.replace(/"/g, "")}"], [name="${id.replace(/"/g, "")}"]`);
                if (!el)
                    continue;
                if (!this.originals.has(id))
                    this.originals.set(id, el.tagName === "SELECT" ? ([...el.options].find((o) => o.defaultSelected)?.value ?? "") : el.defaultValue);
                if (el.value !== v) {
                    el.value = v;
                    el.dispatchEvent(new Event("input", { bubbles: true }));
                }
                this.typed.set(id, v); // still unsaved: Back asks again
            }
        }
        finally {
            this.putting = false;
        }
    }
    clear() { this.typed.clear(); this.originals.clear(); this.kept.clear(); }
    /** Leave: put every typed field back as it was, through the page's own input handlers, so nothing typed stays behind. */
    undo() {
        const r = this.root();
        this.putting = true;
        try {
            for (const [id, was] of this.originals) {
                const el = r?.querySelector(`[id="${id.replace(/"/g, "")}"], [name="${id.replace(/"/g, "")}"]`);
                if (el && el.value !== was) {
                    el.value = was;
                    el.dispatchEvent(new Event("input", { bubbles: true }));
                }
            }
        }
        finally {
            this.putting = false;
        }
        this.typed.clear();
        this.originals.clear();
    }
    /** Back asked to leave: draw the question inside the screen and answer with the person's choice. */
    ask(q, from) {
        const r = this.root();
        if (!r)
            return Promise.resolve("stay");
        r.querySelector(".hi-ask")?.remove();
        if (getComputedStyle(r).position === "static")
            r.style.position = "relative"; // the question sits inside the screen
        const focus = q.ask === "focus";
        const e = (k) => this.t(k).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
        const btn = (c, cls) => `<button type="button" class="${cls}" data-hi="${c}">${e(c === "save_draft" ? "hi_save_draft" : c === "leave" ? "hi_leave" : "hi_stay")}</button>`;
        r.insertAdjacentHTML("beforeend", `<div class="hi-ask" role="alertdialog" aria-modal="true" aria-labelledby="hiAskT" aria-describedby="hiAskD"><div class="hi-box">
      <h2 id="hiAskT">${e(focus ? "hi_focus_title" : "hi_leave_title")}</h2><p id="hiAskD">${e(focus ? "hi_focus_text" : "hi_leave_text")}</p>
      <div class="hi-row">${q.choices.includes("save_draft") ? btn("save_draft", "primary") : ""}${btn("leave", focus ? "secondary danger" : "secondary")}${btn("stay", q.choices.includes("save_draft") ? "link" : "primary")}</div></div></div>`);
        const box = r.querySelector(".hi-ask");
        (box.querySelector('[data-hi="stay"]'))?.focus();
        return new Promise((done) => {
            const end = (choice) => {
                box.remove();
                if (choice === "save_draft") {
                    this.kept.set(from, new Map(this.typed));
                    this.undo();
                } // kept for the return; the page itself starts clean
                else if (choice === "leave") {
                    this.kept.delete(from);
                    this.undo();
                }
                done(choice);
            };
            box.addEventListener("click", (ev) => { const b = ev.target.closest("[data-hi]"); if (b) {
                ev.stopPropagation();
                end(b.dataset["hi"] ?? "stay");
            } });
            box.addEventListener("keydown", (ev) => { if (ev.key === "Escape") {
                ev.stopPropagation();
                end("stay");
            } });
        });
    }
}
/** A private page (NAVIGATION UPDATE 102.5): when the browser shows it again from its back-forward cache after sign-out or
 *  Lock, it is never shown from memory: the page goes to sign-in at once. Its headers (cacheHeaders) already say no-store. */
export function wirePrivatePage(win, signedIn, signInAddress) {
    win.addEventListener("pageshow", (e) => { if (e.persisted && !signedIn())
        win.location.replace(signInAddress); });
}
/** A device emulator (a till, a counter tablet, a scanner, a kiosk...) on the shared history part: its addresses come from
 *  the place its panel already reports (paths from the registers), the state keys that make a place are copied for Back,
 *  and its own Back key goes back through the trail before it goes up. Call seen() at the end of every draw and clear()
 *  on every staff Lock and at the end of each visit. */
export function deviceTrail(R, o) {
    const address = () => {
        const w = o.where();
        if (!w)
            return "";
        return w.step ? `${w.path}${w.path.includes("?") ? "&" : "?"}step=${encodeURIComponent(w.step)}` : w.path;
    };
    let tr = null;
    tr = new ScreenTrail(R, {
        address,
        snapshot: () => Object.fromEntries(o.keys.map((k) => [k, structuredClone(o.state[k])])),
        restore: (c) => { Object.assign(o.state, c); o.draw(); },
        view: () => ({ scroll: o.scroll?.()?.scrollTop ?? 0 }),
        putView: (v) => { const el = o.scroll?.(); if (el)
            requestAnimationFrame(() => { el.scrollTop = typeof v["scroll"] === "number" ? v["scroll"] : 0; }); },
        flowOf: (a) => o.flowOf?.(a) ?? o.flows?.[a] ?? o.flows?.[a.split("?")[0] ?? a] ?? null, // a whole address (with its step) first, then its path
        popup: o.popup, closePopup: o.closePopup,
        ...(o.hold ? { leaving: () => ({ screen: o.hold() ? "payment" : null, dirty: o.guard?.dirty ?? false }),
            ask: (q) => (o.hold() ? Promise.resolve("stay") : o.guard ? o.guard.ask(q, tr?.nav.trail.here.address ?? "") : Promise.resolve("leave")) } : {}),
    }, { device: o.device ?? "tablet", keys: true, guard: o.guard });
    return tr;
}
/** The phone's own Back gesture on an emulated phone screen: a swipe in from either side edge goes back, like the
 *  system gesture on a real phone. Always also reachable by Alt with the Left arrow and the panel's Back. */
export function wireSystemBack(el, onBack) {
    let from = null;
    el.addEventListener("pointerdown", (e) => {
        const r = el.getBoundingClientRect();
        const edge = e.clientX - r.left < 18 || r.right - e.clientX < 18;
        from = edge ? { x: e.clientX, y: e.clientY, edge } : null;
    });
    el.addEventListener("pointerup", (e) => {
        if (!from)
            return;
        const dx = Math.abs(e.clientX - from.x), dy = Math.abs(e.clientY - from.y);
        from = null;
        if (dx > 56 && dy < 40)
            onBack();
    });
    el.addEventListener("pointercancel", () => { from = null; });
}
/** The browser bar's Back, Forward and Reload buttons drawn in an emulator's browser frame (ids hBack, hFwd, hReload): wires
 *  their clicks and returns update(), which greys out what cannot be done; call it after every draw. */
export function wireBrowserBar(doc, ways) {
    doc.addEventListener("click", (e) => {
        const b = e.target?.closest?.("button[data-hist]");
        if (!b || b.disabled)
            return;
        const w = b.dataset["hist"];
        if (w === "back")
            ways.back();
        else if (w === "forward")
            ways.forward();
        else
            ways.reload();
    });
    return () => {
        const set = (id, on) => { const el = doc.getElementById(id); if (el)
            el.disabled = !on; };
        set("hBack", ways.canBack());
        set("hFwd", ways.canForward());
        set("hReload", true);
    };
}
