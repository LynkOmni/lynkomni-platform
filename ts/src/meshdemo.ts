/** Nearby devices in the Business app on a labelled sample: this phone, two more devices of the shop and a neighbour's, on the real
 *  rules of ts/src/meshlive.ts with sandbox keys. A page's later part: the first screen never waits for it. */
import { LiveMesh, meMeet } from "./meshlive.js";
import type { MeArea, MeWay } from "./mesh.js";
import { SandboxMeshCloud } from "./meshsample.js";
import { meshHtml } from "./meshview.js";
import type { MeshLook } from "./meshview.js";

const MESH_NAMES: Record<string, string> = { till: "LynkPOS 1", tab: "LynkTab 2", other: "LynkMobile 7" };
export class MeshDemo {
  private cloud: SandboxMeshCloud; readonly m: LiveMesh; private said = "";
  constructor(private now: () => number) {
    this.cloud = new SandboxMeshCloud(now); const areas: MeArea[] = ["sales", "stock", "tasks", "safety"], ways: MeWay[] = ["lan", "wifi_direct", "bluetooth"];
    const dev = (id: string, business = "shop"): LiveMesh => { const pass = this.cloud.pass(id, business, "place", areas); return new LiveMesh({ id, name: MESH_NAMES[id] ?? id, business, place: "place", ways }, pass, this.cloud.keys(id), now); };
    this.m = dev("me"); this.m.batch("b1", "sample"); this.m.batch("b2", "sample"); meMeet(this.m, dev("till"), "lan"); meMeet(this.m, dev("tab"), "wifi_direct"); const other = dev("other", "neighbour"); other.batch("n1", "sample"); meMeet(this.m, other, "bluetooth");
  }
  html(o: Omit<MeshLook, "prefix" | "saysOk" | "keeper" | "online">): string { for (const x of this.m.heard.values()) x.at = this.now(); return meshHtml(this.m, { ...o, prefix: "mesh:", keeper: "till", online: new Set(), ...(this.said ? { saysOk: this.said } : {}) }, this.now()); }
  /** a: what follows "mesh:". */
  act(a: string, t: MeshLook["t"], on = false): boolean {
    if (a === "carry") { this.m.carry = on; return true; } if (!a.startsWith("out:")) return false; const id = a.slice(4), x = this.m.heard.get(id); if (!x?.same) return false;
    this.m.hear(this.cloud.remove(id), "cloud"); this.m.heard.delete(id); this.said = t("mh_out_ok", { name: x.name }); return true;
  }
}
