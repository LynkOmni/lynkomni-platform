// Plays ts/test/lineplay.ts with the cloud at the other end of this program's input and output (tools/lines_play_vectors.py).
import { createInterface } from "node:readline";
import { linePlay } from "../ts/dist/test/lineplay.js";

const l = createInterface({ input: process.stdin })[Symbol.asyncIterator](), next = async () => JSON.parse((await l.next()).value);
next().then((s) => linePlay(s, async (...q) => { process.stdout.write(`${JSON.stringify(q)}\n`); return next(); })).then(() => { process.stdout.write("done\n"); process.exit(0); }, (e) => { console.error(e); process.exit(1); });
