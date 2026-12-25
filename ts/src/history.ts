// Back and Forward everywhere (NAVIGATION UPDATE, master blueprint section 102).
// The one shared history part: the same rules as core/history.py (contract/vectors/history.v1.json decides), and
// BrowserTrail, which runs them on the browser's own history. No screen writes the browser's history itself.
// Every rule comes from catalog/navigation.v1.json "history" through history.generated.ts.

export interface HistoryRules {
  agreed: string; rule: string;
  moves: Record<string, string | Record<string, string>>;
  restore: string[]; done_replaces: string[]; focus_screens: string[]; unsaved_choices: string[];
  never_in_address: string[]; private_never_cached: boolean; clear_on: string[];
  cache: { rule?: string; private: Record<string, string>; public: Record<string, string> }; unsaved: { rule?: string; skip_kinds: string[] };
  recent: { max: number; where: string; shared_devices: boolean; cleared_on: string[] };
  outside_arrival: string; keys: { back: string[]; forward: string[] }; rtl_keys_mirror: boolean;
  basic_phone: { back: string; main_menu: string; voice_back: string }; max_entries: number;
}
export type Device = "phone" | "tablet" | "computer";
export const TRAIL_DEVICES: readonly Device[] = ["phone", "tablet", "computer"];
export type ViewState = Record<string, unknown>;
export interface Entry { address: string; kind: string; flow: string | null; state: ViewState }
export type Result = Record<string, unknown> & { did: string };

export function moveKind(R: HistoryRules, kind: string, device: Device = "computer"): string {
  const how = R.moves[kind];
  if (how === undefined) throw new Error(`unknown move ${kind}`);
  if (typeof how === "object") return how[device] ?? how.computer!;
  return how;
}

function isSecret(R: HistoryRules, name: string): boolean {
  const n = name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().replace(/-/g, "_");   // staffPin and staff-pin read as staff_pin
  return R.never_in_address.some((w) => n === w || n.endsWith("_" + w) || n.startsWith(w + "_"));
}

/** Names in an address that would put a secret into history. Empty is safe. */
export function addressProblems(R: HistoryRules, address: string): string[] {
  const hash = address.indexOf("#");
  const frag = hash >= 0 ? address.slice(hash + 1) : "";
  const noFrag = hash >= 0 ? address.slice(0, hash) : address;
  const q = noFrag.indexOf("?");
  const query = q >= 0 ? noFrag.slice(q + 1) : "";
  const found: string[] = [];
  for (const [k] of new URLSearchParams(query)) if (isSecret(R, k)) found.push(k);
  if (frag.includes("=")) for (const [k, v] of new URLSearchParams(frag)) if (v !== "" && isSecret(R, k)) found.push(k);
  return [...new Set(found)].sort();
}

export interface KeyFacts { key?: string; alt?: boolean; meta?: boolean; ctrl?: boolean; button?: number | null }
/** Which way a key or mouse button goes: back, forward or null. The same on every device and in every direction. */
export function keyAction(R: HistoryRules, k: KeyFacts): "back" | "forward" | null {
  const name = k.button !== undefined && k.button !== null ? `mouse:${k.button}`
    : (k.alt ? "Alt+" : "") + (k.meta ? "Meta+" : "") + (k.ctrl ? "Control+" : "") + (k.key ?? "");
  if (R.keys.back.includes(name)) return "back";
  if (R.keys.forward.includes(name)) return "forward";
  return null;
}

/** The headers for a page on a host (NAVIGATION UPDATE 102.5): private (not indexed, or unknown) is never cached, so Back
 *  after sign-out or Lock never shows it from memory; public may be kept and is checked again before reuse. */
export function cacheHeaders(R: HistoryRules, publicHosts: readonly string[], host: string): Record<string, string> {
  return { ...R.cache[publicHosts.includes((host ?? "").toLowerCase()) ? "public" : "private"] };
}
/** Whether typing in a field counts as unsaved work: never a search, filter or field already kept as a draft, never a secret. */
export function unsavedField(R: HistoryRules, name: string, kind = "text", kept = false): boolean {
  if (kept || R.unsaved.skip_kinds.includes(kind)) return false;
  const words = (name ?? "").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().split(/[^a-z0-9]+/);   // any word of the name, not only its ends
  return !(isSecret(R, name ?? "") || words.some((w) => R.never_in_address.includes(w)));
}

export interface Ask { ask: "focus" | "unsaved"; choices: string[] }
/** Before leaving a page: null to go, or what to ask (a focus screen mid-way, or unsaved changes). */
export function leaveCheck(R: HistoryRules, screen: string | null = null, dirty = false): Ask | null {
  if (screen !== null && R.focus_screens.includes(screen)) return { ask: "focus", choices: ["leave", "stay"] };
  if (dirty) return { ask: "unsaved", choices: [...R.unsaved_choices] };
  return null;
}

export interface Start { address: string; device?: Device; shared?: boolean; outside?: boolean; parent?: string | null }

/** One person's trail on one device, the same as core/history.py History. */
export class Trail {
  entries: Entry[];
  index = 0;
  /** How many entries have left the start of the trail at max_entries: a browser mark keeps its place as dropped + index. */
  dropped = 0;
  popups: string[] = [];
  private recentList: string[] = [];
  device: Device; readonly shared: boolean;
  outside: boolean; parent: string | null;

