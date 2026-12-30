/** LynkTrace's page Views and Boards, and the choice of a view above the list (build section 7B), drawn from ts/src/traceviews.ts only.
 *  The host is ts/src/traceview.ts, which gives its own parts. Words: tc_v_ in web/office. */
import { SHIPPING } from "./shipping.generated.js";
import type { LiveTrace, TrShipment } from "./tracelive.js";
import type { TpHost } from "./tracepack.js";
import type { LiveTracePlus } from "./traceplus.js";
import { LiveTraceViews } from "./traceviews.js";
import type { TwvAsk, TwvFigure, TwvState, TwvTile } from "./traceviews.js";

export const TW_WHY: Record<string, string> = { view_name: "tc_v_why_name", view_all: "tc_v_why_all", view_days: "tc_v_why_days", view_many: "tc_v_why_many", view_shared: "tc_v_why_shared" };
const TW_STATE: Record<TwvState, string> = { on_way: "tc_s_on_the_way", late: "of_case_late", problem: "tc_v_problem", waiting: "tc_s_waiting", delivered: "tc_s_delivered" };
const TW_FIG: Record<TwvFigure, string> = { count: "of_page_tc_shipments", pieces: "tc_pieces", late: "of_case_late", problems: "tc_v_problem", on_time: "of_case_on_time", co2: "tc_x_co2", waiting_cost: "tc_x_waits" };
const twDays = (s: string | undefined): number | null => { const x = (s ?? "").trim(); return !x ? null : /^\d{1,4}$/.test(x) ? Number(x) : NaN; };

