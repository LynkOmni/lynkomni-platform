"""Your look in the cloud (SUPPORT, owner locked 2026-12-25): the page of a business's own help desk, kept, undone, planned for a day and moved
with the plan, on the engine core/own_look.py, the same as the app's (ts/src/ownlook.ts). The customer's page is made only here, from what the
business saved and never from what a browser says.

Rules kept here: only a person who may set the desk up changes the look; what an app sends is built again by core/own_look.py `whole`; the
words, contacts and links live in the vault, and the log hears only which step was taken; a visitor is only a short mark, counted once."""
import json
import time

from core import bizcal, own_look as O

minute = lambda t: int(t // 60)
HOST = "shop.lynkomni.com"
CHANGES = ("undo", "unplan", "add_brand", "remove_brand", "copy", "keep_version")


class Met:
    """The marks of visitors already counted, kept in the store so a new start of the cloud counts nobody twice."""
    def __init__(s, db, business): s.db, s.b = db, business
    def __contains__(s, k): return s.db.execute("select 1 from own_look_met where business=? and mark=?", (s.b, k)).fetchone() is not None
    def __iter__(s): return iter([k for (k,) in s.db.execute("select mark from own_look_met where business=?", (s.b,)).fetchall()])
    def add(s, k): s.db.execute("insert or ignore into own_look_met values(?,?)", (s.b, k))
    def discard(s, k): s.db.execute("delete from own_look_met where business=? and mark=?", (s.b, k))


class OwnLooks:
    def __init__(s, p):
        s.p, s.db, s.desks, s.looks, s.proven = p, p.c.store.db, p.own_help, {}, lambda business: ()        # proven: names other businesses have shown are theirs
        s.db.execute("create table if not exists own_look(business text primary key, ref text)"); s.db.execute("create table if not exists own_look_met(business text, mark text, primary key(business, mark))"); s.db.commit()

    # ---- kept
    def of(s, business, now=None):
        """The looks of the business on the plan it has now; before the first change, its name in the first ready colour."""
        d = s.desks.of(business)
        if not d: return None
        L = s.looks.get(business)
        if not L:
            r = s.db.execute("select ref from own_look where business=?", (business,)).fetchone(); met = Met(s.db, business)
            L = s.looks[business] = O.Looks.opened(json.loads(s.p.vault.get(r[0])), met) if r else O.Looks(d.tier, [{"look": O.new_look(d.teams[0]["name"]), "more": O.new_more()}], met)
        if L.tier != d.tier: L.move(d.tier, minute(time.time() if now is None else now)); s._keep(business, "plan_changed", now)
        return L
    def _keep(s, business, what, now=None):
        subject = f"own_look:{business}"; s.p.vault.delete_subject(subject); s.db.execute("insert or replace into own_look values(?,?)", (business, s.p.vault.put(subject, "note", json.dumps(s.looks[business].state(), ensure_ascii=False)))); s.db.commit()
        if what: s.p.c.store.append("_own_help", "server", "own_help.step", {"business": business, "what": f"look_{what}", "ticket": "", "at": time.time() if now is None else now})
    def _may(s, business, by, now):
        s.desks._inside(business, by, now)
        if not s.desks._desk(business).may(by, "set_up"): raise PermissionError("this person may not change the look")
        return s.of(business, now)

    # ---- the people who set the desk up
    def read(s, business, by, now=None): return s._may(business, by, now).state()
    def _faults(s, business, L, w): return [{"part": "main", "why": x, "box": x} for x in O.look_bad(L.tier, w["look"], s.proven(business))] + O.check(L.tier, w["more"])
    def save(s, business, by, sent, now=None):
        """What is wrong, each with its box, or nothing: then customers see it at once."""
        L, w = s._may(business, by, now), O.whole(sent)
        if w["look"]["brand"] not in L.now: raise KeyError("there is no such brand")
        bad = s._faults(business, L, w)
        if not bad: L.save(w); s._keep(business, "saved", now)
        return bad
    def plan(s, business, by, sent, at, now=None):
        L, w, n = s._may(business, by, now), O.whole(sent), time.time() if now is None else now
        if w["look"]["brand"] not in L.now: raise KeyError("there is no such brand")
        if s._faults(business, L, w): return {"ok": False, "why": "look"}
        r = L.plan(w, minute(at), minute(n))
        if r["ok"]: s._keep(business, "planned", now)
        return r
    def change(s, business, by, step, *args, now=None):
        if step not in CHANGES: raise ValueError("there is no such step")
        L = s._may(business, by, now)
        if step == "add_brand" and O.taken(args[1], s.proven(business)): return {"ok": False, "why": "name_taken"}
        r = getattr(L, step)(*args)
        if r is None or r is True or (isinstance(r, dict) and r["ok"]): s._keep(business, step, now)
        return r

    # ---- the public address (catalog/addresses.v1.json): shop.lynkomni.com/{username}/help, and /help/{brand} for each other brand
    def _handle(s, business): r = s.p.business.db.execute("select username from biz where lynkoid=?", (business,)).fetchone(); return r[0] if r and r[0] else None
    def address(s, business, brand="main"):
        """The address customers get, also in the printed code; None until the business has its handle and its desk is open."""
        h, L = s._handle(business), s.of(business); return f"https://{HOST}/{h}/help" + ("" if brand == "main" else f"/{brand}") if h and L and brand in L.now else None
    def answer(s, path):
        """What an address answers: {status 200, business, brand}, {status 301, to} for another way of writing it, or {status 404}. A desk that is not open, a brand that
        left and a handle nobody has get the same answer."""
        bare = str(path).split("?")[0].split("#")[0]; parts = [x for x in bare.split("/") if x]
        if len(parts) not in (2, 3) or parts[1].lower() != "help": return {"status": 404}
        r = s.p.business.db.execute("select lynkoid from biz where username=?", (parts[0].lower().lstrip("@"),)).fetchone(); L = s.of(r[0]) if r else None; brand = parts[2].lower() if len(parts) == 3 else "main"
        if not L or brand not in L.now: return {"status": 404}
        main = s.address(r[0], brand); return {"status": 200, "business": r[0], "brand": brand} if main == f"https://{HOST}{bare}" else {"status": 301, "to": main}

    # ---- the customer's page
    def _moment(s, d, page, back, visitor, at):
        cal = d.hours[0]["cal"]; day = (at + cal["offset"]) // 1440
        return {"open": any(bizcal.minutes(h["cal"], at, at + 1) > 0 for h in d.hours), "back": bool(back), "page": page if isinstance(page, str) else "", "day": (day + 3) % 7 + 1, "visitor": visitor}
    def page(s, business, brand="main", lang="en", hours="", page="", visitor=None, customer=None, now=None):
        """All a customer's page needs of one brand, in both themes. Nothing in it comes from another brand, and who is behind it is always said.
        Someone known is a customer whose ticket the desk already has."""
        L = s.of(business, now); d = s.desks.of(business); at = minute(time.time() if now is None else now)
        if not L or brand not in L.now: return None
        w = L.now[brand]; look, more = w["look"], w["more"]; when = s._moment(d, page, customer is not None and any(t["customer"] == customer for t in d.tickets), visitor, at); g = O.greet(more, lang, when)
        if g and visitor and O.said(next(x for x in more["greets"] if x["id"] == g["id"])["second"]): L.saw(brand, g, visitor); s._keep(business, "", now)
        return {"brand": brand, "title": look["name"], "behind": L.now["main"]["look"]["name"] if "main" in L.now else look["name"], "powered": look["powered"], "assistant": look["assistant"], "not_a_person": True, "open": when["open"], "welcome": O.welcome(look, more, lang, when), "greet": g and {"id": g["id"], "version": g["version"]},
                "words": {k: O.say(more["words"].get(k), lang) for k in O.P["words"]}, "colours": {m: O.colours(look, more, m) for m in ("light", "dark")}, "letters": more["letters"], "sounds": more["sounds"], "chat": {**more["chat"], "words": O.say(more["chat"]["words"], lang)}, "foot": O.foot(look["name"], more, hours),
                "questions": [{**{k: v for k, v in q.items() if k != "ask"}, "ask": O.say(q["ask"], lang)} for q in more["questions"]], "rating": {"style": more["rating"]["style"], "ask": O.say(more["rating"]["ask"], lang)}, "warn": d.strict["warn"], "address": s.address(business, brand), "own_address": look["address"]}
    def ask(s, business, customer, name, text, lang, brand="main", said=None, page="", visitor=None, greet=None, now=None, **more):
        """A customer asks on that page: the answers to the questions before the chat are checked here, and join the ticket as its first note."""
        L = s.of(business, now)
        if not L or brand not in L.now: raise KeyError("there is no such page")
        a = O.answers(L.now[brand]["more"], said or {})
        if a["bad"]: return {"ok": False, "why": "questions", "bad": a["bad"]}
        r = s.desks.ask(business, customer, name, text, lang, "help_page", brand, now=now, **more)
        if not r["ok"]: return r
        qs = {q["id"]: O.say(q["ask"], lang) for q in L.now[brand]["more"]["questions"]}
        if a["kept"]: s.desks.first_note(business, r["id"], "\n".join(f"{qs[k]} {v}" for k, v in a["kept"].items()), now)
        if greet and visitor and greet.get("version") in ("a", "b") and any(g["id"] == greet.get("id") for g in L.now[brand]["more"]["greets"]): L.asked(brand, {"id": greet["id"], "version": greet["version"]}, visitor); s._keep(business, "", now)
        return r

    def tick(s, business, now):
        """What was planned for this day becomes what customers see."""
        if not s.db.execute("select 1 from own_look where business=?", (business,)).fetchone(): return []
        L = s.of(business, now); done = L.tick(minute(now)) if L else []
        if done: s._keep(business, "came_by_plan", now)
        return done


def register(flow, p):
    def planned(f, m, pl, now):
        done = p.own_look.tick(m, now); return {"brands": done, "why": "the look this business planned for today"} if done else None
    flow.handle("own-look-planned", planned)