  constructor(readonly R: HistoryRules, s: Start) {
    this.device = s.device ?? "computer";
    if (!TRAIL_DEVICES.includes(this.device)) throw new Error(`unknown device ${this.device}`);
    this.shared = s.shared ?? false;
    this.outside = s.outside ?? false;
    this.parent = s.parent ?? null;
    this.entries = [{ address: s.address, kind: "page", flow: null, state: {} }];
    this.seen(s.address, "page");
  }
  get here(): Entry { return this.entries[this.index]!; }
  canBack(): boolean { return this.popups.length > 0 || this.index > 0 || (this.outside && this.parent !== null); }
  /** The address Back goes to, so the arrow can name it; null while a pop-up is open or nothing is behind. */
  backTo(): string | null { return this.popups.length ? null : this.index > 0 ? this.entries[this.index - 1]!.address : this.outside ? this.parent : null; }
  /** Opened from a link, an email, a notification, a QR code or a search result: the places above are built behind the page. */
  arrive(behind: readonly string[]): Result {
    const here = this.here;
    for (const a of behind) { const names = addressProblems(this.R, a); if (names.length) return { did: "refused", why: "secret_in_address", names }; }
    this.entries = [...behind.filter((a) => a !== here.address).map((address) => ({ address, kind: "page", flow: null, state: {} })), here];
    this.index = this.entries.length - 1; this.popups = []; this.outside = false; this.parent = null;
    return { did: "arrived", behind: this.entries.slice(0, -1).map((e) => e.address) };
  }
  canForward(): boolean { return this.popups.length === 0 && this.index < this.entries.length - 1; }
  recent(): string[] { return this.shared && !this.R.recent.shared_devices ? [] : [...this.recentList]; }
  snapshot() { return { index: this.index, addresses: this.entries.map((e) => e.address), popups: [...this.popups], recent: this.recent() }; }

  private seen(address: string, kind: string): void {
    if (this.shared || (kind !== "page" && kind !== "record")) return;
    this.recentList = [address, ...this.recentList.filter((a) => a !== address)].slice(0, this.R.recent.max);
  }

  move(kind: string, address: string, state?: ViewState | null, flow?: string | null): Result {
    const bad = addressProblems(this.R, address);
    if (bad.length) return { did: "refused", why: "secret_in_address", names: bad };
    const how = moveKind(this.R, kind, this.device);
    if (how === "none") return { did: "none" };
    const entry: Entry = { address, kind, flow: flow ?? null, state: { ...(state ?? {}) } };
    if (how === "replace") {
      entry.kind = this.here.kind;
      entry.flow = flow === undefined || flow === null ? this.here.flow : flow;
      entry.state = { ...this.here.state, ...entry.state };
      this.entries[this.index] = entry;
    } else {
      this.entries.splice(this.index + 1);
      this.entries.push(entry);
      this.index += 1;
      const over = this.entries.length - this.R.max_entries;
      if (over > 0) { this.entries.splice(0, over); this.index -= over; this.dropped += over; }
      this.popups = [];
    }
    this.seen(address, entry.kind);
    return { did: how };
  }

  saveState(state: ViewState): ViewState {
    const keep: ViewState = {};
    for (const [k, v] of Object.entries(state)) if (this.R.restore.includes(k)) keep[k] = v;
    this.here.state = keep;
    return keep;
  }

  openPopup(name: string): Result { this.popups.push(name); return { did: moveKind(this.R, "popup", this.device) }; }
  closePopup(): Result { const p = this.popups.pop(); return p === undefined ? { did: "none" } : { did: "close_popup", popup: p }; }

  back(screen: string | null = null, dirty = false, confirmed = false): Result {
    if (this.popups.length) return this.closePopup();
    if (!confirmed) { const ask = leaveCheck(this.R, screen, dirty); if (ask) return { did: "ask", ...ask }; }
    if (this.index > 0) { this.index -= 1; return { did: "back", to: this.here.address, state: { ...this.here.state } }; }
    if (this.outside && this.parent !== null) {
      this.entries.unshift({ address: this.parent, kind: "page", flow: null, state: {} });
      this.outside = false; this.parent = null;
      this.seen(this.entries[0]!.address, "page");
      return { did: "up", to: this.here.address, state: {} };
    }
    return { did: "none" };
  }

  forward(): Result {
    if (!this.canForward()) return { did: "none" };
    this.index += 1;
    return { did: "forward", to: this.here.address, state: { ...this.here.state } };
  }

  /** Where a finished flow's steps start (the entries complete() takes away). */
  flowStart(flow: string): number {
    const i = this.entries.slice(0, this.index + 1).findIndex((e) => e.flow === flow);
    return i < 0 ? this.index + 1 : i;
  }

  complete(flow: string, address: string): Result {
    if (!this.R.done_replaces.includes(flow)) throw new Error(`${flow} is not a flow that replaces its steps`);
    this.entries.splice(this.flowStart(flow));
    this.entries.push({ address, kind: "page", flow: null, state: {} });
    this.index = this.entries.length - 1;
    this.popups = [];
    this.seen(address, "page");
    return { did: "done", to: address, removed_steps: true };
  }

  clear(reason: string, landing: string): Result {
    if (!this.R.clear_on.includes(reason)) throw new Error(`unknown reason ${reason}`);
    this.entries = [{ address: landing, kind: "page", flow: null, state: {} }];
    this.index = 0; this.popups = []; this.outside = false; this.parent = null;
    if (this.R.recent.cleared_on.includes(reason) || this.shared) this.recentList = [];
    return { did: "cleared", to: landing };
  }
}

