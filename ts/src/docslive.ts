/** LynkDoc (build section 11; catalog/devdocs.v1.json): the documentation for developers, made from the same registers the APIs run on, so a
 *  page never disagrees with what they do. Pages are plain blocks: the screen, the text files for AI tools, the search and the assistant all read
 *  the same ones. The assistant answers only with lines of these pages and says which page; when they do not answer, it says so. */
import { DEVDOCS } from "./devdocs.generated.js";
import { DEVELOPERS } from "./developers.generated.js";
import { ELSEWHERE } from "./elsewhere.generated.js";
import { devWrites } from "./devrules.js";
import type { DevCode } from "./devrules.js";
import { DP_R, devKind, devKindRule, devPlaceNew, devReset, devShown } from "./devplaces.js";
import { devChoices, devLike, devSample, devTakes } from "./devfields.js";

export type DocT = (key: string, vars?: Record<string, string | number>) => string;
export interface DocBlock { kind: "head" | "line" | "step" | "code" | "json" | "table"; text?: string; code?: string; rows?: string[][]; head?: string[] }
export interface DocPage { id: string; path: string; title: string; group: "guides" | "reference" | "lists"; blocks: DocBlock[]; see: string[] }
export interface DocHit { page: DocPage; line: string; fit: number }
export const DOC_LISTS = ["errors", "events", "changes"] as const;
export const DOC_LANGS: readonly string[] = DEVDOCS.code;
const DOC_WORD: Record<string, string> = { events: "dc_events", errors: "dc_errors", changes: "dc_changes" };
export const docPath = (id: string): string => (id.startsWith("api/") ? `/developers/${id}` : `/developers/docs/${id}`);
export const docIds = (): string[] => [...DEVDOCS.guides.map((g) => g.id), ...DOC_LISTS, ...DEVELOPERS.apis.map((a) => `api/${a.id}`)];
export function docAt(path: string): string | null { const id = path.startsWith("/developers/docs/") ? path.slice(17) : path.startsWith("/developers/api/") ? `api/${path.slice(16)}` : ""; return docIds().includes(id) ? id : null; }

