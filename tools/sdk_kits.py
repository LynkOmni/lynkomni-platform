"""Writes the lists of APIs, records and fields into every LynkSDK kit (sdk/kits), and the copies the website gives out, from catalog/sdk.v1.json,
catalog/apis.v1.json and catalog/api-fields.v1.json: python3 tools/sdk_kits.py (--check says when something is out of date)."""
import hashlib, json, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import api_fields as F, developers as D, practice as P  # noqa: E402

K = json.load(open(os.path.join(ROOT, "catalog", "sdk.v1.json"), encoding="utf-8"))
HOME, SITE = os.path.join(ROOT, "sdk", "kits"), os.path.join(ROOT, "web", "site", "developers", "sdks")
js = lambda v: json.dumps(v, ensure_ascii=False)
def ident(s): return re.sub(r"[.-]", "_", s)
def camel(s, first=True): w = re.split(r"[._-]", s); return "".join(x[:1].upper() + x[1:] if i or first else x for i, x in enumerate(w))


def table():
    """Every API with its kinds of records and what may be done with them: l list, g get, m make, c change, r read as one answer."""
    out = {}
    for a in D.APIS.values():
        for s in a["scopes"]:
            full, kind = f"{a['id']}:{s}", P.kind_of(f"{a['id']}:{s}"); rec = s.rsplit(".", 1)[0]
            if s.endswith((".events", ".check")) or "." not in s or rec in ("tracking", "webhooks", "usage"): continue
            ways = "r" if kind is None else "".join(sorted("m" + ("c" if full in F.F["changes"] or full not in F.F["takes"] and not P.P["kinds"].get(kind, {}).get("fixed") else "") if D.is_write(s) else "lg"))
            old = out.setdefault(a["id"], {}).get(rec, ""); out[a["id"]][rec] = "".join(c for c in "lgmcr" if c in old + ways)
    return {k: v for k, v in out.items() if v}
T = table()
API_NAME = {a["id"]: a["name"] for a in D.APIS.values()}
N = {"API_VERSION": D.REG["versions"]["current"], "KIT_VERSION": K["kit_version"], "TRIES": K["tries"], "FIRST_WAIT_MS": K["first_wait_ms"], "LONGEST_WAIT_MS": K["longest_wait_ms"], "TOLD_WAIT_S": K["longest_told_wait_s"], "TIMEOUT_S": K["timeout_s"], "KEPT": K["kept_answers"], "TOLERANCE_S": D.REG["webhooks"]["tolerance_s"]}
LISTS = {"RETRY": K["retry_status"], "RETRY_CODES": K["retry_codes"], "NEVER": K["never_retry_codes"]}


def javascript():
    return [f"export const {k} = {js(v)};" if k.endswith("VERSION") else f"const {k} = {js(v)};" for k, v in {**N, **LISTS, "SAYS": K["says"]}.items()] + ["const APIS = {"] + [f"  {js(a)}: {js(r)}," for a, r in T.items()] + ["};"]
def python():
    return [f"{k} = {js(v)}" for k, v in {**N, **LISTS, "SAYS": K["says"]}.items()] + ["APIS = {"] + [f"    {js(a)}: {js(r)}," for a, r in T.items()] + ["}"]
def ruby():
    h = lambda d: "{ " + ", ".join(f"{js(k)} => {js(v)}" for k, v in d.items()) + " }.freeze"
    return [f"{k} = {js(v)}{'.freeze' if isinstance(v, (list, str)) else ''}" for k, v in {**N, **LISTS}.items()] + [f"SAYS = {h(K['says'])}", "APIS = {"] + [f"  {js(a)} => {h(r)}," for a, r in T.items()] + ["}.freeze"]
def php():
    h = lambda d: "[" + ", ".join(f"{js(k)} => {js(v)}" for k, v in d.items()) + "]"
    return [f"const {k} = {js(v)};" for k, v in {**N, **LISTS}.items()] + [f"const SAYS = {h(K['says'])};", "const APIS = ["] + [f"  {js(a)} => {h(r)}," for a, r in T.items()] + ["];"]