export interface Step { op: string; [k: string]: unknown }
/** Run a scripted case of the shared vectors. */
export function runScript(R: HistoryRules, script: { start: Start; steps: Step[] }) {
  const h = new Trail(R, script.start);
  return script.steps.map((s) => {
    let r: Result;
    switch (s.op) {
      case "move": r = h.move(s.kind as string, s.address as string, s.state as ViewState | undefined, s.flow as string | undefined); break;
      case "save": r = { did: "saved", kept: h.saveState(s.state as ViewState) }; break;
      case "popup": r = h.openPopup(s.name as string); break;
      case "back": r = h.back((s.screen as string) ?? null, (s.dirty as boolean) ?? false, (s.confirmed as boolean) ?? false); break;
      case "forward": r = h.forward(); break;
      case "complete": r = h.complete(s.flow as string, s.address as string); break;
      case "arrive": r = h.arrive(s.behind as string[]); break;
      case "clear": r = h.clear(s.reason as string, s.landing as string); break;
      default: throw new Error(s.op);
    }
    return { result: r, ...h.snapshot(), can_back: h.canBack(), can_forward: h.canForward(), back_to: h.backTo() };
  });
}

// ---- On the browser's own history ------------------------------------------------------------------------------

/** The parts of a window BrowserTrail uses (a real window, or a stand-in in tests and emulators without a browser bar). */
export interface WindowLike {
  history: { pushState(s: unknown, t: string, u?: string): void; replaceState(s: unknown, t: string, u?: string): void; go(n: number): void; readonly state: unknown };
  location: { pathname: string; search: string; hash: string };
  addEventListener(type: string, fn: (e: never) => void): void;
}
export interface Host {
  /** Draw the place at this address and put the saved view back (scroll, tab, filters, search, open parts, selection, draft, focus). */
  show(address: string, state: ViewState, how: "back" | "forward" | "up" | "go"): void;
  /** The view as it is now, kept before leaving (only the restore keys are kept). */
  view?(): ViewState;
  /** The current screen and whether it holds unsaved work, so Back can ask first. */
  leaving?(): { screen: string | null; dirty: boolean };
  /** Ask the person (Leave without saving? or a focus screen mid-way); answers one of the choices. */
  ask?(q: Ask): Promise<string>;
  /** Close the top pop-up, sheet, menu or drawer. */
  closePopup?(name: string): void;
}
interface Mark { lo: number; gen: number; popup?: string }

/** Runs a Trail on the browser's history: one entry per place, replace for views, pop-ups that Back closes on phones,
 *  finished flows taken out, cleared trails that never lead back into a private page, and the keys and mouse buttons. */
export class BrowserTrail {
  readonly trail: Trail;
  private gen = 1;
  private pending: (() => void) | null = null;
  private quiet = 0;

  /** keys: listen to Alt with the arrows, Cmd with [ and ] and the mouse's own buttons. Only where there is no real browser bar
   *  (a framed emulator, an installed app, a kiosk): a real browser already does this itself. */
  constructor(readonly R: HistoryRules, readonly win: WindowLike, readonly host: Host, start: Omit<Start, "address"> & { keys?: boolean } = {}) {
    (globalThis as { __lynkTrail?: unknown }).__lynkTrail = this;   // browser checks read probe() (tests/test_history_walk.py)
    const address = win.location.pathname + win.location.search + win.location.hash;
    this.trail = new Trail(R, { ...start, address });
    if (this.trail.outside && this.trail.parent !== null) {   // came from outside: build the path behind the page
      const parent = this.trail.parent;
      this.trail.back();
      win.history.replaceState(this.mark(), "", parent);
      this.trail.forward();
      win.history.pushState(this.mark(), "", address);
    } else win.history.replaceState(this.mark(), "", address);
    win.addEventListener("popstate", ((e: { state: unknown }) => this.onPop(e.state as Mark | null)) as (e: never) => void);
    if (start.keys) this.listenKeys();
  }

  private listenKeys(): void {
    const R = this.R, win = this.win;
    win.addEventListener("keydown", ((e: KeyboardEvent) => {
      const way = keyAction(R, { key: e.key === "[" ? "BracketLeft" : e.key === "]" ? "BracketRight" : e.key, alt: e.altKey, meta: e.metaKey, ctrl: e.ctrlKey });
      if (way && !(e.target as HTMLElement | null)?.closest?.("input,textarea,[contenteditable]")) { e.preventDefault?.(); way === "back" ? this.back() : this.forward(); }
    }) as (e: never) => void);
    win.addEventListener("mouseup", ((e: MouseEvent) => {
      const way = keyAction(R, { button: e.button });
      if (way) { e.preventDefault?.(); way === "back" ? this.back() : this.forward(); }
    }) as (e: never) => void);
  }

  /** For checks: where the trail is. */
  probe(): { here: string; shown: string; index: number; entries: string[]; canBack: boolean; canForward: boolean } {
    const t = this.trail;
    return { here: t.here.address, shown: t.here.address, index: t.index, entries: t.entries.map((e) => e.address), canBack: t.canBack(), canForward: t.canForward() };
  }

  private mark(popup?: string): Mark { const lo = this.trail.dropped + this.trail.index; return popup ? { lo, gen: this.gen, popup } : { lo, gen: this.gen }; }
  private keepView(): void { if (this.host.view) this.trail.saveState(this.host.view()); }