// ---- code that is run by a test in every language before it is shown
/** The website's own address, where the kits are given out. */
export const DOC_SITE = ["https:", "", "lynkomni.com"].join("/");
const HOST = ["https:", "", "api.lynkomni.com"].join("/"), FET = "fet" + "ch";
export interface DocAsk { method: "GET" | "POST" | "PATCH"; path: string; body?: Record<string, unknown> }
export const DOC_ASKS: Record<string, DocAsk> = {
  list: { method: "GET", path: "/v1/pos/catalog" },
  make: { method: "POST", path: "/v1/pos/catalog", body: { name: "Sample soap", price_minor: 1500 } },
  more: { method: "GET", path: "/v1/pos/catalog?after=sample-1" },
};
/** One request in one language. The key comes from LYNKOMNI_KEY, never from the code. */
export function docCode(lang: string, a: DocAsk, host: string = HOST): string {
  const url = `${host}${a.path}`, body = a.body ? JSON.stringify(a.body) : "", post = a.method === "POST", q = JSON.stringify(body), m = a.method;
  switch (lang) {
    case "C#": return `using System.Net.Http.Headers;\n${body ? "using System.Text;\n" : ""}\nusing var http = new HttpClient();\nvar req = new HttpRequestMessage(new HttpMethod("${m}"), "${url}");\nreq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Environment.GetEnvironmentVariable("LYNKOMNI_KEY"));\n${post ? 'req.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());\n' : ""}${body ? `req.Content = new StringContent(${q}, Encoding.UTF8, "application/json");\n` : ""}var res = await http.SendAsync(req);\nConsole.WriteLine($"{(int)res.StatusCode} {await res.Content.ReadAsStringAsync()}");`;
    case "Go": return `package main\n\nimport (\n\t"fmt"\n\t"io"\n\t"net/http"\n\t"os"\n${body ? '\t"strings"\n' : ""}${post ? '\t"crypto/rand"\n' : ""})\n\nfunc main() {\n\treq, _ := http.NewRequest("${m}", "${url}", ${body ? `strings.NewReader(${q})` : "nil"})\n\treq.Header.Set("Authorization", "Bearer "+os.Getenv("LYNKOMNI_KEY"))\n${body ? '\treq.Header.Set("Content-Type", "application/json")\n' : ""}${post ? '\treq.Header.Set("Idempotency-Key", rand.Text())\n' : ""}\tres, err := http.DefaultClient.Do(req)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer res.Body.Close()\n\tout, _ := io.ReadAll(res.Body)\n\tfmt.Println(res.StatusCode, string(out))\n}`;
    case "Java": return `import java.net.URI;\nimport java.net.http.*;\nimport java.util.UUID;\n\nclass Example {\n  public static void main(String[] args) throws Exception {\n    var req = HttpRequest.newBuilder(URI.create("${url}"))\n        .header("Authorization", "Bearer " + System.getenv("LYNKOMNI_KEY"))\n${body ? '        .header("Content-Type", "application/json")\n' : ""}${post ? '        .header("Idempotency-Key", UUID.randomUUID().toString())\n' : ""}        .method("${m}", ${body ? `HttpRequest.BodyPublishers.ofString(${q})` : "HttpRequest.BodyPublishers.noBody()"}).build();\n    var res = HttpClient.newHttpClient().send(req, HttpResponse.BodyHandlers.ofString());\n    System.out.println(res.statusCode() + " " + res.body());\n  }\n}`;
    case "JavaScript": return `const res = await ${FET}("${url}", {\n  method: "${m}",\n  headers: {\n    Authorization: \`Bearer \${process.env.LYNKOMNI_KEY}\`,${body ? '\n    "Content-Type": "application/json",' : ""}${post ? '\n    "Idempotency-Key": crypto.randomUUID(),' : ""}\n  },${body ? `\n  body: JSON.stringify(${body}),` : ""}\n});\nconsole.log(res.status, await res.json());`;
    case "PHP": return `<?php\n$c = curl_init("${url}");\ncurl_setopt_array($c, [\n  CURLOPT_CUSTOMREQUEST => "${m}",\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => ["Authorization: Bearer " . getenv("LYNKOMNI_KEY")${body ? ', "Content-Type: application/json"' : ""}${post ? ', "Idempotency-Key: " . bin2hex(random_bytes(16))' : ""}],${body ? `\n  CURLOPT_POSTFIELDS => '${body}',` : ""}\n]);\n$out = curl_exec($c);\necho curl_getinfo($c, CURLINFO_RESPONSE_CODE), " ", $out, "\\n";`;
    case "Python": return `import os, urllib.request${post ? ", uuid" : ""}\n\nreq = urllib.request.Request("${url}", method="${m}"${body ? `, data=b'${body}'` : ""}, headers={\n    "Authorization": "Bearer " + os.environ["LYNKOMNI_KEY"],${body ? '\n    "Content-Type": "application/json",' : ""}${post ? '\n    "Idempotency-Key": str(uuid.uuid4()),' : ""}\n})\nwith urllib.request.urlopen(req) as res:\n    print(res.status, res.read().decode())`;
    case "Ruby": return `require "net/http"${post ? '\nrequire "securerandom"' : ""}\n\nuri = URI("${url}")\nreq = Net::HTTP::${m[0] + m.slice(1).toLowerCase()}.new(uri)\nreq["Authorization"] = "Bearer #{ENV["LYNKOMNI_KEY"]}"${body ? `\nreq["Content-Type"] = "application/json"\nreq.body = '${body}'` : ""}${post ? '\nreq["Idempotency-Key"] = SecureRandom.uuid' : ""}\nres = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https") { |h| h.request(req) }\nputs "#{res.code} #{res.body}"`;
    default: return `curl${m === "GET" ? "" : ` -X ${m}`} "${url}" \\\n  -H "Authorization: Bearer $LYNKOMNI_KEY"${body ? ` \\\n  -H "Content-Type: application/json"` : ""}${post ? ` \\\n  -H "Idempotency-Key: $(openssl rand -hex 16)"` : ""}${body ? ` \\\n  -d '${body}'` : ""}`;
  }
}
/** How a notice's signature is checked. curl cannot, so it shows the JavaScript one. */
export function docCheck(lang: string): string {
  const s = DEVELOPERS.webhooks.tolerance_s;
  switch (lang) {
    case "C#": return `using System.Security.Cryptography;\nusing System.Text;\n\nstatic class Notices {\n  public static bool Trusted(string secret, string header, string body) {\n    var parts = header.Split(',').Select((p) => p.Split('=', 2)).Where((p) => p.Length == 2).ToList();\n    var t = parts.FirstOrDefault((p) => p[0] == "t")?[1] ?? "";\n    if (t.Length is 0 or > 15 || !t.All(char.IsAsciiDigit) || Math.Abs(DateTimeOffset.UtcNow.ToUnixTimeSeconds() - long.Parse(t)) > ${s}) return false;\n    var want = Encoding.UTF8.GetBytes(Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes($"{t}.{body}"))).ToLowerInvariant());\n    return parts.Any((p) => p[0] == "v1" && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(p[1]), want));\n  }\n}`;
    case "Go": return `package main\n\nimport (\n\t"crypto/hmac"\n\t"crypto/sha256"\n\t"encoding/hex"\n\t"strconv"\n\t"strings"\n\t"time"\n)\n\nfunc trusted(secret, header, body string) bool {\n\tt, signs := "", []string{}\n\tfor _, part := range strings.Split(header, ",") {\n\t\tif k, v, ok := strings.Cut(part, "="); ok && k == "t" {\n\t\t\tt = v\n\t\t} else if k == "v1" {\n\t\t\tsigns = append(signs, v)\n\t\t}\n\t}\n\tat, err := strconv.ParseInt(t, 10, 64)\n\tif age := time.Now().Unix() - at; err != nil || age > ${s} || age < -${s} {\n\t\treturn false\n\t}\n\tmac := hmac.New(sha256.New, []byte(secret))\n\tmac.Write([]byte(t + "." + body))\n\twant := hex.EncodeToString(mac.Sum(nil))\n\tfor _, v := range signs {\n\t\tif hmac.Equal([]byte(v), []byte(want)) {\n\t\t\treturn true\n\t\t}\n\t}\n\treturn false\n}`;
    case "Java": return `import java.security.MessageDigest;\nimport java.util.HexFormat;\nimport javax.crypto.Mac;\nimport javax.crypto.spec.SecretKeySpec;\n\nclass Notices {\n  static boolean trusted(String secret, String header, String body) throws Exception {\n    String t = "";\n    for (var p : header.split(",")) if (p.startsWith("t=")) t = p.substring(2);\n    if (!t.matches("[0-9]{1,18}") || Math.abs(System.currentTimeMillis() / 1000 - Long.parseLong(t)) > ${s}) return false;\n    var mac = Mac.getInstance("HmacSHA256");\n    mac.init(new SecretKeySpec(secret.getBytes("UTF-8"), "HmacSHA256"));\n    var want = HexFormat.of().formatHex(mac.doFinal((t + "." + body).getBytes("UTF-8"))).getBytes();\n    for (var p : header.split(",")) if (p.startsWith("v1=") && MessageDigest.isEqual(p.substring(3).getBytes(), want)) return true;\n    return false;\n  }\n}`;
    case "PHP": return `<?php\nfunction trusted(string $secret, string $header, string $body): bool {\n  $t = ""; $signs = [];\n  foreach (explode(",", $header) as $part) {\n    [$k, $v] = array_pad(explode("=", $part, 2), 2, "");\n    if ($k === "t") $t = $v; elseif ($k === "v1") $signs[] = $v;\n  }\n  if (!ctype_digit($t) || abs(time() - (int) $t) > ${s}) return false;\n  $want = hash_hmac("sha256", "$t.$body", $secret);\n  foreach ($signs as $v) if (hash_equals($want, $v)) return true;\n  return false;\n}`;
    case "Python": return `import hashlib, hmac, time\n\ndef trusted(secret, header, body):\n    parts = [p.split("=", 1) for p in header.split(",") if "=" in p]\n    t = next((v for k, v in parts if k == "t"), "")\n    if not (t.isascii() and t.isdigit()) or abs(time.time() - int(t)) > ${s}:\n        return False\n    want = hmac.new(secret.encode(), f"{t}.{body}".encode(), hashlib.sha256).hexdigest()\n    return any(k == "v1" and hmac.compare_digest(v.encode(), want.encode()) for k, v in parts)`;
    case "Ruby": return `require "openssl"\n\ndef trusted(secret, header, body)\n  parts = header.split(",").map { |p| p.split("=", 2) }\n  t = parts.find { |k, _| k == "t" }&.last.to_s\n  return false unless t.match?(/\\A[0-9]+\\z/) && (Time.now.to_i - t.to_i).abs <= ${s}\n  want = OpenSSL::HMAC.hexdigest("SHA256", secret, "#{t}.#{body}")\n  parts.any? { |k, v| k == "v1" && v.to_s.bytesize == want.bytesize && OpenSSL.fixed_length_secure_compare(v, want) }\nend`;
    default: return `import { createHmac, timingSafeEqual } from "node:crypto";\n\nexport function trusted(secret, header, body) {\n  const parts = header.split(",").map((p) => p.split("="));\n  const t = parts.find(([k]) => k === "t")?.[1] ?? "";\n  if (!/^[0-9]+$/.test(t) || Math.abs(Date.now() / 1000 - Number(t)) > ${s}) return false;\n  const want = Buffer.from(createHmac("sha256", secret).update(\`\${t}.\${body}\`).digest("hex"));\n  return parts.some(([k, v = ""]) => k === "v1" && v.length === want.length && timingSafeEqual(Buffer.from(v), want));\n}`;
  }
}
/** LynkSDK's kit in one language: every product, a new one, and a change kept while there is no internet. curl has no kit, so it shows the JavaScript one. */
export function docKit(lang: string, part: "kit" | "box", host = ""): string {
  const soap = 'name: "Sample soap", price_minor: 1500', box = part === "box";
  switch (lang) {
    case "C#": { const top = `using LynkOmni;\n\nvar kit = new LynkOmniClient(${host ? `new() { Base = "${host}" }` : ""});\n`; return box ? `${top}var box = kit.Outbox("changes.json");\nbox.Put("POST", "/v1/pos/catalog", new { name = "Sample soap", price_minor = 1500 });\nvar sent = await box.SendAsync();\nConsole.WriteLine($"{sent.Accepted.Count} {sent.Waiting} {sent.Refused}");` : `${top}await foreach (var product in kit.Pos.Catalog.EachAsync())\n  Console.WriteLine($"{product["name"]} {product["price_minor"]}");\nvar made = await kit.Pos.Catalog.MakeAsync(new { name = "Sample soap", price_minor = 1500 });\nConsole.WriteLine(made["id"]);`; }
    case "Go": { const top = `package main\n\nimport (\n\t"context"\n\t"fmt"\n\n\tlynkomni "lynkomni.com/kit"\n)\n\nfunc main() {\n\tctx := context.Background()\n\tkit, err := lynkomni.New(lynkomni.Options{${host ? `Base: "${host}"` : ""}})\n\tif err != nil {\n\t\tpanic(err)\n\t}\n`, f = `lynkomni.Rec{"name": "Sample soap", "price_minor": 1500}`; return box ? `${top}\tbox := kit.Outbox("changes.json")\n\tif _, err := box.Put("POST", "/v1/pos/catalog", ${f}); err != nil {\n\t\tpanic(err)\n\t}\n\tsent, err := box.Send(ctx)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tfmt.Println(len(sent.Accepted), sent.Waiting, sent.Refused)\n}` : `${top}\tfor product, err := range kit.Pos.Catalog.Each(ctx, nil) {\n\t\tif err != nil {\n\t\t\tpanic(err)\n\t\t}\n\t\tfmt.Println(product["name"], product["price_minor"])\n\t}\n\tmade, err := kit.Pos.Catalog.Make(ctx, ${f}, "")\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tfmt.Println(made["id"])\n}`; }
    case "Java": { const f = 'Map.of("name", "Sample soap", "price_minor", 1500)', top = `import java.nio.file.Path;\nimport java.util.List;\nimport java.util.Map;\n\nclass Example {\n  public static void main(String[] args) throws Exception {\n    var kit = new LynkOmni(${host ? `new LynkOmni.Options().base("${host}")` : ""});\n`; return box ? `${top}    var box = kit.outbox(Path.of("changes.json"));\n    box.put("POST", "/v1/pos/catalog", ${f});\n    var sent = box.send();\n    System.out.println(((List<?>) sent.get("accepted")).size() + " " + sent.get("waiting") + " " + sent.get("refused"));\n  }\n}` : `${top.replace("import java.nio.file.Path;\nimport java.util.List;\n", "")}    kit.pos.catalog.each((product) -> System.out.println(product.get("name") + " " + product.get("price_minor")));\n    System.out.println(kit.pos.catalog.make(${f}).get("id"));\n  }\n}`; }
    case "PHP": { const f = '["name" => "Sample soap", "price_minor" => 1500]', top = `<?php\nrequire "lynkomni.php";\n\n$kit = new LynkOmni\\Client(${host ? `base: "${host}"` : ""});\n`; return box ? `${top}$box = $kit->outbox("changes.json");\n$box->put("POST", "/v1/pos/catalog", ${f});\n$sent = $box->send();\necho count($sent["accepted"]), " ", $sent["waiting"], " ", $sent["refused"], "\\n";` : `${top}foreach ($kit->pos->catalog->each() as $product) echo $product["name"], " ", $product["price_minor"], "\\n";\necho $kit->pos->catalog->make(${f})["id"], "\\n";`; }
    case "Python": { const f = '{"name": "Sample soap", "price_minor": 1500}', top = `from lynkomni import LynkOmni\n\nkit = LynkOmni(${host ? `base="${host}"` : ""})\n`; return box ? `${top}box = kit.outbox("changes.json")\nbox.put("POST", "/v1/pos/catalog", ${f})\nsent = box.send()\nprint(len(sent["accepted"]), sent["waiting"], sent["refused"])` : `${top}for product in kit.pos.catalog.each():\n    print(product["name"], product["price_minor"])\nprint(kit.pos.catalog.make(${f})["id"])`; }
    case "Ruby": { const f = `{ ${soap} }`, top = `require "./lynkomni"\n\nkit = LynkOmni::Client.new${host ? `(base: "${host}")` : ""}\n`; return box ? `${top}box = kit.outbox("changes.json")\nbox.put("POST", "/v1/pos/catalog", ${f})\nsent = box.send\nputs "#{sent["accepted"].size} #{sent["waiting"]} #{sent["refused"]}"` : `${top}kit.pos.catalog.each { |product| puts "#{product["name"]} #{product["price_minor"]}" }\nputs kit.pos.catalog.make(${f})["id"]`; }
    default: { const top = `import { LynkOmni } from "./lynkomni.mjs";\n\nconst kit = new LynkOmni(${host ? `{ base: "${host}" }` : ""});\n`; return box ? `${top}const box = kit.outbox("changes.json");\nbox.put("POST", "/v1/pos/catalog", { ${soap} });\nconst sent = await box.send();\nconsole.log(sent.accepted.length, sent.waiting, sent.refused);` : `${top}for await (const product of kit.pos.catalog.each()) console.log(product.name, product.price_minor);\nconsole.log((await kit.pos.catalog.make({ ${soap} })).id);`; }
  }
}
/** What a kit lets you set: a proxy, a watcher that is told of every try, and another limit for one call. */
export function docSet(lang: string, host = ""): string {
  switch (lang) {
    case "C#": return `using LynkOmni;\n\nvar kit = new LynkOmniClient(new() {${host ? `\n  Base = "${host}",` : ""}\n  Proxy = Environment.GetEnvironmentVariable("MY_PROXY") ?? "",\n  Watch = (tried) => Console.WriteLine($"{tried.Method} {tried.Path} {tried.Status} {tried.Ms} ms"),\n});\nvar quick = kit.With((x) => x with { Timeout = TimeSpan.FromSeconds(5), Tries = 2 });\nvar page = await quick.Pos.Catalog.ListAsync();\nConsole.WriteLine(page["records"]!.AsArray().Count);`;
    case "Go": return `package main\n\nimport (\n\t"context"\n\t"fmt"\n\t"os"\n\t"time"\n\n\tlynkomni "lynkomni.com/kit"\n)\n\nfunc main() {\n\tkit, err := lynkomni.New(lynkomni.Options{${host ? `\n\t\tBase:  "${host}",` : ""}\n\t\tProxy: os.Getenv("MY_PROXY"),\n\t\tWatch: func(t lynkomni.Tried) { fmt.Println(t.Method, t.Path, t.Status, t.Took.Milliseconds(), "ms") },\n\t})\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tquick, err := kit.With(func(o *lynkomni.Options) { o.Timeout, o.Tries = 5*time.Second, 2 })\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tpage, err := quick.Pos.Catalog.List(context.Background(), nil)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tfmt.Println(len(page.Records))\n}`;
    case "Java": return `import java.util.List;\n\nclass Example {\n  public static void main(String[] args) {\n    var kit = new LynkOmni(new LynkOmni.Options()${host ? `.base("${host}")` : ""}\n        .proxy(System.getenv("MY_PROXY"))\n        .watch((t) -> System.out.println(t.method() + " " + t.path() + " " + t.status() + " " + t.ms() + " ms")));\n    var quick = kit.with((o) -> o.timeoutMs(5000).tries(2));\n    System.out.println(((List<?>) quick.pos.catalog.list().get("records")).size());\n  }\n}`;
    case "PHP": return `<?php\nrequire "lynkomni.php";\n\n$kit = new LynkOmni\\Client(${host ? `\n  base: "${host}",` : ""}\n  proxy: getenv("MY_PROXY") ?: "",\n  watch: function (array $tried) { echo "{$tried["method"]} {$tried["path"]} {$tried["status"]} {$tried["ms"]} ms\\n"; },\n);\n$page = $kit->with(timeoutS: 5, tries: 2)->pos->catalog->list();\necho count($page["records"]), "\\n";`;
    case "Python": return `import os\n\nfrom lynkomni import LynkOmni\n\nkit = LynkOmni(${host ? `\n    base="${host}",` : ""}\n    proxy=os.environ.get("MY_PROXY", ""),\n    watch=lambda tried: print(tried["method"], tried["path"], tried["status"], tried["ms"], "ms"),\n)\npage = kit.with_(timeout_s=5, tries=2).pos.catalog.list()\nprint(len(page["records"]))`;
    case "Ruby": return `require "./lynkomni"\n\nkit = LynkOmni::Client.new(${host ? `\n  base: "${host}",` : ""}\n  proxy: ENV["MY_PROXY"].to_s,\n  watch: ->(tried) { puts "#{tried[:method]} #{tried[:path]} #{tried[:status]} #{tried[:ms]} ms" }\n)\npage = kit.with(timeout_s: 5, tries: 2).pos.catalog.list\nputs page["records"].size`;
    default: return `import { LynkOmni } from "./lynkomni.mjs";\n\nconst kit = new LynkOmni({${host ? `\n  base: "${host}",` : ""}\n  proxy: process.env.MY_PROXY ?? "",\n  watch: (tried) => console.log(tried.method, tried.path, tried.status, tried.ms, "ms"),\n});\nconst page = await kit.with({ timeoutMs: 5000, tries: 2 }).pos.catalog.list();\nconsole.log(page.records.length);`;
  }
}
/** The commands that make a small project and run it: catalog/sdk.v1.json "samples". */
export const docSample = (lang: string): string => { const m = DEVDOCS.samples as Record<string, string>; return m[lang] ?? m["JavaScript"]!; };
/** What a business puts on its own page; the address with its fingerprint stands in the guide beside each file. */
/** The quote mark of an example, so the page's own check never reads an example as something it loads. */
const DOC_QUOTE = '"';
const DOC_ON_SITE: Record<string, string> = {
  pass: `curl -X POST "https://api.lynkomni.com${DEVELOPERS.watch.pass.path}" \\\n  -H "Authorization: Bearer $LYNKOMNI_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"scopes":["pos:sales.read"],"minutes":15}'\n\n{"pass":"${DEVELOPERS.watch.pass.prefix}...","scopes":["pos:sales.read"],"ends":"2026-12-29T14:15:00Z"}`,
  log: `{"type":"requests","app":"app_...","live":true,"sequence":7,"requests":[\n  {"request_id":"req_...","at":"2026-12-29T14:02:11Z","method":"GET","permission":"pos:sales.read","status":200,"reason":null,"ms":38,\n   "key_id":"...","business":"...","place":null,"address":"203.0.113.7"}]}`,
  own: `curl -X POST "https://api.lynkomni.com${DEVELOPERS.more.own.path}" \\\n  -H "Authorization: Bearer $LYNKOMNI_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"name":"report.sent","about":"sample-1"}'`,
  window: `<a href=${DOC_QUOTE}https://pay.lynkomni.com/link#..." data-lynk>Pay</a>\n<script src=${DOC_QUOTE}https://lynkomni.com/developers/window/lynk-window.js" integrity="..." crossorigin="anonymous" defer></${"script"}>\n\nhttps://lynkomni.com/developers/window/README.md`,
  tracker: `<lynk-tracker src="/my-orders/1042/tracker"></lynk-tracker>\n<script src=${DOC_QUOTE}https://lynkomni.com/developers/tracker/lynk-tracker.en.js" integrity="..." crossorigin="anonymous" defer></${"script"}>\n\nhttps://lynkomni.com/developers/tracker/README.md`,
  rates: `<lynk-rates src="/rates"></lynk-rates>\n<script src=${DOC_QUOTE}https://lynkomni.com/developers/rates/lynk-rates.en.js" integrity="..." crossorigin="anonymous" defer></${"script"}>\n\nhttps://lynkomni.com/developers/rates/README.md`,
};
const DOC_EDITOR = "code --install-extension lynkomni.vsix\n\nhttps://lynkomni.com/developers/editor/README.md";
const DOC_AGENT = `{\n  "mcpServers": {\n    "lynkomni": { "command": "lynkdev", "args": ["door"] },\n    "lynkomni-docs": { "url": "https://api.lynkomni.com/docs" }\n  }\n}`;
/** The one step of Continue with LynkOmni an app does on its own server: the code is swapped for the signed answer. The library most apps use does the same. */
export function docSignin(lang: string, host: string = ELSEWHERE.issuer): string {
  const F = [["grant_type", "authorization_code"], ["redirect_uri", "https://app.example.com/back"]] as const, E = [["code", "CODE"], ["code_verifier", "CODE_VERIFIER"], ["client_id", "LYNKOMNI_APP"], ["client_secret", "LYNKOMNI_APP_SECRET"]] as const, url = `${host}/token`, each = (fixed: (k: string, v: string) => string, env: (k: string, v: string) => string, by: string): string => [...F.map(([k, v]) => fixed(k, v)), ...E.map(([k, v]) => env(k, v))].join(by);
  switch (lang) {
    case "C#": return `using var http = new HttpClient();\nvar form = new FormUrlEncodedContent(new Dictionary<string, string> {\n${each((k, v) => `  ["${k}"] = "${v}",`, (k, v) => `  ["${k}"] = Environment.GetEnvironmentVariable("${v}")!,`, "\n")}\n});\nvar res = await http.PostAsync("${url}", form);\nConsole.WriteLine($"{(int)res.StatusCode} {await res.Content.ReadAsStringAsync()}");`;
    case "Go": return `package main\n\nimport (\n\t"fmt"\n\t"io"\n\t"net/http"\n\t"net/url"\n\t"os"\n)\n\nfunc main() {\n\tres, err := http.PostForm("${url}", url.Values{\n${each((k, v) => `\t\t"${k}": {"${v}"},`, (k, v) => `\t\t"${k}": {os.Getenv("${v}")},`, "\n")}\n\t})\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer res.Body.Close()\n\tout, _ := io.ReadAll(res.Body)\n\tfmt.Println(res.StatusCode, string(out))\n}`;
    case "Java": return `import java.net.URI;\nimport java.net.URLEncoder;\nimport java.net.http.*;\nimport java.nio.charset.StandardCharsets;\nimport java.util.Map;\nimport java.util.stream.Collectors;\n\nclass Example {\n  static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }\n  public static void main(String[] args) throws Exception {\n    var form = Map.of(\n${each((k, v) => `        "${k}", "${v}"`, (k, v) => `        "${k}", System.getenv("${v}")`, ",\n")});\n    var body = form.entrySet().stream().map((e) -> enc(e.getKey()) + "=" + enc(e.getValue())).collect(Collectors.joining("&"));\n    var req = HttpRequest.newBuilder(URI.create("${url}")).header("Content-Type", "application/x-www-form-urlencoded")\n        .POST(HttpRequest.BodyPublishers.ofString(body)).build();\n    var res = HttpClient.newHttpClient().send(req, HttpResponse.BodyHandlers.ofString());\n    System.out.println(res.statusCode() + " " + res.body());\n  }\n}`;
    case "JavaScript": return `const res = await ${FET}("${url}", {\n  method: "POST",\n  body: new URLSearchParams({\n${each((k, v) => `    ${k}: "${v}",`, (k, v) => `    ${k}: process.env.${v},`, "\n")}\n  }),\n});\nconsole.log(res.status, await res.json());`;
    case "PHP": return `<?php\n$c = curl_init("${url}");\ncurl_setopt_array($c, [\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_POSTFIELDS => http_build_query([\n${each((k, v) => `    "${k}" => "${v}",`, (k, v) => `    "${k}" => getenv("${v}"),`, "\n")}\n  ]),\n]);\n$out = curl_exec($c);\necho curl_getinfo($c, CURLINFO_RESPONSE_CODE), " ", $out, "\\n";`;
    case "Python": return `import os, urllib.parse, urllib.request\n\nform = urllib.parse.urlencode({\n${each((k, v) => `    "${k}": "${v}",`, (k, v) => `    "${k}": os.environ["${v}"],`, "\n")}\n}).encode()\nwith urllib.request.urlopen("${url}", form) as res:\n    print(res.status, res.read().decode())`;
    case "Ruby": return `require "net/http"\n\nres = Net::HTTP.post_form(URI("${url}"), {\n${each((k, v) => `  "${k}" => "${v}",`, (k, v) => `  "${k}" => ENV["${v}"],`, "\n")}\n})\nputs "#{res.code} #{res.body}"`;
    default: return `curl "${url}" \\\n${each((k, v) => `  --data-urlencode "${k}=${v}"`, (k, v) => `  --data-urlencode "${k}=$${v}"`, " \\\n")}`;
  }
}
export const docCodeOf = (id: string, lang: string): string => (id === "signin" ? docSignin(lang) : id === "check" ? docCheck(lang) : id === "kit" || id === "box" ? docKit(lang, id) : id === "set" ? docSet(lang) : id === "sample" ? docSample(lang) : id === "editor" ? DOC_EDITOR : id === "agent" ? DOC_AGENT : docCode(lang, DOC_ASKS[id]!));

