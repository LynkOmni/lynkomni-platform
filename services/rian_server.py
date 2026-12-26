"""LynkOmni's own AI server for open chat (LynkRian Volt; catalog/rian-server.v1.json). The device asks; this side decides again by itself what the
account may still use, whether free chats are paused and what is switched off, so a changed app gains nothing. Many people at once wait in one
fair line, the same question is never counted twice, and a question without an answer is given back.

It keeps no word of a chat. The money: core/rian_desk.py Ceiling; the switches: core/assist_quality.py Switches of the Control Center."""
import json, os, re, threading

from core import rian_chat, rian_choice, rian_desk
from services import rian_chat_runner, rian_speech

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-server.v1.json"), encoding="utf-8") as _f:
    SERVER = json.load(_f)
_MAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@.,;:!?)]+")
_LONG = re.compile(r"(?<![\d.,])\d(?:[ -]?\d){12,18}(?![\d])")
_PHONE = re.compile(r"\+\d(?:[ ()./-]{0,2}\d){6,14}|(?<![\d.,/-])\(?0\d(?:[ ()-]?\d){6,11}(?![\d.,/-]*\d)")
_DATE = re.compile(r"\d{1,2}[ -]\d{1,2}[ -]\d{4}")


def _card(m):
    d = [int(c) for c in m[0] if c.isdigit()][::-1]
    return "•••" if (sum(d[0::2]) + sum(sum(divmod(2 * x, 10)) for x in d[1::2])) % 10 == 0 else m[0]


def clean(text):
    """Without email addresses, card numbers and phone numbers. Amounts and dates stay: the question is often about them."""
    out = _LONG.sub(_card, _MAIL.sub("•••", text))
    return _PHONE.sub(lambda m: m[0] if _DATE.fullmatch(m[0]) else "•••", out)


class _Clean:
    """The model behind the cleaning: it never sees what clean() takes out."""
    def __init__(self, model):
        self.model = model

    def ask(self, prompt, more=None):
        return self.model.ask({**prompt, "system": clean(prompt["system"]), "messages": [{**m, "content": clean(m["content"])} for m in prompt["messages"]]}, more)


