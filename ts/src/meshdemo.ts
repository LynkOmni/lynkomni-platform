/** Nearby devices in the Business app on a labelled sample: this phone, two more devices of the shop and a neighbour's, on the real
 *  rules of ts/src/meshlive.ts with sandbox keys. A page's later part: the first screen never waits for it. */
import { noticeHtml } from "./errorbox.js";
import { newId } from "./emulator.js";
import { LiveMesh, meMeet } from "./meshlive.js";
import type { MeArea, MeWay } from "./mesh.js";
import { MeshMore } from "./meshmore.js";
import { SandboxMeshCloud } from "./meshsample.js";
import { meshHtml } from "./meshview.js";
import type { MeshLook } from "./meshview.js";
import { uploadHtml } from "./placeholder.js";

const MESH_NAMES: Record<string, string> = { me: "LynkMobile 3", till: "LynkPOS 1", tab: "LynkTab 2", other: "LynkMobile 7" };
export class MeshDemo {
  private cloud: SandboxMeshCloud; readonly m: LiveMesh; readonly more: MeshMore; private said = ""; private devs: LiveMesh[] = [];
  constructor(private now: () => number, private t: MeshLook["t"], private lang: () => string) {
    this.cloud = new SandboxMeshCloud(now); const areas: MeArea[] = ["sales", "stock", "tasks", "safety"], ways: MeWay[] = ["lan", "wifi_direct", "bluetooth"];
    const dev = (id: string, business = "shop"): LiveMesh => { const pass = this.cloud.pass(id, business, "place", areas); return new LiveMesh({ id, name: MESH_NAMES[id] ?? id, business, place: "place", ways }, pass, this.cloud.keys(id), now); };
    this.m = dev("me"); const till = dev("till"), tab = dev("tab"); this.devs = [till, tab]; this.m.batch("b1", "sample"); this.m.batch("b2", "sample");
    till.write("StockCounted", t("p_bread"), 24); tab.write("StockCounted", t("p_bread"), 22); till.shareFile(newId(), "menu.txt", "tasks", "Sample"); meMeet(till, tab, "lan"); this.meet(); const other = dev("other", "neighbour"); other.batch("n1", "sample"); meMeet(this.m, other, "bluetooth");
    this.more = new MeshMore(this.m, { areas: (id) => this.cloud.areas(id), change: (id, a) => { this.m.hear(this.cloud.change(id, a), "cloud"); this.meet(); }, id: newId, lang: this.lang, error: (text, how) => noticeHtml(this.t, { level: "error", text, how }), fileState: (name, n) => uploadHtml(name, n, "queued", this.t) });
  }
  /** The two other devices of the shop come by, over the ways this device uses. */
  private meet(): void { const w = this.m.ways(), [till, tab] = this.devs; if (till && w.includes("lan")) meMeet(this.m, till, "lan"); if (tab && w.includes("wifi_direct")) meMeet(this.m, tab, "wifi_direct"); }
  html(o: Omit<MeshLook, "prefix" | "saysOk" | "keeper" | "online" | "more">): string {
    for (const x of [...this.m.heard.values()]) if (this.m.ways().includes(x.way)) x.at = this.now(); else this.m.heard.delete(x.id);
    const look: MeshLook = { ...o, prefix: "mesh:", keeper: "till", online: new Set(), more: (id) => this.more.button(id, look), ...(this.said ? { saysOk: this.said } : {}) }; return meshHtml(this.m, look, this.now()) + this.more.html(look);
  }
  /** a: what follows "mesh:". */
  act(a: string, t: MeshLook["t"], on = false, owner = true): boolean {
    if (this.more.act(a, t, on, owner)) { this.said = ""; if (a.startsWith("way:") || a.startsWith("two:")) this.meet(); return true; }
    if (a === "carry") { this.m.carry = on; return true; } if (!a.startsWith("out:") || !owner) return false; const id = a.slice(4), x = this.m.heard.get(id); if (!x?.same) return false;
    this.m.hear(this.cloud.remove(id), "cloud"); this.m.heard.delete(id); this.devs = this.devs.filter((d) => d.o.id !== id); this.said = t("mh_out_ok", { name: x.name }); return true;
  }
  file(f: File, done: () => void): void { void f.arrayBuffer().then((b) => { this.more.file(f.name, new Uint8Array(b), this.t); this.meet(); done(); }); }
}
