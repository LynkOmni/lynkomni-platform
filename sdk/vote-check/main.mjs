// ---- the command
const { VoteChecker } = PART["votecheck.js"];
const args = process.argv.slice(2), file = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--sample"), at = args.indexOf("--sample"), many = at < 0 ? null : Number(args[at + 1]);
const stop = (why) => { console.error(why); process.exit(2); };
if (!file || (many !== null && (!Number.isSafeInteger(many) || many < 1))) stop("Use: node check-vote.mjs record.jsonl [--sample 500] [--json]");
const lines = async function* () { let n = 0; for await (const l of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) { n++; if (l.trim()) yield [n, l]; } };
let chosen = null, n = 0;
try {
  if (many !== null) {                                     // which ballots: every ballot has the same chance, and nobody can know beforehand
    let total = 0; for await (const [, l] of lines()) if (JSON.parse(l).line === "ballot") total++;
    if (many < total) { chosen = new Set(); while (chosen.size < many) chosen.add(randomInt(total)); }
  }
  const c = new VoteChecker(chosen && ((i) => chosen.has(i)));
  for await (const [at, l] of lines()) { n = at; c.line(JSON.parse(l)); }
  const r = c.report();
  if (args.includes("--json")) console.log(JSON.stringify(r, null, 1));
  else {
    console.log(`Vote ${r.vote}: ${r.ballots} ballots on the list, ${r.counted} counted\n`);
    for (const s of r.steps) console.log(`${s.ok === null ? "[not checked]" : s.ok ? "[passed]     " : "[NOT PASSED] "} ${s.say}`);
    console.log(`\n${r.ok ? "Every check that was made passed. The published result is what the ballots say." : "This record does not check. Do not rely on this result until the organiser explains it."}`);
    console.log(`Result: ${JSON.stringify(r.results)}`);
  }
  process.exit(r.ok ? 0 : 1);
} catch (e) { stop(`The record could not be read${n ? ` (line ${n})` : ""}: ${e.message}`); }
