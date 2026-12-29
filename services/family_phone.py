"""My family and my home on a basic phone, the cloud's side (LynkSchool and LynkProperty, section 9B; the menu is core/channels.py fam_*).

A guardian hears how today went, the report card in one line and what the school is owed; a tenant hears the rent, pays it and reports a
repair by its number. Only the person themself asks, after their own account PIN, and only about their own learner or home. The engines
(ts/src/schoollive.ts, ts/src/propertylive.ts) say the facts; names are kept in the PII vault and no event holds a name or an amount
beside a person. A guardian with no contact finds nothing; one with no records finds only the bill. Paying asks the licensed provider
through LynkCart: only the provider's own answer lowers what is owed. LynkOmni never calls a rescue service by itself."""
import time
import uuid

from core import regions
from services.improvements import Table
from services.property import UPKEEP

DAYS = ("present", "late", "absent", "open", "none")
KINDS = {"learner": "lynkschool", "home": "lynkproperty"}
NAME_MAX, DAY_S = 20, 86_400
KIND_ORDER = UPKEEP["urgent"] + [k for k in UPKEEP["kinds"] if k not in UPKEEP["urgent"]]          # danger comes first


class FamilyPhone:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db
        s.lines, s.pays = Table(db, "fam_lines"), Table(db, "fam_pays")       # "business|kind|id|person" -> its facts; payment -> its line
        platform.checkout.on_answer.append(s._answered)

    # ---- what the school's and the landlord's engines say
    def put(s, m, kind, id_, person, name, now=None):
        """This person's learner or home. An empty name takes it off the list: left the school, or the agreement ended."""
        if kind not in KINDS:
            raise ValueError("a learner or a home")
        name, k = " ".join((name or "").split()), f"{m}|{kind}|{id_}|{person}"
        if len(name) > NAME_MAX:
            raise ValueError("name")
        had = s.lines.get(k) or {"owed": 0, "due": None, "day": None, "card": None, "work": []}
        s.lines.put(k, {**had, "ref": s.p.vault.put(m, "family_phone", name) if name else None})

    def say(s, m, kind, id_, person, **facts):
        """owed (whole minor units of the business's currency) with due (a day), day (today's register) with on (its date), card (whole percent, only once it is given out),
        work (homework of today and later with its lesson: [title, its words], never a mark or an answer)."""
        k = f"{m}|{kind}|{id_}|{person}"
        row = s.lines.get(k)
        if row is None or set(facts) - {"owed", "due", "day", "on", "card", "work"}:
            raise ValueError("a line of this person, and facts of this page")
        whole = lambda x, most: isinstance(x, int) and not isinstance(x, bool) and 0 <= x <= most
        if not whole(facts.get("owed", 0), 2 ** 53 - 1) or facts.get("day") not in (None, *DAYS) or not (facts.get("card") is None or whole(facts["card"], 100)):
            raise ValueError("whole minor units, a day of the register and a whole percent")
        if any(len(w) != 2 or not str(w[0]).strip() or not str(w[1]).strip() or len(w[0]) > NAME_MAX for w in facts.get("work") or []):
            raise ValueError("a title that fits a small screen, and its words")
        if facts.get("owed") and not facts.get("due"):
            raise ValueError("what is owed has its day")
        s.lines.put(k, {**row, **facts})

    # ---- what the person hears
    def _limit(s, m, learner, person):
        g = s.p.school.guardians.get(f"{m}|{learner}|{person}")
        return g["limit"] if g else "no_contact"                              # nobody hears of a learner who is not theirs

    def _rows(s, person):
        out = []
        for k, r in s.lines.items():
            m, kind, id_, who = k.split("|")
            if who == person and r["ref"] and not (kind == "learner" and s._limit(m, id_, person) == "no_contact"):
                out.append((k, s.p.vault.get(r["ref"]), kind))
        return sorted(out, key=lambda x: (x[2] == "home", x[1].lower(), x[0]))

    def _mine(s, person, key):
        if key not in [x[0] for x in s._rows(person)]:
            raise PermissionError("only one's own learner or home")
        return key.split("|")[:3]

    def _waiting(s, key):
        return any(r["line"] == key and r["open"] for _, r in s.pays.items())

    def facts(s, person, key, today, money, day, words):
        m, kind, id_ = s._mine(person, key)
        r, biz = s.lines.get(key), s.p.checkout._biz(m)
        hidden = kind == "learner" and s._limit(m, id_, person) == "no_records"
        jobs = [(j["made"], words[j["kind"]], words[j["state"]]) for _, j in s.p.property.jobs.items() if j["m"] == m and j["place"] == id_ and j.get("by") == person] if kind == "home" else []
        return {"day": "none" if hidden or r.get("on") != today or not r["day"] else r["day"], "card": None if hidden else r["card"], "work": [] if hidden else [tuple(w) for w in r.get("work") or []],
                "owed": money(r["owed"], biz["currency"]) if r["owed"] else None, "due": day(r["due"]) if r["owed"] else "",
                "pays": bool(regions.enabled(biz["country"], "paylinks")) and not s._waiting(key), "repairs": [x[1:] for x in sorted(jobs, reverse=True)]}

    def context(s, person, today, words, names, pin, money, day, left=3):
        """What core/channels.py fam_page and fam_step ask for. words: every repair kind and state in the person's language; money(minor, currency) and day(date) say them."""
        seen = {}

        def facts(key):
            if key not in seen:
                seen[key] = s.facts(person, key, today, money, day, words)
            return seen[key]
        return {"things": s._rows(person), "facts": facts, "kinds": [(k, words[k]) for k in KIND_ORDER], "urgent": UPKEEP["urgent"], "names": names, "left": left, "pin": pin}

    # ---- what the person asked for
    def act(s, person, action, session, now=None):
        """session is the network's own id of this call: the same reply sent twice does one thing. Duress goes back to the sign-in, which raises it silently."""
        now = time.time() if now is None else now
        if "report" in action:
            key, what = action["report"]
            m, kind, place = s._mine(person, key)
            if kind != "home":
                raise PermissionError("a repair is for a home")
            job = str(uuid.uuid5(uuid.NAMESPACE_URL, f"{key}|{session}"))
            s.p.property.report(m, job, place, what, now=int(now), by=person)
            return {"report": job}
        if "pay" not in action:
            return action
        key = action["pay"]
        m, _, id_ = s._mine(person, key)
        r = s.lines.get(key)
        if s._waiting(key):
            return {"pay": next(p for p, x in s.pays.items() if x["line"] == key and x["open"])}
        if not r["owed"]:
            raise ValueError("nothing_due")
        link = s.p.checkout.make(m, "pay_link", "family_phone", amount=r["owed"], ref=id_, days=1, now=now)
        pay = s.p.checkout.ask(link["code"], now=now)
        s.pays.put(pay, {"line": key, "open": True})
        return {"pay": pay}

    def _answered(s, p, now):
        row = s.pays.get(p["id"])
        if not row or not row["open"]:
            return
        s.pays.put(p["id"], {**row, "open": False})
        if p["state"] == "confirmed":
            r = s.lines.get(row["line"])
            s.lines.put(row["line"], {**r, "owed": max(0, r["owed"] - p["amount"])})
