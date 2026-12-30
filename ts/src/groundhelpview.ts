/** LynkMotion Air's page Help on the Ground (section 7B), drawn from ts/src/groundhelp.ts only. The host is ts/src/seaairview.ts, which
 *  gives its own parts. Words: vf_g_ in web/office. */
import type { AvFlight, LiveAir } from "./airlive.js";
import { FLIGHTS } from "./flights.generated.js";
import { LiveGroundHelp } from "./groundhelp.js";
import type { GhAsk, GhRes, GhWant } from "./groundhelp.js";
import type { PvHost } from "./passageview.js";

const GHV_WANT: Record<GhWant, string> = { fuel: "ex_cat_fuel", parking: "dv_c_parking", hangar: "vf_g_hangar", ground_power: "vf_g_power", towing: "vf_g_towing", cleaning: "prp_cleaning", food: "ho_k_food", de_icing: "vf_g_ice", transport: "vf_g_transport", customs: "vf_g_customs" };
const GHV_STATE: Record<GhAsk["state"], string> = { asked: "gd_v_asked", offered: "vf_g_offered", confirmed: "so_o_confirmed", refused: "sc_f_refused", off: "gd_v_off" };
const GHV_WHY: Record<string, string> = { gh_flight: "vf_g_why_flight", gh_company: "vf_g_why_company", gh_wants: "vf_g_why_wants", gh_twice: "vf_g_why_twice", gh_many: "sd_why_state", note_long: "vf_x_why_note", state: "sd_why_state" };

