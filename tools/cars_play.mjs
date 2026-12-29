// Plays ts/test/carplay.ts with the cloud at the other end of this program's input and output (tools/cars_play_vectors.py).
import { createInterface } from "node:readline";
import { carPlay } from "../ts/dist/test/carplay.js";

const l = createInterface({ input: process.stdin })[Symbol.asyncIterator](), next = async () => JSON.parse((await l.next()).value);
next().then((s) => carPlay(s, async (...q) => { process.stdout.write(`${JSON.stringify(q)}\n`); return next(); })).then(() => { process.stdout.write("done\n"); process.exit(0); }, (e) => { console.error(e); process.exit(1); });
