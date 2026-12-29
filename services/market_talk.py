"""Public questions and answers on LynkMarket's items, and reading reviews, in the cloud (LynkMarket options, piece 3), on
core/market_talk.py. A question stands on the item in all its sizes. Who asked and who answered is kept only to let them take their own
words back, to answer once each and to tell the person who ticked it; nobody else is ever told, not even the shop."""
import time

from contract.tools.validate_contract import uuid7
from core import market as M
from core import market_talk as MT

T = MT.T


def _now(n): return time.time() if n is None else n


class MarketTalk:
    def __init__(s, platform): s.p, s.questions, s.reports = platform, {}, []      # question id -> {listing, merchant, person, text, at, tell, answers}

    @property
    def k(s): return s.p.market

    def _q(s, qid):
        q = s.questions.get(qid)
        if not q: raise ValueError("unknown question")
        return q

    def _owns(s, person, listing):
        """Whether this person received the item, in any size."""
        same = {x["id"] for x in s.k._same_item(listing)}
        return any(o["buyer"] == person and o["step"] == "received" and any(l["listing"] in same for l in o["lines"]) for o in s.k.orders.values())

    def ask(s, person, listing, text, tell=False, now=None):
        t, x, text = _now(now), s.k.listings.get(listing), str(text).strip()
        if not x or not M.shown(x) or x["merchant"] == person: raise ValueError("unknown listing")
        no = MT.words_problem(text, "question")
        if no: raise ValueError(no)
        if sum(q["person"] == person and t - q["at"] < M.DAY for q in s.questions.values()) >= T["question"]["a_day"]: raise ValueError("full")
        qid = uuid7(); s.questions[qid] = {"listing": listing, "merchant": x["merchant"], "person": person, "text": text, "at": t, "tell": bool(tell), "answers": []}
        s.k._signal(x["merchant"], "ItemQuestionAsked", {"question_id": qid, "listing": listing}, t); return qid

    def answer(s, who, qid, text, now=None):
        """The shop, or a person who received the item; each once."""
        t, q, text = _now(now), s._q(qid), str(text).strip(); by = "shop" if who == q["merchant"] else "buyer"
        if by == "buyer" and (who == q["person"] or not s._owns(who, q["listing"])): raise ValueError("only who received it")
        if any(a["who"] == who for a in q["answers"]): raise ValueError("one answer each")
        no = MT.words_problem(text, "answer")
        if no: raise ValueError(no)
        aid = uuid7(); q["answers"].append({"id": aid, "by": by, "who": who, "text": text, "at": t})
        s.k._signal(q["merchant"], "ItemQuestionAnswered", {"question_id": qid, "listing": q["listing"], "by": by}, t); return aid

    def take_back(s, person, qid, aid=None):
        """A person's own words, gone at once: an answer, or the question with everything under it."""
        q = s._q(qid)
        if aid is None:
            if q["person"] != person: raise ValueError("unknown question")
            del s.questions[qid]; return
        if not any(a["id"] == aid and a["who"] == person for a in q["answers"]): raise ValueError("unknown answer")
        q["answers"] = [a for a in q["answers"] if a["id"] != aid]

    def report(s, qid, reason, aid=None, now=None):
        """Anybody may; it changes nothing by itself. Who reported is not kept."""
        q = s._q(qid)
        if reason not in T["report_reasons"] or (aid and not any(a["id"] == aid for a in q["answers"])): raise ValueError("choose a reason")
        s.reports.append({"question": qid, "answer": aid, "reason": reason}); s.k._signal(q["merchant"], "ItemTalkReported", {"question_id": qid, "reason": reason}, _now(now))

    def remove(s, staff, qid, reason, aid=None, now=None):
        """A person at LynkOmni, for a stated reason; the shop never can."""
        q = s._q(qid)
        if not staff or reason not in T["report_reasons"]: raise ValueError("choose a reason")
        if aid: q["answers"] = [a for a in q["answers"] if a["id"] != aid]
        else: del s.questions[qid]
        s.reports = [r for r in s.reports if not (r["question"] == qid and (aid is None or r["answer"] == aid))]; s.k._signal(q["merchant"], "ItemTalkRemoved", {"question_id": qid, "reason": reason}, _now(now))

    def public(s, listing, viewer=None):
        """What everybody sees; for the viewer alone: which words are their own and what they may answer."""
        same = {x["id"] for x in s.k._same_item(listing)}; rows = [{"id": i, **q} for i, q in s.questions.items() if q["listing"] in same]; owns = bool(viewer) and s._owns(viewer, listing); out = {}
        for q in rows:
            out[q["id"]] = {"id": q["id"], "text": q["text"], "at": q["at"], "answers": [{"id": a["id"], "by": a["by"], "text": a["text"], "at": a["at"], **({"mine": True} if a["who"] == viewer else {})} for a in q["answers"]],
                            **({"mine": True} if q["person"] == viewer else {}), **({"may": True} if owns and q["person"] != viewer and all(a["who"] != viewer for a in q["answers"]) else {})}
        return [out[i] for i in MT.order(rows)]

    def desk(s, m):
        """The shop's questions, those it has not answered first."""
        rows = [{"id": i, "item": s.k.listings[q["listing"]]["name"], "text": q["text"], "at": q["at"], "answer": next((a["text"] for a in q["answers"] if a["by"] == "shop"), None), "others": sum(a["by"] == "buyer" for a in q["answers"])} for i, q in s.questions.items() if q["merchant"] == m]
        return sorted(rows, key=lambda r: (r["answer"] is not None, -r["at"]))

    def reviews(s, listing, sort="newest", stars=0, pictures=False):
        """The item's reviews as a reader asked for them, with the stars spread out over all of them."""
        all_ = s.k.reviews_of(listing); light = [{"id": r["id"], "stars": r["stars"], "at": r["at"], "pictures": len(r["pictures"])} for r in all_]; by = {r["id"]: r for r in all_}
        return {"spread": MT.spread(light), "rows": [by[i] for i in MT.pick(light, sort, stars, pictures)]}