export class GroundPage {
  readonly G: LiveGroundHelp;
  constructor(private h: PvHost, private A: () => LiveAir, private sampleOn: () => boolean, private o: { show?: (minor: number, currency: string) => string } = {}) { this.G = new LiveGroundHelp(A); }
  private t(k: string, v?: Record<string, string | number>): string { return this.h.t(k, v); }
  private name(f: AvFlight): string { return `${this.A().craft(f.craft)!.name} · ${f.ref}`; }
  private open(): AvFlight[] { return this.A().flights.filter((f) => (f.state === "planned" || f.state === "airborne") && (this.h.boss() || f.pilot === this.h.who())); }
  private card(a: GhAsk): string {
    const h = this.h, G = this.G, f = this.A().flight(a.flight)!, moved = G.moved(a), gone = G.gone(a), live = ["asked", "offered", "confirmed"].includes(a.state), offer = a.offer && a.state !== "refused" ? [...(a.offer.at !== a.at ? [this.t("vf_g_other_time", { time: h.near(a.offer.at) })] : []), ...(a.offer.price && this.o.show ? [this.t("vf_g_price", { x: this.o.show(a.offer.price.minor, a.offer.price.currency) })] : [])] : [];
    const word = gone ? this.t("vf_g_cancelled") : moved ? this.t("vf_g_moved", { time: h.near(G.when(f, a.end)) }) : this.t(GHV_STATE[a.state]);
    const acts = !h.boss() || !live ? "" : `<div class="acl-acts">${moved && !gone ? h.btn(`g:again-${a.id}`, "vf_g_again", "primary") : a.state === "offered" ? h.btn(`g:agree-${a.id}`, "vf_g_agree", "primary") : ""}${a.state === "asked" && !moved && this.sampleOn() ? `${h.btn(`g:yes-${a.id}`, "vf_g_sample_yes")}${h.btn(`g:offer-${a.id}`, "vf_g_sample_offer")}` : ""}${h.btn(`g:off-${a.id}`, "gd_v_call_off", "link")}</div>`;
    return `<li><span><div><strong>\u2068${h.esc(a.company)}\u2069</strong> · <bdi>${h.esc(a.end === "from" ? f.from : f.to)}</bdi><br><span class="note"><bdi>${h.esc(this.name(f))}</bdi> · ${h.esc(h.near(a.at))}</span><br>${h.esc(a.wants.map((w) => this.t(GHV_WANT[w])).join(", "))}${a.note ? `<br><span class="note" dir="auto">${h.esc(a.note)}</span>` : ""}${offer.map((x) => `<br>${h.esc(x)}`).join("")}<br><strong>${h.esc(word)}</strong>${acts}</div></span></li>`;
  }
  private on(w: string): boolean { return ["true", "on"].includes(this.h.f[`g-${w}`] ?? ""); }
  page(): string {
    const h = this.h, G = this.G, top = h.top("vf_ground", "vf_g_rule"), mine = new Set(this.open().map((f) => f.id)), seen = [...G.asks].reverse().filter((a) => h.boss() || mine.has(a.flight)).slice(0, 30), l = this.open();
    const list = h.section(this.t("vf_g_asked"), seen.length ? `<ul class="rows" data-order="fixed" data-why="time_size">${seen.map((a) => this.card(a)).join("")}</ul>` : `<p class="note">${h.esc(this.t("sd_none"))}</p>`); if (!h.boss() || !l.length) return `${top}${list}`;
    const f = l.find((x) => x.id === h.f["gf"]) ?? l[0]!, ends: [string, string][] = [...(f.off === null ? [["from", f.from] as [string, string]] : []), ["to", f.to]], boxes = FLIGHTS.ground.wants.map((w) => `<label class="of-check"><input type="checkbox" data-in="of:vf:ai:f:g-${w}"${this.on(w) ? " checked" : ""}><span>${h.esc(this.t(GHV_WANT[w]))}</span></label>`).join("");
    return `${top}${list}${h.section(this.t("vf_g_new"), `<div class="acl-form">${h.select("gf", "vf_flight", l.map((x) => [x.id, this.name(x)]))}${h.select("ge", "vf_g_where", ends)}${h.field("gc", "acl_f_company", this.t("vf_g_company_eg"))}${h.field("gn", "acl_f_note", this.t("vf_g_note_eg"))}</div><p class="note" id="vfGw">${h.esc(this.t("vf_g_what"))}</p><div class="rm-many" role="group" aria-labelledby="vfGw">${boxes}</div><div class="acl-acts">${h.btn("g:ask", "vf_g_ask", "primary")}</div>`)}`;
  }
  act(rest: string): void {
    const [k = "", id = ""] = rest.split("-"), h = this.h, f = h.f, G = this.G, by = h.who(), said = (r: GhRes): boolean => h.said(r, GHV_WHY);
    if (k === "ask") {
      const l = this.open(), fl = l.find((x) => x.id === f["gf"]) ?? l[0], wants = FLIGHTS.ground.wants.filter((w) => this.on(w)), end = fl && fl.off !== null ? "to" : f["ge"] === "to" ? "to" : "from";
      if (said(!fl ? { ok: false, why: "gh_flight" } : G.ask(by, { flight: fl.id, end, company: f["gc"] ?? "", wants, note: f["gn"] ?? "" }))) { f["gc"] = f["gn"] = ""; for (const w of wants) f[`g-${w}`] = ""; }
    }
    else if (k === "agree") said(G.agree(by, id)); else if (k === "again") said(G.again(by, id)); else if (k === "off") said(G.callOff(by, id));
    else if (k === "yes" && this.sampleOn()) said(G.answer(id, { ok: true }));
    else if (k === "offer" && this.sampleOn()) { const a = G.asks.find((x) => x.id === id); if (a) said(G.answer(id, { at: a.at + 1800, price: { minor: 12_000, currency: "USD" } })); }
  }
  /** The labelled sample: one company said yes, one has not answered yet. */
  sample(): void { const l = this.open(), a = l.find((f) => f.ref === "F-206"), b = l.find((f) => f.ref === "F-204"); if (a) { const x = this.G.ask("grace", { flight: a.id, end: "from", company: this.t("vf_g_company_eg"), wants: ["fuel", "ground_power"], note: this.t("vf_g_note_eg") }); if (x.id) this.G.answer(x.id, { ok: true }); } if (b) this.G.ask("grace", { flight: b.id, end: "to", company: this.t("vf_g_company_eg"), wants: ["parking", "transport"] }); }
}
