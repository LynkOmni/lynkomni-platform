/** LynkAssist's chat inside the apps on sample data (owner, 25 December 2026): the real screens and rules (ts/src/rianview.ts) with a
 *  sandbox where the models stand until they are switched on. The page says it is a sample; the ready answers are the real ones. A page's
 *  later part: the first screen never waits for it. */
import { rxmIsLook } from "./rianmeans.js";
import { RianView } from "./rianview.js";
import type { RhStores } from "./rianchat.js";
import type { RnHost, RnModel } from "./rianview.js";
import type { RzEntry } from "./rianfind.js";
import { rcNewMeter } from "./rianchoice.js";
import type { RcPlan } from "./rianchoice.js";
import { riDays, riDigits } from "./rian.js";
import { RIAN_DIGEST } from "./riandigest.generated.js";
import { RIAN_DRAW } from "./riandraw.generated.js";
import { RIAN_EXPLAIN } from "./rianexplain.generated.js";
import { rfRead } from "./riandocs.js";
import { ryFilm, ryIs } from "./rianfilm.js";
import { rqPassages, rqTell, rqWaits } from "./rianrecords.js";
import type { RfResult } from "./riandocs.js";
import type { RkRecords } from "./riantaskview.js";
import { rxIs, rxLook, rxMark, rxSampleMade, rxRead, rxSample } from "./rianpicture.js";
import { deliverOutput } from "./outputs.js";
import { esc } from "./shell.js";
import type { Icon, T } from "./shell.js";