  /** Go somewhere inside the app. Refuses an address that would hold a secret. */
  go(kind: string, address: string, state?: ViewState, flow?: string): Result {
    this.keepView();
    const popupStep = this.trail.popups.length > 0 && moveKind(this.R, "popup", this.trail.device) === "push";
    const r = this.trail.move(kind, address, state, flow);
    if (r.did === "push" && popupStep) this.win.history.replaceState(this.mark(), "", address);   // a link in an open menu: the menu's step becomes the page
    else if (r.did === "push") this.win.history.pushState(this.mark(), "", address);
    else if (r.did === "replace") this.win.history.replaceState(this.mark(), "", address);
    return r;
  }

  openPopup(name: string): Result {
    const r = this.trail.openPopup(name);
    if (r.did === "push") this.win.history.pushState(this.mark(name), "", this.trail.here.address);
    return r;
  }
  /** The pop-up was closed by its own button: take its step out so Back is never wasted. */
  closedPopup(): void {
    const top = this.trail.popups[this.trail.popups.length - 1];
    if (top === undefined) return;
    this.trail.closePopup();
    if (moveKind(this.R, "popup", this.trail.device) === "push") { this.quiet += 1; this.win.history.go(-1); }
  }

  back(): void { this.win.history.go(-1); }
  forward(): void { this.win.history.go(1); }

  /** A payment, refund, vote, signature or sign-up is done: its steps leave the browser's history too. */
  complete(flow: string, address: string): Result {
    const steps = this.trail.index - this.trail.flowStart(flow);
    const r = this.trail.complete(flow, address);
    const land = () => this.win.history.replaceState(this.mark(), "", address);
    if (steps > 0) { this.pending = land; this.quiet += 1; this.win.history.go(-steps); } else if (steps === 0) land();
    else this.win.history.pushState(this.mark(), "", address);
    return r;
  }

  /** The path behind a page opened from outside, in the browser's history too: the start page first, this page last. */
  arrive(behind: readonly string[]): Result {
    const r = this.trail.arrive(behind), last = this.trail.index;
    if (r.did !== "arrived") return r;
    this.gen += 1;
    this.trail.entries.forEach((e, i) => { this.trail.index = i; if (i) this.win.history.pushState(this.mark(), "", e.address); else this.win.history.replaceState(this.mark(), "", e.address); });
    this.trail.index = last;
    return r;
  }

  /** Sign-out, Lock everything, a staff Lock, the end of a visit: nothing behind leads back into what was shown. */
  clear(reason: string, landing: string): Result {
    const r = this.trail.clear(reason, landing);
    this.gen += 1;
    this.win.history.replaceState(this.mark(), "", landing);
    return r;
  }

  private onPop(m: Mark | null): void {
    if (this.pending) { const p = this.pending; this.pending = null; this.quiet = Math.max(0, this.quiet - 1); p(); return; }
    if (this.quiet > 0) { this.quiet -= 1; return; }
    if (!m || m.gen !== this.gen) {   // an entry from before a sign-out or Lock: never shown again
      this.win.history.replaceState(this.mark(), "", this.trail.here.address);
      this.host.show(this.trail.here.address, { ...this.trail.here.state }, "go");
      return;
    }
    const t = this.trail;
    m = { ...m, lo: Math.max(0, m.lo - t.dropped) };   // the mark's place in the trail as it is kept now (older entries left at max_entries)
    if (t.popups.length && m.lo === t.index && !m.popup) {   // Back closed the top pop-up
      const r = t.closePopup(); this.host.closePopup?.(r.popup as string); return;
    }
    if (m.lo < t.index) {
      const leave = this.host.leaving?.() ?? { screen: null, dirty: false };
      const ask = leaveCheck(this.R, leave.screen, leave.dirty);
      if (ask && this.host.ask) {
        this.quiet += 1; this.win.history.go(t.index - m.lo);   // stay put while the person decides
        void this.host.ask(ask).then((choice) => {
          if (choice === "leave" || choice === "save_draft") { this.keepView(); this.quiet += 1; this.win.history.go(m.lo - t.index); this.step(m.lo, "back"); }
        });
        return;
      }
      this.keepView(); this.step(m.lo, "back");
    } else if (m.lo > t.index) { this.keepView(); this.step(m.lo, "forward"); }
  }

  private step(to: number, how: "back" | "forward"): void {
    const t = this.trail;
    t.popups = [];
    t.index = Math.max(0, Math.min(to, t.entries.length - 1));
    this.host.show(t.here.address, { ...t.here.state }, how);
  }
}

/** A browser history kept in memory: for a framed emulator, whose browser bar is drawn inside the page and must not
 *  move the page that holds it. Behaves like the browser's: pushState drops the forward trail, go() fires popstate. */
