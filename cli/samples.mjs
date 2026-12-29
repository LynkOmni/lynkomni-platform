// Small projects that already work: `lynkdev sample` writes the folder, `lynkdev run` starts a program with the practice shop beside it.
// The programs are sdk/samples, the kits sdk/kits, and what is run how is catalog/sdk.v1.json "samples".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const repo = new URL("../sdk/", import.meta.url), pack = new URL("./dist/sdk/", import.meta.url), HOME = existsSync(repo) ? repo : pack;
const REG = JSON.parse(readFileSync(existsSync(repo) ? new URL("../catalog/sdk.v1.json", import.meta.url) : new URL("sdk.v1.json", pack), "utf8")), S = REG.samples;
const text = (p) => readFileSync(new URL(p, HOME), "utf8"), fill = (s, x) => s.replace(/\{(id|Id|folder)\}/g, (_, k) => x[k]), J = (v) => `${JSON.stringify(v, null, 2)}\n`;
const lang = (w) => REG.kits.find((k) => [k.id, k.name.toLowerCase()].includes(w.toLowerCase()));

export const samplesList = () => `Projects\n${S.list.map((x) => `${x.id.padEnd(9)} ${x.does}`).join("\n")}\n\nLanguages\n${REG.kits.map((k) => `${k.name.padEnd(11)} ${k.needs}`).join("\n")}\n\nMake one: lynkdev sample invoice python`;

/** The files of one project, by name. */
export function sampleFiles(id, language, folder) {
  const k = lang(language), sample = S.list.find((x) => x.id === id), run = S.run[k.id], x = { id, Id: id[0].toUpperCase() + id.slice(1), folder }, notices = id === "notices", command = (notices && run.notices ? run.notices : run.command).map((c) => fill(c, x)), before = (run.before ?? []).map((c) => fill(c, x)), main = fill(run.file, x), ask = ["lynkdev", "run", ...(notices ? ["--notices"] : []), ...command].join(" ");
  const out = { [main]: text(`samples/${k.id}/${main}`) };
  for (const f of k.files) out[k.id === "go" ? `kit/${f}` : f] = text(`kits/${k.id}/${f}`);
  if (k.id === "go") out["go.mod"] = `module ${folder}\n\ngo 1.24\n\nrequire lynkomni.com/kit v0.0.0\n\nreplace lynkomni.com/kit => ./kit\n`;
  if (k.id === "csharp") out[`${folder}.csproj`] = `<Project Sdk="Microsoft.NET.Sdk">\n  <PropertyGroup>\n    <OutputType>Exe</OutputType>\n    <TargetFramework>net8.0</TargetFramework>\n    <Nullable>enable</Nullable>\n    <ImplicitUsings>enable</ImplicitUsings>\n    <UseAppHost>false</UseAppHost>\n    <!-- No package is needed, so nothing is asked over the internet. Take the next line out when you add one. -->\n    <NuGetAudit>false</NuGetAudit>\n  </PropertyGroup>\n</Project>\n`;
  out[".gitignore"] = ".env\nwaiting.json*\nseen.txt\nbuild/\nbin/\nobj/\n__pycache__/\n";
  const practice = "LynkOmni practice", start = "Run with the practice shop", make = "Build", shell = (label, args, more = {}) => ({ label, type: "shell", command: args[0], args: args.slice(1), problemMatcher: [], ...more });
  const building = run.debug?.build ?? (before.length ? before : null), first = [...(building ? [make] : []), practice];
  out[".vscode/tasks.json"] = J({ version: "2.0.0", tasks: [
    shell(start, ask.split(" "), { group: { kind: "test", isDefault: true }, ...(before.length ? { dependsOn: make } : {}) }),
    shell(practice, ["lynkdev", "run", "--env", ".env", ...(notices ? ["--notices"] : [])], { isBackground: true, problemMatcher: { owner: "lynkdev", pattern: { regexp: "^$" }, background: { activeOnStart: true, beginsPattern: "^Starting", endsPattern: "^Ready" } } }),
    ...(building ? [shell(make, building)] : []), ...(first.length > 1 ? [{ label: "Before", dependsOn: first }] : [])] });
  if (run.debug) { const { build: _, ...debug } = run.debug; out[".vscode/launch.json"] = J({ version: "0.2.0", configurations: [{ name: start, request: "launch", ...Object.fromEntries(Object.entries(debug).map(([a, b]) => [a, fill(b, x)])), cwd: "${workspaceFolder}", envFile: "${workspaceFolder}/.env", preLaunchTask: first.length > 1 ? "Before" : practice }] }); }
  out["README.md"] = `# ${sample.does}\n\n${k.name} (${k.needs}). Everything here is practice: no real business is reached, and it works without internet.\n\n## Run it\n\n\`\`\`\n${before.length ? `${before.join(" ")}\n` : ""}${ask}\n\`\`\`\n\n${notices ? "Then make something happen, in another window:\n\n```\nlynkdev happen pos.sales\n```\n" : id === "invoice" ? "Give your own customer and amount after it: sample-4 2500. The amount is in the smallest unit.\n" : "Give a day after it to count from that day: 2026-12-01.\n"}\n## In your code editor\n\nOpen this folder. ${run.debug ? "Press F5: the practice shop starts, and your program with it. Editors that read .vscode/launch.json do the same." : `Choose Run Task, then "${start}". Editors that read .vscode/tasks.json do the same.`}\n\n## With a real business\n\nPut the live key in LYNKOMNI_KEY on your server and leave LYNKOMNI_BASE out. A key is a secret: keep it out of your code and out of any page or app your customers have in their hands.\n\nThe documentation: https://lynkomni.com/developers/docs or \`lynkdev docs\`\n`;
  return { files: out, command, before, ask, name: k.name, main };
}
export const envText = (e) => Object.entries(e).map(([k, v]) => `${k}=${v}\n`).join("");
export const practiceEnv = (key, secret, port = S.port) => ({ LYNKOMNI_KEY: key, LYNKOMNI_BASE: `http://localhost:${port}`, ...(secret ? { LYNKOMNI_SECRET: secret } : {}) });
export const NOTICES = `http://localhost:${S.notices_port}/notices`, PORT = S.port;