/** What a page gives. ready: the ready answers in the reader's own language; run: opens a place of the page (support:chat). */
export interface RoCtx {
  t: T; icon: Icon; picture: (place: "header" | "message") => string; day: string; number: (whole: number) => string; dayText: (day: string) => string;
  lang: () => string; langName: () => string; country: () => string; online: () => boolean; redraw: () => void; run: (act: string) => void;
  ready: () => readonly { id: string; q: string; also?: string[]; a: string; source: string }[];
  /** The business's own currency and, where the page has them, its real records; the rest of the one-tap tasks then show sample records. */
  currency?: () => string; locale?: () => string; records?: () => RkRecords;
  /** The answers this business wrote and approved for its customers (LynkChat's assistant): opening hours, returns, delivery. */
  answers?: () => readonly RzEntry[];
  waits?: RnHost["waits"];
  /** What the person asked LynkAssist to remember, where the page keeps it. */
  memory?: RnHost["memory"];
  /** The owner's page for the business's own computer, on the page that runs there. */
  shop?: () => RnHost["shop"];
  me?: string; /** who is signed in now; another person starts with a chat of their own */ role?: () => string; plan?: RcPlan; trade?: () => string; canRead?: readonly string[];
}
const RO_WAIT = 350, RO_LINES: readonly [string, number, number][] = [["A-1", 6500, 120], ["B-2", 4200, 40]];
const roWait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Somebody else signs in on the same device: they see what the person before shared with the team, never that person's own chats. */
const roTeam = (s: RhStores, me: string): RhStores => { const out: RhStores = { chats: {} }; for (const k of ["shares", "helpers", "projects"]) out[k] = Object.fromEntries(Object.entries((s[k] ?? {}) as Record<string, { by: string; shared?: boolean }>).filter(([, x]) => k === "shares" || x.shared).map(([id, x]) => [id, { ...x, by: x.by === me ? "colleague" : x.by }])); return out; };
export class RianDemo {
  private made: { lang: string; role: string; view: RianView } | null = null; private readonly meter = rcNewMeter(); private readonly rules = {}; private stores: RhStores = { chats: {} };
  constructor(private readonly c: RoCtx) { if (typeof document === "undefined") return; const every = setInterval(() => { const d = new Date(); if (this.made) void this.made.view.tick(c.day, d.getHours() * 60 + d.getMinutes()); }, 20000); (every as unknown as { unref?: () => void }).unref?.(); /* a test's page may end */ }
  /** A question of the page's Ask box about a price, what is in stock or what a customer owes, from the page's own records; never from the samples. */
  asked(q: string): { q: string; a: string } | null {
    const c = this.c; if (c.waits) return rqWaits(q, c.waits(), c.t); return c.records && c.currency ? rqTell(q, c.records(), { t: c.t, money: (n, cur) => roMoney(n, cur, c.locale?.() ?? c.lang()), count: (n) => new Intl.NumberFormat(c.locale?.() ?? c.lang(), { maximumFractionDigits: 3 }).format(n), day: c.dayText, today: c.day, canRead: ["stock", "invoices", "sales", "costs"], role: c.role?.() ?? "owner" }) : null;
  }
  /** The sample papers of a hard question, in the reader's own words. */
  private papers(): string { const c = this.c; return RO_LINES.map(([name, price, count]) => `${name} · ${c.t("rn_f_price")}: ${price} · ${c.t("rn_f_quantity")}: ${count}`).join("\n"); }
  /** The sample reply, piece by piece as a model would give it. */
  private readonly say: RnModel = (p, stop) => { const c = this.c, turns = this.view.chat.turns; return (async function* () { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } await roWait(RO_WAIT); if (p.system === RIAN_DIGEST.prompt.system) { yield roPoints(p.messages[0]!.content); return; } if (p.system === RIAN_EXPLAIN.prompt.system) { yield roSides(p.messages[0]!.content); return; } const last = p.messages[p.messages.length - 1]!.content, sum = /([0-9][0-9.,]*)\s*[x\u00d7*]\s*([0-9][0-9.,]*)/i.exec(last);   // a sum the person types is worked out by the real check, so "where the figures stand" can be tried
    const asked = [...turns].reverse().find((x) => x.who === "person")?.text ?? "", own = asked && last.includes(asked) ? asked : last.slice(last.lastIndexOf("Question:\n") + 1).replace(/^uestion:\n/, ""), shaped = /^(?:#{1,4} |[-*] |\|.*\||```)/m.test(own) ? `\n\n${own}` : "";   // a list or a table the person pastes comes back drawn, so the way answers look can be tried
    for (const w of `${c.t("rn_sample_say")}${sum ? ` ${sum[1]} \u00d7 ${sum[2]} = {{${sum[1]} * ${sum[2]}}}.` : ""}${shaped}`.split(/(?<=\s)/)) { if (stop()) return; yield w; await roWait(25); } })(); };
  /** Sample records in the business's own currency, counted from today. */
  private records(): RkRecords {
    const c = this.c, t = c.t, cur = c.currency!(), one = 10 ** roPlaces(cur), at = (n: number): string => new Date(Date.parse(`${c.day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10), who = t("rn_h_name"), firm = t("rn_h_supplier"), money = (n: number, amount: number): { day: string; amount: number; currency: string } => ({ day: at(n), amount: amount * one, currency: cur });
    return {
      invoices: [{ id: "INV-1007", customer: firm, due: at(-26), left: 120 * one, currency: cur }, { id: "INV-1012", customer: firm, due: at(-5), left: 50 * one, currency: cur }, { id: "INV-1015", customer: who, due: at(-1), left: 70 * one, currency: cur }, { id: "INV-1016", customer: who, due: at(9), left: 90 * one, currency: cur }, { id: "INV-1003", customer: who, due: at(-40), left: 30 * one, currency: cur, held: "dispute" }, { id: "INV-1009", customer: firm, due: at(-12), left: 0, currency: cur, paid: at(-14) }],
      cash: [{ name: "1020", amount: 1480 * one, currency: cur }],
      bills: [{ id: "B-204", supplier: firm, due: at(-3), left: 60 * one, currency: cur }, { id: "B-211", supplier: firm, due: at(4), left: 85 * one, currency: cur }],
      items: [{ id: "a", name: "A-1", on_hand: 9000 }, { id: "b", name: "B-2", on_hand: 5000, arriving: [{ day: at(1), quantity: 2000 }] }, { id: "c", name: "C-3", on_hand: 0 }],
      sold: [["a", 10, 12, 9, 8], ["b", 8, 7, 9, 6], ["c", 4]].flatMap(([item, ...q]) => q.map((n, w) => ({ item: item as string, day: at(-6 - 7 * w), quantity: 1000 * (n as number) }))),
      sales: [money(-1, 186), money(-2, 142), money(-4, 98), money(-6, 164), money(-8, 120), money(-10, 131), money(-13, 149)], costs: [money(-3, 210), money(-9, 190)],
      bookings: [{ id: "1", day: at(1), start: 540, end: 610, with: who, state: "booked" }, { id: "2", day: at(1), start: 600, end: 660, with: who, state: "confirmed" }, { id: "3", day: at(1), start: 660, end: 700, with: firm, state: "confirmed" }],
      rents: [{ id: "1", tenant: who, due: at(-3), left: 150 * one, currency: cur }, { id: "2", tenant: firm, due: at(6), left: 90 * one, currency: cur }],
      prices: [{ id: "a", name: "A-1", currency: cur, price: 28 * one, cost: 24 * one }, { id: "b", name: "B-2", currency: cur, price: 42 * one, cost: 31 * one }, { id: "c", name: "C-3", currency: cur, price: 15 * one, cost: null }], ...c.records?.(),
    };
  }
  get view(): RianView {
    const c = this.c, lang = c.lang(), role = c.role?.() ?? "owner"; if (this.made?.lang === lang && this.made.role === role) return this.made.view; if (this.made && this.made.role !== role) this.stores = roTeam(this.stores, c.me ?? "me");   // the chats of the person before stay theirs
    const host: RnHost = {
      t: c.t, icon: c.icon, picture: c.picture, number: (p) => { const [w = "0", d = ""] = p.replace("-", "").split("."); return (p.startsWith("-") ? "−" : "") + c.number(Number(w)) + (/[1-9]/.test(d) ? `.${d}` : ""); },
      day: () => c.day, dayText: c.dayText, change: () => { const near = roNear(), top = roLog()?.scrollTop ?? 0; c.redraw(); if (view.screen !== "chat") return; if (near) roToNewest(); else roBack(top); }, me: { id: c.me ?? "me", adult: true, role, branch: "main", today: 0 }, plan: c.plan ?? "max", lang, langName: c.langName(), country: c.country(),
      get trade() { return c.trade?.() ?? "shop"; }, canRead: c.canRead ?? ["invoices", "stock", "sales", "costs", "customers", "message", "bookings", "rents", "school"], pack: c.ready().map((e) => ({ id: e.id, qs: [e.q, ...(e.also ?? [])], a: e.a, source: e.source })), business: () => c.answers?.() ?? [], own: [], stores: this.stores, meter: this.meter, rules: this.rules,
      now: () => ({ online: c.online(), off: [], flex: [lang], volt: [lang], own: {}, server: ["volt", "crux"], ceiling: { limit: null, used: 0 } }),
      models: { flex: this.say, volt: this.say, crux: async (p) => { await roWait(2 * RO_WAIT); return this.work(p.kind); } },
      records: (q, before) => (c.currency ? rqPassages(q, this.records(), { t: c.t, money: (n, cur) => roPlain(n, cur, c.locale?.() ?? lang), count: (n) => host.number(String(n)), day: (d) => roDayIn(d, c.dayText(d)), today: c.day, canRead: host.canRead, role }, before) : []), save: (name, text) => { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }, samplePhoto: rxSample, keepPicture: (name, src) => { const e = document.createElement("a"); e.href = src; e.download = name; e.click(); }, draw: async (_idea, _style, shape, stage) => { stage("making"); await roWait(2 * RO_WAIT); stage("looking"); await roWait(RO_WAIT); const [w, h] = RIAN_DRAW.shapes[shape]; return { ok: true, ...(await rxMark(rxSampleMade(w, h), c.t("rn_dr_ai"))) }; }, output: (doc, kind) => deliverOutput(doc, kind), offer: () => ({}), onDraft: () => undefined, flags: () => [], pickFile: (got) => roFile(got),
      person: () => c.run("support:chat"), help: () => c.run("support:chat"), cruxPlace: () => "lynkomni_server",
      ...(c.waits ? { waits: c.waits } : {}),
      ...(c.memory ? { memory: c.memory } : {}),
      ...(c.shop ? { shop: c.shop() } : {}),
      ...(c.currency ? { tasks: { records: () => this.records(), money: (n: number, cur: string) => roMoney(n, cur, c.locale?.() ?? lang), minor: roMinor } } : {}),
    };
    const view = new RianView(host); roView = view; view.crux.q = c.t("rn_crux_hint"); view.crux.docs = this.papers(); this.made = { lang, role, view }; return view;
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
  html(alone = false): string { return `${alone && this.view.screen === "chat" && (this.view.chat.turns.length || this.view.task) ? "" : `<p class="of-sample">${this.c.icon("ui-info")}<span>${esc(this.c.t("rn_sample"))}</span></p>`}<div class="rn-room">${this.view.html()}</div>`; }
  act(a: string): boolean {
    const top = roLog()?.scrollTop ?? 0, was = this.view.screen; if (!a.startsWith("rn:") || !this.view.act(a)) return false;
    requestAnimationFrame(() => { if (/^rn:(send|goon|edit|edask|news|task|tk:item|say|again|bigger|ai|open|pick|into|ask:wrong|ask:read|ask:acts|ask:file|dn|why|ask:into)\b/.test(a)) roToNewest(a.startsWith("rn:ask:")); else if (this.view.screen === was) { roBack(top); if (was !== "chat" && this.view.note) document.querySelector(".rn-page .rn-note")?.scrollIntoView({ block: "nearest" }); } }); return true;   // "Saved." or what is missing is never left out of sight
  }
  /** True when the page should draw again. */
  input(name: string, value: string): boolean { return name.startsWith("rn:") && this.view.input(name, value); }
}
/** The decimals of a currency, from the device's own tables. */
const roPlaces = (cur: string): number => new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 0;
/** Whole minor units as money, exact. */
/** A day as a model and its check read it: where the person's own way of writing it cannot be read for sure (04/03/2027, \u06f8 \u062f\u06cc \u06f1\u06f4\u06f0\u06f5), the plain day stands beside it. */
function roDayIn(d: string, says: string): string { const r = riDays(says); return r.length === 1 && r[0] === d ? says : `${says} (${d})`; }
/** Money as a model and its check read it: an amount of a currency with three decimals never ends like a thousand (KWD 90.00, never KWD 90.000). */
function roPlain(n: number, cur: string, locale: string): string { const d = roPlaces(cur), s = String(Math.abs(n)).padStart(d + 1, "0"); return d < 3 || !s.endsWith("0") ? roMoney(n, cur, locale) : new Intl.NumberFormat(locale, { style: "currency", currency: cur, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(`${n < 0 ? "-" : ""}${s.slice(0, -d)}.${s.slice(-d, -1)}` as unknown as number); }
function roMoney(n: number, cur: string, locale: string): string { const d = roPlaces(cur), s = String(Math.abs(n)).padStart(d + 1, "0"); return new Intl.NumberFormat(locale, { style: "currency", currency: cur }).format(`${n < 0 ? "-" : ""}${d ? `${s.slice(0, -d)}.${s.slice(-d)}` : s}` as unknown as number); }
/** A typed price in whole minor units, digits in any script; null for anything that is not one, never a rounded guess. */
function roMinor(typed: string, cur: string): number | null {
  const d = roPlaces(cur), m = /^([0-9]{1,12})(?:[.,\u066b]([0-9]{1,4}))?$/.exec(riDigits(typed).replace(/[\s\u00a0\u202f]/g, "")), part = m?.[2] ?? ""; return !m || part.length > d ? null : Number(m[1]! + part.padEnd(d, "0"));
}
/** A document from the person's own device, read here (ts/src/riandocs.ts); nothing leaves it. */
let roView: RianView | null = null;
/** A photo goes to the business's own computer; a page of samples has none, and says so. */
const roRead = async (b: Uint8Array): Promise<RfResult> => { if (!rxIs(b)) return rfRead(b); const look = await rxLook(b), f = await rxRead(b, null); return look ? { ...f, look } : { ok: false, why: "broken" }; };
/** Only the parts of a film that are looked at are read, so a long one never fills the device. */
const roOpen = async (f: File): Promise<RfResult> => (ryIs(new Uint8Array(await f.slice(0, 12).arrayBuffer())) ? ryFilm(f) : roRead(new Uint8Array(await f.arrayBuffer())));
/** A file dropped on the chat or pasted into it is read like a chosen one. */
function roTake(files: FileList | undefined, at: EventTarget | null): boolean {
  const f = files?.[0], v = roView; if (!f || !v || v.screen !== "chat" || !(at as Element | null)?.closest?.(".rn")) return false; void roOpen(f).then((r) => v.handed(f.name, r)); return true;
}
if (typeof document !== "undefined") {
  document.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files") && (e.target as Element | null)?.closest?.(".rn")) e.preventDefault(); });
  document.addEventListener("drop", (e) => { if (roTake(e.dataTransfer?.files, e.target)) e.preventDefault(); });
  document.addEventListener("paste", (e) => { if (roTake(e.clipboardData?.files, e.target)) e.preventDefault(); });
  /* What is marked in an answer can be asked about: the button shows only while something is marked. A tap that takes the mark away still counts. */
  let gone = 0; document.addEventListener("selectionchange", () => {
    const sel = document.getSelection(), at = sel?.anchorNode?.parentElement?.closest?.(".rn-col, .rn-me"), v = roView, talk = at?.closest(".rn-talk"), text = sel && !sel.isCollapsed && talk && at!.closest(".rn-talk") === sel.focusNode?.parentElement?.closest(".rn-talk") ? sel.toString() : "";
    clearTimeout(gone); if (text.trim() && v) { v.picked = text; talk!.setAttribute("data-picked", ""); } else gone = setTimeout(() => { document.querySelector(".rn-talk")?.removeAttribute("data-picked"); if (v) v.picked = ""; }, 400) as unknown as number;
  });
  document.addEventListener("keydown", (e) => {
    const room = document.querySelector<HTMLElement>(".rn-room"), v = roView, box = document.getElementById("rn-text") as HTMLTextAreaElement | null, cmd = e.ctrlKey || e.metaKey; if (!room?.offsetParent || !v || e.isComposing) return;
    const last = v.chat.turns.length - 1, press = (a: string): void => { const b = room.querySelector<HTMLElement>(`[data-act="${a}"]`); if (b?.offsetParent) b.click(); }, act = cmd && !e.shiftKey && e.key === "/" ? () => { if (v.screen !== "use") { v.act("rn:go:use"); requestAnimationFrame(() => document.querySelector(".rn-keys")?.scrollIntoView({ block: "center" })); } else v.act("rn:go:chat"); }
      : cmd && !e.shiftKey && e.key.toLowerCase() === "k" ? () => { if (!document.getElementById("rn-search-side")?.offsetParent) v.act("rn:go:history"); requestAnimationFrame(() => [...document.querySelectorAll<HTMLElement>("#rn-search, #rn-search-side")].find((x) => x.offsetParent)?.focus()); }
      : cmd && e.shiftKey && e.key.toLowerCase() === "o" ? () => v.act("rn:new") : cmd && e.shiftKey && e.code === "Semicolon" ? () => room.querySelector<HTMLElement>(".rn-acts [data-copy]")?.click() : e.shiftKey && e.key === "Escape" ? () => { v.act("rn:go:chat"); requestAnimationFrame(() => document.getElementById("rn-text")?.focus()); }
      : e.key === "Escape" && v.screen === "chat" && room.querySelector('[data-act="rn:stop"]') ? () => press("rn:stop") : e.key === "ArrowUp" && box && document.activeElement === box && !box.value && last > 0 && v.changing === null ? () => { v.act(`rn:change:${last - 1}`); requestAnimationFrame(() => { const b = document.getElementById("rn-text") as HTMLTextAreaElement | null; b?.focus(); b?.setSelectionRange(b.value.length, b.value.length); }); }
      : e.key === (box && getComputedStyle(box).direction === "rtl" ? "ArrowLeft" : "ArrowRight") && box && document.activeElement === box && !box.value && !cmd && room.querySelector(".rn-also button") ? () => { v.text = room.querySelector<HTMLElement>(".rn-also button")!.dataset["act"]!.slice(7); v.h.change(); requestAnimationFrame(() => { const b = document.getElementById("rn-text") as HTMLTextAreaElement | null; b?.focus(); b?.setSelectionRange(b.value.length, b.value.length); }); } : null;
    if (act) { e.preventDefault(); e.stopPropagation(); act(); }   // first of all, so the page's own keys do not open something as well
  }, true);
  document.addEventListener("scroll", (e) => { const l = e.target as HTMLElement; if (l.id === "rn-log") l.parentElement?.toggleAttribute("data-up", l.scrollHeight - l.scrollTop - l.clientHeight > 160); }, { capture: true, passive: true });   // the way back to the newest answer shows only when it is out of sight
}
function roFile(got: (name: string, file: RfResult) => void): void {
  const i = document.createElement("input"); i.type = "file"; i.accept = "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,.mov,.pdf,.docx,.xlsx,.txt,.md,.csv,text/plain,application/pdf";
  i.onchange = () => { const f = i.files?.[0]; if (f) void roOpen(f).then((r) => got(f.name, r)); }; i.click();
}
/** The sandbox explains nothing: it repeats both sides of each change as they stand. */
export function roSides(asked: string): string {
  const side = (x: string): string => (x.startsWith('"') ? (JSON.parse(x) as string) : "");
  return JSON.stringify({ changes: [...asked.matchAll(/^(\d+)\. first version: (.*)\n   second version: (.*)$/gm)].map((m) => ({ n: Number(m[1]), was: side(m[2]!), now: side(m[3]!) })) });
}
/** The sandbox sums up no document: it only picks the first sentence with a figure of each passage, in the document's own words. */
function roPoints(asked: string): string {
  const points = [...asked.split("\n\nWrite in ")[0]!.matchAll(/^\[(\d+)\] ([\s\S]*?)(?=^\[\d+\] |$(?![\s\S]))/gm)].flatMap((m) => { const said = m[2]!.replace(/\s+/g, " ").match(/[^.!?\u3002\u061f\u0964]*\p{N}[^!?\u3002\u061f\u0964]*?(?:[.!?\u3002\u061f\u0964](?=\s|$)|$)/u)?.[0].trim(); return said && said.length < 280 ? [{ point: said, passage: Number(m[1]), quote: said }] : []; });
  return JSON.stringify({ points: points.slice(0, RIAN_DIGEST.points_per_part) });
}
/** The page itself scrolls (web/shell/rian.css .rn-room), or the talk itself on a phone: a new reply is brought into view, unless the person has scrolled up to read. */
const roLog = (): HTMLElement | null => document.querySelector<HTMLElement>(".rn-room .rn-log, .rn-room .rn-page"), roBack = (top: number): void => { const l = roLog(); if (l) l.scrollTop = top; };
const roLast = (): HTMLElement | null => document.querySelector<HTMLElement>(".rn-room .rn-log .rn-in > :last-child");
function roNear(): boolean { const foot = document.querySelector(".rn-room .rn-foot"), last = roLast(); return !!foot && !!last && last.getBoundingClientRect().bottom - foot.getBoundingClientRect().top < 220; }
/** A reply longer than what is on screen shows from its first line; what a button opened under it (foot) shows at its end. */
function roToNewest(foot = false): void { const last = roLast(), log = document.querySelector<HTMLElement>(".rn-body .rn-log"); last?.scrollIntoView({ block: !foot && log && last.offsetHeight > log.clientHeight - 24 ? "start" : "end" }); }
/** On a computer Enter sends, and Shift with Enter starts a new line; on a phone or tablet Enter starts a new line and the button sends. */
/* A tap on a button beside the box leaves the cursor in the box: the keyboard stays, and the button does not move away under the finger. */
if (typeof document !== "undefined") document.addEventListener("mousedown", (e) => { if ((e.target as Element | null)?.closest?.(".rn-foot button, .rn-quote")) e.preventDefault(); });
if (typeof document !== "undefined") document.addEventListener("keydown", (e) => {
  const box = e.target as HTMLElement | null; if (e.key !== "Enter" || e.shiftKey || e.isComposing || box?.id !== "rn-text" || !matchMedia("(pointer: fine)").matches) return;
  const go = box.closest(".rn-foot")?.querySelector<HTMLButtonElement>('[data-act="rn:send"]'); if (go) { e.preventDefault(); if (!go.disabled) go.click(); }
});
