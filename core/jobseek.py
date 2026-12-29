"""LynkJobs for the person who looks for work, in the cloud (build section 8B; rules in catalog/jobs.v1.json seeker, passport and reviews): the
Python twin of ts/src/jobseek.ts on core/jobs.py. contract/vectors/jobseek.v1.json decides when the two disagree (tools/jobseek_vectors.py).
Always free. A match is never a score and a paid place never moves it."""
import copy
import math
import re

from core.jobs import APPLY, JOB, JOBS, add, contact, day_ok, days, key, no, past_bad, whole, yes
from core.location import distance_m

SEEK, PASS, REVIEWS = JOBS["seeker"], JOBS["passport"], JOBS["reviews"]
FAR = math.inf
LINK = re.compile(r"https://(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}(?:[/?#][!-~]*)?")      # one secure address, no name or password in it


class Seek:
    """H: core.jobs.Jobs. told(person, what, about) hands a line to the person's own way of hearing."""
    KEPT = ("profiles", "saved", "hidden", "alerts", "lines", "shares", "notes", "refs", "rated", "keys", "shown")

    def __init__(s, H, told=lambda *a: None):
        s.H, s.told = H, told
        s.profiles, s.saved, s.hidden, s.alerts, s.lines, s.shares, s.notes, s.refs, s.rated, s.keys, s.shown = [], [], [], [], [], [], [], [], [], {}, []

    # ---- the profile
    def keep(s, p):
        if not p["name"].strip(): return no("name")
        if not re.fullmatch(r"[A-Z]{2}", p["country"]): return no("place")
        if len(p["skills"]) > SEEK["skill_most"] or len({key(x) for x in p["skills"]}) != len(p["skills"]): return no("skills")
        if p["from"] is not None and not day_ok(p["from"]): return no("start")
        if p["pay"] and (not whole(p["pay"]["least"], 1) or not re.fullmatch(r"[A-Z]{3}", p["pay"]["currency"])): return no("pay")
        if contact(p["note"]): return no("contact")
        past = past_bad(p.get("past") or [])
        if past: return no(past)
        if any(l not in p["langs"] or v not in SEEK["levels"] for l, v in (p.get("speak") or {}).items()): return no("language")
        s.profiles = [x for x in s.profiles if x["person"] != p["person"]] + [copy.deepcopy(p)]; return yes()

    def profile(s, person): return next((p for p in s.profiles if p["person"] == person), None)

    def forget(s, person):
        """Everything about the person goes. Running applications are taken back first."""
        for a in s.H.apps:
            if a["person"] == person and not a["end"] and a["stage"] != "hired": s.H.withdraw(person, a["id"])
        for k in ("profiles", "saved", "hidden", "alerts", "shares", "notes", "lines", "refs", "shown"): setattr(s, k, [x for x in getattr(s, k) if x["person"] != person])
        s.refs = [x for x in s.refs if x["to"] != person]

    def gives(s, person):
        """What goes with an application: the saved profile, with the skills that somebody proved."""
        p = s.profile(person); refs = [{k: x[k] for k in ("name", "how", "words")} for x in s.refs if x["person"] == person and x["state"] == "yes"]
        return p and {"name": p["name"], **({"school": p["school"]} if p["school"] else {}), "skills": list(p["skills"]), "proved": s._proved(person), "langs": list(p["langs"]), "note": p["note"], **({"past": copy.deepcopy(p["past"])} if p.get("past") else {}), **({"speak": dict(p["speak"])} if p.get("speak") else {}), **({"refs": refs} if refs else {}), **({"shown": s.showing(person)} if s.showing(person) else {})}

    # ---- showing own work
    def show(s, person, d, i=None):
        """A piece of the person's own work: what it is, a few words and one secure web address. Pictures join one by one, after their own check."""
        if not s.profile(person): return no("no_profile")
        had = next((x for x in s.shown if x["id"] == i and x["person"] == person), None) if i is not None else None
        if i is not None and not had: return no("not_yours")
        if not d["what"].strip(): return no("words")
        if len(d["what"]) + len(d["words"]) > APPLY["letter_most"]: return no("long")
        if contact(f"{d['what']} {d['words']}") is not None: return no("contact")
        link = d["link"].strip()
        if link and (len(link) > 300 or not LINK.fullmatch(link)): return no("link")
        if not had and sum(x["person"] == person for x in s.shown) >= SEEK["shown_most"]: return no("too_many")
        x = {"what": d["what"].strip(), "words": d["words"].strip(), "link": link}
        if had: had.update(x); return yes(id=had["id"])
        n = s.H.next("p"); s.shown.append({"id": n, "person": person, **x, "pics": []}); return yes(id=n)
    def show_pic(s, person, i, pic, on):
        x = next((y for y in s.shown if y["id"] == i and y["person"] == person), None)
        if not x: return no("not_yours")
        if on and pic not in x["pics"] and len(x["pics"]) >= SEEK["shown_pictures"]: return no("too_many")
        x["pics"] = [p for p in x["pics"] if p != pic] + ([pic] if on else []); return yes(id=i)
    def unshow(s, person, i):
        x = next((y for y in s.shown if y["id"] == i and y["person"] == person), None)
        if not x: return no("not_yours")
        s.shown = [y for y in s.shown if y is not x]; return yes()
    def showing(s, person): return [{"what": x["what"], "words": x["words"], "link": x["link"], "pics": list(x["pics"])} for x in s.shown if x["person"] == person]

    # ---- references: only with the yes and the own words of the person named
    def ask_ref(s, person, to, name, how):
        """to: the account of the person named; name: as that account shows itself."""
        if not s.profile(person): return no("no_profile")
        if to == person or not to: return no("own_work")
        if not how.strip() or not name.strip(): return no("words")
        if contact(how) is not None: return no("contact")
        mine = [x for x in s.refs if x["person"] == person and x["state"] in ("asked", "yes")]
        if any(x["to"] == to for x in mine): return no("twice")
        if len(mine) >= SEEK["refs_most"]: return no("too_many")
        i = s.H.next("r"); s.refs = [x for x in s.refs if not (x["person"] == person and x["to"] == to)] + [{"id": i, "person": person, "to": to, "name": name.strip(), "how": how.strip(), "state": "asked", "words": "", "day": s.H.today()}]
        s.told(to, "reference", i); return yes(id=i)

    def say_ref(s, to, i, ok, words=""):
        """The person named says yes in their own words, or no."""
        x = next((y for y in s.refs if y["id"] == i and y["to"] == to), None)
        if not x: return no("not_yours")
        if x["state"] != "asked": return no("ended")
        if ok and not words.strip(): return no("words")
        if len(words) > APPLY["letter_most"]: return no("long")
        if contact(words) is not None: return no("contact")
        x.update(state="yes" if ok else "no", words=words.strip() if ok else "", day=s.H.today()); return yes(id=i)

    def end_ref(s, who, i):
        """Either side ends it: it goes with no later application."""
        x = next((y for y in s.refs if y["id"] == i and who in (y["to"], y["person"])), None)
        if not x: return no("not_yours")
        if x["person"] == who: s.refs = [y for y in s.refs if y is not x]
        else: x.update(state="back", words="")
        return yes()

    def _proved(s, person):
        wrong = {l["fixes"] for l in s.lines if l["fixes"]}
        return list(dict.fromkeys(l["what"] for l in s.lines if l["person"] == person and l["kind"] == "skill" and l["id"] not in wrong))

    # ---- finding
    def open(s, j, person=None):
        p, t = s.profile(person) if person else None, s.H.today()
        return j["state"] == "open" and j["last"] >= t and not (j["staffFirst"] and t <= j["staffFirst"] and (p or {}).get("worksAt") != j["org"])

    @staticmethod
    def _far(j, near): return distance_m((near["lat"], near["lon"]), (j["spot"]["lat"], j["spot"]["lon"])) if near and j["spot"] and j["where"] != "remote" else None
    @staticmethod
    def _paid(j, w): return j["pay"]["currency"] == w["currency"] and j["pay"]["per"] == w["per"] and j["pay"]["max"] >= w["least"]

    def _away(s, j, person):
        """A job the person put aside, or one of a business they never want to see."""
        p = s.profile(person) if person else None
        return any(x["person"] == person and x["job"] == j["id"] for x in s.hidden) or bool(p and j["org"] in p["hide"])

    def find(s, look, person=None):
        """Nearest first when a place is given, otherwise the newest, unless another order was chosen; featured ones come apart. The order never
        comes from who pays. By pay: only jobs paid in one currency and for one time are put against each other (the one asked for, otherwise
        the one most of the jobs found have); the others follow, newest first."""
        g, t, out = look.get, s.H.today(), []; words = key(g("words") or "").split(" ")
        for j in s.H.jobs:
            if not s.open(j, person) or s._away(j, person) or (g("checked") and not s.H.org(j["org"])["checked"]) or (g("org") and j["org"] != g("org")) or (g("easy") and j["must"]): continue
            if (g("where") and j["where"] not in g("where")) or (g("fresh") and days(j["opened"], t) >= g("fresh")): continue
            text, far = key(" ".join([j["title"], j["words"], j["town"], s.H.org(j["org"])["name"], *j["must"], *j["nice"]])), s._far(j, g("near"))
            if any(w and w not in text for w in words) or (g("country") and j["country"] != g("country") and not (g("remote") and j["where"] == "remote")) or (g("kinds") and j["kind"] not in g("kinds")) or (g("remote") and j["where"] != "remote"): continue
            if (g("near") and g("within") is not None and (far is None or far > g("within"))) or (g("pay") and not s._paid(j, g("pay"))) or (g("by") and j["start"] is not None and j["start"] > g("by")) or (g("hours") is not None and j["hours"] is not None and j["hours"] > g("hours")): continue
            if any(x not in j["access"] for x in g("access") or []) or (g("permit") and not j["permit"]) or (g("today") and not (j["kind"] in ("day", "shift") and j["start"] == t)): continue
            out.append((j, far))
        out.sort(key=lambda x: x[0]["id"]); out.sort(key=lambda x: x[0]["opened"], reverse=True)
        if g("sort") == "pay" and out:
            by = {}
            for j, _ in out:
                if j["pay"]["per"] != "none": by[(j["pay"]["currency"], j["pay"]["per"])] = by.get((j["pay"]["currency"], j["pay"]["per"]), 0) + 1
            one = (g("pay")["currency"], g("pay")["per"]) if g("pay") else min(by, key=lambda x: (-by[x], x)) if by else None
            out.sort(key=lambda x: -x[0]["pay"]["max"] if (x[0]["pay"]["currency"], x[0]["pay"]["per"]) == one else 1)
        elif g("sort") == "best" and person and s.profile(person):
            fits = {j["id"]: s.fit(person, j["id"]) for j, _ in out}; out.sort(key=lambda x: (len(fits[x[0]["id"]]["missing"]), len(fits[x[0]["id"]]["not"])))
        elif g("near") and g("sort") != "new": out.sort(key=lambda x: FAR if x[1] is None else x[1])
        return {"jobs": [{"id": j["id"], "far": far} for j, far in out], "featured": [j["id"] for j, _ in out if j.get("featuredTo") and j["featuredTo"] >= t]}

    def fit(s, person, i):
        """Why a job fits, and what does not, in words for the person. Never a number that says how good they are."""
        p, j = s.profile(person), s.H.job(i)
        if not p or not j: return None
        has, pr, far, fits, off = {key(x) for x in p["skills"]}, {key(x) for x in s._proved(person)}, s._far(j, p["spot"]), [], []
        def say(known, ok, w):
            if known: (fits if ok else off).append(w)
        say(bool(p["kinds"]), j["kind"] in p["kinds"], "kind"); say(far is not None and p["far"] is not None, far is not None and p["far"] is not None and far <= p["far"], "far"); say(j["where"] == "remote", p["remote"], "remote")
        say(bool(p["pay"]) and j["pay"]["currency"] == p["pay"]["currency"] and j["pay"]["per"] == p["pay"]["per"], bool(p["pay"]) and s._paid(j, p["pay"] or {"currency": "", "per": "", "least": 0}), "pay")
        say(p["from"] is not None and j["start"] is not None, p["from"] is not None and j["start"] is not None and p["from"] <= j["start"], "start"); say(p["hours"] is not None and j["hours"] is not None, (j["hours"] or 0) <= (p["hours"] or 0), "hours")
        say(bool(j["langs"]), all(l in p["langs"] for l in j["langs"]), "language"); say(bool(p["access"]), all(a in j["access"] for a in p["access"]), "access"); say(True, j["country"] in p["permits"] or j["permit"], "permit")
        return {"has": [x for x in j["must"] if key(x) in has], "missing": [x for x in j["must"] if key(x) not in has], "nice": [x for x in j["nice"] if key(x) in has], "proved": [x for x in j["must"] if key(x) in pr], "far": far, "fits": fits, "not": off}

    def for_me(s, person):
        if not s.profile(person): return []
        l = [(j, s.fit(person, j["id"])) for j in s.H.jobs if s.open(j, person) and not s._away(j, person) and not any(a["job"] == j["id"] and a["person"] == person for a in s.H.apps)]
        l = [(j, f) for j, f in l if (not j["must"] or f["has"]) and "kind" not in f["not"] and "far" not in f["not"]]
        return [j["id"] for j, f in sorted(l, key=lambda x: (len(x[1]["missing"]), FAR if x[1]["far"] is None else x[1]["far"], x[0]["id"]))]

    def save_job(s, person, i, on):
        if not s.H.job(i): return no("closed")
        s.saved = [x for x in s.saved if not (x["person"] == person and x["job"] == i)] + ([{"person": person, "job": i}] if on else []); return yes()

    def hide(s, person, i, on):
        """Not for me: the job is not shown again until the person brings it back."""
        if not s.H.job(i): return no("closed")
        s.hidden = [x for x in s.hidden if not (x["person"] == person and x["job"] == i)] + ([{"person": person, "job": i}] if on else []); return yes()

    def never(s, person, org, on):
        """A business the person never wants to see here, and that never finds them."""
        p = s.profile(person)
        if not p: return no("no_profile")
        if not s.H.org(org): return no("gone")
        p["hide"] = [x for x in p["hide"] if x != org] + ([org] if on else []); return yes()

    # ---- alerts
    def alert(s, person, look, every="day"):
        if every not in SEEK["every"]: return no("what")
        if sum(a["person"] == person for a in s.alerts) >= SEEK["alerts_most"]: return no("too_many")
        i = s.H.next("w"); s.alerts.append({"id": i, "person": person, "look": copy.deepcopy(look), "told": [j["id"] for j in s.find(look, person)["jobs"]], "day": s.H.today(), "today": 0, "every": every, "made": s.H.today()}); return yes(id=i)

    def stop(s, person, i):
        n = len(s.alerts); s.alerts = [a for a in s.alerts if not (a["id"] == i and a["person"] == person)]; return no("not_yours") if n == len(s.alerts) else yes()

    def often(s, person, i, every):
        a = next((a for a in s.alerts if a["id"] == i and a["person"] == person), None)
        if not a or every not in SEEK["every"]: return no("not_yours")
        a["every"] = every; return yes()

    def ring(s):
        """New jobs since last time: each once for a person, and never more in a day than allowed; the rest wait for tomorrow."""
        t, n = s.H.today(), 0
        for a in s.alerts:
            if a["day"] != t: a["day"] = t; a["today"] = 0
        for a in s.alerts:
            if a.get("every") == "week" and days(a["made"], t) % 7: continue        # once a week, on the day it was made
            for x in s.find(a["look"], a["person"])["jobs"]:
                i, mine = x["id"], [y for y in s.alerts if y["person"] == a["person"]]
                if any(i in y["told"] and y is not a for y in mine):
                    if i not in a["told"]: a["told"].append(i)
                    continue
                if i in a["told"] or any(y["job"] == i and y["person"] == a["person"] for y in s.H.apps): continue
                if sum(y["today"] for y in mine) >= SEEK["alerts_day"]: break
                a["told"].append(i); a["today"] += 1; n += 1; s.told(a["person"], "alert", i)
        return n

    # ---- a business looks for people
    def _sees(s, p, org, checked): return p["open"] != "nobody" and p["worksAt"] != org and org not in p["hide"] and (p["open"] == "everyone" or checked)
    def _key_of(s, person):
        if person not in s.keys: s.keys[person] = s.H.next("k")
        return s.keys[person]

    def people(s, by, org, want):
        """Only people who opened their profile to such a business. No name before they say yes."""
        if not s.H.may(by, org, APPLY["decide"]): return []
        o, need, near = s.H.org(org), [key(x) for x in want.get("skills") or []], want.get("near"); out = []
        for p in s.profiles:
            if not s._sees(p, org, o["checked"]) or (want.get("country") and p["country"] != want["country"]) or not all(n in [key(x) for x in p["skills"]] for n in need): continue
            if near and want.get("within") is not None and (p["spot"] is None or distance_m((near["lat"], near["lon"]), (p["spot"]["lat"], p["spot"]["lon"])) > want["within"]): continue
            out.append({"key": s._key_of(p["person"]), "skills": list(p["skills"]), "proved": s._proved(p["person"]), "langs": list(p["langs"]), "from": p["from"]})
        return sorted(out, key=lambda x: x["key"])

    def write(s, by, org, k, words):
        if not s.H.may(by, org, APPLY["decide"]): return no("not_allowed")
        o, person, t = s.H.org(org), next((p for p, x in s.keys.items() if x == k), None), s.H.today(); p = person and s.profile(person)
        if not o["checked"]: return no("not_checked")
        if not p or not s._sees(p, org, True): return no("gone")
        if not words.strip(): return no("words")
        if contact(words): return no("contact")
        mine = [n for n in s.notes if n["org"] == org]
        if any(n["person"] == person and n["state"] != "yes" and days(n["day"], t) < 90 for n in mine): return no("twice")
        if sum(n["person"] == person and n["day"] == t for n in s.notes) >= SEEK["contacts_day"]: return no("later")
        most = s.H.plan(org).get("contacts")
        if most is not None and sum(n["day"][:7] == t[:7] for n in mine) >= most: return no("plan")
        i = s.H.next("n"); s.notes.append({"id": i, "org": org, "person": person, "by": by, "day": t, "words": words.strip(), "state": "sent"}); s.told(person, "wrote", org); return yes(id=i)

    def say(s, person, i, ok):
        n = next((x for x in s.notes if x["id"] == i and x["person"] == person), None)
        if not n: return no("not_yours")
        if n["state"] != "sent": return no("ended")
        n["state"] = "yes" if ok else "no"; return yes()

    def answered(s, by, org):
        return [{"id": n["id"], "state": n["state"], "name": (s.profile(n["person"]) or {}).get("name") if n["state"] == "yes" else None} for n in s.notes if n["org"] == org] if s.H.may(by, org, APPLY["decide"]) else []

    # ---- the work passport
    def confirm(s, d):
        """Written only by who confirms it: a business about its own work, a school or a licensed partner."""
        if d["kind"] not in PASS["kinds"] or not d["what"].strip() or not day_ok(d["from"]) or (d["to"] is not None and (not day_ok(d["to"]) or d["to"] < d["from"])): return no("what")
        if d["proof"] == "employer" and (not d["org"] or not s.H.may(d["by"], d["org"], JOB["approve"])): return no("not_allowed")
        if d["by"] == d["person"] and any(x["id"] == d["by"] for x in s.H.staff): return no("own_work")
        if d["fixes"] is not None:
            o = next((l for l in s.lines if l["id"] == d["fixes"]), None)
            if not o or o["person"] != d["person"] or o["org"] != d["org"] or any(l["fixes"] == d["fixes"] for l in s.lines): return no("what")
        i = s.H.next("l"); s.lines.append({**copy.deepcopy(d), "what": d["what"].strip(), "id": i, "says": ""}); return yes(id=i)

    def wrong(s, person, i, words):
        l = next((x for x in s.lines if x["id"] == i and x["person"] == person), None)
        if not l: return no("not_yours")
        if not words.strip(): return no("words")
        l["says"] = words.strip(); return yes()

    def passport(s, person):
        fixed = {l["fixes"] for l in s.lines}; l = sorted(({**x, "replaced": x["id"] in fixed} for x in s.lines if x["person"] == person), key=lambda x: x["id"]); return sorted(l, key=lambda x: x["from"], reverse=True)

    def share(s, person, to, lines, n):
        if not to.strip() or not lines or any(not any(l["id"] == x and l["person"] == person for l in s.lines) for x in lines): return no("what")
        if not whole(n, 1) or n > PASS["share_most_days"]: return no("days")
        i = s.H.next("s"); s.shares.append({"id": i, "person": person, "to": to.strip(), "lines": list(lines), "until": add(s.H.today(), n), "off": False}); return yes(id=i)

    def unshare(s, person, i):
        x = next((x for x in s.shares if x["id"] == i and x["person"] == person), None)
        if not x: return no("not_yours")
        x["off"] = True; return yes()

    def shared(s, i, to):
        x = next((x for x in s.shares if x["id"] == i), None)
        if not x or x["off"] or x["to"] != to or x["until"] < s.H.today(): return None
        return [dict(l) for l in s.lines if l["person"] == x["person"] and (l["id"] in x["lines"] or (l["fixes"] is not None and l["fixes"] in x["lines"]))]

    # ---- rating a workplace
    def rate(s, person, org, stars, words=""):
        """Only somebody whose passport says they worked there, once a year; the rating keeps the line, never the name."""
        t, mine = s.H.today(), [x for x in s.lines if x["person"] == person and x["org"] == org]; l = next((x for x in mine if x["kind"] in ("job", "shift") and x["proof"] == "employer"), None)
        if not l: return no("not_worked")
        if not whole(stars, 1) or stars > REVIEWS["most"]: return no("marks")
        if contact(words): return no("contact")
        ids = {x["id"] for x in mine}
        if any(r["org"] == org and r["line"] in ids and days(r["day"], t) < 365 for r in s.rated): return no("twice")
        s.rated.append({"org": org, "line": l["id"], "stars": stars, "day": t, "words": words.strip(), "answer": ""}); return yes()

    def reply(s, by, org, words, answer):
        if not s.H.may(by, org, JOB["approve"]): return no("not_allowed")
        r = words and s.rating(org) and next((x for x in s.rated if x["org"] == org and x["words"] == words), None)
        if not r: return no("gone")
        if not answer.strip(): return no("words")
        if contact(answer): return no("contact")
        r["answer"] = answer.strip(); return yes()

    def rating(s, org):
        """Nothing below five. The average in hundredths, the words without who or when."""
        l = [r for r in s.rated if r["org"] == org]; n = len(l)
        return None if n < REVIEWS["from"] else {"all": (sum(r["stars"] for r in l) * 200 + n) // (n * 2), "from": n, "words": sorted(({"words": r["words"], "answer": r["answer"]} for r in l if r["words"]), key=lambda x: x["words"])}

    def save(s): return copy.deepcopy({k: getattr(s, k) for k in s.KEPT})
    def load(s, x):
        for k in s.KEPT: setattr(s, k, copy.deepcopy(x.get(k, [])))
        return s