export class TraceBoards {
  readonly V: LiveTraceViews;
  constructor(private h: TpHost, private L: LiveTrace, X: LiveTracePlus, private list: (rows: readonly TrShipment[]) => string) { this.V = new LiveTraceViews(L, X); }
  private t(k: string, v?: Record<string, string | number>): string { return this.h.t(k, v); }
  private on(key: string): boolean { return ["true", "on"].includes(this.h.f[key] ?? ""); }
  private share(key: string): string { return this.boss() ? `<label class="of-check"><input type="checkbox" data-in="of:tc:f:${key}"${this.on(key) ? " checked" : ""}><span>${this.h.esc(this.t("tc_v_share"))}</span></label>` : ""; }
  private boss(): boolean { return (SHIPPING.roles.manage as readonly string[]).includes(this.L.people.find((p) => p.id === this.h.who())?.role ?? ""); }
  private says(q: TwvAsk): string { return [q.state ? this.t(TW_STATE[q.state]) : "", q.carrier, q.text, q.days === null ? "" : this.t("tc_v_within", { n: q.days })].filter(Boolean).join(" · "); }
  /** Above the list: every view this person has. Choosing one shortens the list, and nothing else changes. */
  bar(): string { const l = this.V.viewsFor(this.h.who()); return l.length ? `<div class="acl-form">${this.h.select("tcVw", "vw", "tc_v_view", [["", this.t("of_filter_all")], ...l.map((v): [string, string] => [v.id, v.name])])}</div>` : ""; }
  shown(): readonly TrShipment[] { const v = this.V.viewsFor(this.h.who()).find((x) => x.id === this.h.f["vw"]); return v ? this.V.find(v.ask) : this.L.shipments; }
  private amount(x: TwvTile): string { return x.money.length ? x.money.map((m) => this.h.money(m.amount, m.currency)).join(" + ") : x.value === null ? (x.figure === "on_time" ? this.t("tc_x_few") : "–") : x.figure === "on_time" ? `${Math.floor(x.value / 100)}%` : x.figure === "co2" ? this.t(x.part ? "tc_x_part" : "tc_x_kg", { n: (x.value / 1000).toFixed(1) }) : String(x.value); }
  page(): string {
    const h = this.h, V = this.V, who = h.who(), views = V.viewsFor(who), boards = V.boardsFor(who);
    const rows = views.map((v) => [`<strong dir="auto">${h.esc(v.name)}</strong>${v.shared ? `<br><span class="note">${h.esc(this.t("gd_k_shared"))}</span>` : ""}`, `<bdi>${h.esc(this.says(v.ask))}</bdi>`, String(V.find(v.ask).length), `${h.btn(`w:open:${v.id}`, "tc_v_show", "link")}${v.by === who ? h.btn(`w:drop:${v.id}`, "ex_remove", "link") : ""}`]);
    const cur = views.find((v) => v.id === h.f["vopen"]), open = cur ? h.section(cur.name, this.list(V.find(cur.ask))) : "";
    const add = `<div class="acl-form">${h.select("tcVs", "vs", "of_col_state", [["", this.t("of_filter_all")], ...SHIPPING.views.states.map((s): [string, string] => [s, this.t(TW_STATE[s])])])}${h.select("tcVc", "vc", "tc_carrier", [["", this.t("of_filter_all")], ...V.carriers().map((c): [string, string] => [c, c])])}${h.field("tcVt", "vt", "tc_v_text", "Accra")}${h.field("tcVd", "vd", "tc_v_days", "2")}${h.field("tcVn", "vn", "crl_f_name", this.t("tc_v_eg"))}</div>${this.share("vsh")}<div class="acl-acts">${h.btn("w:save", "acl_save", "primary")}</div>`;
    const figs = V.figures(who).map((f): [string, string] => [f, this.t(TW_FIG[f])]), mine = boards.filter((b) => b.by === who);
    const show = boards.map((b) => { const tiles = V.show(who, b.id)!; return h.section(b.name, `${tiles.length ? h.table(["tc_v_view", "tc_v_figure", "fc_col_now"], tiles.map((x) => [`<strong dir="auto">${h.esc(views.find((v) => v.id === x.view)?.name ?? "")}</strong>`, h.esc(this.t(TW_FIG[x.figure])), `<strong><bdi>${h.esc(this.amount(x))}</bdi></strong>`])) : h.none()}${b.by === who ? `<div class="acl-acts">${tiles.length ? h.btn(`w:untile:${b.id}`, "tc_v_last_off") : ""}${h.btn(`w:bdrop:${b.id}`, "tc_v_board_off")}</div>` : ""}`); }).join("");
    const tile = mine.length && views.length ? `<h3>${h.esc(this.t("tc_v_add"))}</h3><div class="acl-form">${h.select("tcBb", "bb", "tc_v_board", mine.map((b): [string, string] => [b.id, b.name]))}${h.select("tcBv", "bv", "tc_v_view", views.map((v): [string, string] => [v.id, v.name]))}${h.select("tcBf", "bf", "tc_v_figure", figs)}</div><div class="acl-acts">${h.btn("w:tile", "tc_v_add", "primary")}</div>` : "";
    return `${h.top("tc_views")}${h.section(this.t("tc_v_views"), `${rows.length ? h.table(["crl_f_name", "tc_v_what", "of_page_tc_shipments", "of_col_action"], rows, [2]) : h.none()}<h3>${h.esc(this.t("tc_v_new"))}</h3>${add}`)}${open}${show}${h.section(this.t("tc_v_boards"), `<div class="acl-form">${h.field("tcBn", "bn", "crl_f_name", this.t("tc_v_board_eg"))}</div>${this.share("bsh")}<div class="acl-acts">${h.btn("w:board", "tc_v_new_board")}</div>${tile}`)}`;
  }
  act(rest: string): void {
    const [k = "", v = ""] = rest.split(":"), h = this.h, f = h.f, V = this.V, by = h.who(), clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; };
    if (k === "save") { const r = V.save(by, { name: f["vn"] ?? "", shared: this.boss() && this.on("vsh"), ask: { state: (f["vs"] ?? "") as TwvState | "", carrier: f["vc"] ?? "", text: f["vt"] ?? "", days: twDays(f["vd"]) } }); if (h.said(r)) { clear("vs", "vc", "vt", "vd", "vn", "vsh"); f["vopen"] = r.id!; } }
    else if (k === "open") f["vopen"] = f["vopen"] === v ? "" : v;
    else if (k === "drop") h.said(V.drop(by, v));
    else if (k === "board") { const r = V.addBoard(by, f["bn"] ?? "", this.boss() && this.on("bsh")); if (h.said(r)) { clear("bn", "bsh"); f["bb"] = r.id!; } }
    else if (k === "bdrop") h.said(V.dropBoard(by, v));
    else if (k === "untile") h.said(V.untile(by, v, (V.boards.find((b) => b.id === v)?.tiles.length ?? 0) - 1));
    else if (k === "tile") { const mine = V.boards.filter((b) => b.by === by), views = V.viewsFor(by); h.said(V.tile(by, mine.some((b) => b.id === f["bb"]) ? f["bb"]! : mine[0]?.id ?? "", views.some((x) => x.id === f["bv"]) ? f["bv"]! : views[0]?.id ?? "", (f["bf"] || "count") as TwvFigure)); }
  }
  /** The labelled sample: two shared views and one board on them. */
  sample(): void {
    const V = this.V, by = "grace", ask = (state: TwvState): TwvAsk => ({ state, carrier: "", text: "", days: null }), a = V.save(by, { name: this.t("tc_v_eg"), shared: true, ask: ask("problem") }).id!, b = V.save(by, { name: this.t("tc_v_eg_way"), shared: true, ask: ask("on_way") }).id!, board = V.addBoard(by, this.t("tc_v_board_eg"), true).id!;
    V.tile(by, board, b, "count"); V.tile(by, board, b, "pieces"); V.tile(by, board, a, "count"); V.tile(by, board, b, "waiting_cost");
  }
}
