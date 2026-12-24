"""LynkDoc's search and answers for the cloud (build section 11; catalog/devdocs.v1.json), on the text files made by tools/devdocs_files.mjs:
the same pages, the same way of judging as ts/src/docslive.ts, in English. An answer is only ever a line of a page, with its page, or nothing."""
import json, math, os, re, unicodedata
from functools import lru_cache

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = json.load(open(os.path.join(ROOT, "catalog", "devdocs.v1.json"), encoding="utf-8")); L = REG["limits"]
SMALL = set(REG["small_words"]["en"].split())
ORIGIN = "https://lynkomni.com"


@lru_cache(maxsize=1)
def pages():
    """{id: {"title", "address", "text"}}: guides and lists by their name, an API as api/(its name)."""
    out = {}
    for folder, pre in (("docs", ""), ("api", "api/")):
        at = os.path.join(ROOT, "web", "site", "developers", folder)
        for f in sorted(os.listdir(at)):
            if not f.endswith(".md") or f == "skill.md": continue
            text = open(os.path.join(at, f), encoding="utf-8").read(); out[pre + f[:-3]] = {"title": text.split("\n", 1)[0][2:], "address": f"{ORIGIN}/developers/{folder}/{f[:-3]}", "text": text}
    return out


def words(s):
    out = []
    for w in re.findall(r"[^\W]+", unicodedata.normalize("NFKC", s).lower()):
        out.append(w)
        if "_" in w: out += [x for x in w.split("_") if x]
    return out
def same(a, b):
    if a == b: return True
    n, m = min(len(a), len(b)), max(len(a), len(b))
    if n < 4: return False
    if m - n <= 3 and (a.endswith(b) or b.endswith(a)): return True
    i = 0
    while i < n and a[i] == b[i]: i += 1
    return i >= max(4, math.ceil(m * 0.5))


@lru_cache(maxsize=1)
def index():
    lines, seen = [], {}
    for id_, p in pages().items():
        code = False
        for raw in p["text"].split("\n")[1:]:
            if raw.startswith("```"): code = not code; continue
            if code or not raw.strip() or raw.startswith(("#", "|---", "Read next:")): continue
            text = " · ".join(c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", raw)[1:-1]) if raw.startswith("|") else re.sub(r"^\d+\. ", "", raw)
            w = set(words(text)); lines.append((id_, text, w))
            for x in w: seen[x] = seen.get(x, 0) + 1
    return lines, seen


def _fit(q):
    lines, seen = index(); asked, found = 0.0, []
    for w in dict.fromkeys(words(q)):
        if len(w) < 2 or w in SMALL: continue
        near = [x for x in seen if same(w, x)]; n = sum(seen[x] for x in near)
        if n * 100 > L["common_percent"] * len(lines): continue
        worth = math.log2(1 + len(lines) / (n or 1)) * (3 if n and re.search(r"[\d_]", w) else 1); asked += worth
        if n: found.append((set(near), worth))
    return asked, found
def _score(q):
    asked, found = _fit(q[: L["question"]]); lines, _ = index()
    out = [(sum(v for near, v in found if near & w), id_, text) for id_, text, w in lines]
    return asked, sorted((x for x in out if x[0] > 0), key=lambda x: (-x[0], x[2]))
def find(q):
    """The pages that fit, best first: [{"page", "title", "address", "line"}]."""
    out = {}
    for _, id_, text in _score(q)[1]: out.setdefault(id_, {"page": id_, "title": pages()[id_]["title"], "address": pages()[id_]["address"], "line": text})
    return list(out.values())[: L["results"]]
def answer(q):
    """Lines of the pages, word for word, each with its page; [] when they do not answer."""
    asked, l = _score(q); out, seen = [], set()
    if not asked or not l or l[0][0] * 100 < L["least_match_percent"] * asked: return []
    for fit, id_, text in l:
        if fit < l[0][0] * 0.7 or len(out) >= L["answer_lines"]: break
        if text not in seen: seen.add(text); out.append({"page": id_, "title": pages()[id_]["title"], "address": pages()[id_]["address"], "line": text})
    return out
