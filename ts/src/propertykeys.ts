/** The page Keys and doors of LynkProperty (section 9B; rules in catalog/property.v1.json upkeep and doors), drawn for
 *  ts/src/propertyview.ts from the same engines: who has which key, doors with a lock of their own, and getting an empty home ready.
 *  A door shows as open only when its lock said so. The business is never shown when a tenant or a guest comes or goes. */
import { PROPERTY } from "./property.generated.js";
import { LiveDoors } from "./propertydoors.js";
import type { PdLock, PdTry } from "./propertydoors.js";
import type { LetRes } from "./propertylive.js";
import type { PropertyView } from "./propertyview.js";
import { pqEsc } from "./propertyview.js";

type PkStep = (typeof PROPERTY.upkeep.steps)[number];
const PK_STEP: Record<PkStep, string> = { empty: "prp_s_empty", repaired: "prp_s_repaired", cleaned: "prp_s_cleaned", checked: "prp_s_checked" };
const PK_TRY: Record<PdTry["state"], string> = { open: "sd_h_opened", refused: "prp_k_refused", failed: "prp_k_no_answer" };
const PK_WHY: Record<string, string> = { no_right: "prp_door_right", lock_away: "prp_door_away", lock_refused: "prp_door_no", already_out: "prp_k_already", step_before: "prp_s_before" };
/** The labelled sample's locks: three answer and one is away. A real place's lock is reached by LynkDriver; without one it cannot be reached. */
const PK_SAMPLE: Record<string, "open" | null> = { "S-1": "open", "S-2": "open", "S-3": "open", "S-4": null };

export class PropertyKeys {
  D!: LiveDoors;
  constructor(private v: PropertyView, private lock?: PdLock) { this.reset(); }
  reset(): void { this.D = new LiveDoors(this.v.H, this.v.K, this.v.A, this.lock ?? ((x) => (this.v.sampleOn ? PK_SAMPLE[x] ?? null : null))); }
  sample(place: string, us: readonly string[]): void {
    this.reset(); const K = this.v.K, a = K.addKey("sam", us[0]!, this.t("prp_k_eg")).id!, b = K.addKey("sam", us[3]!, this.t("prp_k_eg")).id!; K.keyOut(a, "sam", "Nadia"); void b; K.startReady("sam", us[3]!); K.step("sam", us[3]!, "empty");
    ([[null, "prp_k_street", "S-1"], [us[0], "", "S-2"], [us[2], "", "S-3"], [us[3], "", "S-4"]] as const).forEach(([u, w, lock]) => this.D.add("mia", { place, ...(u ? { unit: u } : {}), name: w ? this.t(w) : this.v.H.unit(u!)!.name, lock }));
  }
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  private who(id: string): string { return this.v.H.staff.find((s) => s.id === id)?.name ?? this.v.K.workers.find((w) => w.id === id)?.name ?? id; }
  private said(r: LetRes, word = "acl_ok_kept"): boolean { const ok = this.v.said(r, word), w = PK_WHY[r.why ?? ""]; if (!ok && w) this.v.note = { ok: false, text: this.t(w), ...(r.why === "lock_away" ? { how: this.t("prp_door_how") } : {}) }; return ok; }