def java():
    out = [f"public static final String {k} = {js(v)};" if isinstance(v, str) else f"static final int {k} = {v};" for k, v in N.items()]
    out += [f"static final Set<Integer> RETRY = Set.of({', '.join(map(str, LISTS['RETRY']))});"] + [f"static final Set<String> {k} = Set.of({', '.join(map(js, LISTS[k]))});" for k in ("RETRY_CODES", "NEVER")]
    out += ["static final Map<String, String[]> SAYS = Map.of(" + ", ".join(f"{js(k)}, new String[] {{{js(a)}, {js(b)}}}" for k, (a, b) in K["says"].items()) + ");"]
    for a, r in T.items(): out.append(f"public final class {camel(a)}Api {{ " + " ".join(f"public final Records {camel(n, False)} = new Records({js(a)}, {js(n)}, {js(w)});" for n, w in r.items()) + " }"); out.append(f"public final {camel(a)}Api {camel(a, False)} = new {camel(a)}Api();")
    return out
GO = {"text": "string", "day": "string", "whole": "int64", "money": "int64", "time": "int64", "yesno": "bool", "list": "[]any", "object": "map[string]any"}
CS = {"text": "string", "day": "string", "whole": "long", "money": "long", "time": "long", "yesno": "bool", "list": "JsonArray", "object": "JsonObject"}
def shapes():
    """The typed records: what each built permission gives and takes, and the lines inside them."""
    out = []
    for part, tail in (("inside", ""), ("gives", ""), ("takes", " new"), ("changes", " change")):
        for k, f in F.F[part].items():
            scope, _, inner = k.partition(" "); base = scope.replace(":", "_").rsplit(".", 1)[0]
            if part == "inside": tail = " new" if D.is_write(scope) else ""
            out.append((camel(base) + camel(inner) + camel(tail.strip()), f, {n: camel(base) + camel(n) + ("New" if tail else "") for n in f if f"{k} {n}" in F.F["inside"]}))
    return out
def go():
    out = [f"const {('APIVersion' if k == 'API_VERSION' else 'KitVersion' if k == 'KIT_VERSION' else {'TRIES': 'tries', 'FIRST_WAIT_MS': 'firstWaitMS', 'LONGEST_WAIT_MS': 'longestWaitMS', 'TOLD_WAIT_S': 'toldWaitS', 'TIMEOUT_S': 'timeoutS', 'KEPT': 'keptAnswers', 'TOLERANCE_S': 'toleranceS'}[k])} = {js(v)}" for k, v in N.items()]
    out += [f"var retry = []int{{{', '.join(map(str, LISTS['RETRY']))}}}", f"var retryCodes = []string{{{', '.join(map(js, LISTS['RETRY_CODES']))}}}", f"var never = []string{{{', '.join(map(js, LISTS['NEVER']))}}}", "var says = map[string][2]string{"] + [f"\t{js(k)}: {{{js(a)}, {js(b)}}}," for k, (a, b) in K["says"].items()] + ["}", "", "// Apis are LynkOmni's APIs.", "type Apis struct {"]
    out += [f"\t{camel(a)} {camel(a)}API" for a in T] + ["}"] + [f"type {camel(a)}API struct{{ {'; '.join(camel(n) + ' Records' for n in r)} }}" for a, r in T.items()] + ["", "func apis(c *Client) Apis {", "\tr := func(api, name, ways string) Records { return Records{c, api, name, ways} }", "\treturn Apis{"]
    out += [f"\t\t{camel(a)}: {camel(a)}API{{{', '.join(f'{camel(n)}: r({js(a)}, {js(n)}, {js(w)})' for n, w in r.items())}}}," for a, r in T.items()] + ["\t}", "}", ""]
    for name, f, inner in shapes():
        t = lambda n, k: ("[]" + inner[n]) if n in inner else ("*" if k.endswith("?") and GO[k.rstrip("?")][0] not in "[m" else "") + GO[k.rstrip("?")]
        out += [f"type {name} struct {{"] + [f"\t{camel(n)} {t(n, k)} `json:\"{n}{',omitempty' if k.endswith('?') else ''}\"`" for n, k in f.items()] + ["}"]
    return out