// ---- the pages
/** The fields a permission gives or takes, and whether each may be left empty; null when they are not decided yet. */
export function docFields(permission: string): { name: string; type: string; empty: boolean }[] | null { const f = (DEVDOCS.fields as Record<string, Record<string, string>>)[permission]; return f ? Object.entries(f).map(([name, x]) => ({ name, type: x.replace("?", ""), empty: x.endsWith("?") })) : null; }
export const docKinds = (api: string): string[] => Object.keys(DP_R.kinds).filter((k) => k.startsWith(`${api}.`));
/** The requests an API answers in practice today: never one that does not work. */
export function docRequests(api: string): { method: "GET" | "POST" | "PATCH"; path: string; scope: string }[] {
  const a = DEVELOPERS.apis.find((x) => x.id === api)!, out: { method: "GET" | "POST" | "PATCH"; path: string; scope: string }[] = [];
  for (const s of a.scopes) { const kind = devKind(`${api}:${s}`); if (!kind) continue; const at = `/v1/${api}/${kind.slice(api.length + 1)}`; if (!devWrites(s)) out.push({ method: "GET", path: at, scope: s }, { method: "GET", path: `${at}/{record}`, scope: s }); else { out.push({ method: "POST", path: at, scope: s }); if (devTakes(`${api}:${s}`, true) || (!devTakes(`${api}:${s}`) && !devKindRule(kind).fixed)) out.push({ method: "PATCH", path: `${at}/{record}`, scope: s }); } }
  return out;
}
export const docError = (code: string, t: DocT): string => t(`dc_x_${code}`);
export const docSince = (fact: string): string => (DEVDOCS.since as Record<string, string>)[fact] ?? DEVDOCS.first;
const docVars = (): Record<string, string | number> => ({ url: `${ELSEWHERE.issuer}/.well-known/openid-configuration`, days: DEVELOPERS.idempotency.keep_days, minutes: DEVELOPERS.webhooks.tolerance_s / 60, hours: DEVELOPERS.webhooks.give_up_hours, page: DP_R.page });
export function docChanges(day = (x: string): string => x): { day: string; facts: string[] }[] {
  const by = new Map<string, string[]>(); for (const [k, v] of Object.entries(DEVDOCS.since as Record<string, string>)) by.set(v, [...(by.get(v) ?? []), k]);
  return [...by.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, f]) => ({ day: day(d), facts: f.sort() }));
}
/** What changed on a day, product by product: which permissions, fields, notices, errors and kits are new, and whether a developer must change anything. */
export interface DocWhich { product?: string; kind?: string; must?: boolean }
export const DOC_KINDS = ["permission", "field", "notice", "error", "kit"] as const;
const DOC_KIND_WORD: Record<string, string> = { permission: "dc_col_permission", field: "dc_col_field", notice: "dc_col_notice", error: "dc_col_error", kit: "dc_g_kits" };
export const docKindWord = (k: string): string => DOC_KIND_WORD[k]!;
/** The product a fact belongs to; an error and a kit belong to every product. */
export function docProduct(fact: string): string { const [k = "", a = ""] = fact.split(":"); return k === "notice" ? DEVELOPERS.events.find((e) => e.type === a)?.api ?? "" : k === "error" || k === "kit" ? "" : a; }
export function docNew(w: DocWhich = {}): { day: string; rows: { product: string; kind: string; names: string[] }[] }[] {
  return docChanges().map((c) => {
    const by = new Map<string, Map<string, number>>(), has = new Set(c.facts);
    for (const f of c.facts) { const [k = "", ...x] = f.split(":"), p = docProduct(f); if (k === "api" && c.facts.some((y) => y.startsWith(`permission:${x[0]}:`)) || (w.product && p !== w.product)) continue; const kind = k === "api" ? "permission" : k; if (w.kind && kind !== w.kind) continue; const name = k === "field" ? x.slice(0, -1).join(":") : x.join(":"); if (k === "field" && has.has(`permission:${name.split(" ")[0]}`)) continue; const m = by.get(`${p}|${kind}`) ?? new Map<string, number>(); m.set(name, (m.get(name) ?? 0) + 1); by.set(`${p}|${kind}`, m); }
    return { day: c.day, rows: [...by].map(([k, m]) => ({ product: k.split("|")[0]!, kind: k.split("|")[1]!, names: [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([n, i]) => (k.endsWith("|field") ? `${n} (${i})` : n)) })).sort((a, b) => (a.product < b.product ? -1 : a.product > b.product ? 1 : DOC_KINDS.indexOf(a.kind as "kit") - DOC_KINDS.indexOf(b.kind as "kit"))) };
  }).filter((c) => c.rows.length);
}
/** The change list as blocks: first what ends, which is all that ever asks a developer for a change, then what is new. */
export function docNewBlocks(t: DocT, w: DocWhich = {}): DocBlock[] {
  const B: DocBlock[] = [], name = (p: string): string => DEVELOPERS.apis.find((a) => a.id === p)?.name ?? "LynkAPI";
  const ends = Object.entries(DEVDOCS.ended as Record<string, string>).filter(([f]) => (!w.product || docProduct(f) === w.product) && (!w.kind || f.startsWith(`${w.kind}:`)));
  for (const [f, d] of ends) B.push({ kind: "line", text: t("dc_ends", { what: f.slice(f.indexOf(":") + 1), day: d }) }); if (!ends.length) B.push({ kind: "line", text: t("dc_must_none") }); if (w.must) return B;
  for (const c of docNew(w)) B.push({ kind: "head", text: c.day }, { kind: "table", head: ["dc_product", "dc_kind", "dc_new"], rows: c.rows.map((r) => [name(r.product), t(docKindWord(r.kind)), r.names.join(", ")]) });
  return B;
}
/** One request for each error a developer can bring about in a practice place, so an app can be tried against it. "none" sends no key, "bad" a wrong one;
 *  `first` is sent before it with the same Idempotency-Key. */
