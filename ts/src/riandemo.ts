/** LynkAssist's chat inside the apps on sample data (owner, 25 December 2026): the real screens and rules (ts/src/rianview.ts) with a
 *  sandbox where the models stand until they are switched on. The page says it is a sample; the ready answers are the real ones. A page's
 *  later part: the first screen never waits for it. */
import { RianView } from "./rianview.js";
import type { RnHost, RnModel } from "./rianview.js";
import { rcNewMeter } from "./rianchoice.js";
import type { RcPlan } from "./rianchoice.js";
import { esc } from "./shell.js";
import type { Icon, T } from "./shell.js";

/** What a page gives. ready: the ready answers in the reader's own language; run: opens a place of the page (support:chat). */
export interface RoCtx {
  t: T; icon: Icon; picture: (place: "header" | "message") => string; day: string; number: (whole: number) => string; dayText: (day: string) => string;
  lang: () => string; langName: () => string; country: () => string; online: () => boolean; redraw: () => void; run: (act: string) => void;
  ready: () => readonly { id: string; q: string; also?: string[]; a: string; source: string }[];
  me?: string; role?: string; plan?: RcPlan; trade?: string; canRead?: readonly string[];
}
const RO_WAIT = 350, RO_LINES: readonly [string, number, number][] = [["A-1", 6500, 120], ["B-2", 4200, 40]];
const roWait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export class RianDemo {
  private made: { lang: string; view: RianView } | null = null; private readonly meter = rcNewMeter(); private readonly rules = {}; private readonly stores = { chats: {} };
  constructor(private readonly c: RoCtx) {}
  /** The sample papers of a hard question, in the reader's own words. */
  private papers(): string { const c = this.c; return RO_LINES.map(([name, price, count]) => `${name} · ${c.t("rn_f_price")}: ${price} · ${c.t("rn_f_quantity")}: ${count}`).join("\n"); }
  /** The sample reply, piece by piece as a model would give it. */
  private readonly say: RnModel = (_p, stop) => { const c = this.c; return (async function* () { await roWait(RO_WAIT); for (const w of c.t("rn_sample_say").split(/(?<=\s)/)) { if (stop()) return; yield w; await roWait(25); } })(); };
  get view(): RianView {
    const c = this.c, lang = c.lang(); if (this.made?.lang === lang) return this.made.view;
    const host: RnHost = {
      t: c.t, icon: c.icon, picture: c.picture, number: (p) => { const [w = "0", d = ""] = p.replace("-", "").split("."); return (p.startsWith("-") ? "−" : "") + c.number(Number(w)) + (/[1-9]/.test(d) ? `.${d}` : ""); },
      day: () => c.day, dayText: c.dayText, change: () => { const near = roNear(), top = roLog()?.scrollTop ?? 0; c.redraw(); if (view.screen !== "chat") return; if (near) roToNewest(); else roBack(top); }, me: { id: c.me ?? "me", adult: true, role: c.role ?? "owner", branch: "main", today: 0 }, plan: c.plan ?? "max", lang, langName: c.langName(), country: c.country(),
      trade: c.trade ?? "shop", canRead: c.canRead ?? ["invoices", "stock", "sales", "message", "bookings", "prices"], pack: c.ready().map((e) => ({ id: e.id, qs: [e.q, ...(e.also ?? [])], a: e.a, source: e.source })), business: () => [], own: [], stores: this.stores, meter: this.meter, rules: this.rules,
      now: () => ({ online: c.online(), off: [], flex: [lang], volt: [lang], own: {}, server: ["volt", "crux"], ceiling: { limit: null, used: 0 } }),
      models: { flex: this.say, volt: this.say, crux: async (p) => { await roWait(2 * RO_WAIT); return this.work(p.kind); } },
      records: () => [], offer: () => ({}), onDraft: () => undefined, flags: () => [], copy: (text) => { void navigator.clipboard?.writeText(text).catch(() => undefined); }, pickFile: (got) => roFile(got),
      person: () => c.run("support:chat"), help: () => c.run("support:chat"), cruxPlace: () => "lynkomni_server",
    };
    const view = new RianView(host); view.crux.q = c.t("rn_crux_hint"); view.crux.docs = this.papers(); this.made = { lang, view }; return view;
  }
  /** The sandbox's answer to a hard question: worked out for the sample papers only, never for anything else. */
  private work(kind: string): string {
    const v = this.view, sample = v.crux.docs === this.papers() && v.crux.q === this.c.t("rn_crux_hint"), at = (name: string): string => `F${1 + v.crux.job!.facts.findIndex((f) => f.name === name)}`, price = this.c.t("rn_f_price"), count = this.c.t("rn_f_quantity");
    if (kind === "plan") return JSON.stringify({ asks: [{ ask: v.crux.q, kind: "number" }] });
    if (!sample) return JSON.stringify(kind === "read" ? { facts: [] } : { sum: "", missing: "-" });
    if (kind === "read") return JSON.stringify({ facts: RO_LINES.flatMap(([name, p, n]) => [{ name: `${name}: ${price}`, value: String(p), passage: 1 }, { name: `${name}: ${count}`, value: String(n), passage: 1 }]) });
    return JSON.stringify({ why: "", sum: RO_LINES.map(([name]) => `${at(`${name}: ${price}`)} * ${at(`${name}: ${count}`)}`).join(" + "), unit: "", missing: "" });
  }
  /** alone: a phone gives the chat the whole screen; its sample line then leaves the room to the talk once there is one. */
  html(alone = false): string { return `${alone && this.view.screen === "chat" && this.view.chat.turns.length ? "" : `<p class="of-sample">${this.c.icon("ui-info")}<span>${esc(this.c.t("rn_sample"))}</span></p>`}<div class="rn-room">${this.view.html()}</div>`; }
  act(a: string): boolean {
    const top = roLog()?.scrollTop ?? 0, was = this.view.screen; if (!a.startsWith("rn:") || !this.view.act(a)) return false;
    requestAnimationFrame(() => { if (/^rn:(send|say|again|bigger|ai|open|pick|into|ask:wrong)\b/.test(a)) roToNewest(); else if (this.view.screen === was) roBack(top); }); return true;
  }
  /** True when the page should draw again. */
  input(name: string, value: string): boolean { return name.startsWith("rn:") && this.view.input(name, value); }
}
/** A plain text file from the person's own device; nothing leaves it here. */
function roFile(got: (name: string, text: string) => void): void {
  const i = document.createElement("input"); i.type = "file"; i.accept = ".txt,.md,.csv,text/plain";
  i.onchange = () => { const f = i.files?.[0]; if (f) void f.text().then((x) => got(f.name, x)); }; i.click();
}
/** The page itself scrolls (web/shell/rian.css .rn-room), or the talk itself on a phone: a new reply is brought into view, unless the person has scrolled up to read. */
const roLog = (): HTMLElement | null => document.querySelector<HTMLElement>(".rn-room .rn-log, .rn-room .rn-page"), roBack = (top: number): void => { const l = roLog(); if (l) l.scrollTop = top; };
const roLast = (): HTMLElement | null => document.querySelector<HTMLElement>(".rn-room .rn-log .rn-in > :last-child");
function roNear(): boolean { const foot = document.querySelector(".rn-room .rn-foot"), last = roLast(); return !!foot && !!last && last.getBoundingClientRect().bottom - foot.getBoundingClientRect().top < 220; }
/** A reply longer than what is on screen shows from its first line. */
function roToNewest(): void { const last = roLast(), log = document.querySelector<HTMLElement>(".rn-body .rn-log"); last?.scrollIntoView({ block: log && last.offsetHeight > log.clientHeight - 24 ? "start" : "end" }); }
