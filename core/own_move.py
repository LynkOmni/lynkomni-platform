"""Moving to LynkSupport from another help desk (SUPPORT, every option on screen, 2026-12-29): the file is read here, its columns are found by their names, each row is
checked before anything joins, and old tickets are kept in a list of their own. The reference; ts/src/ownmove.ts is the same (contract/vectors/own-move.v1.json,
python3 tools/own_move_vectors.py). Numbers and rules: catalog/support-plans.v1.json, desk.move.

An address or a phone number in a file is never taken over: words pass the desk's own cleaning, and a column of addresses is not among the fields."""
import html
import re

from core.support_plan import PLANS, limit

R = PLANS["desk"]["move"]
MAIL = re.compile(r"[^\s<>()\[\],;:\"']+@[^\s<>()\[\],;:\"']+\.[A-Za-z]{2,}")
PHONE = re.compile(r"\+[0-9][0-9 ().-]{6,}[0-9]")
key = lambda x: re.sub(r"[^a-z0-9]", "", str(x).lower())


def kept(tier, own):
    """How many days this desk keeps a solved ticket: its own rule or its plan's history, the shorter one; 0 keeps all."""
    m = limit(tier, "history_months"); return min([x for x in (own, m * 31 if m else 0) if x], default=0)


def rows(text):
    """The rows of a file; a cell in quotes may hold the separator, quotes and several lines."""
    text = text.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n"); head = re.sub(r'"[^"]*"', "", text).split("\n")[0]
    sep = max("\t;,", key=lambda c: (head.count(c), "\t;,".index(c) * -1)); out, row, cur, q, i = [], [], "", False, 0
    while i < len(text):
        c = text[i]
        if q:
            if c == '"' and text[i + 1:i + 2] == '"': cur += '"'; i += 1
            elif c == '"': q = False
            else: cur += c
        elif c == '"' and not cur.strip(): q, cur = True, ""
        elif c == sep: row.append(cur.strip()); cur = ""
        elif c == "\n":
            row.append(cur.strip()); cur = ""
            if any(row): out.append(row)
            row = []
        else: cur += c
        i += 1
    row.append(cur.strip())
    if any(row): out.append(row)
    return out


def match(kind, header):
    """Which column is which, by its name; -1 where none was found. No column is used twice."""
    names, used, out = [key(h) for h in header], set(), {}
    for f, words in R["kinds"][kind]["fields"].items():
        n = next((names.index(w) for w in words if w in names and names.index(w) not in used), -1); out[f] = n
        if n >= 0: used.add(n)
    return out


def signs(text):
    """The words of a web page with the signs of our own articles: headings, points, bold and links; everything else of the page falls away."""
    if not re.search(r"</?[a-zA-Z][^>]*>", text): return text.strip()
    t = re.sub(r"(?is)<(script|style)\b.*?</\1\s*>", "", text); t = re.sub(r"\s*\n\s*", " ", t)
    t = re.sub(r"(?i)<a\b[^>]*?href=[\"'](https://[^\"'\s]+)[\"'][^>]*>(.*?)</a>", lambda m: f"[{re.sub('<[^>]*>', '', m[2]).strip() or m[1]}]({m[1]})", t)
    t = re.sub(r"(?i)<(b|strong)\b[^>]*>\s*(.*?)\s*</\1>", lambda m: f"**{m[2]}**" if m[2] else "", t); t = re.sub(r"(?i)<h[1-6]\b[^>]*>", "\n\n## ", t); t = re.sub(r"(?i)<li\b[^>]*>", "\n- ", t)
    t = re.sub(r"(?i)<br\s*/?>|</(li|tr)>", "\n", t); t = re.sub(r"(?i)</?(p|div|h[1-6]|ul|ol|table)\b[^>]*>", "\n\n", t); t = html.unescape(re.sub(r"<[^>]*>", "", t)).replace("\u00a0", " ")
    lines = [re.sub(r"[ \t]+", " ", x).strip() for x in t.split("\n")]; out = []
    for x in lines:
        if x in ("-", "##"): continue
        if x or (out and out[-1]): out.append(x)
    return re.sub(r"\n\n(?=- )", "\n", "\n".join(out).strip())


def moment(text, day_first=False):
    """Minutes since 1970 of a written moment: 2026-01-31, 2026-01-31 14:05, with T, seconds and a zone; or 31/01/2026 the way the person said. None when it is no real day."""
    m = re.fullmatch(r"(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)? ?(Z|UTC|[+-]\d{2}:?\d{2})?", text.strip())
    if m: y, mo, d = int(m[1]), int(m[2]), int(m[3]); h, mi, z = int(m[4] or 0), int(m[5] or 0), m[6] or ""
    else:
        m = re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::\d{2})?)?", text.strip())
        if not m: return None
        a, b, y = int(m[1]), int(m[2]), int(m[3]); d, mo = (a, b) if day_first else (b, a); h, mi, z = int(m[4] or 0), int(m[5] or 0), ""
    leap = y % 4 == 0 and (y % 100 != 0 or y % 400 == 0); most = [31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    if not (1970 <= y <= 2100 and 1 <= mo <= 12 and 1 <= d <= most[mo - 1] and h < 24 and mi < 60): return None
    yy, mm = (y - 1, mo + 9) if mo <= 2 else (y, mo - 3); days = 365 * yy + yy // 4 - yy // 100 + yy // 400 + (153 * mm + 2) // 5 + d - 1 - 719468
    off = (int(z[1:3]) * 60 + int(z[-2:])) * (-1 if z[0] == "-" else 1) if z[:1] in ("+", "-") and z else 0
    return days * 1440 + h * 60 + mi - off


def bare(text): return PHONE.sub("…", MAIL.sub("…", text))


def check(kind, table, cols, day_first=False, known=(), at=0, keep_days=0):
    """Each row of the file: {"good": what may join, "bad": [{row, field, why}], "count"}. The first row holds the names of the columns.
    known: what the desk has already (titles, usernames, old numbers): it never joins twice. keep_days: older tickets are left out, 0 keeps all."""
    spec, body = R["kinds"][kind], table[1:]; good, bad, seen = [], [], {key(k) if kind == "people" else k.strip().lower() for k in known}
    miss = next((f for f in spec["must"] if cols.get(f, -1) < 0), None)
    if miss: return {"good": [], "bad": [{"row": 0, "field": miss, "why": "column"}], "count": len(body)}
    if len(body) > R["rows"]: return {"good": [], "bad": [{"row": 0, "field": "", "why": "rows"}], "count": len(body)}
    for n, r in enumerate(body, 2):
        v = {f: (r[c] if 0 <= c < len(r) else "").strip() for f, c in ((f, cols.get(f, -1)) for f in spec["fields"])}; no = lambda f, why: bad.append({"row": n, "field": f, "why": why})
        e = next((f for f in spec["must"] if not v[f]), None)
        if e: no(e, "empty"); continue
        if kind == "articles":
            x = {"title": bare(re.sub(r"\s+", " ", signs(v["title"])).strip()), "text": signs(v["text"])[:R["words_max"]].strip(), "section": re.sub(r"\s+", " ", v["section"]), "lang": v["lang"].lower().replace("_", "-").split("-")[0]}; k = x["title"].lower()
            if not x["title"] or not x["text"]: no("text", "empty"); continue
        elif kind == "people":
            x = {"username": v["username"].lstrip("@").lower(), "name": v["name"], "team": re.split(r"[,;|]", v["team"])[0].strip(), "lang": re.split(r"[,;|_-]", v["lang"].lower())[0].strip(), "role": R["roles"].get(key(v["role"]), "helper")}; k = key(x["username"])
            if not re.fullmatch(r"[a-z0-9](?:[a-z0-9_]|\.(?!\.)){1,28}[a-z0-9]", x["username"]): no("username", "username"); continue
        else:
            made, solved = moment(v["made"], day_first) if v["made"] else None, moment(v["solved"], day_first) if v["solved"] else None
            if v["made"] and made is None: no("made", "date"); continue
            if v["solved"] and solved is None: no("solved", "date"); continue
            done = key(v["step"]) in R["solved_words"] or (not v["step"] and solved is not None)
            x = {"number": bare(v["number"])[:40], "title": bare(re.sub(r"\s+", " ", signs(v["title"])).strip())[:300], "text": bare(signs(v["text"]))[:R["words_max"]].strip(), "answer": bare(signs(v["answer"]))[:R["words_max"]].strip(), "name": bare(v["name"])[:100] if not MAIL.search(v["name"]) else "", "done": done, "made": made, "solved": solved if done else None, "labels": sorted({y.strip() for y in re.split(r"[,;|]" if re.search(r"[,;|]", v["labels"]) else r"\s+", v["labels"]) if y.strip()})[:20]}
            k = x["number"].lower() or f"{x['made']}:{x['title'].lower()}:{x['text'].lower()[:80]}"; last = next((y for y in (x["solved"], x["made"]) if y is not None), None)
            if keep_days and last is not None and at - last > keep_days * 1440: no("solved" if x["solved"] is not None else "made", "old"); continue
        if k in seen: no("number" if kind == "tickets" else spec["must"][0], "twice"); continue
        seen.add(k); good.append(x)
    return {"good": good, "bad": bad, "count": len(body)}


def join(d, by, kind, good, at, team="", lang="en", account=lambda name: name):
    """What the report let through joins the desk by the desk's own steps: articles hidden and in their sections, people with an account of their own in the team of the same
    name or the chosen one. {"done", "left": [{"name", "why"}]}: why is the step's own answer; the first full plan stops the rest."""
    done, left = 0, []
    for i, x in enumerate(good):
        if kind == "articles":
            l = x["lang"] or lang; r = d.add_article(by, {"title": {l: x["title"]}, "text": {l: x["text"]}, "live": False}, at)
            if r["ok"] and x["section"]:
                c = next((c["id"] for c in d.sections if any(v.lower() == x["section"].lower() for v in c["name"].values())), None) or d.set_section(by, "", {l: x["section"]}, at).get("id")
                if c: d.file_article(by, r["id"], c, at)
        else:
            who = account(x["username"]); t = next((t["id"] for t in d.teams if t["name"].lower() == x["team"].lower()), team or d.teams[0]["id"])
            r = d.add_person(by, {"id": who, "name": x["name"], "role": x["role"], "teams": [t], "langs": [x["lang"] or lang]}, at) if who else {"ok": False, "why": "account"}
        if r["ok"]: done += 1; continue
        name = x["title"] if kind == "articles" else x["username"]; left.append({"name": name, "why": r["why"]})
        if r["why"] in ("limit", "rights"): left += [{"name": y["title"] if kind == "articles" else y["username"], "why": r["why"]} for y in good[i + 1:]]; break
    return {"done": done, "left": left}


class OldTickets:
    """The tickets of the help desk before this one: read and searched by whoever leads the desk, never answered, never in a figure."""
    def __init__(s, state=None): s.list = [dict(x) for x in (state or [])]
    def state(s): return [dict(x) for x in s.list]
    def bring(s, good, clean=lambda t: t):
        n = 0
        for x in good:
            if len(s.list) >= R["tickets_max"]: break
            s.list.append({**x, "title": clean(x["title"]), "text": clean(x["text"]), "answer": clean(x["answer"])}); n += 1
        return n
    def known(s): return [x["number"] or f"{x['made']}:{x['title'].lower()}:{x['text'].lower()[:80]}" for x in s.list]
    def search(s, words, most=50):
        """Every word must be there: in the number, the name, a label, the title or the words. The newest first."""
        w = words.lower().split(); got = [x for x in s.list if w and all(y in " ".join([x["number"], x["name"], *x["labels"], x["title"], x["text"], x["answer"]]).lower() for y in w)]
        return [dict(x) for x in sorted(got, key=lambda x: (-(x["made"] or 0), x["number"]))[:most]]
    def drop(s, number): had = len(s.list); s.list = [x for x in s.list if x["number"] != number]; return had - len(s.list)
    def clear(s, at, keep_days):
        """Gone when the business's own time for keeping tickets is over; one without a day stays until the business removes it."""
        had = len(s.list); end = lambda x: x["solved"] if x["solved"] is not None else x["made"]
        if keep_days: s.list = [x for x in s.list if end(x) is None or at - end(x) <= keep_days * 1440]
        return had - len(s.list)