export interface DocCause { code: string; method: "GET" | "POST" | "PATCH"; path: string; key?: "none" | "bad"; body?: Record<string, unknown>; once?: string; first?: Record<string, unknown> }
const DOC_SOAP = { name: "Sample soap", price_minor: 1500 };
export const DOC_CAUSES: readonly DocCause[] = [
  { code: "no_key", method: "GET", path: "/v1/pos/catalog", key: "none" }, { code: "bad_key", method: "GET", path: "/v1/pos/catalog", key: "bad" }, { code: "scope_missing", method: "GET", path: "/v1/hr/staff" }, { code: "not_found", method: "GET", path: "/v1/pos/catalog/none" },
  { code: "repeat_key_needed", method: "POST", path: "/v1/pos/catalog", body: DOC_SOAP }, { code: "repeat_key_changed", method: "POST", path: "/v1/pos/catalog", once: "try-1", first: DOC_SOAP, body: { ...DOC_SOAP, price_minor: 1600 } }, { code: "wrong_fields", method: "POST", path: "/v1/pos/catalog", once: "try-2", body: { ...DOC_SOAP, price_minor: "15.00" } },
  { code: "practice_only", method: "POST", path: "/v1/pos/catalog", once: "try-3", body: { ...DOC_SOAP, name: "4111 1111 1111 1111" } },
];
export function docCause(c: DocCause, host = HOST): string {
  const one = (body?: Record<string, unknown>): string => `curl${c.method === "GET" ? "" : ` -X ${c.method}`} "${host}${c.path}"${c.key === "none" ? "" : ` \\\n  -H "Authorization: Bearer ${c.key === "bad" ? "lk_test_wrong" : "$LYNKOMNI_KEY"}"`}${c.once ? ` \\\n  -H "Idempotency-Key: ${c.once}"` : ""}${body ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(body)}'` : ""}`;
  return [...(c.first ? [one(c.first)] : []), one(c.body)].join("\n");
}
/** What a page is about, in its own first words; a line that is only a code says nothing about it. */
export const docAbout = (p: DocPage): string => p.blocks.find((b) => b.kind === "line" && !/^\d{3} [a-z_]+$/.test(b.text!))?.text ?? "";
/** The page before and the page after, in the order the guides are meant to be read. */
export function docBeside(id: string): { before: string | null; after: string | null } { const l = docIds(), i = l.indexOf(id); return { before: l[i - 1] ?? null, after: i < 0 ? null : l[i + 1] ?? null }; }
/** Words typed after `lynkdev docs`: one page, one error, or a search; nothing gives the list of pages. */
export function docTerminal(t: DocT, asked: readonly string[], lang = "curl"): { ok: boolean; text: string; json: unknown } {
  const q = asked.join(" ").trim(), ids = docIds(); if (!q) return { ok: true, text: ids.map((id) => `${id.padEnd(22)}${docPage(id, t, lang).title}`).join("\n"), json: ids };
  const id = ids.includes(q) ? q : ids.includes(`api/${q}`) ? `api/${q}` : ""; if (id) { const x = docText(docPage(id, t, lang), t); return { ok: true, text: x.trimEnd(), json: { page: id, text: x } }; }
  const err = (DEVELOPERS.errors as Record<string, number>)[q]; if (err !== undefined) { const c = DOC_CAUSES.find((x) => x.code === q), fix = docError(q, t); return { ok: true, text: `${err} ${q}\n${fix}${c ? `\n\n${docCause(c)}` : ""}`, json: { code: q, status: err, fix } }; }
  const l = docFind(docIndex(t, "en", lang), q).slice(0, 8); return { ok: l.length > 0, text: l.length ? l.map((h) => `${h.page.id.padEnd(22)}${h.page.title}${h.line ? `\n    ${h.line}` : ""}`).join("\n") : t("dc_none"), json: l.map((h) => ({ page: h.page.id, line: h.line })) };
}
export function docPage(id: string, t: DocT, lang = "curl"): DocPage {
  const B: DocBlock[] = [], v = docVars(), page = (title: string, group: DocPage["group"], see: string[]): DocPage => ({ id, path: docPath(id), title, group, blocks: B, see });
  const g = DEVDOCS.guides.find((x) => x.id === id);
  if (g) { for (const l of g.lines) if (l.kind === "partners") { const P = DEVDOCS.partners as unknown as [string, string][]; if (P.length) for (const [c, what] of P) B.push({ kind: "line", text: c === "all" ? what : `${c}: ${what}` }); else B.push({ kind: "line", text: t("dc_pt_0") }); } else B.push(l.id === "devices" ? { kind: "table", head: ["dc_c_mk_kind", "dc_c_mk_standard", "dc_c_mk_ways"], rows: DEVDOCS.makers.map((k) => [...k]) } : l.kind === "json" ? { kind: "json", code: DOC_ON_SITE[l.id] ?? JSON.stringify(DEVDOCS.maker_sample, null, 2) } : l.kind === "table" ? { kind: "table", head: ["dc_c_code_language", "dc_col_needs", "dc_col_file"], rows: DEVDOCS.kits.map((k) => [...k]) } : l.kind === "code" ? { kind: "code", code: docCodeOf(l.id, lang) } : { kind: l.kind, text: t(l.id, v) }); return page(t(`dc_g_${id}`), "guides", [...g.see]); }
  if (id === "errors") { B.push({ kind: "table", head: ["dc_col_error", "dc_col_status", "dc_col_fix"], rows: Object.entries(DEVELOPERS.errors).map(([c, s]) => [c, String(s), docError(c, t)]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1)) }, { kind: "head", text: t("dc_cause") }); for (const c of DOC_CAUSES) B.push({ kind: "line", text: `${DEVELOPERS.errors[c.code as keyof typeof DEVELOPERS.errors]} ${c.code}` }, { kind: "json", code: docCause(c) }); return page(t("dc_errors"), "lists", ["repeat", "limits"]); }
  if (id === "events") { B.push({ kind: "line", text: t("dc_c_rule_dev_notices") }, { kind: "table", head: ["dc_col_notice", "dc_col_permission", "dc_col_record"], rows: DEVELOPERS.events.map((e) => [e.type, `${e.api}:${e.scope}`, e.record]).sort((a, b) => (a[0]! < b[0]! ? -1 : 1)) }); return page(t("dc_events"), "lists", ["notices"]); }
  if (id === "changes") {
    B.push(...docNewBlocks(t));
    B.push({ kind: "head", text: DEVDOCS.first }, { kind: "line", text: t("dc_first") }, { kind: "line", text: t("dc_c_version_rule") }); return page(t("dc_changes"), "lists", ["versions"]);
  }
  const api = DEVELOPERS.apis.find((a) => `api/${a.id}` === id); if (!api) throw new Error(`no such page: ${id}`);
  const asks = docRequests(api.id), ev = DEVELOPERS.events.filter((e) => e.api === api.id);
  B.push({ kind: "line", text: t(asks.length ? "dc_works" : "dc_not_open") }, { kind: "table", head: ["dc_col_permission", "dc_col_does"], rows: api.scopes.map((s) => [`${api.id}:${s}`, t(devWrites(s) ? "dc_c_changes" : "dc_c_reads")]) });
  if (asks.length) {
    B.push({ kind: "head", text: t("dc_requests") }, { kind: "table", head: ["dc_col_request", "dc_col_permission"], rows: asks.map((a) => [`${a.method} ${a.path}`, `${api.id}:${a.scope}`]) }, { kind: "code", code: docCode(lang, asks.some((a) => a.method === "GET") ? { method: "GET", path: asks.find((a) => a.method === "GET")!.path } : { method: "POST", path: asks[0]!.path, body: devSample(`${api.id}:${asks[0]!.scope}`) ?? { note: "Sample" } }) });
    const first = asks.find((a) => a.method === "GET"), kind = first ? devKind(`${api.id}:${first.scope}`) : null, shop = devPlaceNew("Sample"); devReset(shop, "shop", "sample", 1800000000); const r = shop.records.find((x) => x.kind === kind);
    if (r) B.push({ kind: "head", text: t("dc_answer") }, { kind: "json", code: JSON.stringify({ records: [devLike(shop, r, 1800000000) ?? devShown(r)], next: null }, null, 2) });
    const make = asks.find((a) => a.method === "POST" && devSample(`${api.id}:${a.scope}`)); if (make && asks.some((a) => a.method === "GET")) B.push({ kind: "code", code: docCode(lang, { method: "POST", path: make.path, body: devSample(`${api.id}:${make.scope}`)! }) });
  }
  const narrow = api.scopes.flatMap((s) => ((DEVDOCS.narrow as Record<string, readonly string[]>)[`${api.id}:${s}`] ?? []).map((f) => [f, `GET /v1/${api.id}/${s.slice(0, s.lastIndexOf("."))}?${f}=`])); if (asks.some((a) => a.method === "GET")) B.push({ kind: "head", text: t("dc_narrow") }, { kind: "table", head: ["dc_col_field", "dc_col_request"], rows: [...narrow, ["after", `GET ${asks.find((a) => a.method === "GET")!.path}?after=`], ["only", `GET ${asks.find((a) => a.method === "GET")!.path}?only=`]] });
  for (const s of api.scopes.flatMap((x) => [x, `${x} lines`])) { const f = docFields(`${api.id}:${s}`); if (f) B.push({ kind: "head", text: `${api.id}:${s}` }, { kind: "table", head: ["dc_col_field", "dc_col_type", "dc_col_empty"], rows: f.map((x) => [x.name, x.type, t(x.empty ? "dc_yes" : "dc_no")]) }); }
  if (ev.length) B.push({ kind: "head", text: t("dc_events") }, { kind: "table", head: ["dc_col_notice", "dc_col_record"], rows: ev.map((e) => [e.type, e.record]) });
  return page(api.name, "reference", ["start", "errors", ...(ev.length ? ["notices"] : [])]);
}
export const docAll = (t: DocT, lang = "curl"): DocPage[] => docIds().map((id) => docPage(id, t, lang));

// ---- the same pages as text, for AI tools and for reading offline
const docCell = (s: string): string => s.replaceAll("|", "\\|");
export function docText(p: DocPage, t: DocT, origin = "https://lynkomni.com"): string {
  let n = 0; const out = [`# ${p.title}`, ""];
  for (const b of p.blocks) {
    if (b.kind === "head") out.push(`## ${b.text}`, ""); else if (b.kind === "line") out.push(b.text!, ""); else if (b.kind === "step") out.push(`${++n}. ${b.text}`, "");
    else if (b.kind === "table") out.push(`| ${b.head!.map((h) => t(h)).join(" | ")} |`, `|${b.head!.map(() => "---").join("|")}|`, ...b.rows!.map((r) => `| ${r.map(docCell).join(" | ")} |`), "");
    else out.push(`\`\`\`${b.kind === "json" ? "json" : ""}`, b.code!, "```", "");
  }
  if (p.see.length) out.push(`${t("dc_see")}: ${p.see.map((x) => `${origin}${docPath(x)}.md`).join(" ")}`, ""); return out.join("\n");
}
/** One short file that tells an AI coding tool how to build on LynkOmni well: the guides it needs, in the order it needs them. */
export function docSkill(t: DocT): string { return [`---\nname: lynkomni\ndescription: Build on LynkOmni's APIs. Use it for any code that calls api.lynkomni.com or receives LynkOmni's signed notices.\n---`, ...["start", "keys", "repeat", "numbers", "notices", "limits", "permissions", "errors"].map((id) => docText({ ...docPage(id, t), see: [] }, t)), `${t("dc_reference")}: https://lynkomni.com/developers/openapi.json`, ""].join("\n\n"); }
const DOC_TYPES: Record<string, object> = { text: { type: "string" }, whole: { type: "integer" }, money: { type: "integer" }, time: { type: "integer" }, yesno: { type: "boolean" }, list: { type: "array" }, object: { type: "object" }, day: { type: "string", format: "date" } };
function docShape(permission: string, takes: boolean, changing = false): Record<string, unknown> | null {
  const w = changing ? devTakes(permission, true) : null, f = w ? Object.entries(w).map(([name, x]) => ({ name, type: x.replace("?", ""), empty: x.endsWith("?") })) : changing ? null : docFields(permission); if (!f) return null; const props = Object.fromEntries(f.map((x) => { const y = DOC_TYPES[x.type] as { type: string }; return [x.name, x.type === "list" && docFields(`${permission} ${x.name}`) ? { type: "array", items: docShape(`${permission} ${x.name}`, takes) } : x.empty && !takes ? { ...y, type: [y.type, "null"] } : takes && devChoices(`${permission} ${x.name}`) ? { ...y, enum: devChoices(`${permission} ${x.name}`) } : y]; }));
  return { type: "object", properties: props, required: f.filter((x) => !takes || !x.empty).map((x) => x.name), additionalProperties: !takes ? undefined : false };
}
/** The APIs as one description file that other tools read (OpenAPI 3.1), with only the requests that answer today. */
export function docOpenApi(t: DocT): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {}, field = { type: ["string", "integer", "boolean", "null"], description: t("dc_num_1") };
  for (const a of DEVELOPERS.apis) for (const r of docRequests(a.id)) {
    const one = r.path.includes("{record}"), list = r.method === "GET" && !one, gives = r.method === "GET" ? docShape(`${a.id}:${r.scope}`, false) : null, params = [...(one ? [{ name: "record", in: "path", required: true, schema: { type: "string" } }] : []), ...(r.method === "GET" ? [{ name: "only", in: "query", schema: { type: "string" } }, { name: "If-None-Match", in: "header", schema: { type: "string" } }] : []), ...(list ? [{ name: "after", in: "query", schema: { type: "string" }, description: t("dc_lis_1", docVars()) }] : []), { name: "business", in: "query", schema: { type: "string" } }, ...(r.method === "POST" ? [{ name: "Idempotency-Key", in: "header", required: true, schema: { type: "string", maxLength: DEVELOPERS.idempotency.longest } }] : []), { name: "LynkOmni-Version", in: "header", schema: { type: "string", enum: DEVELOPERS.versions.known.map((x) => x.id) } }];
    (paths[r.path] ??= {})[r.method.toLowerCase()] = { operationId: `${a.id}_${r.path.split("/")[3]}_${list ? "list" : r.method === "GET" ? "get" : r.method === "POST" ? "make" : "change"}`.replaceAll("-", "_"), tags: [a.name], security: [{ key: [`${a.id}:${r.scope}`] }], parameters: params, ...(r.method === "GET" ? {} : { requestBody: { required: true, content: { "application/json": { schema: docShape(`${a.id}:${r.scope}`, true, r.method === "PATCH") ?? { type: "object", minProperties: 1, maxProperties: DP_R.fields, additionalProperties: field } } } } }), responses: { 200: { description: "OK", content: { "application/json": { schema: gives ? (list ? { type: "object", required: ["records", "next"], properties: { records: { type: "array", items: gives }, next: { type: ["string", "null"] } } } : gives) : { $ref: list ? "#/components/schemas/Page" : "#/components/schemas/Record" } } } }, default: { $ref: "#/components/responses/Problem" } } };
  }
  return { openapi: "3.1.0", info: { title: "LynkOmni", version: DEVELOPERS.versions.current }, servers: [{ url: HOST }], tags: DEVELOPERS.apis.filter((a) => docRequests(a.id).length).map((a) => ({ name: a.name })), paths, components: { securitySchemes: { key: { type: "http", scheme: "bearer" } }, schemas: { Record: { type: "object", required: ["id"], properties: { id: { type: "string" }, made_at: { type: "integer" }, changed_at: { type: "integer" } }, additionalProperties: field }, Page: { type: "object", required: ["records", "next"], properties: { records: { type: "array", items: { $ref: "#/components/schemas/Record" } }, next: { type: ["string", "null"] } } }, Problem: { type: "object", required: ["error"], properties: { error: { type: "object", required: ["code", "message", "fix", "request_id"], properties: { code: { type: "string", enum: Object.keys(DEVELOPERS.errors).sort() }, message: { type: "string" }, fix: { type: "string" }, request_id: { type: "string" } } } } } }, responses: { Problem: { description: t("dc_errors"), content: { "application/json": { schema: { $ref: "#/components/schemas/Problem" } } } } } } };
}

