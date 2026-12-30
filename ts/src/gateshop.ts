/** The screens of a shop's free parking and of road bills paid in parts (master blueprint 90; claude/lynkomni-options-lynkgate.md piece 6).
 *  Rules: ts/src/gateshoplive.ts and gateflowlive.ts. The shop's side and the driver's bills are drawn on a person's own phone, the car
 *  park's side inside its set-up. Acts gq:… (typing data-in gq:…) on the phone, gz:… (data-field gz_…) in set-up; words ga_z_ (web/gate). */
import { GATE_RULES } from "./gate.generated.js";
import type { GtRes, GtWay, LiveGate } from "./gatelive.js";
import type { LiveGateShops } from "./gateshoplive.js";
import type { GfBill, LiveFreeFlow } from "./gateflowlive.js";
import type { GsHost } from "./gateset.js";
import { noticeHtml } from "./errorbox.js";
import { handleFieldHtml } from "./usernames.js";

const SHR = GATE_RULES.shops, SH_TIME = 'data-order="fixed" data-why="time_size"', SH_FIX = 'data-order="fixed" data-why="most_used"';
const SH_WHY: Record<string, readonly [string, string]> = { ticket_unknown: ["ga_z_no_car", "ga_k_not_found_how"], already: ["ga_z_twice", "ga_z_twice_how"], no_hours: ["ga_z_no_hours", "ga_z_buy_first"], ticket_used: ["ga_z_gone", "ga_z_unused"], paid_already: ["ga_z_gone", "ga_z_unused"], needs_internet: ["ga_p_not_done", "fd_go_online"], name_missing: ["ga_st_need_name", "ga_need_how"], already_there: ["ga_st_p_twice", "fd_type_again"], hours_left: ["ga_z_has", "ga_z_has_how"], not_whole: ["ga_st_whole", "ga_need_how"] };

