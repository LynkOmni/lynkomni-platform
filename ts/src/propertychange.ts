/** Changing a signed agreement in LynkProperty (section 9B; rules in catalog/property.v1.json lease and space), drawn inside the pages of
 *  ts/src/propertyview.ts: a page added to the agreement, which counts once somebody else agreed and every tenant signed it; the choices
 *  a tenant has and the days to use them; and the small steps beside a rise, a deduction, a cost and the rent on sales. */
import { PROPERTY } from "./property.generated.js";
import { letAdd, letMonths } from "./propertylive.js";
import type { LetCost, LetLease, LetRes } from "./propertylive.js";
import type { PropertyView } from "./propertyview.js";
import { pqEsc } from "./propertyview.js";

type PcKind = (typeof PROPERTY.space.options)[number];
const PC_KIND: Record<PcKind, string> = { renew: "prp_o_renew", leave: "prp_o_leave", bigger: "prp_o_bigger", first_refusal: "prp_o_first", buy: "prp_o_buy" };
const PC_WHY: Record<string, string> = { one_at_a_time: "prp_c_one", too_late: "prp_o_days", too_soon: "prp_o_days", words: "prp_c_what" };

export class PropertyChange {
  constructor(private v: PropertyView) {}
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  private said(r: LetRes): boolean { const ok = this.v.said(r), w = PC_WHY[r.why ?? ""]; if (!ok && w) this.v.note = { ok: false, text: this.t(w) }; return ok; }
  box(l: LetLease): string {
    const v = this.v, H = v.H, d = H.today(), done = (at: number): boolean => { const p = l.pages[at]!; return !!p.ok && l.tenants.every((x) => p.signed[x]); }, wait = l.pages.findIndex((_, i) => !done(i));
    const rows = l.pages.map((p, i) => [v.two(p.words, p.from), [p.rent !== null ? pqEsc(v.m(p.rent)) : "", p.to ? pqEsc(this.t("prp_last_day", { day: p.to })) : ""].filter(Boolean).join("<br>"), done(i) ? pqEsc(this.t("prp_c_counts", { day: p.from })) : !p.ok ? v.btn(`cagree:${l.id}:${i}`, "of_do_approve", "link") : l.tenants.filter((x) => !p.signed[x]).map((x) => `<button class="link" data-act="of:prp:csign:${l.id}:${i}:${pqEsc(x)}">${pqEsc(this.t("prp_signed_on_paper", { name: x }))}</button>`).join("")]);
    const mine = v.S.choices.filter((c) => c.lease === l.id), over = H.state(l) === "ended";
    const choices = mine.map((c) => [v.two(this.t(PC_KIND[c.kind]), c.unit ? `${H.unit(c.unit)!.name} · ${c.words}` : c.words), pqEsc(`${c.tell_from} – ${c.tell_to}`), c.used ? pqEsc(this.t("prp_o_used", { day: c.used })) : over ? "–" : v.btn(`oused:${c.id}`, "prp_o_took", "link")]);
    if (over && !rows.length && !choices.length) return "";
    const other = H.units.filter((u) => u.place === v.P.id && u.id !== l.unit).map((u): [string, string] => [u.id, u.name]), kinds = PROPERTY.space.options.filter((k) => other.length || (k !== "bigger" && k !== "first_refusal"));
    return `<h3>${pqEsc(this.t("prp_c_title"))}</h3><p class="note">${pqEsc(this.t("prp_c_rule"))}</p>${rows.length ? v.table(["prp_c_what", "sc_col_change", "of_col_state"], rows) : ""}
      ${over || wait >= 0 ? "" : v.form(v.field("cfrom", "acl_f_from", letAdd(H.ends(l) ?? d, 1), "numeric") + v.field("crent", "prp_c_rent", "1000.00", "decimal") + v.field("cto", "prp_c_to", letMonths(H.ends(l) ?? d, 12), "numeric") + v.field("cwords", "prp_c_what", this.t("prp_c_eg")), v.btn(`cadd:${l.id}`, "prp_c_write"))}
      <h3>${pqEsc(this.t("prp_o_title"))}</h3>${choices.length ? v.table(["prp_o_col", "prp_o_when", "of_col_state"], choices) : ""}
      ${over ? "" : v.form(v.select("okind", "prp_o_col", kinds.map((k) => [k, this.t(PC_KIND[k])])) + (other.length && ["bigger", "first_refusal"].includes(v.f["okind"] ?? "") ? v.select("ounit", "prp_home_unit", other) : "") + v.field("ofirst", "prp_o_from", letAdd(H.ends(l) ?? letMonths(d, 12), -90), "numeric") + v.field("olast", "prp_o_to", letAdd(H.ends(l) ?? letMonths(d, 12), -30), "numeric") + v.field("owords", "prp_c_what", this.t("prp_o_eg")), v.btn(`oadd:${l.id}`, "prp_o_add"))}`;
  }
  /** A cost that one tenant pays: charged to their agreement once. */
  rebillBox(): string {
    const v = this.v, H = v.H, on = v.leases().filter((l) => H.state(l) === "running"), free = H.costs.filter((c: LetCost) => c.place === v.P.id && c.ok && !c.rebill); if (!on.length || !free.length) return "";
    return `<h3>${pqEsc(this.t("prp_r_title"))}</h3>${v.form(v.select("rcost", "of_col_what", free.map((c) => [c.id, `${c.what} · ${v.m(c.amount)}`])) + v.pickLease("rlease", on) + v.field("rdue", "iv_col_due", letAdd(H.today(), 14), "numeric"), v.btn("rcharge", "prp_r_do"))}`;
  }
  act(rest: string): boolean {
    const v = this.v, H = v.H, f = v.f, w = v.who, [k = "", a = "", b = "", c = ""] = rest.split(":"), day = (x: string): string => (f[x] ?? "").trim();
    const acts: Record<string, () => void> = {
      cadd: () => { const rent = day("crent") ? v.c.minor(day("crent"), v.P.currency) ?? NaN : undefined; if (this.said(H.addPage(w, a, { from: day("cfrom"), ...(rent !== undefined ? { rent } : {}), ...(day("cto") ? { to: day("cto") } : {}), words: f["cwords"] ?? "" }))) v.clear("cfrom", "crent", "cto", "cwords"); },
      cagree: () => { this.said(H.agreePage(a, Number(b), w)); }, csign: () => { const l = H.lease(a), name = rest.split(":").slice(3).join(":") || c; this.said(H.can(w, PROPERTY.lease.set) && l?.pages[Number(b)] ? H.signPage(a, Number(b), name, H.pageHash(l, Number(b))) : { ok: false, why: "not_allowed" }); },
      oadd: () => { const kind = (f["okind"] || "renew") as PcKind; if (this.said(v.S.addChoice(w, { lease: a, kind, unit: kind === "bigger" || kind === "first_refusal" ? f["ounit"] ?? null : null, tell_from: day("ofirst"), tell_to: day("olast"), words: f["owords"] ?? "" }))) v.clear("ofirst", "olast", "owords"); },
      oused: () => { const x = v.S.choices.find((y) => y.id === a), l = x && H.lease(x.lease); this.said(H.can(w, PROPERTY.space.set) && l ? v.S.use(a, l.tenants[0]!) : { ok: false, why: "not_allowed" }); },
      risedrop: () => { this.said(H.dropRise(a, b, w)); }, dno: () => { this.said(H.noKeep(a, Number(b), w)); }, rcharge: () => { if (this.said(H.rebill(w, f["rcost"] ?? "", f["rlease"] ?? "", day("rdue")))) v.clear("rdue"); },
      tcharge: () => { this.said(v.S.chargeSales(w, a, b, letAdd(H.today(), 14))); },
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; go(); return true;
  }
}
