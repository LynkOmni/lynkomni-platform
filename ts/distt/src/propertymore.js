/** LynkProperty's other pages (build section 9B), drawn for ts/src/propertyview.ts from the same engines: repairs, upkeep with papers
 *  and meters, people who apply and viewings, shared running costs and rent on sales, an association, and the months ahead. */
import { PROPERTY } from "./property.generated.js";
import { LiveTogether } from "./propertycare.js";
import { letAdd, letDays, letMonths } from "./propertylive.js";
import { pqEsc, pqInt } from "./propertyview.js";
export const PQ_PAGES = ["prp_upkeep", "prp_apply", "prp_costs", "prp_group", "prp_ahead"];
const PQ_REPAIR = { gas: "prp_gas_smell", fire: "prp_fire", flood: "prp_water_coming_in", no_power: "prp_no_power", no_water: "prp_no_water", locked_out: "prp_locked_out", heating: "prp_heating", plumbing: "prp_plumbing", electric: "prp_electric", appliance: "prp_appliance", door_window: "prp_door_window", pest: "prp_pests", shared_area: "prp_shared_area", other: "acl_bk_other" };
const PQ_HASTE = { urgent: "of_prio_urgent", soon: "prp_soon", normal: "of_prio_normal" };
const PQ_JOB = { new: "of_stage_new", given: "prp_given_out", done: "prp_done_waiting_tenant", closed: "bu_o_closed" };
const PQ_METER = { power: "prp_power", water: "prp_water", gas: "prp_gas", heat: "prp_heating" };
const PQ_ASKS = { income: "prp_proof_income", reference: "prp_reference_from_landlord", identity: "prp_who_they_are", guarantor: "prp_guarantor", deposit: "prp_rent_deposit" };
const PQ_NOT = { asks_not_met: "prp_something_asked_missing", let_to_another: "sd_h_reassigned", withdrawn: "prp_withdrawn", partner_answer: "prp_partners_check" };
export class PropertyMore {
    v;
    g = {};
    constructor(v) {
        this.v = v;
    }
    t(k, x) { return this.v.t(k, x); }
    kindWord(k) { return this.t(PQ_REPAIR[k]); }
    meterWord(k) { return this.t(PQ_METER[k] ?? "acl_bk_other"); }
    dateWord(w) { return this.t({ ends: "prp_agreement_ends", choice: "prp_choice_ends", rise: "prp_rent_rises_2", step: "prp_rent_changes" }[w]); }
    get G() { const p = this.v.P.id; return (this.g[p] ??= new LiveTogether(this.v.H, p, () => this.v.now())); }
    units(kind) { return this.v.H.units.filter((u) => u.place === this.v.P.id && (!kind || u.kind === kind)).map((u) => [u.id, u.name]); }
    name(id) { return !id ? "–" : this.v.H.staff.find((s) => s.id === id)?.name ?? this.v.K.workers.find((w) => w.id === id)?.name ?? id; }
    draw(page) { return page === "prp_upkeep" ? this.upkeepPage() : page === "prp_apply" ? this.applyPage() : page === "prp_costs" ? this.costsPage() : page === "prp_group" ? this.groupPage() : this.aheadPage(); }
    repairsPage() {
        this.v.f["jkind"] ??= "plumbing";
        this.v.f["wkind"] ??= "plumbing";
        const v = this.v, K = v.K, here = K.jobs.filter((j) => j.place === v.P.id), late = new Set(K.late().map((x) => x.id)), order = { new: 0, given: 1, done: 2, closed: 3 }, j = here.find((x) => x.id === v.open);
        const rows = [...here].sort((a, b) => order[a.state] - order[b.state] || a.t - b.t).map((x) => [v.two(x.what, x.kind === "shared_area" && !x.unit ? this.kindWord(x.kind) : `${this.kindWord(x.kind)} · ${x.unit ? v.H.unit(x.unit).name : this.t("prp_shared_area")}`), `${pqEsc(this.t(PQ_HASTE[x.haste]))}${late.has(x.id) ? `<br><span class="note">${pqEsc(this.t("vf_n_late"))}</span>` : ""}`, pqEsc(this.t(PQ_JOB[x.state])), pqEsc(this.name(x.worker)), v.btn(`open:${x.id}`, "sc_show", "link")]);
        const who = [...v.H.staff.filter((s) => s.role === "caretaker").map((s) => [s.id, s.name]), ...K.workers.map((w) => [w.id, w.name])];
        const one = !j ? "" : v.section(j.what, `${v.facts([["prp_reported_by", this.name(j.by)], ["of_col_state", this.t(PQ_JOB[j.state])], ...(j.visit ? [["prp_visit", `${v.c.time(j.visit.from)} – ${v.c.time(j.visit.to)}`], ["prp_tenants_yes", j.visit.yes ?? this.t("sd_not_published")]] : []), ...(j.quote ? [["of_price", v.m(j.quote.amount)]] : []), ...(j.stars ? [["prp_stars", `${j.stars} / 5`]] : [])])}${j.again.map((x) => `<p class="note">${pqEsc(this.t("prp_not_fixed", { why: x.note }))}</p>`).join("")}
      ${j.state === "new" || j.state === "given" ? `${v.form(v.select("jhaste", "prp_how_urgent", ["urgent", "soon", "normal"].map((x) => [x, this.t(PQ_HASTE[x])])) + v.field("jwhy", "cs_col_reasons", this.t("prp_tenant_called_again")), v.btn(`jhaste:${j.id}`, "acl_save"))}${v.form(v.select("jwho", "of_col_who", who), v.btn(`jgive:${j.id}`, "prp_give_them", "primary"))}` : ""}
      ${j.state === "given" ? `${j.unit ? `<h3>${pqEsc(this.t("prp_time_come_in"))}</h3>${v.form(v.field("jday", "sc_f_day", letAdd(v.H.today(), 1), "numeric") + v.field("jhour", "prp_hour_0_23", "10", "numeric"), v.btn(`jvisit:${j.id}`, "prp_ask_tenant"))}` : ""}<h3>${pqEsc(this.t("of_price"))}</h3>${j.quote && !j.quote.ok ? `<div class="acl-acts">${v.btn(`jquote:${j.id}`, "prp_agree", "primary", { amount: v.m(j.quote.amount) })}</div>` : v.form(v.field("jprice", "of_col_amount", "80.00", "decimal"), v.btn(`jprice:${j.id}`, "acl_save"))}<h3>${pqEsc(this.t("of_done"))}</h3>${v.form(v.field("jnote", "prp_what_was_done", this.t("prp_new_tap")) + v.field("jcost", "prp_what_cost", "80.00", "decimal"), v.btn(`jdone:${j.id}`, "acl_save"))}` : ""}
      ${j.done?.cost && !v.H.costs.some((c) => c.what.startsWith(`${j.id}:`)) ? `<div class="acl-acts">${v.btn(`jcosts:${j.id}`, "prp_add_costs")}</div>` : ""}`);
        return `${v.top("prp_repairs")}${v.table(["of_col_problem", "prp_how_urgent", "of_col_state", "of_col_who", "of_col_action"], rows)}${one}
      ${v.section(this.t("prp_write_down_problem"), v.form(v.select("junit", "wh_col_where", [["", this.t("prp_shared_area")], ...this.units()]) + v.select("jkind", "acl_col_journal_kind", PROPERTY.upkeep.kinds.map((k) => [k, this.kindWord(k)])) + v.field("jwhat", "mk_f_wrong", this.t("prp_tap_drips")), v.btn("jadd", "acl_save", "primary")))}
      ${v.section(this.t("prp_outside_workers"), `${v.table(["crl_f_name", "prp_does", "prp_insured_until"], K.workers.map((w) => [pqEsc(w.name), pqEsc(w.does.map((x) => this.kindWord(x)).join(", ")), `${pqEsc(w.insured_to ?? "–")}${!w.insured_to || w.insured_to < v.H.today() ? `<br><span class="note">${pqEsc(this.t("prp_gets_no_work"))}</span>` : ""}`]))}${v.form(v.field("wname", "crl_f_name", "Pia") + v.select("wkind", "prp_does", PROPERTY.upkeep.kinds.map((k) => [k, this.kindWord(k)])) + v.field("wto", "prp_insured_until", letMonths(v.H.today(), 12), "numeric"), v.btn("wadd", "acl_save"))}`)}`;
    }
    upkeepPage() {
        this.v.f["ukind"] ??= "heating";
        this.v.f["mkind"] ??= "water";
        const v = this.v, K = v.K, H = v.H, P = v.P.id, left = new Map(K.papersDue(100000).map((x) => [x.id, x.left])), m = K.meters.filter((x) => x.place === P), one = m.find((x) => x.id === v.open);
        const reads = one?.reads ?? [], used = reads.length > 1 ? K.used(one.id, reads.at(-2).day, reads.at(-1).day) : null, num = (n) => String(n / 1000);
        return `${v.top("prp_upkeep")}${v.section(this.t("prp_work_comes_round"), `${v.table(["of_col_what", "bu_f_every", "bu_col_next"], K.plans.filter((x) => x.place === P).map((x) => [v.two(x.what, x.law ? this.t("prp_asked_by_law") : ""), pqEsc(this.t("fa_term_months", { n: x.months })), pqEsc(x.next)]))}<div class="acl-acts">${v.btn("bring", "prp_bring_up_what_due", "primary")}</div>${v.form(v.field("uwhat", "of_col_what", this.t("prp_boiler_service")) + v.select("ukind", "acl_col_journal_kind", PROPERTY.upkeep.kinds.map((k) => [k, this.kindWord(k)])) + v.field("umonths", "gl_f_months", "12", "numeric") + v.field("unext", "so_f_promo_from", letMonths(H.today(), 1), "numeric"), v.btn("uadd", "acl_save"))}`)}
      ${v.section(this.t("prp_papers_with_end"), `${v.table(["of_col_document", "gl_f_until", "sk_left"], K.papers.filter((x) => x.place === P && left.has(x.id)).map((x) => [v.two(x.what, x.ref), pqEsc(x.ends), pqEsc(left.get(x.id) < 0 ? this.t("ct_st_terminated") : this.t("prp_in_days", { n: left.get(x.id) }))]))}${v.form(v.field("dwhat", "of_col_document", this.t("prp_fire_safety")) + v.field("dno", "acl_f_ref", "F-204") + v.field("dends", "gl_f_until", letMonths(H.today(), 12), "numeric"), v.btn("dadd", "acl_save"))}`)}
      ${v.section(this.t("prp_meters"), `${v.table(["prp_meter", "prp_homes_units", "prp_last_reading", "of_col_action"], m.map((x) => [pqEsc(this.meterWord(x.kind)), pqEsc(x.units.map((u) => H.unit(u).name).join(", ")), x.reads.length ? v.two(num(x.reads.at(-1).value), x.reads.at(-1).day) : "–", v.btn(`open:${x.id}`, "sc_show", "link")]), [2])}${one ? `<h3>${pqEsc(this.meterWord(one.kind))}</h3>${used !== null ? `<p>${pqEsc(this.t("prp_used_since_reading_before", { n: num(used) }))}</p>` : ""}${v.form(v.field("mval", "sn_f_reading", "1204.5", "decimal"), v.btn(`mread:${one.id}`, "acl_save", "primary"))}${used ? v.form(v.field("mprice", "prp_price_one", "3.10", "decimal") + v.select("mshare", "prp_shared_by", [["area", this.t("prp_floor_area")], ["even", this.t("prp_evenly")]]), v.btn(`mbill:${one.id}`, "prp_charge_what_was_used")) : ""}` : ""}${v.form(v.select("mkind", "acl_col_journal_kind", PROPERTY.upkeep.meters.map((k) => [k, this.meterWord(k)])), v.btn("madd", "prp_add_meter_whole_place"))}`)}`;
    }
    applyPage() {
        if (!this.v.H.unit(this.v.f["aunit"] ?? ""))
            this.v.f["aunit"] = this.units().find(([u]) => this.v.H.asks[u])?.[0] ?? "";
        const v = this.v, H = v.H, day = H.today(), us = this.units(), pick = v.select("aunit", "prp_home_unit", us), u = v.f["aunit"] ?? "", asks = H.asks[u], rows = H.applied.filter((a) => a.unit === u).map((a) => { const miss = H.missing(a.id), open = a.state === "open" || !!(a.second && !a.second.by); return [v.two(a.person, a.day), pqEsc(miss.length ? this.t("prp_missing", { list: miss.map((x) => this.t(PQ_ASKS[x])).join(", ") }) : this.t("co_os_complete")), pqEsc(a.state === "taken" ? this.t("of_field_ok") : a.second && !a.second.by ? this.t("prp_asks_second_look") : a.state === "refused" ? this.t(PQ_NOT[a.reason] ?? "of_field_bad") : this.t("acl_dispute_open")), open ? `${v.btn(`atake:${a.id}`, "cm_accept", "link")} ${v.btn(`anot:${a.id}`, "prp_say_no_this_time", "link")}` : ""]; });
        const views = v.A.views.filter((x) => H.unit(x.unit).place === v.P.id).map((x) => [v.two(H.unit(x.unit).name, `${v.c.time(x.from)} – ${v.c.time(x.to)}`), pqEsc(x.person ?? this.t("prp_still_free"))]);
        return `${v.top("prp_apply")}<div class="acl-form">${pick}</div>${asks ? `<p>${pqEsc(this.t("prp_everybody_asked", { list: asks.map((x) => this.t(PQ_ASKS[x])).join(", ") || "–" }))}</p>` : ""}${v.table(["gl_col_person", "prp_what_they_gave", "of_col_state", "of_col_action"], rows)}
      ${rows.some((r) => r[3]) ? `<div class="acl-form">${v.select("areason", "prp_why_not_this_time", ["let_to_another", "asks_not_met", "partner_answer"].map((x) => [x, this.t(PQ_NOT[x])]))}</div>` : ""}
      ${v.section(this.t("prp_what_ask"), v.form(PROPERTY.applying.asks.map((x) => `<label class="of-check"><input type="checkbox" data-in="of:prp:f:ask_${x}"${v.f[`ask_${x}`] === "true" || v.f[`ask_${x}`] === "on" ? " checked" : ""}><span>${pqEsc(this.t(PQ_ASKS[x]))}</span></label>`).join(""), v.btn("asks", "acl_save")))}
      ${v.section(this.t("prp_viewings"), `${v.table(["prp_date_time", "of_col_who"], views)}${v.form(v.field("vday", "sc_f_day", letAdd(day, 2), "numeric") + v.field("vhour", "prp_hour_0_23", "17", "numeric"), v.btn("vadd", "prp_offer_time"))}`)}${v.join.advertBox()}`;
    }
    costsPage() {
        const v = this.v, H = v.H, S = v.S, shops = v.leases().filter((l) => l.kind === "business" && H.signedAll(l)), pool = S.pools.filter((p) => p.place === v.P.id).at(-1), closed = pool?.closed, x = pool ? closed ?? S.parts(pool.id, pool.lines.every((l) => l.actual !== null) ? "actual" : "budget") : null;
        const sales = S.onSales.map((o) => H.lease(o.lease)).filter((l) => H.unit(l.unit).place === v.P.id).map((l) => { const from = l.from > `${H.today().slice(0, 4)}-01-01` ? l.from : letMonths(l.from, Math.floor(letDays(l.from, H.today()) / 366) * 12), y = S.yearSales(l.id, from); return [v.two(H.unit(l.unit).name, l.tenants.join(", ")), pqEsc(v.m(y.sales)), pqEsc(v.m(y.steps[0].over)), pqEsc(v.m(y.rent))]; });
        return `${v.top("prp_costs")}${!pool ? v.section(this.t("prp_year_running_costs"), v.form(v.field("sname", "crl_f_name", this.t("prp_cleaning_guards")) + v.field("syear", "of_col_year", H.today().slice(0, 4), "numeric") + v.field("sbudget", "of_tool_budget_lines", "12000.00", "decimal"), v.btn("pool", "acl_save", "primary")))
            : v.section(`${pool.name} · ${pool.from.slice(0, 4)}`, `${v.table(["prp_tenant", "prp_days", "prp_their_part", "prp_paid_on_account", "sch_to_pay"], x.rows.map((r) => [pqEsc(v.leaseName(H.lease(r.lease))), String(r.days), pqEsc(v.m(r.due + r.paid)), pqEsc(v.m(r.paid)), pqEsc(v.m(r.due))]), [1, 2, 3, 4])}${v.facts([["of_total", v.m(x.total)], ["prp_landlord_pays", v.m(x.landlord)]])}
        ${closed?.ok ? `<p>${pqEsc(this.t("prp_this_year_closed"))}</p>` : closed ? `<div class="acl-acts">${v.btn(`pclose:${pool.id}`, "prp_agree_close_year", "primary")}</div>` : `${shops.some((l) => !S.takes.some((y) => y.lease === l.id && y.pool === pool.id)) ? v.form(v.select("jl", "prp_tenant", shops.filter((l) => !S.takes.some((y) => y.lease === l.id && y.pool === pool.id)).map((l) => [l.id, v.leaseName(l)])), v.btn(`pjoin:${pool.id}`, "prp_let_them_share_costs")) : ""}${v.form(v.field("sreal", "of_col_actual", "12600.00", "decimal"), v.btn(`preal:${pool.id}`, "acl_save"))}<div class="acl-acts">${v.btn(`pyear:${pool.id}`, "prp_work_out_year")}</div>`}`)}
      ${v.section(this.t("prp_rent_on_sales"), `${v.table(["prp_tenant", "prp_shop_sales", "prp_counts_above", "prp_rent_on_sales"], sales, [1, 2, 3])}${S.onSales.length ? v.form(v.select("tl", "prp_tenant", S.onSales.map((o) => [o.lease, v.leaseName(H.lease(o.lease))])) + v.field("tmonth", "gl_col_month", H.today().slice(0, 7), "numeric") + v.field("tsales", "prp_shop_sales", "18000.00", "decimal"), v.btn("tsales", "acl_save")) : shops.length ? v.form(v.select("tl", "prp_tenant", shops.map((l) => [l.id, v.leaseName(l)])) + v.field("tbp", "prp_percent_sales", "6", "decimal"), v.btn("tset", "acl_save")) : ""}`)}`;
    }
    groupPage() {
        const v = this.v, G = this.G, all = Object.values(G.weights).reduce((n, x) => n + x, 0), us = this.units();
        if (!all)
            return `${v.top("prp_group")}${v.section(this.t("prp_each_units_weight"), `<p class="note">${pqEsc(this.t("prp_each_unit_counts_by"))}</p><div class="acl-acts">${v.btn("weights", "prp_begin_association", "primary")}</div>`)}`;
        const mot = G.motions.map((m) => { const r = m.result, mine = Object.values(m.votes); return [v.two(m.what, `${this.t(m.kind === "special" ? "prp_special_decision" : "prp_ordinary_decision")} · ${m.closes}`), pqEsc(r ? this.t({ carried: "prp_carried", not_enough: "prp_not_enough_said_yes", no_quorum: "prp_too_few_took_part" }[r.why]) : this.t("prp_have_voted", { n: mine.length, all: us.length })), r ? "" : v.btn(`gclose:${m.id}`, "prp_count_votes", "link")]; });
        const open = G.motions.filter((m) => !m.result && !m.secret);
        return `${v.top("prp_group")}${v.table(["prp_home_unit", "prp_speaks", "cs_col_weight"], us.filter(([u]) => G.weights[u]).map(([u, n]) => [pqEsc(n), pqEsc(G.speaks[u] ?? "–"), pqEsc(v.c.share(Math.round((G.weights[u] * 10_000) / all)))]), [2])}
      ${v.section(this.t("prp_decisions"), `${v.table(["of_col_what", "of_col_state", "of_col_action"], mot)}${open.length ? v.form(v.select("gm", "pt_col_outcome", open.map((m) => [m.id, m.what])) + v.select("gu", "prp_home_unit", us.filter(([u]) => G.weights[u])) + v.select("gv", "prp_vote", [["yes", this.t("acl_yes")], ["no", this.t("acl_no")], ["none", this.t("prp_no_side_taken")]]), v.btn("gvote", "prp_write_down_this_vote")) : ""}${v.form(v.field("gwhat", "prp_what_decide", this.t("prp_paint_hall")) + v.select("gkind", "acl_col_journal_kind", [["ordinary", this.t("prp_ordinary_decision")], ["special", this.t("prp_special_decision")]]) + v.field("gday", "prp_last_day_vote", letAdd(v.H.today(), 14), "numeric"), v.btn("gadd", "acl_save"))}`)}
      ${v.section(this.t("prp_shared_budgets"), `${G.budgets.map((b) => `<h3>${pqEsc(b.name)} · ${pqEsc(v.m(b.amount))}</h3>${v.table(["prp_home_unit", "prp_their_part"], b.parts.map((x) => [pqEsc(v.H.unit(x.unit).name), pqEsc(v.m(x.amount))]), [1])}`).join("")}${v.form(v.field("bname", "crl_f_name", this.t("prp_new_roof")) + v.field("bamount", "of_col_amount", "5000.00", "decimal"), v.btn("gbudget", "acl_save"))}`)}
      ${v.section(this.t("prp_shared_spaces"), `${v.table(["prp_room_place", "prp_booked"], G.spaces.map((s) => [pqEsc(s.name), G.booked.filter((b) => b.space === s.id).map((b) => `${pqEsc(v.H.unit(b.unit).name)} · ${pqEsc(v.c.time(b.from))}`).join("<br>") || "–"]))}${v.form(v.field("hname", "crl_f_name", this.t("prp_party_room")) + v.field("hhours", "prp_longest_time_in_hours", "4", "numeric"), v.btn("gspace", "acl_save"))}`)}`;
    }
    aheadPage() {
        const v = this.v, A = v.A, H = v.H, P = v.P.id, y = H.today().slice(0, 4), b = A.budgets.find((x) => x.place === P && x.year === y), free = this.units().filter(([u]) => H.status(u) !== "let"), pick = free.length ? v.select("eunit", "prp_home_unit", free) : "", s = free.length ? A.suggest(v.f["eunit"]) : null, words = { rent: "bu_hint_prefix", repair: "fa_mk_repair", insurance: "of_acct_6120", upkeep: "fa_maintenance" };
        const offers = A.offers.filter((o) => o.place === P).map((o) => [v.two(o.person, o.words), pqEsc(v.m(o.amount)), pqEsc(this.t(o.state === "open" ? "acl_dispute_open" : o.state === "taken" ? "of_field_ok" : o.state === "back" ? "prp_withdrawn" : "of_field_bad")), o.state === "open" ? v.btn(`etake:${o.id}`, "cm_accept", "link") : ""]);
        return `${v.top("prp_ahead")}${v.section(this.t("prp_rent_from_signed_agreements"), v.table(["gl_col_month", "of_page_prp_leases", "bu_hint_prefix"], A.months(P, 6).map((x) => [pqEsc(x.month), String(x.leases), pqEsc(v.m(x.rent))]), [1, 2]))}
      ${v.section(this.t("prp_budget", { year: y }), b?.ok ? v.table(["of_col_what", "sd_visit_planned", "of_col_actual", "of_col_difference"], A.against(P, y).map((x) => [pqEsc(this.t(words[x.kind] ?? "acl_bk_other")), pqEsc(v.m(x.plan)), pqEsc(v.m(x.real)), pqEsc(v.m(x.better))]), [1, 2, 3]) : b ? `<div class="acl-acts">${v.btn("ebok", "of_do_approve", "primary")}</div>` : v.form(v.field("ebrent", "prp_rent_in_year", "54000.00", "decimal") + v.field("ebrep", "fa_mk_repair", "3000.00", "decimal") + v.field("ebins", "of_acct_6120", "500.00", "decimal"), v.btn("ebudget", "acl_save")))}
      ${free.length ? v.section(this.t("prp_rent_think_about"), `<div class="acl-form">${pick}</div>${s ? `<p>${pqEsc(this.t("prp_between_in_middle", { low: v.m(s.low), high: v.m(s.high), middle: v.m(s.middle) }))}</p><p class="note">${pqEsc(this.t("prp_estimate_from_your_own", { n: s.from }))}</p>` : `<p class="note">${pqEsc(this.t("prp_there_are_not_enough"))}</p>`}`) : ""}
      ${v.section(this.t("prp_offers_buy"), `${v.table(["gl_col_person", "of_col_amount", "of_col_state", "of_col_action"], offers, [1])}${offers.some((o) => o[3]) ? `<div class="acl-form">${v.field("eother", "prp_what_others_are_told", this.t("prp_another_offer_fitted_better"))}</div>` : ""}`)}`;
    }
    sample(d) {
        const v = this.v, { H, K, S, A } = v, day = H.today(), [a1, a2, a3, a4] = d.us;
        const w = K.addWorker("sam", { name: "Pia", does: ["plumbing", "flood"], insured_to: letMonths(day, 8), licence_to: null }).id;
        K.addWorker("sam", { name: "Gus", does: ["electric"], insured_to: letAdd(day, -12), licence_to: null });
        const now = v.now();
        K.report("Nadia", { place: d.place, unit: a1, kind: "flood", what: this.t("prp_water_under_sink"), t: now - 5 * 3600 });
        const j = K.report("Tom", { place: d.place, unit: a2, kind: "plumbing", what: this.t("prp_tap_drips"), t: now - 86_400 }).id;
        K.give(j, "sam", w);
        K.quote(j, w, 180 * d.unit);
        K.report("sam", { place: d.place, kind: "shared_area", what: this.t("prp_lamp_on_stairs"), t: now - 3600 });
        K.plan("sam", { place: d.place, kind: "heating", what: this.t("prp_boiler_service"), months: 12, first: letAdd(day, 10), law: true });
        K.paper("sam", { place: d.place, unit: null, what: this.t("prp_fire_safety"), ref: "F-204", ends: letAdd(day, 25) });
        const m = K.addMeter("sam", { place: d.place, units: [a1, a2, a3, a4], kind: "water" }).id;
        K.read(m, "sam", letAdd(day, -31), 1_100_000);
        K.read(m, "sam", day, 1_142_500);
        H.setAsks("leo", a4, ["income", "reference"]);
        H.apply("Lucy", a4, { income: "1", reference: "1" });
        H.apply("Max", a4, { income: "1" });
        const f = Math.ceil(now / 3600) * 3600;
        A.addView("leo", a4, f + 86_400, f + 87_300);
        A.takeView(A.addView("leo", a4, f + 90_000, f + 90_900).id, "Lucy");
        const y = day.slice(0, 4), p = S.addPool("bea", { place: d.place, name: this.t("prp_cleaning_guards"), from: `${y}-01-01`, to: `${y}-12-31`, lines: [{ name: "1", budget: 6000 * d.unit }] }).id;
        S.join("bea", { lease: d.shop, pool: p, share_bp: null, base: 0, cap: null, handling_bp: 0 });
        S.setOnSales("bea", { lease: d.shop, tiers: [{ over: 0, bp: 600 }], natural: true });
        const from = H.lease(d.shop).from;
        for (let i = 0; i < 5; i++)
            S.report("Zed Books", d.shop, letMonths(from, i), letAdd(letMonths(from, i + 1), -1), (21_000 + i * 1500) * d.unit);
        const G = this.G;
        G.setWeights("mia", Object.fromEntries(d.us.map((u) => [u, H.unit(u).area])), { [d.us[0]]: "Ann", [d.us[1]]: "Ann", [d.us[2]]: "Ben", [d.us[3]]: "Ben", [d.us[4]]: "Ann" });
        const q = G.propose("mia", { what: this.t("prp_paint_hall"), kind: "ordinary", closes: letAdd(day, 9), quorum_bp: 5000 }).id;
        G.vote(q, d.us[0], "Ann", true);
        G.vote(q, d.us[2], "Ben", false);
        G.addSpace("mia", this.t("prp_party_room"), 4, 2);
        G.book(G.spaces[0].id, a1, "Nadia", f + 172_800, f + 180_000);
        A.setBudget("bea", d.place, y, [{ kind: "rent", amount: 34_000 * d.unit }, { kind: "repair", amount: 3000 * d.unit }, { kind: "insurance", amount: 500 * d.unit }]);
        A.okBudget(d.place, y, "mia");
        A.offer("Vera", { place: d.place, unit: a4, amount: 98_000 * d.unit, words: "", ends: letMonths(day, 1) });
    }
    act(rest) {
        const [k = "", id = ""] = rest.split(":"), v = this.v, { H, K, S, A, f, who: w } = v, F = (x) => (f[x] ?? "").trim(), P = v.P.id, ok = (r, ...clear) => { if (v.said(r))
            v.clear(...clear); return true; }, clock = (d, h) => { const n = pqInt(h); return n >= 0 && n < 24 ? Math.floor(Date.parse(`${d}T00:00:00Z`) / 1000) + n * 3600 - v.c.offset() : NaN; };
        v.note = null;
        const bp = (x) => { const s = F(x).replace(",", "."); return /^\d{1,2}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN; };
        switch (k) {
            case "jadd": return ok(K.report(w, { place: P, ...(f["junit"] ? { unit: f["junit"] } : {}), kind: (f["jkind"] || "other"), what: F("jwhat") }), "jwhat");
            case "wadd": return ok(K.addWorker(w, { name: F("wname"), does: [(f["wkind"] || "other")], insured_to: F("wto") || null, licence_to: null }), "wname", "wto");
            case "jhaste": return ok(K.setHaste(id, w, (f["jhaste"] || "normal"), F("jwhy")), "jwhy");
            case "jgive": return ok(K.give(id, w, f["jwho"] ?? ""));
            case "jvisit": {
                const t = clock(F("jday"), F("jhour"));
                return ok(Number.isNaN(t) ? { ok: false, why: "days" } : K.visit(id, w, t, t + 7200), "jday", "jhour");
            }
            case "jprice": return ok(K.quote(id, w, v.amount("jprice")), "jprice");
            case "jquote": return ok(K.okQuote(id, w));
            case "jdone": return ok(K.finish(id, w, { note: F("jnote"), cost: F("jcost") ? v.amount("jcost") : 0 }), "jnote", "jcost");
            case "jcosts": return ok(K.toCosts(id, w));
            case "uadd": return ok(K.plan(w, { place: P, kind: (f["ukind"] || "other"), what: F("uwhat"), months: pqInt(F("umonths")), first: F("unext") }), "uwhat", "umonths", "unext");
            case "bring": {
                const n = K.bringUp(w).length;
                v.said(H.can(w, PROPERTY.upkeep.set) ? { ok: true } : { ok: false, why: "not_allowed" }, "prp_jobs_opened", { n });
                return true;
            }
            case "dadd": return ok(K.paper(w, { place: P, unit: null, what: F("dwhat"), ref: F("dno"), ends: F("dends") }), "dwhat", "dno", "dends");
            case "madd": return ok(K.addMeter(w, { place: P, units: H.units.filter((u) => u.place === P && !u.inside).map((u) => u.id), kind: (f["mkind"] || "water") }));
            case "mread": {
                const s = F("mval").replace(",", ".");
                return ok(/^\d{1,9}(\.\d{1,3})?$/.test(s) ? K.read(id, w, H.today(), Math.round(Number(s) * 1000)) : { ok: false, why: "amount" }, "mval");
            }
            case "mbill": {
                const r = K.meters.find((x) => x.id === id).reads;
                const x = K.chargeUse(id, w, { from: r.at(-2).day, to: r.at(-1).day, price: v.amount("mprice"), share: (f["mshare"] || "area"), due: letAdd(H.today(), 14) });
                if (x.ok) {
                    v.clear("mprice");
                    v.said(x, "prp_charged_bills", { amount: v.m(x.total), n: x.rows.filter((y) => y.bill).length });
                }
                else
                    v.said(x);
                return true;
            }
            case "asks": return ok(H.setAsks(w, f["aunit"] ?? "", PROPERTY.applying.asks.filter((x) => f[`ask_${x}`] === "true" || f[`ask_${x}`] === "on")));
            case "atake": return ok(H.decide(id, w, true));
            case "anot": return ok(H.decide(id, w, false, (f["areason"] || "let_to_another")));
            case "vadd": {
                const t = clock(F("vday"), F("vhour"));
                return ok(Number.isNaN(t) ? { ok: false, why: "days" } : A.addView(w, f["aunit"] || H.units.find((u) => u.place === P)?.id || "", t, t + 900), "vhour");
            }
            case "pool": {
                const y = F("syear") || H.today().slice(0, 4);
                return ok(/^\d{4}$/.test(y) ? S.addPool(w, { place: P, name: F("sname"), from: `${y}-01-01`, to: `${y}-12-31`, lines: [{ name: "1", budget: v.amount("sbudget") }] }) : { ok: false, why: "days" }, "sname", "syear", "sbudget");
            }
            case "pjoin": return ok(S.join(w, { lease: f["jl"] ?? "", pool: id, share_bp: null, base: 0, cap: null, handling_bp: 0 }));
            case "preal": return ok(F("sreal") ? S.actual(w, id, S.pools.find((p) => p.id === id).lines[0].name, v.amount("sreal")) : { ok: false, why: "amount" }, "sreal");
            case "pyear": return ok(S.prepareYear(w, id));
            case "pclose": return ok(S.closeYear(w, id, letAdd(H.today(), 14)));
            case "tset": return ok(S.setOnSales(w, { lease: f["tl"] ?? "", tiers: [{ over: 0, bp: bp("tbp") }], natural: true }), "tbp");
            case "tsales": {
                const m = F("tmonth"), a = `${m}-01`;
                return ok(/^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? S.report(w, f["tl"] ?? "", a, letAdd(letMonths(a, 1), -1), v.amount("tsales")) : { ok: false, why: "days" }, "tmonth", "tsales");
            }
            case "weights": {
                const us = H.units.filter((u) => u.place === P && !u.inside), own = H.sharesOn(v.P, H.today())[0].owner;
                return ok(this.G.setWeights(w, Object.fromEntries(us.map((u) => [u.id, u.area || 1])), Object.fromEntries(us.map((u) => [u.id, own]))));
            }
            case "gadd": return ok(this.G.propose(w, { what: F("gwhat"), kind: f["gkind"] === "special" ? "special" : "ordinary", closes: F("gday"), quorum_bp: 5000 }), "gwhat", "gday");
            case "gvote": {
                const u = f["gu"] ?? "";
                return ok(H.can(w, PROPERTY.together.set) ? this.G.vote(f["gm"] ?? "", u, this.G.speaks[u] ?? "", f["gv"] === "none" ? null : f["gv"] !== "no") : { ok: false, why: "not_allowed" });
            }
            case "gclose": return ok(this.G.close(id));
            case "gbudget": return ok(this.G.budget(w, F("bname"), v.amount("bamount")), "bname", "bamount");
            case "gspace": return ok(this.G.addSpace(w, F("hname"), pqInt(F("hhours")), 2), "hname", "hhours");
            case "ebudget": return ok(A.setBudget(w, P, H.today().slice(0, 4), [["rent", "ebrent"], ["repair", "ebrep"], ["insurance", "ebins"]].filter(([, x]) => F(x)).map(([kind, x]) => ({ kind, amount: v.c.minor(F(x), v.P.currency) ?? NaN }))), "ebrent", "ebrep", "ebins");
            case "ebok": return ok(A.okBudget(P, H.today().slice(0, 4), w));
            case "etake": return ok(A.take(id, w, F("eother")), "eother");
        }
        return false;
    }
}