  page(): string {
    const v = this.v, H = v.H, K = v.K, P = v.P.id, here = (u: string): boolean => H.unit(u)?.place === P, units = H.units.filter((u) => u.place === P).map((u): [string, string] => [u.id, u.name]);
    const keys = K.keys.filter((k) => here(k.unit)).map((k) => { const o = k.out.at(-1), out = !!o && o.back === null; return [v.two(k.what, H.unit(k.unit)!.name), out ? v.two(this.who(o.to), o.day) : pqEsc(this.t("prp_k_here")), out ? v.btn(`kback:${k.id}`, "prp_k_back", "link") : v.btn(`kopen:${k.id}`, "prp_k_out", "link")]; });
    const pick = K.keys.find((k) => k.id === v.open && here(k.unit) && k.out.at(-1)?.back !== null), change = new Map(this.D.toChange().map((x) => [x.door, x.since])), silent = new Set(this.D.silent());
    const doors = this.D.doors.filter((d) => d.place === P).map((d) => [v.two(d.name, d.unit ? H.unit(d.unit)!.name : this.t("prp_shared_area")), `${change.has(d.id) ? `<p class="note">${pqEsc(this.t("prp_change_code", { day: change.get(d.id)! }))}</p>${v.btn(`dnew:${d.id}`, "prp_code_changed", "link")}` : ""}${silent.has(d.id) ? `<p class="note">${pqEsc(this.t("prp_k_no_answer"))}</p>` : ""}` || "–", v.btn(`dopen:${d.id}`, "prp_open_door")]);
    const seen = this.D.seen(v.who).filter((x) => this.D.door(x.door)!.place === P).slice(-10).reverse().map((x) => [v.two(this.D.door(x.door)!.name, v.c.time(x.t)), pqEsc(this.who(x.who)), pqEsc(this.t(PK_TRY[x.state]))]);
    const ready = K.ready.filter((r) => here(r.unit) && !r.steps.checked), next = (r: (typeof ready)[number]): PkStep => PROPERTY.upkeep.steps.find((s) => !r.steps[s])!, empty = units.filter(([u]) => H.status(u) === "empty" && !K.ready.some((r) => r.unit === u && !r.steps.checked));
    const rows = ready.map((r) => [v.two(H.unit(r.unit)!.name, r.from), PROPERTY.upkeep.steps.filter((s) => r.steps[s]).map((s) => `${pqEsc(this.t(PK_STEP[s]))} <span class="note">${pqEsc(this.who(r.steps[s]!.by))}</span>`).join("<br>") || "–", v.btn(`rstep:${r.unit}:${next(r)}`, PK_STEP[next(r)], "secondary")]);
    return `${v.top("prp_keys")}${v.section(this.t("prp_k_keys"), `${v.table(["prp_k_key", "of_col_who", "of_col_action"], keys)}${pick ? v.form(v.field("kto", "prp_k_to", "Nadia"), v.btn(`kout:${pick.id}`, "prp_k_out", "primary")) : ""}${units.length ? v.form(v.select("kunit", "prp_home_unit", units) + v.field("kwhat", "prp_k_key", this.t("prp_k_eg")), v.btn("kadd", "prp_k_add")) : ""}`)}
      ${v.section(this.t("prp_doors"), `<p class="note">${pqEsc(this.t("prp_doors_rule"))}</p>${v.table(["tc_y_door", "of_col_state", "of_col_action"], doors)}${v.form(v.field("dname", "tc_y_door", this.t("prp_k_street")) + v.select("dunit", "wh_col_where", [["", this.t("prp_shared_area")], ...units]) + v.field("dlock", "prp_k_lock", "LOCK-12"), v.btn("dooradd", "prp_door_add"))}`)}
      ${seen.length ? v.section(this.t("prp_tries"), v.table(["tc_y_door", "of_col_who", "of_col_state"], seen)) : ""}
      ${v.section(this.t("prp_ready"), `${v.table(["prp_home_unit", "prp_s_done", "prp_s_next"], rows)}${empty.length ? v.form(v.select("runit", "prp_home_unit", empty), v.btn("rstart", "acl_w_start")) : ""}`)}`;
  }
  act(rest: string): boolean {
    const v = this.v, K = v.K, f = v.f, w = v.who, [k = "", a = "", b = ""] = rest.split(":");
    const acts: Record<string, () => void> = {
      kadd: () => { if (this.said(K.addKey(w, f["kunit"] ?? "", f["kwhat"] ?? ""))) v.clear("kwhat"); }, kopen: () => { v.open = v.open === a ? "" : a; }, kout: () => { if (this.said(K.keyOut(a, w, (f["kto"] ?? "").trim()))) { v.clear("kto"); v.open = ""; } }, kback: () => { this.said(K.keyBack(a, w)); },
      dooradd: () => { if (this.said(this.D.add(w, { place: v.P.id, ...(f["dunit"] ? { unit: f["dunit"] } : {}), name: f["dname"] ?? "", lock: f["dlock"] ?? "" }))) v.clear("dname", "dlock"); }, dopen: () => { this.said(this.D.open(w, a), "prp_door_open"); }, dnew: () => { this.said(this.D.changed(w, a)); },
      rstart: () => { this.said(K.startReady(w, f["runit"] ?? "")); }, rstep: () => { this.said(K.step(w, a, b as PkStep), b === "checked" ? "prp_ready_done" : "acl_ok_kept"); },
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; go(); return true;
  }
}
