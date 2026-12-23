"""The website's two automations (build section 5; catalog/automations.v1.json plan-finder and sales-questions).

Both only inform. plan-finder (trigger user:pricing) works out the cheapest plans for what a visitor ticks, from billing through
core/plan_finder.py. sales-questions (trigger user:chat) is LynkAssist on the website: it answers only the open topics of
catalog/assist.v1.json (a product's price and page, from the registers), labelled a suggestion, and hands a larger buyer to the
address catalog/contacts.v1.json gives for the hand-over page. It never makes up a price, never quotes one for a larger buyer, and
never keeps what the visitor typed: the run records only a fingerprint of the question."""
import hashlib, json, os

from core import plan_finder
from services import assist_register, billing

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def _load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f: return json.load(f)
SALES = _load("catalog", "site.v1.json")["sales"]
PRODUCTS = {p["family"]: p for p in _load("catalog", "products.v1.json")["products"]}
NAMES = [n for n in _load("catalog", "names.v1.json")["names"] if n.get("family") in PRODUCTS]
PLAIN_EN = _load("web", "names", "strings.en.json")


def hand_over_address():
    """The address for larger buyers: the one the contacts map shows on the hand-over page, never typed here."""
    for group in _load("catalog", "contacts.v1.json").values():
        if isinstance(group, list):
            for a in group:
                if isinstance(a, dict) and a.get("shown_on") == SALES["hand_over_page"]: return a["address"]
    raise LookupError("no address is shown on the hand-over page: add it to catalog/contacts.v1.json")


def _plain(lang):
    """The plain words of the product names in one language (web/names), English where a pack is not there."""
    if lang != "en" and os.path.exists(os.path.join(ROOT, "web", "names", "i18n", f"{lang}.json")): return _load("web", "names", "i18n", f"{lang}.json").get("texts", {})
    return PLAIN_EN


def larger_buyer(question, people=None, places=None):
    """Why this visitor is a larger buyer, or None. Sizes are given by the visitor as numbers, never guessed from words."""
    lb = SALES["larger_buyer"]
    if isinstance(people, int) and people >= lb["people"]: return "people"
    if isinstance(places, int) and places >= lb["places"]: return "places"
    if "enterprise" in (question or "").lower(): return "asked"
    return None


def product_words(lang="en"):
    """Every product with the words a visitor may call it by: its Lynk name (never translated) and its plain word in their language."""
    plain = _plain(lang)
    return [{"family": n["family"], "words": [w for w in (n["name"], plain.get(f"nm_{n['id']}") or "") if w]} for n in NAMES]


def match_product(words, question):
    """The one product a question names, or None. A word inside a longer matched word does not count (one name can begin another),
    and two products are never guessed between. ts/src/salesask.ts saMatch is the same rule (contract/vectors/sales-ask.v1.json)."""
    q = (question or "").lower()
    hits = [(w.lower(), p["family"]) for p in words for w in p["words"] if w and w.lower() in q]
    fams = []
    for w, fam in hits:
        if any(w != o and w in o for o, _ in hits): continue
        if fam not in fams: fams.append(fam)
    return fams[0] if len(fams) == 1 else None


def product_asked(question, lang="en"):
    return match_product(product_words(lang), question)


def answer(question, lang="en", people=None, places=None):
    """What LynkAssist says to a product question on the website. Never the words of the question back, never a made-up figure."""
    why = larger_buyer(question, people, places)
    if why:
        return {"kind": "hand_over", "reason": why, "to": hand_over_address(), "page": SALES["hand_over_page"], "labelled": "suggestion"}
    fam = product_asked(question, lang)
    if fam and assist_register.answer("price")["answer"]:
        tiers, prices = billing.FAMILIES[fam][2], billing.FAMILIES[fam][3]
        paid = [int(round(p * 100)) for p in prices if p]
        return {"kind": "product", "family": fam, "page": PRODUCTS[fam]["page"], "free_plan": prices[0] == 0, "from_cents": min(paid) if paid else 0,
                "currency": billing.PRICE_CURRENCY, "period": "month", "plans": list(tiers), "labelled": "suggestion"}
    return {"kind": "not_sure", "next": list(SALES["next_pages"]), "labelled": "suggestion"}


def register(flow, platform=None):
    def plan_finder_run(f, visitor, payload, now):
        r = plan_finder.find(payload.get("needs") or {}, bool(payload.get("yearly")))
        if not r["ok"]: return {"found": False, "problems": len(r["problems"]), "why": "what was ticked is not a plan LynkOmni sells; nothing is recommended"}
        return {"found": True, "picks": r["picks"], "total_cents": r["total_cents"], "saves_cents": r["saves_cents"], "currency": r["currency"], "period": r["period"],
                "labelled": "suggestion", "why": "the cheapest plans that cover what was ticked, from the locked prices; bundles compared"}

    def sales_questions_run(f, visitor, payload, now):
        q = payload.get("question") or ""
        a = answer(q, payload.get("lang") or "en", payload.get("people"), payload.get("places"))
        did = {k: v for k, v in a.items() if k != "to"}                                  # the address is shown on the page, not written to the log
        did["question_sha256"] = hashlib.sha256(q.encode("utf-8")).hexdigest()
        did["why"] = {"hand_over": "a larger buyer is handed to a person; no price is quoted", "product": "a product question answered from the registers",
                      "not_sure": "nothing in the registers answers this; the visitor is shown where to ask"}[a["kind"]]
        return did

    flow.handle("plan-finder", plan_finder_run)
    flow.handle("sales-questions", sales_questions_run)