class Server:
    """model: a chat model on this very machine; switches(): the targets switched off at the moment; guard: services/rian_guard.py Guard, the second look; clock(): seconds; today(country): YYYY-MM-DD there."""
    def __init__(self, db, model, ceiling, switches, clock, today, volt=(), rules=SERVER, guard=None):
        self.db, self.model, self.ceiling, self.switches, self.clock, self.today, self.volt, self.rules = db, _Clean(model), ceiling, switches, clock, today, tuple(volt), rules
        self.guard = guard
        self.hearing = 0
        self.ring, self.running, self.line, self.held, self.n = threading.Condition(), 0, [], {}, 0
        self.awake_since, self.counted, self.last, self.rest = None, None, None, 0
        db.execute("create table if not exists rian_use(account text primary key, meter text not null)")
        db.commit()

    # ---- the money ----
    def tick(self):
        """Counts what the awake server cost until now, and lets it sleep when nobody asked for a while."""
        with self.ring:
            self._tick()

    def _tick(self):
        now = self.clock()
        if self.awake_since is None:
            return
        until = now if self.running or self.line else min(now, self.last + self.rules["cost"]["sleep_after_s"])
        if until > self.counted:
            whole, self.rest = divmod(self.rest + (int(until * 1000) - int(self.counted * 1000)) * self.rules["cost"]["cents_an_hour"], 3_600_000)
            self.ceiling.spend(self.today(None)[:7], whole)
            self.counted = until
        if until < now or not self.running and not self.line and now >= self.last + self.rules["cost"]["sleep_after_s"]:
            self.awake_since = None

    def _wake(self):
        self._tick()
        if self.awake_since is None:
            self.awake_since = self.counted = self.clock()
        self.last = self.clock()

    # ---- the allowance ----
    def _meter(self, account):
        row = self.db.execute("select meter from rian_use where account=?", (account,)).fetchone()
        return json.loads(row[0]) if row else rian_choice.new_meter()

    def _keep(self, account, m):
        self.db.execute("insert or replace into rian_use values(?,?)", (account, json.dumps(m)))
        self.db.commit()

    def use(self, account, plan, country):
        """What the account's screen shows, on every one of its devices."""
        with self.ring:
            m = self._meter(account)
            return rian_choice.meter(m, plan, self.today(country))

    # ---- a question ----
    def _may(self, account, plan, ask, person, question_id, rules):
        """None when a place or a place in line is given, otherwise why not. Questions still being answered count as used."""
        m, day = self._meter(account), self.today(ask["country"])
        rian_choice._roll(m, day)
        mine = self.held.get(account, set())
        if question_id in mine or question_id in m["seen"]:
            return "already"
        now = {"plan": plan, "off": rian_desk.off(self.switches()), "rules": rules, "person": person, "only_here": False, "online": True, "flex": [], "volt": list(self.volt), "own": {}, "server": ["volt"],
               "used": {"volt_day": m["volt_day"] + len(mine), "crux_month": m["crux_month"]}, "pack": m["pack"], "ceiling": self.ceiling.now(day[:7])}
        r = rian_choice.choose({**ask, "zap": "none", "crux": False, "clear": True, "asked_back": True, "unsure": ["flex"]}, now)
        if r["do"] != "answer":
            return r["why"]
        if self.running >= self.rules["at_once"] and (len(self.line) >= self.rules["line"]["most"] or sum(1 for x in self.line if x[2] == account) >= self.rules["line"]["each_account"][plan]):
            return "busy"
        self.held.setdefault(account, set()).add(question_id)
        return None

    def answer(self, account, plan, person, ask, question_id, chat, subject, lang_name, records=(), rules=None, stopped=lambda: False, shown=lambda chat: None):
        """chat: the conversation as the device sent it, with its last question open (core/rian_chat.py say). It is answered here in memory and
        given back; nothing of it is kept. {"ok", "why"}; when ok is False nothing was counted."""
        last = next((t["text"] for t in reversed(chat["turns"]) if t["who"] == "person"), "")
        if not rian_chat.writing(chat) or not last.strip():
            return {"ok": False, "why": "empty"}
        act = rian_chat.rian_safe.act(last)
        if set(rian_chat.harmful(last)) or act:                               # the device checks first; a changed app gets no further here
            return {"ok": False, "why": "help" if act == "help" else "harmful"}
        with self.ring:
            self._tick()
            why = self._may(account, plan, ask, person, question_id, rules or {})
            if why:
                return {"ok": False, "why": why}
            self._wake()
            self.n += 1
            me = (plan == "free", self.n, account)                            # paid first, then the oldest
            self.line.append(me)
            self.line.sort()
            until = self.clock() + self.rules["line"]["wait_most_s"]
            got = self.ring.wait_for(lambda: self.running < self.rules["at_once"] and self.line[0] is me or stopped(), max(0, until - self.clock()))
            self.line.remove(me)
            if not got or stopped():
                self._leave(account, question_id)
                return {"ok": False, "why": "stopped" if got else "busy"}
            self.running += 1
            self.ring.notify_all()
        found = []
        r = {"answered": False, "why": "machine"}
        try:
            found = self.guard.flags(clean(last), ask["lang"]) if self.guard else []
            if not found:
                r = rian_chat_runner.answer(chat, self.model, subject, lang_name, "volt", "lynkomni_server", records, stopped, shown)
                said = chat["turns"][-1]["text"]
                if r["answered"] and self.guard and self.guard.flags_answer(said, ask["lang"]):
                    chat["turns"][-1].update(text="", state="held", check="held")
                    r = {"answered": False, "why": "held"}
        finally:
            with self.ring:
                self.running -= 1
                self.last = self.clock()
                self._tick()
                if r["answered"]:
                    m = self._meter(account)
                    rian_choice.count(m, plan, question_id, "volt", True, self.today(ask["country"]))
                    self._keep(account, m)
                self._leave(account, question_id)
        if found:                                                             # a sign of self-harm is never refused: the page with people who can help comes instead of an answer
            return {"ok": False, "why": "help" if "self_harm" in found else "harmful"}
        return {"ok": r["answered"], "why": r["why"] if not r["answered"] else None}

    # ---- a voice message ----
    def hear(self, samples, lang, models):
        """For services/voice_words.py: writes a voice message down on this server, only in a place no chat needs and only below the month's limit.
        Nothing is counted and nothing is kept here. models: {speech model: its file}."""
        with self.ring:
            self._tick()
            now = self.ceiling.now(self.today(None)[:7])
            if now["limit"] is None or now["used"] >= now["limit"]:
                return {"ok": False, "why": "paused"}
            if self.line or self.running >= self.rules["at_once"] or self.hearing >= self.rules["voice"]["at_once"]:
                return {"ok": False, "why": "busy"}
            self._wake()
            self.running += 1
            self.hearing += 1
        try:
            return rian_speech.hear(samples, lang, models)
        finally:
            with self.ring:
                self.running -= 1
                self.hearing -= 1
                self.last = self.clock()
                self._tick()
                self.ring.notify_all()

    def _leave(self, account, question_id):
        mine = self.held.get(account, set())
        mine.discard(question_id)
        if not mine:
            self.held.pop(account, None)
        self.ring.notify_all()
