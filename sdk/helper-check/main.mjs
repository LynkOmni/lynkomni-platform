// ---- the command
const { hpCheck, hpNonce, hpShow } = PART["helperproof.js"];
const [what, ...rest] = process.argv.slice(2), opt = {}, a = []; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith("--")) opt[rest[i].slice(2)] = rest[++i]; else a.push(rest[i]);
const stop = (why) => { console.error(why); process.exit(2); }, read = (f) => { try { return readFileSync(f, "utf8").trim(); } catch { stop(`${f} could not be read`); } }, json = (f) => { try { return JSON.parse(read(f)); } catch { stop(`${f} is not JSON`); } };
const SAYS = { acts_for: "The helper acts for its owner and may do this.", not_heard: "The proof is good. Whether the owner stopped it since, only LynkOmni can say: ask before you act.", unknown: "LynkOmni did not sign this proof. Do not rely on it.", not_the_holder: "Whoever showed this proof does not hold the helper's key, or answered another question.", too_old: "This answer is more than five minutes old. Ask again with a fresh number.", ended: "The proof has ended or has not begun.", not_allowed: "The helper may not do this.", over_limit: "This is over the helper's limit." };
const asked = () => {
  if (!opt.nonce || !opt.to || !opt.act) stop("Say --nonce, --to and --act."); const q = { nonce: opt.nonce, to: opt.to, act: opt.act };
  if (opt.minor !== undefined) { if (!/^\d{1,15}$/.test(opt.minor) || !/^[A-Z]{3}$/.test(opt.currency ?? "")) stop("An amount is whole minor units with its currency: --minor 40000 --currency XAF"); q.minor = Number(opt.minor); q.currency = opt.currency; } return q;
};
const now = opt.now === undefined ? Math.floor(Date.now() / 1000) : Number(opt.now);
if (what === "nonce") console.log(hpNonce());
else if (what === "check" && a.length === 2) {
  const keys = json(a[1]); if (!Array.isArray(keys) || keys.some((k) => typeof k !== "string")) stop(`${a[1]} is not a list of keys`); const { word, proof: p } = await hpCheck(read(a[0]), keys, asked(), now);
  console.log(SAYS[word]); if (p) console.log(`\nfor     @${p.for}\nmay     ${p.does.join(", ")}\nup to   ${p.most ? `${p.most.minor} ${p.most.currency} (minor units)` : "no money"}\nuntil   ${new Date(p.until * 1000).toISOString()}`); process.exit(word === "acts_for" ? 0 : word === "not_heard" ? 3 : 1);
} else if (what === "key" && a.length === 1) {
  if (existsSync(a[0])) stop(`${a[0]} is there already; a new key would replace it`); const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), pub = Buffer.from(await crypto.subtle.exportKey("raw", k.publicKey)).toString("base64url");
  writeFileSync(a[0], `${JSON.stringify({ pub, secret: Buffer.from(await crypto.subtle.exportKey("pkcs8", k.privateKey)).toString("base64") }, null, 1)}\n`, { mode: 0o600, flag: "wx" }); console.log(`Give this public key to the helper's owner: ${pub}`);
} else if (what === "show" && a.length === 2) {
  const key = await crypto.subtle.importKey("pkcs8", Buffer.from(json(a[0]).secret ?? "", "base64"), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]).catch(() => stop(`${a[0]} is not a helper's key`)); console.log(await hpShow(read(a[1]), key, asked(), now));
} else stop("Use: node helper-check.mjs nonce | check | key | show (the first lines of this file explain each one)");