export class MemoryWindow implements WindowLike {
  private list: { s: unknown; u: string }[];
  private at = 0;
  private on: Record<string, ((e: never) => void)[]> = {};
  constructor(address: string) { this.list = [{ s: null, u: address }]; }
  private get cur() { return this.list[this.at]!; }
  private split(): [string, string, string] {
    const u = this.cur.u, h = u.indexOf("#"), noH = h >= 0 ? u.slice(0, h) : u, q = noH.indexOf("?");
    return [q >= 0 ? noH.slice(0, q) : noH, q >= 0 ? noH.slice(q) : "", h >= 0 ? u.slice(h) : ""];
  }
  readonly history = {
    pushState: (s: unknown, _t: string, u?: string) => { this.list.splice(this.at + 1); this.list.push({ s, u: u ?? this.cur.u }); this.at += 1; },
    replaceState: (s: unknown, _t: string, u?: string) => { this.list[this.at] = { s, u: u ?? this.cur.u }; },
    go: (n: number) => {
      const to = this.at + n;
      if (n === 0 || to < 0 || to >= this.list.length) return;
      this.at = to;
      const state = this.cur.s;
      queueMicrotask(() => (this.on["popstate"] ?? []).forEach((f) => (f as (e: { state: unknown }) => void)({ state })));
    },
    get state(): unknown { return null; },
  };
  get location() { const [pathname, search, hash] = this.split(); return { pathname, search, hash }; }
  canGo(n: number): boolean { const to = this.at + n; return to >= 0 && to < this.list.length; }
  addEventListener(type: string, fn: (e: never) => void): void {
    if (type === "popstate") (this.on[type] ??= []).push(fn);
    else (globalThis as { document?: Document }).document?.addEventListener(type, fn as unknown as EventListener);   // keys and mouse buttons inside the page
  }
}

/** The real browser's history for a page that is one file (the full-screen website): the address lives after the #,
 *  so reloading, sharing the link and the browser's own Back and Forward land on the same place. */
export class HashWindow implements WindowLike {
  constructor(readonly win: Window) {}
  private wrap = (u?: string) => (u === undefined ? undefined : "#" + u);
  readonly history = {
    pushState: (s: unknown, t: string, u?: string) => this.win.history.pushState(s, t, this.wrap(u)),
    replaceState: (s: unknown, t: string, u?: string) => this.win.history.replaceState(s, t, this.wrap(u)),
    go: (n: number) => this.win.history.go(n),
    get state(): unknown { return null; },
  };
  get location() {
    const raw = this.win.location.hash.startsWith("#/") ? this.win.location.hash.slice(1) : "/";
    const q = raw.indexOf("?");
    return { pathname: q >= 0 ? raw.slice(0, q) : raw, search: q >= 0 ? raw.slice(q) : "", hash: "" };
  }
  addEventListener(type: string, fn: (e: never) => void): void { this.win.addEventListener(type, fn as unknown as EventListener); }
}

/** What a screen-based emulator gives ScreenTrail: where it is now, a copy of the state that makes that place, and how to put
 *  a copy back. The emulator keeps changing its own state the way it always has; ScreenTrail watches after each draw. */
export interface ScreenHost<T> {
  /** The address of the place on screen now (from the address map); "" for a place that is not a page (a lock, a splash). */
  address(): string;
  /** A copy of the state that makes this place (screen, tab, open record, overlay); never a secret, a PIN or typed codes. */
  snapshot(): T;
  /** Put a copy back and draw it. */
  restore(copy: T, how: "back" | "forward" | "up" | "go"): void;
  /** The view to keep for Back (scroll and focus); optional. */
  view?(): ViewState;
  /** Put the kept view back after restore. */
  putView?(v: ViewState): void;
  /** The flow this address belongs to (payment, sign_up, ...) so its steps leave history when done. */
  flowOf?(address: string): string | null;
  /** The pop-up, sheet or menu open now, if any; Back closes it first on phones. */
  popup?(): string | null;
  closePopup?(): void;
  leaving?(): { screen: string | null; dirty: boolean };
  ask?(q: Ask): Promise<string>;
}

/** Moves a screen-based emulator onto the shared history part (NAVIGATION UPDATE 102): call seen() at the end of every draw.
 *  A new address is a new step, the same address with another view replaces it, a finished flow takes its steps out,
 *  and Back or Forward put the earlier copy of the state back. */
export class ScreenTrail<T> {
  readonly nav: BrowserTrail;
  private copies = new Map<string, T>();
  private restoring = false;
  private lastPopup: string | null = null;
  /** Nothing real is behind yet (the trail began, or was cleared, on a lock or splash that is not a page): the first place
   *  seen becomes the start, so Back never brings the lock screen back. */
  private blank: boolean;

  readonly guard: LeaveGuard | null;
  constructor(readonly R: HistoryRules, readonly host: ScreenHost<T>, opts: { win?: WindowLike; device?: Device; keys?: boolean; guard?: LeaveGuard } = {}) {
    const start = host.address() || "/";
    this.guard = opts.guard ?? null;
    const g = this.guard;
    if (g && !host.leaving) {   // Leave without saving? on Back, from what was typed on this place (NAVIGATION UPDATE 102.5)
      host = { ...host, leaving: () => ({ screen: null, dirty: g.dirty }), ask: (q) => g.ask(q, this.nav.trail.here.address) };
      (this as { host: ScreenHost<T> }).host = host;
    }
    this.blank = !host.address();
    this.copies.set(start, host.snapshot());
    this.nav = new BrowserTrail(R, opts.win ?? new MemoryWindow(start), {
      show: (address, state, how) => this.show(address, state, how),
      // The place's scroll as last seen while the person scrolled (kept by the scroll listener below), never read again after the
      // next screen is drawn: that read would force a second layout on every move and keep the new screen's scroll (v0.210.2).
      view: () => this.lastView,
      leaving: host.leaving ? () => host.leaving!() : undefined,
      ask: host.ask ? (q) => host.ask!(q) : undefined,
      closePopup: () => { this.restoring = true; try { host.closePopup?.(); } finally { this.restoring = false; } this.lastPopup = null; },
    }, { device: opts.device ?? "phone", keys: opts.keys ?? true });
    this.nav.trail.here.flow = host.flowOf?.(start) ?? null;
    const doc = (globalThis as { document?: { addEventListener?: (k: string, f: () => void, o: unknown) => void } }).document;
    if (host.view && doc?.addEventListener) doc.addEventListener("scroll", () => { if (!this.restoring) this.lastView = host.view!(); }, { capture: true, passive: true });
    (globalThis as { __lynkTrail?: unknown }).__lynkTrail = this;   // a first screen inside a flow (sign-in) leaves history when it is done
  }

