/** The LynkSaver orbit on the website: the visitor's own set of plans, tried out before signing in. Prices, deals and steps come only
 *  from billing and the SAVER register; the set stays on the page and is sent nowhere. It is a later part of the page: the top bar
 *  keeps its place and shows still words until it is here. */
import { OrbitMotion, obPlanSays, orbitLargeHtml, orbitPanelHtml, orbitSmallHtml, type ObHost, type ObPlan, type ObView } from "./orbit.js";
import { SAVER_INCLUDES, SAVER_PLAN_DEALS, SAVER_REGISTER } from "./saver.generated.js";
import { mixAmount, mixBudget, type MixSet } from "./planmix.js";
import { svPercent, svPlans, type SvPlan } from "./saver.js";

export interface OrbitSiteProduct { family: string; name: string; tiers: readonly string[]; cents: readonly number[]; soon?: boolean }
export interface OrbitSiteLook { t: ObHost["t"]; money: (cents: number) => string; locale: string; still: boolean; yearly: boolean; decimals: number; label: (family: string) => string; start: (label: string) => string; ready: readonly { id: string; name: string; families: readonly string[] }[]; tier: (id: string) => string; mark: (family: string) => string }
const OS_START = ["lynkpos", "lynkinv", "lynkqueue", "lynkstat", "lynkmap", "lynkgate", "lynkcrm", "lynkhr"];
const OS_COLOURS = 8;
const osEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export class OrbitSite {
  held: { family: string; tier: string }[] = [];
  open = false; said = ""; budget = ""; now = ""; ready = ""; found: { n: number; pay: number; normal: number } | null = null; private year = false;
  private motion: OrbitMotion;
  constructor(private products: readonly OrbitSiteProduct[], private still: () => boolean) { this.motion = new OrbitMotion(() => this.still()); }
  private tiers(f: string): Record<string, number> { const p = this.products.find((x) => x.family === f); return Object.fromEntries((p?.tiers ?? []).map((t, i) => [t, (p!.cents[i] ?? 0) * (this.year ? 10 : 1)])); }
  private price(held = this.held): ReturnType<typeof svPlans> { return svPlans(held.map((h): SvPlan => ({ id: h.family, tier: h.tier, tiers: this.tiers(h.family) })), SAVER_REGISTER.own.plans.steps, undefined, SAVER_PLAN_DEALS, SAVER_INCLUDES); }
  private plan(L: OrbitSiteLook, f: string, tier: string): ObPlan { const i = this.products.findIndex((p) => p.family === f), p = this.products[i]!; return { id: f, name: p.name, tier: Math.max(0, Math.min(2, p.tiers.indexOf(tier) - 1)) as 0 | 1 | 2, tierName: L.tier(tier), price: this.tiers(f)[tier] ?? 0, colour: i % OS_COLOURS, mark: L.mark(f) }; }
  host(L: OrbitSiteLook): ObHost {
    this.year = L.yearly;
    const steps = SAVER_REGISTER.own.plans.steps, r = this.price(), view: ObView = { count: r.count, price: r.pay, normal: r.normal, saved: r.saved, percent: svPercent(r), next: r.next, most: steps[steps.length - 1]![1] };
    const free = OS_START.find((f) => !this.held.some((h) => h.family === f) && this.products.some((p) => p.family === f && !p.soon));
    return { t: L.t, money: L.money, steps, edit: true, still: () => this.still(),
      pct: (n) => new Intl.NumberFormat(L.locale, { style: "percent", maximumFractionDigits: 0 }).format(n / 100), num: (n) => new Intl.NumberFormat(L.locale).format(n),
      plans: () => this.held.map((h) => this.plan(L, h.family, h.tier)), view: () => view, without: (id) => this.price(this.held.filter((h) => h.family !== id)).pay,
      best: () => (free ? { ...this.plan(L, free, "plus"), adds: this.price([...this.held, { family: free, tier: "plus" }]).pay - r.pay } : null) };
  }
  small(L: OrbitSiteLook): string { return orbitSmallHtml(this.host(L), this.open); }
  panel(L: OrbitSiteLook): string { return this.open ? orbitPanelHtml(this.host(L)) : ""; }
  band(L: OrbitSiteLook): string { return orbitLargeHtml(this.host(L), { said: this.said }); }
  wire(root: ParentNode): void { this.motion.wire(root); }
  /** What a tap does: "stay" draws the page again where it is, "pricing" opens Pricing. */
  act(a: string, L: OrbitSiteLook): "stay" | "pricing" | null {
    const [k, what, id = ""] = a.split(":"); if (k !== "ob") return null;
    if (what === "panel") this.open = !this.open;
    else if (what === "close") this.open = false;
    else if (what === "try") { this.open = false; return "pricing"; }
    else if (what === "plan") this.said = obPlanSays(this.host(L), id);
    else if (what === "drop") { this.held = this.held.filter((h) => h.family !== id); this.said = ""; this.motion.light(); }
    else if (what === "tier") { this.set(id, a.split(":")[3] ?? "free"); this.said = ""; this.motion.light(); }
    else if (what === "ready") { const r = L.ready.find((x) => x.id === id); this.ready = id; this.found = null; this.held = (r?.families ?? []).filter((f) => this.sold(f)).map((family) => ({ family, tier: "plus" })); this.motion.light(); if (a.endsWith(":go")) return "pricing"; }
    else if (what === "budget") { this.budget = id ? String(Number(id)) : this.budget; const b = mixAmount(this.budget, L.decimals); this.found = null; if (b !== null) this.fit(b, L); }
    else if (what === "clear") { this.held = []; this.ready = ""; this.found = null; this.said = ""; }
    else if (what === "add") { this.set(id, "plus"); this.said = L.t("sb_added", { plan: this.products.find((p) => p.family === id)?.name ?? "" }); this.motion.light(); }
    return "stay";
  }
  private sold(f: string): boolean { return this.products.some((p) => p.family === f && p.tiers.includes("plus") && !p.soon); }
  /** The services the budget looks at: the ready set, or what is in the visitor's own set, or the usual starting services. */
  private asked(L: OrbitSiteLook): string[] { const r = L.ready.find((x) => x.id === this.ready)?.families; return [...new Set([...(r ?? []), ...this.held.map((h) => h.family), ...(r || this.held.length > 2 ? [] : OS_START)])].filter((f) => this.sold(f)).slice(0, 12); }
  private fit(b: number, L: OrbitSiteLook): void {
    this.year = L.yearly; const tiers = (f: string): { tier: string; price: number }[] => { const t = this.tiers(f); return ["plus", "pro", "max"].filter((x) => t[x]).map((x) => ({ tier: x, price: t[x]! })); };
    this.held = mixBudget(this.asked(L), tiers, b, (s: MixSet[]) => this.price(s).pay); const r = this.price(); this.found = { n: this.held.length, pay: r.pay, normal: r.normal }; this.motion.light();
  }
  /** The visitor types: nothing is drawn again under their fingers; the answer comes with the button or Enter. */
  typed(id: string, v: string): void { if (id === "obBudget") this.budget = v; else if (id === "obNow") this.now = v; }
  /** Beside a product's price: what this plan would really add to the visitor's set. */
  beside(L: OrbitSiteLook, f: string): string {
    this.year = L.yearly; if (!this.sold(f)) return ""; const has = this.held.some((h) => h.family === f), more = has ? 0 : this.price([...this.held, { family: f, tier: "plus" }]).pay - this.price().pay;
    return `<div class="ob-beside"><p>${osEsc(has ? L.t("sb_added", { plan: L.label(f) }) : this.held.length ? L.t("sb_beside", { price: L.money(more), plan: L.tier("plus") }) : L.t("sb_line"))}</p><button type="button" class="ws-ghost" data-act="ob:${has ? "drop" : "add"}:${osEsc(f)}"><span>${osEsc(has ? L.t("sb_remove", { plan: L.label(f) }) : L.t("sb_to_set"))}</span></button></div>`;
  }
  /** The mixer on Pricing: a ready set, a budget, every service with what it would really add, and the large orbit. */
  mixer(L: OrbitSiteLook, groups: readonly { id: string; name: string; families: readonly string[] }[]): string {
    this.year = L.yearly; const t = L.t, now = this.price(), chip = (act: string, on: boolean, label: string): string => `<button type="button" class="ws-chipbtn" data-act="${act}" aria-pressed="${on}">${osEsc(label)}</button>`;
    const box = (id: string, label: string, v: string): string => `<label class="ob-field" for="${id}"><span>${osEsc(label)}</span><input id="${id}" class="ws-in" inputmode="decimal" autocomplete="off" placeholder="${osEsc(new Intl.NumberFormat(L.locale).format(100))}" value="${osEsc(v)}" data-ob-in></label>`;
    const row = (f: string): string => { if (!this.sold(f)) return ""; const T = this.tiers(f), at = this.held.find((h) => h.family === f)?.tier ?? "free", without = this.held.filter((h) => h.family !== f), base = this.price(without).pay;
      return `<li class="ob-mix${at !== "free" ? " on" : ""}"><span class="ob-mname"><i class="ob-key c${this.products.findIndex((p) => p.family === f) % OS_COLOURS}" aria-hidden="true"></i><strong>${osEsc(L.label(f))}</strong></span><span class="ob-seg" role="group" aria-label="${osEsc(L.label(f))}">${["free", "plus", "pro", "max"].filter((x) => x === "free" || T[x]).map((x) => `<button type="button" data-act="ob:tier:${osEsc(f)}:${x}" aria-pressed="${at === x}"><b>${osEsc(L.tier(x))}</b><small>${x === "free" ? osEsc(L.money(0)) : osEsc(`+${L.money(this.price([...without, { family: f, tier: x }]).pay - base)}`)}</small></button>`).join("")}</span></li>`; };
    const paid = mixAmount(this.now, L.decimals), less = paid === null ? 0 : paid - now.pay;
    return `<div class="ob-mixer"><div class="ob-mside">${orbitLargeHtml(this.host(L), { said: this.said, heading: "h3" })}<p class="ob-total" role="status"><span>${osEsc(t(L.yearly ? "sb_year" : "sb_month"))}</span><strong>${osEsc(L.money(now.pay))}</strong>${now.saved > 0 ? `<s>${osEsc(L.money(now.normal))}</s>` : ""}</p>
      <p class="ws-ctas">${L.start(osEsc(t("sb_go")))}<button type="button" class="ws-ghost" data-act="ob:clear">${osEsc(t("sb_clear"))}</button></p>
      ${box("obNow", t("sb_now"), this.now)}<p role="status">${paid === null ? "" : osEsc(t(less >= 0 ? "sb_now_less" : "sb_now_more", { amount: L.money(Math.abs(less)) }))}</p></div>
    <div class="ob-mmain"><h3>${osEsc(t("sb_ready"))}</h3><div class="ws-chips" role="group" aria-label="${osEsc(t("sb_ready"))}" data-order="alpha" data-find="off" data-menu="web:ready">${L.ready.map((r) => chip(`ob:ready:${r.id}`, this.ready === r.id, r.name)).join("")}</div>
      <h3>${osEsc(t("sb_budget"))}</h3><p>${osEsc(t("sb_budget_lead"))}</p><div class="ob-budget">${box("obBudget", t(L.yearly ? "sb_year" : "sb_month"), this.budget)}<button type="button" class="ws-ghost" data-act="ob:budget">${osEsc(t("sb_find"))}</button></div><p class="ob-found" role="status">${this.found ? osEsc(this.found.n ? t("sb_found", { n: new Intl.NumberFormat(L.locale).format(this.found.n), price: L.money(this.found.pay), normal: L.money(this.found.normal) }) : t("sb_none")) : ""}</p>
      ${groups.map((g) => { const rows = g.families.map(row).join(""); return rows ? `<details class="ob-group"${g.families.some((f) => this.held.some((h) => h.family === f)) ? " open" : ""}><summary>${osEsc(g.name)}</summary><ul data-order="alpha" data-find="off" data-menu="web:mix-${osEsc(g.id)}">${rows}</ul></details>` : ""; }).join("")}</div></div>`;
  }
  set(family: string, tier: string): void { this.held = tier === "free" ? this.held.filter((h) => h.family !== family) : this.held.some((h) => h.family === family) ? this.held.map((h) => (h.family === family ? { family, tier } : h)) : [...this.held, { family, tier }]; }
}