def csharp():
    pc = {"API_VERSION": "ApiVersion", "KIT_VERSION": "KitVersion", "TRIES": "Tries", "FIRST_WAIT_MS": "FirstWaitMs", "LONGEST_WAIT_MS": "LongestWaitMs", "TOLD_WAIT_S": "ToldWaitS", "TIMEOUT_S": "TimeoutS", "KEPT": "Kept", "TOLERANCE_S": "ToleranceS"}
    out = ["public static class Kit {"] + [f"  public const {'string' if isinstance(v, str) else 'int'} {pc[k]} = {js(v)};" for k, v in N.items()] + [f"  internal static readonly int[] Retry = {{ {', '.join(map(str, LISTS['RETRY']))} }};"] + [f"  internal static readonly string[] {n} = {{ {', '.join(map(js, LISTS[k]))} }};" for k, n in (("RETRY_CODES", "RetryCodes"), ("NEVER", "Never"))]
    out += ["  internal static readonly Dictionary<string, string[]> Says = new() { " + ", ".join(f"[{js(k)}] = new[] {{ {js(a)}, {js(b)} }}" for k, (a, b) in K["says"].items()) + " };", "}"]
    out += [f"public sealed class {camel(a)}Api {{ " + " ".join(f"public Records {camel(n)} {{ get; }}" for n in r) + f" internal {camel(a)}Api(LynkOmniClient k) {{ " + " ".join(f"{camel(n)} = new(k, {js(a)}, {js(n)}, {js(w)});" for n, w in r.items()) + " } }" for a, r in T.items()]
    out += ["public sealed partial class LynkOmniClient {"] + [f"  public {camel(a)}Api {camel(a)} {{ get; private set; }} = null!;" for a in T] + ["  void Fill() { " + " ".join(f"{camel(a)} = new(this);" for a in T) + " }", "}"]
    return out
WRITERS = {"csharp": csharp, "go": go, "java": java, "javascript": javascript, "php": php, "python": python, "ruby": ruby}


def dts():
    ts = {"text": "string", "day": "string", "whole": "number", "money": "number", "time": "number", "yesno": "boolean", "list": "unknown[]", "object": "Record<string, unknown>"}
    o = ["// The types of LynkOmni's kit. Written by tools/sdk_kits.py: do not edit by hand.", "export type Query = Record<string, string | number | undefined>;", "export interface Page<T> { records: T[]; next: string | null }"]
    for name, f, inner in shapes():
        typ = lambda n, k: f"{inner[n]}[]" if n in inner else (" | ".join(js(c) for c in pick) if (pick := next((F.CHOICES[c] for c in F.CHOICES if camel(c.split(" ")[0].replace(":", "_").rsplit(".", 1)[0]) + "New" == name and c.split(" ")[1:] == [n]), None)) else ts[k.rstrip("?")])
        new = name.endswith(("New", "Change")); o.append(f"export interface {name} {{ " + "; ".join(f"{n}{'?' if new and k.endswith('?') else ''}: {typ(n, k)}{' | null' if k.endswith('?') else ''}" for n, k in f.items()) + " }")
    known = {n for n, _, _ in shapes()}; way = {"l": "list(query?: Query): Promise<Page<{G}>>; each(query?: Query): AsyncGenerator<{G}>", "g": "get(id: string, query?: Query): Promise<{G}>", "m": "make(fields: {N}, options?: { repeatKey?: string }): Promise<{A}>", "c": "change(id: string, fields: {C}, options?: { repeatKey?: string }): Promise<{A}>", "r": "read(query?: Query): Promise<Record<string, unknown>>"}
    free = "Record<string, unknown>"; o.append("export interface Apis {")
    for a, r in T.items():
        rows = []
        for n, w in r.items():
            b = camel(f"{a}_{n}"); g = {"G": b if b in known else free, "N": b + "New" if b + "New" in known else free, "C": b + "Change" if b + "Change" in known else free}; g["A"] = g["G"]
            rows.append(f"{ident(n)}: {{ " + "; ".join(re.sub(r"\{([GNCA])\}", lambda m: g[m.group(1)], way[c]) for c in w) + " }")
        o.append(f"  /** {API_NAME[a]}: https://lynkomni.com/developers/api/{a} */\n  {ident(a)}: {{ " + "; ".join(rows) + " };")   # shown where a code editor shows help
    return "\n".join(o + ["}", "export interface Options { key?: string; base?: string; business?: string; version?: string; tries?: number; timeoutMs?: number; firstWaitMs?: number; /** The address of a proxy, such as http://proxy.example.com:3128. */ proxy?: string; /** Told of every try; it never sees the key. */ watch?: ((tried: Tried) => void) | null; /** The name and version of your app, such as MyShop/1.2: LynkOmni sees it beside your requests. */ app?: string; /** Your own fetch, for your own certificates or tests. */ fetch?: typeof globalThis.fetch | null }", "/** One try of a request: status 0 means there was no connection. */", "export interface Tried { method: string; path: string; status: number; ms: number; try: number; requestId: string }", "export class LynkOmniError extends Error { status: number; code: string; reason: string; fix: string; fields: string[]; requestId: string }",
        "export interface Waiting { method: string; path: string; fields: Record<string, unknown>; repeat: string; code?: string; why?: string }", "export interface Outbox { put(method: \"POST\" | \"PATCH\", path: string, fields: object): string; readonly waiting: Waiting[]; readonly refused: Waiting[]; send(): Promise<{ accepted: { repeat: string; answer: Record<string, unknown> }[]; waiting: number; refused: number }> }",
        "export interface LynkOmni extends Apis {}", "export class LynkOmni { constructor(options?: Options); with(other: Options): LynkOmni; request(method: string, path: string, options?: { query?: Query; fields?: object; repeatKey?: string }): Promise<Record<string, unknown>>; outbox(file: string): Outbox }", "export const API_VERSION: string; export const KIT_VERSION: string;",
        "export function trusted(secret: string, header: string | null | undefined, body: string, now?: number): boolean;", "/** A signature as LynkOmni makes it, for your own tests. */", "export function sign(secret: string, body: string, now?: number): string;", "export function notice(secret: string, header: string | null | undefined, body: string, now?: number): { id: string; type: string; [more: string]: unknown };", ""])
