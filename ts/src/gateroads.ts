/** Roads without barriers, on the screen of the people who run them (master blueprint 90; claude/lynkomni-options-lynkgate.md piece 5):
 *  plates a camera was not sure of, trips, the bills for them and what other road companies owe. Every rule is ts/src/gateflowlive.ts.
 *  Acts gr:…; typing data-field gr_…; words ga_y_ (web/gate). */
import type { GtRes } from "./gatelive.js";
import type { GfBill, GfRead, LiveFreeFlow } from "./gateflowlive.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml, type OutputKind } from "./outputs.js";

const GRO_PARTS = ["read", "trips", "bills", "firms"] as const, GRO_FIX = 'data-order="fixed" data-why="most_used"', GRO_TIME = 'data-order="fixed" data-why="time_size"', GRO_WORD = { read: "ga_y_read", trips: "ga_y_trips", bills: "ga_y_bills", firms: "ga_y_firms" } as const;
export interface GroHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number, digits?: number) => string; money: (n: number) => string; decimals: () => number; when: (s: number) => string; date: (s: number) => string; now: () => number; offset: () => number; me: () => string; manager: () => boolean; dir: () => { lang: string; dir: "ltr" | "rtl" }; redraw: () => void;
  F: () => LiveFreeFlow; roadName: () => string; point: (id: string) => string; cls: (id: string) => string; /** A customer of the road's own, or null for a plate that is not on the list. */ who: (id: string) => string | null; /** What the camera could make out, sign by sign; a blank is a sign it could not read. */ seen: (read: GfRead) => string;
}
export function gateRoads(h: GroHost) {
  const { t, esc, num } = h, F: Record<string, string> = {}; let part: (typeof GRO_PARTS)[number] = "read", ask = "", month = 0, done = "", bad: { at: string; word: string; how: string; id: string } | null = null;
  const btn = (a: string, word: string, main = false): string => `<button type="button" class="${main ? "primary" : "secondary"}" data-act="gr:${a}">${esc(t(word))}</button>`, one = (a: string, word: string, about: string): string => `<button type="button" class="secondary" data-act="gr:${a}" aria-label="${esc(`${t(word)}: ${about}`)}">${esc(t(word))}</button>`, press = (a: string, words: string, on: boolean): string => `<button type="button" class="secondary" aria-pressed="${on}" data-act="gr:${a}">${esc(words)}</button>`;
  const card = (id: string, title: string, inside: string): string => `<section class="card" aria-labelledby="${id}"><h3 id="${id}">${esc(title)}</h3>${inside}</section>`, facts = (...l: string[]): string => l.filter(Boolean).map((x) => `<bdi>${esc(x)}</bdi>`).join(" · "), error = (at: string): string => (bad?.at === at ? noticeHtml(t, { level: "error", text: t(bad.word), field: bad.id, how: t(bad.how) }) : "");
  const km = (m: number): string => t("ga_y_km", { n: num(m / 1_000, m % 1_000 ? 1 : 0) }), whose = (who: string, home: string | null): string => (home ? t("ga_y_of", { name: home }) : h.who(who) ?? t("ga_y_unknown"));
  function readHtml(): string {
    const L = h.F().waiting(); return card("gr_r", t("ga_y_read"), `<p class="sub">${esc(t("ga_y_read_how"))}</p>${L.length ? "" : `<p>${esc(t("ga_y_read_none"))}</p>`}${L.map((r) => `<div class="gs-one">${error(r.id)}<p>${facts(h.point(r.point), h.when(r.t), h.cls(r.cls))}</p><p class="gr-plate" role="img" aria-label="${esc(t("ga_y_seen", { x: h.seen(r).replace(/ /g, "").split("").map((c) => (c === "?" ? t("ga_y_blank") : c)).join(" ") }))}" dir="ltr">${[...h.seen(r)].map((c) => (c === "?" ? '<span class="gr-blur"></span>' : `<span>${esc(c)}</span>`)).join("")}</p>
      <label class="field" for="gr_${r.id}"><span>${esc(t("ga_plate"))}</span><input id="gr_${r.id}" data-field="gr_${r.id}" value="${esc(F[r.id] ?? "")}" placeholder="LK 317 B" autocomplete="off"></label><div class="acts">${btn(`look:${r.id}`, "ga_y_read_ok", true)}${btn(`blind:${r.id}`, "ga_y_read_no")}</div></div>`).join("")}<p class="sub">${esc(t("ga_y_read_free"))}</p>`);
  }
  function tripsHtml(): string {
    const L = [...h.F().trips()].reverse().slice(0, 100); return card("gr_t", t("ga_y_trips"), L.length ? L.map((x) => `<div class="row"><div><strong>${esc(whose(x.who, x.home))}</strong><span class="sub">${facts(h.when(x.came), x.marked ? h.point(x.from) : t("ga_x_between", { a: h.point(x.from), b: h.point(x.to) }), km(x.metres), h.cls(x.cls))}</span>${x.marked ? `<span class="sub">${esc(t("ga_y_one"))}</span>` : ""}${x.missed.length ? `<span class="sub">${esc(t("ga_y_missed", { n: num(x.missed.length) }))}</span>` : ""}${x.held ? `<span>${esc(t("ga_y_held"))}</span>` : ""}</div>${x.held ? "" : `<strong>${esc(h.money(x.price))}</strong>`}</div>`).join("") : `<p class="sub">${esc(t("ga_y_no_trips"))}</p>`);
  }
  const state = (b: GfBill): string => (b.home ? t("ga_y_with", { name: b.home }) : b.state === "due" ? t("ga_y_due", { date: h.date(b.due) }) : b.state === "reminded" ? t("ga_y_told", { date: h.date(b.due) }) : b.state === "late" ? t("ga_y_late", { amount: h.money(b.fee) }) : b.state === "paid" ? t("ga_r_taken_all") : t("ga_p_cancelled"));
  function billsHtml(): string {
    const X = h.F(), T = X.trips(), C = new Map(X.changed().map((c) => [c.bill, c.now])), L = [...X.bills].reverse();
    return card("gr_b", t("ga_y_bills"), `<p class="sub">${esc(t("ga_y_make_how"))}</p><div class="acts">${btn("make", "ga_y_make", true)}</div>${L.map((b) => { const x = T.find((q) => q.key === b.trip); return `<div class="gs-one">${error(b.id)}<div class="row"><div><strong>${esc(whose(b.who, b.home))}</strong><span class="sub">${facts(x ? h.when(x.came) : h.date(b.made), state(b), b.reason)}</span>${C.has(b.id) ? `<span>${esc(t("ga_y_changed", { amount: h.money(C.get(b.id)!) }))}</span>` : ""}</div><strong>${esc(h.money(b.amount + b.fee))}</strong></div>
      ${b.state === "paid" || b.state === "cancelled" ? "" : ask === b.id ? `<label class="field" for="gr_why"><span>${esc(t("ga_reason"))}</span><input id="gr_why" data-field="gr_why" value="${esc(F["why"] ?? "")}" placeholder="${esc(t("ga_y_why_eg"))}" autocomplete="off"></label><div class="acts">${btn(`cancel:${b.id}`, "ga_y_cancel", true)}${btn("ask:", "back")}</div>` : h.manager() ? `<div class="acts">${one(`ask:${b.id}`, "ga_y_cancel", whose(b.who, b.home))}</div>` : ""}</div>`; }).join("") || `<p>${esc(t("ga_y_no_bills"))}</p>`}`);
  }
  const span = (): [number, number] => { const d = new Date((h.now() + h.offset()) * 1000), at = (m: number): number => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, 1) / 1000 - h.offset(); return [at(-month), at(1 - month)]; };
  const owed = (): { home: string; trips: number; amount: number }[] => h.F().operators(...span());
  function firmsHtml(): string {
    const L = owed(), total = L.reduce((n, x) => n + x.amount, 0); return card("gr_f", t("ga_y_firms"), `<p class="sub">${esc(t("ga_y_firms_how"))}</p><div class="acts" role="group" aria-label="${esc(t("ga_y_firms"))}" ${GRO_TIME}>${press("month:0", t("ga_y_month"), month === 0)}${press("month:1", t("ga_y_month_last"), month === 1)}</div>
      ${L.length ? `<div class="gx-wrap" tabindex="0" role="group" aria-label="${esc(t("ga_y_firms"))}"><table class="gx-table"><thead><tr><th scope="col">${esc(t("ga_st_firm_name"))}</th><th scope="col" class="n">${esc(t("ga_y_trips"))}</th><th scope="col" class="n">${esc(t("ga_y_owes"))}</th></tr></thead><tbody>${L.map((x) => `<tr><th scope="row"><bdi>${esc(x.home)}</bdi></th><td class="n">${esc(num(x.trips))}</td><td class="n">${esc(h.money(x.amount))}</td></tr>`).join("")}<tr><th scope="row">${esc(t("ga_x_total"))}</th><td class="n">${esc(num(L.reduce((n, x) => n + x.trips, 0)))}</td><td class="n">${esc(h.money(total))}</td></tr></tbody></table></div>${outputsHtml(t, esc, "gr:out")}` : `<p>${esc(t("ga_x_none"))}</p>`}`);
  }
  function act(k: string, v: string): void {
    const X = h.F(), me = h.me(); bad = null; done = ""; const ok = (at: string, r: GtRes, id: string): boolean => { if (r.ok) return true; const [word, how] = r.why === "plate" ? ["ga_st_p_plate", "ga_need_how"] : r.why === "reason_missing" ? ["ga_need_reason", "ga_need_how"] : ["ga_p_not_done", "fd_ask_manager"]; bad = { at, word: word!, how: how!, id }; return false; };
    if (k === "part") { part = v as typeof part; ask = ""; }
    else if (k === "look") { if (!(F[v] ?? "").trim()) bad = { at: v, word: "ga_st_p_plate", how: "ga_need_how", id: `gr_${v}` }; else if (ok(v, X.look(v, F[v]!, me), `gr_${v}`)) { delete F[v]; done = t("ga_st_saved"); } }
    else if (k === "blind") { if (ok(v, X.look(v, null, me), `gr_${v}`)) done = t("ga_y_read_free"); }
    else if (k === "make") done = t("ga_y_made", { n: num(X.billTrips().length) });
    else if (k === "ask") { ask = v; delete F["why"]; }
    else if (k === "cancel") { if (ok(v, X.cancel(v, F["why"] ?? "", me), "gr_why")) { ask = ""; done = t("ga_p_cancelled"); } }
    else if (k === "month") month = Number(v) ? 1 : 0;
    else if (k === "out" && (OUTPUT_KINDS as readonly string[]).includes(v)) { const L = owed(), c = (n: number) => ({ text: h.money(n), minor: n, decimals: h.decimals() }), [a, z] = span(), about = [h.roadName(), `${h.date(a)} – ${h.date(z - 1)}`]; deliverOutput({ title: t("ga_y_firms"), about, ...h.dir(), file: `${t("ga_y_firms")} ${about.join(" ")}`, sections: [{ heading: "", table: { head: [t("ga_st_firm_name"), t("ga_y_trips"), t("ga_y_owes")], num: [1, 2], rows: L.map((x) => [x.home, num(x.trips), c(x.amount)]) } }] }, v as OutputKind); }
  }
  return { act, input: (key: string, value: string): void => { if (key.startsWith("gr_")) F[key.slice(3)] = value; }, waiting: (): number => h.F().waiting().length,
    html: (): string => { h.F().tick(); return `<h2>${esc(h.roadName())}</h2><div class="acts" role="group" aria-label="${esc(t("ga_y_t"))}" ${GRO_FIX}>${GRO_PARTS.map((p) => press(`part:${p}`, t(GRO_WORD[p]), part === p)).join("")}</div>${done ? noticeHtml(t, { level: "success", text: done }) : ""}${part === "read" ? readHtml() : part === "trips" ? tripsHtml() : part === "bills" ? billsHtml() : firmsHtml()}`; },
    clear: (): void => { part = "read"; ask = ""; done = ""; bad = null; month = 0; for (const k of Object.keys(F)) delete F[k]; } };
}