export interface ShHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; num: (n: number) => string; money: (n: number) => string; long: (hours: number) => string; clock: (s: number) => string; date: (s: number) => string;
  online: () => boolean; me: () => string; ways: () => readonly { way: string; label: string; icon: string }[]; siteName: (id: string) => string; G: () => LiveGate; K: () => LiveGateShops; /** The person's own number plate, and the roads that bill it. */ plate: () => string; F: () => LiveFreeFlow | null;
}
/** On a person's phone: the hours their shop gives, and their road bills. act returns the payment that now waits for its provider. */
export function gateShop(h: ShHost) {
  const { t, esc, num, money } = h, X: Record<string, string> = {}; let hours: number = SHR.give_hours[1], pay = "", way = "", parts = 0, done = "", bad: { at: string; word: string; how: string } | null = null;
  const off = (): string => (h.online() ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`), btn = (a: string, words: string, main = false, cloud = true, about = ""): string => `<button type="button" class="${main ? "primary" : "ghost"}" data-act="gq:${a}"${about ? ` aria-label="${esc(`${words}: ${about}`)}"` : ""}${cloud ? off() : ""}>${esc(words)}</button>`;
  const press = (a: string, words: string, on: boolean): string => `<button type="button" class="ghost" aria-pressed="${on}" data-act="gq:${a}">${esc(words)}</button>`, say = (at: string, id = ""): string => (bad?.at === at ? noticeHtml(t, { level: "error", text: t(bad.word), how: t(bad.how), ...(id ? { field: id } : {}) }) : "");
  const ok = (at: string, r: GtRes): boolean => { if (r.ok) return true; const [word, how] = SH_WHY[r.why ?? ""] ?? ["ga_p_not_done", "ga_k_failed_how"]; bad = { at, word, how }; return false; };
  /** Only the amount and the ways; it is paid when the provider says so. */
  const step = (due: number): string => `<p class="gp-due">${esc(t("ga_to_pay", { amount: money(due) }))}</p>${way ? `<p role="status">${h.icon("status-sent")} ${esc(t("waiting_partner"))}</p>` : `<p>${esc(t("ga_k_how"))}</p><div class="gp-acts gp-ways">${h.ways().map((w) => `<button type="button" class="ghost" data-act="gq:way:${w.way}"${off()}>${h.icon(w.icon)}<span>${esc(t(w.label))}</span></button>`).join("")}</div>${btn("stop", t("cancel"), false, false)}`}`;

  /** The shop where this person works, or nothing. */
  function shop(): string {
    const K = h.K(), s = K.ofPerson(h.me()); if (!s) return ""; K.tick(); const today = h.G().now() - 86_400, G = K.mine(h.me(), today).slice(0, 8), P = K.packs.filter((p) => p.on && p.site === s.site), left = Math.floor(s.left / 3_600), buying = P.find((p) => pay === p.id);
    return `<section class="gp-card" aria-labelledby="gq_s"><h3 id="gq_s">${esc(t("ga_z_mine"))}</h3><p class="sub"><bdi>${esc(s.name)}</bdi> · ${esc(h.siteName(s.site))}</p>${done ? noticeHtml(t, { level: "success", text: done }) : ""}<p class="gp-due">${esc(t("ga_z_left", { x: h.long(left) }))}</p>${s.left < SHR.low_s ? noticeHtml(t, { level: "warning", text: t("ga_z_low") }) : ""}${say("give", "gq_code")}
      <label class="gp-f" for="gq_code"><span>${esc(t("ga_z_code"))}</span><input id="gq_code" data-in="gq:code" value="${esc(X["code"] ?? "")}" placeholder="214" autocomplete="off" maxlength="20"></label>
      <div class="gp-acts" role="group" aria-label="${esc(t("ga_st_long"))}" ${SH_TIME}>${SHR.give_hours.map((n) => press(`hours:${n}`, h.long(n), hours === n)).join("")}</div>${btn("give", t("ga_z_give"), true)}
      ${G.map((x) => `<div class="gp-row"><div><strong>${esc(t("ga_ticket_is", { n: x.stay.slice(2) }))}</strong><span class="sub">${esc(h.long(x.s / 3_600))} · ${esc(h.clock(x.t))}${x.state === "taken_back" ? ` · ${esc(t("ga_z_taken"))}` : x.back >= 60 ? ` · ${esc(t("ga_z_came_back"))}` : ""}</span></div>${x.state === "given" ? btn(`back:${x.id}`, t("ga_z_take"), false, true, t("ga_ticket_is", { n: x.stay.slice(2) })) : ""}</div>`).join("")}<p class="sub">${esc(t("ga_z_unused"))}</p></section>
      ${P.length ? `<section class="gp-card" aria-labelledby="gq_b"><h3 id="gq_b">${esc(t("ga_z_buy"))}</h3>${say("buy")}${buying ? step(buying.price) : `<div class="gp-acts gp-yn" ${SH_TIME}>${P.sort((a, b) => a.hours - b.hours).map((p) => btn(`buy:${p.id}`, t("ga_z_pack", { x: h.long(p.hours), amount: money(p.price) }))).join("")}</div>`}</section>` : ""}`;
  }
  /** What this person owes for roads without gates: every bill, all at once, or in parts where the road allows it. */
  function bills(): string {
    const F = h.F(); if (!F) return ""; F.tick(); const all = F.of(h.plate()), P = F.plans.filter((p) => p.state === "open" && all.some((b) => b.plan === p.id)), inPlan = (b: GfBill): boolean => P.some((p) => p.id === b.plan), B = all.filter((b) => F.left(b.id) && !inPlan(b)), trips = F.trips();
    if (!all.length) return ""; const total = B.reduce((n, b) => n + F.left(b.id), 0), most = F.rules.parts ?? 0, fresh = B.filter((b) => !b.plan), can = most > 1 && fresh.length === B.length && total > 0, ended = all.some((b) => F.plans.some((p) => p.id === b.plan && p.state === "ended") && F.left(b.id));
    return `<section class="gp-card" aria-labelledby="gq_r"><h3 id="gq_r">${esc(t("ga_z_bills"))}</h3>${done ? noticeHtml(t, { level: "success", text: done }) : ""}${say("bill")}${ended ? noticeHtml(t, { level: "warning", text: t("ga_z_ended") }) : ""}
      ${B.map((b) => { const x = trips.find((q) => q.key === b.trip); return `<div class="gp-row"><div><strong>${esc(t("ga_z_trip", { date: h.date(x?.came ?? b.made) }))}</strong><span class="sub">${esc(t(b.state === "late" ? "ga_y_late" : b.state === "reminded" ? "ga_y_told" : "ga_y_due", { date: h.date(b.due), amount: money(b.fee) }))}</span></div><div class="gp-end"><strong>${esc(money(F.left(b.id)))}</strong></div></div>`; }).join("")}
      ${P.map((p) => { const i = p.parts.findIndex((q) => q.paid === null), part = p.parts[i]!, ref = `${p.id}.${i}`; return `${p.parts.map((q, n) => `<div class="gp-row"><div><strong>${esc(t("ga_z_part", { n: num(n + 1), m: num(p.parts.length) }))}</strong><span class="sub">${esc(q.paid !== null ? t("ga_k_paid", { amount: money(q.amount) }) : t(q.told && n && n === i ? "ga_y_told" : "ga_y_due", { date: h.date(q.due) }))}</span></div><div class="gp-end"><strong>${esc(money(q.amount))}</strong></div></div>`).join("")}${pay === ref ? step(part.amount) : btn(`pay:${ref}`, t("ga_z_pay", { amount: money(part.amount) }), true)}<p class="sub">${esc(t("ga_z_missed"))}</p>`; }).join("")}
      ${!B.length ? (P.length ? "" : `<p>${esc(t("ga_z_all_paid"))}</p>`) : pay === "all" ? step(total) : pay === "parts" ? `<p>${esc(t("ga_z_parts_how"))}</p><div class="gp-acts" role="group" aria-label="${esc(t("ga_z_parts"))}" ${SH_TIME}>${GATE_RULES.later.parts.most.filter((n) => n <= most).map((n) => press(`parts:${n}`, t("ga_z_n_parts", { n: num(n) }), parts === n)).join("")}</div>${parts ? `<p>${esc(F.split(total, parts).map((n) => money(n)).join(" · "))}</p>` : ""}<p class="sub">${esc(t("ga_z_missed"))}</p><div class="gp-acts">${parts ? btn("plan", t("ga_z_start"), true) : ""}${btn("stop", t("cancel"), false, false)}</div>` : `${btn("pay:all", t("ga_z_pay", { amount: money(total) }), true)}${can ? btn("pay:parts", t("ga_z_parts")) : ""}`}</section>`;
  }
  function act(k: string, v: string): string | null {
    done = ""; bad = null; if (way) return null; const K = h.K(), F = h.F(), me = h.me();
    if (k === "hours") hours = Number(v); else if (k === "parts") parts = Number(v); else if (k === "stop") { pay = ""; parts = 0; }
    else if (k === "give") { if (ok("give", K.give(X["code"] ?? "", hours, me))) { X["code"] = ""; done = t("ga_z_gave", { x: h.long(hours) }); } }
    else if (k === "back") { if (ok("give", K.takeBack(v, me))) done = t("ga_z_taken"); }
    else if (k === "buy" || k === "pay") { pay = v; parts = 0; }
    else if (k === "plan" && F) { const r = F.inParts(F.of(h.plate()).filter((b) => F.left(b.id)).map((b) => b.id), parts); if (ok("bill", r)) { pay = `${r.id!}.0`; parts = 0; } }
    else if (k === "way" && h.online()) {
      const w = GATE_RULES.pay.ways.find((x) => x === v && x !== "cash") as GtWay | undefined; if (!w) return null; let r: GtRes;
      if (K.packs.some((p) => p.id === pay)) r = K.buy(pay, w, me); else if (!F) return null; else { const B = F.of(h.plate()).filter((b) => F.left(b.id)), p = F.plans.find((q) => pay.startsWith(`${q.id}.`)); r = h.G().payBills(p ? [pay] : B.map((b) => b.id), p ? p.parts[Number(pay.split(".")[1])]!.amount : B.reduce((n, b) => n + F.left(b.id), 0), w, me); }
      if (!ok(K.packs.some((p) => p.id === pay) ? "buy" : "bill", r)) return null; way = w; return r.id!;
    }
    return null;
  }
  /** The provider's answer to a payment made here; false when it was not one of these. */
  function answered(id: string, yes: boolean): boolean {
    const K = h.K(), F = h.F(), p = h.G().pays.find((x) => x.id === id); if (!p) return false; const own = K.buys.some((b) => b.pay === id); if (!own && !/^gf[bp]/.test(p.for)) return false; way = "";
    if (own) K.answered(id, yes); else { h.G().answered(id, yes); if (yes && F) { const m = /^(gfp\d+)\.(\d+)$/.exec(p.for); if (m) F.partPaid(m[1]!, Number(m[2]), p.amount); else for (const b of p.for.split("+")) F.paid(b, F.left(b)); } }
    if (yes) { pay = ""; done = own ? t("ga_z_bought") : t("ga_k_paid", { amount: money(p.amount) }); } else bad = { at: own ? "buy" : "bill", word: "ga_k_failed", how: "ga_k_failed_how" }; return true;
  }
  return { shop, bills, act, answered, input: (k: string, v: string): void => { X[k] = v.slice(0, 20); }, reset: (): void => { pay = way = done = ""; parts = 0; hours = SHR.give_hours[1]; bad = null; delete X["code"]; }, quiet: (): void => { done = ""; bad = null; } };
}

/** Inside the car park's set-up: which shops, what hours cost them, and what they gave, as counts. */
export function gateShopSet(h: Omit<GsHost, "T"> & { K2: () => LiveGateShops }) {
  const { t, esc, num, money } = h, X: Record<string, string> = {}; let ask = "", done = "", bad: { at: string; word: string; how: string } | null = null;
  const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="gz:${a}">${esc(t(word))}</button>`, one = (a: string, word: string, about: string): string => `<button class="secondary" data-act="gz:${a}" aria-label="${esc(`${t(word)}: ${about}`)}">${esc(t(word))}</button>`;
  const field = (key: string, word: string, hint: string, mode = ""): string => `<label class="field" for="gz_${key}"><span>${esc(t(word))}</span><input id="gz_${key}" data-field="gz_${key}" value="${esc(X[key] ?? "")}" placeholder="${esc(hint)}" autocomplete="off"${mode ? ` inputmode="${mode}"` : ""}></label>`, error = (at: string, id: string): string => (bad?.at === at ? noticeHtml(t, { level: "error", text: t(bad.word), field: id, how: t(bad.how) }) : "");
  const ok = (at: string, r: GtRes): boolean => { if (r.ok) { done = t("ga_st_saved"); return true; } const [word, how] = SH_WHY[r.why ?? ""] ?? ["ga_p_not_done", "fd_ask_manager"]; bad = { at, word, how }; return false; };
  const coins = (s: string): number => { const m = /^(\d{1,9})(?:[.,](\d{1,3}))?$/.exec(s.trim()), u = h.unit(), dec = String(u).length - 1; return !m || (m[2] ?? "").length > dec ? 0 : Number(m[1]) * u + Number((m[2] ?? "").padEnd(dec, "0") || "0"); };
  function html(): string {
    const K = h.K2(), site = h.site(), U = K.use(site, h.now() - 30 * 86_400, h.now() + 1), P = K.packs.filter((p) => p.site === site); return `${done ? noticeHtml(t, { level: "success", text: done }) : ""}<section class="card" aria-labelledby="gz_s"><h3 id="gz_s">${esc(t("ga_z_t"))}</h3><p class="sub">${esc(t("ga_z_how"))}</p>${error("shop", "gz_name")}${U.map((x) => { const s = K.shop(x.shop)!; return `<div class="row"><div><strong><bdi>${esc(s.name)}</bdi></strong><span class="sub"><bdi>@${esc(s.people[0]!)}</bdi> · ${esc(t("ga_z_left", { x: h.long(Math.floor(x.left / 3_600) * 60) }))}${x.cars ? ` · ${esc(t("ga_z_month", { x: h.long(x.hours * 60), n: num(x.cars) }))}` : ""}</span></div>${one(`gone:${s.id}`, "ga_st_remove", s.name)}</div>`; }).join("") || `<p>${esc(t("ga_none"))}</p>`}
      ${ask === "shop" ? `${field("name", "ga_z_name", "Kwame Tailors")}${handleFieldHtml({ id: "gz_user", kind: "user", value: X["user"] ?? "", label: t("ga_z_who"), attrs: 'data-field="gz_user"' })}<div class="acts">${btn("shop", "save", true)}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn("ask:shop", "ga_z_add", true)}</div>`}</section>
      <section class="card" aria-labelledby="gz_p"><h3 id="gz_p">${esc(t("ga_z_packs"))}</h3>${error("pack", "gz_hours")}${P.map((p) => { const w = t("ga_z_pack", { x: h.long(p.hours * 60), amount: money(p.price) }); return `<div class="row"><div><strong>${esc(w)}</strong><span class="sub">${esc(t(p.on ? "ga_st_on" : "ga_st_off"))}</span></div>${one(`offer:${p.id}`, p.on ? "ga_st_stop" : "ga_st_again", w)}</div>`; }).join("")}<p class="sub">${esc(t("ga_st_sale_how"))}</p>
      ${ask === "pack" ? `<div class="two">${field("hours", "ga_z_hours", "50", "numeric")}${field("price", "ga_st_price", "40", "decimal")}</div><div class="acts" ${SH_FIX}>${btn("pack", "save", true)}${btn("ask:", "cancel")}</div>` : `<div class="acts"><button class="secondary" data-act="gz:ask:pack" aria-label="${esc(`${t("ga_st_car_add")}: ${t("ga_z_packs")}`)}">${esc(t("ga_st_car_add"))}</button></div>`}</section>`;
  }
  function act(k: string, v: string): void {
    const K = h.K2(), me = h.me(), site = h.site(); done = ""; bad = null; const wipe = (): void => { ask = ""; for (const x of Object.keys(X)) delete X[x]; };
    if (k === "ask") { wipe(); ask = v; } else if (k === "gone") ok("shop", K.closeShop(v, me)); else if (k === "offer") ok("pack", K.offer(v, !K.packs.find((p) => p.id === v)?.on, me));
    else if (k === "shop") { if (ok("shop", (X["user"] ?? "").trim().length < 3 ? { ok: false, why: "name_missing" } : K.addShop({ site, name: X["name"] ?? "", people: [X["user"]!] }, me))) wipe(); }
    else if (k === "pack") { const n = /^\d{1,5}$/.test((X["hours"] ?? "").trim()) ? Number(X["hours"]) : 0; if (ok("pack", K.addPack({ site, hours: n, price: coins(X["price"] ?? "") }, me))) wipe(); }
  }
  return { html, act, input: (key: string, value: string): boolean => { if (!key.startsWith("gz_")) return false; X[key.slice(3)] = value.slice(0, 60); return true; }, reset: (): void => { ask = done = ""; bad = null; for (const x of Object.keys(X)) delete X[x]; } };
}
