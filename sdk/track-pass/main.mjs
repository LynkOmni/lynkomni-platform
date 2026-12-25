// ---- the command
const { passAdd, passCheck, passJoin, passStart, passToEpcis } = PART["trackpass.js"], { TRACK_PASS } = PART["trackpass.generated.js"];
const [what, ...rest] = process.argv.slice(2), opt = {}, a = []; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith("--")) opt[rest[i].slice(2)] = rest[++i]; else a.push(rest[i]);
const stop = (why) => { console.error(why); process.exit(2); }, read = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { stop(`${f} could not be read`); } }, write = (f, x, more = {}) => writeFileSync(f, `${JSON.stringify(x, null, 1)}\n`, more);
const now = () => Math.floor(Date.now() / 1000), stamp = () => `${new Date().toISOString().slice(0, 19)}Z`, says = (w) => TRACK_PASS.says[w] ?? w;
const mine = async (f) => { const k = read(f); try { return { name: k.name, key: k.key, sign: await crypto.subtle.importKey("pkcs8", Buffer.from(k.secret, "base64"), { name: "Ed25519" }, false, ["sign"]) }; } catch { stop(`${f} is not a key file`); } };
const whole = async (f) => { const p = read(f), r = await passCheck(p, now()); if (r.result === "broken") stop(`${f}: ${says(r.why[0][0])}${r.why[0][1] ? ` (line ${r.why[0][1]})` : ""}`); return p; };
try {
  if (what === "check" && a.length === 1) {
    const p = read(a[0]), r = await passCheck(p, now()); if (opt.json !== undefined || rest.includes("--json")) console.log(JSON.stringify(r));
    else {
      console.log(r.result === "broken" ? "This pass does not check. Do not rely on it." : r.result === "look" ? "The pass is whole, but a person should look at it." : "The pass is whole: every line is signed and none was changed, added or taken out."); for (const [w, n] of r.why) console.log(`  ${n ? `Line ${n}: ` : ""}${says(w)}`);
      if (r.result !== "broken") { console.log(`\n${p.id}`); for (const l of p.lines) console.log(`  ${l.at}  ${l.step.replaceAll("_", " ").padEnd(16)} ${[l.place, l.country].filter(Boolean).join(", ").padEnd(24)} ${l.by.name}`); console.log(`\nThis copy ends on ${r.last}; a newer one may exist. A company's name is what it says of itself: compare its key with the one it gave you.`); }
    }
    process.exit(r.result === "intact" ? 0 : 1);
  } else if (what === "key" && a.length === 2) {
    if (existsSync(a[0])) stop(`${a[0]} is there already; a new key would replace it`); const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]), b = async (f, x) => Buffer.from(await crypto.subtle.exportKey(f, x)).toString("base64"), key = await b("raw", k.publicKey);
    write(a[0], { name: a[1], key, secret: await b("pkcs8", k.privateKey) }, { mode: 0o600, flag: "wx" }); console.log(`Give this to the companies you work with: ${key}`);
  } else if (what === "start" && (a.length === 3 || a.length === 4)) {
    if (existsSync(a[1])) stop(`${a[1]} is there already`); const k = await mine(a[0]); write(a[1], await passAdd(passStart(a[2], a[3] ? { pieces: Number(a[3]) } : {}), k, k.name, "created", opt.at ?? stamp(), { country: opt.country, place: opt.place })); console.log("Started.");
  } else if (what === "add" && a.length === 3) { const k = await mine(a[0]), p = await whole(a[1]); write(a[1], await passAdd(p, k, k.name, a[2], opt.at ?? stamp(), { country: opt.country, place: opt.place, to: opt.to })); console.log("Added."); }
  else if (what === "join" && a.length === 3) { const r = passJoin(await whole(a[0]), await whole(a[1])); if (!r.pass) stop(`${says(r.why)}${r.line ? ` from line ${r.line}` : ""}`); write(a[2], r.pass); console.log(`Joined: ${r.pass.lines.length} lines.`); }
  else if (what === "epcis" && a.length === 2) { write(a[1], passToEpcis(await whole(a[0]))); console.log("Written."); }
  else stop("Use: node track-pass.mjs check | key | start | add | join | epcis (the first lines of this file explain each one)");
} catch (e) { stop(says(e.message)); }