  /** The current place's view, as kept by the scroll listener; a new place starts with nothing kept. */
  private lastView: ViewState = {};
  private show(address: string, state: ViewState, how: "back" | "forward" | "up" | "go"): void {
    this.lastView = state;
    const copy = this.copies.get(address);
    if (copy === undefined) return;
    this.restoring = true;
    try { this.host.restore(structuredClone(copy), how); this.host.putView?.(state); } finally { this.restoring = false; }
    this.lastPopup = this.host.popup?.() ?? null;
    this.guard?.arrived(address);
  }

  /** For checks: where the trail is, and the place the screen shows now (they must be the same after Back or Forward). */
  probe(): { here: string; shown: string; index: number; entries: string[]; canBack: boolean; canForward: boolean } {
    const t = this.nav.trail;   // a lock before any place is not a place: it reads as the trail's start
    return { here: t.here.address, shown: this.host.address() || (this.blank ? t.here.address : ""), index: t.index, entries: t.entries.map((e) => e.address), canBack: t.canBack(), canForward: t.canForward() };
  }

  /** Call at the end of every draw. */
  seen(): void {
    if (this.restoring) return;
    const address = this.host.address();
    if (!address) return;
    const t = this.nav.trail, here = t.here.address;
    const pop = this.host.popup?.() ?? null;
    if (pop !== this.lastPopup) {
      if (pop && !this.lastPopup) this.nav.openPopup(pop);
      else if (!pop && this.lastPopup) this.nav.closedPopup();
      this.lastPopup = pop;
    }
    const flowHere = t.here.flow, flowNew = this.host.flowOf?.(address) ?? null;
    if (this.blank) { this.blank = false; this.copies.clear(); this.copies.set(address, this.host.snapshot()); this.nav.clear("next_pin", address); this.guard?.arrived(address); return; }   // the first place after a PIN starts the trail
    if (address === here) { this.copies.set(address, this.host.snapshot()); return; }
    this.guard?.moved(here, address);   // an in-app move never loses typing: it is kept as a draft and put back on return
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
  private isEnd(address: string): boolean { return !this.nav.trail.entries.slice(0, this.nav.trail.index).some((e) => e.address === address); }

  /** Where Back will go from the place being drawn, for the arrow that names it. Asked while drawing, before seen(): a place not
   *  yet in the trail has the current one behind it, and a finished flow has what came before the flow. */
  backTo(address = this.host.address()): string | null {
    const t = this.nav.trail;
    if (this.blank || !address) return null;
    if (address === t.here.address) return t.backTo();
    const flow = t.here.flow, ends = flow !== null && (this.host.flowOf?.(address) ?? null) !== flow && this.R.done_replaces.includes(flow) && this.isEnd(address);
    return ends ? (t.entries[t.flowStart(flow) - 1]?.address ?? null) : t.here.address;
  }
  /** The kept copy of a place, so its name can be read from it. */
  copyOf(address: string): T | undefined { return this.copies.get(address); }
  /** Opened from a link, an email, a notification, a QR code or a search result: each place above this one, the start first. */
  arrive(behind: readonly { address: string; copy: T }[]): Result {
    const a = this.host.address() || "/"; this.copies.set(a, this.host.snapshot());
    if (a !== this.nav.trail.here.address) this.nav.clear("next_pin", a);   // a fresh start on this page
    for (const b of behind) this.copies.set(b.address, structuredClone(b.copy));
    this.blank = false; this.lastView = {}; this.lastPopup = this.host.popup?.() ?? null;
    return this.nav.arrive(behind.map((b) => b.address));
  }
  back(): void { this.nav.back(); }
  forward(): void { this.nav.forward(); }
  canBack(): boolean { return this.nav.trail.canBack(); }
  canForward(): boolean { return this.nav.trail.canForward(); }
  /** Sign-out, Lock everything, a staff Lock, the end of a visit: nothing behind is left to go back to. */
  clear(reason: string): void { this.guard?.clear(); const a = this.host.address() || "/"; this.blank = !this.host.address(); this.copies.clear(); this.copies.set(a, this.host.snapshot()); this.nav.clear(reason, a); }
}

/** The words the leave question uses (web/pos, prefix hi_). */
export type HistoryWords = (key: string) => string;
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Leave without saving? (NAVIGATION UPDATE 102.5). Watches typing on the place on screen (catalog/navigation.v1.json
 *  history.unsaved: never searches, filters, fields already kept as a draft, or secrets). Back asks Save draft, Leave or
 *  Stay (a focus screen asks Leave or Stay); an in-app move keeps the typing as a draft so nothing is ever lost; a kept draft
 *  is typed back in when the person returns; sign-out and Lock forget every draft. */
export class LeaveGuard {
  private typed = new Map<string, string>();
  private originals = new Map<string, string>();   // what each field held before the typing, so Leave puts it back
  private kept = new Map<string, Map<string, string>>();
  private putting = false;
  constructor(readonly R: HistoryRules, readonly root: () => HTMLElement | null, readonly t: HistoryWords, doc: Document | null = typeof document === "undefined" ? null : document) {
    doc?.addEventListener("input", (e) => this.onInput(e.target as Field | null));
    doc?.addEventListener("change", (e) => this.onInput(e.target as Field | null));
    // the place's main button (a form's primary button, the save bar, or one marked data-saves) saves or sends what was typed
    doc?.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement | null)?.closest?.("button.primary, .pk-save button.primary, [data-saves]");
      const r = this.root();
      if (b && r && r.contains(b) && !b.closest(".hi-ask")) this.saved();
    }, true);
  }
  private onInput(el: Field | null): void {
    if (this.putting || !el || !("value" in el)) return;
    const r = this.root();
    if (!r || !r.contains(el) || el.closest(".hi-ask")) return;
    const kind = el.tagName === "TEXTAREA" ? "textarea" : el.tagName === "SELECT" ? "select" : (el as HTMLInputElement).type;
    const kept = !!el.closest("[data-draft],[data-filter],[data-recents],[data-sensitive],[data-unsaved=\"off\"]");
    const name = el.id || el.getAttribute("name") || "";
    if (!name || !unsavedField(this.R, name, kind, kept)) return;
    if (!this.originals.has(name)) this.originals.set(name, el.tagName === "SELECT" ? ([...(el as HTMLSelectElement).options].find((o) => o.defaultSelected)?.value ?? "") : (el as HTMLInputElement).defaultValue);
    this.typed.set(name, el.value);
  }
  get dirty(): boolean { return this.typed.size > 0; }
  /** What was typed on this place was saved or sent: nothing to ask about. Call it from the save or send handler. */
  saved(): void { this.typed.clear(); this.originals.clear(); }
  /** The person moved to another place inside the app: keep what they typed as a draft for the place they left. */
  moved(from: string, _to: string): void { if (this.typed.size) this.kept.set(from, new Map(this.typed)); this.typed.clear(); this.originals.clear(); }
  /** A place is on screen again: type its kept draft back in, through the page's own input handlers. */
  arrived(address: string): void {
    this.typed.clear(); this.originals.clear();
    const d = this.kept.get(address), r = this.root();
    if (!d || !r) return;
    this.putting = true;
    try {
      for (const [id, v] of d) {
        const el = r.querySelector<Field>(`[id="${id.replace(/"/g, "")}"], [name="${id.replace(/"/g, "")}"]`);
        if (!el) continue;
        if (!this.originals.has(id)) this.originals.set(id, el.tagName === "SELECT" ? ([...(el as HTMLSelectElement).options].find((o) => o.defaultSelected)?.value ?? "") : (el as HTMLInputElement).defaultValue);
        if (el.value !== v) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }
        this.typed.set(id, v);   // still unsaved: Back asks again
      }
    } finally { this.putting = false; }
  }
  clear(): void { this.typed.clear(); this.originals.clear(); this.kept.clear(); }
  /** Leave: put every typed field back as it was, through the page's own input handlers, so nothing typed stays behind. */
  private undo(): void {
    const r = this.root();
    this.putting = true;
    try {
      for (const [id, was] of this.originals) {
        const el = r?.querySelector<Field>(`[id="${id.replace(/"/g, "")}"], [name="${id.replace(/"/g, "")}"]`);
        if (el && el.value !== was) { el.value = was; el.dispatchEvent(new Event("input", { bubbles: true })); }
      }
    } finally { this.putting = false; }
    this.typed.clear(); this.originals.clear();
  }
  /** Back asked to leave: draw the question inside the screen and answer with the person's choice. */
  ask(q: Ask, from: string): Promise<string> {
    const r = this.root();
    if (!r) return Promise.resolve("stay");
    r.querySelector(".hi-ask")?.remove();
    if (getComputedStyle(r).position === "static") r.style.position = "relative";   // the question sits inside the screen
    const focus = q.ask === "focus";
    const e = (k: string) => this.t(k).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c] as string));
    const btn = (c: string, cls: string) => `<button type="button" class="${cls}" data-hi="${c}">${e(c === "save_draft" ? "hi_save_draft" : c === "leave" ? "hi_leave" : "hi_stay")}</button>`;
    r.insertAdjacentHTML("beforeend", `<div class="hi-ask" role="alertdialog" aria-modal="true" aria-labelledby="hiAskT" aria-describedby="hiAskD"><div class="hi-box">
      <h2 id="hiAskT">${e(focus ? "hi_focus_title" : "hi_leave_title")}</h2><p id="hiAskD">${e(focus ? "hi_focus_text" : "hi_leave_text")}</p>
      <div class="hi-row">${q.choices.includes("save_draft") ? btn("save_draft", "primary") : ""}${btn("leave", focus ? "secondary danger" : "secondary")}${btn("stay", q.choices.includes("save_draft") ? "link" : "primary")}</div></div></div>`);
    const box = r.querySelector<HTMLElement>(".hi-ask")!;
    (box.querySelector<HTMLElement>('[data-hi="stay"]'))?.focus();
    return new Promise((done) => {
      const end = (choice: string) => {
        box.remove();
        if (choice === "save_draft") { this.kept.set(from, new Map(this.typed)); this.undo(); }   // kept for the return; the page itself starts clean
        else if (choice === "leave") { this.kept.delete(from); this.undo(); }
        done(choice);
      };
      box.addEventListener("click", (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-hi]"); if (b) { ev.stopPropagation(); end(b.dataset["hi"] ?? "stay"); } });
      box.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); end("stay"); } });
    });
  }
}

