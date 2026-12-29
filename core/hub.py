"""LynkHub's rules (build section 11; catalog/hub.v1.json): what an app's page needs, what LynkOmni looks at before anyone may join, which
change is looked at again, how risky an app's permissions are, when stars show, what checked quality is and how the list is ordered. Pure
rules; whole numbers only. A risk is about what an app may reach, never about a person."""
import calendar, math
from datetime import datetime, timezone
import hashlib, json, os, re
from core import developers as D
from core.claims import has

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def _load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f: return json.load(f)
H = _load("catalog", "hub.v1.json")
GROUPS = [g["id"] for g in _load("catalog", "navigation.v1.json")["groups"]]
NEVER = sorted({w for g in _load("catalog", "claims.v1.json")["never_say"] for w in g["words"]} | set(H["listing"]["never_words"]))
REACH = re.compile(r"[\w.+-]+@[\w-]+\.\w+|\+?\d[\d\s().-]{7,}\d|https?://|www\.", re.I)      # a way to reach somebody outside, in a text meant for everyone


def _length(text, name): lo, hi = H["listing"][name]; return isinstance(text, str) and lo <= len(text.strip()) <= hi
def listing_problems(x, scopes):
    """Every problem of an app's page at once, each with its place, so nothing comes back twice."""
    bad = [[k, "length"] for k in ("name", "short", "long", "notes") if not _length(x.get(k), k)]
    if x.get("kind") not in H["kinds"]: bad.append(["kind", "choose"])
    if x.get("group") not in GROUPS: bad.append(["group", "choose"])
    if x.get("seen_by") not in H["seen_by"]: bad.append(["seen_by", "choose"])
    for k in ("name", "short", "long", "notes"):
        for w in NEVER:
            if isinstance(x.get(k), str) and has(x[k], w): bad.append([k, "never_say:" + w])
        if isinstance(x.get(k), str) and REACH.search(x[k]): bad.append([k, "reach_outside"])
    for k in ("privacy", "help"):
        if not isinstance(x.get(k), str) or D.endpoint_problem(x[k]): bad.append([k, "address"])
    asks = x.get("permissions") if isinstance(x.get("permissions"), dict) else {}
    for s in sorted(set(scopes) | set(asks)):
        a = asks.get(s)
        if s not in scopes: bad.append([f"permissions.{s}", "not_asked"])
        elif not isinstance(a, dict) or not _length(a.get("why"), "why") or not isinstance(a.get("needed"), bool): bad.append([f"permissions.{s}", "why"])
    if asks and not any(isinstance(a, dict) and a.get("needed") is True for a in asks.values()): bad.append(["permissions", "none_needed"])
    p = x.get("price")
    if p is not None and not price_ok(p): bad.append(["price", "price"])
    return bad
LANGUAGES = sorted(_load("design", "fonts", "scripts.v1.json")["languages"])
def more_problems(m, langs=None):
    """What a page may hold besides: pictures, the app's languages, its words in other languages, further plans, two more addresses."""
    M, bad, langs, n = H["more"], [], langs or LANGUAGES, lambda t: len(t.strip()) if isinstance(t, str) else -1
    def words(at, v): bad.extend([at, "never_say:" + w] for w in NEVER if isinstance(v, str) and has(v, w)); bad.extend([[at, "reach_outside"]] if isinstance(v, str) and REACH.search(v) else [])
    if any(x not in langs for x in m["langs"]) or len(m["langs"]) > M["languages"]: bad.append(["langs", "choose"])
    for l, x in sorted(m["texts"].items()):
        if l not in langs: bad.append([f"texts.{l}", "choose"])
        for k in ("short", "long"):
            if not _length(x.get(k), k): bad.append([f"texts.{l}", "length:" + k])
            words(f"texts.{l}", x.get(k))
    if len(m["plans"]) > M["plans"]: bad.append(["plans", "too_many"])
    for p in m["plans"]:
        if not M["plan_name"][0] <= n(p.get("name")) <= M["plan_name"][1]: bad.append(["plans", "length:plan"])
        elif not price_ok({k: v for k, v in p.items() if k != "name"}): bad.append(["plans", "price"])
        words("plans", p.get("name"))
    if len({str(p.get("name")).strip().lower() for p in m["plans"]}) < len(m["plans"]): bad.append(["plans", "taken"])
    if len(m["shots"]) > M["pictures"]: bad.append(["shots", "too_many"])
    if any(not M["alt"][0] <= n(x.get("alt")) <= M["alt"][1] for x in m["shots"]): bad.append(["shots", "length:alt"])
    return bad + [[k, "address"] for k in ("terms", "video", "demo") if m.get(k) and D.endpoint_problem(m[k])]
