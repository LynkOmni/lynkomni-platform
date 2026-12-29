// Plays ts/test/showplay.ts with the cloud at the other end of this program's input and output (tools/shows_play_vectors.py).
import { createInterface } from "node:readline";
import { showPlay } from "../ts/dist/test/showplay.js";

const l = createInterface({ input: process.stdin })[Symbol.asyncIterator](), next = async () => JSON.parse((await l.next()).value);
next().then((s) => showPlay(s, async (...q) => { process.stdout.write(`${JSON.stringify(q)}\n`); return next(); })).then(() => { process.stdout.write("done\n"); process.exit(0); }, (e) => { console.error(e); process.exit(1); });