/** Writes a project into a new folder; nothing that is there is ever written over. */
export function makeSample(words, env) {
  const [id = "", language = "", where = ""] = words; if (!id) return { code: 0, text: samplesList(), json: { projects: S.list.map((x) => x.id), languages: REG.kits.map((k) => k.id) } };
  const no = (text, code) => ({ code: 1, text, json: { error: { code, message: text } } });
  if (!S.list.some((x) => x.id === id)) return no(`There is no project "${id}".\n\n${samplesList()}`, "unknown_sample"); if (!lang(language)) return no(`${language ? `There is no kit for "${language}"` : "Name the language"}.\n\n${samplesList()}`, "unknown_language");
  const to = resolve(where || `lynk-${id}-${lang(language).id}`), folder = basename(to).replace(/[^A-Za-z0-9_-]/g, "-").replace(/^[^A-Za-z]+/, "") || "sample"; if (existsSync(to)) return no(`${to} is already there. Name another folder: lynkdev sample ${id} ${language} my-folder`, "exists");
  const made = sampleFiles(id, language, folder), all = { ...made.files, ".env": envText(env()) };
  for (const [f, t] of Object.entries(all)) { const at = join(to, f); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, t, { mode: f === ".env" ? 0o600 : 0o644, flag: "wx" }); }
  return { code: 0, text: `${made.main} and its kit are in ${to}\n\nRun it:\n  cd ${where || basename(to)}\n${made.before.length ? `  ${made.before.join(" ")}\n` : ""}  ${made.ask}`, json: { folder: to, files: Object.keys(all).sort(), run: made.ask, before: made.before } };
}