def pyi():
    pt = {"text": "str", "day": "str", "whole": "int", "money": "int", "time": "int", "yesno": "bool", "list": "list[Any]", "object": "dict[str, Any]"}
    o = ["# The types of LynkOmni's kit. Written by tools/sdk_kits.py: do not edit by hand.", "from typing import Any, Callable, Generic, Iterator, Literal, NotRequired, Sequence, TypedDict, TypeVar", "import os", ""]
    for name, f, inner in shapes():
        new = name.endswith(("New", "Change")); o.append(f"class {name}(TypedDict):")
        for n, k in f.items():
            pick = next((F.CHOICES[c] for c in F.CHOICES if camel(c.split(" ")[0].replace(":", "_").rsplit(".", 1)[0]) + "New" == name and c.split(" ")[1:] == [n]), None); t = f"list[{inner[n]}]" if n in inner else f"Literal[{', '.join(map(js, pick))}]" if pick else pt[k.rstrip("?")]
            t += " | None" if k.endswith("?") else ""; o.append(f"    {n}: {f'NotRequired[{t}]' if new and k.endswith('?') else t}")
    known = {n for n, _, _ in shapes()}; o += ["", "G = TypeVar(\"G\")", "class Page(TypedDict, Generic[G]):", "    records: list[G]", "    next: str | None", ""]; free = "dict[str, Any]"
    for a, r in T.items():
        for n, w in r.items():
            b = camel(f"{a}_{n}"); g = b if b in known else free; new = b + "New" if b + "New" in known else free; ch = b + "Change" if b + "Change" in known else free
            m = {"l": [f"def list(self, **query: Any) -> Page[{g}]: ...", f"def each(self, **query: Any) -> Iterator[{g}]: ..."], "g": [f"def get(self, id: str, **query: Any) -> {g}: ..."], "m": [f"def make(self, fields: {new}, repeat_key: str | None = None) -> {g}: ..."], "c": [f"def change(self, id: str, fields: {ch}, repeat_key: str | None = None) -> {g}: ..."], "r": ["def read(self, **query: Any) -> dict[str, Any]: ..."]}
            o += [f"class _{b}:"] + [f"    {x}" for c in w for x in sorted(m[c], reverse=True)]                        # each before list: inside the class the name list is the method from then on
        o += [f"class _{camel(a)}:"] + [f"    {ident(n)}: _{camel(f'{a}_{n}')}" for n in r]
    return "\n".join(o + ["", "API_VERSION: str", "KIT_VERSION: str", "class LynkOmniError(Exception):", "    status: int", "    code: str", "    reason: str", "    fix: str", "    fields: list[str]", "    request_id: str", "class Sent(TypedDict):", "    accepted: list[dict[str, Any]]", "    waiting: int", "    refused: int",
        "class Outbox:", "    def put(self, method: Literal[\"POST\", \"PATCH\"], path: str, fields: Any) -> str: ...", "    @property", "    def waiting(self) -> list[dict[str, Any]]: ...", "    @property", "    def refused(self) -> list[dict[str, Any]]: ...", "    def send(self) -> Sent: ...", "class LynkOmni:"] + [x for a in T for x in (f"    {ident(a)}: _{camel(a)}", f'    """{API_NAME[a]}: https://lynkomni.com/developers/api/{a}"""')] +
        ["    base: str", "    business: str", "    def __init__(self, key: str | None = None, base: str = ..., business: str = ..., version: str = ..., tries: int = ..., timeout_s: float = ..., first_wait_ms: int = ..., proxy: str = ..., watch: Callable[[dict[str, Any]], object] | None = None, app: str = ..., opener: Callable[..., Any] | None = None) -> None: ...", "    def with_(self, **other: Any) -> LynkOmni: ...", "    aio: Any", "    def request(self, method: str, path: str, query: dict[str, Any] | None = None, fields: Any = None, repeat_key: str | None = None) -> dict[str, Any]: ...", "    def outbox(self, file: str | os.PathLike[str]) -> Outbox: ...",
        "def trusted(secret: str, header: str | None, body: str | bytes, now: float | None = None) -> bool: ...", "def sign(secret: str, body: str | bytes, now: float | None = None) -> str: ...", "def notice(secret: str, header: str | None, body: str | bytes, now: float | None = None) -> dict[str, Any]: ...", ""])


