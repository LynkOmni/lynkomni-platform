/** LynkCCTV's door for other apps and AI tools (services/cctv_door.py is the cloud's side): a yes to an app opens nothing by itself; the owner also
 *  chooses the cameras it may read about, and one tap shuts the door for all of them. Never the video, a picture, a plate, a name or a silent call. */
export interface CdxApp { id: string; name: string; ai: boolean; cameras: string[]; last: number | null }
export type CdxRole = "owner" | "manager" | "staff" | "guard" | (string & {});
export class CameraDoor {
  constructor(readonly apps: CdxApp[], private known: () => readonly string[], private note: (what: "chosen" | "shut", app: string, n: number) => void = () => undefined) {}
  /** One camera on or off for one app; only the owner, and only one of the business's own cameras. */
  choose(app: string, camera: string, role: CdxRole): boolean {
    const a = this.apps.find((x) => x.id === app); if (!a || role !== "owner" || !this.known().includes(camera)) return false;
    a.cameras = a.cameras.includes(camera) ? a.cameras.filter((x) => x !== camera) : [...a.cameras, camera]; this.note("chosen", app, a.cameras.length); return true;
  }
  shut(role: CdxRole): number { if (role !== "owner" && role !== "manager") return 0; const open = this.apps.filter((a) => a.cameras.length); for (const a of open) { a.cameras = []; this.note("shut", a.id, 0); } return open.length; }
  open(): boolean { return this.apps.some((a) => a.cameras.length); }
}