/** A private page (NAVIGATION UPDATE 102.5): when the browser shows it again from its back-forward cache after sign-out or
 *  Lock, it is never shown from memory: the page goes to sign-in at once. Its headers (cacheHeaders) already say no-store. */
export function wirePrivatePage(win: { addEventListener: (t: string, f: (e: { persisted?: boolean }) => void) => void; location: { replace: (to: string) => void } },
  signedIn: () => boolean, signInAddress: string): void {
  win.addEventListener("pageshow", (e) => { if (e.persisted && !signedIn()) win.location.replace(signInAddress); });
}

/** Where a device screen is: the same id and register path its panel reports; a step of one place carries ?step=<step>.
 *  null for what is not a page (the staff PIN lock, a splash). */
export interface DevicePlace { id: string; path: string; step?: string }

/** A device emulator (a till, a counter tablet, a scanner, a kiosk...) on the shared history part: its addresses come from
 *  the place its panel already reports (paths from the registers), the state keys that make a place are copied for Back,
 *  and its own Back key goes back through the trail before it goes up. Call seen() at the end of every draw and clear()
 *  on every staff Lock and at the end of each visit. */
export function deviceTrail<T extends object>(R: HistoryRules, o: {
  where: () => DevicePlace | null; state: T; keys: readonly (keyof T)[]; draw: () => void;
  flows?: Record<string, string>; flowOf?: (address: string) => string | null; scroll?: () => HTMLElement | null;
  popup?: () => string | null; closePopup?: () => void; device?: Device;
  /** A focus screen that Back never leaves half done (a payment waiting for the provider): Back by any means stays put. */
  hold?: () => boolean;
  /** Leave without saving? on Back for what was typed on a place (a LeaveGuard on the device screen). */
  guard?: LeaveGuard;
}): ScreenTrail<Partial<T>> {
  const address = (): string => {
    const w = o.where();
    if (!w) return "";
    return w.step ? `${w.path}${w.path.includes("?") ? "&" : "?"}step=${encodeURIComponent(w.step)}` : w.path;
  };
  let tr: ScreenTrail<Partial<T>> | null = null;
  tr = new ScreenTrail<Partial<T>>(R, {
    address,
    snapshot: () => Object.fromEntries(o.keys.map((k) => [k, structuredClone(o.state[k])])) as Partial<T>,
    restore: (c) => { Object.assign(o.state, c); o.draw(); },
    view: () => ({ scroll: o.scroll?.()?.scrollTop ?? 0 }),
    putView: (v) => { const el = o.scroll?.(); if (el) requestAnimationFrame(() => { el.scrollTop = typeof v["scroll"] === "number" ? v["scroll"] : 0; }); },
    flowOf: (a) => o.flowOf?.(a) ?? o.flows?.[a] ?? o.flows?.[a.split("?")[0] ?? a] ?? null,   // a whole address (with its step) first, then its path
    popup: o.popup, closePopup: o.closePopup,
    ...(o.hold ? { leaving: () => ({ screen: o.hold!() ? "payment" : null, dirty: o.guard?.dirty ?? false }),
      ask: (q: Ask) => (o.hold!() ? Promise.resolve("stay") : o.guard ? o.guard.ask(q, tr?.nav.trail.here.address ?? "") : Promise.resolve("leave")) } : {}),
  }, { device: o.device ?? "tablet", keys: true, guard: o.guard });
  return tr;
}

