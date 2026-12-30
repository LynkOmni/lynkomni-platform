"""Your look in the cloud (SUPPORT, owner locked 2026-12-25): the page of a business's own help desk, kept, undone, planned for a day and moved
with the plan, on the engine core/own_look.py, the same as the app's (ts/src/ownlook.ts). The customer's page is made only here, from what the
business saved and never from what a browser says.

Rules kept here: only a person who may set the desk up changes the look; what an app sends is built again by core/own_look.py `whole`; the
words, contacts and links live in the vault, and the log hears only which step was taken; a visitor is only a short mark, counted once."""
import io
import json
import secrets
import time
import uuid

from core import bizcal, cart, own_look as O
from core import emails
from services import images

minute = lambda t: int(t // 60)
HOST = "shop.lynkomni.com"
RECORD = "_lynkomni-help"
CHANGES = ("undo", "unplan", "add_brand", "remove_brand", "copy", "keep_version", "use_look", "drop_look")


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
        s.db.execute("create table if not exists own_look(business text primary key, ref text)"); s.db.execute("create table if not exists own_look_met(business text, mark text, primary key(business, mark))"); s.db.execute("create table if not exists own_look_sites(business text, brand text, host text, token text, is_on int, looked real, n integer primary key autoincrement, unique(business, brand))"); s.db.commit()
        s.db.execute("create table if not exists own_look_mail(business text, brand text, address text, is_on int, primary key(business, brand))"); s.mail = None      # mail: the delivery partner's door (services/emails.py EmailDoor), or None while there is none
        s.records = None                                       # the texts found now at a name of the internet's address book, or None while nothing can be looked up (later item own_page_hosting)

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
        if not bad:
            wait = L.needs_second(w)
            if wait: L.ask_second(w, by)
            else: L.save(w)
            s._keep(business, "words_wait" if wait else "saved", now)
        return bad
    def set_second(s, business, by, on, now=None):
        """The owner chooses whether another person reads new words first (Max)."""
        L = s._may(business, by, now)
        if not s.desks._desk(business).may(by, "people"): raise PermissionError("only an owner chooses this")
        done = L.set_second(on is True)
        if done: s._keep(business, "second_on" if on is True else "second_off", now)
        return done
    def waiting(s, business, by, now=None): return {k: {"by": a["by"], "at": a["at"], "whole": a["whole"]} for k, a in s._may(business, by, now).asks.items()}
    def agree(s, business, by, brand, yes, now=None):
        """The one who made a change can take it back, never say yes to it."""
        L = s._may(business, by, now); done = L.agree(brand, by, yes is True, minute(time.time() if now is None else now))
        if done: s._keep(business, "words_yes" if yes is True else "words_no", now)
        return done
    def keep_look(s, business, by, sent, name, now=None):
        """How this look looks is kept under a name of the business's own; its words, contacts and links are not part of it."""
        L, w = s._may(business, by, now), O.whole(sent)
        if w["look"]["brand"] not in L.now: raise KeyError("there is no such brand")
        if s._faults(business, L, w): return {"ok": False, "why": "look"}
        r = L.keep_look(w, name if isinstance(name, str) else "")
        if r["ok"]: s._keep(business, "look_kept", now)
        return r
    def plan(s, business, by, sent, at, now=None):
        L, w, n = s._may(business, by, now), O.whole(sent), time.time() if now is None else now
        if w["look"]["brand"] not in L.now: raise KeyError("there is no such brand")
        if s._faults(business, L, w): return {"ok": False, "why": "look"}
        if L.needs_second(w) and minute(n) < minute(at) <= minute(n) + O.P["plan_ahead_days"] * 1440:
            L.ask_second(w, by, minute(at)); s._keep(business, "words_wait", now); return {"ok": True, "waits": True}
        r = L.plan(w, minute(at), minute(n))
        if r["ok"]: s._keep(business, "planned", now)
        return r
    def change(s, business, by, step, *args, now=None):
        if step not in CHANGES: raise ValueError("there is no such step")
        L = s._may(business, by, now)
        if step == "add_brand" and O.taken(args[1], s.proven(business)): return {"ok": False, "why": "name_taken"}
        r = getattr(L, step)(*args)
        if step == "remove_brand" and r:
            for what in ("", ":icon", ":assistant", *(f":foot{i}" for i in range(1, O.P["foot_pictures"]["max"] + 1))):
                for x in s.p.images.shown(business, "logo", s._logo_id(business, args[0], what)): s.p.images.remove(business, x)
        if r is None or r is True or (isinstance(r, dict) and r["ok"]): s._keep(business, step, now)
        return r

    # ---- the logo of each brand's page. It is kept, checked and scanned by services/images.py; until the main page has its own, the business's logo shows there.
    def _logo_id(s, business, brand, what=""): return str(uuid.uuid5(uuid.NAMESPACE_URL, f"own_look:{business}:{brand}{what}"))
    def icon(s, business, brand="main", what="icon"):
        """The business's own picture on the chat button, or of its assistant, from Pro; nothing shows before its check."""
        own = s.p.images.shown(business, "logo", s._logo_id(business, brand, f":{what}")) if O.at_least(s.of(business).tier, O.P["icon"]["from"]) else None; return own[0] if own else None
    def logo(s, business, brand="main"):
        """The number of the picture customers see on this page, or None; nothing shows before its check."""
        own = s.p.images.shown(business, "logo", s._logo_id(business, brand)); return own[0] if own else next(iter(s.p.images.shown(business, "logo")), None) if brand == "main" else None
    def foot_pictures(s, business, brand="main"):
        """The pictures in the foot, such as a member's badge, each with what it shows; from Pro."""
        shows = s.of(business).now[brand]["more"]["footer"].get("shows", []); got = [(i, s.icon(business, brand, f"foot{i + 1}")) for i in range(O.P["foot_pictures"]["max"])]
        return [{"picture": p, "shows": shows[i].strip() if i < len(shows) else ""} for i, p in got if p]
    def set_logo(s, business, by, brand, data, ask_for_check=False, now=None, icon=""):
        """icon: "icon" for the chat button, "assistant" for the assistant. A new logo for one brand. A picture that breaks a rule raises PictureRefused with every reason, and the old one stays."""
        L = s._may(business, by, now)
        if brand not in L.now: raise KeyError("there is no such brand")
        if icon not in ("", "icon", "assistant", *(f"foot{i}" for i in range(1, O.P["foot_pictures"]["max"] + 1))): raise ValueError("there is no such picture")
        if icon and not O.at_least(L.tier, O.P["icon"]["from"]): raise PermissionError("a picture on the button comes with a higher plan")
        r = s.p.images.add(business, "logo", data, for_id=s._logo_id(business, brand, f":{icon}" if icon else ""), ask_for_check=ask_for_check); s._keep(business, icon or "logo", now); return r
    def drop_logo(s, business, by, brand, now=None, icon=""):
        s._may(business, by, now); own = s.p.images.shown(business, "logo", s._logo_id(business, brand, f":{icon}" if icon else ""))
        for x in own: s.p.images.remove(business, x)
        if own: s._keep(business, f"{icon}_removed" if icon else "logo_removed", now)
        return bool(own)

    # ---- the emails a customer gets about a ticket, in the business's own look (core/emails.py compose look)
    def letter(s, business, brand="main", now=None):
        """Free: the name. Plus: the logo and the readable colours too. Pro: the head of the page's own layout. Who is behind a brand is always said."""
        L = s.of(business, now)
        if not L or brand not in L.now: return None
        w, tier = L.now[brand], L.tier; look, more = w["look"], w["more"]; own = tier != "free"; pic = s.logo(business, brand) if own else None
        c = {m: {k: O.colours(look, more, m)["main"][k] for k in ("fill", "on")} for m in ("light", "dark")} if own else None; main = L.now["main"]["look"]["name"] if "main" in L.now else look["name"]
        return {"name": look["name"], "logo": s._png(pic) if pic else None, "colours": c, "head": O.P["layouts"][more.get("layout", 0)]["head"] if tier in ("pro", "max") else "bar", "sender": s.mail_from(business, brand),
                "foot": [x for r in O.foot(look["name"], more, "") if r["part"] != "name" for x in r["text"]] + ([main] if main != look["name"] else []), "powered": look["powered"]}
    def _png(s, picture):
        """The logo as a PNG: many mail programs draw nothing else."""
        from PIL import Image
        sizes = images.BR.KINDS["logo"]["sizes"]; data = s.p.images.store.get(f"{picture}/{sizes[-1]}")
        if not data: return None
        im = Image.open(io.BytesIO(data)).convert("RGBA"); im.thumbnail((320, 80)); out = io.BytesIO(); im.save(out, "PNG"); return out.getvalue()

    # ---- its own address on those emails, from Pro. It counts only while the domain's records name LynkOmni's delivery partner.
    def _mails(s, business): return s.db.execute("select brand, address, is_on from own_look_mail where business=? order by rowid", (business,)).fetchall()
    def mail_from(s, business, brand="main"):
        L = s.of(business); most = O.PLANS["limits"]["own_addresses"][L.tier] if L else 0
        rows = [r for r in s._mails(business) if L and r[0] in L.now]; rows = rows if most is None else rows[:most]; return next((r[1] for r in rows if r[0] == brand and r[2]), None)
    def mail_site(s, business, by, brand="main", now=None):
        s._may(business, by, now); r = next((r for r in s._mails(business) if r[0] == brand), None)
        return r and {"address": r[1], "on": s.mail_from(business, brand) == r[1], "records": s.mail.to_add(r[1].split("@")[1]) if s.mail else []}
    def ask_mail(s, business, by, brand, text, now=None):
        """The records to add; emails keep going out from LynkOmni's address until they are found."""
        L = s._may(business, by, now); most, address = O.PLANS["limits"]["own_addresses"][L.tier], O.mail_address(text)
        if brand not in L.now: raise KeyError("there is no such brand")
        if most == 0: return {"ok": False, "why": "plan"}
        if not address: return {"ok": False, "why": "address"}
        if s.mail is None: return {"ok": False, "why": "later"}
        if most is not None and sum(r[0] != brand and r[0] in L.now for r in s._mails(business)) >= most: return {"ok": False, "why": "limit", "limit": most}
        if s.db.execute("select 1 from own_look_mail where substr(address, instr(address, '@') + 1)=? and business<>? and is_on=1", (address.split("@")[1], business)).fetchone(): return {"ok": False, "why": "taken"}
        s.db.execute("insert or replace into own_look_mail values(?,?,?,0)", (business, brand, address)); s.db.commit(); s._keep(business, "mail_asked", now); return {"ok": True, **s.mail_site(business, by, brand, now)}
    def check_mail(s, business, by, brand="main", now=None):
        """Read by the cloud itself, never told by an app; each email reads them again before it goes (services/emails.py)."""
        s._may(business, by, now); r = next((r for r in s._mails(business) if r[0] == brand), None)
        if not r or not s.mail: return False
        host = r[1].split("@")[1]; on = not emails.proof(host, s.mail.records(host), own=True) and not s.db.execute("select 1 from own_look_mail where substr(address, instr(address, '@') + 1)=? and business<>? and is_on=1", (host, business)).fetchone()
        s.db.execute("update own_look_mail set is_on=? where business=? and brand=?", (int(on), business, brand)); s.db.commit()
        if on != bool(r[2]): s._keep(business, "mail_on" if on else "mail_off", now)
        return on
    def drop_mail(s, business, by, brand="main", now=None):
        s._may(business, by, now); n = s.db.execute("delete from own_look_mail where business=? and brand=?", (business, brand)).rowcount; s.db.commit()
        if n: s._keep(business, "mail_dropped", now)
        return n > 0

    # ---- the public address (catalog/addresses.v1.json): shop.lynkomni.com/{username}/help, and /help/{brand} for each other brand
    def _handle(s, business): r = s.p.business.db.execute("select username from biz where lynkoid=?", (business,)).fetchone(); return r[0] if r and r[0] else None
    def address(s, business, brand="main"):
        """The address customers get, also in the printed code; None until the business has its handle and its desk is open."""
        own = s.site_host(business, brand)
        return f"https://{own}/" if own else s._ours(business, brand)
    def _ours(s, business, brand):
        h, L = s._handle(business), s.of(business); return f"https://{HOST}/{h}/help" + ("" if brand == "main" else f"/{brand}") if h and L and brand in L.now else None
    def article_address(s, business, article):
        """The address of one shown article, the same for every brand, so search engines find one page and not five."""
        h, d = s._handle(business), s.desks.of(business); return f"https://{HOST}/{h}/help/articles/{article}" if h and d and any(a["id"] == article and d.may_open(a, "") for a in d.articles) else None
    def _article_at(s, parts, bare):
        r = s.p.business.db.execute("select lynkoid from biz where username=?", (parts[0].lower().lstrip("@"),)).fetchone(); main = s.article_address(r[0], parts[3].lower()) if r else None
        return {"status": 404} if not main else {"status": 200, "business": r[0], "brand": "main", "article": parts[3], **({"headers": {"X-Robots-Tag": "noindex"}} if (x := next(a for a in s.desks.of(r[0]).articles if a["id"] == parts[3])).get("quiet") or x.get("for") == "link" else {})} if main == f"https://{HOST}{bare}" else {"status": 301, "to": main}
    def answer(s, path, host=HOST):
        """What an address answers: {status 200, business, brand}, {status 301, to} for another way of writing it, or {status 404}. A desk that is not open, a brand that
        left and a handle nobody has get the same answer."""
        bare = str(path).split("?")[0].split("#")[0]
        if host != HOST:
            r = s.db.execute("select business, brand from own_look_sites where host=? and is_on=1", (str(host).lower(),)).fetchone()
            if not r or not s.site_host(*r): return {"status": 404}
            if bare in ("", "/"): return {"status": 200, "business": r[0], "brand": r[1]}
            to = s.desks.of(r[0]).moved_to(bare); return {"status": 301, "to": s.article_address(r[0], to)} if to else {"status": 404}          # an address from the business's former help desk
        parts = [x for x in bare.split("/") if x]
        if len(parts) == 4 and [x.lower() for x in parts[1:3]] == ["help", "articles"]: return s._article_at(parts, bare)
        if len(parts) not in (2, 3) or parts[1].lower() != "help": return {"status": 404}
        r = s.p.business.db.execute("select lynkoid from biz where username=?", (parts[0].lower().lstrip("@"),)).fetchone(); L = s.of(r[0]) if r else None; brand = parts[2].lower() if len(parts) == 3 else "main"
        if not L or brand not in L.now: return {"status": 404}
        main = s.address(r[0], brand); return {"status": 200, "business": r[0], "brand": brand} if main == f"https://{HOST}{bare}" else {"status": 301, "to": main}

    # ---- the business's own web address, one for each brand. It counts only while the record LynkOmni gave is found at the business's own domain settings; when the
    # record is gone, or the plan no longer has it, customers go to LynkOmni's address by themselves.
    def _sites(s, business): return s.db.execute("select brand, host, token, is_on from own_look_sites where business=? order by n", (business,)).fetchall()
    def site_host(s, business, brand="main"):
        d, L = s.desks.of(business), s.of(business); most = O.PLANS["limits"]["own_addresses"][d.tier] if d else 0
        rows = [r for r in s._sites(business) if L and r[0] in L.now]; rows = rows if most is None else rows[:most]; return next((r[1] for r in rows if r[0] == brand and r[3]), None)
    def site(s, business, by, brand="main", now=None):
        s._may(business, by, now); r = next((r for r in s._sites(business) if r[0] == brand), None)
        return r and {"host": r[1], "on": s.site_host(business, brand) == r[1], "record": {"name": f"{RECORD}.{r[1]}", "value": r[2]}}
    def ask_site(s, business, by, brand, text, now=None):
        """The record to add; nothing changes for customers until it is found."""
        L, d = s._may(business, by, now), s.desks.of(business); most, h = O.PLANS["limits"]["own_addresses"][d.tier], cart.domain(text)
        if brand not in L.now: raise KeyError("there is no such brand")
        if most == 0: return {"ok": False, "why": "plan"}
        if not h: return {"ok": False, "why": "host"}
        if most is not None and sum(r[0] != brand and r[0] in L.now for r in s._sites(business)) >= most: return {"ok": False, "why": "limit", "limit": most}
        if s.db.execute("select 1 from own_look_sites where host=? and (is_on=1 or business=?) and not (business=? and brand=?)", (h, business, business, brand)).fetchone() or any(x["host"] == h and (x["on"] or k[0] == business) for k, x in s.p.domains.rows.items()): return {"ok": False, "why": "taken"}
        if not any(r[0] == brand and r[1] == h for r in s._sites(business)):
            s.db.execute("delete from own_look_sites where business=? and brand=?", (business, brand)); s.db.execute("insert into own_look_sites(business, brand, host, token, is_on, looked) values(?,?,?,?,0,0)", (business, brand, h, secrets.token_hex(16))); s.db.commit(); s._keep(business, "site_asked", now)
        return {"ok": True, **s.site(business, by, brand, now)}
    def drop_site(s, business, by, brand, now=None):
        s._may(business, by, now); n = s.db.execute("delete from own_look_sites where business=? and brand=?", (business, brand)).rowcount; s.db.commit()
        if n: s._keep(business, "site_dropped", now)
        return n > 0
    def check_site(s, business, by, brand, now=None):
        s._may(business, by, now); return s._look_up(business, brand, time.time() if now is None else now)
    def _look_up(s, business, brand, now):
        """Looked up by the cloud itself, never told by an app. While nothing can be looked up nothing changes."""
        r = next((r for r in s._sites(business) if r[0] == brand), None); found = s.records(f"{RECORD}.{r[1]}") if r and s.records else None
        if found is None: return bool(r and r[3])
        on = r[2] in found and not s.db.execute("select 1 from own_look_sites where host=? and is_on=1 and business<>?", (r[1], business)).fetchone() and not any(x["host"] == r[1] and x["on"] for x in s.p.domains.rows.values())
        s.db.execute("update own_look_sites set is_on=?, looked=? where business=? and brand=?", (int(on), now, business, brand)); s.db.commit()
        if on != bool(r[3]): s._keep(business, "site_on" if on else "site_off", now)
        return on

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
        return {"brand": brand, "title": look["name"], "behind": L.now["main"]["look"]["name"] if "main" in L.now else look["name"], "powered": look["powered"], "assistant": look["assistant"], "team": look.get("team") or look["name"], "logo": s.logo(business, brand), "not_a_person": True, "open": when["open"], "welcome": O.welcome(look, more, lang, when), "greet": g and {"id": g["id"], "version": g["version"]},
                "words": {k: O.say(more["words"].get(k), lang) for k in O.P["words"]}, "colours": {m: O.colours(look, more, m) for m in ("light", "dark")}, "letters": more["letters"], "sounds": more["sounds"], "layout": O.lay(more), "chat": {**more["chat"], "words": O.say(more["chat"]["words"], lang), "hello": O.say(more["chat"].get("hello"), lang)}, "foot": O.foot(look["name"], more, hours, when["page"]), "foot_columns": more["footer"].get("columns", 1), "icon": s.icon(business, brand), "assistant_picture": s.icon(business, brand, "assistant"),
                "questions": [{**{k: v for k, v in q.items() if k != "ask"}, "ask": O.say(q["ask"], lang)} for q in more["questions"]], "forms": [{"id": f["id"], "name": O.say(f["name"], lang)} for f in more.get("forms", ())], "marks": [{"text": x, "stars": n} for ms in [O.marks_of(O.say(more["rating"].get("marks"), lang) or "")] if more["rating"]["style"] == "own" and len(ms) > 1 for x, n in zip(ms, O.mark_stars(len(ms)))], "foot_pictures": s.foot_pictures(business, brand),
                "rating": {"style": more["rating"]["style"], "ask": O.say(more["rating"]["ask"], lang)}, "warn": d.strict["warn"], "address": s.address(business, brand), "known": d.known_on(brand, lang), "signed_in": d.basics["signed_in"], "files": d.may_send(customer or ""), "usual": d.usual(brand, at)}
    def ask(s, business, customer, name, text, lang, brand="main", said=None, page="", visitor=None, greet=None, now=None, **more):
        """A customer asks on that page: the answers to the questions before the chat are checked here, and join the ticket as its first note."""
        L = s.of(business, now)
        if not L or brand not in L.now: raise KeyError("there is no such page")
        a = O.answers(L.now[brand]["more"], said or {})
        if a["bad"]: return {"ok": False, "why": "questions", "bad": a["bad"]}
        r = s.desks.ask(business, customer, name, text, lang, "help_page", brand, now=now, **more)
        if not r["ok"]: return r
        qs = {q["id"]: O.say(q["ask"], lang) for q in L.now[brand]["more"]["questions"]}; ticks = {q["id"] for q in L.now[brand]["more"]["questions"] if q["kind"] == "yes"}
        form = next((O.say(f["name"], lang) for f in L.now[brand]["more"].get("forms", ()) if f["id"] == (said or {}).get("_form")), "")
        if a["kept"] or form: s.desks.first_note(business, r["id"], "\n".join([*([form] if form else []), *(f"{qs[k]} {({'yes': '✓', 'no': '✗'}[v] if k in ticks else ', '.join(v.splitlines()))}" for k, v in a["kept"].items())]), now)
        if greet and visitor and greet.get("version") in ("a", "b") and any(g["id"] == greet.get("id") for g in L.now[brand]["more"]["greets"]): L.asked(brand, {"id": greet["id"], "version": greet["version"]}, visitor); s._keep(business, "", now)
        return r

    def tick(s, business, now):
        """What was planned for this day becomes what customers see."""
        for (brand,) in s.db.execute("select brand from own_look_sites where business=? and is_on=1 and looked<?", (business, now - 86400)).fetchall(): s._look_up(business, brand, now)          # once a day: is the record still there
        if not s.db.execute("select 1 from own_look where business=?", (business,)).fetchone(): return []
        L = s.of(business, now); done = L.tick(minute(now)) if L else []
        if done: s._keep(business, "came_by_plan", now)
        return done


def register(flow, p):
    def planned(f, m, pl, now):
        done = p.own_look.tick(m, now); return {"brands": done, "why": "the look this business planned for today"} if done else None
    flow.handle("own-look-planned", planned)
