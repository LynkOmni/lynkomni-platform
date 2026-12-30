"""The desk at LynkOmni that runs the mail service it sells: how it does, in sums, and accounts that were linked because they share too
much and write to many people. Nobody here sees a name, an address or a word of an email, and nobody can: the mail system never sends one.

A question goes over one sealed line with a key of its own (mail/src/api.ts, /api/side/desk). Every look is written down with who looked.
Setting accounts free takes one person. Closing them for good takes two different people and a reason, because a mistake would hurt people
who did nothing wrong. The page for it joins the Control Center (catalog/control.v1.json) when the service has its public name."""
import json, time

from services.mail_stops import KEY_LEAST, seal

LOOKS, DECIDES = ("owner", "mail_lead", "mail_staff"), ("owner", "mail_lead")
WHY_LEAST = 10


class MailDesk:
    def __init__(s, post, key, now=time.time):
        """`post(path, headers, body)` answers (status, text)."""
        if not isinstance(key, str) or len(key) < KEY_LEAST:
            raise ValueError("the key needs at least %d characters" % KEY_LEAST)
        s.post, s.key, s.now, s.log, s.asked = post, key, now, [], {}

    def _ask(s, body):
        text, at = json.dumps(body, separators=(",", ":")), str(int(s.now()))
        status, said = s.post("/api/side/desk", {"content-type": "application/json", "x-mail-time": at, "x-mail-seal": seal(s.key, at, text)}, text)
        if status != 200:
            raise RuntimeError("the mail service did not answer")
        return json.loads(said)["v"]

    def _may(s, who, what, roles, **more):
        ok = who["role"] in roles
        s.log.append({"at": int(s.now()), "who": who["id"], "what": what, "ok": ok, **more})
        if not ok:
            raise PermissionError(what)

    def figures(s, who):
        """Yesterday's sums for each plan. None stands where fewer than five businesses are, and where that number would give another away."""
        s._may(who, "figures", LOOKS)
        f = s._ask({"do": "figures"})
        part = lambda x: None if x is None else {**x, "back_bp": x["back"] * 10_000 // (x["there"] + x["back"]) if x["there"] + x["back"] else 0}
        return {"day": f["day"], "all": part(f["all"]), "plans": [part(x) for x in f["tiers"]]}

    def linked(s, who):
        """Groups of new free accounts: how many, what they share, how many people they wrote to. The ones that wait stand first."""
        s._may(who, "linked", LOOKS)
        return [{**r, "asked_by": s.asked.get(r["id"], {}).get("by")} for r in s._ask({"do": "rings"})]

    def today(s, who):
        """How many people outside the whole app has written to today, how many of those by businesses that don't pay, and how many emails were told to wait."""
        s._may(who, "today", LOOKS)
        return s._ask({"do": "day"})

    def free(s, who, ring):
        s._may(who, "free", DECIDES, ring=ring)
        s.asked.pop(ring, None)
        return s._ask({"do": "ring", "id": ring, "says": "free", "by": who["id"]})["accounts"]

    def shut(s, who, ring, why):
        """The first person asks with a reason, a second one agrees. Answers "asked" or how many accounts were closed."""
        s._may(who, "shut", DECIDES, ring=ring, why=why.strip()[:500])
        if len(why.strip()) < WHY_LEAST:
            raise ValueError("a reason is needed")
        first = s.asked.get(ring)
        if first is None or first["by"] == who["id"]:
            s.asked[ring] = {"by": who["id"], "why": why.strip()[:500]}
            return "asked"
        n = s._ask({"do": "ring", "id": ring, "says": "shut", "by": who["id"]})["accounts"]
        del s.asked[ring]
        return n