/** The phone's own Back gesture on an emulated phone screen: a swipe in from either side edge goes back, like the
 *  system gesture on a real phone. Always also reachable by Alt with the Left arrow and the panel's Back. */
export function wireSystemBack(el: HTMLElement, onBack: () => void): void {
  let from: { x: number; y: number; edge: boolean } | null = null;
  el.addEventListener("pointerdown", (e) => {
    const r = el.getBoundingClientRect();
    const edge = e.clientX - r.left < 18 || r.right - e.clientX < 18;
    from = edge ? { x: e.clientX, y: e.clientY, edge } : null;
  });
  el.addEventListener("pointerup", (e) => {
    if (!from) return;
    const dx = Math.abs(e.clientX - from.x), dy = Math.abs(e.clientY - from.y);
    from = null;
    if (dx > 56 && dy < 40) onBack();
  });
  el.addEventListener("pointercancel", () => { from = null; });
}

/** The browser bar's Back, Forward and Reload buttons drawn in an emulator's browser frame (ids hBack, hFwd, hReload): wires
 *  their clicks and returns update(), which greys out what cannot be done; call it after every draw. */
export function wireBrowserBar(doc: Document, ways: { back: () => void; forward: () => void; reload: () => void; canBack: () => boolean; canForward: () => boolean }): () => void {
  doc.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement | null)?.closest?.<HTMLButtonElement>("button[data-hist]");
    if (!b || b.disabled) return;
    const w = b.dataset["hist"];
    if (w === "back") ways.back(); else if (w === "forward") ways.forward(); else ways.reload();
  });
  return () => {
    const set = (id: string, on: boolean) => { const el = doc.getElementById(id) as HTMLButtonElement | null; if (el) el.disabled = !on; };
    set("hBack", ways.canBack()); set("hFwd", ways.canForward()); set("hReload", true);
  };
}
