/** Adding a picture to a piece of work a person shows (build section 8B): the picture rules first, every rule and LynkOmni's own scan checked
 *  on the device before anything is sent (ts/src/picturefile.ts), every reason said at once with its fix. The cloud checks again and only its
 *  answer counts (services/job_links.py add_work_picture). */
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { pfFix, pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { uploadHtml } from "./placeholder.js";

export class JobPics {
  private src = new Map<string, { src: string; print: string; name: string }>(); private bad: PfRead | null = null; private piece = ""; private n = 0;
  /** keep: puts the checked picture into the record; draw: shows the page again. */
  constructor(private t: (k: string, v?: Record<string, string | number>) => string, private esc: (s: string) => string, private keep: (piece: string, pic: string) => void, private draw: () => void) {}
  of(id: string): string | null { return this.src.get(id)?.src ?? null; }
  /** Where a picture stands: nobody else sees it before the cloud's own check. */
  note(id: string): string { const x = this.src.get(id); return x ? uploadHtml(x.name, 0, "queued", (k) => this.t(k)) : ""; }
  add(src: string): string { const id = `pic${++this.n}`; this.src.set(id, { src, print: "", name: id }); return id; }
  clear(): void { this.src.clear(); this.bad = null; this.n = 0; }
  box(piece: string): string {
    const b = this.bad && this.piece === piece ? this.bad : null, t = this.t;
    return `${b ? `${b.src ? markedPictureHtml(t, b.src, b.problems) : ""}${pictureProblemsHtml(t, b.problems, "jpic", "jpFile")}` : ""}${pictureRulesHtml(t, "work_photo")}<div class="bd-acts"><input class="bd-file" id="jpFile" type="file" accept="image/png,image/jpeg,image/webp" data-file="jpic:${this.esc(piece)}" aria-describedby="jpFile-msg"><label class="bd-upload jo-upload" for="jpFile"><span>${this.esc(t("bd_add"))}</span></label></div>`;
  }
  private done = (r: PfRead): void => { if (r.problems.length || !r.src) { this.bad = r; this.draw(); return; } this.bad = null; const id = `pic${++this.n}`; this.src.set(id, { src: r.src, print: r.print, name: r.name }); this.keep(this.piece, id); this.draw(); };
  private prints(): string[] { return [...this.src.values()].map((x) => x.print).filter(Boolean); }
  choose(box: string, f: File): boolean { if (!box.startsWith("jpic:")) return false; this.piece = box.slice(5); pfRead("work_photo", f, f.name, this.prints(), this.done); return true; }
  act(a: string): boolean { if (!a.startsWith("jpic:")) return false; if (this.bad) pfFix("work_photo", a.slice(5) === "shrink" ? "smaller" : a.slice(5), this.bad, this.prints(), this.done); return true; }
}
