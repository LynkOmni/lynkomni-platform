/** The LynkSaver orbit on the website: the visitor's own set of plans, tried out before signing in. Prices, deals and steps come only
 *  from billing and the SAVER register; the set stays on the page and is sent nowhere. It is a later part of the page: the top bar
 *  keeps its place and shows still words until it is here. */
import { OrbitMotion, obPlanSays, orbitLargeHtml, orbitPanelHtml, orbitSmallHtml, type ObHost, type ObPlan, type ObView } from "./orbit.js";
import { SAVER_INCLUDES, SAVER_PLAN_DEALS, SAVER_REGISTER } from "./saver.generated.js";
import { svPercent, svPlans, type SvPlan } from "./saver.js";

export interface OrbitSiteProduct { family: string; name: string; tiers: readonly string[]; cents: readonly number[]; soon?: boolean }
export interface OrbitSiteLook { t: ObHost["t"]; money: (cents: number) => string; locale: string; still: boolean; tier: (id: string) => string; mark: (family: string) => string }
const OS_START = ["lynkpos", "lynkinv", "lynkqueue", "lynkstat", "lynkmap", "lynkgate", "lynkcrm", "lynkhr"];
const OS_COLOURS = 8;

export class OrbitSite {
  held: { family: string; tier: string }[] = [];
  open = false; said = "";
  private motion: OrbitMotion;
  constructor(private products: readonly OrbitSiteProduct[], private still: () => boolean) { this.motion = new OrbitMotion(() => this.still()); }
  private tiers(f: string): Record<string, number> { const p = this.products.find((x) => x.family === f); return Object.fromEntries((p?.tiers ?? []).map((t, i) => [t, p!.cents[i] ?? 0])); }
  private price(held = this.held): ReturnType<typeof svPlans> { return svPlans(held.map((h): SvPlan => ({ id: h.family, tier: h.tier, tiers: this.tiers(h.family) })), SAVER_REGISTER.own.plans.steps, undefined, SAVER_PLAN_DEALS, SAVER_INCLUDES); }
  private plan(L: OrbitSiteLook, f: string, tier: string): ObPlan { const i = this.products.findIndex((p) => p.family === f), p = this.products[i]!; return { id: f, name: p.name, tier: Math.max(0, Math.min(2, p.tiers.indexOf(tier) - 1)) as 0 | 1 | 2, tierName: L.tier(tier), price: this.tiers(f)[tier] ?? 0, colour: i % OS_COLOURS, mark: L.mark(f) }; }
  host(L: OrbitSiteLook): ObHost {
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
    else if (what === "add") { this.set(id, "plus"); this.said = L.t("sb_added", { plan: this.products.find((p) => p.family === id)?.name ?? "" }); this.motion.light(); }
    return "stay";
  }
  set(family: string, tier: string): void { this.held = tier === "free" ? this.held.filter((h) => h.family !== family) : this.held.some((h) => h.family === family) ? this.held.map((h) => (h.family === family ? { family, tier } : h)) : [...this.held, { family, tier }]; }
}