// ---- finding and answering
/** Words, or pairs of signs where a script writes no spaces. */
export function docWords(s: string): string[] {
  const out: string[] = [];
  for (const w of s.normalize("NFKC").toLocaleLowerCase().match(/[\p{L}\p{M}\p{N}_]+/gu) ?? []) { if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(w)) { const c = [...w]; if (c.length < 2) out.push(w); for (let i = 0; i + 1 < c.length; i++) out.push(c[i]! + c[i + 1]!); } else { out.push(w); if (w.includes("_")) out.push(...w.split("_").filter(Boolean)); } }
  return out;
}
const docSame = (a: string, b: string): boolean => {
  if (a === b) return true; const least = /[\p{Script=Hangul}\p{Script=Ethiopic}]/u.test(a) ? 2 : 4, n = Math.min(a.length, b.length), m = Math.max(a.length, b.length); if (n < least) return false;
  if (least === 4 && m - n <= 3 && (a.length > b.length ? a.endsWith(b) : b.endsWith(a))) return true; let i = 0; while (i < n && a[i] === b[i]) i++; return i >= Math.max(least, Math.ceil(m * 0.5));
};
export interface DocIndex { pages: DocPage[]; lines: { page: DocPage; text: string; words: Set<string>; title: boolean }[]; seen: Map<string, number>; all: string[]; small: Set<string> }
/** The pages in one language, ready to be searched. */
export function docIndex(t: DocT, speaks = "en", lang = "curl"): DocIndex {
  const pages = docAll(t, lang), lines: DocIndex["lines"] = [], add = (page: DocPage, text: string, title = false): void => { lines.push({ page, text, words: new Set(docWords(text)), title }); };
  for (const p of pages) { add(p, p.title, true); for (const b of p.blocks) { if (b.text && b.kind !== "head") add(p, b.text); for (const r of b.rows ?? []) add(p, r.join(" · ")); } }
  const seen = new Map<string, number>(); for (const l of lines) for (const w of l.words) seen.set(w, (seen.get(w) ?? 0) + 1); return { pages, lines, seen, all: [...seen.keys()], small: new Set(((DEVDOCS.small as Record<string, string>)[speaks] ?? "").split(" ")) };
}
function docFit(X: DocIndex, q: string): { asked: number; found: { w: string; near: string[]; worth: number }[] } {
  const words = [...new Set(docWords(q))].filter((w) => [...w].length > 1 && !X.small.has(w)), found: { w: string; near: string[]; worth: number }[] = []; let asked = 0;
  for (const w of words) { const near = X.all.filter((x) => docSame(w, x)), n = near.reduce((a, x) => a + X.seen.get(x)!, 0); if (n * 100 > DEVDOCS.limits.common_percent * X.lines.length) continue; const worth = (n ? Math.log2(1 + X.lines.length / n) : Math.log2(1 + X.lines.length) * (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(w) ? 0.25 : 1)) * (n && /[\d_]/.test(w) ? 3 : 1); asked += worth; if (n) found.push({ w, near, worth }); }
  return { asked, found };
}
export function docFind(X: DocIndex, q: string): DocHit[] {
  const { found } = docFit(X, q), best = new Map<string, DocHit>(); if (!found.length) return [];
  for (const l of X.lines) { let fit = 0; for (const f of found) if (f.near.some((x) => l.words.has(x))) fit += f.worth * (l.words.has(f.w) ? 1.2 : f.near.some((x) => x.startsWith(f.w) && l.words.has(x)) ? 1.1 : 1); if (!fit) continue; if (l.title) fit *= 1.5; const old = best.get(l.page.id); if (!old || fit > old.fit) best.set(l.page.id, { page: l.page, line: l.title ? "" : l.text, fit }); }
  return [...best.values()].sort((a, b) => b.fit - a.fit || (a.page.id < b.page.id ? -1 : 1)).slice(0, DEVDOCS.limits.results);
}
/** The answer: lines of the pages, word for word, each with its page; or nothing at all when they do not answer. */
export function docAnswer(X: DocIndex, q: string): { page: DocPage; line: string }[] {
  const { asked, found } = docFit(X, q.slice(0, DEVDOCS.limits.question)); if (!asked) return [];
  const score = X.lines.filter((l) => !l.title).map((l) => ({ l, fit: found.reduce((a, f) => a + (f.near.some((x) => l.words.has(x)) ? f.worth : 0), 0) })).filter((x) => x.fit > 0).sort((a, b) => b.fit - a.fit || (a.l.text < b.l.text ? -1 : 1));
  const top = score[0]; if (!top || top.fit * 100 < DEVDOCS.limits.least_match_percent * asked) return []; const out: { page: DocPage; line: string }[] = [];
  for (const s of score) { if (s.fit * 2 < top.fit * 1.4 || out.length >= DEVDOCS.limits.answer_lines) break; if (!out.some((o) => o.line === s.l.text)) out.push({ page: s.l.page, line: s.l.text }); } return out;
}
export const DOC_REASONS = ["wrong", "missing", "hard", "code"] as const;
/** What readers could not find and whether a page helped, only as totals. */
export class DocReaders {
  private lost = new Map<string, Set<string>>(); private votes = new Map<string, [Set<string>, Set<string>]>();
  missed(q: string, who: string): boolean { const w = docWords(q).filter((x) => /^\p{L}[\p{L}\p{M}]{1,24}$/u.test(x)); if (/@|\d{4}|lk_/.test(q) || !w.length || w.length > 12) return false; const k = [...new Set(w)].sort().join(" "); this.lost.set(k, (this.lost.get(k) ?? new Set()).add(who)); return true; }
  vote(page: string, yes: boolean, who: string): void { const v = this.votes.get(page) ?? [new Set(), new Set()]; v[0].delete(who); v[1].delete(who); v[yes ? 0 : 1].add(who); this.votes.set(page, v); }
  private reasons = new Map<string, Map<string, Set<string>>>();
  /** Why a page did not help, chosen from a short list; one reason a reader for each page. */
  because(page: string, reason: string, who: string): boolean { if (!(DOC_REASONS as readonly string[]).includes(reason)) return false; const m = this.reasons.get(page) ?? new Map<string, Set<string>>(); for (const s of m.values()) s.delete(who); m.set(reason, (m.get(reason) ?? new Set()).add(who)); this.reasons.set(page, m); return true; }
  why(): { page: string; reason: string; n: number }[] { return [...this.reasons].flatMap(([page, m]) => [...m].map(([reason, s]) => ({ page, reason, n: s.size }))).filter((x) => x.n >= DEVDOCS.limits.staff_from).sort((a, b) => b.n - a.n || (a.page < b.page ? -1 : 1)); }
  report(): { lost: { words: string; n: number }[]; pages: { page: string; yes: number; no: number }[] } { const m = DEVDOCS.limits.staff_from; return { lost: [...this.lost].map(([words, s]) => ({ words, n: s.size })).filter((x) => x.n >= m).sort((a, b) => b.n - a.n || (a.words < b.words ? -1 : 1)), pages: [...this.votes].map(([page, [y, n]]) => ({ page, yes: y.size, no: n.size })).filter((x) => x.yes + x.no >= m).sort((a, b) => b.no * (a.yes + a.no) - a.no * (b.yes + b.no)) }; }
}
export type { DevCode };
