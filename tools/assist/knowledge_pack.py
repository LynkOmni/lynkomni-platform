#!/usr/bin/env python3
"""The LynkAssist knowledge pack (MASTER UPDATE, master blueprint section 54, offline layer 1).

The pack holds the open answers (answer class 1) that every device can give with no network: prices, plans, where each product
lives, what the status words mean, and every help article anyone may read (LynkFAQ). It is built only from the sources of truth
(services/billing.py, catalog/products.v1.json, the five user states, catalog/names.v1.json, catalog/help.v1.json), never typed by hand, so offline and online answers cannot disagree. Every pack carries the date it was
built and a digest, and is signed; a device refuses a pack whose signature does not match, so a fake pack passed through
LynkMesh is useless. There is one pack per language, written from the same translated shell words as the screens.

    python3 tools/assist/knowledge_pack.py      -> prints a summary of the pack in every language"""
import hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from services import billing  # noqa: E402
from identity.offline import signature_ok  # noqa: E402
from core import names, rian_zap as Z  # noqa: E402

STATES = ("queued", "sent", "accepted", "confirmed", "failed")
LANGS = sorted(f[:-5] for f in os.listdir(os.path.join(ROOT, "web", "shell", "i18n")) if f.endswith(".json"))


def words(lang):
    """The pack's sentences in one language, from the same translated shell words as the screens (web/shell/i18n)."""
    with open(os.path.join(ROOT, "web", "shell", "i18n", f"{lang}.json"), encoding="utf-8") as f:
        return json.load(f)["texts"]


def _words(folder, lang):
    """A shared word pack in one language (English from strings.en.json)."""
    path = os.path.join(ROOT, "web", folder, "strings.en.json" if lang == "en" else os.path.join("i18n", f"{lang}.json"))
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    return d.get("texts", d)


def _canon(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def articles(lang):
    """The public help articles in one language (catalog/help.v1.json), facts filled: what a signed-in person, business staff or a
    partner may read is never in a pack that lies on a device."""
    reg = _words_json("catalog", "help.v1.json")
    w = _words(reg["articles_from"][len("web/"):], lang)
    out = []
    for a in reg["articles"]:
        if a["audience"] != "everyone":
            continue
        k = f"hp_a_{a['id']}_"
        said = [w[k + x].replace("{fact:languages}", str(len(LANGS))) for x in ["t", "s"] + [f"b{i + 1}" for i in range(a["body"])]]
        if any("{fact:" in x for x in said):
            raise ValueError(f"{a['id']}: a fact the pack does not know")
        out.append({"id": a["id"], "q": said[0], "also": also(w, k), "short": said[1], "a": " ".join(said[1:])})
    return out


def also(w, k):
    """Other ways people ask for the same article (hp_a_<id>_w, between slashes); none while a language has no words for them yet."""
    return [x.strip() for x in w.get(k + "w", "").split(" / ") if x.strip()]


def _words_json(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


def build(built_on, lang="en"):
    """One pack per language; every language of design/fonts/scripts.v1.json has its own."""
    w = words(lang)
    with open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8") as f:
        cat = json.load(f)
    products = {p["family"]: p for p in (cat.get("products") or cat)}
    entries = []
    for fam, (_full, name, tiers, prices, _who, _suite) in billing.FAMILIES.items():
        plans = ", ".join(f"{t.title()} ${p}" for t, p in zip(tiers, prices))
        entries.append({"id": f"price-{fam}", "topic": "price", "q": w["kp_price_q"].format(name=name),
                        "a": w["kp_price_a"].format(name=name, plans=plans), "source": "services/billing.py"})
        page = products.get(fam, {}).get("page")
        if page:
            where = f"lynkomni.com{page}" if page.startswith("/") else page.replace("https://", "")
            entries.append({"id": f"where-{fam}", "topic": "how_to", "q": w["kp_where_q"].format(name=name),
                            "a": w["kp_where_a"].format(name=name, page=where), "source": "catalog/products.v1.json"})
    # "What is LynkStat?" for every Lynk name, from the names register and its translated words (catalog/names.v1.json).
    nw, iw = _words("names", lang), _words("nameinfo", lang)
    for n in names.NAMES:
        if n["kind"] == "device" or n.get("about") is False:
            continue
        p, a = names.plain(n["name"], nw), names.about(n["name"], iw)
        entries.append({"id": f"what-{n['id']}", "topic": "how_to", "q": iw.get("nmi_what_q", "What is {name}?").replace("{name}", n["name"]),
                        "a": iw.get("nmi_what_a", "{name} ({plain}): {about}").replace("{name}", n["name"]).replace("{plain}", p).replace("{about}", a),
                        "source": "catalog/names.v1.json"})
    # "Which one do I need?" for names that sound alike, and the old names that are now called something else.
    def said(n):
        return iw.get("nmi_what_a", "{name} ({plain}): {about}").replace("{name}", n).replace("{plain}", names.plain(n, nw)).replace("{about}", names.about(n, iw) or "")
    for g in names.SIMILAR:
        ns = [names.BY_ID[i]["name"] for i in g["names"]]
        entries.append({"id": f"compare-{g['id']}", "topic": "how_to", "q": f"{nw.get('nm_compare_title', '')} {', '.join(ns)}",
                        "a": " ".join(said(n) for n in ns), "source": "catalog/names.v1.json"})
    for old, x in names.NOW_CALLED.items():
        entries.append({"id": f"renamed-{old}", "topic": "how_to", "q": iw.get("nmi_what_q", "What is {name}?").replace("{name}", old),
                        "a": nw.get("nm_now_called", "{old} is now {name}.").replace("{old}", old).replace("{name}", names.BY_ID[x["id"]]["name"]),
                        "source": "catalog/names.v1.json"})
    for state in STATES:
        entries.append({"id": f"state-{state}", "topic": "status_word", "q": w["kp_state_q"].format(state=w[f"st_{state}"]),
                        "a": w[f"kp_state_{state}"], "source": "the five user states"})
    for a in articles(lang):
        entries.append({"id": f"help-{a['id']}", "topic": "how_to", "q": a["q"], **({"also": a["also"]} if a["also"] else {}), "a": a["a"], "source": "catalog/help.v1.json"})
    body = {"version": 1, "lang": lang, "built_on": built_on, "entries": entries}
    return {**body, "digest": hashlib.sha256(_canon(body)).hexdigest()}


def sign(pack, key):
    return {**pack, "sig": key.sign({k: v for k, v in pack.items() if k != "sig"})}


def verify(pack, public_hex):
    """A device keeps a pack only when its digest matches its content and the build key signed it."""
    body = {k: v for k, v in pack.items() if k not in ("sig", "digest")}
    if hashlib.sha256(_canon(body)).hexdigest() != pack.get("digest"):
        return False
    return signature_ok(public_hex, {k: v for k, v in pack.items() if k != "sig"}, pack.get("sig", ""))


def lookup(pack, query):
    """The answers for a question, found by LynkRian Zap (core/rian_zap.py): the one that surely fits, a few to choose from, or none
    rather than a wrong one."""
    by = {e["id"]: e for e in pack["entries"]}
    found = Z.match(Z.index([{"id": e["id"], "qs": [e["q"]] + e.get("also", []), "a": e["a"], "source": e["source"]} for e in pack["entries"]], True), query)
    return [by[i] for i in found["ids"]]


if __name__ == "__main__":
    for lang in LANGS:
        p = build("unsigned-preview", lang)
        print(f"{lang}: {len(p['entries'])} entries, digest {p['digest'][:12]}")
