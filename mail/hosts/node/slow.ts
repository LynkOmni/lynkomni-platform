/** Working out a password takes a third of a second on purpose. Here that happens in threads of its own, so everybody else is answered meanwhile. */
import { Worker, parentPort } from "node:worker_threads"; import { keepPassword, passwordFits } from "../../src/argon2.js"; import { MailError } from "../../src/wrong.js";
interface Ask { n: number; password: string; kept: string }
if (parentPort) parentPort.on("message", (x) => { const a = x as Ask; let ok: boolean | string = false; try { ok = a.kept ? passwordFits(a.password, a.kept) : keepPassword(a.password); } catch { /* a no */ } parentPort!.postMessage({ n: a.n, ok }); });
export class Slow {
  private free: Worker[] = []; private all: Worker[] = []; private line: Ask[] = []; private late: Ask[] = []; private wait = new Map<number, (ok: boolean | string) => void>(); private n = 0; constructor(private threads = 2, private most = 200) {}
  private next(): void { while (this.line.length || this.late.length) { let w = this.free.pop(); if (!w) { if (this.all.length >= this.threads) return; w = this.make(); } w.postMessage(this.line.shift() ?? this.late.shift()!); } }
  private make(): Worker { const w = new Worker(new URL(import.meta.url)); this.all.push(w); w.unref(); w.on("message", (x) => { const { n, ok } = x as { n: number; ok: boolean | string }; this.wait.get(n)?.(ok); this.wait.delete(n); this.free.push(w); this.next(); }); return w; }
  /** 1 and more: nobody is free. */ get busy(): number { return Math.min(4, (this.all.length - this.free.length + this.line.length) / this.threads); }
  /** The form in which a new password is kept. */ keep(password: string): Promise<string> { return this.give(password, "", this.line) as Promise<string>; }
  private give(password: string, kept: string, l: Ask[]): Promise<boolean | string> { return new Promise((ok, bad) => { const n = ++this.n; this.wait.set(n, (x) => { if (!kept && !x) bad(new Error("not_kept")); else ok(x); }); l.push({ n, password, kept }); this.next(); }); }
  /** Whoever is known, or has done a sum for it, comes first. When too many wait, whoever comes now is told to come back in a moment. */
  fits(password: string, kept: string, first = true): Promise<boolean> { const l = first ? this.line : this.late; if (l.length >= this.most) return Promise.reject(new MailError("slow_down", "2000")); return this.give(password, kept, l) as Promise<boolean>; }
  async stop(): Promise<void> { await Promise.all(this.all.map((w) => w.terminate())); this.all = []; this.free = []; }
}
