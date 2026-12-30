/** Setting up a LynkRewards programme in full (every option on screen, piece 1; Business app and browser at /loyalty): ready examples, what
 *  gives points beside the amount, the present for joining, one reward's own terms and picture, the shop's own words, and a pause. The rules
 *  are ts/src/rewardslive.ts. Words: web/rewards (prefix rw_); acts and typing: of:rw:s:… */
import { pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import type { DataGrid } from "./datagrid.js";
import { rwEsc } from "./myrewards.js";
import { pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";
import { RW } from "./rewardslive.js";
import type { LiveRewards, RwKind, RwProgramme, RwRes, RwReward } from "./rewardslive.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
/** What this part needs of the LynkRewards desk (ts/src/rewardsview.ts). */
export interface RwsHost {
  t: Tf; say: (s: string) => string; icon: (id: string) => string; plain: (n: number) => string; amount: (x: string | undefined) => number | null; int: (x: string | undefined) => number; percent: (x: string | undefined) => number; readonly unit: number; readonly today: string; readonly role: string; readonly R: LiveRewards; f: Record<string, string>;
  btn: (act: string, word: string, cls?: string, name?: string) => string; field: (key: string, word: string, eg: string, mode?: string) => string; long: (key: string, word: string, eg: string, most: number, titled?: boolean) => string; select: (key: string, word: string, opts: readonly (readonly [string, string])[]) => string;
  part: (title: string, body: string, rule?: string) => string; said: (r: RwRes, word: string, v?: Record<string, string | number>) => boolean; grid: (id: string) => DataGrid; gridHtml: (id: string) => string; refill: () => void; redraw: () => void;
}
const RWS_KINDS: Record<RwKind, string> = { thing: "rw_k_thing", amount: "rw_k_amount", percent: "rw_k_percent" };
const RWS_LIVE: { at: RewardsSetup | null; heard: boolean } = { at: null, heard: false };

/** A ready example with its amounts in the shop's own money: `unit` is one whole step of it. */
export function rwsStarter(id: string, unit: number): RwProgramme {
  const s = structuredClone((RW.starters as unknown as Record<string, RwProgramme>)[id]!); if (s.points) s.points.every *= unit; for (const x of s.stamps ?? []) x.least *= unit;
  for (const r of s.rewards ?? []) { if (r.off) r.off *= unit; if (r.most) r.most *= unit; if (r.basket) r.basket *= unit; } return s;
}

export class RewardsSetup {
  private which = ""; private reading = ""; private pic: PfRead | null = null; private loaded = "";
  constructor(private readonly h: RwsHost) {}
  private e = rwEsc; private form(...x: string[]): string { return `<div class="acl-form">${x.join("")}</div>`; } private acts(...b: string[]): string { return `<div class="acl-acts">${b.join("")}</div>`; }
  private words = (x: string | undefined): string[] => [...new Set((x ?? "").split(/[,،、;]/).map((s) => s.trim()).filter(Boolean))];
  private put(k: string, v: string): void { this.h.f[`s-${k}`] = v; }

  /** Before the first programme: an example to start from. */
  starters(): string { const h = this.h; return h.part("rw_x_start", `${this.form(h.select("s-start0", "rw_x_start", Object.keys(RW.starters).map((k) => [k, h.t(`rw_x_${k}`)])))}${this.acts(h.btn("s:starter", "rw_x_do", "primary"))}`, "rw_x_rule"); }

  /** What is saved now, in the boxes, each time something was saved. */
  private fill(): void {
    const h = this.h, p = h.R.programme, key = JSON.stringify([p.visit, p.least, p.places, p.none, p.word, p.hello, p.start, p.terms, p.points?.stay, p.own]); if (this.loaded === key) return; this.loaded = key;
    this.put("visit", p.visit ? String(p.visit) : ""); this.put("least", p.least ? h.plain(p.least) : ""); this.put("none", (p.none ?? []).map(h.say).join(", ")); this.put("places", (p.places ?? []).map(h.say).join(", ")); this.put("word", p.word ? h.say(p.word) : ""); this.put("stay", p.points?.stay ? "stay" : "months");
    this.put("hello", p.hello?.points ? "points" : p.hello?.reward ? "reward" : "no"); this.put("hellov", p.hello?.points ? String(p.hello.points) : p.hello?.reward ? h.say(p.hello.reward) : ""); this.put("first", p.start ?? ""); this.put("terms", p.terms ?? "");
    const g = h.grid("ow"), own = Object.entries(p.own ?? {}); if (own.length) g.rows = own.map(([k, n]) => ({ name: h.say(k), give: String(n) })); else g.reset(1);
  }
  private reward(): RwReward | undefined { const l = this.h.R.programme.rewards ?? []; return l.find((x) => x.id === this.h.f["s-which"]) ?? l[0]; }
  private fillReward(r: RwReward): void {
    if (this.which === r.id) return; this.which = r.id; this.pic = null; const h = this.h; this.put("kind", r.kind ?? "thing"); this.put("off", r.off ? h.plain(r.off) : ""); this.put("bp", r.bp ? String(r.bp / 100) : ""); this.put("most", r.most ? h.plain(r.most) : "");
    this.put("about", r.about ?? ""); this.put("how", r.how ?? ""); this.put("basket", r.basket ? h.plain(r.basket) : ""); this.put("rfrom", r.from ?? ""); this.put("rto", r.to ?? ""); this.put("days", String(r.days ?? RW.rewards.voucher_days));
  }

  html(): string {
    const h = this.h, t = h.t, p = h.R.programme; rwsListen(this); this.fill(); const hello = h.f["s-hello"] ?? "no", r = this.reward();
    const earn = h.part("rw_e_earn", `${this.form(h.field("s-visit", "rw_e_visit", "5", "numeric"), h.field("s-least", "rw_e_least", h.plain(2 * h.unit)), h.select("s-stay", "rw_f_months", [["months", t("rw_e_after")], ["stay", t("rw_e_stay")]]), h.field("s-word", "rw_e_word", "rw_e_word_eg", "text"),
      h.select("s-hello", "rw_e_hello", [["no", t("rw_e_nohello")], ["points", t("rw_col_points")], ["reward", t("rw_f_reward")]]), hello === "no" ? "" : hello === "points" ? h.field("s-hellov", "rw_col_points", "50", "numeric") : h.field("s-hellov", "rw_f_reward", "rw_s_cake", "text"), h.field("s-first", "rw_f_starts", h.today, "text"), h.field("s-none", "rw_e_none", "rw_s_giftcards", "text"), h.field("s-places", "rw_e_places", "rw_s_main", "text"))}
      <h3>${this.e(t("rw_e_own"))}</h3>${h.gridHtml("ow")}${this.acts(h.btn("s:earn", "rw_save", "primary", t("rw_e_earn")))}`, "rw_e_rule");
    const about = !r ? "" : (this.fillReward(r), this.about(r));
    const terms = h.part("rw_t_terms", `${h.long("s-terms", "rw_t_terms", "rw_t_eg", RW.earn.terms_most, true)}${this.acts(h.btn("s:terms", "rw_save", "primary", t("rw_t_terms")))}`);
    const pause = h.part("rw_z_do", `${h.R.pausedOn ? `<p><strong>${this.e(t("rw_z_on"))}</strong></p>` : ""}${this.acts(h.R.pausedOn ? h.btn("s:go", "rw_z_go", "primary") : h.btn("s:pause", "rw_z_do"))}`, "rw_z_rule");
    return Object.keys(p).length ? `${earn}${about}${terms}${pause}` : "";
  }
  private about(r: RwReward): string {
    const h = this.h, t = h.t, kind = (h.f["s-kind"] ?? "thing") as RwKind, shown = this.reading ? uploadHtml(this.reading, 50, "queued", t) : this.pic?.problems.length ? pictureProblemsHtml(t, this.pic.problems, "of:rw:s:pic", "rsPic") : r.picture ? `<div class="rw-pic">${pictureHtml(r.picture, h.say(r.name), "4 / 3")}</div>` : "";
    const off = kind === "amount" ? h.field("s-off", "rw_d_off", h.plain(5 * h.unit)) : kind === "percent" ? h.field("s-bp", "rw_d_bp", "10") + h.field("s-most", "rw_d_most", h.plain(20 * h.unit)) : "";
    return h.part("rw_d_h", `${this.form(h.select("s-which", "rw_f_reward", h.R.programme.rewards!.map((x) => [x.id, h.say(x.name)])), h.select("s-kind", "rw_col_gives", RW.rewards.kinds.map((k) => [k, t(RWS_KINDS[k])])), off, h.field("s-basket", "rw_d_basket", h.plain(10 * h.unit)), h.field("s-days", "rw_d_days", "90", "numeric"), h.field("s-rfrom", "rw_f_starts", h.today, "text"), h.field("s-rto", "rw_f_ends", h.today, "text"))}${h.long("s-about", "rw_d_about", "rw_d_about_eg", RW.rewards.text_most)}${h.long("s-how", "rw_d_how", "rw_d_how_eg", RW.rewards.text_most)}
      ${pictureRulesHtml(t, "product_photo")}${shown}<div class="acl-acts"><label class="secondary bd-upload" for="rsPic">${h.icon("ui-plus")}<span>${this.e(t("cm_picture_add"))}</span></label><input class="bd-file" id="rsPic" type="file" data-rspic accept="image/png,image/jpeg,image/webp">${r.picture ? h.btn("s:nopic", "bd_remove", "secondary", h.say(r.name)) : ""}</div>${this.acts(h.btn("s:about", "rw_save", "primary", h.say(r.name)))}`, "rw_d_rule");
  }

  private set(p: RwProgramme): boolean { return this.h.said(this.h.R.setProgramme(this.h.role, p), "rw_saved"); }
  /** One reward changed; what others already hold keeps the terms of its own day. */
  private one(r: RwReward): boolean { const p = this.h.R.programme; return this.set({ ...p, rewards: p.rewards!.map((x) => (x.id === r.id ? r : x)) }); }
  act(a: string): void {
    const h = this.h, p = h.R.programme, f = (k: string): string => (h.f[`s-${k}`] ?? "").trim(), money = (k: string): number => (f(k) ? h.amount(f(k)) ?? NaN : 0), whole = (k: string): number => (f(k) ? h.int(f(k)) : 0), keep = (text: string, was: readonly (string | undefined)[]): string => was.find((x) => x !== undefined && h.say(x) === text) ?? text;
    if (a === "starter") { if (h.said(h.R.setProgramme(h.role, rwsStarter(f("start0") || "cafe", h.unit)), "rw_x_done")) { this.loaded = ""; this.which = ""; h.refill(); } return; }
    if (a === "earn") {
      const own: Record<string, number> = {}, g = h.grid("ow"), was = Object.keys(p.own ?? {}); for (const r of g.filled()) own[keep((r["name"] ?? "").trim(), was)] = h.int(r["give"]);
      const none = this.words(f("none")).map((x) => keep(x, p.none ?? [])), kind = f("hello"), v = f("hellov"), visit = whole("visit"), least = money("least"), start = f("first"), word = f("word"), { visit: _a, least: _b, own: _c, none: _d, hello: _e, start: _f, word: _g, places: _h, ...rest } = p, places = this.words(f("places")).map((x) => keep(x, p.places ?? [])), any = visit || Object.keys(own).length;
      if (kind !== "no" && !v) { h.said({ ok: false, why: "empty" }, ""); return; }
      const points = p.points ?? (any ? { every: h.unit, give: 0, months: null } : undefined), set: RwProgramme = { ...rest, ...(points ? { points: { every: points.every, give: points.give, months: points.months ?? null, ...(f("stay") === "stay" ? { stay: true } : {}) } } : {}), ...(visit ? { visit } : {}), ...(least ? { least } : {}), ...(Object.keys(own).length ? { own } : {}), ...(none.length ? { none } : {}), ...(places.length ? { places } : {}), ...(word ? { word: keep(word, [p.word]) } : {}), ...(start ? { start } : {}), ...(kind === "points" ? { hello: { points: whole("hellov") } } : kind === "reward" ? { hello: { reward: keep(v, [p.hello?.reward]) } } : {}) };
      if (this.set(set)) { this.loaded = ""; h.refill(); } return;
    }
    if (a === "terms") { const { terms: _t, ...rest } = p, x = f("terms"); if (this.set({ ...rest, ...(x ? { terms: x } : {}) })) this.loaded = ""; return; }
    if (a === "pause" || a === "go") { h.said(h.R.pause(h.role, a === "pause", h.today), a === "pause" ? "rw_z_on" : "rw_saved"); return; }
    const r = this.reward(); if (!r) return;
    if (a === "nopic") { const { picture: _p, ...rest } = r; this.one(rest); return; } if (a === "pic") { this.pic = null; return; }
    if (a === "about") {
      const kind = f("kind") as RwKind, basket = money("basket"), days = whole("days");
      const x: RwReward = { id: r.id, name: r.name, cost: r.cost, ...(r.picture ? { picture: r.picture } : {}), ...(kind === "amount" ? { kind, off: money("off") } : kind === "percent" ? { kind, bp: h.percent(f("bp")), most: money("most") } : {}), ...(basket ? { basket } : {}), ...(days && days !== RW.rewards.voucher_days ? { days } : {}), ...(f("rfrom") ? { from: f("rfrom") } : {}), ...(f("rto") ? { to: f("rto") } : {}), ...(f("about") ? { about: f("about") } : {}), ...(f("how") ? { how: f("how") } : {}) };
      if (this.one(x)) this.which = "";
    }
  }
  /** The device looks at the picture first; members see it only after the cloud looked again (services/images.py). */
  took(f: File): void { const r = this.reward(); if (!r) return; this.reading = f.name; this.h.redraw(); pfRead("product_photo", f, f.name, [], (x) => { this.reading = ""; this.pic = x; if (!x.problems.length) { this.one({ ...r, picture: x.src }); this.pic = null; } this.h.redraw(); }); }
}
function rwsListen(o: RewardsSetup): void {
  RWS_LIVE.at = o; if (RWS_LIVE.heard || typeof document === "undefined") return; RWS_LIVE.heard = true;
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; if (!i.matches?.("[data-rspic]")) return; const f = i.files?.[0]; if (f) RWS_LIVE.at?.took(f); i.value = ""; });
}
