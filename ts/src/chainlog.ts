/** A log no line of which can be altered, removed or moved without it showing (catalog/golive.v1.json log): each line carries the
 *  fingerprint of the one before it. Used by the go-live, access, settings and apps engines. */
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export interface ChLine { n: number; what: string; ref: string; by: string; at: number; prev: string; hash: string }
export const chHash = (l: Omit<ChLine, "hash">): string => shaHex(sha256(shaUtf8(JSON.stringify([l.n, l.what, l.ref, l.by, l.at, l.prev]))));
export const chPrint = (x: unknown): string => shaHex(sha256(shaUtf8(JSON.stringify(x))));
export class ChainLog {
  lines: ChLine[] = [];
  add(what: string, ref: string, by: string, at: number): void {
    const l = { n: this.lines.length + 1, what, ref, by, at, prev: this.lines[this.lines.length - 1]?.hash ?? "" };
    this.lines.push({ ...l, hash: chHash(l) });
  }
  /** The fingerprint of the newest line: kept somewhere else, it also shows lines cut off the end. */
  get tip(): string { return this.lines[this.lines.length - 1]?.hash ?? ""; }
  /** 0 when whole, else the number of the first line that was altered, removed or moved. */
  broken(tip?: string): number {
    let prev = "";
    for (const [i, l] of this.lines.entries()) { if (l.n !== i + 1 || l.prev !== prev || chHash(l) !== l.hash) return i + 1; prev = l.hash; }
    return tip !== undefined && tip !== prev ? this.lines.length + 1 : 0;
  }
}