def build():
    out, marks = {}, []
    for k in K["kits"]:
        for f in k["files"]:
            p = os.path.join(HOME, k["id"], f)
            if f.endswith(".d.mts"): text = dts()
            elif f.endswith(".pyi"): text = pyi()
            else:
                text = open(p, encoding="utf-8").read()
                if "<register>" in text:
                    m = re.search(r"^([ \t]*)(//|#) <register>\n.*?^[ \t]*(//|#) </register>\n", text, re.S | re.M); pad, c = m.group(1), m.group(2)
                    text = text[:m.start()] + f"{pad}{c} <register>\n{pad}{c} Written by tools/sdk_kits.py from LynkOmni's registers: do not edit by hand.\n" + "".join(f"{pad}{x}\n" if x else "\n" for x in WRITERS[k["id"]]()) + f"{pad}{c} </register>\n" + text[m.end():]
            if f.endswith(".go"): text = subprocess.run(["gofmt"], input=text, capture_output=True, text=True, check=True).stdout     # Go's own layout, so nobody's tool changes the file
            out[p] = text; out[os.path.join(SITE, k["id"], f)] = text; marks.append(f"{hashlib.sha256(text.encode()).hexdigest()}  {k['id']}/{f}")
    out[os.path.join(SITE, "sha256.txt")] = "\n".join(marks) + "\n"; return out
def main(check=False):
    if not shutil.which("gofmt"): print("gofmt is needed to write the Go kit the way Go wants it"); return 0 if check else 1
    out = build(); stale = [os.path.relpath(p, ROOT) for p, s in out.items() if not os.path.exists(p) or open(p, encoding="utf-8").read() != s]
    if check:
        if stale: print("out of date, run python3 tools/sdk_kits.py:", *stale)
        return 1 if stale else 0
    for p, s in out.items(): os.makedirs(os.path.dirname(p), exist_ok=True); open(p, "w", encoding="utf-8").write(s)
    print(f"wrote {len(K['kits'])} kits, {sum(map(len, T.values()))} kinds of records"); return 0


if __name__ == "__main__": sys.exit(main("--check" in sys.argv))