def more_of(m):
    """Only the known parts, each of its own kind; anything else is left out."""
    m = m if isinstance(m, dict) else {}; dicts = lambda v: [x for x in v if isinstance(x, dict)] if isinstance(v, list) else []
    return {"logo": m["logo"] if isinstance(m.get("logo"), str) else "", "shots": [{"src": str(x.get("src") or ""), "alt": x.get("alt")} for x in dicts(m.get("shots"))], "langs": [x for x in m.get("langs") or [] if isinstance(x, str)] if isinstance(m.get("langs"), list) else [],
            "texts": {k: {"short": v.get("short"), "long": v.get("long")} for k, v in m["texts"].items() if isinstance(v, dict)} if isinstance(m.get("texts"), dict) else {}, "plans": [{k: x.get(k) for k in ("name", "cents", "period")} for x in dicts(m.get("plans"))],
            **{k: m[k] if isinstance(m.get(k), str) else "" for k in ("terms", "video", "demo")}}
def price_ok(p): return isinstance(p, dict) and set(p) == {"cents", "period"} and type(p["cents"]) is int and 0 < p["cents"] <= 10**8 and p["period"] in H["offers"]["periods"]


def looked_at(x, rules):
    """What a check covers, as one mark. A change of any of it is looked at again; better words are not."""
    y = {k: x.get(k) for k in H["looks_again"] if k not in ("permissions", "rules")}
    if (x.get("more") or {}).get("plans"): y["plans"] = [[p["cents"], p["period"]] for p in x["more"]["plans"]]
    y["permissions"] = {s: a["needed"] for s, a in sorted(x["permissions"].items())}
    y["rules"] = sorted(json.dumps([r["when"], r["do"], r["how"], r["fields"]], sort_keys=True) for r in rules)
    return hashlib.sha256(json.dumps(y, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
def personal(scope): return scope.split(":")[0] in H["personal_apis"]
def risk(scopes):
    """What an app may reach: low (reads the business's figures), middle (reads about people), high (changes things)."""
    return "high" if any(D.is_write(s) for s in scopes) else "middle" if any(personal(s) for s in scopes) else "low"
def people_needed(scopes): return H["people"]["changes_or_personal" if risk(scopes) != "low" else "reads"]
def may_move(old, new): return new in H["states"].get(old, [])


def automatic(m):
    """The part no person has to look at. m: good and bad requests in practice, permissions asked and used, the leave notice answered."""
    A, out = H["automatic"], []
    if m["good"] < A["good_calls"]: out.append(["practice", "too_few"])
    if m["bad"] * 100 > A["most_bad_percent"] * (m["good"] + m["bad"]): out.append(["practice", "too_many_bad"])
    out += [[f"permissions.{s}", "never_used"] for s in sorted(set(m["asked"]) - set(m["used"]))]
    if not m["leave_answered"]: out.append(["leave", "not_answered"])
    return out


def stars(given):
    """The average in tenths, rounded once, half up; nothing shows below five reviews."""
    n = len(given)
    return {"reviews": n, "tenths": None} if n < H["reviews"]["shown_from"] else {"reviews": n, "tenths": (sum(given) * 20 + n) // (2 * n)}
def period_end(start, period, n=1):
    """The end of the n-th month or year from the first day, so 31 January, 28 February, 31 March."""
    d = datetime.fromtimestamp(start, timezone.utc); k = d.month - 1 + n * (12 if period == "year" else 1); y, m = d.year + k // 12, k % 12 + 1
    return d.replace(year=y, month=m, day=min(d.day, calendar.monthrange(y, m)[1])).timestamp()
def back(cents, starts, ends, t):
    """What goes back: the days not begun, out of all days of the period, rounded down to a whole cent."""
    days = round((ends - starts) / 86400); used = max(0, math.ceil((t - starts) / 86400))
    return cents * max(0, days - used) // days
def quality(m):
    """Checked quality, and what is missing for it."""
    Q, out = H["quality"], []
    if m["calls"] < Q["least_calls"]: out.append("calls")
    if m["bad"] * 100 > Q["most_bad_percent"] * m["calls"]: out.append("bad")
    if m["notices"] and m["taken"] * 100 < Q["least_notices_percent"] * m["notices"]: out.append("notices")
    s = stars(m["stars"])
    if s["reviews"] < Q["least_reviews"] or s["tenths"] is None or s["tenths"] < Q["least_stars_tenths"]: out.append("stars")
    if m["late_leaves"]: out.append("leaves")
    return out


def find(apps, words="", group=None, kind=None):
    """The list, in the order everyone can read in the register: how well the words fit, checked quality, then the name. Never paid."""
    ask, out = [w for w in re.findall(r"\w+", (words or "").casefold()) if len(w) > 1], []
    for a in apps:
        if (group and a["group"] != group) or (kind and a["kind"] != kind): continue
        fit = sum(3 if w in a["name"].casefold() else 2 if w in a["short"].casefold() else 1 if w in (a["long"] + " " + a.get("about", "")).casefold() else 0 for w in ask)
        if ask and not fit: continue
        out.append((-fit, not a["quality"], a["name"].casefold(), a))
    return [x[3] for x in sorted(out, key=lambda x: x[:3])]
