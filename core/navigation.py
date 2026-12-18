"""Every menu in LynkOmni (INTERFACE UPDATE, master blueprint 73; catalog/navigation.v1.json), with the page templates of
catalog/templates.v1.json. The TypeScript port is ts/src/navigation.ts; contract/vectors/navigation.v1.json proves both give the
same menus, bottom bars, quick-create lists and taps from Home (run python3 tools/navigation_vectors.py after a change).

No screen builds its own menu: the header, side bar, bottom bar, launcher, quick create and each service's menu are read from here."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load(name):
    with open(os.path.join(ROOT, "catalog", name), encoding="utf-8") as f:
        return json.load(f)


NAV = _load("navigation.v1.json")
TEMPLATES = _load("templates.v1.json")
APP = _load("business-app.v1.json")
SCREENS = {s["id"]: s for s in APP["screens"]}
GROUP_OF = {fam: g["id"] for g in NAV["groups"] for fam in g["families"]}
MENUS = {m["service"]: m for m in NAV["service_menus"]}


def group_of(family):
    """The one group a billing family sits in (header menu, launcher, side bar, footer and search)."""
    return GROUP_OF.get(family)


def protected(screen):
    """The protected task a screen holds (payment, cash_count, void, signature, ballot) or None."""
    return TEMPLATES["screens"].get(screen, {}).get("protected")


def template(screen):
    return TEMPLATES["screens"][screen]["template"]


def header(screen):
    """The header parts: a focus screen (protected or a one-task device screen) shows only Back or Cancel and the connection chip."""
    return list(NAV["header"]["focus"] if template(screen) == "focus" else NAV["header"]["app"])


def bottom_bar(kind, tabs=5, screen=None, chosen=None):
    """The bottom bar of a phone. kind: "person" or a business type of catalog/business-app.v1.json; tabs: 5, or 4 on a small phone
    (layout() decides); chosen: {position: tab} for the two middle tabs a person may choose. Hidden (empty) on focus screens."""
    if screen and template(screen) == "focus":
        return []
    bb = NAV["bottom_bar"]
    if kind == "person":
        bar, choosable = list(bb["person"]["tabs"]), bb["person"]["choosable"]
    else:
        bar, choosable = list(APP["tabs"][kind]), bb["business"]["choosable"]
    for pos, tab in (chosen or {}).items():
        if int(pos) in choosable and tab not in bar:
            bar[int(pos)] = tab
    if tabs < len(bar):
        bar.pop(bb["small_phone_drops"])
    return bar[:bb["max_tabs"]]


def centre(kind):
    bb = NAV["bottom_bar"]
    return bb["person"]["centre"] if kind == "person" else bb["business"]["centre"][kind]


def quick_create(role, built=None):
    """What + offers a role. built: the build sections already built; an item planned for a later section is left out."""
    out = []
    for q in NAV["quick_create"]:
        if role not in q["roles"]:
            continue
        if "planned_section" in q and (built is None or q["planned_section"] not in built):
            continue
        out.append(q["id"])
    return out


def service_menu(service, side="internal"):
    """A service's second side-bar column, always in the same order: Overview, its lists, Reports, Automations, Emulators, Settings;
    on the Storefront side its Storefront items. Returns [(slot, screen)], leaving out slots the service does not have."""
    m = MENUS[service]
    if side == "external":
        return [("storefront", s) for s in m.get("storefront", [])]
    out = []
    for slot in NAV["rail"]["service_menu_order"]:
        v = m.get(slot)
        if slot == "lists":
            out += [("list", s) for s in v]
        elif v:
            out.append((slot, v))
    return out


def page_tabs(tabs):
    """At most seven tabs in a page; the rest go under More."""
    n = NAV["rail"]["max_page_tabs"]
    return list(tabs) if len(tabs) <= n else list(tabs[:n - 1]) + ["more"]


def _edges(kind):
    """Every way in, with one tap each: Home -> tabs and header buttons; Home -> launcher -> a service; quick create; a service's
    overview -> its menu; a screen -> its children."""
    e = {"home": set()}
    def add(a, b): e.setdefault(a, set()).add(b)
    for t in APP["tabs"][kind]:
        if t in SCREENS: add("home", t)
    for target in NAV["header_ways_in"].values():
        add("home", target)
    add("home", "@launcher"); add("home", "@quick_create")
    for m in NAV["service_menus"]:
        add("@launcher", m["overview"])
        for slot, s in service_menu(m["service"]) + service_menu(m["service"], "external"):
            if s != m["overview"]: add(m["overview"], s)
    for q in NAV["quick_create"]:
        if "opens" in q: add("@quick_create", q["opens"])
    for parent, kids in NAV["children"].items():
        for k in kids: add(parent, k["screen"])
    return e


def taps_from_home(kind="shop"):
    """The fewest taps from Home to every screen of the Business app on a phone of this business type."""
    e, dist, todo = _edges(kind), {"home": 0}, ["home"]
    while todo:
        nxt = []
        for a in todo:
            for b in sorted(e.get(a, ())):
                if b not in dist:
                    dist[b] = dist[a] + 1; nxt.append(b)
        todo = nxt
    return {k: v for k, v in sorted(dist.items()) if not k.startswith("@")}


def validate():
    """Register self-check: every family in exactly one group, every screen with a template and a way in, every menu entry real,
    nothing used often more than three taps from Home."""
    problems = []
    products = {p["family"] for p in _load("products.v1.json")["products"]}
    seen = [f for g in NAV["groups"] for f in g["families"]]
    for f in set(seen):
        if seen.count(f) > 1: problems.append(f"{f} sits in more than one group")
    if set(seen) != products: problems.append(f"groups differ from the products: {sorted(set(seen) ^ products)}")
    if len(NAV["groups"]) != 8: problems.append("there are eight groups")
    tpl = TEMPLATES["screens"]
    if set(tpl) != set(SCREENS): problems.append(f"templates differ from the screens: {sorted(set(tpl) ^ set(SCREENS))}")
    for s, v in tpl.items():
        if v["template"] not in TEMPLATES["templates"]: problems.append(f"{s}: unknown template {v['template']}")
        if v.get("protected") and v.get("protected") not in NAV["protected"]: problems.append(f"{s}: unknown protected task")
    named = set()
    for m in NAV["service_menus"]:
        for _, s in service_menu(m["service"]) + service_menu(m["service"], "external"):
            named.add(s)
            if s not in SCREENS: problems.append(f"{m['service']}: menu names unknown screen {s}")
        if m["family"] and m["family"] not in products: problems.append(f"{m['service']}: unknown family")
    for p, kids in NAV["children"].items():
        if p not in SCREENS: problems.append(f"children: unknown parent {p}")
        for k in kids:
            if k["screen"] not in SCREENS: problems.append(f"children: unknown screen {k['screen']}")
            if k["via"] not in ("tap", "flow"): problems.append(f"children: {k['screen']} via")
    for q in NAV["quick_create"]:
        if q.get("opens") and q["opens"] not in SCREENS: problems.append(f"quick create {q['id']}: unknown screen")
        if q["family"] not in products: problems.append(f"quick create {q['id']}: unknown family")
    taps = taps_from_home("shop")
    for s in SCREENS:
        if s not in taps: problems.append(f"{s} has no way in")
    for s in NAV["often"]:
        if taps.get(s, 99) > NAV["three_taps"]: problems.append(f"{s} is used often but {taps.get(s)} taps from Home")
    for place in TEMPLATES["places"]:
        if not os.path.isdir(os.path.join(ROOT, "web", "emulators", place)): problems.append(f"place {place} is not an emulator")
    return problems


# MENU ORDER (owner rule 2026-12-18, project doc claude/lynkomni-menu-order.md) ---------------------------------------------
# Every menu, drop-down and list of links is alphabetical in the reader's own language, unless it is on the fixed-order list of
# catalog/navigation.v1.json menu_order (each with its reason). The alphabet of each language comes from catalog/collation.v1.json
# (tools/menu_order_tables.py), so this reference and ts/src/navigation.ts menuOrder sort exactly the same, offline too;
# contract/vectors/menu-order.v1.json proves it (python3 tools/navigation_vectors.py).
import unicodedata as _ud

_COLL = _load("collation.v1.json")
_SCRIPT_OF_LANG = {"vietnamese": ("latin",), "han-simplified": ("han",), "han-traditional": ("han",), "japanese": ("kana", "han"), "korean": ("hangul", "han")}
_RANGES = (("latin", ((0x41, 0x5A), (0x61, 0x7A), (0xC0, 0x24F), (0x250, 0x2FF), (0x1E00, 0x1EFF), (0x2C60, 0x2C7F), (0xA720, 0xA7FF))),
           ("greek", ((0x370, 0x3FF), (0x1F00, 0x1FFF))), ("cyrillic", ((0x400, 0x52F),)), ("hebrew", ((0x590, 0x5FF), (0xFB1D, 0xFB4F))),
           ("arabic", ((0x600, 0x6FF), (0x750, 0x77F), (0x8A0, 0x8FF), (0xFB50, 0xFDFF), (0xFE70, 0xFEFF))), ("devanagari", ((0x900, 0x97F),)),
           ("bengali", ((0x980, 0x9FF),)), ("tamil", ((0xB80, 0xBFF),)), ("thai", ((0xE00, 0xE7F),)), ("ethiopic", ((0x1200, 0x139F),)),
           ("hangul", ((0x1100, 0x11FF), (0x3130, 0x318F), (0xAC00, 0xD7AF))), ("kana", ((0x3040, 0x30FF), (0x31F0, 0x31FF))),
           ("han", ((0x3400, 0x4DBF), (0x4E00, 0x9FFF), (0xF900, 0xFAFF))))
_DIGIT_ZEROS = (0x30, 0x660, 0x6F0, 0x966, 0x9E6, 0xBE6, 0xE50, 0xFF10)
_TABLES = {}


def _script(c):
    cp = ord(c)
    for name, ranges in _RANGES:
        for a, b in ranges:
            if a <= cp <= b:
                return name
    return "other"


def _table(lang):
    if lang not in _TABLES:
        info = _COLL["languages"].get(lang) or _COLL["languages"]["en"]
        rank, longest = {}, 1
        for i, cls in enumerate(info["letters"]):
            for m in cls.split(" "):
                rank.setdefault(m, i)
                longest = max(longest, len(m))
        own = _SCRIPT_OF_LANG.get(info["script"], (info["script"],))
        _TABLES[lang] = (rank, longest, own, len(info["letters"]))
    return _TABLES[lang]


def _digit(c):
    cp = ord(c)
    for z in _DIGIT_ZEROS:
        if z <= cp <= z + 9:
            return cp - z
    return None


def menu_key(label, lang):
    """The sort key of one label in the reader's language: spaces, then punctuation and symbols, then numbers by their value, then
    the reader's own letters in their alphabet (case and accents never split the order; a letter made of two counts as one), then
    other scripts, each in its own order."""
    rank, longest, own, size = _table(lang)
    s = _ud.normalize("NFC", str(label))
    if lang in ("tr", "az"):
        s = s.replace("I", "ı").replace("İ", "i")
    s = s.lower()
    pre = _COLL["prevowels"].get(lang)
    if pre:   # Thai and Lao write some vowels before the consonant they follow in sound: sort by the consonant first
        out, i = [], 0
        while i < len(s):
            if s[i] in pre and i + 1 < len(s):
                out += [s[i + 1], s[i]]
                i += 2
            else:
                out.append(s[i])
                i += 1
        s = "".join(out)
    key, i = [], 0
    while i < len(s):
        c = s[i]
        d = _digit(c)
        if d is not None:
            j, digits = i, ""
            while j < len(s) and _digit(s[j]) is not None:
                digits += str(_digit(s[j]))
                j += 1
            digits = digits.lstrip("0") or "0"
            key.append((0, 3, len(digits), int(digits)))
            i = j
            continue
        if c.isspace():
            if not key or key[-1] != (0, 0, 0, 0):
                key.append((0, 0, 0, 0))
            i += 1
            continue
        hit = None
        for n in range(min(longest, len(s) - i), 0, -1):
            if s[i:i + n] in rank:
                hit = n
                break
        if hit:
            sc = _script(c)
            key.append((1 if sc in own or sc == "other" else 2 + _COLL["script_order"].index(sc), 0, rank[s[i:i + hit]], 0))
            i += hit
            continue
        base = c if 0xAC00 <= ord(c) <= 0xD7A3 else _ud.normalize("NFD", c)   # a Hangul syllable keeps its whole sound
        cat = _ud.category(c)
        if cat.startswith("M"):
            i += 1
            continue
        if base[0] in rank:
            sc = _script(base[0])
            key.append((1 if sc in own or sc == "other" else 2 + _COLL["script_order"].index(sc), 0, rank[base[0]], 0))
        elif cat.startswith("L"):
            sc = _script(c)
            grp = 1 if sc in own else 2 + _COLL["script_order"].index(sc)
            key.append((grp, 1, ord(base[0]), 0))
        else:
            key.append((0, 1, ord(c), 0))
        i += 1
    return key


def menu_order(items, lang, fixed=None):
    """A menu in the reader's alphabetical order. items: [{"id", "label", "place"?}] where place is "first" or "last" for the
    anchors of part 3 (Home first; Settings, Help, Sign out and Lock last), which keep the order they are given in. Items that sort
    the same keep the order of their ids, so the order never jumps between visits. fixed: True keeps the whole menu as given (a menu
    on the fixed-order list, with its reason in the register)."""
    items = list(items)
    if fixed:
        return [x["id"] for x in items]
    first = [x for x in items if x.get("place") == "first"]
    last = [x for x in items if x.get("place") == "last"]
    mid = [x for x in items if x.get("place") not in ("first", "last")]
    mid.sort(key=lambda x: (menu_key(x["label"], lang), x["id"]))
    return [x["id"] for x in first + mid + last]


def menu_letter(label, lang):
    """The heading a long list shows above the items that start with this letter: the first letter of the reader's alphabet it
    sorts under, a number sign for numbers and symbols, or the first letter itself for another script."""
    k = menu_key(label, lang)
    if not k or k[0][0] == 0:
        return "#"
    rank, longest, own, size = _table(lang)
    if k[0][1] == 0:
        info = _COLL["languages"].get(lang) or _COLL["languages"]["en"]
        m = info["letters"][k[0][2]].split(" ")[0]
        up = "\u0130" if m[0] == "i" and lang in ("tr", "az") else m[0].upper()
        return up + m[1:]
    return chr(k[0][2]).upper()
